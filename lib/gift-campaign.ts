import { signUnsubscribeToken } from './unsubscribe-token'

export const CAMPAIGN_ID = 'newyear-2027-gift'
export const GIFT_SECONDS = 18000 // 5 hours
export const FRIEND_COUPON_CODE = '2027NEWYEAR'

const SITE_URL = 'https://lessonscriptor.com'
const CHROME_STORE_URL = 'https://chromewebstore.google.com/detail/lessonscriptor/apofgfejefeeepabfbaabdijnokbpcgp'
const FRIEND_OFFER_URL = `${SITE_URL}/en/?coupon=${FRIEND_COUPON_CODE}#pricing`

const INTERNAL_DOMAINS = new Set([
  'primuseo.com',
  'canva.com',
  'gift.lessonscriptor.internal',
  'trial.lessonscriptor.internal',
])

export function isInternalOrPlaceholderEmail(rawEmail: string): boolean {
  const email = rawEmail.trim().toLowerCase()
  const at = email.lastIndexOf('@')
  if (at === -1) return true
  const domain = email.slice(at + 1)
  return INTERNAL_DOMAINS.has(domain) || domain.endsWith('.internal')
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

function buildUnsubscribeUrl(email: string): string {
  const token = signUnsubscribeToken(email)
  const params = new URLSearchParams({ email: email.trim().toLowerCase(), token, locale: 'en' })
  return `${SITE_URL}/api/unsubscribe?${params.toString()}`
}

export function buildExistingCustomerGiftEmail({
  email,
  licenseKey,
}: {
  email: string
  licenseKey: string
}): { subject: string; html: string; text: string } {
  const unsubscribeUrl = buildUnsubscribeUrl(email)
  const subject = 'A thank-you gift: 5 free AI hours added to your LessonScriptor account'

  const text = [
    'Hi there,',
    '',
    'Pierre and Victoria here — thank you for picking up a LessonScriptor AI pack this past year. Being a tiny two-person team, every single supporter keeps us building.',
    '',
    'As a New Year thank-you, we automatically added 5 free AI hours to your account. They never expire, and there is nothing you need to redeem.',
    '',
    `Your license key (in case you switched browsers or reinstalled): ${licenseKey}`,
    '',
    'Have a classmate or friend who takes online lectures? Share code 2027NEWYEAR — it gives them +5 bonus AI hours on any AI pack through January 31, 2027 (one use per email):',
    FRIEND_OFFER_URL,
    '',
    'And as always, Free mode (microphone) stays free forever.',
    '',
    'Happy New Year and good luck with your classes,',
    'Pierre & Victoria',
    'LessonScriptor',
    '',
    `P.S. If LessonScriptor helped you this year, a one-sentence review on the Chrome Web Store helps an indie tool a ton: ${CHROME_STORE_URL}`,
    '',
    `Rather not hear from us again? ${unsubscribeUrl}`,
  ].join('\n')

  const e = escapeHtml
  const html = `<div style="font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:15px;line-height:1.6;color:#1a1714">
<p>Hi there,</p>
<p>Pierre and Victoria here — thank you for picking up a LessonScriptor AI pack this past year. Being a tiny two-person team, every single supporter keeps us building.</p>
<p style="background:#fdf6e3;border-left:3px solid #d4a017;padding:10px 14px;border-radius:4px;"><strong>As a New Year thank-you, we automatically added 5 free AI hours to your account.</strong> They never expire, and there is nothing you need to redeem.</p>
<p>Your license key (in case you switched browsers or reinstalled): <code style="background:#f0ece6;padding:2px 6px;border-radius:4px;">${e(licenseKey)}</code></p>
<p>Have a classmate or friend who takes online lectures? Share code <code style="background:#f0ece6;padding:2px 6px;border-radius:4px;">${e(FRIEND_COUPON_CODE)}</code> — it gives them <strong>+5 bonus AI hours</strong> on any AI pack through January 31, 2027 (one use per email): <a href="${e(FRIEND_OFFER_URL)}">${e(FRIEND_OFFER_URL)}</a></p>
<p>And as always, Free mode (microphone) stays free forever.</p>
<p>Happy New Year and good luck with your classes,<br/>Pierre &amp; Victoria<br/>LessonScriptor</p>
<p style="font-size:14px;color:#4a433d">P.S. If LessonScriptor helped you this year, a one-sentence review on the Chrome Web Store helps an indie tool a ton: <a href="${e(CHROME_STORE_URL)}">${e(CHROME_STORE_URL)}</a></p>
<p style="margin-top:24px;padding-top:16px;border-top:1px solid #e5ded6;font-size:12px;color:#8a8078">Rather not hear from us again? <a href="${e(unsubscribeUrl)}">${e(unsubscribeUrl)}</a></p>
</div>`

  return { subject, html, text }
}
