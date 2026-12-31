import { notifyDiscordError } from "@/lib/discord";
import { sendSubmissionEmail } from "@/lib/email";
import { getTools } from "@/lib/getTools";
import { rateLimit } from "@/lib/rateLimit";
import { saveSubmission } from "@/lib/store";
import { isFlagged, validateSubmission } from "@/lib/submission";

export async function POST(request: Request) {
  const limited = rateLimit(request, "submit");
  if (limited) return limited;

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  // Honeypot: people never see this field. Pretend success so bots learn nothing.
  if (body?.referral_code) return Response.json({ ok: true });

  let saved: boolean;
  let submission;
  try {
    const result = validateSubmission({ ...body, tier: "standard" }, { catalog: await getTools() });
    if (!result.ok) return Response.json({ error: result.error }, { status: 400 });
    submission = result.submission;
    if (isFlagged(submission)) {
      return Response.json({ error: "Remove offensive language from your listing and try again." }, { status: 400 });
    }
    saved = await saveSubmission(submission);
  } catch (error) {
    console.error("Free submission failed:", error);
    await notifyDiscordError("Free submission failed", error);
    return Response.json({ error: "We couldn’t save your submission. Try again shortly." }, { status: 500 });
  }

  // The row is what matters once saved. A failed notification must not make the founder resubmit.
  if (saved) {
    try {
      await sendSubmissionEmail(submission);
    } catch (error) {
      console.error("Free submission saved, but the email failed:", error);
      await notifyDiscordError("Free submission saved, but the email failed", error);
    }
  }
  return Response.json({ ok: true });
}
