import { describe, it, expect } from 'vitest'
import fs from 'fs'
import path from 'path'
import { routing } from '@/navigation'

// Every locale must carry every key en.json has. A missing key renders as a raw
// key path or throws at build time. Array lengths may differ: some locales carry
// a longer or shorter FAQ than en (youtube.faq, otterAlt.faq), so items are
// compared only where both sides have them.
const dir = path.join(process.cwd(), 'messages')
const load = (l: string) => JSON.parse(fs.readFileSync(path.join(dir, `${l}.json`), 'utf8'))

function missing(en: unknown, other: unknown, at = ''): string[] {
  if (Array.isArray(en)) {
    if (!Array.isArray(other)) return [`${at}: not an array`]
    return en.slice(0, other.length).flatMap((v, i) => missing(v, other[i], `${at}[${i}]`))
  }
  if (en && typeof en === 'object') {
    if (!other || typeof other !== 'object') return [`${at}: not an object`]
    return Object.entries(en).flatMap(([k, v]) =>
      k in (other as Record<string, unknown>) ? missing(v, (other as Record<string, unknown>)[k], `${at}.${k}`) : [`${at}.${k}`]
    )
  }
  return typeof en === typeof other ? [] : [`${at}: ${typeof other}, en has ${typeof en}`]
}

describe('message files', () => {
  const en = load('en')
  for (const locale of routing.locales.filter((l) => l !== 'en')) {
    it(`${locale}.json has every key en.json has`, () => {
      expect(missing(en, load(locale))).toEqual([])
    })
  }
})
