import type Stripe from "stripe";
import { isReikiMasterAdmissionApproved, isReikiMasterInvitationToken } from "@/lib/reiki-master-admission";
import { REIKI_MASTER_COHORT_ID } from "@/lib/reiki-master-enrollment";
import { reikiMasterProgram, reikiMasterTuition } from "@/lib/reiki-master-program";
import { reikiMasterCheckoutOrigin } from "@/lib/reiki-master-checkout";
import { reikiMasterBridgeAgreement } from "@/lib/reiki-master-bridge-agreement";
import { isReikiMasterLocalTestApproved } from "@/lib/reiki-master-local-test";

// Independent Bridge release gates. These are not approvals or environment
// switches and remain false until the whole separate purchase path is reviewed.
export const REIKI_MASTER_BRIDGE_REVIEW = {
  groupWorkflowApproved: false,
  formalPlacementArrangementsApproved: false,
  privateAppointmentWorkflowApproved: false,
  messagingApproved: false,
  webhookAndDeliveryReady: false,
  checkoutEnabled: false,
} as const;

export function isReikiMasterBridgeApproved() {
  return isReikiMasterLocalTestApproved() || Boolean(isReikiMasterAdmissionApproved() && REIKI_MASTER_BRIDGE_REVIEW.groupWorkflowApproved &&
    REIKI_MASTER_BRIDGE_REVIEW.messagingApproved &&
    REIKI_MASTER_BRIDGE_REVIEW.webhookAndDeliveryReady && REIKI_MASTER_BRIDGE_REVIEW.checkoutEnabled);
}

export type ReikiMasterBridgeOption = "group" | "private" | "recorded";

export function isReikiMasterBridgeOptionApproved(option: ReikiMasterBridgeOption) {
  return Boolean(isReikiMasterBridgeApproved() && (isReikiMasterLocalTestApproved() || option === "group" ||
    (option === "private" && REIKI_MASTER_BRIDGE_REVIEW.privateAppointmentWorkflowApproved) ||
    (option === "recorded" && REIKI_MASTER_BRIDGE_REVIEW.formalPlacementArrangementsApproved)));
}
export type ReikiMasterBridgeArrangement = {
  id: string;
  option: "private" | "recorded";
  approved: boolean;
  appointmentStartsAt?: string;
  preparationCompleteBy: string;
};
export type ReikiMasterBridgeContext = {
  reviewId: string;
  email: string;
  bridgeRequirement: "needs_bridge" | "already_qualified";
  groupBonusConfirmed: boolean;
  arrangement?: ReikiMasterBridgeArrangement;
};
export type ReikiMasterBridgeQuote = { status: "required"; option: ReikiMasterBridgeOption; amountCents: number; complimentaryGroup: boolean; arrangementId?: string } | { status: "exempt" };
export type ReikiMasterBridgeOrder = {
  id: string;
  review_id: string;
  student_email: string;
  bridge_option: ReikiMasterBridgeOption;
  amount_cents: number;
  stripe_livemode: boolean;
  status: "reserved" | "checkout_open" | "paid" | "bonus_entitled" | "manual_review" | "expired";
  delivery_status: "pending" | "allocated_pending_delivery" | "delivered";
  stripe_checkout_session_id?: string | null;
  checkout_expires_at?: string | null;
  checkout_attempt?: number;
  agreement_version: string;
  agreement_hash: string;
  agreement_document: string;
  agreement_full_name: string;
  accepted_at: string;
};

function localDate(date: Date) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: reikiMasterProgram.timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

export function quoteReikiMasterBridge(option: ReikiMasterBridgeOption, context: ReikiMasterBridgeContext, now = new Date()): ReikiMasterBridgeQuote {
  if (!["group", "private", "recorded"].includes(option) || !Number.isFinite(now.getTime())) throw new Error("Invalid Bridge request.");
  if (context.bridgeRequirement === "already_qualified") return { status: "exempt" };
  if (context.bridgeRequirement !== "needs_bridge") throw new Error("Kate must review your Placement history before Bridge enrollment.");
  if (localDate(now) > reikiMasterProgram.bridgeCompletionDate) throw new Error("The Bridge preparation deadline has passed.");
  if (option === "group") {
    if (now.getTime() >= Date.parse(reikiMasterProgram.liveBridgeRegistrationEnds)) throw new Error("Live Bridge registration has closed. Contact Kate about appropriate arrangements.");
    return { status: "required", option, amountCents: context.groupBonusConfirmed ? 0 : reikiMasterTuition.bridgeGroupCents, complimentaryGroup: context.groupBonusConfirmed };
  }
  const arrangement = context.arrangement;
  if (!arrangement?.approved || arrangement.option !== option || !arrangement.id || !/^\d{4}-\d{2}-\d{2}$/.test(arrangement.preparationCompleteBy) || !Number.isFinite(Date.parse(arrangement.preparationCompleteBy)) || arrangement.preparationCompleteBy > reikiMasterProgram.bridgeCompletionDate) throw new Error("Kate must approve the appropriate Placement and scheduling arrangements before this Bridge option can be purchased.");
  if (option === "private") {
    if (!arrangement.appointmentStartsAt || !Number.isFinite(Date.parse(arrangement.appointmentStartsAt)) ||
      Date.parse(arrangement.appointmentStartsAt) <= now.getTime() || localDate(new Date(arrangement.appointmentStartsAt)) > reikiMasterProgram.bridgeCompletionDate) throw new Error("A current private Bridge appointment must be confirmed with Kate.");
  }
  return { status: "required", option, amountCents: option === "private" ? reikiMasterTuition.bridgePrivateCents : reikiMasterTuition.bridgeRecordedEducationCents, complimentaryGroup: false, arrangementId: arrangement.id };
}

export function parseReikiMasterBridgeRequest(form: FormData) {
  const token = String(form.get("invitationToken") ?? "").trim();
  const option = String(form.get("bridgeOption") ?? "") as ReikiMasterBridgeOption;
  const agreementVersion = String(form.get("agreementVersion") ?? "");
  const agreementFullName = String(form.get("agreementFullName") ?? "").trim().replace(/\s+/g, " ");
  if (!isReikiMasterInvitationToken(token) || !["group", "private", "recorded"].includes(option)) throw new Error("Open your reviewed Bridge invitation to continue.");
  if (form.get("bridgeAcknowledgment") !== "yes") throw new Error("Review the Bridge preparation and separate purchase requirements.");
  if (agreementVersion !== reikiMasterBridgeAgreement.version || agreementFullName.length < 2 || agreementFullName.length > 160) throw new Error("Review the current Bridge agreement and enter your full name.");
  return { token, option, agreementVersion, agreementFullName };
}

export function buildReikiMasterBridgeCheckoutParameters(order: ReikiMasterBridgeOrder, siteUrl: string, now = new Date()): Stripe.Checkout.SessionCreateParams {
  if (!Number.isFinite(now.getTime()) || ![11100, 22200].includes(order.amount_cents) || order.status !== "reserved") throw new Error("A reserved paid Bridge order is required.");
  const origin = reikiMasterCheckoutOrigin(siteUrl);
  const expiresAt = order.checkout_expires_at ? Math.floor(Date.parse(order.checkout_expires_at) / 1000) : Math.floor(now.getTime() / 1000) + 1860;
  if (!Number.isFinite(expiresAt) || expiresAt - Math.floor(now.getTime() / 1000) < 1800 || expiresAt - Math.floor(now.getTime() / 1000) > 86400) throw new Error("This Bridge payment reservation needs reconciliation.");
  // Proposed policy: a reservation opened before the exact registration cutoff
  // keeps its quote through the displayed provider expiry (up to 31 minutes).
  // Both the agreement and closed release gates require Kate's review first.
  const metadata: Stripe.MetadataParam = { purchaseType: "reiki_master_bridge", cohortId: REIKI_MASTER_COHORT_ID, bridgeOrderId: order.id, eligibilityReviewId: order.review_id, bridgeOption: order.bridge_option, agreementVersion: order.agreement_version, agreementHash: order.agreement_hash };
  return {
    mode: "payment", payment_method_types: ["card"], customer_email: order.student_email, client_reference_id: order.review_id,
    expires_at: expiresAt, allow_promotion_codes: false, metadata, payment_intent_data: { metadata },
    success_url: `${origin}/reiki-master-program/bridge-status?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}/reiki-master-program/bridge-status?checkout=cancelled`,
    line_items: [{ quantity: 1, price_data: { currency: "usd", unit_amount: order.amount_cents, product_data: { name: `Holy Fire III Bridge Training: ${order.bridge_option === "group" ? "live group" : order.bridge_option === "private" ? "private appointment" : "recorded education with approved Placement arrangements"}`, description: "Separate Bridge Training purchase. This payment does not enroll you in the Master Program or confirm Placement completion." } } }],
    custom_text: { submit: { message: "This is a separate Bridge Training purchase. Master Program tuition and refund eligibility are handled independently." } },
  };
}
