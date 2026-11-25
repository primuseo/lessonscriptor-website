import { describe, it, expect } from 'vitest'
import { dailyCounter } from './daily-counter'

describe('dailyCounter', () => {
  it('allows the limit per key and day, then refuses until the next UTC day', () => {
    const counter = dailyCounter(2)
    const day = Date.UTC(2026, 10, 25, 9)
    expect(counter.take('a', day)).toBe(true)
    expect(counter.take('a', day)).toBe(true)
    expect(counter.take('a', day)).toBe(false)
    expect(counter.take('b', day)).toBe(true)
    expect(counter.take('a', Date.UTC(2026, 10, 26, 0, 1))).toBe(true)
  })
})
