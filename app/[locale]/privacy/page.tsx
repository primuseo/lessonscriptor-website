import { getTranslations, unstable_setRequestLocale } from 'next-intl/server'
import type { Metadata } from 'next'
import { PRIVACY_UPDATED, legalDate } from '@/lib/legal-dates'

export async function generateMetadata({ params: { locale } }: { params: { locale: string } }): Promise<Metadata> {
  const path = '/privacy'
  const locales = ['en', 'fr', 'es', 'pt', 'de', 'it', 'zh']
  const t = await getTranslations({ locale, namespace: 'privacy' })
  return {
    title: t('h1'),
    alternates: {
      canonical: `https://lessonscriptor.com/${locale}${path}`,
      languages: {
        'x-default': `https://lessonscriptor.com/en${path}`,
        ...Object.fromEntries(locales.map(l => [l, `https://lessonscriptor.com/${l}${path}`]))
      }
    }
  }
}

export async function generateStaticParams() {
  return ['en', 'fr', 'es', 'pt', 'de', 'it', 'zh'].map(locale => ({ locale }))
}

export default async function PrivacyPage({ params: { locale } }: { params: { locale: string } }) {
  unstable_setRequestLocale(locale)
  const t = await getTranslations('privacy')

  return (
    <article className="max-w-3xl mx-auto px-4 py-14">
      <header className="mb-12">
        <h1 className="text-4xl md:text-5xl font-bold text-foreground mb-4">
          {t('h1')}
        </h1>
        <p className="text-foreground/60 italic">
          {t('lastUpdated')}: {legalDate(PRIVACY_UPDATED)}
        </p>
      </header>

      <div className="prose prose-lg max-w-none space-y-8 text-light-txt leading-relaxed">

        <section>
          <h2 className="text-2xl font-bold text-foreground mb-4">{t('whoWeAre')}</h2>
          <p>
            {t('whoWeAreBody')} <a href="mailto:contact@lessonscriptor.com" className="text-accent hover:underline">contact@lessonscriptor.com</a>.
          </p>
        </section>

        <section>
          <h2 className="text-2xl font-bold text-foreground mb-4">{t('whatWeCollect')}</h2>
          <p><strong>{t('whatWeCollectBody1')}</strong></p>
          <p>{t('whatWeCollectMic')}</p>
          <p>{t('whatWeCollectTab')}</p>
          <p>{t('whatWeCollectMagic')}</p>
          <p>{t('whatWeCollectPurchase')}</p>
          <p>{t('whatWeCollectTrial')}</p>
          <p>{t('whatWeCollectFeedback')}</p>
          <p>{t('whatWeCollectNoTracking')}</p>
        </section>

        <section>
          <h2 className="text-2xl font-bold text-foreground mb-4">{t('localStorage')}</h2>
          <p>{t('localStorageBody')}</p>
        </section>

        <section>
          <h2 className="text-2xl font-bold text-foreground mb-4">{t('paymentsTitle')}</h2>
          <p>{t('paymentsBody1')}</p>
          <p>
            {t('paymentsBody2')} <a href="https://stripe.com/privacy" target="_blank" rel="noopener noreferrer" className="text-accent hover:underline">Stripe</a>.
          </p>
        </section>

        <section>
          <h2 className="text-2xl font-bold text-foreground mb-4">{t('thirdParty')}</h2>
          <p>
            {t('thirdPartyGroq')}{' '}
            <a href="https://groq.com/privacy-policy/" target="_blank" rel="noopener noreferrer" className="text-accent hover:underline">Groq</a>
            {' · '}
            <a href="https://openai.com/policies/privacy-policy/" target="_blank" rel="noopener noreferrer" className="text-accent hover:underline">OpenAI</a>
            {' · '}
            <a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer" className="text-accent hover:underline">Google</a>
          </p>
          <p><strong>Stripe:</strong> {t('thirdPartyStripe')}</p>
          <p><strong>Resend:</strong> {t('thirdPartyResend')}</p>
          <p><strong>Cloudflare:</strong> {t('thirdPartyHosting')}</p>
          <p><strong>Google Search Console:</strong> {t('thirdPartyGSC')}</p>
          <p>{t('thirdPartyNoShare')}</p>
        </section>

        <section>
          <h2 className="text-2xl font-bold text-foreground mb-4">{t('gdprRights')}</h2>
          <p>{t('gdprIntro')}</p>
          <ul className="list-disc list-inside space-y-2 ml-2">
            <li>{t('gdprRight1')}</li>
            <li>{t('gdprRight2')}</li>
            <li>{t('gdprRight3')}</li>
            <li>{t('gdprRight4')}</li>
            <li>{t('gdprRight5')}</li>
          </ul>
          <p className="mt-4">{t('gdprNote')}</p>
        </section>

        <section>
          <h2 className="text-2xl font-bold text-foreground mb-4">{t('dataRetention')}</h2>
          <p>{t('dataRetentionBody')}</p>
        </section>

        <section>
          <h2 className="text-2xl font-bold text-foreground mb-4">{t('changes')}</h2>
          <p>{t('changesBody')}</p>
        </section>

        <section>
          <h2 className="text-2xl font-bold text-foreground mb-4">{t('contactTitle')}</h2>
          <p>{t('contactBody')}</p>
          <p className="mt-4 font-semibold">
            LessonScriptor<br />
            Email: <a href="mailto:contact@lessonscriptor.com" className="text-accent hover:underline">contact@lessonscriptor.com</a>
          </p>
        </section>

      </div>

      <div className="mt-12 pt-8 border-t border-border text-sm text-foreground/60 italic">
        <p>{t('englishNote')}</p>
      </div>
    </article>
  )
}
