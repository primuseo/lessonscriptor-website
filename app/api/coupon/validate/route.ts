import { NextRequest } from 'next/server'
import { getDb } from '@/lib/db'
import { handlePreflight, jsonResponse } from '@/lib/cors'
import { checkRateLimit, getClientIp } from '@/lib/rate-limit'
import { normalizeCouponCode, validateCoupon } from '@/lib/coupons'

export const dynamic = 'force-dynamic'

export async function OPTIONS(request: NextRequest) {
  return handlePreflight(request)
}

export async function GET(request: NextRequest) {
  const ip = getClientIp(request)
  const rl = await checkRateLimit('coupon-validate', { requests: 30, window: '60 s' }, ip)
  if (!rl.success) {
    return jsonResponse({ valid: false, reason: 'rate_limited' }, 429, request)
  }

  const rawCode = new URL(request.url).searchParams.get('code')
  const code = normalizeCouponCode(rawCode)
  if (!code) {
    return jsonResponse({ valid: false, reason: 'not_found' }, 200, request)
  }

  try {
    const result = await validateCoupon(getDb(), code)
    if (!result.valid) {
      return jsonResponse({ valid: false, reason: result.reason }, 200, request)
    }

    const { coupon } = result
    return jsonResponse(
      {
        valid: true,
        code: coupon.code,
        kind: coupon.kind,
        hours: coupon.hours,
        seconds: coupon.seconds,
        expiresAt: coupon.expiresAt,
        label: coupon.label,
      },
      200,
      request
    )
  } catch (err) {
    console.error('[Coupon Validate] DB error:', err)
    return jsonResponse({ valid: false, reason: 'error' }, 500, request)
  }
}
