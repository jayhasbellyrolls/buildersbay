import type { Metadata } from "next";
import { siteConfig } from "@/siteConfig";

export const metadata: Metadata = {
  title: `Privacy | ${siteConfig.name}`,
  alternates: { canonical: "/privacy" },
};

const heading = "mt-8 font-display text-lg font-bold text-ink";

export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-2xl px-5 py-12 text-muted">
      <h1 className="font-display text-4xl font-bold tracking-tight text-ink">Privacy</h1>
      <p className="mt-3 text-sm">Last updated 31 December 2026</p>

      <h2 className={heading}>What we collect</h2>
      <p className="mt-2">
        The listing details and email address you submit. We use them to review your submission, contact you about it and
        publish your listing. Listing details are public once published. Your email address is not.
      </p>
      <p className="mt-2">
        Submitted tool details and founder contact emails are stored in our database (Supabase) to operate the directory.
      </p>

      <h2 className={heading}>Who processes it</h2>
      <p className="mt-2">
        Stripe handles payments, so card details never reach our servers. Submission details are stored with your Stripe
        checkout when you pay. Resend delivers submissions to our inbox. Our hosting provider processes requests to this site.
        Tool logos load from Google’s favicon service, so Google receives your browser’s request for them.
      </p>

      <h2 className={heading}>IP addresses and browser storage</h2>
      <p className="mt-2">
        We briefly keep IP addresses in memory to limit abuse of our forms. Your upvotes are saved in your own browser, and so is an unfinished submission form (in that tab only).
      </p>

      <h2 className={heading}>Product analytics</h2>
      <p className="mt-2">
        We use PostHog for privacy-conscious product analytics: pageviews, submission funnel events (such as fetching site
        details, a free submission or starting checkout) and interactions such as clicks. PostHog uses cookies and local
        storage in your browser to tell visits apart.
      </p>

      <h2 className={heading}>Your choices</h2>
      <p className="mt-2">
        To see, correct or delete your information, or to remove a listing, email{" "}
        <a href={`mailto:${siteConfig.supportEmail}`} className="text-cobalt hover:underline">{siteConfig.supportEmail}</a>.
        Some payment records have to be kept by law.
      </p>
    </main>
  );
}
