import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getStripe } from "@/lib/stripe";
import { siteConfig } from "@/siteConfig";

export const metadata: Metadata = {
  title: `Payment | ${siteConfig.name}`,
  robots: { index: false },
};

async function Status({ searchParams }: { searchParams: PageProps<"/submit/success">["searchParams"] }) {
  const { session_id: id } = await searchParams;
  // Ask Stripe, so visiting this URL by hand never shows a fake confirmation.
  const session =
    typeof id === "string"
      ? await getStripe().checkout.sessions.retrieve(id).catch((error) => {
          console.error("Could not retrieve session:", error);
          return null;
        })
      : null;
  const paid = session?.payment_status === "paid";

  return (
    <div className={`rounded-2xl border bg-card p-8 ${paid ? "border-cobalt" : "border-line"}`}>
      <h1 className="font-display text-3xl font-bold tracking-tight">
        {paid ? "Payment received" : "We couldn’t confirm your payment yet"}
      </h1>
      <p className="mt-3 break-words text-muted">
        {paid
          ? `Thanks! ${session.metadata?.name ?? "Your tool"} will go live within a few hours.`
          : "If you were charged, don’t pay again. Keep your Stripe receipt: paid listings are reviewed once the payment clears."}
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
