import "server-only";
import { createHash, createHmac, randomUUID } from "node:crypto";
import { integrations } from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { REIKI_MASTER_COHORT_ID } from "@/lib/reiki-master-enrollment";
import { reikiMasterProgram } from "@/lib/reiki-master-program";
import { hashReikiMasterInvitationToken } from "@/lib/reiki-master-admission-server";
import { hasSixMonthsReikiIIPractice, inspectReikiMasterCertificate, isReikiMasterSelfServiceApproved, parseReikiMasterSelfServiceDetails, REIKI_MASTER_CERTIFICATE_BUCKET, REIKI_MASTER_CERTIFICATE_MAX_BYTES, ReikiMasterSelfServiceError, type ReikiMasterSelfServiceDetails } from "@/lib/reiki-master-self-service";
import { assertReikiMasterLocalTestRecipient } from "@/lib/reiki-master-local-test";

type SavedApplication = { application_id: string; review_id: string; invitation_expires_at: string; admission_method: "owner_review" | "certificate_self_enrollment"; certificate_storage_key: string };
type Dependencies = {
  approved: () => boolean;
  now: () => Date;
  invitationToken: (requestId: string) => string;
  isReikiRisingStudent: (email: string) => Promise<boolean>;
  upload: (input: { key: string; bytes: Uint8Array; contentType: string }) => Promise<{ path: string }>;
  submit: (input: Record<string, unknown>) => Promise<SavedApplication>;
  removeUnusedUpload: (key: string) => Promise<void>;
};

// HMAC gives a retry the same high-entropy link without storing the raw token.
// Changing the dedicated secret does not revoke or replace a prior invitation.
export function deriveReikiMasterSelfServiceToken(requestId: string, secret: string) {
  if (secret.length < 32 || !/^[a-f0-9-]{36}$/i.test(requestId)) throw new ReikiMasterSelfServiceError("application_unavailable");
  return createHmac("sha256", secret).update(`reiki-master-certificate-self-enrollment:v1:${requestId}`).digest("base64url");
}

export function createReikiMasterSelfServiceProcessor(dependencies: Dependencies) {
  return async (form: FormData) => {
    if (!dependencies.approved()) throw new ReikiMasterSelfServiceError("application_unavailable");
    const details: ReikiMasterSelfServiceDetails = parseReikiMasterSelfServiceDetails(form, dependencies.now());
    assertReikiMasterLocalTestRecipient(details.email);
    if (!hasSixMonthsReikiIIPractice(details.reiki2CompletedDate) && !(await dependencies.isReikiRisingStudent(details.email))) throw new ReikiMasterSelfServiceError("eligibility_review");
    const file = form.get("certificate");
    if (!file || typeof file === "string" || typeof file.arrayBuffer !== "function" || !file.size) throw new ReikiMasterSelfServiceError("certificate_required");
    if (file.size > REIKI_MASTER_CERTIFICATE_MAX_BYTES) throw new ReikiMasterSelfServiceError("certificate_invalid");
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (bytes.length !== file.size) throw new ReikiMasterSelfServiceError("certificate_invalid");
    const inspected = inspectReikiMasterCertificate(bytes, file.type);
    const certificateHash = createHash("sha256").update(bytes).digest("hex");
    const inputHash = createHash("sha256").update(JSON.stringify({ ...details, certificateHash })).digest("hex");
    const token = dependencies.invitationToken(details.requestId);
    const applicationId = randomUUID();
    const key = `${REIKI_MASTER_COHORT_ID}/${applicationId}/${randomUUID()}.${inspected.extension}`;
    const uploaded = await dependencies.upload({ key, bytes, contentType: inspected.contentType });
    if (uploaded.path !== key) throw new ReikiMasterSelfServiceError("application_unavailable");
    // A transport failure can happen after commit. Preserve the private file
    // rather than delete certificate evidence whose outcome is uncertain.
    let saved: SavedApplication;
    try { saved = await dependencies.submit({
      cohort_id: REIKI_MASTER_COHORT_ID, application_id: applicationId, request_id: details.requestId, student_email: details.email, student_name: details.fullName,
      reiki_level: details.reikiLevel, teacher_lineage: details.teacherLineage, reiki2_completed_date: details.reiki2CompletedDate,
      holy_fire_placements: details.holyFirePlacements, contact_consent: true, certificate_acknowledgment: true,
      certificate_bucket: REIKI_MASTER_CERTIFICATE_BUCKET, certificate_storage_key: key, certificate_mime_type: inspected.contentType,
      certificate_size_bytes: bytes.length, certificate_sha256: certificateHash, input_hash: inputHash,
      invitation_token_hash: hashReikiMasterInvitationToken(token),
      invitation_expires_at: new Date(Math.min(dependencies.now().getTime() + 7 * 86400_000, Date.parse(reikiMasterProgram.enrollmentEndsExclusive))).toISOString(),
    }); } catch (error) {
      // These issues are emitted only after a known transaction rollback. A
      // timeout or unknown transport error must retain potentially committed
      // certificate evidence until its outcome is reconciled.
      if (error instanceof ReikiMasterSelfServiceError && ["already_submitted", "eligibility_review", "application_details"].includes(error.issue)) await dependencies.removeUnusedUpload(key).catch(() => undefined);
      throw error;
    }
    if (!/^[a-f0-9-]{36}$/i.test(saved.application_id || "") || !/^[a-f0-9-]{36}$/i.test(saved.review_id || "") ||
      !["owner_review", "certificate_self_enrollment"].includes(saved.admission_method) ||
      !saved.certificate_storage_key?.startsWith(`${REIKI_MASTER_COHORT_ID}/${saved.application_id}/`) ||
      !Number.isFinite(Date.parse(saved.invitation_expires_at)) || Date.parse(saved.invitation_expires_at) <= dependencies.now().getTime()) throw new ReikiMasterSelfServiceError("application_unavailable");
    // The RPC explicitly identifies the retained file on an idempotent retry.
    // Only this newly uploaded, known-unused object can be removed safely.
    if (saved.certificate_storage_key !== key) await dependencies.removeUnusedUpload(key).catch(() => undefined);
    return { status: "ready" as const, applicationId: saved.application_id, path: `/reiki-master-program/enroll/${token}`, admissionMethod: saved.admission_method };
  };
}

export function isReikiMasterSelfServiceConfigured() {
  return Boolean(isReikiMasterSelfServiceApproved() && integrations.supabase && integrations.turnstile &&
    (process.env.REIKI_MASTER_SELF_ENROLLMENT_TOKEN_SECRET?.trim().length ?? 0) >= 32);
}

const production = createReikiMasterSelfServiceProcessor({
  approved: isReikiMasterSelfServiceConfigured,
  now: () => new Date(),
  invitationToken: (id) => deriveReikiMasterSelfServiceToken(id, process.env.REIKI_MASTER_SELF_ENROLLMENT_TOKEN_SECRET?.trim() || ""),
  async isReikiRisingStudent(email) {
    const { data, error } = await createSupabaseAdminClient().from("member_access").select("offer_slug").eq("email", email).eq("access_status", "active").in("offer_slug", ["reiki-rising", "reiki-rising-fall-2026"]).limit(1);
    return !error && Boolean(data?.length);
  },
  async upload({ key, bytes, contentType }) {
    const { data, error } = await createSupabaseAdminClient().storage.from(REIKI_MASTER_CERTIFICATE_BUCKET).upload(key, bytes, { contentType, upsert: false });
    if (error || !data?.path) throw new ReikiMasterSelfServiceError("application_unavailable");
    return data;
  },
  async submit(input) {
    const { data, error } = await createSupabaseAdminClient().rpc("submit_reiki_master_certificate_application", { p_input: input });
    if (error) {
      if (error.code === "P0001" && /Eligibility requires a personal review/i.test(error.message)) throw new ReikiMasterSelfServiceError("eligibility_review");
      if (error.code === "23505" || (error.code === "P0001" && /existing|already|identity|retry|submission/i.test(error.message))) throw new ReikiMasterSelfServiceError("already_submitted");
      throw new ReikiMasterSelfServiceError("application_unavailable");
    }
    return data as SavedApplication;
  },
  async removeUnusedUpload(key) {
    const { error } = await createSupabaseAdminClient().storage.from(REIKI_MASTER_CERTIFICATE_BUCKET).remove([key]);
    if (error) throw error;
  },
});

export const submitReikiMasterCertificateApplication = production;
