import "server-only";
import { env, integrations } from "@/lib/env";
import { getCurrentUserWithAccess } from "@/lib/member-access";
import { isAdminEmail } from "@/lib/site";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createReikiMasterMessage } from "@/lib/reiki-master-messages";
import { REIKI_MASTER_MESSAGE_DELIVERY_APPROVED, sendReikiMasterPaymentFailureEmail } from "@/lib/reiki-master-delivery";
import { isReikiMasterLocalTestApproved } from "@/lib/reiki-master-local-test";
import { reikiMasterCheckoutOrigin } from "@/lib/reiki-master-checkout";
import { isReikiMasterPaymentCareApproved, type ReikiMasterInvoiceEventInput } from "@/lib/reiki-master-payment-care";

type CareDependencies = {
  approved: () => boolean;
  administrator: () => Promise<string>;
  rpc: (name: string, input: Record<string, unknown>) => Promise<unknown>;
  notificationApproved?: () => boolean;
  sendFailureEmail?: (input: { email: string; name?: string; paymentUpdateUrl: string; idempotencyKey: string }) => Promise<void>;
  siteUrl?: string;
};

function asRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Payment care returned no record");
  return value as Record<string, unknown>;
}
function uuid(value: string) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) throw new Error("Invalid enrollment reference");
  return value;
}
function stripeReference(value: string | { id: string } | null | undefined, prefix: string) {
  const id = typeof value === "string" ? value : value?.id;
  if (typeof id !== "string" || !new RegExp(`^${prefix}_[A-Za-z0-9_]+$`).test(id)) throw new Error("Verified subscription and customer references are required");
  return id;
}

// The invoice must be retrieved independently using the signed event's ID.
// Browser payloads and event objects alone are not payment evidence.
export function createReikiMasterPaymentCareService(dependencies: CareDependencies) {
  function requireApproved() {
    if (!dependencies.approved()) throw new Error("Master payment care activation is pending review");
  }
  async function dispatchReikiMasterPaymentFailure(invoiceId: string) {
    if (!dependencies.approved() || !dependencies.notificationApproved?.() || !dependencies.sendFailureEmail) return { status: "closed" as const };
    if (!/^in_[A-Za-z0-9_]+$/.test(invoiceId)) throw new Error("Verified invoice reference required");
    const origin = reikiMasterCheckoutOrigin(dependencies.siteUrl ?? "");
    const claim = asRecord(await dependencies.rpc("claim_reiki_master_payment_notification", { invoice_id: invoiceId }));
    if (claim.claimed !== true) return { status: "not_claimed" as const };
    if (typeof claim.lease_token !== "string" || typeof claim.student_email !== "string") throw new Error("Payment notification claim is incomplete");
    try {
      await dependencies.sendFailureEmail({ email: claim.student_email, name: typeof claim.student_name === "string" ? claim.student_name : undefined,
        paymentUpdateUrl: `${origin}/account/reiki-master-payments`, idempotencyKey: `reiki-master-payment-failed-${invoiceId}` });
    } catch {
      // Transport timeouts can happen after delivery. Never automatically send
      // another copy until an administrator reconciles the provider outcome.
      await dependencies.rpc("finish_reiki_master_payment_notification", { invoice_id: invoiceId, lease_token: claim.lease_token, outcome: "manual_review", error_code: "delivery_outcome_uncertain" });
      return { status: "manual_review" as const };
    }
    try {
      await dependencies.rpc("finish_reiki_master_payment_notification", { invoice_id: invoiceId, lease_token: claim.lease_token, outcome: "sent" });
    } catch {
      // An expired processing lease becomes manual-review state at the next
      // claim, so a persistence failure after delivery cannot trigger a resend.
      return { status: "manual_review" as const };
    }
    return { status: "sent" as const };
  }
  return {
    dispatchReikiMasterPaymentFailure,
    async registerReikiMasterPaymentPlan(input: { enrollmentId: string; subscriptionId: string; customerId: string; stripeLivemode: boolean }) {
      requireApproved();
      if (typeof input.stripeLivemode !== "boolean") throw new Error("Verified Stripe mode is required");
      const account = asRecord(await dependencies.rpc("register_reiki_master_payment_plan", {
        enrollment_id: uuid(input.enrollmentId), subscription_id: stripeReference(input.subscriptionId, "sub"),
        customer_id: stripeReference(input.customerId, "cus"), stripe_livemode: input.stripeLivemode,
      }));
      return { status: "registered" as const, accountId: String(account.id) };
    },
    async processReikiMasterInvoiceEvent(input: ReikiMasterInvoiceEventInput) {
      if (!dependencies.approved()) return { status: "closed" as const };
      const invoice = input.invoice;
      if (!["invoice.payment_failed", "invoice.paid"].includes(input.type) || !/^evt_[A-Za-z0-9_]+$/.test(input.eventId) ||
        !Number.isSafeInteger(input.eventCreated) || input.eventCreated <= 0 || invoice.object !== "invoice" || !/^in_[A-Za-z0-9_]+$/.test(invoice.id) ||
        invoice.currency !== "usd" || typeof invoice.livemode !== "boolean") throw new Error("Verified Master invoice event is required");
      let subscriptionId: string;
      try { subscriptionId = stripeReference(invoice.parent?.subscription_details?.subscription ?? invoice.subscription, "sub"); }
      catch { return { status: "ignored" as const, reason: "not_subscription_invoice" }; }
      const customerId = stripeReference(invoice.customer, "cus");
      const accountValue = await dependencies.rpc("lookup_reiki_master_payment_plan", { subscription_id: subscriptionId });
      if (!accountValue) {
        const metadata = { ...invoice.parent?.subscription_details?.metadata, ...invoice.metadata };
        if (metadata.purchaseType === "reiki_master_program") {
          if (input.type === "invoice.payment_failed" && invoice.billing_reason === "subscription_create") return { status: "ignored" as const, reason: "initial_payment_not_enrolled" };
          throw new Error("Master subscription registration is not ready; retry reconciliation");
        }
        return { status: "ignored" as const, reason: "not_registered_master_plan" };
      }
      const account = asRecord(accountValue);
      if (account.customer_id !== customerId || account.stripe_livemode !== invoice.livemode) throw new Error("Invoice identity does not match the Master payment plan");
      const currentPaid = invoice.status === "paid" && invoice.amount_remaining === 0;
      const currentFailed = invoice.status === "open" && Number.isSafeInteger(invoice.amount_remaining) && (invoice.amount_remaining ?? 0) > 0;
      if (!currentPaid && !currentFailed) return { status: "ignored" as const, reason: "invoice_state_requires_manual_reconciliation" };
      if (input.type === "invoice.paid" && !currentPaid) throw new Error("Retrieved invoice does not confirm payment");
      if (!Number.isSafeInteger(invoice.amount_due) || (invoice.amount_due ?? -1) < 0) throw new Error("Invalid invoice amount");
      const paidAt = currentPaid ? invoice.status_transitions?.paid_at ?? input.eventCreated : null;
      if (paidAt !== null && (!Number.isSafeInteger(paidAt) || paidAt <= 0)) throw new Error("Verified paid invoice time is required");
      const result = asRecord(await dependencies.rpc("record_reiki_master_invoice_event", {
        event_id: input.eventId, event_type: input.type, event_created: new Date(input.eventCreated * 1000).toISOString(),
        invoice_id: invoice.id, subscription_id: subscriptionId, customer_id: customerId, stripe_livemode: invoice.livemode,
        state: currentPaid ? "paid" : "failed", amount_due_cents: invoice.amount_due,
        amount_remaining_cents: currentPaid ? 0 : invoice.amount_remaining,
        paid_at: paidAt ? new Date(paidAt * 1000).toISOString() : null, attempt_count: invoice.attempt_count ?? 0,
      }));
      const notification = ["pending", "processing"].includes(String(result.notification_status)) && result.issue_status === "open" && result.alternative_arrangement_approved !== true
        ? await dispatchReikiMasterPaymentFailure(invoice.id) : { status: "not_needed" as const };
      return { status: "recorded" as const, result,
        notification,
        proposedReminder: result.notification_status === "pending" && result.issue_status === "open" && result.alternative_arrangement_approved !== true
          ? createReikiMasterMessage("payment_failed") : undefined };
    },
    async approveReikiMasterPaymentArrangement(input: { enrollmentId: string; approved: boolean; note?: string }) {
      requireApproved();
      const administrator = await dependencies.administrator();
      if (typeof input.approved !== "boolean") throw new Error("An explicit payment arrangement decision is required");
      return asRecord(await dependencies.rpc("set_reiki_master_payment_arrangement", {
        enrollment_id: uuid(input.enrollmentId), approved: input.approved, reviewed_by: administrator,
        note: input.note?.trim().slice(0, 500) ?? null,
      }));
    },
    async listReikiMasterPaymentReviewQueue() {
      requireApproved();
      await dependencies.administrator();
      const value = await dependencies.rpc("list_reiki_master_payment_review_queue", {});
      return Array.isArray(value) ? value : [];
    },
  };
}

const service = createReikiMasterPaymentCareService({
  approved: isReikiMasterPaymentCareApproved,
  notificationApproved: () => Boolean(isReikiMasterPaymentCareApproved() && (REIKI_MASTER_MESSAGE_DELIVERY_APPROVED || isReikiMasterLocalTestApproved()) && integrations.emailDelivery),
  sendFailureEmail: sendReikiMasterPaymentFailureEmail,
  siteUrl: env.siteUrl,
  async administrator() {
    if (!integrations.supabase) throw new Error("Payment care administration is unavailable");
    const { user } = await getCurrentUserWithAccess();
    if (!user?.email || !isAdminEmail(user.email)) throw new Error("Payment care administrator access is required");
    return user.email.trim().toLowerCase();
  },
  async rpc(name, input) {
    if (!integrations.supabase) throw new Error("Payment care storage is unavailable");
    const { data, error } = await createSupabaseAdminClient().rpc(name, { p_input: input });
    if (error) throw error;
    return data;
  },
});

export const registerReikiMasterPaymentPlan = service.registerReikiMasterPaymentPlan;
export const processReikiMasterInvoiceEvent = service.processReikiMasterInvoiceEvent;
export const approveReikiMasterPaymentArrangement = service.approveReikiMasterPaymentArrangement;
export const listReikiMasterPaymentReviewQueue = service.listReikiMasterPaymentReviewQueue;
export const dispatchReikiMasterPaymentFailure = service.dispatchReikiMasterPaymentFailure;
