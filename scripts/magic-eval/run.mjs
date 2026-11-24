// Magic model eval: sends real Magic requests to Groq for each model and
// records validation, latency, tokens and cost. Uses the route's own prompts
// and checks (app/api/magic/magic.ts) and the extension's own batching
// (lessonscriptor-chrome/sidepanel/magic.mjs), so requests match production.
//
//   node scripts/magic-eval/run.mjs --dry                 # build requests, no API calls
//   node scripts/magic-eval/run.mjs --runs 2 --cap 2      # all models, abort past $2
//   node scripts/magic-eval/run.mjs --models 120b,20b
//
// Results are appended to scripts/magic-eval/results/calls.jsonl; calls already
// there are skipped, so an interrupted run resumes. Reads GROQ_API_KEY from the
// environment or .env.local and never prints it.
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import OpenAI from 'openai'
import { buildMessages, notesLanguageOk, outputTokenBudget, validateLineResults, validateNotes, validateRequest } from '../../app/api/magic/magic.ts'
import { buildCases, buildMergeSources } from './fixtures.mjs'
import { costOf } from './prices.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '../..')
const { batchLines, splitSegments } = await import(path.resolve(root, '../lessonscriptor-chrome/sidepanel/magic.mjs'))

export const CONFIGS = [
  { id: '120b', model: 'openai/gpt-oss-120b', effort: 'low' }, // production today
  { id: '20b', model: 'openai/gpt-oss-20b', effort: 'low' },
  { id: '20b-medium', model: 'openai/gpt-oss-20b', effort: 'medium' },
  { id: 'qwen3.8', model: 'qwen/qwen3.8-27b' },
  { id: 'qwen3.6', model: 'qwen/qwen3.6-27b' },
]

const LINE_MODES = ['format', 'cleanup', 'organize']
const args = process.argv.slice(2)
const flag = name => args.includes(`--${name}`)
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`)
  return i >= 0 ? args[i + 1] : fallback
}
const DRY = flag('dry')
const RUNS = Number(opt('runs', 2))
const CAP_USD = Number(opt('cap', 2))
const ONLY = opt('models', null)?.split(',')
const MODES = opt('modes', null)?.split(',')
const resultsDir = path.join(here, 'results')
const callsFile = path.join(resultsDir, opt('out', 'calls.jsonl'))
const partialsFile = path.join(resultsDir, 'partials.json')

function apiKey() {
  if (process.env.GROQ_API_KEY) return process.env.GROQ_API_KEY
  const envFile = path.join(root, '.env.local')
  if (!existsSync(envFile)) return ''
  const line = readFileSync(envFile, 'utf8').split('\n').find(l => l.startsWith('GROQ_API_KEY='))
  return (line?.slice('GROQ_API_KEY='.length) || '').trim().replace(/^["']|["']$/g, '')
}

// The route sends one request per extension batch: line modes in batches of
// 5,000 characters, notes in batches of 11,000.
function segmentsOf(c) {
  if (c.lines) return c.lines.map((text, i) => ({ id: `m${i}`, text }))
  const parts = splitSegments(c.text, 4000)
  return parts.length === 1 ? [{ id: 'm0', text: c.text }] : parts.map((text, k) => ({ id: `m0.${k}`, text }))
}

export function buildRequests(partials = {}) {
  const requests = []
  for (const c of buildCases()) {
    const segments = segmentsOf(c)
    for (const mode of [...LINE_MODES, 'notes']) {
      batchLines(segments, mode === 'notes' ? 11000 : 5000).forEach((lines, b) => {
        requests.push({ key: `${c.id}|${mode}|${b}`, caseId: c.id, lang: c.lang, mode, batch: b, body: { mode, lines } })
      })
    }
  }
  for (const s of buildMergeSources()) {
    if (partials[s.id]) {
      requests.push({ key: `${s.id}|notes_merge|0`, caseId: s.id, lang: s.lang, mode: 'notes_merge', batch: 0, body: { mode: 'notes_merge', partials: partials[s.id] } })
    }
  }
  for (const r of requests) {
    const parsed = validateRequest(r.body)
    if (!parsed.ok) throw new Error(`${r.key} would be refused by the route: ${parsed.error}`)
  }
  return requests
}

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

// Same call as complete() in app/api/magic/route.ts, for one model, with no
// fall-through. Keep these parameters in step with the route.
async function callModel(client, config, body) {
  const messages = buildMessages(body.mode, body.mode === 'notes_merge' ? { partials: body.partials } : { lines: body.lines })
  const budget = outputTokenBudget(messages[1].content)
  const params = {
    model: config.model,
    messages,
    temperature: 0.2,
    response_format: { type: 'json_object' },
    max_tokens: budget + 2000,
    ...(config.effort ? { reasoning_effort: config.effort } : {}),
  }
  let retries = 0
  for (;;) {
    const started = Date.now()
    try {
      const res = await client.chat.completions.create(params, { timeout: 60_000 })
      const ms = Date.now() - started
      const choice = res.choices[0]
      const usage = res.usage || {}
      const out = { ms, retries, status: 200, finish: choice?.finish_reason, usage: {
        prompt: usage.prompt_tokens ?? 0,
        completion: usage.completion_tokens ?? 0,
        reasoning: usage.completion_tokens_details?.reasoning_tokens ?? null,
        reasoningChars: choice?.message?.reasoning?.length ?? null,
      } }
      if (choice?.finish_reason === 'length') return { ...out, error: 'cut_off' }
      try {
        return { ...out, raw: JSON.parse(choice?.message?.content || '') }
      } catch {
        return { ...out, error: 'bad_json', content: (choice?.message?.content || '').slice(0, 2000) }
      }
    } catch (err) {
      const status = err?.status ?? 0
      if (status === 429 && retries < 4) {
        const wait = Number(err?.headers?.get?.('retry-after') ?? err?.headers?.['retry-after']) || 10
        retries++
        console.warn(`  429 on ${config.id}, waiting ${wait}s`)
        await sleep(wait * 1000 + 250)
        continue
      }
      const message = String(err?.message || '').slice(0, 300)
      // Groq answers 400 when JSON mode output does not parse: a model failure,
      // which the route also turns into "temporarily unavailable".
      const error = status === 400 && /JSON/.test(message) ? 'json_failed' : `http_${status}`
      return { ms: Date.now() - started, retries, status, error, message }
    }
  }
}

function validate(body, raw) {
  if (body.mode === 'notes' || body.mode === 'notes_merge') {
    // Same source text as the route's language check.
    const source = body.mode === 'notes_merge'
      ? body.partials.map(p => [p.summary, ...p.key_points, ...p.terms.map(t => `${t.term} ${t.definition}`)].join(' ')).join(' ')
      : body.lines.map(l => l.text).join(' ')
    const notes = validateNotes(raw)
    return { notes, langOk: notes ? notesLanguageOk(source, notes) : null }
  }
  const rejected = []
  const items = validateLineResults(body.mode, body.lines, raw, rejected)
  return { items, rejected }
}

function loadDone() {
  const done = new Map()
  if (!existsSync(callsFile)) return { done, spent: 0 }
  let spent = 0
  for (const line of readFileSync(callsFile, 'utf8').split('\n')) {
    if (!line.trim()) continue
    const rec = JSON.parse(line)
    done.set(`${rec.config}|${rec.key}|${rec.run}`, rec)
    spent += rec.cost || 0
  }
  return { done, spent }
}

// Partial notes for notes_merge come from 120b once, so every model merges the same input.
async function ensurePartials(client) {
  if (existsSync(partialsFile)) return JSON.parse(readFileSync(partialsFile, 'utf8'))
  const base = CONFIGS[0]
  const partials = {}
  let cost = 0
  for (const s of buildMergeSources()) {
    const segments = splitSegments(s.text, 4000).map((text, k) => ({ id: `m0.${k}`, text }))
    partials[s.id] = []
    for (const lines of batchLines(segments, 11000)) {
      const res = await callModel(client, base, { mode: 'notes', lines })
      cost += costOf(base.model, res.usage)
      const notes = res.raw && validateNotes(res.raw)
      if (!notes) throw new Error(`Could not build partial notes for ${s.id}: ${res.error}`)
      partials[s.id].push(notes)
    }
  }
  writeFileSync(partialsFile, JSON.stringify(partials, null, 2))
  console.log(`partials built with ${base.id} ($${cost.toFixed(4)})`)
  return partials
}

async function main() {
  mkdirSync(resultsDir, { recursive: true })
  const configs = CONFIGS.filter(c => !ONLY || ONLY.includes(c.id))

  if (DRY) {
    const requests = buildRequests()
    for (const s of buildMergeSources()) {
      const segments = splitSegments(s.text, 4000)
      console.log(`merge source ${s.id}: ${s.text.length} chars → ${batchLines(segments.map((text, k) => ({ id: `m0.${k}`, text })), 11000).length} notes batches`)
    }
    for (const r of requests) {
      const chars = r.body.lines.reduce((n, l) => n + l.text.length, 0)
      const user = buildMessages(r.mode, { lines: r.body.lines })[1].content
      console.log(`${r.key.padEnd(34)} lines=${String(r.body.lines.length).padStart(2)} chars=${String(chars).padStart(5)} max_tokens=${outputTokenBudget(user) + 2000}`)
    }
    console.log(`${requests.length} requests per model per run (+2 notes_merge), ${configs.length} models, ${RUNS} runs`)
    return
  }

  const key = apiKey()
  if (!key) throw new Error('GROQ_API_KEY is empty: set it in .env.local or the environment')
  const client = new OpenAI({ apiKey: key, baseURL: 'https://api.groq.com/openai/v1', maxRetries: 0 })

  const listed = new Set((await client.models.list()).data.map(m => m.id))
  writeFileSync(path.join(resultsDir, 'models.json'), JSON.stringify([...listed].sort(), null, 2))
  console.log(`Groq lists ${listed.size} models; chain models listed: ${CONFIGS.map(c => `${c.model}=${listed.has(c.model)}`).join(' ')}`)

  const partials = await ensurePartials(client)
  const requests = buildRequests(partials).filter(r => !MODES || MODES.includes(r.mode))
  let { done, spent } = loadDone()

  for (let run = 1; run <= RUNS; run++) {
    for (const config of configs) {
      // A model the key cannot use gets one probe call, not a full run.
      let unavailable = false
      for (const r of requests) {
        if (unavailable) break
        const id = `${config.id}|${r.key}|${run}`
        if (done.has(id)) continue
        if (spent >= CAP_USD) { console.error(`Spend cap $${CAP_USD} reached ($${spent.toFixed(4)}), stopping.`); return }
        const res = await callModel(client, config, r.body)
        const cost = costOf(config.model, res.usage)
        spent += cost
        const rec = { config: config.id, model: config.model, effort: config.effort ?? null, key: r.key, caseId: r.caseId, lang: r.lang, mode: r.mode, run, ...res, cost, ...(res.raw ? validate(r.body, res.raw) : {}) }
        appendFileSync(callsFile, JSON.stringify(rec) + '\n')
        done.set(id, rec)
        const verdict = rec.error ? rec.error : rec.items ? `${rec.items.length}/${r.body.lines.length} applied` : rec.notes ? 'notes ok' : 'notes invalid'
        console.log(`${config.id.padEnd(10)} run${run} ${r.key.padEnd(34)} ${String(res.ms).padStart(6)}ms $${cost.toFixed(5)} ${verdict}`)
        if ([403, 404].includes(res.status)) { unavailable = true; console.warn(`  ${config.id} unavailable (${res.status}), skipping the rest`) }
      }
    }
  }
  console.log(`Done. Spent $${spent.toFixed(4)} in total.`)
}

main().catch(err => { console.error(err.message); process.exit(1) })
