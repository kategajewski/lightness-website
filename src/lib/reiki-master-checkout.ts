import type Stripe from "stripe";
import { REIKI_MASTER_COHORT_ID, type ReikiMasterPaymentOption } from "@/lib/reiki-master-enrollment";
import { REIKI_MASTER_PROGRAM_NAME } from "@/lib/reiki-master-program";
import { isReikiMasterInvitationToken, REIKI_MASTER_STRIPE_EXPIRY_BUFFER_SECONDS } from "@/lib/reiki-master-admission";
import { parseReikiMasterAgreementDetails } from "@/lib/reiki-master-selected-agreement";

export const REIKI_MASTER_ACKNOWLEDGMENT_KEYS = [
  "tuition", "payment_schedule", "refunds", "missed_payments", "attendance_certification", "bridge_requirements",
] as const;
export type ReikiMasterAcknowledgments = Record<typeof REIKI_MASTER_ACKNOWLEDGMENT_KEYS[number], true>;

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
  checkout_session_id?: string | null;
  checkout_expires_at?: string | null;
  status: string;
  selected_agreement_hash?: string | null;
  agreement_version?: string;
  agreement_hash?: string;
};

export function parseReikiMasterCheckoutRequest(form: FormData) {
  const token = String(form.get("invitationToken") ?? "").trim();
  const paymentOption = String(form.get("paymentOption") ?? "") as ReikiMasterPaymentOption;
  const agreementVersion = String(form.get("agreementVersion") ?? "");
  const requestId = String(form.get("requestId") ?? "");
  const agreementFullName = String(form.get("agreementFullName") ?? "").trim().replace(/\s+/g, " ");
  const quotedPricePhase = String(form.get("quotedPricePhase") ?? "");
  const quotedTotal = String(form.get("quotedTotalCents") ?? "");
  if (!isReikiMasterInvitationToken(token)) throw new Error("A valid enrollment invitation is required.");
  if (!["full", "plan-4", "plan-6", "plan-8"].includes(paymentOption)) throw new Error("Choose a tuition option.");
  if (!agreementVersion || agreementVersion.length > 100) throw new Error("Review the current enrollment agreement.");
  if (agreementFullName.length < 2 || agreementFullName.length > 160) throw new Error("Enter your full name to acknowledge the agreement.");
  if (!["early_bird", "regular"].includes(quotedPricePhase) || !/^[1-9]\d{0,8}$/.test(quotedTotal)) throw new Error("Review the displayed tuition before continuing.");
  const quotedTotalCents = Number(quotedTotal);
  if (requestId && !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(requestId)) throw new Error("Refresh your enrollment invitation before trying again.");
  const details = parseReikiMasterAgreementDetails(form);
  const agreementDraftId = String(form.get("agreementDraftId") ?? "");
  const selectedAgreementHash = String(form.get("selectedAgreementHash") ?? "");
  if (!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(agreementDraftId) || !/^[a-f0-9]{64}$/.test(selectedAgreementHash)) throw new Error("Prepare and open your selected agreement before continuing.");
  if (form.get("electronicDeliveryConsent") !== "yes" || form.get("agreementPdfAccessConfirmed") !== "yes") throw new Error("Confirm your PDF access and electronic consent before continuing.");
  const acknowledgments = {} as ReikiMasterAcknowledgments;
  for (const key of REIKI_MASTER_ACKNOWLEDGMENT_KEYS) {
    if (form.get(`acknowledgment_${key}`) !== "yes") throw new Error("Please review and acknowledge every enrollment requirement.");
    acknowledgments[key] = true;
  }
  return { token, paymentOption, agreementVersion, agreementFullName: details.fullName, agreementAddress: details.address, agreementDraftId, selectedAgreementHash, electronicDeliveryConsent: true as const, agreementPdfAccessConfirmed: true as const, quotedPricePhase: quotedPricePhase as "early_bird" | "regular", quotedTotalCents, requestId: requestId || undefined, acknowledgments };
}

export function reikiMasterCheckoutOrigin(siteUrl: string) {
  const url = new URL(siteUrl);
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (url.username || url.password || url.search || url.hash || (!local && url.protocol !== "https:")) throw new Error("A secure enrollment origin is required.");
  return url.origin;
}

export function buildReikiMasterCheckoutParameters(
  hold: ReikiMasterCheckoutHold,
  siteUrl: string,
  agreement: { version: string; hash: string },
  nowSeconds = Math.floor(Date.now() / 1000),
): Stripe.Checkout.SessionCreateParams {
  const origin = reikiMasterCheckoutOrigin(siteUrl);
  const expiresAt = hold.checkout_expires_at ? Math.floor(Date.parse(hold.checkout_expires_at) / 1000) : Math.floor(Date.parse(hold.expires_at) / 1000) + REIKI_MASTER_STRIPE_EXPIRY_BUFFER_SECONDS;
  // A first creation uses the DB's 30-minute hold plus provider buffer. A
  // repeated idempotent request must retain that identical expiration even if
  // the first Stripe response was lost. Stripe rejects a genuinely new Session
  // if its minimum lifetime cannot be met; an expired reservation never resumes.
  if (!Number.isFinite(expiresAt) || expiresAt <= nowSeconds || expiresAt - nowSeconds > 86400) throw new Error("This checkout reservation cannot be opened safely. Please try again.");
  if (!hold.payments_cents.length || hold.payments_cents.some((amount) => !Number.isSafeInteger(amount) || amount <= 0)
    || hold.payments_cents[0] !== hold.initial_paid_cents || hold.payments_cents.reduce((a, b) => a + b, 0) !== hold.total_tuition_cents) throw new Error("The reserved tuition schedule is invalid.");
  const expectedCount = hold.payment_option === "full" ? 1 : Number(hold.payment_option.slice(5));
  if (hold.payments_cents.length !== expectedCount) throw new Error("The reserved payment count is invalid.");
  const metadata: Stripe.MetadataParam = {
    purchaseType: "reiki_master_program",
    cohortId: REIKI_MASTER_COHORT_ID,
    eligibilityReviewId: hold.review_id,
    checkoutHoldId: hold.hold_id,
    paymentOption: hold.payment_option,
    pricePhase: hold.price_phase,
    tuitionTotalCents: String(hold.total_tuition_cents),
    installmentCount: String(expectedCount),
    agreementVersion: agreement.version,
    agreementHash: agreement.hash,
    ...(hold.selected_agreement_hash ? { selectedAgreementHash: hold.selected_agreement_hash } : {}),
  };
  const params: Stripe.Checkout.SessionCreateParams = {
    mode: expectedCount === 1 ? "payment" : "subscription",
    payment_method_types: ["card"],
    customer_email: hold.student_email,
    client_reference_id: hold.review_id,
    allow_promotion_codes: false,
    expires_at: expiresAt,
    success_url: `${origin}/reiki-master-program/enrollment-status?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}/reiki-master-program/payment-help?issue=checkout_cancelled`,
    metadata,
    line_items: [{ quantity: 1, price_data: {
      currency: "usd",
      unit_amount: hold.initial_paid_cents,
      product_data: { name: REIKI_MASTER_PROGRAM_NAME, description: expectedCount === 1 ? "Founding Cohort Tuition paid in full" : `First of ${expectedCount} monthly tuition installments. Full tuition commitment: $${(hold.total_tuition_cents / 100).toFixed(2)}.` },
      ...(expectedCount === 1 ? {} : { recurring: { interval: "month" as const, interval_count: 1 } }),
    } }],
    custom_text: { submit: { message: expectedCount === 1 ? "This payment completes your selected Master Program tuition." : `This is a fixed ${expectedCount}-payment tuition commitment totaling $${(hold.total_tuition_cents / 100).toFixed(2)}. Scheduled payments may continue after the program. The plan does not renew.` } },
  };
  if (expectedCount === 1) params.payment_intent_data = { metadata };
  else params.subscription_data = { metadata };
  return params;
}

export function isReikiMasterRequestOrigin(request: Request, siteUrl: string) {
  try {
    const expected = reikiMasterCheckoutOrigin(siteUrl);
    return request.headers.get("origin") === expected && new URL(request.url).origin === expected;
  } catch { return false; }
}
