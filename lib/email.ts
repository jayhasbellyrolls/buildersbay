import { launchTiers } from "@/lib/launchTiers";
import { toToolsJson, type Submission } from "@/lib/submission";

const tags = { standard: "[FREE QUEUE — 4-6 WEEKS]", "fast-track": "[PAID — SKIP QUEUE]", pinned: "[PAID — PINNED]" };

export async function sendSubmissionEmail(s: Submission, payment?: { sessionId: string; paidAt: Date }) {
  const tier = launchTiers.find((t) => t.id === s.tier)!;
  const lines = [
    `Tier: ${tier.name} (${tier.price})`,
    `Founder: ${s.founderEmail}`,
    `Website: ${s.url}`,
  ];
  if (payment) lines.push(`Stripe session: ${payment.sessionId}`);
  if (payment && s.tier === "pinned") {
    const ends = new Date(payment.paidAt.getTime() + 30 * 24 * 60 * 60 * 1000);
    lines.push(`Pinned for 30 days. If published today, review by ${ends.toISOString().slice(0, 10)}.`);
  }
  lines.push("", "Paste into data/tools.json (check platforms first):", "", toToolsJson(s));

  const email = {
    from: process.env.EMAIL_FROM,
    to: process.env.SUBMISSIONS_TO_EMAIL,
    reply_to: s.founderEmail,
    subject: `${tags[s.tier]} ${s.name}`,
    text: lines.join("\n"),
  };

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
      ...(payment && { "Idempotency-Key": payment.sessionId }),
    },
    body: JSON.stringify(email),
  });
  if (!res.ok) throw new Error(`Resend failed (${res.status}): ${await res.text()}`);
}
