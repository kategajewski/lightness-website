import type Stripe from "stripe";
import { REIKI_MASTER_COHORT_ID, quoteReikiMasterTuitionForPhase, type ReikiMasterPaymentOption } from "@/lib/reiki-master-enrollment";

export type ReikiMasterInstallmentResult = "not_applicable" | "configured" | "already_configured";

function objectId(value: string | { id: string } | null | undefined) { return typeof value === "string" ? value : value?.id; }

export function reikiMasterInstallmentQuote(session: Pick<Stripe.Checkout.Session, "metadata" | "mode" | "amount_total">) {
  const metadata = session.metadata ?? {};
  if (metadata.purchaseType !== "reiki_master_program" || metadata.cohortId !== REIKI_MASTER_COHORT_ID) throw new Error("A Master Program session is required.");
  if (metadata.pricePhase !== "early_bird" && metadata.pricePhase !== "regular") throw new Error("Invalid Master tuition phase.");
  const quote = quoteReikiMasterTuitionForPhase(metadata.paymentOption as ReikiMasterPaymentOption, metadata.pricePhase);
  if (session.amount_total !== quote.initialPaymentCents || metadata.tuitionTotalCents !== String(quote.totalCents)
    || metadata.installmentCount !== String(quote.installmentCount) || session.mode !== (quote.installmentCount === 1 ? "payment" : "subscription")) throw new Error("The paid tuition does not match the fixed plan.");
  return quote;
}

// This changes only a verified Master subscription. The first Checkout payment
// belongs to phase one; it is never counted again as an additional installment.
export async function configureReikiMasterInstallments(session: Stripe.Checkout.Session, stripe: Stripe): Promise<ReikiMasterInstallmentResult> {
  const quote = reikiMasterInstallmentQuote(session);
  if (quote.installmentCount === 1) return "not_applicable";
  if (session.status !== "complete" || session.payment_status !== "paid") throw new Error("A paid Master Checkout is required before configuring installments.");
  const subscriptionId = objectId(session.subscription);
  if (!subscriptionId) throw new Error("The fixed plan has no subscription.");
  let subscription = await stripe.subscriptions.retrieve(subscriptionId);
  if (subscription.livemode !== session.livemode || subscription.metadata.checkoutHoldId !== session.metadata?.checkoutHoldId
    || objectId(subscription.customer) !== objectId(session.customer)
    || subscription.metadata.purchaseType !== "reiki_master_program" || subscription.items.data.length !== 1) throw new Error("The subscription does not match this enrollment.");
  const item = subscription.items.data[0];
  if (item.quantity !== 1 || item.price.currency !== "usd" || item.price.unit_amount !== quote.initialPaymentCents
    || item.price.recurring?.interval !== "month" || item.price.recurring.interval_count !== 1) throw new Error("The subscription price does not match the fixed tuition plan.");
  let scheduleId = objectId(subscription.schedule);
  let schedule: Stripe.SubscriptionSchedule;
  if (scheduleId) schedule = await stripe.subscriptionSchedules.retrieve(scheduleId);
  else {
    try {
      schedule = await stripe.subscriptionSchedules.create({ from_subscription: subscriptionId }, { idempotencyKey: `master-schedule-${subscriptionId}` });
    } catch (error) {
      subscription = await stripe.subscriptions.retrieve(subscriptionId);
      scheduleId = objectId(subscription.schedule);
      if (!scheduleId) throw error;
      schedule = await stripe.subscriptionSchedules.retrieve(scheduleId);
    }
  }
  const scheduleMetadata = schedule.metadata ?? {};
  if (scheduleMetadata.masterFixedPlanConfigured === "true" && scheduleMetadata.masterCheckoutSessionId === session.id
    && scheduleMetadata.tuitionTotalCents === String(quote.totalCents) && scheduleMetadata.installmentCount === String(quote.installmentCount)
    && schedule.end_behavior === "cancel") return "already_configured";
  if (!["active", "not_started"].includes(schedule.status)) throw new Error("The fixed tuition schedule cannot be edited safely.");
  const start = schedule.current_phase?.start_date ?? subscription.start_date;
  const product = objectId(item.price.product);
  if (!product) throw new Error("The tuition subscription has no product.");
  const finalAmount = quote.paymentsCents.at(-1)!;
  const sameAmount = finalAmount === quote.initialPaymentCents;
  const phases: Stripe.SubscriptionScheduleUpdateParams.Phase[] = [{
    start_date: start,
    duration: { interval: "month", interval_count: sameAmount ? quote.installmentCount : quote.installmentCount - 1 },
    items: [{ price: item.price.id, quantity: 1 }],
    metadata: { purchaseType: "reiki_master_program", checkoutHoldId: session.metadata?.checkoutHoldId ?? "", masterCheckoutSessionId: session.id },
    proration_behavior: "none",
  }];
  if (!sameAmount) phases.push({
    duration: { interval: "month", interval_count: 1 },
    items: [{ price_data: { currency: "usd", product, recurring: { interval: "month", interval_count: 1 }, unit_amount: finalAmount }, quantity: 1 }],
    metadata: { purchaseType: "reiki_master_program", checkoutHoldId: session.metadata?.checkoutHoldId ?? "", masterCheckoutSessionId: session.id, finalInstallment: "true" },
    proration_behavior: "none",
  });
  await stripe.subscriptionSchedules.update(schedule.id, {
    end_behavior: "cancel", proration_behavior: "none", phases,
    metadata: { masterFixedPlanConfigured: "true", masterCheckoutSessionId: session.id, installmentCount: String(quote.installmentCount), tuitionTotalCents: String(quote.totalCents), checkoutHoldId: session.metadata?.checkoutHoldId ?? "" },
  }, { idempotencyKey: `master-fixed-plan-${session.id}` });
  return "configured";
}
