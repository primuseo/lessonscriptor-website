import { MetadataRoute } from 'next'
import { BLOG_SLUGS } from '@/content/blog/_registry'
import { BLOG_LOCALES, getLocalizedSlug } from '@/content/blog/_slug-map'
import { getPathname } from '@/navigation'
import { getPost } from '@/lib/blog'
import { LOCALES, SITE_URL } from '@/lib/seo'
import { PRIVACY_UPDATED, TERMS_UPDATED, isoFromEnglishDate } from '@/lib/legal-dates'
import enMessages from '@/messages/en.json'

// Every indexable page in every locale, each URL exactly as its canonical tag
// states it (no redirects).
//
// lastModified is only set where a real date exists: a blog post's
// updated_at (or published_at), the newest post for the blog index, the newest
// release for What's New, and the legal pages' "Last updated" date. Other pages
// have no truthful date at build time (.git is not in the Docker build), so they
// carry none: a build-day date on every URL teaches Google to ignore lastmod.
// No priority or changefreq: Google ignores both.

type Href = Parameters<typeof getPathname>[0]['href']
type Locale = (typeof LOCALES)[number]

const STATIC_PAGES = [
  '/',
  '/transcribe-youtube-video',
  '/live-captions-chrome',
  '/transcribe-video-to-text',
  '/lecture-transcription',
  '/compare/otter-ai-alternative',
  '/for-adhd-students',
  '/for-teachers',
  '/blog',
  '/whats-new',
  '/contact',
  '/privacy',
  '/terms',
  '/onboarding',
  '/offers',
] as const

const day = (iso?: string) => iso?.slice(0, 10)
const newest = (dates: (string | undefined)[]) => dates.filter((d): d is string => !!d).sort().pop()

/** Date a blog post last changed in this locale. */
function postDate(slug: string, locale: string): string | undefined {
  const post = getPost(slug, locale)
  return day(post?.updated_at || post?.published_at)
}

/** The newest release on What's New. Releases are the same in every locale; the English dates parse. */
function latestReleaseDate(): string | undefined {
  const releases = (enMessages as unknown as { whatsNew?: { releases?: { date: string }[] } }).whatsNew?.releases ?? []
  return newest(releases.map((r) => isoFromEnglishDate(r.date)))
}

function pageDate(page: (typeof STATIC_PAGES)[number], locale: string): string | undefined {
  if (page === '/blog') return newest(BLOG_SLUGS.map((s) => postDate(s, locale)))
  if (page === '/whats-new') return latestReleaseDate()
  if (page === '/privacy') return PRIVACY_UPDATED
  if (page === '/terms') return TERMS_UPDATED
  return undefined
}

const withDate = (url: string, lastModified?: string): MetadataRoute.Sitemap[number] =>
  lastModified ? { url, lastModified } : { url }

export default function sitemap(): MetadataRoute.Sitemap {
  const out: MetadataRoute.Sitemap = []
  for (const locale of LOCALES) {
    const hasBlog = (BLOG_LOCALES as readonly string[]).includes(locale)
    for (const page of STATIC_PAGES) {
      // A locale without translated posts has no blog of its own (it redirects to /en/blog).
      if (page === '/blog' && !hasBlog) continue
      // getPathname resolves localized paths (e.g. /fr/sous-titres-en-direct-chrome).
      // The home page's canonical is /<locale> with no trailing slash.
      const url = page === '/' ? `${SITE_URL}/${locale}` : `${SITE_URL}${getPathname({ locale: locale as Locale, href: page as Href })}`
      out.push(withDate(url, pageDate(page, locale)))
    }
    for (const slug of hasBlog ? BLOG_SLUGS : []) {
      out.push(withDate(`${SITE_URL}/${locale}/blog/${getLocalizedSlug(slug, locale)}`, postDate(slug, locale)))
    }
  }
  return out
}
