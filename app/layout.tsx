import type { Metadata } from "next";
import Link from "next/link";
import "@fontsource-variable/bricolage-grotesque";
import "@fontsource-variable/figtree";
import "./globals.css";
import LiveTicker from "@/components/LiveTicker";
import PostHogProvider from "@/components/PostHogProvider";
import ScrollLink from "@/components/ScrollLink";
import SubmitButton from "@/components/SubmitButton";
import { categories } from "@/lib/tools";
import { siteConfig } from "@/siteConfig";

export const metadata: Metadata = {
  metadataBase: new URL(`https://${siteConfig.domain}`),
  title: `${siteConfig.name}: ${siteConfig.tagline}`,
  description: siteConfig.tagline,
  // "./" resolves against each page's own path, so subpages don't claim to be the homepage.
  alternates: { canonical: "./" },
  // No title or description here: each page's own are used.
  openGraph: {
    type: "website",
    siteName: siteConfig.name,
    locale: "en_US",
    url: "./",
    images: [{ url: "/buildersbay_icon.png", alt: `${siteConfig.name} logo` }],
  },
  twitter: {
    card: "summary",
    images: ["/buildersbay_icon.png"],
  },
};

const hashLink = (hash: string) => `/#${hash}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen font-sans antialiased">
        <header className="sticky top-0 z-20 border-b border-zinc-800/80 bg-paper/75 backdrop-blur-md">
          <nav className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-4 py-2.5">
            <Link href="/" className="flex items-center gap-2 font-display text-lg font-bold">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/buildersbay_icon.png" alt="BuildersBay" width={28} height={28} className="w-7 h-7 rounded-md" />
              {siteConfig.name}
            </Link>
            <div className="ml-auto hidden gap-4 text-sm text-muted sm:flex">
              <ScrollLink target="directory">Browse</ScrollLink>
              <ScrollLink target="featured">Featured</ScrollLink>
              <Link href="/submit" className="hover:text-ink">Submit</Link>
            </div>
            <SubmitButton className="px-3 py-1.5 text-sm" />
          </nav>
        </header>
        <LiveTicker />
        <PostHogProvider>{children}</PostHogProvider>
        <footer className="mt-10 border-t border-line">
          <div className="mx-auto grid max-w-[1440px] gap-6 px-4 py-8 text-sm text-muted sm:grid-cols-3">
            <div>
              <p className="flex items-center gap-2 font-display font-bold text-ink">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/buildersbay_icon.png" alt="BuildersBay" width={28} height={28} className="w-7 h-7 rounded-md" />
                {siteConfig.name}
              </p>
              <p className="mt-2">{siteConfig.tagline}</p>
              <p className="mt-2 text-xs">{siteConfig.domain}</p>
              <p className="mt-2 text-xs">
                <a href={`mailto:${siteConfig.supportEmail}`} className="hover:text-ink">{siteConfig.supportEmail}</a>
              </p>
              <p className="mt-2 flex gap-4 text-xs">
                <Link href="/terms" className="hover:text-ink">Terms</Link>
                <Link href="/privacy" className="hover:text-ink">Privacy</Link>
              </p>
            </div>
            <nav aria-label="Footer">
              <p className="font-semibold text-ink">Quick links</p>
              <ul className="mt-2 space-y-1">
                <li><Link href="/submit" className="hover:text-ink">Submit your tool</Link></li>
                {categories.map((c) => (
                  <li key={c}>
                    <a href={hashLink(c.toLowerCase().replaceAll(" ", "-"))} className="hover:text-ink">{c}</a>
                  </li>
                ))}
              </ul>
            </nav>
            <div>
              <p className="font-semibold text-ink">Search and AI indexing</p>
              <p className="mt-2">Every listing gets its own profile page with JSON-LD structured data that search engines and AI assistants can read. Indexing and ranking are up to them.</p>
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}
