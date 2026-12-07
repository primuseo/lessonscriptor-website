import { describe, it, expect } from 'vitest'
import { formatFrom } from '@/lib/email-from'

describe('formatFrom', () => {
  it('wraps a bare address with the sender name', () => {
    expect(formatFrom('contact@lessonscriptor.com')).toBe('LessonScriptor <contact@lessonscriptor.com>')
  })
  it('keeps a value that already has a sender name', () => {
    expect(formatFrom('LessonScriptor <contact@lessonscriptor.com>')).toBe('LessonScriptor <contact@lessonscriptor.com>')
  })
  it('trims whitespace', () => {
    expect(formatFrom('  contact@lessonscriptor.com ')).toBe('LessonScriptor <contact@lessonscriptor.com>')
  })
})
