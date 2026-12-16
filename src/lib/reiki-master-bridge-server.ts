import "server-only";
import { integrations, env } from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getStripe } from "@/lib/stripe/server";
import { hashReikiMasterInvitationToken, loadReikiMasterInvitation } from "@/lib/reiki-master-admission-server";
import { getVerifiedReikiMasterStripeLiveMode } from "@/lib/reiki-master-checkout-server";
import { REIKI_MASTER_COHORT_ID } from "@/lib/reiki-master-enrollment";
import { buildReikiMasterBridgeCheckoutParameters, isReikiMasterBridgeApproved, isReikiMasterBridgeOptionApproved, quoteReikiMasterBridge, type ReikiMasterBridgeContext, type ReikiMasterBridgeOption, type ReikiMasterBridgeOrder } from "@/lib/reiki-master-bridge";
import type Stripe from "stripe";
import type { PortalProvisioningResult } from "@/lib/portal-access";
import { provisionReikiMasterBridgePortalAccess } from "@/lib/reiki-master-fulfillment";
import { sendReikiMasterBridgeEmail } from "@/lib/reiki-master-delivery";
import { createHash } from "node:crypto";
import { reikiMasterBridgeAgreement, reikiMasterBridgeAgreementText } from "@/lib/reiki-master-bridge-agreement";
import { reikiMasterProgram } from "@/lib/reiki-master-program";

type Session = { id: string; object?: string; mode?: string | null; status?: string | null; payment_status?: string; url?: string | null; livemode: boolean; expires_at: number; payment_method_types?: string[]; metadata?: Record<string, string> | null; amount_total?: number | null; currency?: string | null; customer_email?: string | null; customer_details?: { email?: string | null } | null };
export type ReikiMasterBridgeDependencies = {
  approved: () => boolean;
  expectedLiveMode: () => boolean | null;
  now: () => Date;
  siteUrl: string;
  loadContext: (token: string, option: ReikiMasterBridgeOption) => Promise<ReikiMasterBridgeContext | null>;
  reserveOrder: (input: { token: string; context: ReikiMasterBridgeContext; option: ReikiMasterBridgeOption; stripeLivemode: boolean; agreementVersion: string; agreementFullName: string; agreementHash: string; agreementDocument: string }) => Promise<ReikiMasterBridgeOrder>;
  createSession: (params: Stripe.Checkout.SessionCreateParams, idempotencyKey: string) => Promise<Session>;
  retrieveSession: (id: string) => Promise<Session>;
  attachSession: (input: { orderId: string; sessionId: string; expiresAt: string; stripeLivemode: boolean }) => Promise<void>;
  fulfillBonus: (orderId: string) => Promise<{ status: string }>;
};

function validSession(session: Session, order: ReikiMasterBridgeOrder, live: boolean) {
  return session.livemode === live && session.metadata?.purchaseType === "reiki_master_bridge" && session.metadata.bridgeOrderId === order.id &&
    session.metadata.cohortId === REIKI_MASTER_COHORT_ID && session.mode === "payment" &&
    session.metadata.eligibilityReviewId === order.review_id && session.metadata.bridgeOption === order.bridge_option &&
    session.amount_total === order.amount_cents && session.currency === "usd" && session.metadata.agreementVersion === order.agreement_version && session.metadata.agreementHash === order.agreement_hash;
}

function checkoutUrl(value: string | null | undefined) {
  if (!value) throw new Error("The Bridge payment page is unavailable.");
  const url = new URL(value);
  if (url.protocol !== "https:" || url.hostname !== "checkout.stripe.com" || url.username || url.password) throw new Error("The Bridge payment page is invalid.");
  return url.toString();
}

// No public payload supplies eligibility, a bonus, prices, an arrangement or a
// paid state. Every one of those facts is obtained from trusted server storage.
export function createReikiMasterBridgeProcessor(dependencies: ReikiMasterBridgeDependencies) {
  return async function createBridgeCheckout(input: { token: string; option: ReikiMasterBridgeOption; agreementVersion: string; agreementFullName: string }) {
    if (!dependencies.approved()) return { status: "closed" } as const;
    const context = await dependencies.loadContext(input.token, input.option);
    if (!context) throw new Error("A current reviewed enrollment invitation is required.");
    const now = dependencies.now();
    const resumingAfterGroupDeadline = input.option === "group" && now.getTime() >= Date.parse(reikiMasterProgram.liveBridgeRegistrationEnds);
    // Historical pricing can only resume an existing provider session. The SQL
    // allocator refuses a new order at or after the exact registration cutoff.
    const quote = quoteReikiMasterBridge(input.option, context, resumingAfterGroupDeadline ? new Date(Date.parse(reikiMasterProgram.liveBridgeRegistrationEnds) - 1) : now);
    if (quote.status === "exempt") return { status: "exempt" } as const;
    const fullName = input.agreementFullName.trim().replace(/\s+/g, " ");
    if (input.agreementVersion !== reikiMasterBridgeAgreement.version || fullName.length < 2 || fullName.length > 160) throw new Error("Review the current Bridge agreement and enter your full name.");
    const agreementDocument = reikiMasterBridgeAgreementText(quote.option, quote.amountCents);
    const agreementHash = createHash("sha256").update(agreementDocument, "utf8").digest("hex");
    const mode = dependencies.expectedLiveMode();
    if (mode === null) throw new Error("The Bridge payment environment has not been verified.");
    const order = await dependencies.reserveOrder({ ...input, agreementFullName: fullName, agreementDocument, agreementHash, context, stripeLivemode: mode });
    if (order.review_id !== context.reviewId || order.student_email !== context.email || order.bridge_option !== quote.option || order.amount_cents !== quote.amountCents || order.stripe_livemode !== mode || order.agreement_version !== reikiMasterBridgeAgreement.version || order.agreement_hash !== agreementHash || order.agreement_document !== agreementDocument || order.agreement_full_name !== fullName) throw new Error("The reserved Bridge order does not match the reviewed purchase.");
    if (order.status === "bonus_entitled" && quote.complimentaryGroup && order.amount_cents === 0) {
      const delivered = await dependencies.fulfillBonus(order.id);
      return { status: delivered.status === "completed" || delivered.status === "already_completed" ? "group_bonus_ready" : "group_bonus_allocated", orderId: order.id } as const;
    }
    if (order.status === "paid") return { status: "already_purchased", orderId: order.id } as const;
    if (order.status === "manual_review") throw new Error("Your Bridge order needs Kate's review before another payment.");
    if (order.stripe_checkout_session_id) {
      const previous = await dependencies.retrieveSession(order.stripe_checkout_session_id);
      if (previous.id !== order.stripe_checkout_session_id || !validSession(previous, order, mode)) throw new Error("The existing Bridge payment needs review.");
      if (previous.status === "complete" && previous.payment_status === "paid") return { status: "verification_pending", orderId: order.id } as const;
      if (previous.status !== "open" || previous.expires_at <= Math.floor(dependencies.now().getTime() / 1000)) throw new Error("The existing Bridge payment must be reconciled before another is opened.");
      return { status: "ready", checkoutUrl: checkoutUrl(previous.url), orderId: order.id } as const;
    }
    if (order.status !== "reserved" || !order.amount_cents) throw new Error("The Bridge order cannot open a payment.");
    if (resumingAfterGroupDeadline) throw new Error("A new group Bridge payment cannot open after the registration deadline. Contact Kate to reconcile the earlier reservation.");
    const params = buildReikiMasterBridgeCheckoutParameters(order, dependencies.siteUrl, dependencies.now());
    const session = await dependencies.createSession(params, `reiki-master-bridge-${order.id}-attempt-${order.checkout_attempt ?? 1}`);
    if (!/^cs_[A-Za-z0-9_]+$/.test(session.id) || session.status !== "open" || !validSession(session, order, mode) || session.expires_at !== params.expires_at) throw new Error("The Bridge payment session needs reconciliation.");
    const url = checkoutUrl(session.url);
    await dependencies.attachSession({ orderId: order.id, sessionId: session.id, expiresAt: new Date(session.expires_at * 1000).toISOString(), stripeLivemode: mode });
    return { status: "ready", checkoutUrl: url, orderId: order.id } as const;
  };
}

async function rpc(name: string, input: Record<string, unknown>) {
  if (!integrations.supabase) throw new Error("Bridge enrollment storage is unavailable.");
  const { data, error } = await createSupabaseAdminClient().rpc(name, { p_input: input });
  if (error) throw error;
  return data;
}

export async function loadReikiMasterBridgeContext(token: string, option: ReikiMasterBridgeOption): Promise<ReikiMasterBridgeContext | null> {
    if (!isReikiMasterBridgeOptionApproved(option)) return null;
    const invitation = await loadReikiMasterInvitation(token);
    if (!invitation) return null;
    const context: ReikiMasterBridgeContext = { reviewId: invitation.reviewId, email: invitation.email, bridgeRequirement: invitation.bridgeRequirement, groupBonusConfirmed: false };
    if (invitation.bridgeRequirement === "already_qualified") return context;
    const supabase = createSupabaseAdminClient();
    const { data: enrollment, error: enrollmentError } = await supabase.from("reiki_master_enrollments").select("id,bonus_kind,stripe_livemode,manual_review_required").eq("cohort_id", REIKI_MASTER_COHORT_ID).eq("eligibility_review_id", invitation.reviewId).maybeSingle();
    if (enrollmentError) throw enrollmentError;
    context.groupBonusConfirmed = enrollment?.bonus_kind === "group_bridge" && enrollment.stripe_livemode === getVerifiedReikiMasterStripeLiveMode() && enrollment.manual_review_required === false;
    if (option !== "group") {
      const { data, error } = await supabase.from("reiki_master_bridge_arrangements").select("id,bridge_option,status,appointment_starts_at,preparation_complete_by").eq("review_id", invitation.reviewId).eq("bridge_option", option).eq("status", "approved").eq("stripe_livemode", getVerifiedReikiMasterStripeLiveMode()).maybeSingle();
      if (error) throw error;
      if (data) context.arrangement = { id: data.id, option: data.bridge_option, approved: data.status === "approved", appointmentStartsAt: data.appointment_starts_at ?? undefined, preparationCompleteBy: data.preparation_complete_by };
    }
    return context;
}

export const createReikiMasterBridgeCheckout = createReikiMasterBridgeProcessor({
  approved: isReikiMasterBridgeApproved,
  expectedLiveMode: getVerifiedReikiMasterStripeLiveMode,
  now: () => new Date(),
  siteUrl: env.siteUrl,
  loadContext: loadReikiMasterBridgeContext,
  async reserveOrder({ token, context, option, stripeLivemode, agreementVersion, agreementFullName, agreementHash, agreementDocument }) {
    return await rpc("reserve_reiki_master_bridge_order", { cohort_id: REIKI_MASTER_COHORT_ID, review_id: context.reviewId, invitation_token_hash: hashReikiMasterInvitationToken(token), bridge_option: option, stripe_livemode: stripeLivemode, agreement_version: agreementVersion, agreement_full_name: agreementFullName, agreement_hash: agreementHash, agreement_document: agreementDocument, acknowledged: true }) as ReikiMasterBridgeOrder;
  },
  async createSession(params, idempotencyKey) {
    const stripe = await getStripe();
    if (!stripe) throw new Error("Bridge payments are unavailable.");
    return await stripe.checkout.sessions.create(params, { idempotencyKey });
  },
  async retrieveSession(id) {
    const stripe = await getStripe();
    if (!stripe) throw new Error("Bridge payments are unavailable.");
    return await stripe.checkout.sessions.retrieve(id);
  },
  async attachSession(input) {
    await rpc("attach_reiki_master_bridge_checkout", { order_id: input.orderId, checkout_session_id: input.sessionId, checkout_expires_at: input.expiresAt, stripe_livemode: input.stripeLivemode });
  },
  fulfillBonus: (orderId) => fulfillReikiMasterBridgeOrder(orderId),
});

type BridgeFulfillmentClaim = { claimed: boolean; status?: string; lease_token?: string; order?: ReikiMasterBridgeOrder; name?: string };
export type ReikiMasterBridgeFulfillmentDependencies = {
  approved: () => boolean;
  expectedLiveMode: () => boolean | null;
  retrieveSession: (id: string) => Promise<Session>;
  loadOrder: (id: string) => Promise<ReikiMasterBridgeOrder | null>;
  finalize: (input: Record<string, unknown>) => Promise<ReikiMasterBridgeOrder>;
  claim: (orderId: string) => Promise<BridgeFulfillmentClaim>;
  provisionAccess: (email: string) => Promise<PortalProvisioningResult>;
  sendConfirmation: (input: { email: string; name?: string; portalAccess: PortalProvisioningResult; bridgeRequirement: "needs_bridge"; bonusKind: "none" | "group_bridge"; idempotencyKey: string; agreementText: string; agreementVersion: string; agreementAcceptedAt: string; amountCents: number; bridgeOption: ReikiMasterBridgeOption }) => Promise<void>;
  finish: (input: { orderId: string; leaseToken: string; status: "completed" | "manual_review"; reason?: string }) => Promise<void>;
};

export function createReikiMasterBridgeFulfillmentProcessor(dependencies: ReikiMasterBridgeFulfillmentDependencies) {
  async function fulfill(orderId: string) {
    if (!dependencies.approved()) return { status: "closed" } as const;
    if (!/^[a-f0-9-]{36}$/i.test(orderId)) throw new Error("Invalid Bridge order.");
    const live = dependencies.expectedLiveMode();
    if (live === null) throw new Error("Bridge Stripe mode has not been verified.");
    const claim = await dependencies.claim(orderId);
    if (!claim.claimed) return { status: claim.status === "completed" ? "already_completed" : claim.status === "manual_review" ? "manual_review" : "in_progress" } as const;
    if (!claim.lease_token || !claim.order || claim.order.id !== orderId || !["paid", "bonus_entitled"].includes(claim.order.status)) throw new Error("The Bridge delivery lease is incomplete.");
    let emailStarted = false;
    try {
      if (claim.order.stripe_livemode !== live || !claim.order.agreement_document || !claim.order.agreement_version || !claim.order.accepted_at || createHash("sha256").update(claim.order.agreement_document, "utf8").digest("hex") !== claim.order.agreement_hash) throw new Error("The retained Bridge agreement or payment mode could not be verified.");
      const access = await dependencies.provisionAccess(claim.order.student_email);
      const accountReady = access.accountSetup === "new_setup" ? Boolean(access.setupUrl)
        : access.accountSetup === "existing_login" && !access.setupUrl;
      if (access.status !== "provisioned" || access.accessSlug !== "reiki-master-bridge" || !access.portalHref || !accountReady) throw new Error("Bridge-only account access could not be prepared.");
      emailStarted = true;
      await dependencies.sendConfirmation({ email: claim.order.student_email, name: claim.name, portalAccess: access, bridgeRequirement: "needs_bridge", bonusKind: claim.order.amount_cents === 0 ? "group_bridge" : "none", idempotencyKey: `reiki-master-bridge-${claim.order.id}`, agreementText: claim.order.agreement_document, agreementVersion: claim.order.agreement_version, agreementAcceptedAt: claim.order.accepted_at, amountCents: claim.order.amount_cents, bridgeOption: claim.order.bridge_option });
      await dependencies.finish({ orderId, leaseToken: claim.lease_token, status: "completed" });
      return { status: "completed", orderId } as const;
    } catch (error) {
      try { await dependencies.finish({ orderId, leaseToken: claim.lease_token, status: "manual_review", reason: emailStarted ? "bridge_delivery_outcome_requires_review" : "bridge_access_requires_review" }); } catch { /* leave the lease for explicit reconciliation */ }
      throw error;
    }
  }

  return {
    fulfill,
    async confirm(sessionId: string, evidence: { eventId: string; eventCreated: number; eventType: "checkout.session.completed" }) {
      if (!dependencies.approved()) return { status: "closed" } as const;
      if (!/^cs_[A-Za-z0-9_]+$/.test(sessionId) || !/^evt_[A-Za-z0-9_]+$/.test(evidence.eventId) || evidence.eventType !== "checkout.session.completed" || !Number.isSafeInteger(evidence.eventCreated) || evidence.eventCreated <= 0) throw new Error("Verified Bridge Checkout evidence is required.");
      const live = dependencies.expectedLiveMode();
      if (live === null) throw new Error("Bridge Stripe mode has not been verified.");
      const session = await dependencies.retrieveSession(sessionId);
      const metadata = session.metadata ?? {};
      const email = session.customer_details?.email?.trim().toLowerCase();
      if (session.id !== sessionId || session.object !== "checkout.session" || session.status !== "complete" || session.payment_status !== "paid" || session.mode !== "payment" || session.payment_method_types?.length !== 1 || session.payment_method_types[0] !== "card" || session.livemode !== live || !email || metadata.purchaseType !== "reiki_master_bridge" || metadata.cohortId !== REIKI_MASTER_COHORT_ID || !/^[a-f0-9-]{36}$/i.test(metadata.bridgeOrderId ?? "")) throw new Error("The paid session does not match a Bridge purchase.");
      const order = await dependencies.loadOrder(metadata.bridgeOrderId);
      if (!order || !validSession(session, order, live) || email !== order.student_email || (order.stripe_checkout_session_id && order.stripe_checkout_session_id !== session.id)) throw new Error("The Bridge payment does not match the reviewed order.");
      const finalized = await dependencies.finalize({ order_id: order.id, checkout_session_id: session.id, stripe_livemode: live, student_email: email, amount_cents: session.amount_total, bridge_option: metadata.bridgeOption, review_id: metadata.eligibilityReviewId, agreement_version: metadata.agreementVersion, agreement_hash: metadata.agreementHash, event_id: evidence.eventId, payment_confirmed_at: new Date(evidence.eventCreated * 1000).toISOString() });
      if (finalized.id !== order.id || finalized.status !== "paid") throw new Error("Bridge payment could not be recorded.");
      return fulfill(finalized.id);
    },
  };
}

const bridgeFulfillment = createReikiMasterBridgeFulfillmentProcessor({
  approved: isReikiMasterBridgeApproved,
  expectedLiveMode: getVerifiedReikiMasterStripeLiveMode,
  async retrieveSession(id) { const stripe = await getStripe(); if (!stripe) throw new Error("Bridge payments are unavailable."); return await stripe.checkout.sessions.retrieve(id); },
  async loadOrder(id) {
    if (!integrations.supabase) throw new Error("Bridge storage is unavailable.");
    const { data, error } = await createSupabaseAdminClient().from("reiki_master_bridge_orders").select("*").eq("id", id).maybeSingle();
    if (error) throw error;
    return data as ReikiMasterBridgeOrder | null;
  },
  async finalize(input) { return await rpc("finalize_reiki_master_bridge_payment", input) as ReikiMasterBridgeOrder; },
  async claim(orderId) { return await rpc("claim_reiki_master_bridge_fulfillment", { order_id: orderId }) as BridgeFulfillmentClaim; },
  provisionAccess: provisionReikiMasterBridgePortalAccess,
  sendConfirmation: sendReikiMasterBridgeEmail,
  async finish(input) { await rpc("finish_reiki_master_bridge_fulfillment", { order_id: input.orderId, lease_token: input.leaseToken, status: input.status, reason: input.reason ?? null }); },
});

export const fulfillReikiMasterBridgeOrder = bridgeFulfillment.fulfill;
export const processReikiMasterBridgeSession = bridgeFulfillment.confirm;
