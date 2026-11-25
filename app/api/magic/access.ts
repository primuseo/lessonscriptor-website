// Who may use Magic, shared by /api/magic (to allow or refuse) and
// /api/user/status (so the extension shows the button in the right state).
//
// Buyers get full access while they have hours left (unlimited users always),
// so running out is one more reason to top up. Trials get it for 7 days, so a student who used all
// 30 minutes on one lecture can still try Magic on it, but only after
// transcribing something: a fresh trial needs no signup, so without that check
// it would be a free chatbot for pasted text. Trial use is also capped per
// account and per network, in memory like daily-cap.ts (checkRateLimit is a
// no-op in production, and trials are only unique per device id).

import { getDb } from '@/lib/db'

export const TRIAL_DAYS = 7
export const TRIAL_MIN_TRANSCRIBED_SECONDS = 60
export const TRIAL_DAILY_LIMIT = 40
// High enough for a campus behind one IP; still bounds a farm of fake trials.
export const TRIAL_IP_DAILY_LIMIT = 200

export type MagicTier = 'paid' | 'trial' | 'locked'
export type MagicAccess = { tier: MagicTier; transcribed: boolean }
export type AccessRow = {
  is_unlimited: boolean | null
  is_trial: boolean | null
  paid: boolean | null
  created_at: Date | string | null
  total_seconds_transcribed: number | string | null
  credits_seconds_remaining: number | string | null
}

export function decideMagicAccess(row: AccessRow | null, now = Date.now()): MagicAccess {
  const transcribed = (parseFloat(String(row?.total_seconds_transcribed ?? 0)) || 0) >= TRIAL_MIN_TRANSCRIBED_SECONDS
  if (!row) return { tier: 'locked', transcribed }
  if (row.is_unlimited === true) return { tier: 'paid', transcribed }
  // A buyer who used up their hours (or is in the transcription grace debt) is
  // locked, even if the account began as a trial less than 7 days ago.
  if (row.paid === true) {
    const hoursLeft = (parseFloat(String(row.credits_seconds_remaining ?? 0)) || 0) > 0
    return { tier: hoursLeft ? 'paid' : 'locked', transcribed }
  }
  const started = row.created_at ? new Date(row.created_at).getTime() : NaN
  if (row.is_trial === true && now - started < TRIAL_DAYS * 86_400_000) return { tier: 'trial', transcribed }
  return { tier: 'locked', transcribed }
}

export async function getMagicAccess(email: string): Promise<MagicAccess> {
  const sql = getDb()
  const rows = await sql`
    SELECT is_unlimited, is_trial, created_at, total_seconds_transcribed, credits_seconds_remaining,
           EXISTS (SELECT 1 FROM credit_transactions WHERE user_email = ${email} AND type = 'purchase') AS paid
    FROM users WHERE email = ${email}
  `
  return decideMagicAccess((rows[0] as AccessRow | undefined) ?? null)
}

const accounts = new Map<string, { day: number; count: number }>()
const networks = new Map<string, { day: number; count: number }>()

function used(map: Map<string, { day: number; count: number }>, key: string, day: number): number {
  const entry = map.get(key)
  return entry && entry.day === day ? entry.count : 0
}

// Takes one trial request for this account and network, or none if either is
// over its daily cap (so a capped network does not use up the account's slots).
export function takeTrialSlots(email: string, ip: string, now = Date.now()): boolean {
  const day = Math.floor(now / 86_400_000)
  const account = used(accounts, email, day)
  // An unknown network would put everyone in one bucket, so it is not capped.
  const network = ip === 'unknown' ? 0 : used(networks, ip, day)
  if (account >= TRIAL_DAILY_LIMIT || network >= TRIAL_IP_DAILY_LIMIT) return false
  for (const map of [accounts, networks]) if (map.size > 10_000) map.clear()
  accounts.set(email, { day, count: account + 1 })
  if (ip !== 'unknown') networks.set(ip, { day, count: network + 1 })
  return true
}
