import { NextResponse } from "next/server";
import { getStripe } from "@/lib/stripe/server";
import { fulfillReikiMasterCheckout, isReikiMasterFulfillmentApproved } from "@/lib/reiki-master-fulfillment";
import { expireReikiMasterCheckoutHold } from "@/lib/reiki-master-admission-server";
import { getVerifiedReikiMasterStripeLiveMode } from "@/lib/reiki-master-checkout-server";
import { processReikiMasterInvoiceEvent } from "@/lib/reiki-master-payment-care-server";

// This dedicated endpoint must be configured separately from existing products.
// It remains closed until Kate's review and sandbox verification are complete.
export async function POST(request: Request) {
  if (!isReikiMasterFulfillmentApproved()) return NextResponse.json({ error: "Master payment processing is not active." }, { status: 503 });
  const signature = request.headers.get("stripe-signature");
  const secret = process.env.REIKI_MASTER_STRIPE_WEBHOOK_SECRET?.trim();
  if (!signature || !secret) return NextResponse.json({ error: "Master webhook verification is unavailable." }, { status: 400 });
  const stripe = await getStripe();
  if (!stripe) return NextResponse.json({ error: "Master payments are unavailable." }, { status: 503 });
  let event;
  try { event = stripe.webhooks.constructEvent(await request.text(), signature, secret); }
  catch { return NextResponse.json({ error: "Invalid webhook signature." }, { status: 400 }); }
  try {
    if (event.livemode !== getVerifiedReikiMasterStripeLiveMode()) return NextResponse.json({ error: "Webhook payment mode does not match this environment." }, { status: 400 });
    if (event.type === "checkout.session.completed") {
      const session = event.data.object;
      if (session.metadata?.purchaseType !== "reiki_master_program") return NextResponse.json({ received: true });
      const result = await fulfillReikiMasterCheckout(session.id, { eventId: event.id, eventCreated: event.created, eventType: event.type });
      if (!["completed", "already_completed"].includes(result.status)) return NextResponse.json({ error: "Master enrollment requires reconciliation." }, { status: 500 });
    } else if (event.type === "invoice.paid" || event.type === "invoice.payment_failed") {
      const invoice = await stripe.invoices.retrieve(event.data.object.id);
      const result = await processReikiMasterInvoiceEvent({ type: event.type, invoice, eventId: event.id, eventCreated: event.created });
      if (result.status === "closed") return NextResponse.json({ error: "Master payment plan care is not active." }, { status: 503 });
    } else if (event.type === "checkout.session.expired") {
      // Signed expiry is still independently retrieved before releasing a seat.
      const incoming = event.data.object;
      if (incoming.metadata?.purchaseType === "reiki_master_program") {
        const verified = await stripe.checkout.sessions.retrieve(incoming.id);
        if (verified.status !== "expired" || verified.metadata?.purchaseType !== "reiki_master_program" || !verified.metadata.checkoutHoldId
          || verified.livemode !== event.livemode) throw new Error("Unverified Master session expiry.");
        await expireReikiMasterCheckoutHold({ holdId: verified.metadata.checkoutHoldId, checkoutSessionId: verified.id, stripeSessionExpired: true });
      }
    }
    return NextResponse.json({ received: true });
  } catch {
    // No learner identity, invitation or secure setup link belongs in logs.
    return NextResponse.json({ error: "Master enrollment processing needs another attempt or manual review." }, { status: 500 });
  }
}
