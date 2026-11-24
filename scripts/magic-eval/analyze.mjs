// Turns results/calls.jsonl into results/summary.json (per model × mode) and
// results/notes-review.md (every notes output next to 120b's, with weakly
// supported points flagged, for reading by hand).
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { buildCases, buildMergeSources } from './fixtures.mjs'
import { costOf } from './prices.mjs'
import { validateLineResults } from '../../app/api/magic/magic.ts'

const here = path.dirname(fileURLToPath(import.meta.url))
const resultsDir = path.join(here, 'results')
// node analyze.mjs [calls-v2.jsonl] → summary-v2.json
const input = process.argv[2] || 'calls.jsonl'
const suffix = input.replace(/^calls|\.jsonl$/g, '')
const calls = readFileSync(path.join(resultsDir, input), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))

const sources = new Map()
for (const c of buildCases()) sources.set(c.id, { lang: c.lang, text: c.lines ? c.lines.join(' ') : c.text })
for (const s of buildMergeSources()) sources.set(s.id, { lang: s.lang, text: s.text })

const WORD = /[\p{L}\p{N}]+/gu
const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u
function tokens(s, lang) {
  const lower = s.toLowerCase()
  if (lang === 'ja' || CJK.test(lower)) {
    const chars = lower.replace(/[^\p{L}\p{N}]/gu, '')
    return Array.from({ length: Math.max(0, chars.length - 1) }, (_, i) => chars.slice(i, i + 2))
  }
  return lower.match(WORD) || []
}

function lcs(a, b) {
  if (!a.length || !b.length) return 0
  let prev = new Uint16Array(b.length + 1)
  for (let i = 1; i <= a.length; i++) {
    const cur = new Uint16Array(b.length + 1)
    for (let j = 1; j <= b.length; j++) cur[j] = a[i - 1] === b[j - 1] ? prev[j - 1] + 1 : Math.max(prev[j], cur[j - 1])
    prev = cur
  }
  return prev[b.length]
}

// Only words that are never content. 'like', 'so', 'i mean' can be real words.
const FILLERS = new Set(['um', 'uh', 'euh'])
const STOP = new Set('that this with have from they what about there their which would could your when were been will also into than then them more some very just like because these those only does other such where while being after before over under same each most many much even still well here it’s it\'s dans pour avec mais donc alors cette sont elle elles nous vous leur quand comme aussi plus très tout tous bien pero para como esta este están porque entonces muy bueno donde cuando también desde hasta sobre'.split(' '))

// Share of a note's content words that appear in the lecture.
function support(note, sourceTokens, lang) {
  const toks = tokens(note, lang).filter(t => lang === 'ja' || (t.length >= 4 && !STOP.has(t)))
  if (!toks.length) return 1
  return toks.filter(t => sourceTokens.has(t)).length / toks.length
}

// Every line-mode request in the fixtures is one batch: m0..m6 for the
// timestamped case, a single m0 segment for the others.
const caseLines = new Map(buildCases().map(c => [c.id, c.lines ? c.lines.length : 1]))
const lineIds = caseId => Array.from({ length: caseLines.get(caseId) || 1 }, (_, i) => `m${i}`)

// The request's lines, rebuilt from the fixtures (all line-mode requests are one batch).
const caseInput = new Map(buildCases().map(c => [c.id, c.lines ? c.lines.map((text, i) => ({ id: `m${i}`, text })) : [{ id: 'm0', text: c.text }]]))

// Counterfactual: the model often answers one long line with one item per
// paragraph, all with the same id, and every one is rejected as a duplicate.
// Merge same-id items in order (first heading kept) and validate again.
function mergedApplied(rec) {
  const items = Array.isArray(rec.raw?.items) ? rec.raw.items : []
  const byId = new Map()
  for (const item of items) {
    if (!item || typeof item.id !== 'string') continue
    const prev = byId.get(item.id)
    const paragraphs = Array.isArray(item.paragraphs) ? item.paragraphs : []
    if (prev) prev.paragraphs.push(...paragraphs)
    else byId.set(item.id, { id: item.id, heading: item.heading, paragraphs: [...paragraphs] })
  }
  return validateLineResults(rec.mode, caseInput.get(rec.caseId), { items: [...byId.values()] }).length
}

const sentenceMarks = s => (s.match(/[.!?。！？]/g) || []).length

const baseline = new Map() // key|run → 120b record
for (const c of calls) if (c.config === '120b') baseline.set(`${c.key}|${c.run}`, c)
const base120 = key => baseline.get(`${key}|1`) || baseline.get(`${key}|2`)
const fullyApplied = rec => !rec.error && (rec.items || []).length === (caseLines.get(rec.caseId) || 1)
const base120ok = key => [baseline.get(`${key}|1`), baseline.get(`${key}|2`)].find(r => r && fullyApplied(r))

// Paragraphs of an item, from Organize sections when the model used them.
const itemParagraphs = i => {
  if (Array.isArray(i?.sections)) return i.sections.flatMap(s => (Array.isArray(s?.paragraphs) ? s.paragraphs : []))
  return Array.isArray(i?.paragraphs) ? i.paragraphs : []
}
const rawText = rec => (Array.isArray(rec.raw?.items) ? rec.raw.items : [])
  .map(i => itemParagraphs(i).filter(p => typeof p === 'string').join(' ')).join(' ')

const percentile = (xs, p) => {
  if (!xs.length) return null
  const s = [...xs].sort((a, b) => a - b)
  return s[Math.min(s.length - 1, Math.floor(p * s.length))]
}
const mean = xs => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null)

const groups = new Map()
const perCall = []
for (const rec of calls) {
  const src = sources.get(rec.caseId)
  const g = `${rec.config}|${rec.mode}`
  if (!groups.has(g)) groups.set(g, [])
  const m = { config: rec.config, mode: rec.mode, key: rec.key, run: rec.run, ms: rec.ms, cost: costOf(rec.model, rec.usage), error: rec.error || null, status: rec.status, usage: rec.usage }

  if (['format', 'cleanup', 'organize'].includes(rec.mode)) {
    // One outcome per input line: applied, or why not (a call-level error
    // counts against every line of the request).
    const ids = lineIds(rec.caseId)
    const applied = new Set((rec.items || []).map(i => i.id))
    m.lines = ids.length
    m.applied = applied.size
    m.reasons = ids.filter(id => !applied.has(id)).map(id => {
      if (rec.error) return rec.error
      const r = (rec.rejected || []).find(x => x.id === id) || (rec.rejected || []).find(x => x.id === '*')
      return r ? r.reason.split(' ')[0] : 'missing'
    })
  }
  if (['format', 'cleanup', 'organize'].includes(rec.mode) && !rec.error) {
    m.appliedIfMerged = mergedApplied(rec)
    const inTok = tokens(src.text, src.lang)
    const outTok = tokens(rawText(rec), src.lang)
    const common = lcs(inTok, outTok)
    m.dropped = inTok.length ? 1 - common / inTok.length : 0
    m.added = outTok.length ? 1 - common / outTok.length : 0
    if (rec.mode === 'cleanup') {
      const content = inTok.filter(t => !FILLERS.has(t))
      m.contentKept = content.length ? lcs(content, outTok) / content.length : 1
      const fillersIn = inTok.filter(t => FILLERS.has(t)).length
      m.fillersLeft = fillersIn ? outTok.filter(t => FILLERS.has(t)).length / fillersIn : 0
    }
    if (rec.mode === 'organize') {
      const items = Array.isArray(rec.raw?.items) ? rec.raw.items : []
      m.headings = items.reduce((n, i) => n + (Array.isArray(i?.sections)
        ? i.sections.filter(s => typeof s?.heading === 'string' && s.heading.trim()).length
        : (typeof i?.heading === 'string' && i.heading.trim() ? 1 : 0)), 0)
    }
    m.paragraphs = (Array.isArray(rec.raw?.items) ? rec.raw.items : []).reduce((n, i) => n + itemParagraphs(i).length, 0)
    m.sentencesPer100w = outTok.length ? (100 * sentenceMarks(rawText(rec))) / outTok.length : 0
    // Agreement only means something where 120b's own answer was fully applied.
    const b = base120ok(rec.key)
    if (b) {
      const bTok = tokens(rawText(b), src.lang)
      m.agree120 = bTok.length + outTok.length ? (2 * lcs(bTok, outTok)) / (bTok.length + outTok.length) : 1
    }
  }

  if ((rec.mode === 'notes' || rec.mode === 'notes_merge') && !rec.error) {
    m.valid = !!rec.notes
    m.langOk = rec.langOk ?? null
    if (rec.notes) {
      const srcTok = new Set(tokens(src.text, src.lang))
      const items = [...rec.notes.key_points, ...rec.notes.terms.map(t => `${t.term} ${t.definition}`)]
      const scores = items.map(i => support(i, srcTok, src.lang))
      m.points = rec.notes.key_points.length
      m.terms = rec.notes.terms.length
      m.support = mean(scores)
      m.weak = items.filter((_, i) => scores[i] < 0.6)
      m.summarySentences = sentenceMarks(rec.notes.summary)
    }
  }
  groups.get(g).push(m)
  perCall.push(m)
}

const summary = []
for (const [g, ms] of groups) {
  const [config, mode] = g.split('|')
  const ok = ms.filter(m => !m.error)
  const row = {
    config, mode, calls: ms.length,
    errors: ms.filter(m => m.error).map(m => m.error),
    p50ms: percentile(ms.filter(m => m.status === 200).map(m => m.ms), 0.5),
    p90ms: percentile(ms.filter(m => m.status === 200).map(m => m.ms), 0.9),
    promptTok: mean(ok.map(m => m.usage?.prompt ?? 0)),
    completionTok: mean(ok.map(m => m.usage?.completion ?? 0)),
    reasoningTok: mean(ok.filter(m => m.usage?.reasoning != null).map(m => m.usage.reasoning)),
    // Failed calls report no usage, so average over answered calls only.
    costPerCall: mean(ok.map(m => m.cost || 0)),
  }
  if (['format', 'cleanup', 'organize'].includes(mode)) {
    const lines = ms.reduce((n, m) => n + m.lines, 0)
    row.lines = lines
    row.lineRate = ms.reduce((n, m) => n + m.applied, 0) / lines
    row.reasons = ms.flatMap(m => m.reasons).reduce((acc, r) => ({ ...acc, [r]: (acc[r] || 0) + 1 }), {})
    // Calls where every line came back usable: what the user sees as "it worked".
    row.lineRateIfMerged = ms.reduce((n, m) => n + (m.appliedIfMerged ?? m.applied), 0) / lines
    row.fullCallRate = ms.filter(m => m.applied === m.lines).length / ms.length
    row.dropped = mean(ok.map(m => m.dropped))
    row.added = mean(ok.map(m => m.added))
    row.agree120 = mean(ok.filter(m => m.agree120 != null).map(m => m.agree120))
    if (mode === 'cleanup') { row.contentKept = mean(ok.map(m => m.contentKept)); row.fillersLeft = mean(ok.map(m => m.fillersLeft)) }
    if (mode === 'organize') row.headings = mean(ok.map(m => m.headings))
  } else {
    row.validRate = ms.filter(m => m.valid).length / ms.length
    row.langRejected = ms.filter(m => m.langOk === false).length
    row.support = mean(ok.filter(m => m.valid).map(m => m.support))
    row.weakPerCall = mean(ok.filter(m => m.valid).map(m => m.weak.length))
    row.points = mean(ok.filter(m => m.valid).map(m => m.points))
    row.terms = mean(ok.filter(m => m.valid).map(m => m.terms))
  }
  summary.push(row)
}

const totals = {}
for (const m of perCall) {
  const t = (totals[m.config] ||= { calls: 0, answered: 0, cost: 0, ms: [] })
  t.calls++; t.cost += m.cost || 0
  if (!m.error) t.answered++
  if (m.status === 200) t.ms.push(m.ms)
}
for (const t of Object.values(totals)) { t.p50ms = percentile(t.ms, 0.5); t.meanCost = t.cost / Math.max(1, t.answered); delete t.ms }

writeFileSync(path.join(resultsDir, `summary${suffix}.json`), JSON.stringify({ summary, totals, perCall }, null, 2))

// Notes side by side for reading.
let md = '# Notes outputs vs 120b\n\n'
for (const rec of calls.filter(c => (c.mode === 'notes' || c.mode === 'notes_merge') && c.config !== '120b')) {
  const b = base120(rec.key)
  const m = perCall.find(p => p.config === rec.config && p.key === rec.key && p.run === rec.run)
  md += `## ${rec.config} run${rec.run} — ${rec.key}\n\nsupport=${m.support?.toFixed(2) ?? '-'} weak=${JSON.stringify(m.weak || [])}\n\n`
  md += `**${rec.config}:** ${rec.notes ? JSON.stringify(rec.notes) : rec.error || 'invalid'}\n\n**120b:** ${b?.notes ? JSON.stringify(b.notes) : 'n/a'}\n\n`
}
writeFileSync(path.join(resultsDir, `notes-review${suffix}.md`), md)

for (const r of summary.sort((a, b) => a.mode.localeCompare(b.mode) || a.config.localeCompare(b.config))) {
  const q = r.lineRate != null
    ? `lines=${(100 * r.lineRate).toFixed(0)}% merged=${(100 * r.lineRateIfMerged).toFixed(0)}% drop=${r.dropped?.toFixed(3)} add=${r.added?.toFixed(3)} agree=${r.agree120?.toFixed(2)}${r.contentKept != null ? ` kept=${r.contentKept.toFixed(2)} fillers=${r.fillersLeft.toFixed(2)}` : ''}${r.headings != null ? ` h=${r.headings.toFixed(1)}` : ''} ${JSON.stringify(r.reasons)}`
    : `valid=${(100 * r.validRate).toFixed(0)}% langRej=${r.langRejected} support=${r.support?.toFixed(2)} weak=${r.weakPerCall?.toFixed(1)} pts=${r.points?.toFixed(1)} terms=${r.terms?.toFixed(1)} err=${JSON.stringify(r.errors)}`
  console.log(`${r.mode.padEnd(11)} ${r.config.padEnd(10)} n=${r.calls} p50=${r.p50ms}ms in=${r.promptTok?.toFixed(0)} out=${r.completionTok?.toFixed(0)} reas=${r.reasoningTok?.toFixed(0) ?? '-'} $${r.costPerCall?.toFixed(5)} ${q}`)
}
console.log(JSON.stringify(totals))
