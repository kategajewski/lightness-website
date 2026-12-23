import "server-only";
import type Stripe from "stripe";
import { sendPurchaseOwnerNotificationEmail } from "@/lib/email";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

function reference(value: string | { id: string } | null | undefined) {
  return typeof value === "string" ? value : value?.id;
}

// The Dashboard destination uses an older event API. Retrieve each charge
// with the site's pinned Stripe client before using amounts or billing details.
export async function handleStripePurchaseAlert(event: Stripe.Event, stripe: Stripe) {
  if (!event.livemode || (event.type !== "charge.succeeded" && event.type !== "charge.captured")) return;
  const snapshot = event.data.object;
  if (snapshot.livemode === false || snapshot.paid === false || snapshot.captured === false ||
      (snapshot.status != null && snapshot.status !== "succeeded")) return;
  const id = snapshot.id;
  if (!/^(ch|py)_[A-Za-z0-9_]+$/.test(id)) throw new Error("Unexpected charge identifier");

  const db = createSupabaseAdminClient();
  const prior = await db.from("stripe_purchase_alerts").select("charge_id").eq("charge_id", id).maybeSingle();
  if (prior.error) throw new Error("Could not check payment email delivery");
  if (prior.data) return;

  const charge = await stripe.charges.retrieve(id, { expand: ["customer"] });
  if (charge.id !== id || !charge.livemode || charge.status !== "succeeded" || !charge.paid ||
      !charge.captured || !Number.isSafeInteger(charge.amount_captured) || charge.amount_captured <= 0) return;
  const intent = reference(charge.payment_intent);
  const customer = typeof charge.customer === "object" && charge.customer && !charge.customer.deleted
    ? charge.customer : null;
  let session: Stripe.Checkout.Session | undefined;
  let invoice: Stripe.Invoice | undefined;
  // Lookup is optional. A Terminal or direct charge may have neither a
  // Checkout Session nor an invoice and must still reach the owner.
  try {
    const invoiceId = reference((snapshot as Stripe.Charge & { invoice?: string | null }).invoice);
    if (invoiceId) {
      invoice = await stripe.invoices.retrieve(invoiceId);
    } else if (intent) {
      session = (await stripe.checkout.sessions.list({ payment_intent: intent, limit: 1 })).data[0];
      if (!session) {
        const payment = (await stripe.invoicePayments.list({
          payment: { type: "payment_intent", payment_intent: intent }, limit: 1, expand: ["data.invoice"],
        })).data[0];
        if (payment?.invoice && typeof payment.invoice === "object" && !payment.invoice.deleted) {
          invoice = payment.invoice;
        }
      }
    }
  } catch {
    console.warn("Stripe alert will use charge details only", { eventId: event.id });
  }

  const metadata = {
    ...charge.metadata, ...invoice?.parent?.subscription_details?.metadata,
    ...invoice?.metadata, ...session?.metadata,
  };
  // Use the captured amount, never the total commitment on a payment plan.
  const result = await sendPurchaseOwnerNotificationEmail({
    id: session?.id ?? invoice?.id ?? id,
    created: event.created,
    amount_total: charge.amount_captured,
    currency: charge.currency,
    payment_intent: intent,
    customer_details: {
      email: session?.customer_details?.email || invoice?.customer_email || charge.billing_details?.email ||
        charge.receipt_email || customer?.email,
      name: session?.customer_details?.name || invoice?.customer_name || charge.billing_details?.name || customer?.name,
    },
    metadata,
    purchaseDescription: invoice?.lines?.data?.[0]?.description || charge.description || undefined,
  }, id);
  if (result.skipped) throw new Error("Payment alert could not be sent");

  // Resend handles simultaneous requests and the response-loss window.
  // A durable receipt also covers replays beyond its idempotency window.
  const receipt = await db.from("stripe_purchase_alerts").upsert(
    { charge_id: id }, { onConflict: "charge_id", ignoreDuplicates: true },
  );
  if (receipt.error) throw new Error("Payment email delivery could not be recorded");
}
