import { NextRequest } from 'next/server'
import { getDb } from '@/lib/db'
import { handlePreflight, jsonResponse } from '@/lib/cors'
import { checkRateLimit, getClientIp } from '@/lib/rate-limit'
import { dailyCounter } from '@/lib/daily-counter'
import { normalizeCouponCode, validateCoupon, redeemCouponAtomic } from '@/lib/coupons'
import { sendCouponGiftEmail } from '@/lib/welcome-email'

export const dynamic = 'force-dynamic'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
// Production runs without Upstash, so dailyCounter is the per-network limit that applies.
const redemptionsByNetwork = dailyCounter(20)

export async function OPTIONS(request: NextRequest) {
  return handlePreflight(request)
}

export async function POST(request: NextRequest) {
  const ip = getClientIp(request)
  const rl = await checkRateLimit('coupon-redeem', { requests: 5, window: '60 s' }, ip)
  if (!rl.success || (ip !== 'unknown' && !redemptionsByNetwork.take(ip))) {
    return jsonResponse({ error: 'rate_limited' }, 429, request)
  }

  let body: { code?: unknown; email?: unknown; locale?: unknown }
  try {
    body = await request.json()
  } catch {
    return jsonResponse({ error: 'invalid_json' }, 400, request)
  }

  const code = normalizeCouponCode(body?.code)
  if (!code) {
    return jsonResponse({ error: 'invalid_code' }, 400, request)
  }

  const rawEmail = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : ''
  if (!rawEmail || rawEmail.length > 254 || !EMAIL_RE.test(rawEmail)) {
    return jsonResponse({ error: 'invalid_email' }, 400, request)
  }

  const sql = getDb()

  try {
    const check = await validateCoupon(sql, code)
    if (!check.valid) {
      const status = check.reason === 'not_found' ? 404 : 410
      return jsonResponse({ error: 'coupon_unavailable', reason: check.reason }, status, request)
    }

    if (check.coupon.kind === 'bonus_on_purchase') {
      return jsonResponse(
        { error: 'purchase_coupon_only', code: check.coupon.code, hours: check.coupon.hours },
        400,
        request
      )
    }

    const redeemed = await redeemCouponAtomic(sql, {
      code,
      expectedKind: 'free_hours',
      email: rawEmail,
      referenceId: `redeem:${code}:${rawEmail}`,
      txType: 'coupon_gift',
      locale: typeof body?.locale === 'string' ? body.locale : null,
    })

    if (!redeemed.applied) {
      if (redeemed.reason === 'already_redeemed') {
        return jsonResponse({ error: 'already_redeemed' }, 409, request)
      }
      return jsonResponse({ error: 'coupon_unavailable' }, 410, request)
    }

    try {
      await sendCouponGiftEmail({
        email: rawEmail,
        locale: body?.locale,
        licenseKey: redeemed.licenseKey,
        hours: redeemed.hours,
        code,
      })
    } catch (err) {
      console.error(`[Coupon Redeem] email failed for ${rawEmail} (${code}):`, err)
      return jsonResponse({ error: 'email_failed' }, 502, request)
    }

    // Security: never return license_key in the HTTP response (prevents leaking
    // existing users' keys or farming keys with arbitrary email addresses).
    return jsonResponse({ ok: true, hours: redeemed.hours, delivery: 'email' }, 200, request)
  } catch (err) {
    console.error('[Coupon Redeem] DB error:', err)
    return jsonResponse({ error: 'internal_error' }, 500, request)
  }
}
