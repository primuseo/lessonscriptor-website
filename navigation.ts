import { createNavigation } from 'next-intl/navigation'
import { defineRouting } from 'next-intl/routing'

export const routing = defineRouting({
  locales: ['en', 'fr', 'es', 'pt', 'de', 'it', 'zh'],
  defaultLocale: 'en',
  localePrefix: 'always',
  // Every URL carries its locale, so the NEXT_LOCALE cookie adds nothing;
  // the privacy policy promises the site sets no cookies.
  localeCookie: false,
  pathnames: {
    '/': '/',
    '/transcribe-youtube-video': {
      en: '/transcribe-youtube-video',
      fr: '/transcrire-video-youtube',
      es: '/transcribir-video-youtube',
      pt: '/transcrever-video-youtube',
      de: '/youtube-video-transkribieren',
      it: '/trascrivere-video-youtube',
      zh: '/transcribe-youtube-video',
    },
    '/live-captions-chrome': {
      en: '/live-captions-chrome',
      fr: '/sous-titres-en-direct-chrome',
      es: '/subtitulos-en-directo-chrome',
      pt: '/legendas-ao-vivo-chrome',
      de: '/live-untertitel-chrome',
      it: '/sottotitoli-in-tempo-reale-chrome',
      zh: '/live-captions-chrome',
    },
    '/transcribe-video-to-text': {
      en: '/transcribe-video-to-text',
      fr: '/transcrire-video-en-texte',
      es: '/transcribir-video-a-texto',
      pt: '/transcrever-video-para-texto',
      de: '/video-in-text-transkribieren',
      it: '/trascrivere-video-in-testo',
      zh: '/transcribe-video-to-text',
    },
    '/compare/otter-ai-alternative': {
      en: '/compare/otter-ai-alternative',
      fr: '/comparer/alternative-otter-ai',
      es: '/comparar/alternativa-otter-ai',
      pt: '/comparar/alternativa-otter-ai',
      de: '/vergleich/otter-ai-alternative',
      it: '/confronto/alternativa-otter-ai',
      zh: '/compare/otter-ai-alternative',
    },
    '/for-adhd-students': {
      en: '/for-adhd-students',
      fr: '/etudiants-tdah',
      es: '/estudiantes-tdah',
      pt: '/estudantes-tdah',
      de: '/adhs-studenten',
      it: '/studenti-adhd',
      zh: '/for-adhd-students',
    },
    '/for-teachers': {
      en: '/for-teachers',
      fr: '/enseignants',
      es: '/profesores',
      pt: '/professores',
      de: '/lehrer',
      it: '/insegnanti',
      zh: '/for-teachers',
    },
    '/lecture-transcription': {
      en: '/lecture-transcription',
      fr: '/transcription-cours',
      es: '/transcripcion-de-clases',
      pt: '/transcricao-de-aulas',
      de: '/vorlesung-transkribieren',
      it: '/sbobinare-lezioni',
      zh: '/lecture-transcription',
    },
    '/blog': '/blog',
    '/blog/[slug]': '/blog/[slug]',
    '/contact': '/contact',
    '/privacy': '/privacy',
    '/terms': '/terms',
    '/onboarding': '/onboarding',
    '/whats-new': '/whats-new',
    '/thank-you': '/thank-you',
    '/offers': {
      en: '/offers',
      fr: '/offres',
      es: '/ofertas',
      pt: '/ofertas',
      de: '/angebote',
      it: '/offerte',
      zh: '/offers',
    },
  },
})

export const { Link, redirect, usePathname, useRouter, getPathname } =
  createNavigation(routing)
