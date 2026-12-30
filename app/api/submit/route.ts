import { sendSubmissionEmail } from "@/lib/email";
import { validateSubmission } from "@/lib/submission";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  // Honeypot: people never see this field. Pretend success so bots learn nothing.
  if (body?.referral_code) return Response.json({ ok: true });

  const result = validateSubmission({ ...body, tier: "standard" });
  if (!result.ok) return Response.json({ error: result.error }, { status: 400 });

  try {
    await sendSubmissionEmail(result.submission);
  } catch (error) {
    console.error("Free submission email failed:", error);
    return Response.json({ error: "We couldn’t send your submission. Try again shortly." }, { status: 500 });
  }
  return Response.json({ ok: true });
}
