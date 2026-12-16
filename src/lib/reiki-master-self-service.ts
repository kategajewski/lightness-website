import { isReikiMasterAdmissionApproved } from "@/lib/reiki-master-admission";
import { reikiMasterProgram } from "@/lib/reiki-master-program";
import { isReikiMasterLocalTestApproved } from "@/lib/reiki-master-local-test";

export const REIKI_MASTER_SELF_SERVICE_REVIEW = {
  certificateWorkflowApproved: false,
  eligibilityCriteriaApproved: false,
  privateStorageReady: false,
  selfEnrollmentEnabled: false,
} as const;

export const REIKI_MASTER_CERTIFICATE_BUCKET = "reiki-master-certificates";
export const REIKI_MASTER_CERTIFICATE_MAX_BYTES = 3 * 1024 * 1024;
export const REIKI_MASTER_CERTIFICATE_FORM_MAX_BYTES = REIKI_MASTER_CERTIFICATE_MAX_BYTES + 256 * 1024;

export function isReikiMasterSelfServiceApproved() {
  return isReikiMasterLocalTestApproved() || Boolean(isReikiMasterAdmissionApproved() && REIKI_MASTER_SELF_SERVICE_REVIEW.certificateWorkflowApproved &&
    REIKI_MASTER_SELF_SERVICE_REVIEW.eligibilityCriteriaApproved && REIKI_MASTER_SELF_SERVICE_REVIEW.privateStorageReady &&
    REIKI_MASTER_SELF_SERVICE_REVIEW.selfEnrollmentEnabled);
}

export type ReikiMasterSelfServiceDetails = {
  requestId: string;
  fullName: string;
  email: string;
  reikiLevel: "reiki_2" | "master";
  teacherLineage: string;
  reiki2CompletedDate: string;
  holyFirePlacements: "already_received" | "not_received";
};

export type ReikiMasterApplicationIssue = "application_unavailable" | "invitation_required" | "security_check" | "certificate_required" | "certificate_invalid" | "application_details" | "already_submitted" | "eligibility_review";

export function getReikiMasterReikiIICutoffDate() {
  const [year, month, day] = reikiMasterProgram.firstModuleDate.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1 - 6, day)).toISOString().slice(0, 10);
}

export function hasSixMonthsReikiIIPractice(completedDate: string) {
  return completedDate <= getReikiMasterReikiIICutoffDate();
}

export class ReikiMasterSelfServiceError extends Error {
  constructor(public readonly issue: ReikiMasterApplicationIssue) { super(issue); }
}

export function parseReikiMasterSelfServiceDetails(form: FormData, now = new Date()): ReikiMasterSelfServiceDetails {
  const text = (key: string) => String(form.get(key) ?? "").trim();
  const requestId = text("applicationRequestId");
  const fullName = text("fullName").replace(/\s+/g, " ");
  const email = text("email").toLowerCase();
  const reikiLevel = text("reikiLevel");
  const teacherLineage = text("teacherLineage");
  const reiki2CompletedDate = text("reiki2CompletedDate");
  const holyFirePlacements = text("holyFirePlacements");
  const date = new Date(`${reiki2CompletedDate}T12:00:00Z`);
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  if (!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(requestId) ||
    fullName.length < 2 || fullName.length > 120 || /[\r\n]/.test(text("fullName")) ||
    email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    !["reiki_2", "master"].includes(reikiLevel) || teacherLineage.length < 2 || teacherLineage.length > 2000 ||
    !/^\d{4}-\d{2}-\d{2}$/.test(reiki2CompletedDate) || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== reiki2CompletedDate ||
    reiki2CompletedDate < "1900-01-01" || reiki2CompletedDate > today ||
    !["already_received", "not_received"].includes(holyFirePlacements) ||
    form.get("contactConsent") !== "yes" || form.get("certificateAcknowledgment") !== "yes") throw new ReikiMasterSelfServiceError("application_details");
  return { requestId, fullName, email, reikiLevel: reikiLevel as ReikiMasterSelfServiceDetails["reikiLevel"], teacherLineage, reiki2CompletedDate, holyFirePlacements: holyFirePlacements as ReikiMasterSelfServiceDetails["holyFirePlacements"] };
}

export function inspectReikiMasterCertificate(bytes: Uint8Array, claimedType: string) {
  if (bytes.length < 8 || bytes.length > REIKI_MASTER_CERTIFICATE_MAX_BYTES) throw new ReikiMasterSelfServiceError("certificate_invalid");
  let contentType: "application/pdf" | "image/png" | "image/jpeg";
  let extension: "pdf" | "png" | "jpg";
  if (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46 && bytes[4] === 0x2d &&
    new TextDecoder().decode(bytes.slice(-2048)).includes("%%EOF")) { contentType = "application/pdf"; extension = "pdf"; }
  else if ([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((byte, i) => bytes[i] === byte)) { contentType = "image/png"; extension = "png"; }
  else if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) { contentType = "image/jpeg"; extension = "jpg"; }
  else throw new ReikiMasterSelfServiceError("certificate_invalid");
  if (claimedType !== contentType) throw new ReikiMasterSelfServiceError("certificate_invalid");
  return { contentType, extension };
}
