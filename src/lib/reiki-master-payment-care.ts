import { isReikiMasterAdmissionApproved } from "@/lib/reiki-master-admission";
import { getReikiMasterLocalTestContext } from "@/lib/reiki-master-local-test";

export const REIKI_MASTER_PAYMENT_CARE_REVIEW = {
  workflowApproved: true,
  reminderDeliveryApproved: true,
  graceReviewPolicyApproved: true,
  paymentMethodPortalApproved: true,
} as const;

export function isReikiMasterPaymentCareApproved() {
  const local = getReikiMasterLocalTestContext();
  if (local) return Boolean(local.paymentPortalConfigurationId);
  return Boolean(isReikiMasterAdmissionApproved() &&
    REIKI_MASTER_PAYMENT_CARE_REVIEW.workflowApproved &&
    REIKI_MASTER_PAYMENT_CARE_REVIEW.reminderDeliveryApproved &&
    REIKI_MASTER_PAYMENT_CARE_REVIEW.graceReviewPolicyApproved &&
    REIKI_MASTER_PAYMENT_CARE_REVIEW.paymentMethodPortalApproved &&
    /^bpc_[A-Za-z0-9_]+$/.test(REIKI_MASTER_PAYMENT_PORTAL_CONFIGURATION_ID));
}

// Must identify a separately reviewed Stripe configuration whose only enabled
// feature is payment_method_update. This is not a browser-supplied value.
// Verified live on 2026-12-15. Stripe assigned its first configuration as default;
// callers still use this explicit ID and validate all features on every request.
export const REIKI_MASTER_PAYMENT_PORTAL_CONFIGURATION_ID = "bpc_1Un9ceElTVNK9O7piyavm4fU";

export function getReikiMasterPaymentPortalConfigurationId() {
  const local = getReikiMasterLocalTestContext();
  if (local) {
    if (!local.paymentPortalConfigurationId) throw new Error("An isolated test payment portal configuration is required.");
    return local.paymentPortalConfigurationId;
  }
  return REIKI_MASTER_PAYMENT_PORTAL_CONFIGURATION_ID;
}

export const reikiMasterPaymentCarePolicy = {
  graceCalendarDays: 7,
  lateFeeCents: 0,
  timeZone: "America/New_York",
  graceClockStatus: "owner_approved_date_only_review",
  escalation: "owner_review_only",
  telegramSuspensionAutomated: false,
  certificateBalanceGate: false,
} as const;

export function getReikiMasterGraceDates(failedAt: string | Date) {
  const value = new Date(failedAt);
  if (!Number.isFinite(value.getTime())) throw new Error("Invalid payment failure time");
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", {
    timeZone: reikiMasterPaymentCarePolicy.timeZone, year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(value).map(({ type, value: part }) => [type, part]));
  const failedDate = `${parts.year}-${parts.month}-${parts.day}`;
  const graceThroughDate = new Date(Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day) + reikiMasterPaymentCarePolicy.graceCalendarDays)).toISOString().slice(0, 10);
  return { failedDate, graceThroughDate };
}

export function needsReikiMasterPaymentReview(input: { status: string; graceThroughDate: string | null; alternativeArrangementApproved: boolean }, now = new Date()) {
  if (input.status !== "open" || input.alternativeArrangementApproved || !input.graceThroughDate) return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.graceThroughDate)) throw new Error("Invalid payment review date");
  // Approved date-only policy: queue for owner review after that Eastern
  // date has passed. This never automatically suspends access or issues a fee.
  return getReikiMasterGraceDates(now).failedDate > input.graceThroughDate;
}

export type ReikiMasterVerifiedInvoice = {
  id: string;
  object?: string;
  status?: string | null;
  currency?: string | null;
  livemode: boolean;
  amount_due?: number;
  amount_remaining?: number;
  customer?: string | { id: string } | null;
  subscription?: string | { id: string } | null;
  parent?: { subscription_details?: { subscription?: string | { id: string } | null; metadata?: Record<string, string> | null } | null } | null;
  metadata?: Record<string, string> | null;
  status_transitions?: { paid_at?: number | null } | null;
  attempt_count?: number;
  billing_reason?: string | null;
};

export type ReikiMasterInvoiceEventInput = {
  type: "invoice.payment_failed" | "invoice.paid";
  invoice: ReikiMasterVerifiedInvoice;
  eventId: string;
  eventCreated: number;
};
