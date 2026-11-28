import { NextRequest } from 'next/server';
import OpenAI from 'openai';
import { requireAuth, isAuthError } from '@/lib/auth';
import { handlePreflight, jsonResponse } from '@/lib/cors';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { takeDailySlot } from './daily-cap';
import { getMagicAccess, takeTrialSlots, type MagicAccess } from './access';
import { costOf, magicSpend } from './spend';
import { buildMessages, notesLanguageOk, outputTokenBudget, validateAnswer, validateLineResults, asksTranslation, copiedSource, validateNotes, validateRequest, type Notes, type Rejection } from './magic';

// "Magic" transcript tools for the extension (Format, Clean up, Organize, Notes,
// and the user's own custom prompt). Payers, and trials for 7 days with tighter
// caps (see access.ts). No hours deducted. Transcript
// text and custom prompts are never logged.

export const maxDuration = 60;

const groqClient = process.env.GROQ_API_KEY
  ? new OpenAI({ apiKey: process.env.GROQ_API_KEY, baseURL: 'https://api.groq.com/openai/v1', maxRetries: 0 })
  : null;

// Groq retires models often and an org can block some (403), so fall through
// the chain on model errors and rate limits. The log line names the model used.
// Order from the 2026-11-24 eval (docs/magic-model-comparison-2026-11-24.html):
// qwen3.8 passed every check but is a preview model at ~5x the price, so it is
// a fallback only; qwen3.6 was dropped (most answers failed or were cut off).
const MODEL_CHAIN = [
  process.env.MAGIC_MODEL,
  'openai/gpt-oss-120b',
  'qwen/qwen3.8-27b',
  'openai/gpt-oss-20b',
].filter((m, i, all): m is string => !!m && all.indexOf(m) === i);

export async function OPTIONS(request: NextRequest) {
  return handlePreflight(request);
}

// Cloudflare drops the connection at 100 s; keep the whole chain well under it.
const CHAIN_BUDGET_MS = 50_000;
// Only "this model is unavailable to us" and rate limits move on to the next
// model. A cut-off or invalid answer would fail the same way on the next one.
const NEXT_MODEL_STATUSES = new Set([403, 404, 429, 503]);

// gpt-oss and qwen3 think before answering, and that thinking counts against
// max_tokens. Keep gpt-oss thinking short and leave room for it on every model.
const REASONING_HEADROOM = 2_000;
const isGptOss = (model: string) => model.startsWith('openai/gpt-oss');

async function complete(
  messages: ReturnType<typeof buildMessages>,
  maxTokens: number,
  email: string,
  { budgetMs = CHAIN_BUDGET_MS, skip }: { budgetMs?: number; skip?: string } = {}
): Promise<{ raw: unknown; model: string }> {
  const deadline = Date.now() + budgetMs;
  let lastError: unknown = new Error('No model available');
  for (const model of MODEL_CHAIN.filter(m => m !== skip)) {
    const remaining = deadline - Date.now();
    if (remaining < 3_000) break;
    try {
      const res = await groqClient!.chat.completions.create({
        model,
        messages,
        temperature: 0.2,
        response_format: { type: 'json_object' },
        max_tokens: maxTokens + REASONING_HEADROOM,
        ...(isGptOss(model) ? { reasoning_effort: 'low' as const } : {}),
      }, { timeout: remaining });
      // Every answer is billed, including cut-off and invalid ones.
      if (magicSpend.record(email, costOf(model, res.usage))) {
        console.error('[Magic] Daily service spending cap reached: Magic is paused until 00:00 UTC');
      }
      const choice = res.choices[0];
      if (choice?.finish_reason === 'length') {
        console.warn(`[Magic] ${model} hit max_tokens=${maxTokens + REASONING_HEADROOM} (used ${res.usage?.completion_tokens ?? '?'})`);
        throw new Error('Output cut off');
      }
      return { raw: JSON.parse(choice?.message?.content || ''), model };
    } catch (err: unknown) {
      lastError = err;
      const status = (err as { status?: number })?.status;
      const next = NEXT_MODEL_STATUSES.has(status ?? 0);
      console.warn(`[Magic] ${model} failed (${status ?? (err as Error)?.message})${next ? ', trying next model' : ''}`);
      if (!next) break;
    }
  }
  throw lastError;
}

export async function POST(request: NextRequest) {
  const ip = getClientIp(request);
  const rl = await checkRateLimit('magic', { requests: 30, window: '60 s' }, ip);
  if (!rl.success) {
    return jsonResponse({ error: 'Too many requests. Please slow down.', code: 'rate_limited' }, 429, request);
  }

  const auth = await requireAuth(request);
  if (isAuthError(auth)) return auth;
  const { email } = auth;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: 'Invalid JSON' }, 400, request);
  }
  const parsed = validateRequest(body);
  if (!parsed.ok) return jsonResponse({ error: parsed.error }, 400, request);

  let access: MagicAccess;
  try {
    access = await getMagicAccess(email);
  } catch (err) {
    console.error('[Magic] Access check failed:', err);
    return jsonResponse({ error: 'Internal server error' }, 500, request);
  }
  // Spending caps come before the request caps, so a refused request does not
  // use up one of the account's daily requests.
  const spend = magicSpend.check(email);
  if (spend === 'total') {
    return jsonResponse({ error: 'Magic is paused until tomorrow. Please try again later.', code: 'paused' }, 429, request);
  }
  if (spend === 'account' && access.tier !== 'locked') {
    return jsonResponse({ error: 'Daily Magic limit reached. Try again tomorrow.', code: 'daily_limit' }, 429, request);
  }
  if (access.tier === 'locked') {
    return jsonResponse({ error: 'Magic tools are available after your first purchase.', code: 'upgrade_required' }, 402, request);
  }
  if (access.tier === 'trial') {
    if (!access.transcribed) {
      return jsonResponse({ error: 'Transcribe a video first, then Magic can work on it.', code: 'transcribe_first' }, 403, request);
    }
    if (!takeTrialSlots(email, ip)) {
      return jsonResponse({ error: 'Daily trial Magic limit reached. Buy hours for more.', code: 'trial_limit' }, 429, request);
    }
  } else if (!takeDailySlot(email)) {
    return jsonResponse({ error: 'Daily Magic limit reached. Try again tomorrow.', code: 'daily_limit' }, 429, request);
  }
  if (!groqClient) {
    return jsonResponse({ error: 'Magic is not configured' }, 503, request);
  }

  const messages = buildMessages(
    parsed.mode,
    parsed.mode === 'notes_merge' || parsed.mode === 'custom_merge'
      ? { partials: parsed.partials, prompt: parsed.prompt }
      : { lines: parsed.lines, prompt: parsed.prompt },
    parsed.language
  );
  const inputChars = messages[1].content.length;
  const started = Date.now();
  // A custom request can ask for more than the input (a translation into
  // another script, 30 quiz questions on a short part), so allow it more room.
  const baseBudget = outputTokenBudget(messages[1].content);
  const maxTokens = parsed.prompt ? Math.min(8000, Math.max(2000, Math.ceil(baseBudget * 1.5))) : baseBudget;
  const promptInfo = `${parsed.prompt ? ` prompt_chars=${parsed.prompt.length}` : ''}${access.tier === 'trial' ? ' trial=1' : ''}`;

  // 500, not 502: Cloudflare replaces 502 bodies with its own HTML page.
  let raw: unknown;
  let model: string;
  try {
    ({ raw, model } = await complete(messages, maxTokens, email));
  } catch {
    return jsonResponse({ error: 'Magic is temporarily unavailable. Please try again.', code: 'upstream' }, 500, request);
  }

  if (parsed.mode === 'custom' || parsed.mode === 'custom_merge') {
    // Merging combines answers that are already translated, so only the first
    // pass is compared with the transcript.
    const source = parsed.mode === 'custom' ? parsed.lines.map(l => l.text).join(' ') : '';
    const translate = parsed.mode === 'custom' && asksTranslation(parsed.prompt);
    const accept = (out: unknown): string | null => {
      const a = validateAnswer(out);
      return a && !(translate && copiedSource(source, a)) ? a : null;
    };
    let answer = accept(raw);
    let retried = false;
    const left = CHAIN_BUDGET_MS - (Date.now() - started);
    if (!answer && left > 10_000) {
      retried = true;
      try {
        ({ raw, model } = await complete(messages, maxTokens, email, { budgetMs: left, skip: model }));
        answer = accept(raw);
      } catch {
        // Keep the first failure.
      }
    }
    console.log(`[Magic] ${parsed.mode} model=${model} chars=${inputChars}${promptInfo} ok=${!!answer}${retried ? ' retried=1' : ''} ms=${Date.now() - started}`);
    if (!answer) return jsonResponse({ error: 'Could not answer. Please try again.', code: 'invalid_output' }, 500, request);
    return jsonResponse({ answer }, 200, request);
  }

  if (parsed.mode === 'notes' || parsed.mode === 'notes_merge') {
    // Notes have no per-line safety net, so a wrong-language answer is rejected
    // here. The same model tends to repeat it (120b wrote Japanese notes in
    // English in 3 of 4 eval runs), so ask the next model once, within budget.
    const source = parsed.mode === 'notes_merge'
      ? parsed.partials.map(p => [p.summary, ...p.key_points, ...p.terms.map(t => `${t.term} ${t.definition}`)].join(' ')).join(' ')
      : parsed.lines.map(l => l.text).join(' ');
    const accept = (answer: unknown): Notes | null => {
      const n = validateNotes(answer);
      return n && notesLanguageOk(source, n) ? n : null;
    };
    let notes = accept(raw);
    let retried = false;
    const left = CHAIN_BUDGET_MS - (Date.now() - started);
    if (!notes && left > 10_000) {
      retried = true;
      try {
        ({ raw, model } = await complete(messages, maxTokens, email, { budgetMs: left, skip: model }));
        notes = accept(raw);
      } catch {
        // Keep the first failure; the client falls back as before.
      }
    }
    console.log(`[Magic] ${parsed.mode} model=${model} chars=${inputChars} ok=${!!notes}${retried ? ' retried=1' : ''} ms=${Date.now() - started}`);
    if (!notes) return jsonResponse({ error: 'Could not build notes. Please try again.', code: 'invalid_output' }, 500, request);
    return jsonResponse({ notes }, 200, request);
  }

  const rejected: Rejection[] = [];
  const items = validateLineResults(parsed.mode, parsed.lines, raw, rejected, parsed.mode === 'custom_rewrite' && asksTranslation(parsed.prompt));
  const reasons = rejected.map(r => r.reason.split(' ')[0]).join(',');
  console.log(`[Magic] ${parsed.mode} model=${model} lines=${parsed.lines.length} applied=${items.length} chars=${inputChars}${promptInfo} ms=${Date.now() - started}${reasons ? ` rejected=${reasons}` : ''}`);
  return jsonResponse({ items, rejected }, 200, request);
}
