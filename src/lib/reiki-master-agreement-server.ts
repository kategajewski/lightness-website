import "server-only";
import { createHash } from "node:crypto";
import { integrations } from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isReikiMasterAdmissionApproved, isReikiMasterInvitationToken, type ReikiMasterInvitation } from "@/lib/reiki-master-admission";
import { getReikiMasterAgreementSnapshot, loadReikiMasterInvitation } from "@/lib/reiki-master-admission-server";
import { quoteReikiMasterTuition, REIKI_MASTER_COHORT_ID, type ReikiMasterPaymentOption } from "@/lib/reiki-master-enrollment";
import { createReikiMasterSelectedAgreement, parseReikiMasterAgreementDetails, ReikiMasterAgreementValidationError, type ReikiMasterSelectedAgreement } from "@/lib/reiki-master-selected-agreement";
import { createReikiMasterAgreementPdf } from "@/lib/reiki-master-agreement-pdf";

export class ReikiMasterAgreementError extends Error {
  constructor(message: string, public readonly status = 409, public readonly fieldErrors?: Record<string, string>) { super(message); }
}

type Row = Record<string, unknown>;
type Dependencies = {
  approved: () => boolean;
  now: () => Date;
  loadInvitation: (token: string) => Promise<ReikiMasterInvitation | null>;
  rpc: (name: string, input: Row) => Promise<unknown>;
  renderPdf: typeof createReikiMasterAgreementPdf;
};
const digest = (document: string) => createHash("sha256").update(document, "utf8").digest("hex");
const isUuid = (value: string) => /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value);
function row(value: unknown): Row {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new ReikiMasterAgreementError("Prepare a fresh agreement before continuing.");
  return value as Row;
}
function selectedFromRow(value: Row) {
  if (typeof value.selected_agreement_document !== "string" || digest(value.selected_agreement_document) !== value.selected_agreement_hash) throw new ReikiMasterAgreementError("The agreement could not be verified. Prepare it again.");
  const selected = JSON.parse(value.selected_agreement_document) as ReikiMasterSelectedAgreement;
  if (selected.selectedAgreementSchema !== 1) throw new ReikiMasterAgreementError("Prepare the current agreement before continuing.");
  return selected;
}

export function createReikiMasterAgreementService(dependencies: Dependencies) {
  async function invitationFor(form: FormData) {
    if (!dependencies.approved()) throw new ReikiMasterAgreementError("Agreement preparation is not available yet.", 503);
    const token = String(form.get("invitationToken") ?? "").trim();
    if (!isReikiMasterInvitationToken(token)) throw new ReikiMasterAgreementError("Open your current enrollment invitation.", 400);
    const invitation = await dependencies.loadInvitation(token);
    if (!invitation || invitation.alreadyEnrolled || !invitation.certificateApplicationId) throw new ReikiMasterAgreementError("Open your current certificate-backed enrollment invitation.");
    return { invitation, tokenHash: digest(token) };
  }
  function response(value: Row) {
    const id = String(value.id ?? value.draft_id);
    if (!isUuid(id) || !Number.isFinite(Date.parse(String(value.expires_at))) || Date.parse(String(value.expires_at)) <= dependencies.now().getTime()) throw new ReikiMasterAgreementError("Prepare a fresh agreement before continuing.");
    return { id: String(value.id ?? value.draft_id), selectedAgreementHash: String(value.selected_agreement_hash), expiresAt: String(value.expires_at), selectedAgreement: selectedFromRow(value) };
  }
  return {
    async prepare(form: FormData) {
      const { invitation, tokenHash } = await invitationFor(form);
      let details: ReturnType<typeof parseReikiMasterAgreementDetails>;
      try { details = parseReikiMasterAgreementDetails(form); }
      catch (error) {
        if (error instanceof ReikiMasterAgreementValidationError) throw new ReikiMasterAgreementError("Check the highlighted agreement details.", 400, error.fieldErrors);
        throw error;
      }
      const option = String(form.get("paymentOption") ?? "") as ReikiMasterPaymentOption;
      if (!["full", "plan-4", "plan-6", "plan-8"].includes(option)) throw new ReikiMasterAgreementError("Choose a tuition option.", 400);
      const requestId = String(form.get("requestId") ?? "");
      if (!isUuid(requestId)) throw new ReikiMasterAgreementError("Refresh the page before preparing your agreement.", 400);
      const now = dependencies.now();
      const quote = quoteReikiMasterTuition(option, now);
      const base = getReikiMasterAgreementSnapshot();
      if (form.get("agreementVersion") !== base.version || form.get("quotedPricePhase") !== quote.phase || String(form.get("quotedTotalCents")) !== String(quote.totalCents)) throw new ReikiMasterAgreementError("Tuition or the agreement changed. Review the current selection.");
      const binding = { review_id: invitation.reviewId, invitation_token_hash: tokenHash };
      const existing = await dependencies.rpc("load_reiki_master_agreement_draft", { ...binding, request_id: requestId });
      if (existing) {
        const old = row(existing); const selected = selectedFromRow(old);
        if (selected.baseAgreementHash !== base.hash || selected.version !== base.version || selected.selectedEnrollment.student.fullName !== details.fullName || JSON.stringify(selected.selectedEnrollment.student.address) !== JSON.stringify(details.address) || selected.selectedEnrollment.quote.option !== option || selected.selectedEnrollment.quote.phase !== quote.phase || selected.selectedEnrollment.quote.totalCents !== quote.totalCents) throw new ReikiMasterAgreementError("Your details changed. Prepare a new agreement.");
        return response(old);
      }
      const expiresAt = new Date(Math.min(now.getTime() + 15 * 60000, Date.parse(invitation.expiresAt))).toISOString();
      const selected = createReikiMasterSelectedAgreement({ baseAgreement: base, student: { fullName: details.fullName, email: invitation.email, address: details.address }, paymentOption: option, phase: quote.phase, preparedAt: now.toISOString(), expiresAt });
      const document = JSON.stringify(selected);
      const saved = row(await dependencies.rpc("prepare_reiki_master_agreement_draft", {
        ...binding, cohort_id: REIKI_MASTER_COHORT_ID, request_id: requestId,
        base_agreement_version: base.version, base_agreement_hash: base.hash, base_agreement_document: base.document,
        selected_agreement_document: document, selected_agreement_hash: digest(document),
        student_full_name: details.fullName, student_address: details.address,
        payment_option: quote.option, price_phase: quote.phase, total_tuition_cents: quote.totalCents,
        prepared_at: now.toISOString(), expires_at: expiresAt,
      }));
      return response(saved);
    },
    async pdf(form: FormData) {
      const { invitation, tokenHash } = await invitationFor(form);
      const draftId = String(form.get("agreementDraftId") ?? "");
      const selectedHash = String(form.get("selectedAgreementHash") ?? "");
      if (!isUuid(draftId) || !/^[a-f0-9]{64}$/.test(selectedHash)) throw new ReikiMasterAgreementError("Prepare an agreement before opening its PDF.", 400);
      const binding = { agreement_draft_id: draftId, review_id: invitation.reviewId, invitation_token_hash: tokenHash, selected_agreement_hash: selectedHash };
      const retained = row(await dependencies.rpc("load_reiki_master_agreement_draft", binding));
      const selected = selectedFromRow(retained);
      const pdf = await dependencies.renderPdf({ document: String(retained.selected_agreement_document), version: selected.version, stage: "prepared" });
      // Delivery evidence only. The student's separate acknowledgment records
      // their ability to open/save the PDF; this never asserts human reading.
      await dependencies.rpc("mark_reiki_master_agreement_pdf_requested", binding);
      return pdf;
    },
  };
}

export function isReikiMasterAgreementConfigured() { return Boolean(integrations.supabase && isReikiMasterAdmissionApproved()); }
const production = createReikiMasterAgreementService({
  approved: isReikiMasterAgreementConfigured, now: () => new Date(), loadInvitation: loadReikiMasterInvitation, renderPdf: createReikiMasterAgreementPdf,
  async rpc(name, input) {
    const { data, error } = await createSupabaseAdminClient().rpc(name, { p_input: input });
    if (error) throw new ReikiMasterAgreementError("Your agreement needs to be prepared again. Please review your details.");
    return data;
  },
});
export const prepareReikiMasterAgreement = production.prepare;
export const loadReikiMasterAgreementPdf = production.pdf;
