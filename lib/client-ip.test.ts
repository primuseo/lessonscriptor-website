import { describe, it, expect } from 'vitest'
import { getClientIp } from './rate-limit'

const req = (headers: Record<string, string>) => new Request('https://lessonscriptor.com/api/x', { headers })

describe('getClientIp', () => {
  it('trusts Cloudflare\'s CF-Connecting-IP over a client-sent X-Forwarded-For', () => {
    expect(getClientIp(req({ 'cf-connecting-ip': '203.0.113.5', 'x-forwarded-for': '1.1.1.1, 172.68.0.1' }))).toBe('203.0.113.5')
  })

  it('falls back to X-Forwarded-For, then X-Real-IP, then "unknown"', () => {
    expect(getClientIp(req({ 'x-forwarded-for': '198.51.100.2, 10.0.0.1' }))).toBe('198.51.100.2')
    expect(getClientIp(req({ 'x-real-ip': '198.51.100.3' }))).toBe('198.51.100.3')
    expect(getClientIp(req({}))).toBe('unknown')
  })
})
