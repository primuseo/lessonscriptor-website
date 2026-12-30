import { getTranslations, unstable_setRequestLocale } from 'next-intl/server'
import type { Metadata } from 'next'
import { Link } from '@/navigation'
import FAQSection from '@/components/FAQSection'
import OffersPromoBanner from '@/components/OffersPromoBanner'
import RedeemCouponForm from '@/components/RedeemCouponForm'
import { LOCALES, localizedAlternates } from '@/lib/seo'

export function generateStaticParams() {
  return LOCALES.map((locale) => ({ locale }))
}

export async function generateMetadata({ params: { locale } }: { params: { locale: string } }): Promise<Metadata> {
  const t = await getTranslations({ locale, namespace: 'offers' })
  const alternates = localizedAlternates('/offers', locale)
  return {
    title: t('metaTitle'),
    description: t('metaDesc'),
    openGraph: {
      title: t('metaTitle'),
      description: t('metaDesc'),
      url: alternates.canonical,
    },
    alternates,
  }
}

export default async function OffersPage({ params: { locale } }: { params: { locale: string } }) {
  unstable_setRequestLocale(locale)
  const t = await getTranslations('offers')
  const faqItems = t.raw('faq.items') as { q: string; a: string }[]
  const cards = t.raw('community.items') as { tag: string; title: string; desc: string }[]

  const schemaSoftwareApp = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: 'LessonScriptor',
    description: t('metaDesc'),
    applicationCategory: 'EducationalApplication',
    operatingSystem: 'Chrome',
    url: 'https://lessonscriptor.com',
    offers: {
      '@type': 'Offer',
      price: '0',
      priceCurrency: 'USD',
    },
  }

  const schemaFAQ = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqItems.map((item) => ({
      '@type': 'Question',
      name: item.q,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.a,
      },
    })),
  }

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schemaSoftwareApp) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schemaFAQ) }} />

      <div className="w-full">
        <section className="px-4 pt-14 pb-8 max-w-4xl mx-auto">
          <p className="eyebrow text-accent font-semibold text-xs tracking-widest uppercase mb-3">
            {t('eyebrow')}
          </p>
          <h1 className="font-serif text-4xl md:text-5xl font-semibold text-foreground tracking-tight leading-tight mb-4">
            {t('h1')}
          </h1>
          <p className="text-lg text-foreground/65 max-w-2xl leading-relaxed mb-4">
            {t('subtitle')}
          </p>
          <p className="text-sm text-foreground/50 max-w-2xl leading-relaxed">
            {t('honestNote')}
          </p>
        </section>

        <section className="px-4 pb-12 max-w-4xl mx-auto">
          <OffersPromoBanner locale={locale} copy={t.raw('promo')} />
          <RedeemCouponForm locale={locale} copy={t.raw('redeem')} />
        </section>

        <section className="px-4 py-10 max-w-4xl mx-auto">
          <h2 className="font-serif text-3xl font-semibold text-foreground mb-3">
            {t('community.heading')}
          </h2>
          <p className="text-foreground/60 mb-8 max-w-2xl">
            {t('community.subtitle')}
          </p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {cards.map((card, i) => (
              <div key={i} className="card p-6 flex flex-col">
                <span className="inline-block self-start text-[11px] font-semibold bg-accent/10 text-accent px-2.5 py-1 rounded-full mb-3">
                  {card.tag}
                </span>
                <h3 className="font-serif text-xl font-semibold text-foreground mb-2">{card.title}</h3>
                <p className="text-sm text-foreground/60 leading-relaxed flex-1">{card.desc}</p>
              </div>
            ))}
          </div>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/contact" className="btn-primary">
              {t('community.contactCta')}
            </Link>
            <a
              href="https://chromewebstore.google.com/detail/lessonscriptor/apofgfejefeeepabfbaabdijnokbpcgp"
              target="_blank"
              rel="noopener noreferrer"
              className="btn-secondary"
            >
              {t('community.installCta')}
            </a>
          </div>
        </section>

        <FAQSection title={t('faq.heading')} items={faqItems} />
      </div>
    </>
  )
}
