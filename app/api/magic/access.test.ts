import { describe, it, expect } from 'vitest'
import { decideMagicAccess, takeTrialSlots, TRIAL_DAILY_LIMIT, TRIAL_IP_DAILY_LIMIT } from './access'

const now = Date.UTC(2026, 10, 25, 12)
const daysAgo = (d: number) => new Date(now - d * 86_400_000)
const base = { is_unlimited: false, is_trial: false, paid: false, created_at: daysAgo(1), total_seconds_transcribed: 0, credits_seconds_remaining: 3600 }

describe('decideMagicAccess', () => {
  it('locks buyers whose hours are used up (or in debt), unless unlimited', () => {
    expect(decideMagicAccess({ ...base, paid: true, credits_seconds_remaining: '0' }, now).tier).toBe('locked')
    expect(decideMagicAccess({ ...base, paid: true, credits_seconds_remaining: -120 }, now).tier).toBe('locked')
    expect(decideMagicAccess({ ...base, paid: true, credits_seconds_remaining: null }, now).tier).toBe('locked')
    expect(decideMagicAccess({ ...base, paid: true, credits_seconds_remaining: '0.5' }, now).tier).toBe('paid')
    expect(decideMagicAccess({ ...base, is_unlimited: true, credits_seconds_remaining: 0 }, now).tier).toBe('paid')
  })

  it('locks a used-up buyer even if the account is still in its first 7 days as a trial', () => {
    expect(decideMagicAccess({ ...base, is_trial: true, paid: true, credits_seconds_remaining: 0, total_seconds_transcribed: 600 }, now).tier)
      .toBe('locked')
  })

  it('gives payers and unlimited users full access, even when they started as a trial', () => {
    expect(decideMagicAccess({ ...base, paid: true }, now)).toEqual({ tier: 'paid', transcribed: false })
    expect(decideMagicAccess({ ...base, is_unlimited: true }, now).tier).toBe('paid')
    expect(decideMagicAccess({ ...base, is_trial: true, paid: true, created_at: daysAgo(60) }, now).tier).toBe('paid')
  })

  it('gives a trial 7 days of Magic, whether or not its minutes are used up', () => {
    expect(decideMagicAccess({ ...base, is_trial: true, created_at: daysAgo(6.9), total_seconds_transcribed: 1800 }, now))
      .toEqual({ tier: 'trial', transcribed: true })
    expect(decideMagicAccess({ ...base, is_trial: true, created_at: daysAgo(7.1) }, now).tier).toBe('locked')
  })

  it('needs a minute of transcription before a trial can use Magic', () => {
    expect(decideMagicAccess({ ...base, is_trial: true, total_seconds_transcribed: 59 }, now).transcribed).toBe(false)
    expect(decideMagicAccess({ ...base, is_trial: true, total_seconds_transcribed: '60.5' }, now).transcribed).toBe(true)
  })

  it('locks free accounts, unknown users, and trials with no start date', () => {
    expect(decideMagicAccess(base, now).tier).toBe('locked')
    expect(decideMagicAccess(null, now).tier).toBe('locked')
    expect(decideMagicAccess({ ...base, is_trial: true, created_at: null }, now).tier).toBe('locked')
  })
})

describe('takeTrialSlots', () => {
  it('skips the network cap when the network is unknown', () => {
    for (let i = 0; i < TRIAL_IP_DAILY_LIMIT + 5; i++) expect(takeTrialSlots(`u${i}@trial`, 'unknown', now)).toBe(true)
  })

  it('caps each trial account per day', () => {
    for (let i = 0; i < TRIAL_DAILY_LIMIT; i++) expect(takeTrialSlots('t1@trial', `10.0.0.${i % 2}`, now)).toBe(true)
    expect(takeTrialSlots('t1@trial', '10.0.0.9', now)).toBe(false)
  })

  it('caps all trial accounts on one network per day', () => {
    let allowed = 0
    for (let i = 0; i < TRIAL_IP_DAILY_LIMIT + 10; i++) if (takeTrialSlots(`farm${i}@trial`, '203.0.113.7', now)) allowed++
    expect(allowed).toBe(TRIAL_IP_DAILY_LIMIT)
    expect(takeTrialSlots('other@trial', '203.0.113.8', now)).toBe(true)
  })

  it('does not use up an account slot when the network is over its cap', () => {
    const ip = '198.51.100.1'
    for (let i = 0; i < TRIAL_IP_DAILY_LIMIT; i++) takeTrialSlots(`f${i}@trial`, ip, now)
    expect(takeTrialSlots('late@trial', ip, now)).toBe(false)
    for (let i = 0; i < TRIAL_DAILY_LIMIT; i++) expect(takeTrialSlots('late@trial', '198.51.100.2', now)).toBe(true)
  })
})
