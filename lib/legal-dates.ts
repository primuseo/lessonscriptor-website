// The "Last updated" dates of the legal pages. The pages show them and the
// sitemap uses them as lastmod, so change them here when the text changes.
export const PRIVACY_UPDATED = '2026-11-28'
export const TERMS_UPDATED = '2026-04-27'

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

/** '2026-04-27' → 'April 27, 2026' (the pages print the date in English in every locale). */
export function legalDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  return `${MONTHS[m - 1]} ${d}, ${y}`
}

/** 'November 28, 2026' → '2026-11-28', or undefined when it doesn't parse. */
export function isoFromEnglishDate(s: string): string | undefined {
  const m = /^([A-Z][a-z]+) (\d{1,2}), (\d{4})$/.exec(s.trim())
  const month = m ? MONTHS.indexOf(m[1]) + 1 : 0
  if (!m || !month) return undefined
  return `${m[3]}-${String(month).padStart(2, '0')}-${m[2].padStart(2, '0')}`
}
