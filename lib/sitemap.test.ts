import { describe, it, expect } from 'vitest'
import fs from 'fs'
import path from 'path'
import sitemap from '@/app/sitemap'
import { BLOG_SLUGS } from '@/content/blog/_registry'
import { BLOG_LOCALES, getLocalizedSlug } from '@/content/blog/_slug-map'
import { LOCALES, SITE_URL } from '@/lib/seo'
import { PRIVACY_UPDATED, TERMS_UPDATED, isoFromEnglishDate, legalDate } from '@/lib/legal-dates'

const entries = sitemap()
const byUrl = new Map(entries.map((e) => [e.url, e]))
const STATIC_PAGE_COUNT = 15

describe('sitemap.xml', () => {
  it('lists every page in every locale, once', () => {
    // Locales without translated posts (it) list neither the blog index nor posts.
    const noBlog = LOCALES.length - BLOG_LOCALES.length
    expect(entries).toHaveLength(STATIC_PAGE_COUNT * LOCALES.length - noBlog + BLOG_SLUGS.length * BLOG_LOCALES.length)
    expect(byUrl.size).toBe(entries.length)
  })

  it('has only locale-prefixed URLs on the site, the home page without a trailing slash', () => {
    for (const e of entries) expect(e.url).toMatch(new RegExp(`^${SITE_URL}/(${LOCALES.join('|')})(/|$)`))
    for (const l of LOCALES) expect(byUrl.has(`${SITE_URL}/${l}`)).toBe(true)
    expect(entries.some((e) => e.url.endsWith('/'))).toBe(false)
  })

  it('uses the localized paths, so no URL redirects', () => {
    expect(byUrl.has(`${SITE_URL}/fr/etudiants-tdah`)).toBe(true)
    expect(byUrl.has(`${SITE_URL}/de/lehrer`)).toBe(true)
    expect(byUrl.has(`${SITE_URL}/fr/sous-titres-en-direct-chrome`)).toBe(true)
    expect(byUrl.has(`${SITE_URL}/fr/live-captions-chrome`)).toBe(false)
    expect(byUrl.has(`${SITE_URL}/it/sbobinare-lezioni`)).toBe(true)
    expect(byUrl.has(`${SITE_URL}/it/lecture-transcription`)).toBe(false)
    expect(byUrl.has(`${SITE_URL}/fr/offres`)).toBe(true)
    expect(byUrl.has(`${SITE_URL}/de/angebote`)).toBe(true)
  })

  it('lists no Italian blog URLs while the posts are English only', () => {
    expect(BLOG_LOCALES).not.toContain('it')
    expect(entries.some((e) => e.url.startsWith(`${SITE_URL}/it/blog`))).toBe(false)
    expect(byUrl.has(`${SITE_URL}/it`)).toBe(true)
  })

  it('leaves out noindex and utility pages', () => {
    for (const e of entries) expect(e.url).not.toMatch(/\/(uninstall|thank-you)(\/|$)|\/api\//)
  })

  it('has no priority or changefreq (Google ignores both)', () => {
    for (const e of entries) {
      expect(e).not.toHaveProperty('priority')
      expect(e).not.toHaveProperty('changeFrequency')
    }
  })

  it('dates a blog post by its own updated_at, per locale', () => {
    for (const locale of ['en', 'fr', 'zh']) {
      const slug = 'note-taking-methods'
      const json = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'content/blog', slug, `${locale}.json`), 'utf8'))
      const url = `${SITE_URL}/${locale}/blog/${getLocalizedSlug(slug, locale)}`
      expect(byUrl.get(url)?.lastModified).toBe((json.updated_at || json.published_at).slice(0, 10))
    }
  })

  it('dates the blog index by its newest post', () => {
    const posts = entries.filter((e) => e.url.startsWith(`${SITE_URL}/en/blog/`))
    const newest = posts.map((e) => String(e.lastModified)).sort().pop()
    expect(byUrl.get(`${SITE_URL}/en/blog`)?.lastModified).toBe(newest)
  })

  it('dates the legal pages and What\'s New from their own dates, and nothing else from the build day', () => {
    expect(byUrl.get(`${SITE_URL}/fr/privacy`)?.lastModified).toBe(PRIVACY_UPDATED)
    expect(byUrl.get(`${SITE_URL}/de/terms`)?.lastModified).toBe(TERMS_UPDATED)
    expect(byUrl.get(`${SITE_URL}/en/whats-new`)?.lastModified).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(byUrl.get(`${SITE_URL}/en`)?.lastModified).toBeUndefined()
    expect(byUrl.get(`${SITE_URL}/en/live-captions-chrome`)?.lastModified).toBeUndefined()
  })
})

describe('legal dates', () => {
  it('round-trips between ISO and the English date the pages show', () => {
    expect(legalDate('2026-04-27')).toBe('April 27, 2026')
    expect(isoFromEnglishDate('November 28, 2026')).toBe('2026-11-28')
    expect(isoFromEnglishDate('28 novembre 2026')).toBeUndefined()
  })
})
