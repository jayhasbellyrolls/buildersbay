import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import ClearDraft from "@/components/ClearDraft";
import { getStripe } from "@/lib/stripe";
import { siteConfig } from "@/siteConfig";

export const metadata: Metadata = {
  title: `Payment | ${siteConfig.name}`,
  robots: { index: false },
};

async function Status({ searchParams }: { searchParams: PageProps<"/submit/success">["searchParams"] }) {
  const { session_id: id } = await searchParams;
  // Ask Stripe, so visiting this URL by hand never shows a fake confirmation.
  let session = null;
  if (typeof id === "string") {
    try {
      // getStripe throws when STRIPE_SECRET_KEY is missing.
      session = await getStripe().checkout.sessions.retrieve(id);
    } catch (error) {
      console.error("Could not retrieve session:", error);
    }
  }
  const paid = session?.payment_status === "paid";
  const name = session?.metadata?.name ?? "Your tool";
  const pinned = session?.metadata?.tier === "pinned";
  const pinEnds = session
    ? new Date((session.created + 30 * 24 * 60 * 60) * 1000).toLocaleDateString("en-GB", { dateStyle: "long", timeZone: "UTC" })
    : "";

  return (
    <div className={`rounded-2xl border bg-card p-8 ${paid ? "border-cobalt" : "border-line"}`}>
      {paid && <ClearDraft />}
      <h1 className="font-display text-3xl font-bold tracking-tight">
        {paid ? "Payment received" : "We couldn’t confirm your payment yet"}
      </h1>
      <p className="mt-3 break-words text-muted">
        {paid
          ? `Thanks! ${name} will be reviewed and published within a few hours.`
          : "If you were charged, don’t pay again. Keep your Stripe receipt: paid listings are reviewed once the payment clears."}
      </p>
      {paid && (
        <p className="mt-3 text-muted">
          {pinned
            ? `Homepage Pinned Spot: your listing is pinned at the top of the homepage for 30 days, until ${pinEnds}.`
            : "Skip the Queue: you get a permanent profile page and structured listing."}
        </p>
      )}
      <p className="mt-3 text-sm text-muted">
        Questions? Email{" "}
        <a href={`mailto:${siteConfig.supportEmail}`} className="text-cobalt hover:underline">{siteConfig.supportEmail}</a>
      </p>
      <Link href="/" className="mt-6 inline-block font-semibold text-cobalt hover:underline">Back to the directory</Link>
    </div>
  );
}

export default function SuccessPage({ searchParams }: PageProps<"/submit/success">) {
  return (
    <main className="mx-auto max-w-xl px-5 py-20">
      <Suspense fallback={<p className="text-muted">Confirming your payment…</p>}>
        <Status searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
