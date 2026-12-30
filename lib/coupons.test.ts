import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import {
  normalizeCouponCode,
  normalizeStoredLocale,
  encodeClientReferenceId,
  parseClientReferenceId,
  effectivePackPricing,
  validateCoupon,
  getActiveExtensionPromo,
  redeemCouponAtomic,
} from '@/lib/coupons'

type MockSql = ReturnType<typeof vi.fn>

function createSqlMock(): MockSql {
  return vi.fn()
}

describe('coupon code helpers', () => {
  it('normalizes valid coupon codes to uppercase trimmed form', () => {
    expect(normalizeCouponCode('  2027newyear  ')).toBe('2027NEWYEAR')
    expect(normalizeCouponCode('blog_5h-ok')).toBe('BLOG_5H-OK')
  })

  it('rejects invalid coupon code formats', () => {
    expect(normalizeCouponCode('ab')).toBeNull()
    expect(normalizeCouponCode('a'.repeat(33))).toBeNull()
    expect(normalizeCouponCode('bad code!')).toBeNull()
    expect(normalizeCouponCode(null)).toBeNull()
    expect(normalizeCouponCode(123)).toBeNull()
  })

  it('encodes client_reference_id with backwards compatibility when no coupon', () => {
    expect(encodeClientReferenceId('fr')).toBe('fr')
    expect(encodeClientReferenceId('fr', '')).toBe('fr')
    expect(encodeClientReferenceId('fr', 'bad!')).toBe('fr')
    expect(encodeClientReferenceId('fr', '2027newyear')).toBe('fr__2027NEWYEAR')
  })

  it('parses client_reference_id with and without a coupon', () => {
    expect(parseClientReferenceId('en')).toEqual({ locale: 'en', couponCode: null })
    expect(parseClientReferenceId('fr__2027newyear')).toEqual({ locale: 'fr', couponCode: '2027NEWYEAR' })
    expect(parseClientReferenceId('de__bad code!')).toEqual({ locale: 'de', couponCode: null })
    expect(parseClientReferenceId(undefined)).toEqual({ locale: 'en', couponCode: null })
  })

  it('normalizes supported user locales and rejects unsupported values', () => {
    expect(normalizeStoredLocale('FR')).toBe('fr')
    expect(normalizeStoredLocale(' pt ')).toBe('pt')
    expect(normalizeStoredLocale('xx')).toBeNull()
    expect(normalizeStoredLocale('')).toBeNull()
    expect(normalizeStoredLocale(undefined)).toBeNull()
  })

  it('recalculates total hours and effective per-hour price for bonus coupons', () => {
    expect(effectivePackPricing(5, 1, 5)).toEqual({ baseHours: 5, totalHours: 10, effectivePer: 0.5 })
    expect(effectivePackPricing(12, 0.8, 5)).toEqual({ baseHours: 15, totalHours: 20, effectivePer: 0.6 })
    expect(effectivePackPricing(21, 0.7, 5)).toEqual({ baseHours: 30, totalHours: 35, effectivePer: 0.6 })
    expect(effectivePackPricing(12, 0.8, 0)).toEqual({ baseHours: 15, totalHours: 15, effectivePer: 0.8 })
  })
})

describe('validateCoupon', () => {
  const now = new Date('2027-01-10T12:00:00Z')

  it('returns valid coupon details when active, unexpired, and below cap', async () => {
    const sql = createSqlMock()
    sql.mockResolvedValueOnce([{
      code: '2027NEWYEAR',
      kind: 'bonus_on_purchase',
      seconds: 18000,
      max_redemptions: 100,
      redemptions_count: 10,
      active: true,
      expires_at: '2027-01-31T23:59:59Z',
      label: 'New Year 2027',
    }])

    const res = await validateCoupon(sql as never, '2027newyear', now)
    expect(res).toEqual({
      valid: true,
      coupon: {
        code: '2027NEWYEAR',
        kind: 'bonus_on_purchase',
        seconds: 18000,
        hours: 5,
        expiresAt: '2027-01-31T23:59:59.000Z',
        label: 'New Year 2027',
      },
    })
  })

  it('returns not_found for malformed code without querying DB', async () => {
    const sql = createSqlMock()
    const res = await validateCoupon(sql as never, 'x!', now)
    expect(res).toEqual({ valid: false, reason: 'not_found' })
    expect(sql).not.toHaveBeenCalled()
  })

  it('returns not_found when missing in DB', async () => {
    const sql = createSqlMock().mockResolvedValueOnce([])
    expect(await validateCoupon(sql as never, 'MISSING', now)).toEqual({ valid: false, reason: 'not_found' })
  })

  it('returns inactive when active is false', async () => {
    const sql = createSqlMock().mockResolvedValueOnce([{
      code: 'OFFCODE',
      kind: 'free_hours',
      seconds: 10800,
      max_redemptions: null,
      redemptions_count: 0,
      active: false,
      expires_at: null,
      label: null,
    }])
    expect(await validateCoupon(sql as never, 'OFFCODE', now)).toEqual({ valid: false, reason: 'inactive' })
  })

  it('returns expired when expires_at is in the past', async () => {
    const sql = createSqlMock().mockResolvedValueOnce([{
      code: 'OLDCODE',
      kind: 'bonus_on_purchase',
      seconds: 18000,
      max_redemptions: null,
      redemptions_count: 0,
      active: true,
      expires_at: '2027-01-01T00:00:00Z',
      label: null,
    }])
    expect(await validateCoupon(sql as never, 'OLDCODE', now)).toEqual({ valid: false, reason: 'expired' })
  })

  it('returns exhausted when redemptions_count >= max_redemptions', async () => {
    const sql = createSqlMock().mockResolvedValueOnce([{
      code: 'CAP50',
      kind: 'free_hours',
      seconds: 10800,
      max_redemptions: 50,
      redemptions_count: 50,
      active: true,
      expires_at: null,
      label: null,
    }])
    expect(await validateCoupon(sql as never, 'CAP50', now)).toEqual({ valid: false, reason: 'exhausted' })
  })
})

describe('getActiveExtensionPromo', () => {
  const originalEnv = process.env.ACTIVE_EXTENSION_PROMO_CODE
  const now = new Date('2027-01-10T12:00:00Z')

  beforeEach(() => {
    delete process.env.ACTIVE_EXTENSION_PROMO_CODE
  })

  afterEach(() => {
    if (originalEnv === undefined) delete process.env.ACTIVE_EXTENSION_PROMO_CODE
    else process.env.ACTIVE_EXTENSION_PROMO_CODE = originalEnv
  })

  it('defaults to 2027NEWYEAR and returns active promo info', async () => {
    const sql = createSqlMock().mockResolvedValueOnce([{
      code: '2027NEWYEAR',
      kind: 'bonus_on_purchase',
      seconds: 18000,
      max_redemptions: null,
      redemptions_count: 3,
      active: true,
      expires_at: '2027-01-31T23:59:59Z',
      label: 'New Year',
    }])

    expect(await getActiveExtensionPromo(sql as never, now)).toEqual({
      active: true,
      id: '2027NEWYEAR',
      code: '2027NEWYEAR',
      kind: 'bonus_on_purchase',
      bonusHours: 5,
      bonusSeconds: 18000,
      expiresAt: '2027-01-31T23:59:59.000Z',
    })
  })

  it('returns inactive when explicitly disabled via env', async () => {
    for (const val of ['', 'none', 'off', 'OFF']) {
      process.env.ACTIVE_EXTENSION_PROMO_CODE = val
      const sql = createSqlMock()
      expect(await getActiveExtensionPromo(sql as never, now)).toEqual({ active: false })
      expect(sql).not.toHaveBeenCalled()
    }
  })

  it('uses ACTIVE_EXTENSION_PROMO_CODE override when set', async () => {
    process.env.ACTIVE_EXTENSION_PROMO_CODE = 'SPRING5'
    const sql = createSqlMock().mockResolvedValueOnce([{
      code: 'SPRING5',
      kind: 'bonus_on_purchase',
      seconds: 18000,
      max_redemptions: null,
      redemptions_count: 0,
      active: true,
      expires_at: null,
      label: 'Spring',
    }])

    const res = await getActiveExtensionPromo(sql as never, now)
    expect(res).toMatchObject({ active: true, code: 'SPRING5', id: 'SPRING5', bonusHours: 5 })
  })

  it('returns inactive when promo is expired or wrong kind', async () => {
    const sql1 = createSqlMock().mockResolvedValueOnce([{
      code: '2027NEWYEAR',
      kind: 'bonus_on_purchase',
      seconds: 18000,
      max_redemptions: null,
      redemptions_count: 0,
      active: true,
      expires_at: '2026-12-01T00:00:00Z',
      label: null,
    }])
    expect(await getActiveExtensionPromo(sql1 as never, now)).toEqual({ active: false })

    const sql2 = createSqlMock().mockResolvedValueOnce([{
      code: '2027NEWYEAR',
      kind: 'free_hours',
      seconds: 18000,
      max_redemptions: 50,
      redemptions_count: 0,
      active: true,
      expires_at: null,
      label: null,
    }])
    expect(await getActiveExtensionPromo(sql2 as never, now)).toEqual({ active: false })
  })
})

describe('redeemCouponAtomic', () => {
  it('claims a slot, inserts redemption + transaction, and upserts user without touching total_seconds_purchased', async () => {
    const sql = createSqlMock()
      .mockResolvedValueOnce([{ code: 'BLOG5', seconds: 18000, one_per_email: true, label: 'Blog' }]) // slot claim
      .mockResolvedValueOnce([{ id: 1 }]) // coupon_redemptions insert
      .mockResolvedValueOnce([{ id: 9 }]) // credit_transactions insert
      .mockResolvedValueOnce([{ license_key: 'existing-key-uuid', is_new_user: false }]) // users upsert

    const res = await redeemCouponAtomic(sql as never, {
      code: 'blog5',
      expectedKind: 'free_hours',
      email: 'Student@Example.com ',
      referenceId: 'redeem:BLOG5:student@example.com',
      txType: 'coupon_gift',
      locale: 'FR',
    })

    expect(res).toEqual({
      applied: true,
      seconds: 18000,
      hours: 5,
      licenseKey: 'existing-key-uuid',
      isNewUser: false,
    })

    // Ensure total_seconds_purchased is never incremented on conflict and normalized locale is saved
    const upsertQuery = (sql.mock.calls[3][0] as readonly string[]).join(' ')
    expect(upsertQuery).toContain('total_seconds_purchased')
    expect(upsertQuery).not.toMatch(/total_seconds_purchased\s*=\s*users\.total_seconds_purchased\s*\+/)
    expect(upsertQuery).toContain('locale')
    expect(sql.mock.calls[3].slice(1)).toContain('fr')
  })

  it('returns unavailable when slot claim matches no coupon', async () => {
    const sql = createSqlMock().mockResolvedValueOnce([])
    const res = await redeemCouponAtomic(sql as never, {
      code: 'MISSING',
      expectedKind: 'free_hours',
      email: 'a@example.com',
      referenceId: 'redeem:MISSING:a@example.com',
      txType: 'coupon_gift',
    })
    expect(res).toEqual({ applied: false, reason: 'unavailable' })
    expect(sql).toHaveBeenCalledTimes(1)
  })

  it('rolls back counter and returns already_redeemed when redemption insert returns empty', async () => {
    const sql = createSqlMock()
      .mockResolvedValueOnce([{ code: '2027NEWYEAR', seconds: 18000, one_per_email: true, label: null }])
      .mockResolvedValueOnce([]) // ON CONFLICT DO NOTHING
      .mockResolvedValueOnce([]) // rollback UPDATE

    const res = await redeemCouponAtomic(sql as never, {
      code: '2027NEWYEAR',
      expectedKind: 'bonus_on_purchase',
      email: 'a@example.com',
      referenceId: 'promo:cs_test_1',
      txType: 'promo_bonus',
    })
    expect(res).toEqual({ applied: false, reason: 'already_redeemed' })
    expect(sql).toHaveBeenCalledTimes(3)
    const rollbackQuery = (sql.mock.calls[2][0] as readonly string[]).join(' ')
    expect(rollbackQuery).toContain('GREATEST(0, redemptions_count - 1)')
  })

  it('rolls back counter and returns already_redeemed on Postgres 23505', async () => {
    const dupErr = Object.assign(new Error('duplicate'), { code: '23505' })
    const sql = createSqlMock()
      .mockResolvedValueOnce([{ code: '2027NEWYEAR', seconds: 18000, one_per_email: true, label: null }])
      .mockRejectedValueOnce(dupErr)
      .mockResolvedValueOnce([])

    const res = await redeemCouponAtomic(sql as never, {
      code: '2027NEWYEAR',
      expectedKind: 'bonus_on_purchase',
      email: 'a@example.com',
      referenceId: 'promo:cs_test_1',
      txType: 'promo_bonus',
    })
    expect(res).toEqual({ applied: false, reason: 'already_redeemed' })
    expect(sql).toHaveBeenCalledTimes(3)
  })
})
