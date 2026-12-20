# LessonScriptor Website — Architecture Reference
**Last Updated**: 2026-06-29

## What This Site Does
Next.js SaaS platform for AI-powered lesson script creation. Features: AI content generation (OpenAI), 6-language i18n, blog, pricing tiers, email notifications.

**Hosting (since 2026-10-27):** Coolify on the primuseo VPS (app `tpvnvh2jqshxjwfvzkcxqzhj`, Dockerfile, standalone build), behind Cloudflare (proxied, SSL Full strict, www→root redirect is a Cloudflare Redirect Rule). Push to `main` auto-deploys via a GitHub webhook to Coolify. The Vercel project still builds on push but no longer serves the domain (kept as a rollback; repoint the Cloudflare A record to `216.198.79.1` to revert).

## Tech Stack
- **Next.js 14.2.3** — App Router (not Pages Router)
- **next-intl 3.14.0** — i18n with `localePrefix: 'always'` (CRITICAL — see gotchas)
- **Postgres 17, self-hosted on the primuseo VPS** (`postgres` / postgres.js over pinned TLS; moved off Neon 2026-10-27). Container `lessonscriptor-db` in `/opt/lessonscriptor-db` on 159.195.215.79, port 5433, app role `lsapp`
- **Upstash Redis** — rate limiting
- **OpenAI SDK 6.35.0** — lesson generation
- **Nodemailer** — email delivery
- **Tailwind CSS 3.4.1**
- **TypeScript 5**

## Locales
`en`, `fr`, `es`, `de`, `pt`, `zh` — message files in `messages/`

## Key Files

| Path | Role |
|------|------|
| `middleware.ts` | Locale routing; matcher excludes `/api`, `/_next`, `/_vercel`, static files |
| `next.config.mjs` | ESM format (not CommonJS — don't use `require()`) |
| `app/[locale]/` | All user-facing routes live here |
| `app/[locale]/layout.tsx` | Root layout with locale context |
| `lib/auth.ts` | Auth utilities |
| `lib/cors.ts` | CORS for API routes |
| `lib/db.ts` | Postgres client (singleton per function instance, `LS_DATABASE_URL` + `LS_DATABASE_CA_CERT`) |
| `lib/rate-limit.ts` | Upstash rate limiting |
| `lib/i18n/request.ts` | Request-scoped i18n for Server Components |
| `messages/*.json` | Translation files per locale |
| `app/sitemap.ts` | Dynamic sitemap |
| `app/robots.ts` | SEO robots config |

## Critical Gotchas

### 1. `localePrefix: 'always'` — NEVER change this
next-intl MUST use `'always'` not `'as-needed'`. The `'as-needed'` mode causes an Accept-Language redirect bug. Every URL must have the locale prefix: `/en/`, `/fr/`, etc.

### 2. API routes are OUTSIDE `[locale]`
All API routes live in `/api` (not under `app/[locale]/api`). The middleware matcher explicitly excludes `/api` — that's intentional.

### 3. Server Components only for i18n messages
Messages load in Server Components via `lib/i18n/request.ts`. Client Components must receive translations as props. Never import message loading directly in `'use client'` components.

### 4. All 6 locale files must stay in sync
Missing keys in any `messages/*.json` cause fallbacks or errors. When adding a new translation key, add it to all 6 files.

### 5. `next.config.mjs` is ESM
No `require()` — use `import`. Don't accidentally convert to `.js` with CommonJS syntax.

### 6. Env vars live in Coolify
Production env vars are set in Coolify (app → Environment Variables), not in code. There is no `STRIPE_SECRET_KEY` on purpose: the webhook only verifies signatures via the static `Stripe.webhooks.constructEvent`. The weekly report is a Coolify scheduled task (Mon 06:00 UTC). `UNSUBSCRIBE_SECRET` was rotated at the move; links signed with the old one land on a confirm page.

### 7. OpenAI calls are slow (2–10s)
Always show loading states. Implement timeouts. Monitor costs — add request logging.

### 8. DB connections
No pooler in front of Postgres (max_connections=60). `getDb()` returns one module-level client (max 3 connections, 20s idle timeout) — never create a client per request. The old `DATABASE_*` vars point at the retired Neon project (kept as rollback).

### 9. Hyper-localized content
Content should use locale-specific references (local universities, platforms, pricing) — NOT generic translations. See AIO Writing framework for web content.

## Transcription API (`app/api/transcribe/route.ts`)

This is the backend for the Chrome extension's tab audio transcription.

- **Auth**: Bearer license key (`lib/auth.ts` → `requireAuth`)
- **Primary provider**: Groq `whisper-large-v3` (fast, cheap)
- **Fallback**: OpenAI `whisper-1` — triggered automatically when Groq returns 429 (rate limit)
- **Privacy promise**: the privacy page states the Groq account has **zero data retention** (console.groq.com/settings/data-controls) and that the OpenAI fallback may keep abuse logs 30 days. If ZDR is ever turned off or the fallback changes, update `privacy.thirdPartyGroq` in all 6 locales.
- **No cookies**: `localeCookie: false` in `navigation.ts` keeps the footer's "No cookies" claim true. Don't re-enable without updating the privacy copy.
- **OpenRouter**: Key is set in Vercel but NOT used for audio — it rejects `multipart/form-data`
- **Provider selection**: `TRANSCRIPTION_PROVIDER` env var (default: `groq`). Extension sends `provider: 'groq'` in request body.
- Clients are initialized at module level using the OpenAI SDK (Groq is OpenAI-compatible via `baseURL`)

## Component Conventions
- Default to Server Components; use `'use client'` only when needed for interactivity
- Presentational components in `components/` (Navbar, Footer, FAQSection, PricingPacks, etc.)
- Use nested `layout.tsx` for shared UI at each route segment

## Partner links (link exchanges) — never remove
Links promised to other sites in a link exchange are listed in `data/partner-links.json`. They must stay in their content file with the same URL and anchor forever, through redesigns and rewrites. `npm run build` runs `scripts/check-partner-links.mjs` first (`prebuild`) and fails, stopping the Coolify deploy, if one is missing. Only Pierre can end an agreement. New exchange: add the link to the content file and an entry to the registry in the same commit; anchors to us are always the brand name ("LessonScriptor").
