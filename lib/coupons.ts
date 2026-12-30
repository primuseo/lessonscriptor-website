import crypto from 'crypto'
import type { getDb } from './db'
import {
  COUPON_CODE_RE,
  SUPPORTED_USER_LOCALES,
  normalizeStoredLocale,
  normalizeCouponCode,
  encodeClientReferenceId,
  parseClientReferenceId,
  effectivePackPricing,
} from './coupon-code'

export {
  COUPON_CODE_RE,
  SUPPORTED_USER_LOCALES,
  normalizeStoredLocale,
  normalizeCouponCode,
  encodeClientReferenceId,
  parseClientReferenceId,
  effectivePackPricing,
}

export type CouponKind = 'bonus_on_purchase' | 'free_hours'

export type CouponInvalidReason = 'not_found' | 'inactive' | 'expired' | 'exhausted'

export interface ValidCoupon {
  code: string
  kind: CouponKind
  seconds: number
  hours: number
  expiresAt: string | null
  label: string | null
}

export type ValidateCouponResult =
  | { valid: true; coupon: ValidCoupon }
  | { valid: false; reason: CouponInvalidReason }

export type ActiveExtensionPromo =
  | { active: false }
  | {
      active: true
      id: string
      code: string
      kind: 'bonus_on_purchase'
      bonusHours: number
      bonusSeconds: number
      expiresAt: string | null
    }

export type RedeemCouponArgs = {
  code: string
  expectedKind: CouponKind
  email: string
  referenceId: string
  txType: 'promo_bonus' | 'coupon_gift'
  locale?: string | null
}

export type RedeemCouponResult =
  | { applied: true; seconds: number; hours: number; licenseKey: string; isNewUser: boolean }
  | { applied: false; reason: 'unavailable' | 'already_redeemed' }

type SqlClient = ReturnType<typeof getDb>

const DEFAULT_EXTENSION_PROMO_CODE = '2027NEWYEAR'

function toIsoOrNull(val: unknown): string | null {
  if (!val) return null
  const date = val instanceof Date ? val : new Date(String(val))
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

export async function validateCoupon(
  sql: SqlClient,
  rawCode: string,
  now: Date = new Date()
): Promise<ValidateCouponResult> {
  const code = normalizeCouponCode(rawCode)
  if (!code) return { valid: false, reason: 'not_found' }

  const rows = await sql`
    SELECT code, kind, seconds, max_redemptions, redemptions_count, active, expires_at, label
    FROM coupons
    WHERE code = ${code}
    LIMIT 1
  `
  if (rows.length === 0) return { valid: false, reason: 'not_found' }

  const row = rows[0]
  if (row.active !== true) return { valid: false, reason: 'inactive' }

  const expiresAt = toIsoOrNull(row.expires_at)
  if (expiresAt && new Date(expiresAt).getTime() <= now.getTime()) {
    return { valid: false, reason: 'expired' }
  }

  const maxRedemptions = row.max_redemptions == null ? null : Number(row.max_redemptions)
  const redemptionsCount = Number(row.redemptions_count) || 0
  if (maxRedemptions !== null && redemptionsCount >= maxRedemptions) {
    return { valid: false, reason: 'exhausted' }
  }

  const seconds = Number(row.seconds)
  const hours = Math.round(seconds / 3600)

  return {
    valid: true,
    coupon: {
      code: String(row.code),
      kind: row.kind as CouponKind,
      seconds,
      hours,
      expiresAt,
      label: row.label ? String(row.label) : null,
    },
  }
}

export async function getActiveExtensionPromo(sql: SqlClient, now: Date = new Date()): Promise<ActiveExtensionPromo> {
  const envVal = process.env.ACTIVE_EXTENSION_PROMO_CODE
  let promoCode: string
  if (envVal !== undefined) {
    const trimmed = envVal.trim()
    const lowered = trimmed.toLowerCase()
    if (!trimmed || lowered === 'none' || lowered === 'off') {
      return { active: false }
    }
    promoCode = trimmed
  } else {
    promoCode = DEFAULT_EXTENSION_PROMO_CODE
  }

  const res = await validateCoupon(sql, promoCode, now)
  if (!res.valid || res.coupon.kind !== 'bonus_on_purchase') {
    return { active: false }
  }

  return {
    active: true,
    id: res.coupon.code,
    code: res.coupon.code,
    kind: 'bonus_on_purchase',
    bonusHours: res.coupon.hours,
    bonusSeconds: res.coupon.seconds,
    expiresAt: res.coupon.expiresAt,
  }
}

export async function redeemCouponAtomic(
  sql: SqlClient,
  { code: rawCode, expectedKind, email: rawEmail, referenceId, txType, locale }: RedeemCouponArgs
): Promise<RedeemCouponResult> {
  const code = normalizeCouponCode(rawCode)
  const email = rawEmail.trim().toLowerCase()
  if (!code || !email) return { applied: false, reason: 'unavailable' }

  // Step 1: Atomically reserve a redemption slot on the coupon row.
  const claimed = await sql`
    UPDATE coupons
    SET redemptions_count = redemptions_count + 1
    WHERE code = ${code}
      AND kind = ${expectedKind}
      AND active = true
      AND (expires_at IS NULL OR expires_at > NOW())
      AND (max_redemptions IS NULL OR redemptions_count < max_redemptions)
    RETURNING code, seconds, one_per_email, label
  `
  if (claimed.length === 0) {
    return { applied: false, reason: 'unavailable' }
  }

  const seconds = Number(claimed[0].seconds)
  const onePerEmail = claimed[0].one_per_email === true

  const rollbackCount = async () => {
    await sql`
      UPDATE coupons
      SET redemptions_count = GREATEST(0, redemptions_count - 1)
      WHERE code = ${code}
    `
  }

  // Step 2: Record redemption (enforcing uniqueness per email and reference_id).
  let insertedRedemption: readonly unknown[]
  try {
    insertedRedemption = await sql`
      INSERT INTO coupon_redemptions (coupon_code, user_email, reference_id, seconds, enforce_unique_email)
      VALUES (${code}, ${email}, ${referenceId}, ${seconds}, ${onePerEmail})
      ON CONFLICT DO NOTHING
      RETURNING id
    `
  } catch (err) {
    await rollbackCount()
    if ((err as { code?: string })?.code === '23505') {
      return { applied: false, reason: 'already_redeemed' }
    }
    throw err
  }

  if (insertedRedemption.length === 0) {
    await rollbackCount()
    return { applied: false, reason: 'already_redeemed' }
  }

  // Step 3: Record idempotent credit transaction.
  const txInserted = await sql`
    INSERT INTO credit_transactions (user_email, type, seconds, reference_id)
    VALUES (${email}, ${txType}, ${seconds}, ${referenceId})
    ON CONFLICT (reference_id) WHERE reference_id IS NOT NULL DO NOTHING
    RETURNING id
  `
  if (txInserted.length === 0) {
    await rollbackCount()
    return { applied: false, reason: 'already_redeemed' }
  }

  // Step 4: Grant credits without touching total_seconds_purchased (never count free/bonus hours as sales).
  const generatedKey = crypto.randomUUID()
  const storedLocale = normalizeStoredLocale(locale)
  const upserted = await sql`
    INSERT INTO users (email, credits_seconds_remaining, total_seconds_purchased, license_key, locale)
    VALUES (${email}, ${seconds}, 0, ${generatedKey}, ${storedLocale})
    ON CONFLICT (email) DO UPDATE
      SET credits_seconds_remaining = users.credits_seconds_remaining + ${seconds},
          license_key               = COALESCE(users.license_key, ${generatedKey}),
          locale                    = COALESCE(${storedLocale}, users.locale),
          credits_last_updated      = NOW()
    RETURNING license_key, (xmax = 0) AS is_new_user
  `

  const licenseKey = upserted[0]?.license_key ? String(upserted[0].license_key) : generatedKey
  const isNewUser = upserted[0]?.is_new_user === true

  return {
    applied: true,
    seconds,
    hours: Math.round(seconds / 3600),
    licenseKey,
    isNewUser,
  }
}
