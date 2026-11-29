import type { Metadata } from 'next'
import { localizedAlternates } from '@/lib/seo'

// The page is a client component, which can't export metadata: its canonical
// and hreflang are set here.
export function generateMetadata({ params: { locale } }: { params: { locale: string } }): Metadata {
  return { alternates: localizedAlternates('/contact', locale) }
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}
