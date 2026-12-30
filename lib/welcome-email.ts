import { Resend } from 'resend'
import { signUnsubscribeToken } from './unsubscribe-token'

const SITE_URL = 'https://lessonscriptor.com'
const CHROME_STORE_URL = 'https://chromewebstore.google.com/detail/lessonscriptor/apofgfejefeeepabfbaabdijnokbpcgp'

export const SUPPORTED_LOCALES = ['en', 'fr', 'es', 'de', 'pt', 'it', 'zh'] as const
export type Locale = (typeof SUPPORTED_LOCALES)[number]

export function resolveLocale(raw: unknown): Locale {
  return typeof raw === 'string' && (SUPPORTED_LOCALES as readonly string[]).includes(raw)
    ? (raw as Locale)
    : 'en'
}

interface Template {
  subject: string
  greetingNamed: string // contains {name}
  greetingAnon: string
  intro: string
  ready: string
  keyIntro: string // contains {key}
  leadIn: string
  bullets: [string, string, string]
  replies: string
  closing: string
  signoff: string
  unsubscribe: string // contains {url}
}

const TEMPLATES: Record<Locale, Template> = {
  en: {
    subject: 'Welcome to LessonScriptor 🎓 — a quick hello from Pierre & Victoria',
    greetingNamed: 'Hi {name},',
    greetingAnon: 'Hi there,',
    intro: "Pierre and Victoria here — the two people behind LessonScriptor. Thank you so much for grabbing a Tab Audio credit pack. We're a tiny team, so every person who trusts us genuinely makes our week.",
    ready: "You're all set — your credits are ready whenever you are.",
    keyIntro: 'Your license key: {key} — paste it into the LessonScriptor extension to activate AI transcription.',
    leadIn: "You've only just started, so we're not going to ask you for a review yet :) But we build this around what real users tell us, so keep this in the back of your mind:",
    bullets: [
      'Anything confusing or not working right? Just hit reply.',
      "Something that'd make it fit your workflow better? We want to hear it.",
      'Even a one-line first impression helps.',
    ],
    replies: 'Replies come straight to the two of us, and we answer every one personally.',
    closing: 'Thanks for being early — it matters.',
    signoff: 'Pierre & Victoria',
    unsubscribe: "Rather not hear from us again? {url}",
  },
  fr: {
    subject: 'Bienvenue sur LessonScriptor 🎓 — un petit mot de Pierre & Victoria',
    greetingNamed: 'Bonjour {name},',
    greetingAnon: 'Bonjour,',
    intro: "Ici Pierre et Victoria — les deux personnes derrière LessonScriptor. Un immense merci d'avoir pris un pack de crédits Tab Audio. Nous sommes une toute petite équipe, alors chaque personne qui nous fait confiance nous touche vraiment.",
    ready: 'Tout est prêt — vos crédits vous attendent dès que vous le souhaitez.',
    keyIntro: "Votre clé de licence : {key} — collez-la dans l'extension LessonScriptor pour activer la transcription IA.",
    leadIn: "Vous venez tout juste de commencer, donc on ne va pas vous demander un avis complet tout de suite :) Mais nous construisons LessonScriptor à partir des retours de nos utilisateurs, alors gardez ceci en tête :",
    bullets: [
      "Quelque chose n'est pas clair ou ne fonctionne pas comme prévu ? Répondez simplement à cet e-mail.",
      "Une idée pour que l'outil s'adapte mieux à votre façon de travailler ? On veut l'entendre.",
      'Même une première impression en une ligne nous aide énormément.',
    ],
    replies: 'Vos réponses nous arrivent directement, à tous les deux, et nous répondons personnellement à chacune.',
    closing: "Merci d'être là dès le début — ça compte beaucoup pour nous.",
    signoff: 'Pierre & Victoria',
    unsubscribe: 'Vous préférez ne plus recevoir de nos nouvelles ? {url}',
  },
  es: {
    subject: 'Bienvenido a LessonScriptor 🎓 — un saludo de Pierre y Victoria',
    greetingNamed: 'Hola {name}:',
    greetingAnon: 'Hola:',
    intro: 'Somos Pierre y Victoria, las dos personas detrás de LessonScriptor. Muchísimas gracias por conseguir un paquete de créditos de Tab Audio. Somos un equipo muy pequeño, así que cada persona que confía en nosotros nos alegra el día.',
    ready: 'Ya está todo listo: tus créditos están disponibles cuando quieras.',
    keyIntro: 'Tu clave de licencia: {key}. Pégala en la extensión de LessonScriptor para activar la transcripción con IA.',
    leadIn: 'Acabas de empezar, así que no vamos a pedirte una opinión completa todavía :) Pero construimos LessonScriptor a partir de lo que nos cuentan los usuarios reales, así que ten esto en mente:',
    bullets: [
      '¿Algo confuso o que no funciona como esperabas? Solo responde a este correo.',
      '¿Algo que lo haría encajar mejor en tu forma de trabajar? Queremos escucharlo.',
      'Incluso una primera impresión en una línea nos ayuda muchísimo.',
    ],
    replies: 'Tus respuestas nos llegan directamente a los dos, y respondemos personalmente a cada una.',
    closing: 'Gracias por estar desde el principio: significa mucho para nosotros.',
    signoff: 'Pierre y Victoria',
    unsubscribe: '¿Prefieres no recibir más correos nuestros? {url}',
  },
  de: {
    subject: 'Willkommen bei LessonScriptor 🎓 — ein kurzer Gruß von Pierre & Victoria',
    greetingNamed: 'Hallo {name},',
    greetingAnon: 'Hallo,',
    intro: 'Hier sind Pierre und Victoria – die zwei Menschen hinter LessonScriptor. Vielen Dank, dass Sie sich ein Tab-Audio-Guthabenpaket geholt haben. Wir sind ein winziges Team, deshalb freut uns jede Person, die uns vertraut, ganz besonders.',
    ready: 'Alles ist startklar – Ihr Guthaben steht bereit, wann immer Sie möchten.',
    keyIntro: 'Ihr Lizenzschlüssel: {key} – fügen Sie ihn in die LessonScriptor-Erweiterung ein, um die KI-Transkription zu aktivieren.',
    leadIn: 'Sie haben gerade erst angefangen, deshalb bitten wir Sie noch nicht um eine Bewertung :) Aber wir entwickeln LessonScriptor auf Basis von echtem Nutzer-Feedback, also behalten Sie das im Hinterkopf:',
    bullets: [
      'Etwas unklar oder funktioniert nicht wie erwartet? Antworten Sie einfach auf diese E-Mail.',
      'Etwas, das es besser an Ihren Workflow anpassen würde? Wir wollen es hören.',
      'Schon ein erster Eindruck in einem Satz hilft uns sehr.',
    ],
    replies: 'Ihre Antworten kommen direkt bei uns beiden an, und wir beantworten jede einzelne persönlich.',
    closing: 'Danke, dass Sie von Anfang an dabei sind – das bedeutet uns viel.',
    signoff: 'Pierre & Victoria',
    unsubscribe: 'Möchten Sie keine E-Mails mehr von uns erhalten? {url}',
  },
  pt: {
    subject: 'Bem-vindo ao LessonScriptor 🎓 — um olá de Pierre e Victoria',
    greetingNamed: 'Olá {name},',
    greetingAnon: 'Olá,',
    intro: 'Aqui são Pierre e Victoria — as duas pessoas por trás do LessonScriptor. Muito obrigado por adquirir um pacote de créditos do Tab Audio. Somos uma equipe pequena, então cada pessoa que confia na gente alegra a nossa semana.',
    ready: 'Está tudo pronto — seus créditos estão disponíveis quando você quiser.',
    keyIntro: 'A sua chave de licença: {key} — cole-a na extensão do LessonScriptor para ativar a transcrição por IA.',
    leadIn: 'Você acabou de começar, então não vamos pedir uma avaliação completa ainda :) Mas construímos o LessonScriptor com base no que os usuários reais nos contam, então guarde isto:',
    bullets: [
      'Algo confuso ou que não funciona como esperado? É só responder a este e-mail.',
      'Algo que o deixaria mais adequado ao seu fluxo de trabalho? Queremos ouvir.',
      'Até uma primeira impressão em uma linha já ajuda muito.',
    ],
    replies: 'Suas respostas chegam direto para nós dois, e respondemos pessoalmente a cada uma.',
    closing: 'Obrigado por estar aqui desde o início — isso significa muito.',
    signoff: 'Pierre e Victoria',
    unsubscribe: 'Prefere não receber mais e-mails nossos? {url}',
  },
  it: {
    subject: 'Ti diamo il benvenuto su LessonScriptor 🎓: un saluto da Pierre e Victoria',
    greetingNamed: 'Ciao {name},',
    greetingAnon: 'Ciao,',
    intro: 'Siamo Pierre e Victoria, le due persone dietro LessonScriptor. Grazie di cuore per aver preso un pacchetto di crediti Audio scheda. Siamo un team piccolissimo: ogni persona che si fida di noi ci fa davvero piacere.',
    ready: 'È tutto pronto: i tuoi crediti ti aspettano quando vuoi.',
    keyIntro: "La tua chiave di licenza: {key}. Incollala nell'estensione LessonScriptor per attivare la trascrizione con l'IA.",
    leadIn: 'Hai appena iniziato, quindi non ti chiediamo ancora una recensione :) Però costruiamo LessonScriptor su quello che ci raccontano le persone che lo usano, quindi tienilo a mente:',
    bullets: [
      "Qualcosa non è chiaro o non funziona? Rispondi pure a questa email.",
      'Qualcosa che lo renderebbe più adatto al tuo modo di studiare o lavorare? Vogliamo saperlo.',
      'Anche una prima impressione di una riga ci aiuta.',
    ],
    replies: 'Le risposte arrivano direttamente a noi due, e rispondiamo personalmente a ognuna.',
    closing: "Grazie per esserci fin dall'inizio: per noi conta molto.",
    signoff: 'Pierre e Victoria',
    unsubscribe: 'Preferisci non ricevere più email da noi? {url}',
  },
  zh: {
    subject: '欢迎使用 LessonScriptor 🎓 — 来自 Pierre 和 Victoria 的问候',
    greetingNamed: '你好 {name}，',
    greetingAnon: '你好，',
    intro: '我们是 Pierre 和 Victoria——LessonScriptor 背后的两个人。非常感谢你购买 Tab Audio 额度包。我们是一个很小的团队，所以每一位信任我们的用户都让我们特别开心。',
    ready: '一切都已就绪——你的额度随时可以使用。',
    keyIntro: '你的许可证密钥：{key}——请粘贴到 LessonScriptor 扩展程序中以启用 AI 转录。',
    leadIn: '你才刚刚开始，所以我们现在不会请你写评价 :) 但我们是根据真实用户的反馈来打造 LessonScriptor 的，所以请记住：',
    bullets: [
      '有什么让你困惑，或运行得不如预期？直接回复这封邮件就好。',
      '有什么能让它更贴合你的工作流程？我们很想听。',
      '哪怕只是一句话的初步印象，也对我们帮助很大。',
    ],
    replies: '你的回复会直接发到我们两个人手中，我们会亲自回复每一封。',
    closing: '谢谢你在最早期就加入——这对我们意义重大。',
    signoff: 'Pierre 和 Victoria',
    unsubscribe: '不想再收到我们的邮件？{url}',
  },
}

interface RepeatTemplate {
  subject: string
  greetingNamed: string // contains {name}
  greetingAnon: string
  intro: string
  keyReminder: string // contains {key}
  reviewAsk: string // contains {storeUrl}
  closing: string
  signoff: string
  unsubscribe: string // contains {url}
}

const REPEAT_TEMPLATES: Record<Locale, RepeatTemplate> = {
  en: {
    subject: 'Thanks for coming back to LessonScriptor 🎓',
    greetingNamed: 'Hi {name},',
    greetingAnon: 'Hi there,',
    intro: "It's Pierre and Victoria again — thank you so much for grabbing another Tab Audio credit pack. Having you come back means a lot to us.",
    keyReminder: "Here's your license key again, in case you need it: {key}",
    reviewAsk: "If LessonScriptor's been useful for your classes or work, a short review on the Chrome Web Store would genuinely help us out: {storeUrl}",
    closing: 'Thanks again for trusting us twice — we really appreciate it.',
    signoff: 'Pierre & Victoria',
    unsubscribe: 'Rather not hear from us again? {url}',
  },
  fr: {
    subject: 'Merci de revenir sur LessonScriptor 🎓',
    greetingNamed: 'Bonjour {name},',
    greetingAnon: 'Bonjour,',
    intro: "C'est encore Pierre et Victoria — merci beaucoup d'avoir repris un pack de crédits Tab Audio. Vous revoir nous touche vraiment.",
    keyReminder: 'Voici à nouveau votre clé de licence, au cas où : {key}',
    reviewAsk: "Si LessonScriptor vous a été utile, un petit avis sur le Chrome Web Store nous aiderait énormément : {storeUrl}",
    closing: 'Merci encore de nous faire confiance une deuxième fois — ça compte beaucoup pour nous.',
    signoff: 'Pierre & Victoria',
    unsubscribe: 'Vous préférez ne plus recevoir de nos nouvelles ? {url}',
  },
  es: {
    subject: 'Gracias por volver a LessonScriptor 🎓',
    greetingNamed: 'Hola {name}:',
    greetingAnon: 'Hola:',
    intro: 'Otra vez somos Pierre y Victoria — muchas gracias por conseguir otro paquete de créditos de Tab Audio. Que vuelvas significa mucho para nosotros.',
    keyReminder: 'Aquí tienes de nuevo tu clave de licencia, por si acaso: {key}',
    reviewAsk: 'Si LessonScriptor te ha sido útil, una breve reseña en la Chrome Web Store nos ayudaría muchísimo: {storeUrl}',
    closing: 'Gracias de nuevo por confiar en nosotros dos veces — lo valoramos mucho.',
    signoff: 'Pierre y Victoria',
    unsubscribe: '¿Prefieres no recibir más correos nuestros? {url}',
  },
  de: {
    subject: 'Danke, dass Sie zu LessonScriptor zurückgekommen sind 🎓',
    greetingNamed: 'Hallo {name},',
    greetingAnon: 'Hallo,',
    intro: 'Hier sind wieder Pierre und Victoria – vielen Dank, dass Sie sich ein weiteres Tab-Audio-Guthabenpaket geholt haben. Dass Sie zurückkommen, bedeutet uns sehr viel.',
    keyReminder: 'Hier ist Ihr Lizenzschlüssel noch einmal, falls Sie ihn brauchen: {key}',
    reviewAsk: 'Wenn Ihnen LessonScriptor geholfen hat, würde uns eine kurze Bewertung im Chrome Web Store sehr helfen: {storeUrl}',
    closing: 'Danke, dass Sie uns ein zweites Mal vertrauen – das bedeutet uns wirklich viel.',
    signoff: 'Pierre & Victoria',
    unsubscribe: 'Möchten Sie keine E-Mails mehr von uns erhalten? {url}',
  },
  pt: {
    subject: 'Obrigado por voltar ao LessonScriptor 🎓',
    greetingNamed: 'Olá {name},',
    greetingAnon: 'Olá,',
    intro: 'Aqui são novamente Pierre e Victoria — muito obrigado por adquirir mais um pacote de créditos do Tab Audio. Você voltar significa muito para nós.',
    keyReminder: 'Aqui está novamente a sua chave de licença, caso precise: {key}',
    reviewAsk: 'Se o LessonScriptor tem sido útil, uma breve avaliação na Chrome Web Store ajudaria muito: {storeUrl}',
    closing: 'Obrigado novamente por confiar em nós pela segunda vez — isso significa muito.',
    signoff: 'Pierre e Victoria',
    unsubscribe: 'Prefere não receber mais e-mails nossos? {url}',
  },
  it: {
    subject: 'Grazie di aver scelto di nuovo LessonScriptor 🎓',
    greetingNamed: 'Ciao {name},',
    greetingAnon: 'Ciao,',
    intro: 'Siamo ancora Pierre e Victoria: grazie davvero per aver preso un altro pacchetto di crediti Audio scheda. Rivederti qui per noi significa tanto.',
    keyReminder: 'Ecco di nuovo la tua chiave di licenza, se ti serve: {key}',
    reviewAsk: 'Se LessonScriptor ti è stato utile per lo studio o il lavoro, una breve recensione sul Chrome Web Store ci aiuterebbe davvero: {storeUrl}',
    closing: 'Grazie ancora per aver scelto di fidarti di noi una seconda volta.',
    signoff: 'Pierre e Victoria',
    unsubscribe: 'Preferisci non ricevere più email da noi? {url}',
  },
  zh: {
    subject: '感谢你再次选择 LessonScriptor 🎓',
    greetingNamed: '你好 {name}，',
    greetingAnon: '你好，',
    intro: '我们是 Pierre 和 Victoria——非常感谢你再次购买 Tab Audio 额度包。你的回归对我们意义重大。',
    keyReminder: '这是你的许可证密钥，以防你需要：{key}',
    reviewAsk: '如果 LessonScriptor 对你有帮助，能否在 Chrome Web Store 给我们留个简短的评价？这会帮我们很多：{storeUrl}',
    closing: '再次感谢你两次信任我们——这对我们意义重大。',
    signoff: 'Pierre 和 Victoria',
    unsubscribe: '不想再收到我们的邮件？{url}',
  },
}

const BONUS_LINE: Record<Locale, string> = {
  en: 'Bonus applied: +{hours} free AI hours have been added to your account.',
  fr: 'Bonus appliqué : +{hours} heures d’IA offertes ont été ajoutées à votre compte.',
  es: 'Bono aplicado: se han añadido +{hours} horas de IA gratis a tu cuenta.',
  de: 'Bonus gutgeschrieben: +{hours} kostenlose KI-Stunden wurden Ihrem Konto hinzugefügt.',
  pt: 'Bônus aplicado: +{hours} horas de IA grátis foram adicionadas à sua conta.',
  it: 'Bonus applicato: +{hours} ore di IA gratuite sono state aggiunte al tuo account.',
  zh: '奖励已到账：+{hours} 小时免费 AI 转录时长已添加到你的账户。',
}

interface CouponGiftTemplate {
  subject: string // contains {hours}
  greeting: string
  intro: string // contains {hours}, {code}
  keyIntro: string // contains {key}
  howTo: string // contains {storeUrl}
  closing: string
  signoff: string
  unsubscribe: string // contains {url}
}

const COUPON_GIFT_TEMPLATES: Record<Locale, CouponGiftTemplate> = {
  en: {
    subject: 'Your {hours} free AI hours on LessonScriptor 🎓',
    greeting: 'Hi there,',
    intro: 'Your code {code} worked — we added {hours} free AI hours to your LessonScriptor account. They never expire, and Free mode (microphone) stays free forever.',
    keyIntro: 'Your license key: {key} — paste it into LessonScriptor Settings to unlock Tab Audio AI mode and Magic.',
    howTo: "Haven't installed the extension yet? Grab it on the Chrome Web Store: {storeUrl}",
    closing: 'Enjoy your classes — hit reply anytime if you need help.',
    signoff: 'Pierre & Victoria',
    unsubscribe: 'Rather not hear from us again? {url}',
  },
  fr: {
    subject: 'Vos {hours} heures d’IA gratuites sur LessonScriptor 🎓',
    greeting: 'Bonjour,',
    intro: 'Votre code {code} est activé — nous avons ajouté {hours} heures d’IA gratuites à votre compte LessonScriptor. Elles n’expirent jamais, et le mode Mic reste gratuit pour toujours.',
    keyIntro: "Votre clé de licence : {key} — collez-la dans les Paramètres de LessonScriptor pour activer l’Audio d’onglet (IA) et Magic.",
    howTo: "Vous n’avez pas encore installé l’extension ? Voici le lien Chrome Web Store : {storeUrl}",
    closing: 'Bons cours — répondez à cet e-mail si vous avez la moindre question.',
    signoff: 'Pierre & Victoria',
    unsubscribe: 'Vous préférez ne plus recevoir de nos nouvelles ? {url}',
  },
  es: {
    subject: 'Tus {hours} horas de IA gratis en LessonScriptor 🎓',
    greeting: 'Hola:',
    intro: 'Tu código {code} funcionó: añadimos {hours} horas de IA gratis a tu cuenta de LessonScriptor. No caducan nunca y el modo Mic sigue siendo gratis para siempre.',
    keyIntro: 'Tu clave de licencia: {key}. Pégala en los Ajustes de LessonScriptor para activar el modo Audio de pestaña (IA) y Magic.',
    howTo: '¿Aún no has instalado la extensión? Consíguela en la Chrome Web Store: {storeUrl}',
    closing: 'Disfruta de tus clases — responde a este correo cuando necesites ayuda.',
    signoff: 'Pierre y Victoria',
    unsubscribe: '¿Prefieres no recibir más correos nuestros? {url}',
  },
  de: {
    subject: 'Ihre {hours} kostenlosen KI-Stunden für LessonScriptor 🎓',
    greeting: 'Hallo,',
    intro: 'Ihr Code {code} hat funktioniert – wir haben Ihrem LessonScriptor-Konto {hours} kostenlose KI-Stunden gutgeschrieben. Sie verfallen nie, und der Mic-Modus bleibt dauerhaft kostenlos.',
    keyIntro: 'Ihr Lizenzschlüssel: {key} – fügen Sie ihn in den Einstellungen von LessonScriptor ein, um Tab-Audio (KI) und Magic zu aktivieren.',
    howTo: 'Erweiterung noch nicht installiert? Hier finden Sie sie im Chrome Web Store: {storeUrl}',
    closing: 'Viel Erfolg beim Lernen – antworten Sie einfach, falls Sie Hilfe brauchen.',
    signoff: 'Pierre & Victoria',
    unsubscribe: 'Möchten Sie keine E-Mails mehr von uns erhalten? {url}',
  },
  pt: {
    subject: 'Suas {hours} horas de IA grátis no LessonScriptor 🎓',
    greeting: 'Olá,',
    intro: 'Seu código {code} funcionou — adicionamos {hours} horas de IA grátis à sua conta LessonScriptor. Elas nunca expiram e o modo Mic continua grátis para sempre.',
    keyIntro: 'Sua chave de licença: {key} — cole nas Configurações do LessonScriptor para ativar o Áudio da guia (IA) e o Magic.',
    howTo: 'Ainda não instalou a extensão? Baixe na Chrome Web Store: {storeUrl}',
    closing: 'Boas aulas — responda este e-mail se precisar de ajuda.',
    signoff: 'Pierre e Victoria',
    unsubscribe: 'Prefere não receber mais e-mails nossos? {url}',
  },
  it: {
    subject: 'Le tue {hours} ore di IA gratuite su LessonScriptor 🎓',
    greeting: 'Ciao,',
    intro: 'Il tuo codice {code} ha funzionato: abbiamo aggiunto {hours} ore di IA gratuite al tuo account LessonScriptor. Non scadono mai e la modalità Mic resta gratuita per sempre.',
    keyIntro: "La tua chiave di licenza: {key}. Incollala nelle Impostazioni di LessonScriptor per attivare Audio scheda (IA) e Magic.",
    howTo: "Non hai ancora installato l'estensione? La trovi sul Chrome Web Store: {storeUrl}",
    closing: 'Buono studio: rispondi pure a questa email se hai bisogno.',
    signoff: 'Pierre e Victoria',
    unsubscribe: 'Preferisci non ricevere più email da noi? {url}',
  },
  zh: {
    subject: '你的 {hours} 小时 LessonScriptor 免费 AI 时长已到账 🎓',
    greeting: '你好，',
    intro: '兑换码 {code} 已生效——我们已为你的 LessonScriptor 账户添加 {hours} 小时免费 AI 转录时长。时长永不过期，Mic 模式依然永久免费。',
    keyIntro: '你的许可证密钥：{key}——请粘贴到 LessonScriptor 设置中以启用标签页音频 AI 模式和 Magic。',
    howTo: '还没有安装扩展程序？前往 Chrome Web Store 获取：{storeUrl}',
    closing: '祝学习顺利——有任何问题直接回复此邮件即可。',
    signoff: 'Pierre 和 Victoria',
    unsubscribe: '不想再收到我们的邮件？{url}',
  },
}

function formatBonusLine(locale: Locale, bonusHours?: number): string | null {
  if (!bonusHours || bonusHours <= 0) return null
  return BONUS_LINE[locale].replace('{hours}', String(bonusHours))
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

export function buildUnsubscribeUrl(email: string, locale: Locale): string {
  const token = signUnsubscribeToken(email)
  const params = new URLSearchParams({ email, token, locale })
  return `${SITE_URL}/api/unsubscribe?${params.toString()}`
}

export function buildWelcomeEmail(
  rawLocale: unknown,
  name: string | null,
  email: string,
  licenseKey: string | null = null,
  bonusHours?: number
): { subject: string; html: string; text: string } {
  const locale = resolveLocale(rawLocale)
  const t = TEMPLATES[locale]
  const trimmed = name && name.trim() ? name.trim() : null
  const greeting = trimmed ? t.greetingNamed.replace('{name}', trimmed) : t.greetingAnon
  const unsubscribeUrl = buildUnsubscribeUrl(email, locale)
  const unsubscribeText = t.unsubscribe.replace('{url}', unsubscribeUrl)
  const keyText = licenseKey ? t.keyIntro.replace('{key}', licenseKey) : null
  const bonusText = formatBonusLine(locale, bonusHours)

  const text = [
    greeting,
    '',
    t.intro,
    '',
    t.ready,
    ...(bonusText ? ['', bonusText] : []),
    ...(keyText ? ['', keyText] : []),
    '',
    t.leadIn,
    `- ${t.bullets[0]}`,
    `- ${t.bullets[1]}`,
    `- ${t.bullets[2]}`,
    '',
    t.replies,
    '',
    t.closing,
    '',
    t.signoff,
    'LessonScriptor',
    '',
    unsubscribeText,
  ].join('\n')

  const e = escapeHtml
  const unsubscribeHtml = e(t.unsubscribe).replace(
    '{url}',
    `<a href="${e(unsubscribeUrl)}">${e(unsubscribeUrl)}</a>`
  )
  const keyHtml = licenseKey
    ? e(t.keyIntro).replace('{key}', `<code style="background:#f0ece6;padding:2px 6px;border-radius:4px;">${e(licenseKey)}</code>`)
    : null

  const html = `<div style="font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:15px;line-height:1.6;color:#1a1714">
<p>${e(greeting)}</p>
<p>${e(t.intro)}</p>
<p><strong>${e(t.ready)}</strong></p>
${bonusText ? `<p style="background:#fdf6e3;border-left:3px solid #d4a017;padding:8px 12px;border-radius:4px;"><strong>${e(bonusText)}</strong></p>` : ''}
${keyHtml ? `<p>${keyHtml}</p>` : ''}
<p>${e(t.leadIn)}</p>
<ul>
<li>${e(t.bullets[0])}</li>
<li>${e(t.bullets[1])}</li>
<li>${e(t.bullets[2])}</li>
</ul>
<p>${e(t.replies)}</p>
<p>${e(t.closing)}</p>
<p>${e(t.signoff)}<br/>LessonScriptor</p>
<p style="margin-top:24px;padding-top:16px;border-top:1px solid #e5ded6;font-size:12px;color:#8a8078">${unsubscribeHtml}</p>
</div>`

  return { subject: t.subject, html, text }
}

export function buildRepeatPurchaseEmail(
  rawLocale: unknown,
  name: string | null,
  email: string,
  licenseKey: string,
  bonusHours?: number
): { subject: string; html: string; text: string } {
  const locale = resolveLocale(rawLocale)
  const t = REPEAT_TEMPLATES[locale]
  const trimmed = name && name.trim() ? name.trim() : null
  const greeting = trimmed ? t.greetingNamed.replace('{name}', trimmed) : t.greetingAnon
  const unsubscribeUrl = buildUnsubscribeUrl(email, locale)
  const unsubscribeText = t.unsubscribe.replace('{url}', unsubscribeUrl)
  const keyText = t.keyReminder.replace('{key}', licenseKey)
  const reviewText = t.reviewAsk.replace('{storeUrl}', CHROME_STORE_URL)
  const bonusText = formatBonusLine(locale, bonusHours)

  const text = [
    greeting,
    '',
    t.intro,
    ...(bonusText ? ['', bonusText] : []),
    '',
    keyText,
    '',
    reviewText,
    '',
    t.closing,
    '',
    t.signoff,
    'LessonScriptor',
    '',
    unsubscribeText,
  ].join('\n')

  const e = escapeHtml
  const unsubscribeHtml = e(t.unsubscribe).replace(
    '{url}',
    `<a href="${e(unsubscribeUrl)}">${e(unsubscribeUrl)}</a>`
  )
  const keyHtml = e(t.keyReminder).replace(
    '{key}',
    `<code style="background:#f0ece6;padding:2px 6px;border-radius:4px;">${e(licenseKey)}</code>`
  )
  const reviewHtml = e(t.reviewAsk).replace(
    '{storeUrl}',
    `<a href="${e(CHROME_STORE_URL)}">${e(CHROME_STORE_URL)}</a>`
  )

  const html = `<div style="font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:15px;line-height:1.6;color:#1a1714">
<p>${e(greeting)}</p>
<p>${e(t.intro)}</p>
${bonusText ? `<p style="background:#fdf6e3;border-left:3px solid #d4a017;padding:8px 12px;border-radius:4px;"><strong>${e(bonusText)}</strong></p>` : ''}
<p>${keyHtml}</p>
<p>${reviewHtml}</p>
<p>${e(t.closing)}</p>
<p>${e(t.signoff)}<br/>LessonScriptor</p>
<p style="margin-top:24px;padding-top:16px;border-top:1px solid #e5ded6;font-size:12px;color:#8a8078">${unsubscribeHtml}</p>
</div>`

  return { subject: t.subject, html, text }
}

export function buildCouponGiftEmail(
  rawLocale: unknown,
  email: string,
  licenseKey: string,
  hours: number,
  code: string
): { subject: string; html: string; text: string } {
  const locale = resolveLocale(rawLocale)
  const t = COUPON_GIFT_TEMPLATES[locale]
  const unsubscribeUrl = buildUnsubscribeUrl(email, locale)
  const subject = t.subject.replace('{hours}', String(hours))
  const introText = t.intro.replace('{hours}', String(hours)).replace('{code}', code)
  const keyText = t.keyIntro.replace('{key}', licenseKey)
  const howToText = t.howTo.replace('{storeUrl}', CHROME_STORE_URL)
  const unsubscribeText = t.unsubscribe.replace('{url}', unsubscribeUrl)

  const text = [
    t.greeting,
    '',
    introText,
    '',
    keyText,
    '',
    howToText,
    '',
    t.closing,
    '',
    t.signoff,
    'LessonScriptor',
    '',
    unsubscribeText,
  ].join('\n')

  const e = escapeHtml
  const introHtml = e(t.intro)
    .replace('{hours}', String(hours))
    .replace('{code}', `<code style="background:#f0ece6;padding:2px 6px;border-radius:4px;">${e(code)}</code>`)
  const keyHtml = e(t.keyIntro).replace(
    '{key}',
    `<code style="background:#f0ece6;padding:2px 6px;border-radius:4px;">${e(licenseKey)}</code>`
  )
  const howToHtml = e(t.howTo).replace(
    '{storeUrl}',
    `<a href="${e(CHROME_STORE_URL)}">${e(CHROME_STORE_URL)}</a>`
  )
  const unsubscribeHtml = e(t.unsubscribe).replace(
    '{url}',
    `<a href="${e(unsubscribeUrl)}">${e(unsubscribeUrl)}</a>`
  )

  const html = `<div style="font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:15px;line-height:1.6;color:#1a1714">
<p>${e(t.greeting)}</p>
<p>${introHtml}</p>
<p>${keyHtml}</p>
<p>${howToHtml}</p>
<p>${e(t.closing)}</p>
<p>${e(t.signoff)}<br/>LessonScriptor</p>
<p style="margin-top:24px;padding-top:16px;border-top:1px solid #e5ded6;font-size:12px;color:#8a8078">${unsubscribeHtml}</p>
</div>`

  return { subject, html, text }
}

interface SendWelcomeArgs {
  email: string
  name: string | null
  locale: unknown
  licenseKey?: string | null
  bonusHours?: number
}

export async function sendWelcomeEmail({ email, name, locale, licenseKey = null, bonusHours }: SendWelcomeArgs): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY
  const from = process.env.WELCOME_FROM_EMAIL
  const replyTo = process.env.WELCOME_REPLY_TO
  if (!apiKey || !from || !replyTo || !process.env.UNSUBSCRIBE_SECRET) {
    throw new Error(
      'welcome-email: RESEND_API_KEY, WELCOME_FROM_EMAIL, WELCOME_REPLY_TO and UNSUBSCRIBE_SECRET must be set'
    )
  }

  const { subject, html, text } = buildWelcomeEmail(locale, name, email, licenseKey, bonusHours)
  const resend = new Resend(apiKey)
  const { error } = await resend.emails.send({ from, to: email, replyTo, subject, html, text })
  if (error) {
    throw new Error(`welcome-email Resend error: ${JSON.stringify(error)}`)
  }
}

interface SendRepeatPurchaseArgs {
  email: string
  name: string | null
  locale: unknown
  licenseKey: string
  bonusHours?: number
}

export async function sendRepeatPurchaseEmail({ email, name, locale, licenseKey, bonusHours }: SendRepeatPurchaseArgs): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY
  const from = process.env.WELCOME_FROM_EMAIL
  const replyTo = process.env.WELCOME_REPLY_TO
  if (!apiKey || !from || !replyTo || !process.env.UNSUBSCRIBE_SECRET) {
    throw new Error(
      'repeat-purchase-email: RESEND_API_KEY, WELCOME_FROM_EMAIL, WELCOME_REPLY_TO and UNSUBSCRIBE_SECRET must be set'
    )
  }

  const { subject, html, text } = buildRepeatPurchaseEmail(locale, name, email, licenseKey, bonusHours)
  const resend = new Resend(apiKey)
  const { error } = await resend.emails.send({ from, to: email, replyTo, subject, html, text })
  if (error) {
    throw new Error(`repeat-purchase-email Resend error: ${JSON.stringify(error)}`)
  }
}

interface SendCouponGiftArgs {
  email: string
  locale: unknown
  licenseKey: string
  hours: number
  code: string
}

export async function sendCouponGiftEmail({ email, locale, licenseKey, hours, code }: SendCouponGiftArgs): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY
  const from = process.env.WELCOME_FROM_EMAIL
  const replyTo = process.env.WELCOME_REPLY_TO
  if (!apiKey || !from || !replyTo || !process.env.UNSUBSCRIBE_SECRET) {
    throw new Error(
      'coupon-gift-email: RESEND_API_KEY, WELCOME_FROM_EMAIL, WELCOME_REPLY_TO and UNSUBSCRIBE_SECRET must be set'
    )
  }

  const { subject, html, text } = buildCouponGiftEmail(locale, email, licenseKey, hours, code)
  const resend = new Resend(apiKey)
  const { error } = await resend.emails.send({ from, to: email, replyTo, subject, html, text })
  if (error) {
    throw new Error(`coupon-gift-email Resend error: ${JSON.stringify(error)}`)
  }
}
