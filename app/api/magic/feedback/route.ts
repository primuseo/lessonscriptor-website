import { NextRequest } from 'next/server';
import { Resend } from 'resend';
import { formatFrom } from '@/lib/email-from';
import { requireAuth, isAuthError } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { handlePreflight, jsonResponse } from '@/lib/cors';
import { checkRateLimit } from '@/lib/rate-limit';
import { parseMagicFeedback } from './parse';

// Magic beta feedback from the extension: a thumbs up/down, an optional
// comment and which Magic tools the person used (counts only, never transcript
// text). The account email is stored only when the person ticks "you can email
// me", as the privacy page promises for feedback.

export async function OPTIONS(request: NextRequest) {
  return handlePreflight(request);
}

export async function POST(request: NextRequest) {
  const auth = await requireAuth(request);
  if (isAuthError(auth)) return auth;

  const rl = await checkRateLimit('magic-feedback', { requests: 5, window: '3600 s' }, auth.email);
  if (!rl.success) return jsonResponse({ error: 'Too many feedback submissions. Please try later.' }, 429, request);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: 'Invalid JSON' }, 400, request);
  }
  const fb = parseMagicFeedback(body);
  if (!fb) return jsonResponse({ error: 'Invalid feedback' }, 400, request);

  const email = fb.reply ? auth.email : null;
  const text = [fb.comment, `Magic used: ${fb.usage || 'unknown'}`].filter(Boolean).join('\n\n');
  try {
    await getDb()`
      INSERT INTO feedback (text, extension_version, lang, source, email, reason_code)
      VALUES (${text}, ${fb.version}, ${fb.lang}, 'magic-beta', ${email}, ${fb.rating})
    `;
  } catch (err) {
    console.error('[MagicFeedback] DB error:', err);
    return jsonResponse({ error: 'Internal error' }, 500, request);
  }
  console.log(`[MagicFeedback] rating=${fb.rating} comment=${fb.comment ? 1 : 0} reply=${fb.reply ? 1 : 0}`);

  const resendKey = process.env.RESEND_API_KEY;
  const toEmail = process.env.CONTACT_TO_EMAIL;
  if (resendKey && toEmail) {
    const fromEmail = process.env.CONTACT_FROM_EMAIL || 'noreply@lessonscriptor.com';
    const { error: sendError } = await new Resend(resendKey).emails.send({
      from: formatFrom(fromEmail),
      to: toEmail,
      ...(email ? { replyTo: email } : {}),
      subject: `Magic beta feedback ${fb.rating === 'good' ? '👍' : '👎'}${fb.comment ? `: ${fb.comment.slice(0, 50)}` : ''}`,
      text: `Rating: ${fb.rating}\nReply to: ${email || 'not allowed'}\nVersion: ${fb.version || '—'}\nLang: ${fb.lang || '—'}\n\n${text}`,
    }).catch(e => ({ error: e }));
    if (sendError) console.error('[MagicFeedback] Resend error:', sendError);
  } else {
    console.error('[MagicFeedback] Email not sent: RESEND_API_KEY or CONTACT_TO_EMAIL missing');
  }
  return jsonResponse({ ok: true }, 200, request);
}
