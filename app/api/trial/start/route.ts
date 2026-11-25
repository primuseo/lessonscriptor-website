import { NextRequest } from 'next/server';
import crypto from 'crypto';
import { getDb } from '@/lib/db';
import { handlePreflight, jsonResponse } from '@/lib/cors';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { dailyCounter } from '@/lib/daily-counter';

const TRIAL_SECONDS = 1800; // 30 minutes

// New trials per network per UTC day. checkRateLimit below is a no-op in
// production (no Upstash), so this is the limit that applies. Not 3: a campus
// can reach us from a single IP, and one lecture hall should not lock out the next.
const TRIALS_PER_NETWORK = 10;
const trialsByNetwork = dailyCounter(TRIALS_PER_NETWORK);

export async function OPTIONS(request: NextRequest) {
  return handlePreflight(request);
}

export async function POST(request: NextRequest) {
  const ip = getClientIp(request);
  const rl = await checkRateLimit('trial', { requests: 3, window: '24 h' }, ip);
  if (!rl.success || (ip !== 'unknown' && !trialsByNetwork.take(ip))) {
    return jsonResponse(
      { error: 'Too many trial requests from this network. Please buy a credit pack to continue.' },
      429,
      request
    );
  }

  let deviceId: string | null = null;
  try {
    const body = await request.json();
    if (typeof body?.device_id === 'string' && body.device_id.trim()) {
      deviceId = body.device_id.trim();
    }
  } catch {
    // No/invalid JSON body — fall back to IP-only gating (older extension builds
    // that predate the device id).
  }

  const sql = getDb();
  const licenseKey = crypto.randomUUID();
  const email = `trial-${crypto.randomUUID()}@trial.lessonscriptor.internal`;

  try {
    await sql`
      INSERT INTO users (email, credits_seconds_remaining, total_seconds_purchased, license_key, is_trial, trial_device_id)
      VALUES (${email}, ${TRIAL_SECONDS}, 0, ${licenseKey}, true, ${deviceId})
    `;
  } catch (err) {
    // 23505 = unique_violation. The partial unique index on trial_device_id
    // only fires for repeat device ids, so this can't be confused with any
    // other insert conflict.
    if (deviceId && (err as { code?: string })?.code === '23505') {
      return jsonResponse(
        { error: 'This device has already used its free trial. Please buy a credit pack to continue.' },
        403,
        request
      );
    }
    console.error('[Trial] DB error:', err);
    return jsonResponse({ error: 'Internal server error' }, 500, request);
  }

  return jsonResponse({
    ok: true,
    license_key: licenseKey,
    credits_seconds_remaining: TRIAL_SECONDS,
  }, 200, request);
}
