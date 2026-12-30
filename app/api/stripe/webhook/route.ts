import type Stripe from "stripe";
import { deliverEmail, fallbackEmail, submissionEmail } from "@/lib/email";
import { getStripe } from "@/lib/stripe";
import { fromMetadata } from "@/lib/submission";

export async function POST(request: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) return new Response("Webhook is not configured.", { status: 500 });

  // Signature verification needs the raw body, so read it as text.
  const payload = await request.text();
  let event: Stripe.Event;
  try {
    event = getStripe().webhooks.constructEvent(payload, request.headers.get("stripe-signature") ?? "", secret);
  } catch (error) {
    console.error("Webhook signature check failed:", error);
    return new Response("Invalid signature.", { status: 400 });
  }

  // The async event covers delayed payment methods, which complete before the money arrives.
  if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
    const session = event.data.object;
    if (session.payment_status !== "paid") return Response.json({ received: true });

    // A paid order is never rejected: if its details can't be read, the raw metadata is emailed instead.
    let email: ReturnType<typeof submissionEmail> | undefined;
    try {
      const result = fromMetadata(session.metadata);
      if (result.ok && result.submission.tier !== "standard") {
        email = submissionEmail(result.submission, { sessionId: session.id, paidAt: new Date(event.created * 1000) });
      }
    } catch (error) {
      console.error(`Could not format paid session ${session.id}:`, error);
    }
    email ??= fallbackEmail(session.id, session.metadata, session.customer_details?.email ?? session.customer_email);

    try {
      await deliverEmail(email, session.id);
    } catch (error) {
      console.error(`Email failed for ${session.id}:`, error);
      return new Response("Email failed.", { status: 500 }); // Stripe will retry.
    }
  }
  return Response.json({ received: true });
}
