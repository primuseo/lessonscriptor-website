#!/usr/bin/env node
/**
 * New Year 2027 existing-customer gift script (+5 free AI hours).
 *
 * Defaults to DRY RUN — prints eligible customer counts, estimated worst-case
 * Groq AI cost ($0.045/h), and an email preview without writing to Postgres or
 * sending any email.
 *
 * Flags:
 *   --test-email <addr>   Send one preview email via Resend without touching Postgres.
 *   --apply               Idempotently insert +18000s (5h) gift rows in Postgres.
 *   --send                Send emails via Resend to newly credited, subscribed users.
 *   --resend-unsent       Also email eligible rows that already have the gift row (use with --send).
 *
 * Env vars:
 *   LS_DATABASE_URL, optional LS_DATABASE_CA_CERT
 *   RESEND_API_KEY, WELCOME_FROM_EMAIL, WELCOME_REPLY_TO, UNSUBSCRIBE_SECRET (for --test-email / --send)
 */
import crypto from 'node:crypto'
import tls from 'node:tls'
import postgres from 'postgres'
import { Resend } from 'resend'

const CAMPAIGN_ID = 'newyear-2027-gift'
const GIFT_SECONDS = 18000 // 5 hours
const FRIEND_COUPON_CODE = '2027NEWYEAR'
const SITE_URL = 'https://lessonscriptor.com'
const CHROME_STORE_URL = 'https://chromewebstore.google.com/detail/lessonscriptor/apofgfejefeeepabfbaabdijnokbpcgp'
const FRIEND_OFFER_URL = `${SITE_URL}/en/?coupon=${FRIEND_COUPON_CODE}#pricing`
const ESTIMATED_COST_PER_HOUR_USD = 0.045

const INTERNAL_DOMAINS = new Set([
  'primuseo.com',
  'canva.com',
  'gift.lessonscriptor.internal',
  'trial.lessonscriptor.internal',
])

const args = process.argv.slice(2)
const hasFlag = (flag) => args.includes(flag)
const getArgValue = (flag) => {
  const idx = args.indexOf(flag)
  return idx !== -1 && args[idx + 1] ? args[idx + 1] : null
}

const testEmail = getArgValue('--test-email')
const apply = hasFlag('--apply')
const send = hasFlag('--send')
const resendUnsent = hasFlag('--resend-unsent')

function isInternalOrPlaceholderEmail(rawEmail) {
  const email = rawEmail.trim().toLowerCase()
  const at = email.lastIndexOf('@')
  if (at === -1) return true
  const domain = email.slice(at + 1)
  return INTERNAL_DOMAINS.has(domain) || domain.endsWith('.internal')
}

function escapeHtml(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

function buildUnsubscribeUrl(email) {
  const secret = process.env.UNSUBSCRIBE_SECRET
  if (!secret) throw new Error('UNSUBSCRIBE_SECRET must be set')
  const normalized = email.trim().toLowerCase()
  const token = crypto.createHmac('sha256', secret).update(normalized).digest('hex')
  const params = new URLSearchParams({ email: normalized, token, locale: 'en' })
  return `${SITE_URL}/api/unsubscribe?${params.toString()}`
}

function buildGiftEmail(email, licenseKey) {
  const unsubscribeUrl = process.env.UNSUBSCRIBE_SECRET
    ? buildUnsubscribeUrl(email)
    : `${SITE_URL}/api/unsubscribe?email=${encodeURIComponent(email)}&token=PREVIEW&locale=en`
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
    `Have a classmate or friend who takes online lectures? Share code ${FRIEND_COUPON_CODE} — it gives them +5 bonus AI hours on any AI pack through January 31, 2027 (one use per email):`,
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

function createDb() {
  const url = process.env.LS_DATABASE_URL
  if (!url) throw new Error('LS_DATABASE_URL must be set')
  const ca = process.env.LS_DATABASE_CA_CERT
  const host = new URL(url).hostname
  return postgres(url, {
    ssl: ca
      ? {
          ca: ca.replace(/\\n/g, '\n'),
          checkServerIdentity: (_servername, cert) => tls.checkServerIdentity(host, cert),
        }
      : 'require',
    max: 2,
    idle_timeout: 20,
    connect_timeout: 10,
  })
}

function createResend() {
  const apiKey = process.env.RESEND_API_KEY
  const from = process.env.WELCOME_FROM_EMAIL
  const replyTo = process.env.WELCOME_REPLY_TO
  if (!apiKey || !from || !replyTo || !process.env.UNSUBSCRIBE_SECRET) {
    throw new Error('RESEND_API_KEY, WELCOME_FROM_EMAIL, WELCOME_REPLY_TO, and UNSUBSCRIBE_SECRET must be set')
  }
  return { resend: new Resend(apiKey), from, replyTo }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function main() {
  if (testEmail) {
    const { resend, from, replyTo } = createResend()
    const { subject, html, text } = buildGiftEmail(testEmail, '00000000-0000-4000-8000-PREVIEWKEY00')
    const { error } = await resend.emails.send({ from, to: testEmail, replyTo, subject: `[PREVIEW] ${subject}`, html, text })
    if (error) throw new Error(`Resend error: ${JSON.stringify(error)}`)
    console.log(`Preview email sent to ${testEmail}`)
    return
  }

  const sql = createDb()
  try {
    const rows = await sql`
      SELECT DISTINCT
        LOWER(TRIM(u.email)) AS email,
        u.license_key,
        u.unsubscribed,
        u.is_unlimited,
        EXISTS (
          SELECT 1 FROM credit_transactions g
          WHERE g.reference_id = ${CAMPAIGN_ID + ':'} || LOWER(TRIM(u.email))
        ) AS already_gifted
      FROM credit_transactions ct
      JOIN users u ON LOWER(TRIM(u.email)) = LOWER(TRIM(ct.user_email))
      WHERE ct.type = 'purchase'
        AND ct.created_at >= NOW() - INTERVAL '365 days'
        AND u.is_unlimited = false
      ORDER BY email
    `

    const eligible = rows.filter((r) => !isInternalOrPlaceholderEmail(r.email))
    const alreadyGifted = eligible.filter((r) => r.already_gifted)
    const pendingGift = eligible.filter((r) => !r.already_gifted)
    const unsubscribedCount = eligible.filter((r) => r.unsubscribed).length
    const worstCaseCost = (pendingGift.length * (GIFT_SECONDS / 3600) * ESTIMATED_COST_PER_HOUR_USD).toFixed(2)

    console.log(`Campaign: ${CAMPAIGN_ID} (+${GIFT_SECONDS / 3600}h per buyer)`)
    console.log(`Total matching non-unlimited buyers (last 365d): ${rows.length}`)
    console.log(`After excluding internal/placeholder domains:    ${eligible.length}`)
    console.log(`Already credited with ${CAMPAIGN_ID}:          ${alreadyGifted.length}`)
    console.log(`Pending credit grant:                            ${pendingGift.length}`)
    console.log(`Unsubscribed (will still get hours, no email):   ${unsubscribedCount}`)
    console.log(`Worst-case Groq AI cost (@ $${ESTIMATED_COST_PER_HOUR_USD}/h, 100% used): $${worstCaseCost}`)

    if (!apply && !send) {
      const sample = buildGiftEmail('buyer@example.com', '00000000-0000-4000-8000-EXAMPLEKEY00')
      console.log('\n--- DRY RUN (no DB writes, no emails sent) ---')
      console.log(`Subject: ${sample.subject}\n`)
      console.log(sample.text)
      console.log('\nRe-run with --apply to credit accounts, and --apply --send to credit and email them.')
      return
    }

    const newlyCredited = []
    if (apply) {
      for (const row of pendingGift) {
        const refId = `${CAMPAIGN_ID}:${row.email}`
        const inserted = await sql`
          INSERT INTO credit_transactions (user_email, type, seconds, reference_id)
          VALUES (${row.email}, 'gift', ${GIFT_SECONDS}, ${refId})
          ON CONFLICT (reference_id) WHERE reference_id IS NOT NULL DO NOTHING
          RETURNING id
        `
        if (inserted.length === 0) continue

        const generatedKey = crypto.randomUUID()
        const updated = await sql`
          UPDATE users
          SET credits_seconds_remaining = credits_seconds_remaining + ${GIFT_SECONDS},
              license_key               = COALESCE(license_key, ${generatedKey}),
              credits_last_updated      = NOW()
          WHERE LOWER(TRIM(email)) = ${row.email}
          RETURNING license_key
        `
        const licenseKey = updated[0]?.license_key ?? row.license_key ?? generatedKey
        newlyCredited.push({ email: row.email, licenseKey, unsubscribed: row.unsubscribed })
      }
      console.log(`\nCredited ${newlyCredited.length} account(s) with +${GIFT_SECONDS / 3600}h.`)
    }

    if (send) {
      const { resend, from, replyTo } = createResend()
      const recipients = resendUnsent
        ? eligible.filter((r) => !r.unsubscribed).map((r) => ({ email: r.email, licenseKey: r.license_key }))
        : newlyCredited.filter((r) => !r.unsubscribed)

      let sentCount = 0
      let failCount = 0
      for (const recipient of recipients) {
        if (!recipient.licenseKey) {
          console.warn(`SKIP ${recipient.email}: missing license_key`)
          failCount++
          continue
        }
        try {
          const { subject, html, text } = buildGiftEmail(recipient.email, recipient.licenseKey)
          const { error } = await resend.emails.send({ from, to: recipient.email, replyTo, subject, html, text })
          if (error) {
            console.error(`FAIL ${recipient.email}:`, error)
            failCount++
          } else {
            console.log(`SENT ${recipient.email}`)
            sentCount++
          }
        } catch (err) {
          console.error(`FAIL ${recipient.email}:`, err)
          failCount++
        }
        await sleep(250)
      }
      console.log(`\nEmail summary: sent=${sentCount}, failed=${failCount}`)
    }
  } finally {
    await sql.end({ timeout: 5 })
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
