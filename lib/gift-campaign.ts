import { signUnsubscribeToken } from './unsubscribe-token'

export const CAMPAIGN_ID = 'newyear-2027-gift'
export const GIFT_SECONDS = 18000 // 5 hours
export const FRIEND_COUPON_CODE = '2027NEWYEAR'

export const GIFT_LOCALES = ['en', 'fr', 'es', 'de', 'pt', 'it', 'zh'] as const
export type GiftLocale = (typeof GIFT_LOCALES)[number]

const SITE_URL = 'https://lessonscriptor.com'
const CHROME_STORE_URL = 'https://chromewebstore.google.com/detail/lessonscriptor/apofgfejefeeepabfbaabdijnokbpcgp'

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

interface GiftTemplate {
  subject: string
  greeting: string
  intro: string
  giftBold: string
  giftTail: string
  keyLabel: string
  friendIntro: string // contains {code}
  friendFreeLine: string
  closing: string
  signoff: string
  ps: string
  unsubscribe: string
}

const GIFT_TEMPLATES: Record<GiftLocale, GiftTemplate> = {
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

export function resolveGiftLocale(rawLocale: unknown): GiftLocale {
  return typeof rawLocale === 'string' && (GIFT_LOCALES as readonly string[]).includes(rawLocale)
    ? (rawLocale as GiftLocale)
    : 'en'
}

export function inferLocaleFromCustomer({
  email,
  country,
  city,
}: {
  email: string
  country?: string | null
  city?: string | null
}): GiftLocale {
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

function buildUnsubscribeUrl(email: string, locale: GiftLocale): string {
  const token = signUnsubscribeToken(email)
  const params = new URLSearchParams({ email: email.trim().toLowerCase(), token, locale })
  return `${SITE_URL}/api/unsubscribe?${params.toString()}`
}

export function buildExistingCustomerGiftEmail({
  email,
  licenseKey,
  locale: rawLocale = 'en',
}: {
  email: string
  licenseKey: string
  locale?: GiftLocale | string | null
}): { subject: string; html: string; text: string } {
  const locale = resolveGiftLocale(rawLocale)
  const t = GIFT_TEMPLATES[locale]
  const friendOfferUrl = `${SITE_URL}/${locale}?coupon=${FRIEND_COUPON_CODE}#pricing`
  const unsubscribeUrl = buildUnsubscribeUrl(email, locale)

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
