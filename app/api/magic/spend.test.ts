import { describe, it, expect } from 'vitest'
import { costOf, spendTracker } from './spend'

const day = Date.UTC(2026, 10, 25, 10)

describe('costOf', () => {
  it('prices prompt and completion tokens (completion includes reasoning) per model', () => {
    expect(costOf('openai/gpt-oss-120b', { prompt_tokens: 1_000_000, completion_tokens: 1_000_000 })).toBeCloseTo(0.75)
    expect(costOf('qwen/qwen3.8-27b', { prompt_tokens: 1000, completion_tokens: 1000 })).toBeCloseTo(0.0048)
  })

  it('prices an unknown model at the most expensive known rate, and no usage at zero', () => {
    expect(costOf('someone/new-model', { prompt_tokens: 1000, completion_tokens: 1000 })).toBeCloseTo(0.0048)
    expect(costOf('openai/gpt-oss-120b', undefined)).toBe(0)
  })
})

describe('spendTracker', () => {
  it('stops an account at its daily budget, other accounts still pass', () => {
    const spend = spendTracker({ accountUsd: 1, totalUsd: 15 })
    expect(spend.check('a@x', day)).toBe('ok')
    spend.record('a@x', 0.6, day)
    expect(spend.check('a@x', day)).toBe('ok')
    spend.record('a@x', 0.45, day)
    expect(spend.check('a@x', day)).toBe('account')
    expect(spend.check('b@x', day)).toBe('ok')
  })

  it('pauses everyone once the whole service reaches its daily budget, until the next UTC day', () => {
    const spend = spendTracker({ accountUsd: 1, totalUsd: 2 })
    for (const email of ['a', 'b', 'c']) spend.record(email, 0.7, day)
    expect(spend.check('new@x', day)).toBe('total')
    expect(spend.check('new@x', Date.UTC(2026, 10, 26, 0, 1))).toBe('ok')
    expect(spend.check('a', Date.UTC(2026, 10, 26, 0, 1))).toBe('ok')
  })

  it('reports whether this record crossed the service budget, once', () => {
    const spend = spendTracker({ accountUsd: 1, totalUsd: 1 })
    expect(spend.record('a', 0.6, day)).toBe(false)
    expect(spend.record('b', 0.6, day)).toBe(true)
    expect(spend.record('c', 0.6, day)).toBe(false)
  })
})
