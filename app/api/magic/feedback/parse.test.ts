import { describe, it, expect } from 'vitest'
import { parseMagicFeedback } from './parse'

describe('parseMagicFeedback', () => {
  it('accepts a rating with comment, usage and reply consent', () => {
    expect(parseMagicFeedback({
      rating: 'bad', comment: '  Translation stayed in English ', usage: { custom: 3, format: 1 }, reply: true, version: '1.1.5', lang: 'fr',
    })).toEqual({ rating: 'bad', comment: 'Translation stayed in English', usage: 'custom 3, format 1', reply: true, version: '1.1.5', lang: 'fr' })
  })
  it('rejects a missing or unknown rating', () => {
    expect(parseMagicFeedback({ comment: 'hi' })).toBeNull()
    expect(parseMagicFeedback({ rating: 'meh' })).toBeNull()
    expect(parseMagicFeedback(null)).toBeNull()
  })
  it('drops unknown tools and bad counts, and only a literal true allows a reply', () => {
    const fb = parseMagicFeedback({ rating: 'good', usage: { notes: 2, hack: 5, format: -1, cleanup: 1.5 }, reply: 'yes' })
    expect(fb?.usage).toBe('notes 2')
    expect(fb?.reply).toBe(false)
    expect(fb?.comment).toBe('')
  })
})
