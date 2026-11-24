// Builds the self-contained HTML comparison from results/summary.json,
// results/calls.jsonl and the hand-written verdict in verdict.json.
//   node scripts/magic-eval/report.mjs docs/magic-model-comparison-YYYY-MM-DD.html
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { PRICES } from './prices.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '../..')
const out = path.resolve(root, process.argv[2] || 'docs/magic-model-comparison.html')
const { summary, totals } = JSON.parse(readFileSync(path.join(here, 'results/summary.json'), 'utf8'))
const calls = readFileSync(path.join(here, 'results/calls.jsonl'), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))
const verdict = JSON.parse(readFileSync(path.join(here, 'verdict.json'), 'utf8'))

const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const pct = x => (x == null ? '–' : `${Math.round(100 * x)}%`)
const num = (x, d = 0) => (x == null ? '–' : Number(x).toFixed(d))
const usd = x => (x == null ? '–' : `$${(x * 1000).toFixed(2)}`)
const CONFIG_ORDER = ['120b', '20b', '20b-medium', 'qwen3.6', 'qwen3.8']
const MODEL_OF = { '120b': 'openai/gpt-oss-120b', '20b': 'openai/gpt-oss-20b', '20b-medium': 'openai/gpt-oss-20b', 'qwen3.6': 'qwen/qwen3.6-27b', 'qwen3.8': 'qwen/qwen3.8-27b' }
const LABEL = { '120b': 'gpt-oss-120b (today)', '20b': 'gpt-oss-20b, effort low', '20b-medium': 'gpt-oss-20b, effort medium', 'qwen3.6': 'qwen3.6-27b', 'qwen3.8': 'qwen3.8-27b (preview)' }
const configs = CONFIG_ORDER.filter(c => totals[c])
const row = (config, mode) => summary.find(r => r.config === config && r.mode === mode)

// Overall line-mode pass rate and notes validity per config.
function overall(config) {
  const lineRows = ['format', 'cleanup', 'organize'].map(m => row(config, m)).filter(Boolean)
  const lines = lineRows.reduce((n, r) => n + r.lines, 0)
  const applied = lineRows.reduce((n, r) => n + r.lineRate * r.lines, 0)
  const noteRows = ['notes', 'notes_merge'].map(m => row(config, m)).filter(Boolean)
  const noteCalls = noteRows.reduce((n, r) => n + r.calls, 0)
  const noteValid = noteRows.reduce((n, r) => n + r.validRate * r.calls, 0)
  return { lineRate: lines ? applied / lines : null, notesRate: noteCalls ? noteValid / noteCalls : null }
}

const headline = configs.map(c => {
  const o = overall(c)
  const t = totals[c]
  const p = PRICES[MODEL_OF[c]]
  return `<tr${c === verdict.pick ? ' class="pick"' : ''}><th>${esc(LABEL[c])}</th><td>$${p.in.toFixed(3)} / $${p.out.toFixed(2)}</td><td>${pct(o.lineRate)}</td><td>${pct(o.notesRate)}</td><td>${num(t.p50ms / 1000, 1)} s</td><td>${usd(t.meanCost)}</td><td>${t.calls}</td></tr>`
}).join('')

const modeTable = mode => {
  const isLine = ['format', 'cleanup', 'organize'].includes(mode)
  const head = isLine
    ? '<th>Model</th><th>Lines applied</th><th>Requests fully applied</th><th>Rejections</th><th>Words dropped</th><th>Words added</th>' + (mode === 'cleanup' ? '<th>Content kept</th>' : '') + (mode === 'organize' ? '<th>Headings / call</th>' : '') + '<th>Agreement with 120b</th>'
    : '<th>Model</th><th>Valid notes</th><th>Errors</th><th>Points</th><th>Terms</th><th>Lexical support</th><th>Weak items / call</th>'
  const tail = '<th>Judgement</th><th>p50 / p90 latency</th><th>Tokens in / out (reasoning)</th><th>Cost per 1,000 calls</th>'
  const body = configs.map(c => {
    const r = row(c, mode)
    if (!r) return ''
    const reasons = Object.entries(r.reasons || {}).map(([k, v]) => `${esc(k)}×${v}`).join(', ') || '–'
    const errs = r.errors?.length ? Object.entries(r.errors.reduce((a, e) => ({ ...a, [e]: (a[e] || 0) + 1 }), {})).map(([k, v]) => `${esc(k)}×${v}`).join(', ') : '–'
    const cells = isLine
      ? `<td>${pct(r.lineRate)}</td><td>${pct(r.fullCallRate)}</td><td class="small">${reasons}</td><td>${pct(r.dropped)}</td><td>${pct(r.added)}</td>` + (mode === 'cleanup' ? `<td>${pct(r.contentKept)}</td>` : '') + (mode === 'organize' ? `<td>${num(r.headings, 1)}</td>` : '') + `<td>${c === '120b' ? 'baseline' : pct(r.agree120)}</td>`
      : `<td>${pct(r.validRate)}</td><td class="small">${errs}</td><td>${num(r.points, 1)}</td><td>${num(r.terms, 1)}</td><td>${pct(r.support)}</td><td>${num(r.weakPerCall, 1)}</td>`
    return `<tr${c === verdict.pick ? ' class="pick"' : ''}><th>${esc(LABEL[c])}</th>${cells}<td class="judge">${esc(verdict.judgements?.[c]?.[mode] || '')}</td><td>${num(r.p50ms / 1000, 1)} / ${num(r.p90ms / 1000, 1)} s</td><td>${num(r.promptTok)} / ${num(r.completionTok)} (${num(r.reasoningTok)})</td><td>${usd(r.costPerCall)}</td></tr>`
  }).join('')
  return `<table><thead><tr>${head}${tail}</tr></thead><tbody>${body}</tbody></table>`
}

const textOf = rec => {
  if (!rec) return '(no call)'
  if (rec.error) return `(failed: ${rec.error})`
  if (rec.notes) return [`Summary: ${rec.notes.summary}`, ...rec.notes.key_points.map(p => `• ${p}`), ...rec.notes.terms.map(t => `${t.term}: ${t.definition}`)].join('\n')
  const items = Array.isArray(rec.raw?.items) ? rec.raw.items : []
  return items.map(i => (i && typeof i === 'object' && !Array.isArray(i)
    ? (Array.isArray(i.sections) ? i.sections : [i]).map(s => `${s?.heading ? `## ${s.heading}\n` : ''}${(Array.isArray(s?.paragraphs) ? s.paragraphs : []).join('\n\n')}`).join('\n\n')
    : '(malformed item)')).join('\n\n')
}
const clipText = (s, n) => (s.length > n ? `${s.slice(0, n)} …` : s)

const excerpts = (verdict.excerpts || []).map(x => {
  const cols = x.configs.map(c => {
    const rec = calls.find(r => r.config === c && r.key === x.key && r.run === (x.run || 1))
    const rejected = rec?.rejected?.length ? ` · rejected: ${rec.rejected.map(r => r.reason).join(', ')}` : ''
    return `<div class="col"><h4>${esc(LABEL[c])}<span class="small">${esc(rejected)}</span></h4><pre>${esc(clipText(textOf(rec), x.chars || 900))}</pre></div>`
  }).join('')
  return `<section class="excerpt"><h3>${esc(x.title)}</h3><p>${esc(x.note)}</p><div class="cols">${cols}</div></section>`
}).join('')


// Line-mode pass rate by request shape: one long line (timestamps off, the
// default) vs one line per timestamp.
const { perCall } = JSON.parse(readFileSync(path.join(here, 'results/summary.json'), 'utf8'))
const SHAPES = [['One long line (timestamps off, the default)', k => !k.startsWith('en-exercise-lines') && !k.startsWith('ja-')], ['Japanese, one long line', k => k.startsWith('ja-')], ['Timestamped lines (7 lines per request)', k => k.startsWith('en-exercise-lines')]]
const shape = (c, test) => {
  const ms = perCall.filter(m => m.config === c && ['format', 'cleanup', 'organize'].includes(m.mode) && test(m.key))
  const lines = ms.reduce((n, m) => n + m.lines, 0)
  const applied = ms.reduce((n, m) => n + m.applied, 0)
  return { lines, applied, rate: lines ? applied / lines : null }
}
const shapeTable = `<table><thead><tr><th>Model</th>${SHAPES.map(([l]) => `<th>${esc(l)}</th>`).join('')}</tr></thead><tbody>${configs.map(c => `<tr${c === verdict.pick ? ' class="pick"' : ''}><th>${esc(LABEL[c])}</th>${SHAPES.map(([, t]) => { const s = shape(c, t); return `<td>${pct(s.rate)} <span class="small">(${s.applied}/${s.lines})</span></td>` }).join('')}</tr>`).join('')}</tbody></table>`

const review = verdict.notesReview
const reviewTable = review ? `<table><thead><tr><th>Model</th>${review.columns.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${review.rows.map(rw => `<tr${rw[0] === verdict.pick ? ' class="pick"' : ''}><th>${esc(LABEL[rw[0]] || rw[0])}</th>${rw.slice(1).map(v => `<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table>` : ''

// {{line:120b}} overall line rate, {{notes:120b}}, {{cost:120b}} per 1,000 calls,
// {{p50:120b}} seconds, {{rate:120b:format}} line rate for one mode,
// {{merged:120b:organize}} line rate if same-id items were merged,
// {{shape:120b:0}} line rate for SHAPES[0] as "x% (a/b)".
const fill = s => String(s).replace(/\{\{(\w+):([\w.-]+)(?::([\w-]+))?\}\}/g, (all, kind, c, m) => {
  if (kind === 'line') return pct(overall(c).lineRate)
  if (kind === 'notes') return pct(overall(c).notesRate)
  if (kind === 'cost') return usd(totals[c].meanCost)
  if (kind === 'p50') return `${num(totals[c].p50ms / 1000, 1)} s`
  if (kind === 'rate') return pct(row(c, m).lineRate)
  if (kind === 'merged') return pct(row(c, m).lineRateIfMerged)
  if (kind === 'shape') { const s = shape(c, SHAPES[+m][1]); return `${pct(s.rate)} (${s.applied}/${s.lines})` }
  if (kind === 'saving') return usd(totals[c].meanCost - totals[m].meanCost)
  return all
})

const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Magic model comparison · ${esc(verdict.date)}</title>
<style>
:root{--ink:#1b1f24;--muted:#5d6670;--line:#e3e6ea;--bg:#fbfbfa;--pick:#eef6ee;--accent:#2f6f3e;--warn:#9a5b00}
@media (prefers-color-scheme:dark){:root{--ink:#e7e9ec;--muted:#9aa3ad;--line:#30363d;--bg:#15181c;--pick:#1d2b20;--accent:#7cc48b;--warn:#e0a24a}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.55 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
main{max-width:1180px;margin:0 auto;padding:40px 28px 80px}h1{font-size:26px;margin:0 0 4px}h2{font-size:19px;margin:44px 0 10px;border-bottom:1px solid var(--line);padding-bottom:6px}h3{font-size:16px;margin:26px 0 6px}
.sub{color:var(--muted);margin:0 0 26px}.rec{border-left:4px solid var(--accent);padding:14px 20px;background:var(--pick);border-radius:4px}.rec h2{border:0;margin:0 0 8px;padding:0}
.rec ul{margin:6px 0 0;padding-left:20px}code,pre{font:12.5px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace}
table{border-collapse:collapse;width:100%;margin:8px 0 6px;font-size:13.5px;font-variant-numeric:tabular-nums}th,td{text-align:left;padding:7px 9px;border-bottom:1px solid var(--line);vertical-align:top}
thead th{color:var(--muted);font-weight:600;font-size:12px}tbody th{font-weight:600;white-space:nowrap}tr.pick{background:var(--pick)}.small{font-size:12px;color:var(--muted);font-weight:400}
.cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:14px}.col{border:1px solid var(--line);border-radius:6px;padding:10px 12px;overflow:hidden}.col h4{margin:0 0 6px;font-size:13px}.col h4 .small{display:block}
pre{white-space:pre-wrap;word-break:break-word;margin:0;max-height:420px;overflow:auto}.note{color:var(--muted);font-size:13px}.judge{min-width:220px;font-size:12.5px}.chain{background:var(--line);padding:10px 14px;border-radius:6px;overflow:auto}
</style></head><body><main>
<h1>Magic transcript tools: can a cheaper Groq model do the job?</h1>
<p class="sub">${esc(verdict.date)} · ${calls.length} real Groq calls · ${esc(verdict.scope)}</p>
<section class="rec"><h2>Recommendation: ${esc(fill(verdict.headline))}</h2>${fill(verdict.body)}</section>
${verdict.update ? `<h2>After the fixes</h2>${fill(verdict.update)}` : ''}
<h2>At a glance</h2>
<table><thead><tr><th>Model</th><th>Price in / out per 1M tokens</th><th>Lines applied (format, clean up, organize)</th><th>Valid notes</th><th>Median latency</th><th>Cost per 1,000 calls</th><th>Calls</th></tr></thead><tbody>${headline}</tbody></table>
<p class="note">${fill(verdict.glanceNote)}</p>
<h3>Lines applied, by request shape</h3>${shapeTable}<p class="note">${fill(verdict.shapeNote)}</p>
<h3>Notes: blind faithfulness review</h3>${reviewTable}<p class="note">${fill(verdict.reviewNote)}</p>
<h2>By mode</h2>
${['format', 'cleanup', 'organize', 'notes', 'notes_merge'].map(m => `<h3>${esc({ format: 'Format', cleanup: 'Clean up', organize: 'Organize', notes: 'Notes', notes_merge: 'Notes merge (long lectures)' }[m])}</h3>${modeTable(m)}`).join('')}
<p class="note">${fill(verdict.metricsNote)}</p>
<h2>Where the outputs differ</h2>${excerpts}
<h2>Other findings</h2>${fill(verdict.findings)}
<h2>How this was measured</h2>${fill(verdict.method)}
</main></body></html>`

writeFileSync(out, html)
console.log(`wrote ${out}`)
