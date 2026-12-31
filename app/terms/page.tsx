import type { Metadata } from "next";
import { siteConfig } from "@/siteConfig";

export const metadata: Metadata = {
  title: `Terms | ${siteConfig.name}`,
  alternates: { canonical: "/terms" },
};

const heading = "mt-8 font-display text-lg font-bold text-ink";

export default function TermsPage() {
  return (
    <main className="mx-auto max-w-2xl px-5 py-12 text-muted">
      <h1 className="font-display text-4xl font-bold tracking-tight text-ink">Terms</h1>
      <p className="mt-3 text-sm">Last updated 31 December 2026</p>

      <h2 className={heading}>Listing rules</h2>
      <p className="mt-2">
        Submit only software you own or are allowed to represent, with accurate details and a working website. We don’t list
        illegal, deceptive, harmful or hateful products. We may edit, decline or remove a listing. A listing does not guarantee
        traffic, search ranking or mention by AI assistants.
      </p>

      <h2 className={heading}>Review times</h2>
      <p className="mt-2">
        Free submissions are currently reviewed in about 4–8 weeks. Paid submissions are reviewed and published within a few
        hours of payment.
      </p>

      <h2 className={heading}>Homepage Pinned Spot</h2>
      <p className="mt-2">
        A pin costs $49 (USD) and lasts 30 days. It does not renew automatically. When it ends, the listing stays up as a
        standard listing. Other pinned listings may appear alongside yours.
      </p>

      <h2 className={heading}>Refunds</h2>
      <p className="mt-2">
        If we decline or can’t publish a paid submission, we refund it in full. You can also ask for a refund any time before
        your listing is published. After publication, payments are not refunded unless the law requires it.
      </p>

      <h2 className={heading}>Contact</h2>
      <p className="mt-2">
        <a href={`mailto:${siteConfig.supportEmail}`} className="text-cobalt hover:underline">{siteConfig.supportEmail}</a>
      </p>
    </main>
  );
}
