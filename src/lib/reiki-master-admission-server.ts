import "server-only";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { integrations } from "@/lib/env";
import { getCurrentUserWithAccess } from "@/lib/member-access";
import { isAdminEmail } from "@/lib/site";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { reikiMasterEnrollmentTerms } from "@/lib/reiki-master-enrollment-terms";
import { quoteReikiMasterTuition, REIKI_MASTER_COHORT_ID, type ReikiMasterBridgeRequirement, type ReikiMasterPaymentOption } from "@/lib/reiki-master-enrollment";
import { reikiMasterProgram } from "@/lib/reiki-master-program";
import type { ReikiMasterAgreementAddress } from "@/lib/reiki-master-selected-agreement";
import { hasAllReikiMasterAcknowledgments, isReikiMasterAdmissionApproved, isReikiMasterInvitationToken, type ReikiMasterAcknowledgments, type ReikiMasterAdmissionMethod, type ReikiMasterCheckoutHold, type ReikiMasterInvitation } from "@/lib/reiki-master-admission";

export function hashReikiMasterInvitationToken(token: string) {
  if (!isReikiMasterInvitationToken(token)) throw new Error("Invalid enrollment invitation");
  return createHash("sha256").update(token, "utf8").digest("hex");
}

export function getReikiMasterAgreementSnapshot() {
  const document = JSON.stringify(reikiMasterEnrollmentTerms);
  return {
    version: reikiMasterEnrollmentTerms.version,
    document,
    hash: createHash("sha256").update(document, "utf8").digest("hex"),
  };
}

type Rpc = (name: string, input: Record<string, unknown>) => Promise<unknown>;
type AdmissionDependencies = {
  approved: () => boolean;
  administrator: () => Promise<string>;
  rpc: Rpc;
  now: () => Date;
};

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Enrollment operation returned no record");
  return value as Record<string, unknown>;
}

function uuid(value: string) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) throw new Error("Invalid enrollment record");
  return value;
}

// Dependency injection is only for trusted server composition and isolated tests.
export function createReikiMasterAdmissionService(dependencies: AdmissionDependencies) {
  function requireApproved() {
    if (!dependencies.approved()) throw new Error("Master enrollment activation is pending review");
  }

  async function loadReikiMasterInvitation(token: string): Promise<ReikiMasterInvitation | null> {
    if (!dependencies.approved() || !isReikiMasterInvitationToken(token)) return null;
    const value = await dependencies.rpc("lookup_reiki_master_invitation", { token_hash: hashReikiMasterInvitationToken(token) });
    if (!value) return null;
    const row = record(value);
    if (row.decision !== "approved" || !["needs_bridge", "already_qualified"].includes(String(row.bridge_requirement)) ||
      typeof row.student_email !== "string" || typeof row.review_id !== "string" || typeof row.expires_at !== "string") return null;
    // Older owner-reviewed rows predate admission_method. Self-enrollment must
    // come from the durable private-certificate record enforced by the RPC.
    const method = row.admission_method ?? "owner_review";
    if (!["owner_review", "certificate_self_enrollment"].includes(String(method))) return null;
    const applicationId = typeof row.certificate_application_id === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(row.certificate_application_id) ? row.certificate_application_id : undefined;
    if (method === "certificate_self_enrollment" && !applicationId) return null;
    return {
      reviewId: row.review_id,
      email: row.student_email,
      name: typeof row.student_name === "string" ? row.student_name : undefined,
      bridgeRequirement: row.bridge_requirement as ReikiMasterBridgeRequirement,
      admissionMethod: method as ReikiMasterAdmissionMethod,
      certificateApplicationId: applicationId,
      expiresAt: row.expires_at,
      decision: "approved",
      alreadyEnrolled: row.already_enrolled === true,
    };
  }

  return {
    loadReikiMasterInvitation,
    async reviewReikiMasterApplicant(input: { email: string; studentKey: string; name?: string; bridgeRequirement: ReikiMasterBridgeRequirement; decision: "approved" | "declined" }) {
      requireApproved();
      const administrator = await dependencies.administrator();
      const email = input.email.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 ||
        !["needs_bridge", "already_qualified"].includes(input.bridgeRequirement) || !["approved", "declined"].includes(input.decision)) throw new Error("Invalid eligibility review");
      return record(await dependencies.rpc("review_reiki_master_application", {
        cohort_id: REIKI_MASTER_COHORT_ID, student_email: email, student_key: uuid(input.studentKey),
        student_name: input.name?.trim().slice(0, 120) ?? null, decision: input.decision,
        bridge_requirement: input.bridgeRequirement, reviewed_by: administrator,
      }));
    },
    async issueReikiMasterInvitation(reviewId: string) {
      requireApproved();
      const administrator = await dependencies.administrator();
      const token = randomBytes(32).toString("base64url");
      const expiresAt = new Date(Math.min(dependencies.now().getTime() + 7 * 86400_000, Date.parse(reikiMasterProgram.enrollmentEndsExclusive))).toISOString();
      const row = record(await dependencies.rpc("issue_reiki_master_invitation", {
        review_id: uuid(reviewId), token_hash: hashReikiMasterInvitationToken(token), expires_at: expiresAt, issued_by: administrator,
      }));
      // The raw token is returned once. It is never written to the ledger or logs.
      return { token, reviewId, expiresAt: String(row.expires_at), path: `/reiki-master-program/enroll/${token}` };
    },
    // Master enrollment depends on reviewed Reiki eligibility and accepted terms,
    // not on purchasing or completing the optional Bridge Training.
    async createReikiMasterCheckoutHold(input: { token: string; paymentOption: ReikiMasterPaymentOption; agreementVersion: string; agreementFullName: string; agreementAddress: ReikiMasterAgreementAddress; agreementDraftId: string; selectedAgreementHash: string; electronicDeliveryConsent: boolean; agreementPdfAccessConfirmed: boolean; quotedPricePhase: "early_bird" | "regular"; quotedTotalCents: number; acknowledgments: ReikiMasterAcknowledgments; stripeLivemode: boolean; requestId?: string }): Promise<ReikiMasterCheckoutHold> {
      requireApproved();
      const invitation = await loadReikiMasterInvitation(input.token);
      if (!invitation || invitation.alreadyEnrolled) throw new Error("A current approved enrollment invitation is required");
      if (!invitation.certificateApplicationId) throw new Error("Upload your Reiki II certificate before continuing to payment");
      if (!hasAllReikiMasterAcknowledgments(input.acknowledgments)) throw new Error("Please review and acknowledge every enrollment requirement");
      if (!["early_bird", "regular"].includes(input.quotedPricePhase) || !Number.isSafeInteger(input.quotedTotalCents) || input.quotedTotalCents <= 0) throw new Error("Review the displayed tuition before continuing");
      const fullName = input.agreementFullName.trim();
      if (fullName.length < 2 || fullName.length > 160) throw new Error("Please enter your full name for the enrollment agreement");
      if (!/^[a-f0-9]{64}$/.test(input.selectedAgreementHash) || !input.agreementAddress || !input.electronicDeliveryConsent || !input.agreementPdfAccessConfirmed) throw new Error("Prepare and open the selected agreement and confirm electronic delivery");
      uuid(input.agreementDraftId);
      const agreement = getReikiMasterAgreementSnapshot();
      if (input.agreementVersion !== agreement.version) throw new Error("The enrollment agreement changed. Please review the current version");
      const quote = quoteReikiMasterTuition(input.paymentOption, dependencies.now());
      return record(await dependencies.rpc("create_reiki_master_checkout_hold", {
        cohort_id: REIKI_MASTER_COHORT_ID, review_id: invitation.reviewId, invitation_token_hash: hashReikiMasterInvitationToken(input.token),
        request_id: uuid(input.requestId ?? randomUUID()), payment_option: quote.option, price_phase: quote.phase,
        total_tuition_cents: quote.totalCents, initial_paid_cents: quote.initialPaymentCents, stripe_livemode: input.stripeLivemode,
        agreement_version: agreement.version, agreement_hash: agreement.hash, agreement_document: agreement.document,
        agreement_full_name: fullName,
        agreement_draft_id: input.agreementDraftId, selected_agreement_hash: input.selectedAgreementHash,
        agreement_address: input.agreementAddress, electronic_delivery_consent: input.electronicDeliveryConsent === true,
        agreement_pdf_access_confirmed: input.agreementPdfAccessConfirmed === true,
        ack_price_phase: input.quotedPricePhase, ack_total_cents: input.quotedTotalCents,
        acknowledgments: input.acknowledgments,
      })) as unknown as ReikiMasterCheckoutHold;
    },
    async attachReikiMasterCheckoutSession(input: { holdId: string; checkoutSessionId: string; stripeLivemode: boolean; checkoutExpiresAt: string }) {
      requireApproved();
      return record(await dependencies.rpc("attach_reiki_master_checkout_session", {
        hold_id: uuid(input.holdId), checkout_session_id: input.checkoutSessionId, stripe_livemode: input.stripeLivemode, checkout_expires_at: input.checkoutExpiresAt,
      }));
    },
    async expireReikiMasterCheckoutHold(input: { holdId: string; checkoutSessionId?: string; stripeSessionExpired?: boolean; noCheckoutCreated?: boolean }) {
      requireApproved();
      return record(await dependencies.rpc("expire_reiki_master_checkout_hold", {
        hold_id: uuid(input.holdId), checkout_session_id: input.checkoutSessionId ?? null,
        stripe_session_expired: input.stripeSessionExpired === true, no_checkout_created: input.noCheckoutCreated === true,
      }));
    },
    async finalizeReikiMasterCheckoutHold(input: Record<string, unknown>) {
      requireApproved();
      // This function is for independently retrieved Stripe facts only. No public
      // request handler may pass through a browser's paid flag or timestamps.
      return record(await dependencies.rpc("finalize_reiki_master_checkout_hold", input));
    },
    async claimReikiMasterFulfillment(enrollmentId: string) {
      requireApproved();
      return record(await dependencies.rpc("claim_reiki_master_fulfillment", { enrollment_id: uuid(enrollmentId) }));
    },
    async finishReikiMasterFulfillment(input: { enrollmentId: string; leaseToken: string; outcome: "completed" | "retry" | "manual_review"; errorCode?: string }) {
      requireApproved();
      if (!["completed", "retry", "manual_review"].includes(input.outcome)) throw new Error("Invalid fulfillment outcome");
      return record(await dependencies.rpc("finish_reiki_master_fulfillment", {
        enrollment_id: uuid(input.enrollmentId), lease_token: uuid(input.leaseToken), outcome: input.outcome,
        error_code: input.errorCode?.slice(0, 100) ?? null,
      }));
    },
  };
}

async function requireAdministrator() {
  if (!integrations.supabase) throw new Error("Enrollment administration is unavailable");
  const { user } = await getCurrentUserWithAccess();
  if (!user?.email || !isAdminEmail(user.email)) throw new Error("Enrollment administrator access is required");
  return user.email.trim().toLowerCase();
}

const production = createReikiMasterAdmissionService({
  approved: isReikiMasterAdmissionApproved,
  administrator: requireAdministrator,
  now: () => new Date(),
  async rpc(name, input) {
    if (!integrations.supabase) throw new Error("Enrollment storage is unavailable");
    const { data, error } = await createSupabaseAdminClient().rpc(name, { p_input: input });
    if (error) throw error;
    return data;
  },
});

export const loadReikiMasterInvitation = production.loadReikiMasterInvitation;
export const reviewReikiMasterApplicant = production.reviewReikiMasterApplicant;
export const issueReikiMasterInvitation = production.issueReikiMasterInvitation;
export const createReikiMasterCheckoutHold = production.createReikiMasterCheckoutHold;
export const attachReikiMasterCheckoutSession = production.attachReikiMasterCheckoutSession;
export const expireReikiMasterCheckoutHold = production.expireReikiMasterCheckoutHold;
export const finalizeReikiMasterCheckoutHold = production.finalizeReikiMasterCheckoutHold;
export const claimReikiMasterFulfillment = production.claimReikiMasterFulfillment;
export const finishReikiMasterFulfillment = production.finishReikiMasterFulfillment;
