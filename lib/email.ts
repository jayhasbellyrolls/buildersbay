import { launchTiers } from "@/lib/launchTiers";
import { cleanText, isFlagged, toToolsJson, type Submission } from "@/lib/submission";
import { findListing } from "@/lib/tools";

const tags = { standard: "[FREE QUEUE — 4-6 WEEKS]", "fast-track": "[PAID — SKIP QUEUE]", pinned: "[PAID — PINNED]" };
const upgradeTags = { "fast-track": "[PAID UPGRADE — SKIP QUEUE]", pinned: "[PAID UPGRADE — PINNED]" };

type Payment = { sessionId: string; paidAt: Date };
type Email = { subject: string; text: string; reply_to?: string };

export function submissionEmail(s: Submission, payment?: Payment): Email {
  const tier = launchTiers.find((t) => t.id === s.tier)!;
  const lines = [
    `Tier: ${tier.name} (${tier.price})`,
    `Founder: ${s.founderEmail}`,
    `Website: ${s.url}`,
  ];
  if (payment) lines.push(`Stripe session: ${payment.sessionId}`);
  if (s.isUpgrade) lines.push("Upgrade: already in the free queue. Publish once, at this tier.");
  if (payment && s.tier === "pinned") {
    const ends = new Date(payment.paidAt.getTime() + 30 * 24 * 60 * 60 * 1000);
    lines.push(`Pin runs until ${ends.toISOString().slice(0, 10)} (30 days from payment). Publish today.`);
  }
  if (s.suggestion) lines.push(`Suggested alternative (review, not in the JSON): ${s.suggestion}`);
  if (s.claim) {
    const existing = findListing(s.url, s.name);
    lines.push(
      existing
        ? `CLAIM / BOOST of "${existing.slug}": remove its old entry (groups row or listings object), then add the one below. Do not keep both.`
        : "CLAIM / BOOST: no matching listing found now. Check data/tools.json before adding.",
      "Ownership is unverified: check that the founder email belongs to this product.",
    );
  }
  // Built from the payment time, so a webhook retry produces the exact same email.
  lines.push("", "Paste into data/tools.json (check platforms first):", "", toToolsJson(s, payment?.paidAt));

  const tag = s.isUpgrade && s.tier !== "standard" ? upgradeTags[s.tier] : tags[s.tier];
  return {
    subject: `${isFlagged(s) ? "[NEEDS REVIEW] " : ""}${s.claim ? "[CLAIM / BOOST] " : ""}${tag} ${s.name}`,
    text: lines.join("\n"),
    reply_to: s.founderEmail,
  };
}

/** For a paid order whose metadata can't be parsed: send everything we have, as it is. */
export function fallbackEmail(sessionId: string, metadata: Record<string, string> | null, payerEmail?: string | null): Email {
  const name = cleanText(metadata?.name ?? "").slice(0, 60) || "unknown tool";
  const replyTo = [metadata?.founderEmail, payerEmail].find((e) => e && /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(e));
  return {
    subject: `[NEEDS REVIEW] [PAID — CHECK DETAILS] ${name}`,
    text: [
      "A payment arrived but its details could not be read. Check it in Stripe and contact the founder.",
      `Stripe session: ${sessionId}`,
      `Payer: ${payerEmail ?? "unknown"}`,
      "",
      "Raw metadata:",
      JSON.stringify(metadata, null, 2),
    ].join("\n"),
    ...(replyTo ? { reply_to: replyTo } : {}),
  };
}

export async function deliverEmail(content: Email, idempotencyKey?: string) {
  const email = { from: process.env.EMAIL_FROM, to: process.env.SUBMISSIONS_TO_EMAIL, ...content };

  const key = process.env.RESEND_API_KEY;
  // Only local development may skip sending: in production a missing key must not lose a submission.
  if (!key && process.env.NODE_ENV !== "production") {
    console.log("[email not sent: RESEND_API_KEY is missing]\n", email);
    return;
  }
  if (!key || !email.from || !email.to) throw new Error("Email environment variables are not set.");

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      // Stops webhook retries from sending the same paid order twice (Resend keeps keys for 24 hours).
      ...(idempotencyKey && { "Idempotency-Key": idempotencyKey }),
    },
    body: JSON.stringify(email),
  });
  if (res.ok) return;
  const detail = await res.text();
  // This key was already used for this order (say the code changed between retries), so don't keep retrying.
  if (idempotencyKey && res.status === 409 && detail.includes("invalid_idempotent_request")) return;
  throw new Error(`Resend failed (${res.status}): ${detail}`);
}

export async function sendSubmissionEmail(s: Submission) {
  await deliverEmail(submissionEmail(s));
}
