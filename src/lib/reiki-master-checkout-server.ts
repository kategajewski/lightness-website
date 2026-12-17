import "server-only";
import { createHash } from "node:crypto";
import type Stripe from "stripe";
import { env } from "@/lib/env";
import { getStripe } from "@/lib/stripe/server";
import { isReikiMasterCheckoutApproved } from "@/lib/reiki-master-enrollment";
import { reikiMasterEnrollmentTerms } from "@/lib/reiki-master-enrollment-terms";
import { buildReikiMasterCheckoutParameters, type ReikiMasterCheckoutHold, type parseReikiMasterCheckoutRequest } from "@/lib/reiki-master-checkout";
import { attachReikiMasterCheckoutSession, createReikiMasterCheckoutHold, expireReikiMasterCheckoutHold } from "@/lib/reiki-master-admission-server";
import { REIKI_MASTER_MESSAGE_DELIVERY_APPROVED } from "@/lib/reiki-master-delivery";
import { isReikiMasterPaymentCareApproved } from "@/lib/reiki-master-payment-care";
import { isReikiMasterLocalTestApproved } from "@/lib/reiki-master-local-test";

// The approved release uses the verified live Stripe account. Runtime credentials
// must still match this explicit mode; credentials alone never enable checkout.
export const REIKI_MASTER_STRIPE_EXPECTED_MODE: "test" | "live" | null = "live";
export type ReikiMasterCheckoutInput = ReturnType<typeof parseReikiMasterCheckoutRequest>;
type CheckoutSessionResult = { id: string; url?: string | null; livemode: boolean; expires_at: number; status?: string | null };

export type ReikiMasterCheckoutDependencies = {
  approved: () => boolean;
  expectedLiveMode: () => boolean | null;
  installmentsApproved: () => boolean;
  now?: () => Date;
  siteUrl: string;
  createHold: (input: ReikiMasterCheckoutInput & { stripeLivemode: boolean }) => Promise<ReikiMasterCheckoutHold>;
  createSession: (params: Stripe.Checkout.SessionCreateParams, idempotencyKey: string) => Promise<CheckoutSessionResult>;
  retrieveSession: (id: string) => Promise<CheckoutSessionResult>;
  attachSession: (input: { holdId: string; checkoutSessionId: string; stripeLivemode: boolean; checkoutExpiresAt: string }) => Promise<unknown>;
  expireSession: (id: string) => Promise<{ id: string; status?: string | null }>;
  releaseExpiredHold: (input: { holdId: string; checkoutSessionId: string; stripeSessionExpired: true }) => Promise<unknown>;
};

export function createReikiMasterCheckoutProcessor(dependencies: ReikiMasterCheckoutDependencies) {
  return async (input: ReikiMasterCheckoutInput) => {
    if (!dependencies.approved()) return { status: "closed", reason: "approval_pending" } as const;
    if (input.paymentOption !== "full" && !dependencies.installmentsApproved()) return { status: "closed", reason: "installment_review_pending" } as const;
    const stripeLivemode = dependencies.expectedLiveMode();
    if (stripeLivemode === null) throw new Error("The payment environment has not been verified.");
    if (input.agreementVersion !== reikiMasterEnrollmentTerms.version) throw new Error("The enrollment agreement has changed. Review it before continuing.");
    const hold = await dependencies.createHold({ ...input, stripeLivemode });
    // These submitted values only record what the student saw and acknowledged.
    // They never determine the charge, which comes from the server-held quote.
    if (hold.price_phase !== input.quotedPricePhase || hold.total_tuition_cents !== input.quotedTotalCents) throw new Error("Displayed tuition changed; review the current quote");
    if (!/^[a-f0-9]{64}$/.test(input.selectedAgreementHash) || hold.selected_agreement_hash !== input.selectedAgreementHash) throw new Error("The selected agreement changed. Prepare and open it again.");
    if (hold.checkout_session_id) {
      const existing = await dependencies.retrieveSession(hold.checkout_session_id);
      const url = existing.url ? new URL(existing.url) : null;
      if (existing.id !== hold.checkout_session_id || existing.status !== "open" || existing.livemode !== stripeLivemode
        || existing.expires_at <= Math.floor((dependencies.now?.() ?? new Date()).getTime() / 1000)
        || !url || url.protocol !== "https:" || url.hostname !== "checkout.stripe.com" || url.username || url.password) throw new Error("Your existing payment session needs review before another can be opened.");
      return { status: "ready", checkoutUrl: url.toString(), holdId: hold.hold_id } as const;
    }
    const document = JSON.stringify(reikiMasterEnrollmentTerms);
    const params = buildReikiMasterCheckoutParameters(hold, dependencies.siteUrl,
      { version: reikiMasterEnrollmentTerms.version, hash: createHash("sha256").update(document, "utf8").digest("hex") },
      Math.floor((dependencies.now?.() ?? new Date()).getTime() / 1000));
    let session: CheckoutSessionResult;
    try {
      session = await dependencies.createSession(params, `reiki-master-checkout-${hold.hold_id}`);
    } catch (error) {
      // A timed-out create may already exist at Stripe. Keep the reservation
      // counted until reconciliation proves there is no payable Checkout.
      throw error;
    }
    try {
      if (!/^cs_[A-Za-z0-9_]+$/.test(session.id) || session.livemode !== stripeLivemode || session.expires_at !== params.expires_at
        || session.status !== "open" || !session.url) throw new Error("The payment session does not match the reserved enrollment.");
      const checkoutUrl = new URL(session.url);
      if (checkoutUrl.protocol !== "https:" || checkoutUrl.hostname !== "checkout.stripe.com" || checkoutUrl.username || checkoutUrl.password) throw new Error("The secure Checkout address is invalid.");
      await dependencies.attachSession({ holdId: hold.hold_id, checkoutSessionId: session.id, stripeLivemode, checkoutExpiresAt: new Date(session.expires_at * 1000).toISOString() });
      return { status: "ready", checkoutUrl: checkoutUrl.toString(), holdId: hold.hold_id } as const;
    } catch (error) {
      // Only release a reservation after Stripe explicitly confirms expiry.
      // Failure here leaves capacity reserved for manual reconciliation.
      try {
        const expired = await dependencies.expireSession(session.id);
        if (expired.id === session.id && expired.status === "expired") await dependencies.releaseExpiredHold({ holdId: hold.hold_id, checkoutSessionId: session.id, stripeSessionExpired: true });
      } catch { /* reservation intentionally retained */ }
      throw error;
    }
  };
}

export function getVerifiedReikiMasterStripeLiveMode() {
  if (isReikiMasterLocalTestApproved()) return false;
  if (REIKI_MASTER_STRIPE_EXPECTED_MODE === null) return null;
  const expected = String(REIKI_MASTER_STRIPE_EXPECTED_MODE) === "live";
  const secretMatches = expected ? /^(sk|rk)_live_/.test(env.stripeSecretKey) : /^(sk|rk)_test_/.test(env.stripeSecretKey);
  const publicMatches = expected ? /^pk_live_/.test(env.stripePublishableKey) : /^pk_test_/.test(env.stripePublishableKey);
  if (!secretMatches || !publicMatches) throw new Error("Stripe mode verification failed.");
  return expected;
}

export const createReikiMasterCheckout = createReikiMasterCheckoutProcessor({
  approved: () => Boolean(isReikiMasterCheckoutApproved() && (REIKI_MASTER_MESSAGE_DELIVERY_APPROVED || isReikiMasterLocalTestApproved())),
  expectedLiveMode: getVerifiedReikiMasterStripeLiveMode,
  installmentsApproved: isReikiMasterPaymentCareApproved,
  siteUrl: env.siteUrl,
  async createHold(input) { return await createReikiMasterCheckoutHold(input) as ReikiMasterCheckoutHold; },
  async createSession(params, idempotencyKey) {
    const stripe = await getStripe();
    if (!stripe) throw new Error("Payments are unavailable.");
    return await stripe.checkout.sessions.create(params, { idempotencyKey });
  },
  async retrieveSession(id) {
    const stripe = await getStripe();
    if (!stripe) throw new Error("Payments are unavailable.");
    return await stripe.checkout.sessions.retrieve(id);
  },
  attachSession: attachReikiMasterCheckoutSession,
  async expireSession(id) {
    const stripe = await getStripe();
    if (!stripe) throw new Error("Payments are unavailable.");
    return await stripe.checkout.sessions.expire(id);
  },
  releaseExpiredHold: expireReikiMasterCheckoutHold,
});
