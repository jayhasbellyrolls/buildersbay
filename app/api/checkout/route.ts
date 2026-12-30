import { launchTiers } from "@/lib/launchTiers";
import { getStripe } from "@/lib/stripe";
import { toMetadata, validateSubmission } from "@/lib/submission";

export async function POST(request: Request) {
  const result = validateSubmission(await request.json().catch(() => null));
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
      cancel_url: `${siteUrl}/submit`,
    });
    return Response.json({ url: session.url });
  } catch (error) {
    console.error("Checkout failed:", error);
    return Response.json({ error: "Checkout is unavailable right now. Try again shortly." }, { status: 500 });
  }
}
