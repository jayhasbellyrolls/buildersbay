import { getTools } from "@/lib/getTools";
import type { Submission } from "@/lib/submission";
import { getSupabase } from "@/lib/supabase";
import { slugify } from "@/lib/tools";

const PIN_MS = 30 * 24 * 60 * 60 * 1000;

type Payment = { sessionId: string; paidAt: Date };

/**
 * Saves a submission as pending. Safe to call again for the same order or a double-clicked form.
 * Returns false if it was already saved. Without Supabase it skips locally and throws in production.
 */
export async function saveSubmission(s: Submission, payment?: Payment): Promise<boolean> {
  const supabase = getSupabase();
  if (!supabase) {
    if (process.env.NODE_ENV === "production") throw new Error("Supabase environment variables are not set.");
    console.log("[submission not saved: Supabase env vars are missing]", s.name);
    return true;
  }
  const check = <T>({ data, error }: { data: T; error: { message: string } | null }) => {
    if (error) throw new Error(`Supabase: ${error.message}`);
    return data;
  };

  if (payment) {
    const seen = check(await supabase.from("submissions").select("id").eq("stripe_session_id", payment.sessionId).limit(1));
    if (seen?.length) return false;
  }

  const paid = {
    tier: s.tier,
    stripe_session_id: payment?.sessionId ?? null,
    pinned_until: payment && s.tier === "pinned" ? new Date(payment.paidAt.getTime() + PIN_MS).toISOString() : null,
  };

  // An upgrade keeps the founder's latest edits. Empty image fields leave the saved images alone.
  const details = {
    name: s.name,
    tagline: s.tagline,
    description: s.description,
    category: s.category,
    platforms: s.platforms.split(","),
    pricing_model: s.pricingModel,
    alternatives_to: s.alternativesTo ? s.alternativesTo.split(",") : [],
    ...(s.logoUrl && { logo_url: s.logoUrl }),
    ...(s.screenshotUrl && { screenshot_url: s.screenshotUrl }),
  };

  // The same founder and website still waiting in the free queue.
  const rows = check(
    await supabase
      .from("submissions")
      .select("id, status, publish_at")
      .eq("url", s.url)
      .eq("founder_email", s.founderEmail)
      .eq("tier", "standard")
      .neq("status", "declined"),
  );
  const queued = rows?.find((r) => r.status === "pending" || Date.parse(r.publish_at) > Date.now());
  if (queued) {
    if (!payment) return false;
    // An upgrade moves the queued row up instead of creating a second listing. It returns to review, edits included.
    check(
      await supabase
        .from("submissions")
        .update({ ...paid, ...details, ...(s.claim && { is_claim: true }), status: "pending", publish_at: null })
        .eq("id", queued.id),
    );
    return true;
  }

  // Every row gets its own slug. A claim takes over the old listing's slug when merged.
  const base = slugify(s.name) || slugify(new URL(s.url).hostname);
  const catalog = await getTools();
  const stored = check(await supabase.from("submissions").select("slug").like("slug", `${base}%`));
  const taken = new Set([...catalog.map((t) => t.slug), ...(stored ?? []).map((r) => r.slug as string)]);
  let slug = base;
  for (let n = 2; taken.has(slug); n++) slug = `${base}-${n}`;

  check(
    await supabase.from("submissions").insert({
      ...paid,
      ...details,
      slug,
      url: s.url,
      founder_email: s.founderEmail,
      status: "pending",
      upvotes: 0,
      is_claim: Boolean(s.claim),
    }),
  );
  return true;
}
