import { isReikiMasterCheckoutApproved, type ReikiMasterBridgeRequirement, type ReikiMasterPaymentOption } from "@/lib/reiki-master-enrollment";
import { isReikiMasterLocalTestApproved } from "@/lib/reiki-master-local-test";

// Staged operational choices. None of these flags are approval to publish,
// issue invitations, reserve a place or collect a payment.
export const REIKI_MASTER_ADMISSION_REVIEW = {
  administratorWorkflowApproved: false,
  invitationsApproved: false,
  reservationPolicyApproved: false,
} as const;

export const REIKI_MASTER_CHECKOUT_HOLD_SECONDS = 30 * 60;
export const REIKI_MASTER_STRIPE_EXPIRY_BUFFER_SECONDS = 60;
// Proposed only until reservationPolicyApproved is explicitly reviewed. A
// pre-cutoff reservation fixes its displayed quote for its finite Checkout;
// new invitations/holds still stop at the published enrollment deadline.
export const REIKI_MASTER_RESERVATION_POLICY = {
  status: "proposed_pending_owner_review",
  honorPreCutoffQuoteUntilProviderExpiry: true,
  maximumReservationSeconds: REIKI_MASTER_CHECKOUT_HOLD_SECONDS + REIKI_MASTER_STRIPE_EXPIRY_BUFFER_SECONDS,
} as const;

export function isReikiMasterAdmissionApproved() {
  return isReikiMasterLocalTestApproved() || Boolean(isReikiMasterCheckoutApproved() &&
    REIKI_MASTER_ADMISSION_REVIEW.administratorWorkflowApproved &&
    REIKI_MASTER_ADMISSION_REVIEW.invitationsApproved &&
    REIKI_MASTER_ADMISSION_REVIEW.reservationPolicyApproved);
}

// The retained bridge_requirements key acknowledges the optional Bridge policy.
// It does not record a promise to buy or complete Bridge Training.
export const reikiMasterAcknowledgmentKeys = [
  "tuition", "payment_schedule", "refunds", "missed_payments", "attendance_certification", "bridge_requirements",
] as const;

export type ReikiMasterAcknowledgments = Record<typeof reikiMasterAcknowledgmentKeys[number], boolean>;

export function hasAllReikiMasterAcknowledgments(value: unknown): value is ReikiMasterAcknowledgments {
  return Boolean(value && typeof value === "object" && !Array.isArray(value) &&
    reikiMasterAcknowledgmentKeys.every((key) => (value as Record<string, unknown>)[key] === true));
}

export function isReikiMasterInvitationToken(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_-]{43}$/.test(value);
}

export type ReikiMasterAdmissionMethod = "owner_review" | "certificate_self_enrollment";

// The legacy bridgeRequirement field records reviewed Holy Fire I & II history
// for relevant Bridge options and founding bonuses. It is not an enrollment or
// certification requirement, and a student may decline the optional Bridge.
export type ReikiMasterInvitation = {
  reviewId: string;
  email: string;
  name?: string;
  bridgeRequirement: ReikiMasterBridgeRequirement;
  admissionMethod: ReikiMasterAdmissionMethod;
  certificateApplicationId?: string;
  expiresAt: string;
  decision: "approved";
  alreadyEnrolled: boolean;
};

export type ReikiMasterCheckoutHold = {
  hold_id: string;
  review_id: string;
  student_email: string;
  payment_option: ReikiMasterPaymentOption;
  price_phase: "early_bird" | "regular";
  total_tuition_cents: number;
  initial_paid_cents: number;
  payments_cents: number[];
  expires_at: string;
  status: "reserved" | "attached" | "confirmed" | "released";
  checkout_session_id?: string | null;
  checkout_expires_at?: string | null;
};
