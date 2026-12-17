import "server-only";
import { createHash, randomUUID } from "node:crypto";
import type { ReikiMasterAdmissionMethod } from "@/lib/reiki-master-admission";
import type Stripe from "stripe";
import { env, integrations } from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { PortalProvisioningResult } from "@/lib/portal-access";
import { isReikiMasterCheckoutApproved, REIKI_MASTER_COHORT_ID } from "@/lib/reiki-master-enrollment";
import { getVerifiedReikiMasterStripeLiveMode } from "@/lib/reiki-master-checkout-server";
import { reikiMasterCheckoutOrigin } from "@/lib/reiki-master-checkout";
import { configureReikiMasterInstallments, reikiMasterInstallmentQuote } from "@/lib/reiki-master-installments";
import { finalizeReikiMasterCheckoutHold } from "@/lib/reiki-master-admission-server";
import { sendReikiMasterEnrollmentEmail, REIKI_MASTER_MESSAGE_DELIVERY_APPROVED, type ReikiMasterEnrollmentEmailInput } from "@/lib/reiki-master-delivery";
import { getStripe } from "@/lib/stripe/server";
import { registerReikiMasterPaymentPlan } from "@/lib/reiki-master-payment-care-server";
import { isReikiMasterLocalTestApproved } from "@/lib/reiki-master-local-test";
import { retrieveReikiMasterBillingSchedule, type ReikiMasterBillingSchedule } from "@/lib/reiki-master-billing-schedule";
import type { ReikiMasterSelectedAgreement } from "@/lib/reiki-master-selected-agreement";

type FulfillmentClaim = {
  claimed: boolean;
  status?: string;
  lease_token?: string;
  enrollment?: Record<string, unknown>;
  bridge_requirement?: "needs_bridge" | "already_qualified";
  admission_method?: ReikiMasterAdmissionMethod;
  agreement_document?: string;
  agreement_version?: string;
  accepted_at?: string;
  agreement_full_name?: string;
  selected_agreement_document?: string | null;
  selected_agreement_hash?: string | null;
  payments_cents?: number[];
  total_tuition_cents?: number;
  electronic_delivery_consent?: ReikiMasterEnrollmentEmailInput["electronicConsent"];
};

type PaymentEvidence = { eventId: string; eventCreated: number; eventType: "checkout.session.completed" };
type Dependencies = {
  approved: () => boolean;
  expectedLiveMode: () => boolean | null;
  retrieveSession: (id: string) => Promise<Stripe.Checkout.Session>;
  configureInstallments: (session: Stripe.Checkout.Session) => Promise<unknown>;
  recordBillingSchedule?: (enrollmentId: string, evidence: ReikiMasterBillingSchedule) => Promise<ReikiMasterBillingSchedule>;
  finalize: (input: Record<string, unknown>) => Promise<Record<string, unknown>>;
  registerPaymentPlan: (input: { enrollmentId: string; subscriptionId: string; customerId: string; stripeLivemode: boolean }) => Promise<{ status: string }>;
  claim: (enrollmentId: string, sessionId: string) => Promise<FulfillmentClaim>;
  finish: (input: { enrollmentId: string; leaseToken: string; status: "completed" | "manual_review"; reason?: string }) => Promise<unknown>;
  provisionAccess: (email: string) => Promise<PortalProvisioningResult>;
  sendWelcome: (input: ReikiMasterEnrollmentEmailInput) => Promise<void>;
};

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Enrollment confirmation returned no record.");
  return value as Record<string, unknown>;
}

// This processor accepts evidence only from the signature-verified webhook.
// Public success/status views must read durable status rather than call it.
export function createReikiMasterFulfillmentProcessor(dependencies: Dependencies) {
  return async (sessionId: string, evidence: PaymentEvidence) => {
    if (!dependencies.approved()) return { status: "closed" } as const;
    if (!/^cs_[A-Za-z0-9_]+$/.test(sessionId) || !/^evt_[A-Za-z0-9_]+$/.test(evidence.eventId)
      || evidence.eventType !== "checkout.session.completed" || !Number.isSafeInteger(evidence.eventCreated) || evidence.eventCreated <= 0) throw new Error("Verified Checkout completion evidence is required.");
    const live = dependencies.expectedLiveMode();
    if (live === null) throw new Error("Stripe account mode has not been verified.");
    const session = await dependencies.retrieveSession(sessionId);
    const metadata = session.metadata ?? {};
    const email = session.customer_details?.email?.trim().toLowerCase();
    if (session.id !== sessionId || session.object !== "checkout.session" || session.status !== "complete" || session.payment_status !== "paid"
      || session.livemode !== live || session.currency !== "usd" || session.payment_method_types.length !== 1 || session.payment_method_types[0] !== "card"
      || metadata.purchaseType !== "reiki_master_program" || metadata.cohortId !== REIKI_MASTER_COHORT_ID || !email
      || session.client_reference_id !== metadata.eligibilityReviewId || !/^[0-9a-f-]{36}$/i.test(metadata.eligibilityReviewId ?? "")
      || !/^[0-9a-f-]{36}$/i.test(metadata.checkoutHoldId ?? "") || !/^[0-9a-f]{64}$/i.test(metadata.agreementHash ?? "") || !metadata.agreementVersion) throw new Error("The payment does not match an approved Master enrollment.");
    const quote = reikiMasterInstallmentQuote(session);
    const configuredSchedule = await dependencies.configureInstallments(session);
    const finalized = await dependencies.finalize({
      hold_id: metadata.checkoutHoldId, checkout_session_id: session.id, stripe_livemode: session.livemode,
      student_email: email, review_id: metadata.eligibilityReviewId, payment_option: quote.option,
      price_phase: quote.phase, total_tuition_cents: quote.totalCents, initial_paid_cents: quote.initialPaymentCents,
      agreement_version: metadata.agreementVersion, agreement_hash: metadata.agreementHash,
      ...(metadata.selectedAgreementHash ? { selected_agreement_hash: metadata.selectedAgreementHash } : {}),
      payment_confirmed_at: new Date(evidence.eventCreated * 1000).toISOString(),
    });
    if (finalized.outcome === "duplicate_student_review_required") return { status: "manual_review" } as const;
    const enrollment = record(finalized.enrollment);
    const enrollmentId = String(enrollment.id ?? "");
    if (!/^[0-9a-f-]{36}$/i.test(enrollmentId) || enrollment.student_email !== email || enrollment.checkout_session_id !== session.id) throw new Error("The recorded enrollment does not match this payment.");
    let billingSchedule: ReikiMasterBillingSchedule | undefined;
    if (quote.installmentCount > 1) {
      const subscriptionId = typeof session.subscription === "string" ? session.subscription : session.subscription?.id;
      const customerId = typeof session.customer === "string" ? session.customer : session.customer?.id;
      if (!subscriptionId || !customerId) throw new Error("The payment plan account cannot be verified.");
      const registration = await dependencies.registerPaymentPlan({ enrollmentId, subscriptionId, customerId, stripeLivemode: session.livemode });
      if (registration.status !== "registered") throw new Error("The payment plan care workflow is not ready.");
      if (metadata.selectedAgreementHash) {
        const evidence = configuredSchedule as ReikiMasterBillingSchedule | undefined;
        if (!evidence || evidence.schemaVersion !== 1 || evidence.checkoutSessionId !== session.id || !dependencies.recordBillingSchedule) throw new Error("The verified billing schedule must be retained before enrollment delivery.");
        billingSchedule = await dependencies.recordBillingSchedule(enrollmentId, evidence);
      }
    }
    const claim = await dependencies.claim(enrollmentId, session.id);
    if (!claim.claimed) return { status: claim.status === "completed" ? "already_completed" : claim.status === "manual_review" ? "manual_review" : "in_progress" } as const;
    if (!claim.lease_token || !["needs_bridge", "already_qualified"].includes(claim.bridge_requirement ?? "")
      || !claim.agreement_document || !claim.agreement_version || !claim.accepted_at) throw new Error("The retained agreement or fulfillment lease is incomplete.");
    const admissionMethod = claim.admission_method ?? "owner_review";
    if (!["owner_review", "certificate_self_enrollment"].includes(admissionMethod)) throw new Error("The enrollment route could not be verified.");
    const leaseToken = claim.lease_token;
    let emailStarted = false;
    try {
      if (metadata.selectedAgreementHash) {
        if (!/^[a-f0-9]{64}$/.test(metadata.selectedAgreementHash) || claim.selected_agreement_hash !== metadata.selectedAgreementHash || !claim.selected_agreement_document || createHash("sha256").update(claim.selected_agreement_document, "utf8").digest("hex") !== metadata.selectedAgreementHash || !claim.payments_cents || claim.payments_cents.some(cents => !Number.isSafeInteger(cents) || cents <= 0) || claim.total_tuition_cents !== enrollment.total_tuition_cents || claim.payments_cents.reduce((sum, cents) => sum + cents, 0) !== claim.total_tuition_cents || !claim.electronic_delivery_consent) throw new Error("The retained selected agreement is incomplete.");
        const retained = JSON.parse(claim.selected_agreement_document) as ReikiMasterSelectedAgreement;
        const consent = claim.electronic_delivery_consent;
        if (retained.selectedAgreementSchema !== 1 || retained.version !== claim.agreement_version || retained.baseAgreementHash !== metadata.agreementHash || retained.selectedEnrollment.student.email !== email || retained.selectedEnrollment.student.fullName !== claim.agreement_full_name || retained.selectedEnrollment.quote.option !== quote.option || retained.selectedEnrollment.quote.phase !== quote.phase || retained.selectedEnrollment.quote.totalCents !== claim.total_tuition_cents || JSON.stringify(retained.selectedEnrollment.quote.paymentsCents) !== JSON.stringify(claim.payments_cents) || retained.selectedEnrollment.quote.initialPaymentCents !== enrollment.initial_paid_cents || consent.version !== retained.selectedEnrollment.electronicDelivery.version || consent.pdfAccessConfirmed !== true || !Number.isFinite(Date.parse(consent.consentedAt)) || !Number.isFinite(Date.parse(consent.pdfRequestedAt)) || Date.parse(consent.consentedAt) !== Date.parse(claim.accepted_at!) || Date.parse(consent.pdfRequestedAt) > Date.parse(consent.consentedAt)) throw new Error("The selected agreement and electronic consent do not match this enrollment.");
      }
      const portalAccess = await dependencies.provisionAccess(email);
      const accountReady = portalAccess.accountSetup === "new_setup" ? Boolean(portalAccess.setupUrl)
        : portalAccess.accountSetup === "existing_login" && !portalAccess.setupUrl;
      if (portalAccess.status !== "provisioned" || !portalAccess.portalHref || !accountReady || portalAccess.accessSlug !== "reiki-master-mentorship") throw new Error("Secure Master account setup could not be prepared.");
      const bonusKind = String(enrollment.bonus_kind);
      if (!["none", "group_bridge", "private_30_minutes"].includes(bonusKind)) throw new Error("The enrollment bonus is invalid.");
      emailStarted = true;
      await dependencies.sendWelcome({
        email, name: claim.agreement_full_name, portalAccess, admissionMethod,
        bridgeRequirement: claim.bridge_requirement!, bonusKind: bonusKind as ReikiMasterEnrollmentEmailInput["bonusKind"],
        paymentOption: quote.option, totalTuitionCents: claim.total_tuition_cents ?? quote.totalCents, paymentScheduleCents: claim.payments_cents ?? quote.paymentsCents,
        agreementText: claim.selected_agreement_document ?? claim.agreement_document, agreementVersion: claim.agreement_version, agreementAcceptedAt: claim.accepted_at,
        electronicConsent: claim.electronic_delivery_consent ?? undefined, billingSchedule,
        idempotencyKey: `reiki-master-welcome-${enrollmentId}`,
      });
      await dependencies.finish({ enrollmentId, leaseToken, status: "completed" });
      return { status: "completed", enrollmentId } as const;
    } catch (error) {
      // An email may have reached its recipient even if the transport timed out.
      // Persist a manual-review state rather than automatically issuing another
      // setup link/email. This is also used if a post-send ledger write fails.
      try { await dependencies.finish({ enrollmentId, leaseToken, status: "manual_review", reason: emailStarted ? "delivery_outcome_requires_review" : "portal_setup_requires_review" }); } catch { /* keep lease for reconciliation */ }
      throw error;
    }
  };
}

async function provisionReikiMasterProgramPortalAccess(emailInput: string, accessSlug: "reiki-master-mentorship" | "reiki-master-bridge"): Promise<PortalProvisioningResult> {
  if (!integrations.supabase) throw new Error("Master portal storage is unavailable.");
  const email = emailInput.trim().toLowerCase();
  const supabase = createSupabaseAdminClient();
  const origin = reikiMasterCheckoutOrigin(env.siteUrl);
  const portalHref = `${origin}/library/${accessSlug === "reiki-master-mentorship" ? "reiki-master-program" : accessSlug}`;
  async function userExists() {
    for (let page = 1; page <= 100; page++) {
      const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 1000 });
      if (error) throw error;
      if (data.users.some((user) => user.email?.trim().toLowerCase() === email)) return true;
      if (data.users.length < 1000) return false;
    }
    throw new Error("Master account lookup requires review.");
  }
  let createdAccount = false;
  if (!(await userExists())) {
    const { error } = await supabase.auth.admin.createUser({ email, password: `Light-${randomUUID()}!`, email_confirm: true,
      user_metadata: { source: accessSlug === "reiki-master-bridge" ? "reiki_master_bridge" : "reiki_master_enrollment", accessSlug } });
    // Master and separately purchased Bridge fulfillment may run concurrently.
    // A verified matching account may therefore exist by the time create ends.
    if (error && !(await userExists())) throw error;
    createdAccount = !error;
  }
  const { data: existing, error: lookupError } = await supabase.from("member_access").select("id").eq("email", email).eq("offer_slug", accessSlug).maybeSingle<{ id: string }>();
  if (lookupError) throw lookupError;
  const result = existing?.id
    ? await supabase.from("member_access").update({ access_status: "active" }).eq("id", existing.id)
    : await supabase.from("member_access").insert({ email, offer_slug: accessSlug, access_status: "active" });
  if (result.error) throw result.error;
  // Existing students keep their current password. A concurrently created
  // account receives its setup link from the fulfillment that created it.
  if (!createdAccount) return { status: "provisioned", accessSlug, portalHref, loginEmail: email, accountSetup: "existing_login" };
  const { data, error } = await supabase.auth.admin.generateLink({ type: "recovery", email, options: { redirectTo: `${origin}/auth/callback?next=/create-password` } });
  if (error) throw error;
  const properties = data.properties as { hashed_token?: string; verification_type?: string } | undefined;
  if (!properties?.hashed_token || !properties.verification_type) throw new Error("Secure Master account setup is unavailable.");
  const setupUrl = new URL("/portal-setup", origin);
  setupUrl.searchParams.set("token", properties.hashed_token);
  setupUrl.searchParams.set("type", properties.verification_type);
  setupUrl.searchParams.set("next", "/create-password");
  return { status: "provisioned", accessSlug, portalHref, loginEmail: email, setupUrl: setupUrl.toString(), accountSetup: "new_setup" };
}

export async function provisionReikiMasterPortalAccess(email: string) {
  return await provisionReikiMasterProgramPortalAccess(email, "reiki-master-mentorship");
}

// Bridge education has its own entitlement and never grants Master access.
export async function provisionReikiMasterBridgePortalAccess(email: string) {
  return await provisionReikiMasterProgramPortalAccess(email, "reiki-master-bridge");
}

async function rpc(name: string, input: Record<string, unknown>) {
  if (!integrations.supabase) throw new Error("Master enrollment storage is unavailable.");
  const { data, error } = await createSupabaseAdminClient().rpc(name, { p_input: input });
  if (error) throw error;
  return record(data);
}

export function isReikiMasterFulfillmentApproved() {
  return Boolean(isReikiMasterCheckoutApproved() && (REIKI_MASTER_MESSAGE_DELIVERY_APPROVED || isReikiMasterLocalTestApproved()) && getVerifiedReikiMasterStripeLiveMode() !== null);
}

export const fulfillReikiMasterCheckout = createReikiMasterFulfillmentProcessor({
  approved: isReikiMasterFulfillmentApproved,
  expectedLiveMode: getVerifiedReikiMasterStripeLiveMode,
  async retrieveSession(id) { const stripe = await getStripe(); if (!stripe) throw new Error("Payments are unavailable."); return await stripe.checkout.sessions.retrieve(id); },
  async configureInstallments(session) { const stripe = await getStripe(); if (!stripe) throw new Error("Payments are unavailable."); await configureReikiMasterInstallments(session, stripe); return session.mode === "subscription" && session.metadata?.selectedAgreementHash ? await retrieveReikiMasterBillingSchedule(session, stripe) : undefined; },
  async recordBillingSchedule(enrollmentId, evidence) {
    const document = JSON.stringify(evidence);
    const retained = record(await rpc("record_reiki_master_billing_schedule", {
      enrollment_id: enrollmentId, checkout_session_id: evidence.checkoutSessionId, customer_id: evidence.customerId,
      subscription_id: evidence.subscriptionId, schedule_id: evidence.scheduleId, stripe_livemode: evidence.stripeLivemode,
      initial_paid_at: evidence.initialPaidAt, anchor_at: evidence.anchorAt,
      schedule_document: document, schedule_hash: createHash("sha256").update(document, "utf8").digest("hex"),
    }));
    if (typeof retained.schedule_document !== "string" || createHash("sha256").update(retained.schedule_document, "utf8").digest("hex") !== retained.schedule_hash) throw new Error("The retained billing schedule could not be verified.");
    const saved = JSON.parse(retained.schedule_document) as ReikiMasterBillingSchedule;
    if (saved.checkoutSessionId !== evidence.checkoutSessionId || saved.customerId !== evidence.customerId || saved.subscriptionId !== evidence.subscriptionId || saved.scheduleId !== evidence.scheduleId || saved.stripeLivemode !== evidence.stripeLivemode) throw new Error("The retained billing schedule identity does not match.");
    return saved;
  },
  finalize: finalizeReikiMasterCheckoutHold,
  registerPaymentPlan: registerReikiMasterPaymentPlan,
  async claim(enrollmentId, sessionId) { return await rpc("claim_reiki_master_fulfillment", { enrollment_id: enrollmentId, checkout_session_id: sessionId }) as FulfillmentClaim; },
  async finish(input) { return await rpc("finish_reiki_master_fulfillment", { enrollment_id: input.enrollmentId, lease_token: input.leaseToken, outcome: input.status, error_code: input.reason ?? null }); },
  provisionAccess: provisionReikiMasterPortalAccess,
  sendWelcome: sendReikiMasterEnrollmentEmail,
});
