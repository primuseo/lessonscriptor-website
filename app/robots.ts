import { MetadataRoute } from 'next'

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        // Search engines (organic search is this site's only measured traffic
        // channel) and major LLM / AI-answer-engine crawlers (site is
        // optimized for AI-citation visibility, so these are welcomed).
        userAgent: [
          // Search engines
          'Googlebot',
          'Bingbot',
          // OpenAI
          'GPTBot',
          'OAI-SearchBot',
          'ChatGPT-User',
          // Anthropic
          'ClaudeBot',
          'Claude-User',
          'Claude-SearchBot',
          // Perplexity
          'PerplexityBot',
          'Perplexity-User',
          // Google AI training/grounding (separate from Googlebot search indexing)
          'Google-Extended',
          // Apple Intelligence training
          'Applebot-Extended',
          // Meta
          'Meta-ExternalAgent',
          'meta-externalfetcher',
          // Amazon
          'Amazonbot',
          // Common Crawl (training corpus used by many LLMs)
          'CCBot',
        ],
        allow: '/',
      },
      {
        // Everyone else (generic scrapers, aggressive SEO tools, unknown
        // bots) is disallowed to cut bot-driven Fast Origin Transfer usage.
        userAgent: '*',
        disallow: '/',
      },
    ],
    sitemap: 'https://lessonscriptor.com/sitemap.xml',
  }
}
