'use client'
import { useEffect, useState } from 'react'

interface Props {
  locale: string
  copy: {
    heading: string
    subtitle: string
    codeLabel: string
    codePlaceholder: string
    emailLabel: string
    emailPlaceholder: string
    submit: string
    submitting: string
    successTitle: string // contains {hours}
    successBody: string
    purchaseOnlyHint: string // contains {code}, {hours}
    purchaseOnlyLink: string
    errors: {
      invalid_code: string
      invalid_email: string
      already_redeemed: string
      coupon_unavailable: string
      rate_limited: string
      email_failed: string
      generic: string
    }
  }
}

export default function RedeemCouponForm({ locale, copy }: Props) {
  const [code, setCode] = useState('')
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [purchaseRedirect, setPurchaseRedirect] = useState<{ code: string; hours: number } | null>(null)
  const [successHours, setSuccessHours] = useState<number | null>(null)

  useEffect(() => {
    const param = new URLSearchParams(window.location.search).get('code')
    if (param) setCode(param.trim().toUpperCase())
  }, [])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError(null)
    setPurchaseRedirect(null)
    setSuccessHours(null)
    try {
      const res = await fetch('/api/coupon/redeem', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: code.trim().toUpperCase(), email: email.trim(), locale }),
      })
      const data = await res.json()
      if (!res.ok) {
        if (data?.error === 'purchase_coupon_only' && data?.code && data?.hours) {
          setPurchaseRedirect({ code: data.code, hours: data.hours })
        } else {
          const errKey = data?.error as keyof Props['copy']['errors'] | undefined
          setError((errKey && copy.errors[errKey]) || copy.errors.generic)
        }
        return
      }
      setSuccessHours(data.hours)
    } catch {
      setError(copy.errors.generic)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div id="redeem" className="card p-8 scroll-mt-24">
      <h2 className="font-serif text-2xl font-semibold text-foreground mb-2">{copy.heading}</h2>
      <p className="text-sm text-foreground/60 mb-6 max-w-xl">{copy.subtitle}</p>

      {successHours ? (
        <div className="rounded-xl border border-accent/30 bg-accent/10 p-5">
          <p className="font-semibold text-foreground mb-1">
            {copy.successTitle.replace('{hours}', String(successHours))}
          </p>
          <p className="text-sm text-foreground/70">{copy.successBody}</p>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4 max-w-lg">
          <div>
            <label htmlFor="redeem-code" className="block text-xs font-semibold text-foreground/70 mb-1.5">
              {copy.codeLabel}
            </label>
            <input
              id="redeem-code"
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder={copy.codePlaceholder}
              required
              autoComplete="off"
              spellCheck={false}
              className="w-full rounded-lg border border-border bg-background px-3.5 py-2.5 text-sm font-mono uppercase tracking-wide text-foreground focus:outline-none focus:border-accent"
            />
          </div>
          <div>
            <label htmlFor="redeem-email" className="block text-xs font-semibold text-foreground/70 mb-1.5">
              {copy.emailLabel}
            </label>
            <input
              id="redeem-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={copy.emailPlaceholder}
              required
              autoComplete="email"
              className="w-full rounded-lg border border-border bg-background px-3.5 py-2.5 text-sm text-foreground focus:outline-none focus:border-accent"
            />
          </div>
          {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
          {purchaseRedirect && (
            <div className="rounded-lg border border-accent/30 bg-accent/10 p-4 text-sm text-foreground/80">
              <p className="mb-2">
                {copy.purchaseOnlyHint
                  .replace('{code}', purchaseRedirect.code)
                  .replace('{hours}', String(purchaseRedirect.hours))}
              </p>
              <a
                href={`/${locale}/?coupon=${encodeURIComponent(purchaseRedirect.code)}#pricing`}
                className="font-semibold text-accent underline underline-offset-4"
              >
                {copy.purchaseOnlyLink}
              </a>
            </div>
          )}
          <button
            type="submit"
            disabled={loading || !code.trim() || !email.trim()}
            className="btn-primary disabled:opacity-50"
          >
            {loading ? copy.submitting : copy.submit}
          </button>
        </form>
      )}
    </div>
  )
}
