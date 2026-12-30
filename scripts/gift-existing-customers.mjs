#!/usr/bin/env node
/**
 * New Year 2027 existing-customer gift script (+5 free AI hours), localized across 7 locales.
 *
 * Defaults to DRY RUN — prints eligible customer counts, locale breakdown,
 * estimated worst-case Groq AI cost ($0.045/h), and an email preview without
 * writing to Postgres or sending any email.
 *
 * Flags:
 *   --locale-csv <path>   Stripe customers CSV (Email, Address Country, Address City) for locale lookup.
 *   --test-email <addr>   Send one preview email via Resend without touching Postgres.
 *   --locale <loc>        Locale for --test-email / dry-run preview (en, fr, es, de, pt, it, zh).
 *   --apply               Idempotently insert +18000s (5h) gift rows in Postgres.
 *   --send                Send emails via Resend to newly credited, subscribed users.
 *   --resend-unsent       Also email eligible rows that already have the gift row (use with --send).
 *
 * Env vars:
 *   LS_DATABASE_URL, optional LS_DATABASE_CA_CERT, optional LS_DATABASE_TLS_HOST (for SSH tunnels)
 *   RESEND_API_KEY, WELCOME_FROM_EMAIL, WELCOME_REPLY_TO, UNSUBSCRIBE_SECRET (for --test-email / --send)
 */
import crypto from 'node:crypto'
import fs from 'node:fs'
import tls from 'node:tls'
import postgres from 'postgres'
import { Resend } from 'resend'

const CAMPAIGN_ID = 'newyear-2027-gift'
const GIFT_SECONDS = 18000 // 5 hours
const FRIEND_COUPON_CODE = '2027NEWYEAR'
const SITE_URL = 'https://lessonscriptor.com'
const CHROME_STORE_URL = 'https://chromewebstore.google.com/detail/lessonscriptor/apofgfejefeeepabfbaabdijnokbpcgp'
const ESTIMATED_COST_PER_HOUR_USD = 0.045
const SEND_DELAY_MS = 650
const RATE_LIMIT_RETRY_MS = 1500

const GIFT_LOCALES = ['en', 'fr', 'es', 'de', 'pt', 'it', 'zh']

const INTERNAL_DOMAINS = new Set([
  'primuseo.com',
  'canva.com',
  'gift.lessonscriptor.internal',
  'trial.lessonscriptor.internal',
])

const SPANISH_COUNTRIES = new Set([
  'ES', 'CL', 'MX', 'AR', 'CO', 'PE', 'UY', 'EC', 'VE', 'BO', 'PY',
  'CR', 'PA', 'DO', 'GT', 'HN', 'NI', 'SV', 'CU', 'PR',
])

const FRENCH_SWISS_CITY_RE = /blonay|lausanne|gen[eè]ve|neuch|fribourg|montreux|vevey|sion|morges|nyon/i

const GIFT_TEMPLATES = {
  en: {
    subject: 'A thank-you gift: 5 free AI hours added to your LessonScriptor account',
    greeting: 'Hi there,',
    intro: 'Pierre and Victoria here — thank you for picking up a LessonScriptor AI pack this past year. Being a tiny two-person team, every single supporter keeps us building.',
    giftBold: 'As a New Year thank-you, we automatically added 5 free AI hours to your account.',
    giftTail: 'They never expire, and there is nothing you need to redeem.',
    keyLabel: 'Your license key (in case you switched browsers or reinstalled):',
    friendIntro: 'Have a classmate or friend who takes online lectures? Share code {code} — it gives them +5 bonus AI hours on any AI pack through January 31, 2027 (one use per email):',
    friendFreeLine: 'And as always, Free mode (microphone) stays free forever.',
    closing: 'Happy New Year and good luck with your classes,',
    signoff: 'Pierre & Victoria',
    ps: 'P.S. If LessonScriptor helped you this year, a one-sentence review on the Chrome Web Store helps an indie tool a ton:',
    unsubscribe: 'Rather not hear from us again?',
  },
  fr: {
    subject: 'Cadeau de merci : 5 heures d’IA offertes ajoutées à votre compte LessonScriptor',
    greeting: 'Bonjour,',
    intro: 'Ici Pierre et Victoria — merci d’avoir pris un pack d’heures IA LessonScriptor cette année. Nous sommes une toute petite équipe de deux personnes, alors chaque personne qui nous soutient nous permet de continuer à améliorer l’outil.',
    giftBold: 'Pour vous remercier en cette nouvelle année, nous avons ajouté automatiquement 5 heures d’IA gratuites à votre compte.',
    giftTail: 'Elles n’expirent jamais et vous n’avez rien à activer.',
    keyLabel: 'Votre clé de licence (au cas où vous auriez changé de navigateur ou réinstallé l’extension) :',
    friendIntro: 'Vous avez un camarade ou un ami qui suit des cours en ligne ? Partagez-lui le code {code} — il lui offre +5 heures d’IA bonus sur n’importe quel pack jusqu’au 31 janvier 2027 (une utilisation par e-mail) :',
    friendFreeLine: 'Et comme toujours, le mode Mic (micro) reste gratuit pour toujours.',
    closing: 'Bonne année et bon courage pour vos cours,',
    signoff: 'Pierre & Victoria',
    ps: 'P.S. Si LessonScriptor vous a été utile cette année, un avis d’une phrase sur le Chrome Web Store aide énormément un outil indépendant :',
    unsubscribe: 'Vous préférez ne plus recevoir de nos nouvelles ?',
  },
  es: {
    subject: 'Un regalo de agradecimiento: 5 horas de IA gratis añadidas a tu cuenta de LessonScriptor',
    greeting: 'Hola:',
    intro: 'Somos Pierre y Victoria — gracias por conseguir un paquete de IA de LessonScriptor este último año. Somos un equipo pequeño de dos personas, así que cada persona que nos apoya nos permite seguir construyendo.',
    giftBold: 'Como agradecimiento de Año Nuevo, añadimos automáticamente 5 horas de IA gratis a tu cuenta.',
    giftTail: 'No caducan nunca y no tienes que canjear nada.',
    keyLabel: 'Tu clave de licencia (por si cambiaste de navegador o reinstalaste la extensión):',
    friendIntro: '¿Tienes algún compañero o amigo que tome clases en línea? Comparte el código {code}: le da +5 horas de IA extra en cualquier paquete hasta el 31 de enero de 2027 (un uso por correo):',
    friendFreeLine: 'Y como siempre, el modo Mic (micrófono) sigue siendo gratis para siempre.',
    closing: 'Feliz Año Nuevo y mucho éxito con tus clases,',
    signoff: 'Pierre y Victoria',
    ps: 'P.D. Si LessonScriptor te ayudó este año, una reseña de una frase en la Chrome Web Store ayuda muchísimo a un proyecto independiente:',
    unsubscribe: '¿Prefieres no recibir más correos nuestros?',
  },
  de: {
    subject: 'Ein Dankeschön: 5 kostenlose KI-Stunden für Ihr LessonScriptor-Konto',
    greeting: 'Hallo,',
    intro: 'Hier sind Pierre und Victoria – vielen Dank, dass Sie sich im vergangenen Jahr ein LessonScriptor-KI-Paket geholt haben. Als winziges Zwei-Personen-Team hält uns jede einzelne Unterstützung am Laufen.',
    giftBold: 'Als Neujahrs-Dankeschön haben wir Ihrem Konto automatisch 5 kostenlose KI-Stunden gutgeschrieben.',
    giftTail: 'Sie verfallen nie und Sie müssen nichts einlösen.',
    keyLabel: 'Ihr Lizenzschlüssel (falls Sie den Browser gewechselt oder neu installiert haben):',
    friendIntro: 'Haben Sie Kommilitonen oder Freunde, die Online-Vorlesungen besuchen? Teilen Sie den Code {code} – damit gibt es bis zum 31. Januar 2027 +5 Bonus-KI-Stunden auf jedes KI-Paket (einmal pro E-Mail):',
    friendFreeLine: 'Und wie immer bleibt der Mic-Modus (Mikrofon) dauerhaft kostenlos.',
    closing: 'Ein frohes neues Jahr und viel Erfolg beim Lernen,',
    signoff: 'Pierre & Victoria',
    ps: 'P.S. Falls LessonScriptor Ihnen dieses Jahr geholfen hat, hilft eine Ein-Satz-Bewertung im Chrome Web Store einem unabhängigen Tool enorm:',
    unsubscribe: 'Möchten Sie keine E-Mails mehr von uns erhalten?',
  },
  pt: {
    subject: 'Um presente de agradecimento: 5 horas de IA grátis adicionadas à sua conta LessonScriptor',
    greeting: 'Olá,',
    intro: 'Aqui são Pierre e Victoria — obrigado por adquirir um pacote de IA do LessonScriptor no último ano. Como somos uma equipe minúscula de duas pessoas, cada pessoa que nos apoia nos mantém construindo.',
    giftBold: 'Como agradecimento de Ano Novo, adicionamos automaticamente 5 horas de IA grátis à sua conta.',
    giftTail: 'Elas nunca expiram e você não precisa resgatar nada.',
    keyLabel: 'Sua chave de licença (caso tenha trocado de navegador ou reinstalado):',
    friendIntro: 'Tem algum colega ou amigo que assiste a aulas online? Compartilhe o código {code} — ele dá +5 horas de IA bônus em qualquer pacote até 31 de janeiro de 2027 (um uso por e-mail):',
    friendFreeLine: 'E, como sempre, o modo Mic (microfone) continua grátis para sempre.',
    closing: 'Feliz Ano Novo e boas aulas,',
    signoff: 'Pierre e Victoria',
    ps: 'P.S. Se o LessonScriptor ajudou você este ano, uma avaliação de uma frase na Chrome Web Store ajuda demais uma ferramenta independente:',
    unsubscribe: 'Prefere não receber mais e-mails nossos?',
  },
  it: {
    subject: 'Un regalo di ringraziamento: 5 ore di IA gratuite aggiunte al tuo account LessonScriptor',
    greeting: 'Ciao,',
    intro: 'Siamo Pierre e Victoria: grazie per aver scelto un pacchetto IA di LessonScriptor quest’anno. Essendo un piccolo team di due persone, ogni persona che ci sostiene ci permette di continuare a migliorare lo strumento.',
    giftBold: 'Per ringraziarti per il nuovo anno, abbiamo aggiunto automaticamente 5 ore di IA gratuite al tuo account.',
    giftTail: 'Non scadono mai e non devi riscattare nulla.',
    keyLabel: 'La tua chiave di licenza (nel caso avessi cambiato browser o reinstallato l’estensione):',
    friendIntro: 'Hai un compagno di corso o un amico che segue lezioni online? Condividi il codice {code}: offre +5 ore di IA bonus su qualsiasi pacchetto fino al 31 gennaio 2027 (un utilizzo per email):',
    friendFreeLine: 'E come sempre, la modalità Mic (microfono) resta gratuita per sempre.',
    closing: 'Buon anno e in bocca al lupo per le tue lezioni,',
    signoff: 'Pierre e Victoria',
    ps: 'P.S. Se LessonScriptor ti ha aiutato quest’anno, una recensione di una frase sul Chrome Web Store aiuta tantissimo uno strumento indipendente:',
    unsubscribe: 'Preferisci non ricevere più email da noi?',
  },
  zh: {
    subject: '新年答谢礼：已为你的 LessonScriptor 账户添加 5 小时免费 AI 时长',
    greeting: '你好，',
    intro: '我们是 Pierre 和 Victoria——非常感谢你在过去一年购买了 LessonScriptor AI 时长包。我们只是一个两个人的小团队，每一位支持者都让我们能够继续做下去。',
    giftBold: '作为新年答谢，我们已自动为你的账户添加了 5 小时免费 AI 时长。',
    giftTail: '这些时长永不过期，无需手动兑换。',
    keyLabel: '你的许可证密钥（以防你更换了浏览器或重新安装了扩展程序）：',
    friendIntro: '有正在上网课的同学或朋友吗？分享优惠码 {code}——在 2027 年 1 月 31 日前购买任意 AI 时长包可额外获赠 +5 小时奖励时长（每个邮箱限用一次）：',
    friendFreeLine: '一如既往，Mic 麦克风模式永久免费。',
    closing: '新年快乐，祝你学业顺利，',
    signoff: 'Pierre 和 Victoria',
    ps: 'P.S. 如果 LessonScriptor 今年帮到了你，在 Chrome Web Store 留下一句话评价对独立小工具帮助很大：',
    unsubscribe: '不想再收到我们的邮件？',
  },
}

const args = process.argv.slice(2)
const hasFlag = (flag) => args.includes(flag)
const getArgValue = (flag) => {
  const idx = args.indexOf(flag)
  return idx !== -1 && args[idx + 1] ? args[idx + 1] : null
}

const testEmail = getArgValue('--test-email')
const testLocale = getArgValue('--locale') || 'en'
const localeCsvPath = getArgValue('--locale-csv')
const apply = hasFlag('--apply')
const send = hasFlag('--send')
const resendUnsent = hasFlag('--resend-unsent')

function resolveGiftLocale(raw) {
  return typeof raw === 'string' && GIFT_LOCALES.includes(raw) ? raw : 'en'
}

function parseCsvLine(line) {
  const out = []
  let cur = ''
  let inQuotes = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"'
        i++
      } else {
        inQuotes = !inQuotes
      }
    } else if (ch === ',' && !inQuotes) {
      out.push(cur)
      cur = ''
    } else {
      cur += ch
    }
  }
  out.push(cur)
  return out
}

function loadLocaleHintsFromCsv(csvPath) {
  const raw = fs.readFileSync(csvPath, 'utf8')
  const lines = raw.replace(/^\uFEFF/, '').trim().split(/\r?\n/)
  if (lines.length === 0) return new Map()
  const headers = parseCsvLine(lines[0])
  const emailIdx = headers.indexOf('Email')
  const countryIdx = headers.indexOf('Address Country')
  const cityIdx = headers.indexOf('Address City')
  if (emailIdx === -1 || countryIdx === -1) {
    throw new Error(`CSV missing required Email / Address Country columns: ${csvPath}`)
  }

  const map = new Map()
  for (let i = 1; i < lines.length; i++) {
    if (!lines[i].trim()) continue
    const cols = parseCsvLine(lines[i])
    const email = (cols[emailIdx] || '').trim().toLowerCase()
    if (!email) continue
    const country = (cols[countryIdx] || '').trim().toUpperCase()
    const city = cityIdx !== -1 ? (cols[cityIdx] || '').trim() : ''
    if (!map.has(email) || (!map.get(email).country && country)) {
      map.set(email, { country, city })
    }
  }
  return map
}

function inferLocaleFromCustomer({ email, country, city }) {
  const normalizedEmail = email.trim().toLowerCase()
  const c = (country || '').trim().toUpperCase()
  if (c === 'FR') return 'fr'
  if (SPANISH_COUNTRIES.has(c)) return 'es'
  if (c === 'BR' || c === 'PT') return 'pt'
  if (c === 'DE' || c === 'AT') return 'de'
  if (c === 'IT') return 'it'
  if (c === 'CN' || c === 'TW' || c === 'HK') return 'zh'
  if (c === 'CH') {
    return FRENCH_SWISS_CITY_RE.test(city || '') ? 'fr' : 'de'
  }
  if (c === 'MC') {
    return normalizedEmail.endsWith('.it') ? 'it' : 'fr'
  }
  if (normalizedEmail.endsWith('.fr')) return 'fr'
  if (normalizedEmail.endsWith('.de')) return 'de'
  if (normalizedEmail.endsWith('.es')) return 'es'
  if (normalizedEmail.endsWith('.it')) return 'it'
  if (normalizedEmail.endsWith('.br')) return 'pt'
  return 'en'
}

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

function buildUnsubscribeUrl(email, locale) {
  const secret = process.env.UNSUBSCRIBE_SECRET
  if (!secret) throw new Error('UNSUBSCRIBE_SECRET must be set')
  const normalized = email.trim().toLowerCase()
  const token = crypto.createHmac('sha256', secret).update(normalized).digest('hex')
  const params = new URLSearchParams({ email: normalized, token, locale })
  return `${SITE_URL}/api/unsubscribe?${params.toString()}`
}

function buildGiftEmail(email, licenseKey, rawLocale = 'en') {
  const locale = resolveGiftLocale(rawLocale)
  const t = GIFT_TEMPLATES[locale]
  const friendOfferUrl = `${SITE_URL}/${locale}?coupon=${FRIEND_COUPON_CODE}#pricing`
  const unsubscribeUrl = process.env.UNSUBSCRIBE_SECRET
    ? buildUnsubscribeUrl(email, locale)
    : `${SITE_URL}/api/unsubscribe?email=${encodeURIComponent(email)}&token=PREVIEW&locale=${locale}`

  const text = [
    t.greeting,
    '',
    t.intro,
    '',
    `${t.giftBold} ${t.giftTail}`,
    '',
    `${t.keyLabel} ${licenseKey}`,
    '',
    t.friendIntro.replace('{code}', FRIEND_COUPON_CODE),
    friendOfferUrl,
    '',
    t.friendFreeLine,
    '',
    t.closing,
    t.signoff,
    'LessonScriptor',
    '',
    `${t.ps} ${CHROME_STORE_URL}`,
    '',
    `${t.unsubscribe} ${unsubscribeUrl}`,
  ].join('\n')

  const e = escapeHtml
  const friendHtml = e(t.friendIntro).replace(
    '{code}',
    `<code style="background:#f0ece6;padding:2px 6px;border-radius:4px;">${e(FRIEND_COUPON_CODE)}</code>`
  )
  const html = `<div style="font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:15px;line-height:1.6;color:#1a1714">
<p>${e(t.greeting)}</p>
<p>${e(t.intro)}</p>
<p style="background:#fdf6e3;border-left:3px solid #d4a017;padding:10px 14px;border-radius:4px;"><strong>${e(t.giftBold)}</strong> ${e(t.giftTail)}</p>
<p>${e(t.keyLabel)} <code style="background:#f0ece6;padding:2px 6px;border-radius:4px;">${e(licenseKey)}</code></p>
<p>${friendHtml} <a href="${e(friendOfferUrl)}">${e(friendOfferUrl)}</a></p>
<p>${e(t.friendFreeLine)}</p>
<p>${e(t.closing)}<br/>${e(t.signoff)}<br/>LessonScriptor</p>
<p style="font-size:14px;color:#4a433d">${e(t.ps)} <a href="${e(CHROME_STORE_URL)}">${e(CHROME_STORE_URL)}</a></p>
<p style="margin-top:24px;padding-top:16px;border-top:1px solid #e5ded6;font-size:12px;color:#8a8078">${e(t.unsubscribe)} <a href="${e(unsubscribeUrl)}">${e(unsubscribeUrl)}</a></p>
</div>`

  return { subject: t.subject, html, text }
}

function createDb() {
  const url = process.env.LS_DATABASE_URL
  if (!url) throw new Error('LS_DATABASE_URL must be set')
  const ca = process.env.LS_DATABASE_CA_CERT
  const tlsHost = process.env.LS_DATABASE_TLS_HOST || new URL(url).hostname
  return postgres(url, {
    ssl: ca
      ? {
          ca: ca.replace(/\\n/g, '\n'),
          checkServerIdentity: (_servername, cert) => tls.checkServerIdentity(tlsHost, cert),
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

async function sendWithRetry(resend, payload) {
  const first = await resend.emails.send(payload)
  if (!first.error) return first
  const msg = JSON.stringify(first.error)
  if (/429|rate.?limit/i.test(msg)) {
    await sleep(RATE_LIMIT_RETRY_MS)
    return resend.emails.send(payload)
  }
  return first
}

async function main() {
  if (testEmail) {
    const locale = resolveGiftLocale(testLocale)
    const { resend, from, replyTo } = createResend()
    const { subject, html, text } = buildGiftEmail(testEmail, '00000000-0000-4000-8000-PREVIEWKEY00', locale)
    const { error } = await sendWithRetry(resend, { from, to: testEmail, replyTo, subject: `[PREVIEW:${locale}] ${subject}`, html, text })
    if (error) throw new Error(`Resend error: ${JSON.stringify(error)}`)
    console.log(`Preview email (${locale}) sent to ${testEmail}`)
    return
  }

  const localeHints = localeCsvPath ? loadLocaleHintsFromCsv(localeCsvPath) : new Map()
  if (localeCsvPath) {
    console.log(`Loaded ${localeHints.size} email locale hints from ${localeCsvPath}`)
  }

  const sql = createDb()
  try {
    const rows = await sql`
      SELECT DISTINCT
        LOWER(TRIM(u.email)) AS email,
        u.license_key,
        u.unsubscribed,
        u.is_unlimited,
        u.locale AS stored_locale,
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

    const eligible = rows
      .filter((r) => !isInternalOrPlaceholderEmail(r.email))
      .map((r) => {
        const stored = typeof r.stored_locale === 'string' && GIFT_LOCALES.includes(r.stored_locale)
          ? r.stored_locale
          : null
        const hint = localeHints.get(r.email)
        return {
          ...r,
          locale: stored ?? inferLocaleFromCustomer({ email: r.email, country: hint?.country, city: hint?.city }),
        }
      })

    const alreadyGifted = eligible.filter((r) => r.already_gifted)
    const pendingGift = eligible.filter((r) => !r.already_gifted)
    const unsubscribedCount = eligible.filter((r) => r.unsubscribed).length
    const worstCaseCost = (pendingGift.length * (GIFT_SECONDS / 3600) * ESTIMATED_COST_PER_HOUR_USD).toFixed(2)
    const localeCounts = {}
    for (const row of eligible) {
      localeCounts[row.locale] = (localeCounts[row.locale] || 0) + 1
    }

    console.log(`Campaign: ${CAMPAIGN_ID} (+${GIFT_SECONDS / 3600}h per buyer)`)
    console.log(`Total matching non-unlimited buyers (last 365d): ${rows.length}`)
    console.log(`After excluding internal/placeholder domains:    ${eligible.length}`)
    console.log(`Already credited with ${CAMPAIGN_ID}:          ${alreadyGifted.length}`)
    console.log(`Pending credit grant:                            ${pendingGift.length}`)
    console.log(`Unsubscribed (will still get hours, no email):   ${unsubscribedCount}`)
    console.log(`Locale breakdown:                                ${JSON.stringify(localeCounts)}`)
    console.log(`Worst-case Groq AI cost (@ $${ESTIMATED_COST_PER_HOUR_USD}/h, 100% used): $${worstCaseCost}`)

    if (!apply && !send) {
      const sample = buildGiftEmail('buyer@example.com', '00000000-0000-4000-8000-EXAMPLEKEY00', resolveGiftLocale(testLocale))
      console.log(`\n--- DRY RUN (no DB writes, no emails sent; preview locale=${resolveGiftLocale(testLocale)}) ---`)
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
        newlyCredited.push({ email: row.email, licenseKey, unsubscribed: row.unsubscribed, locale: row.locale })
      }
      console.log(`\nCredited ${newlyCredited.length} account(s) with +${GIFT_SECONDS / 3600}h.`)
    }

    if (send) {
      const { resend, from, replyTo } = createResend()
      const recipients = resendUnsent
        ? eligible.filter((r) => !r.unsubscribed).map((r) => ({ email: r.email, licenseKey: r.license_key, locale: r.locale }))
        : newlyCredited.filter((r) => !r.unsubscribed)

      let sentCount = 0
      let failCount = 0
      const sentLocales = {}
      for (const recipient of recipients) {
        if (!recipient.licenseKey) {
          console.warn(`SKIP ${recipient.email}: missing license_key`)
          failCount++
          continue
        }
        try {
          const { subject, html, text } = buildGiftEmail(recipient.email, recipient.licenseKey, recipient.locale)
          const { error } = await sendWithRetry(resend, { from, to: recipient.email, replyTo, subject, html, text })
          if (error) {
            console.error(`FAIL ${recipient.email} [${recipient.locale}]:`, error)
            failCount++
          } else {
            sentCount++
            sentLocales[recipient.locale] = (sentLocales[recipient.locale] || 0) + 1
            console.log(`SENT ${recipient.email} [${recipient.locale}]`)
          }
        } catch (err) {
          console.error(`FAIL ${recipient.email} [${recipient.locale}]:`, err)
          failCount++
        }
        await sleep(SEND_DELAY_MS)
      }
      console.log(`\nEmail summary: sent=${sentCount}, failed=${failCount}, locales=${JSON.stringify(sentLocales)}`)
    }
  } finally {
    await sql.end({ timeout: 5 })
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
