'use client'
import { useEffect, useState } from 'react'

interface PromoResponse {
  active: boolean
  code?: string
  bonusHours?: number
  expiresAt?: string | null
}

interface Props {
  locale: string
  copy: {
    badge: string
    heading: string // contains {hours}
    body: string // contains {code}, {hours}
    expires: string // contains {date}
    cta: string
  }
}

export default function OffersPromoBanner({ locale, copy }: Props) {
  const [promo, setPromo] = useState<PromoResponse | null>(null)

  useEffect(() => {
    let cancelled = false
    fetch('/api/promo')
      .then((res) => (res.ok ? res.json() : { active: false }))
      .then((data: PromoResponse) => {
        if (!cancelled) setPromo(data)
      })
      .catch(() => {
        if (!cancelled) setPromo({ active: false })
      })
    return () => {
      cancelled = true
    }
  }, [])

  if (!promo?.active || !promo.code || !promo.bonusHours) return null

  const formattedExpiry = promo.expiresAt
    ? new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'long', day: 'numeric' }).format(
        new Date(promo.expiresAt)
      )
    : null

  return (
    <div className="bg-primary dark:bg-card text-primary-foreground dark:text-card-foreground rounded-2xl p-8 md:p-10 shadow-lg border border-[#D4A017]/30 mb-12">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-6">
        <div>
          <span className="inline-block text-[11px] font-extrabold tracking-widest uppercase px-3 py-1 rounded-full bg-[#D4A017]/15 text-[#D4A017] border border-[#D4A017]/30 mb-4">
            {copy.badge}
          </span>
          <h2 className="font-serif text-2xl md:text-3xl font-semibold text-primary-foreground dark:text-card-foreground mb-2">
            {copy.heading.replace('{hours}', String(promo.bonusHours))}
          </h2>
          <p className="text-sm text-primary-foreground/70 dark:text-card-foreground/70 leading-relaxed max-w-xl">
            {copy.body.replace('{code}', promo.code).replace('{hours}', String(promo.bonusHours))}
          </p>
          {formattedExpiry && (
            <p className="text-xs text-[#D4A017] font-semibold mt-3">
              {copy.expires.replace('{date}', formattedExpiry)}
            </p>
          )}
        </div>
        <div className="flex flex-col items-start md:items-end gap-3 shrink-0">
          <code className="bg-white/[0.08] border border-[#D4A017]/40 text-[#D4A017] font-mono text-base font-bold px-4 py-2 rounded-lg tracking-wider">
            {promo.code}
          </code>
          <a
            href={`/${locale}/?coupon=${encodeURIComponent(promo.code)}#pricing`}
            className="inline-block bg-[#D4A017] hover:bg-[#c59313] text-[#1a1714] font-bold text-sm px-6 py-3 rounded-full no-underline transition-colors whitespace-nowrap"
          >
            {copy.cta}
          </a>
        </div>
      </div>
    </div>
  )
}
