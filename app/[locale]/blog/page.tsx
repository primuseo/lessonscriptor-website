import { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getTranslations, unstable_setRequestLocale } from 'next-intl/server'
import { getAllPostsMeta } from '@/lib/blog'
import { BLOG_CATEGORIES } from '@/content/blog/_registry'
import CategoryFilter from '@/components/blog/CategoryFilter'
import CTASection from '@/components/CTASection'
import { BLOG_LOCALES } from '@/content/blog/_slug-map'

// Only locales with translated posts (see BLOG_LOCALES); the middleware sends the
// others to /en/blog.
const LOCALES: readonly string[] = BLOG_LOCALES

export function generateStaticParams() {
  return LOCALES.map((locale) => ({ locale }))
}

export async function generateMetadata({
  params: { locale },
}: {
  params: { locale: string }
}): Promise<Metadata> {
  const t = await getTranslations('blog.hub')
  const base = `https://lessonscriptor.com/${locale}`
  return {
    title: t('metaTitle'),
    description: t('metaDesc'),
    openGraph: {
      title: t('metaTitle'),
      description: t('metaDesc'),
      type: 'website',
      url: `${base}/blog`,
    },
    alternates: {
      canonical: `${base}/blog`,
      languages: {
        ...Object.fromEntries(
          LOCALES.map((l) => [
            l,
            `https://lessonscriptor.com/${l}/blog`,
          ])
        ),
        'x-default': 'https://lessonscriptor.com/en/blog',
      },
    },
  }
}

export default async function BlogHubPage({
  params: { locale },
}: {
  params: { locale: string }
}) {
  if (!LOCALES.includes(locale)) notFound()
  unstable_setRequestLocale(locale)
  const t = await getTranslations('blog.hub')
  const posts = getAllPostsMeta(locale)

  const categories = Array.from(new Set(posts.map((p) => p.category_tag))).filter((c) =>
    (BLOG_CATEGORIES as readonly string[]).includes(c)
  )

  return (
    <>
      <section className="max-w-6xl mx-auto px-4 py-14">
        <div className="text-center mb-12">
          <p className="eyebrow text-accent font-semibold text-xs tracking-widest uppercase mb-3">
            {t('eyebrow')}
          </p>
          <h1 className="font-serif text-3xl md:text-4xl font-semibold text-foreground mb-4">
            {t('title')}
          </h1>
          <p className="text-foreground/50 text-lg max-w-2xl mx-auto">
            {t('subtitle')}
          </p>
        </div>

        <CategoryFilter
          posts={posts}
          categories={categories}
          locale={locale}
          allLabel={t('all')}
          readMore={t('readMore')}
          minRead={t('minRead')}
        />
      </section>

      <CTASection />
    </>
  )
}
