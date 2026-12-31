import { notifyDiscordError } from "@/lib/discord";
import { getTools } from "@/lib/getTools";
import { launchTiers } from "@/lib/launchTiers";
import { rateLimit } from "@/lib/rateLimit";
import { getStripe } from "@/lib/stripe";
import { toMetadata, validateSubmission } from "@/lib/submission";

export async function POST(request: Request) {
  const limited = rateLimit(request, "checkout");
  if (limited) return limited;

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  // Honeypot. An error rather than a fake success, so a real buyer whose browser filled it isn't left guessing.
  if (body?.referral_code) {
    return Response.json({ error: "We couldn’t start checkout. Reload the page and try again." }, { status: 400 });
  }

  let tools;
  try {
    tools = await getTools();
  } catch (error) {
    console.error("Checkout could not load the directory:", error);
    await notifyDiscordError("Checkout could not load the directory", error);
    return Response.json({ error: "Checkout is unavailable right now. Try again shortly." }, { status: 500 });
  }
  const result = validateSubmission(body, { catalog: tools });
  if (!result.ok) return Response.json({ error: result.error }, { status: 400 });

  const { submission } = result;
  const tier = launchTiers.find((t) => t.id === submission.tier)!;
  if (tier.amount === 0) return Response.json({ error: "Choose a paid tier." }, { status: 400 });

  const siteUrl = (process.env.SITE_URL || new URL(request.url).origin).replace(/\/$/, "");
  try {
    const session = await getStripe().checkout.sessions.create({
      mode: "payment",
      customer_email: submission.founderEmail,
      line_items: [
        {
          quantity: 1,
          // The price comes from the server's list, never from the client.
          price_data: { currency: "usd", unit_amount: tier.amount, product_data: { name: `${tier.name}: ${submission.name}` } },
        },
      ],
      metadata: toMetadata(submission),
      success_url: `${siteUrl}/submit/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${siteUrl}/submit?${new URLSearchParams({
        canceled: "1",
        // Keeps the chosen tier even if the browser blocked the saved draft.
        tier: tier.id,
        ...(submission.claim && { claim: "1", url: submission.url, name: submission.name }),
      })}`,
    });
    return Response.json({ url: session.url });
  } catch (error) {
    console.error("Checkout failed:", error);
    await notifyDiscordError("Checkout failed", error, { tier: tier.id });
    return Response.json({ error: "Checkout is unavailable right now. Try again shortly." }, { status: 500 });
  }
}
