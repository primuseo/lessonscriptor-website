import { describe, it, expect, vi, beforeEach } from 'vitest'

// One answer from the fake Groq costs $1.20 on gpt-oss-120b (2M completion tokens):
// over the $1 account budget in one go. The service budget is $3 here.
const { createMock, authed } = vi.hoisted(() => {
  process.env.GROQ_API_KEY = 'test-only'
  process.env.MAGIC_DAILY_USD = '3'
  return { createMock: vi.fn(), authed: { email: 'a@x.com' } }
})

vi.mock('openai', () => ({
  default: class { chat = { completions: { create: createMock } } },
}))
vi.mock('@/lib/auth', () => ({
  requireAuth: async () => ({ email: authed.email }),
  isAuthError: () => false,
}))
vi.mock('@/lib/rate-limit', () => ({
  checkRateLimit: async () => ({ success: true, headers: {} }),
  getClientIp: () => '203.0.113.9',
}))
vi.mock('./access', () => ({
  getMagicAccess: async () => ({ tier: 'paid', transcribed: true }),
  takeTrialSlots: () => true,
}))

import { POST } from './route'

const lines = [{ id: 'l1', text: 'mitochondria make energy for the cell' }]
const answer = {
  choices: [{ finish_reason: 'stop', message: { content: JSON.stringify({ items: [{ id: 'l1', paragraphs: ['Mitochondria make energy for the cell.'] }] }) } }],
  usage: { prompt_tokens: 0, completion_tokens: 2_000_000 },
}

function req() {
  return new Request('https://lessonscriptor.com/api/magic', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer k', Origin: 'chrome-extension://abc' },
    body: JSON.stringify({ mode: 'format', lines }),
  }) as unknown as Parameters<typeof POST>[0]
}

async function call(email: string) {
  authed.email = email
  const res = await POST(req())
  return { status: res.status, body: await res.json() }
}

beforeEach(() => { createMock.mockReset().mockResolvedValue(answer) })

describe('POST /api/magic spending caps', () => {
  it('stops an account once its answers cost $1 today, without calling the model', async () => {
    expect((await call('spender@x.com')).status).toBe(200)
    createMock.mockClear()
    const refused = await call('spender@x.com')
    expect(refused).toMatchObject({ status: 429, body: { code: 'daily_limit' } })
    expect(createMock).not.toHaveBeenCalled()
  })

  it('counts a cut-off answer too', async () => {
    createMock.mockResolvedValueOnce({ ...answer, choices: [{ finish_reason: 'length', message: { content: '' } }] })
    expect((await call('cutoff@x.com')).status).toBe(500)
    expect((await call('cutoff@x.com')).body.code).toBe('daily_limit')
  })

  it('pauses Magic for everyone once the service spent its daily budget', async () => {
    // Two accounts above spent $2.40; one more answer takes the day past $3.
    expect((await call('third@x.com')).status).toBe(200)
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
    createMock.mockClear()
    expect(await call('fresh@x.com')).toMatchObject({ status: 429, body: { code: 'paused' } })
    expect(createMock).not.toHaveBeenCalled()
    errors.mockRestore()
  })
})
