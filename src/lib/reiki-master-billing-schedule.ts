import type Stripe from "stripe";
import { reikiMasterInstallmentQuote } from "@/lib/reiki-master-installments";
import { reikiMasterMonthlyDate } from "@/lib/reiki-master-selected-agreement";
import { formatReikiMasterMoney } from "@/lib/reiki-master-program";

export type ReikiMasterBillingSchedule = {
  schemaVersion: 1;
  checkoutSessionId: string;
  customerId: string;
  subscriptionId: string;
  scheduleId: string;
  stripeLivemode: boolean;
  initialPaidAt: string;
  anchorAt: string;
  timezone: "UTC";
  phases: { startAt: string; endAt: string; amountCents: number; installmentCount: number }[];
  scheduledPayments: { number: number; amountCents: number; scheduledAt: string }[];
  totalTuitionCents: number;
  endBehavior: "cancel";
  endAt: string;
};
function reference(value: unknown): string | undefined {
  return typeof value === "string" ? value : value && typeof value === "object" && "id" in value && typeof value.id === "string" ? value.id : undefined;
}
function instant(seconds: unknown) {
  if (!Number.isSafeInteger(seconds) || Number(seconds) <= 0) throw new Error("The verified billing timestamp is missing.");
  return new Date(Number(seconds) * 1000).toISOString();
}

/** Read independently retrieved provider facts after configuring the finite plan. */
export async function retrieveReikiMasterBillingSchedule(session: Stripe.Checkout.Session, stripe: Stripe): Promise<ReikiMasterBillingSchedule> {
  const quote = reikiMasterInstallmentQuote(session);
  if (quote.installmentCount === 1 || session.status !== "complete" || session.payment_status !== "paid") throw new Error("A paid installment enrollment is required.");
  const subscriptionId = reference(session.subscription); const customerId = reference(session.customer);
  if (!subscriptionId || !customerId) throw new Error("The billing account is missing.");
  const subscription = await stripe.subscriptions.retrieve(subscriptionId);
  const scheduleId = reference(subscription.schedule); const invoiceId = reference(session.invoice);
  if (!scheduleId || !invoiceId || subscription.livemode !== session.livemode || reference(subscription.customer) !== customerId || subscription.metadata.checkoutHoldId !== session.metadata?.checkoutHoldId) throw new Error("The verified subscription does not match this enrollment.");
  const [schedule, invoice] = await Promise.all([
    stripe.subscriptionSchedules.retrieve(scheduleId, { expand: ["phases.items.price"] }), stripe.invoices.retrieve(invoiceId),
  ]);
  const invoiceSubscription = reference(invoice.parent?.subscription_details?.subscription ?? (invoice as Stripe.Invoice & { subscription?: unknown }).subscription);
  if (schedule.livemode !== session.livemode || reference(schedule.customer) !== customerId || reference(schedule.subscription) !== subscriptionId || schedule.end_behavior !== "cancel" || schedule.metadata?.masterCheckoutSessionId !== session.id || schedule.metadata?.tuitionTotalCents !== String(quote.totalCents) || schedule.metadata?.installmentCount !== String(quote.installmentCount)
    || invoice.livemode !== session.livemode || invoice.status !== "paid" || invoice.currency !== "usd" || reference(invoice.customer) !== customerId || invoiceSubscription !== subscriptionId || invoice.amount_paid !== quote.initialPaymentCents) throw new Error("The provider billing schedule could not be verified.");
  const anchorAt = instant(schedule.phases[0]?.start_date);
  const scheduledPayments: ReikiMasterBillingSchedule["scheduledPayments"] = [];
  const phases: ReikiMasterBillingSchedule["phases"] = [];
  let cursor = 0;
  for (const phase of schedule.phases) {
    const startAt = instant(phase.start_date); const endAt = instant(phase.end_date);
    if (startAt !== reikiMasterMonthlyDate(anchorAt, cursor) || phase.items.length !== 1 || phase.items[0].quantity !== 1) throw new Error("The billing phases do not match the selected monthly schedule.");
    const price = phase.items[0].price;
    if (typeof price !== "object" || !price || ("deleted" in price && price.deleted) || price.currency !== "usd" || price.recurring?.interval !== "month" || price.recurring.interval_count !== 1 || !Number.isSafeInteger(price.unit_amount)) throw new Error("The billing phase price could not be verified.");
    const first = cursor;
    while (cursor < quote.installmentCount && reikiMasterMonthlyDate(anchorAt, cursor) < endAt) {
      if (quote.paymentsCents[cursor] !== price.unit_amount) throw new Error("The provider scheduled amount does not match retained tuition.");
      scheduledPayments.push({ number: cursor + 1, amountCents: price.unit_amount!, scheduledAt: reikiMasterMonthlyDate(anchorAt, cursor) });
      cursor++;
    }
    if (cursor === first || reikiMasterMonthlyDate(anchorAt, cursor) !== endAt) throw new Error("The provider phase dates do not match the selected installment count.");
    phases.push({ startAt, endAt, amountCents: price.unit_amount!, installmentCount: cursor - first });
  }
  if (cursor !== quote.installmentCount || scheduledPayments.reduce((sum, payment) => sum + payment.amountCents, 0) !== quote.totalCents) throw new Error("The complete provider schedule does not match the tuition commitment.");
  return { schemaVersion: 1, checkoutSessionId: session.id, customerId, subscriptionId, scheduleId, stripeLivemode: session.livemode,
    initialPaidAt: instant(invoice.status_transitions.paid_at), anchorAt, timezone: "UTC", phases, scheduledPayments,
    totalTuitionCents: quote.totalCents, endBehavior: "cancel", endAt: phases.at(-1)!.endAt };
}

export function createReikiMasterBillingScheduleDocument(evidence: ReikiMasterBillingSchedule) {
  const eastern = (value: string) => new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", dateStyle: "long", timeStyle: "short" }).format(new Date(value));
  return {
    version: "billing-schedule-1",
    sections: [
      { title: "Your confirmed billing schedule", paragraphs: ["This separate confirmation records the verified Stripe billing anchor and finite schedule. It does not replace or amend the estimates and terms retained in your accepted enrollment agreement.", `Initial payment received: ${eastern(evidence.initialPaidAt)} Eastern Time (${evidence.initialPaidAt} UTC).`] },
      { title: "Scheduled payments", paragraphs: evidence.scheduledPayments.map(payment => `Payment ${payment.number}: ${formatReikiMasterMoney(payment.amountCents)}, scheduled ${eastern(payment.scheduledAt)} Eastern Time (${payment.scheduledAt} UTC).`) },
      { title: "Your fixed tuition commitment", paragraphs: [`Total scheduled tuition: ${formatReikiMasterMoney(evidence.totalTuitionCents)}. The finite schedule ends on ${eastern(evidence.endAt)} Eastern Time and does not renew.`, "These are scheduled billing dates. Actual payment completion may occur later when a charge is unsuccessful. Updating a card does not change the agreed tuition or payment count."] },
    ],
    billingScheduleEvidence: evidence,
  };
}
