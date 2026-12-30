import { NextRequest } from 'next/server'
import { getDb } from '@/lib/db'
import { handlePreflight, jsonResponse, corsHeaders } from '@/lib/cors'
import { checkRateLimit, getClientIp } from '@/lib/rate-limit'
import { getActiveExtensionPromo } from '@/lib/coupons'

export const dynamic = 'force-dynamic'

export async function OPTIONS(request: NextRequest) {
  return handlePreflight(request)
}

export async function GET(request: NextRequest) {
  const ip = getClientIp(request)
  const rl = await checkRateLimit('promo', { requests: 60, window: '60 s' }, ip)
  if (!rl.success) {
    return jsonResponse({ error: 'Too many requests.' }, 429, request)
  }

  try {
    const promo = await getActiveExtensionPromo(getDb())
    return new Response(JSON.stringify(promo), {
      status: 200,
      headers: {
        ...corsHeaders(request),
        'Content-Type': 'application/json',
        'Cache-Control': 'public, max-age=300',
      },
    })
  } catch (err) {
    console.error('[Promo] DB error:', err)
    return new Response(JSON.stringify({ active: false }), {
      status: 200,
      headers: {
        ...corsHeaders(request),
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store',
      },
    })
  }
}
