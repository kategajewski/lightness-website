"use server";

import { randomUUID } from "node:crypto";
import { env, integrations } from "@/lib/env";
import { getCurrentUserWithAccess } from "@/lib/member-access";
import { isAdminEmail } from "@/lib/site";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isReikiMasterAdmissionApproved } from "@/lib/reiki-master-admission";
import { hashReikiMasterInvitationToken, issueReikiMasterInvitation, loadReikiMasterInvitation, reviewReikiMasterApplicant } from "@/lib/reiki-master-admission-server";
import { REIKI_MASTER_COHORT_ID } from "@/lib/reiki-master-enrollment";
import { REIKI_MASTER_INTEREST_TYPE } from "@/lib/reiki-master-interest";
import { createReikiMasterMessage } from "@/lib/reiki-master-messages";
import { REIKI_MASTER_MESSAGE_DELIVERY_APPROVED, sendReikiMasterInvitationEmail } from "@/lib/reiki-master-delivery";
import { assertReikiMasterLocalTestRecipient, isReikiMasterLocalTestApproved } from "@/lib/reiki-master-local-test";

export type MasterAdminState = { status: "idle" | "error" | "ready"; message: string; applicationId?: string; invitationPath?: string; invitationText?: string };

export type MasterExistingLinkState = { status: "idle" | "error" | "ready"; message: string; reviewId?: string; path?: string; text?: string; kind?: "enrollment" | "bridge" };

// Reissuing a time-limited link never changes an existing eligibility decision,
// identity, enrollment or bonus. Optional Bridge Training can be chosen after the
// student's original seven-day Master invitation has expired.
export async function prepareExistingMasterLink(_previous: MasterExistingLinkState, form: FormData): Promise<MasterExistingLinkState> {
  if (!isReikiMasterAdmissionApproved()) return { status: "error", message: "Personal links are awaiting final enrollment approval. Nothing was saved or sent." };
  if (!integrations.supabase) return { status: "error", message: "Enrollment storage is unavailable. Nothing was saved or sent." };
  const { user } = await getCurrentUserWithAccess();
  if (!user?.email || !isAdminEmail(user.email)) return { status: "error", message: "Please sign in with your administrator account." };
  try { assertReikiMasterLocalTestRecipient(user.email); }
  catch { return { status: "error", message: "Personal links are unavailable for this account. Nothing was saved or sent." }; }
  const reviewId = String(form.get("existingReviewId") ?? "").trim();
  if (!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(reviewId)) return { status: "error", message: "Choose an existing reviewed student." };
  try {
    const db = createSupabaseAdminClient();
    const { data: review, error } = await db.from("reiki_master_enrollment_reviews").select("id,student_key,student_name,student_email,decision,bridge_requirement").eq("id", reviewId).eq("cohort_id", REIKI_MASTER_COHORT_ID).maybeSingle();
    if (error || !review?.student_key || review.decision !== "approved" || !["needs_bridge", "already_qualified"].includes(String(review.bridge_requirement))) return { status: "error", reviewId, message: "This record does not contain a current approved eligibility decision. Review the student's existing record before preparing a link." };
    assertReikiMasterLocalTestRecipient(String(review.student_email));
    const { data: enrollment, error: enrollmentError } = await db.from("reiki_master_enrollments").select("id").eq("cohort_id", REIKI_MASTER_COHORT_ID).eq("student_key", review.student_key).maybeSingle();
    if (enrollmentError) throw enrollmentError;
    if (enrollment && review.bridge_requirement === "already_qualified") return { status: "ready", reviewId, message: "This student is enrolled and their Holy Fire III Level I & II Placements are recorded. Bridge Training is optional. No new enrollment invitation is needed." };
    const issued = await issueReikiMasterInvitation(reviewId);
    const invitation = await loadReikiMasterInvitation(issued.token);
    if (!invitation || invitation.reviewId !== reviewId || invitation.email !== review.student_email || invitation.bridgeRequirement !== review.bridge_requirement || invitation.alreadyEnrolled !== Boolean(enrollment)) throw new Error("Reissued link does not match the reviewed student");
    const kind = invitation.alreadyEnrolled ? "bridge" : "enrollment";
    const path = kind === "bridge" ? `/reiki-master-program/bridge/${issued.token}` : issued.path;
    const url = `${new URL(env.siteUrl).origin}${path}`;
    const name = String(review.student_name || "there").replace(/[\r\n\t]+/g, " ").trim().slice(0, 80);
    const expires = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", month: "long", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" }).format(new Date(issued.expiresAt));
    const text = kind === "bridge"
      ? `Your optional Reiki Rising Bridge Training\n\nHi ${name},\n\nYour Master Program enrollment is already recorded. Bridge Training is optional and is not required for Master Program enrollment or certification. If you would like to explore it, here is a fresh personal link to review the Holy Fire III Bridge Training options available to you:\n${url}\n\nThe link expires ${expires}. If you choose the Bridge Training, complete that training and its Level I & II Placements by January 25, 2027. The live group option closes January 19 at 5 PM ET. Private or recorded options require the arrangements we have reviewed together.\n\nAny separately purchased Bridge Training has its own agreement and independent refund eligibility. This link does not change your Master enrollment or confirm Placement completion. If a group Bridge bonus is already confirmed in your enrollment, your personal page will show it.\n\nReply if you would like to discuss whether the optional Bridge Training is right for you.\n\nWith love,\nKate\nThe Lightness of Being\nkate@bethelightness.com`
      : (() => { const message = createReikiMasterMessage("invitation", { name: review.student_name || undefined, invitationUrl: url, bridgeRequirement: review.bridge_requirement as "needs_bridge" | "already_qualified" }); return `${message.subject}\n\n${message.text}\n\nYour personal link expires ${expires}.`; })();
    return { status: "ready", reviewId, kind, path, text, message: `The fresh ${kind === "bridge" ? "optional Bridge" : "enrollment"} link is ready for review. No email was sent. Earlier personal links for this record have been replaced. The student's eligibility and enrollment are unchanged.` };
  } catch {
    return { status: "error", reviewId, message: "The personal link could not be prepared. Check the existing student record and enrollment setup before trying again. No email was sent." };
  }
}

export async function prepareMasterInvitation(_previous: MasterAdminState, form: FormData): Promise<MasterAdminState> {
  if (!isReikiMasterAdmissionApproved()) return { status: "error", message: "Enrollment review and invitations are awaiting final approval. Nothing was saved or sent." };
  if (!integrations.supabase) return { status: "error", message: "Enrollment storage is unavailable. Nothing was saved or sent." };
  const { user } = await getCurrentUserWithAccess();
  if (!user?.email || !isAdminEmail(user.email)) return { status: "error", message: "Please sign in with your administrator account." };
  try { assertReikiMasterLocalTestRecipient(user.email); }
  catch { return { status: "error", message: "Enrollment review is unavailable for this account. Nothing was saved or sent." }; }
  if (form.get("intent") === "send_invitation") {
    if (!(REIKI_MASTER_MESSAGE_DELIVERY_APPROVED || isReikiMasterLocalTestApproved())) return { status: "error", message: "Invitation messages are still awaiting wording approval. No email was sent." };
    try {
      const token = String(form.get("preparedToken") ?? "");
      const invitation = await loadReikiMasterInvitation(token);
      if (!invitation || invitation.alreadyEnrolled) return { status: "error", message: "This invitation is unavailable or enrollment is already recorded. Review the student record before sending another message." };
      await sendReikiMasterInvitationEmail({ email: invitation.email, name: invitation.name, bridgeRequirement: invitation.bridgeRequirement, invitationUrl: `${new URL(env.siteUrl).origin}/reiki-master-program/enroll/${token}`, idempotencyKey: `reiki-master-invitation-${hashReikiMasterInvitationToken(token)}` });
      return { status: "ready", message: "The personal invitation has been sent to the reviewed student's email. It does not reserve a seat or confirm a bonus." };
    } catch {
      return { status: "error", message: "The invitation's delivery could not be confirmed. It may have reached the student. Check delivery records before sending or preparing another invitation." };
    }
  }
  const applicationId = String(form.get("applicationId") ?? "").trim();
  const bridgeRequirement = String(form.get("bridgeRequirement") ?? "");
  if (!applicationId || applicationId.length > 100 || !["needs_bridge", "already_qualified"].includes(bridgeRequirement) || form.get("reviewConfirmed") !== "yes") return { status: "error", message: "Choose an application, record its Holy Fire Placement history and acknowledge your personal review." };
  try {
    const db = createSupabaseAdminClient();
    const { data: application, error: applicationError } = await db.from("contact_inquiries").select("id,name,email").eq("id", applicationId).eq("inquiry_type", REIKI_MASTER_INTEREST_TYPE).maybeSingle();
    if (applicationError || !application?.email) throw new Error("Application not found");
    const email = String(application.email).trim().toLowerCase();
    assertReikiMasterLocalTestRecipient(email);
    const { data: existing, error: existingError } = await db.from("reiki_master_enrollment_reviews").select("id,student_key").eq("cohort_id", REIKI_MASTER_COHORT_ID).eq("student_email", email).maybeSingle();
    if (existingError) throw existingError;
    let studentKey = existing?.student_key as string | undefined;
    const linkedReviewId = String(form.get("linkedReviewId") ?? "").trim();
    if (linkedReviewId) {
      const { data: linked, error: linkedError } = await db.from("reiki_master_enrollment_reviews").select("student_key,student_email").eq("id", linkedReviewId).eq("cohort_id", REIKI_MASTER_COHORT_ID).maybeSingle();
      if (linkedError || !linked?.student_key) throw new Error("The existing student could not be matched");
      if (String(linked.student_email).trim().toLowerCase() !== email) return { status: "error", message: "This student already has a reviewed record under another email. Reconcile their existing invitations, enrollment and account email before preparing another invitation. Nothing was saved or sent." };
      if (studentKey && studentKey !== linked.student_key) return { status: "error", message: "This email already has a different reviewed identity. Review the existing student record before creating another invitation." };
      studentKey = linked.student_key;
    }
    const review = await reviewReikiMasterApplicant({ email, studentKey: studentKey || randomUUID(), name: String(application.name || ""), bridgeRequirement: bridgeRequirement as "needs_bridge" | "already_qualified", decision: "approved" });
    const invitation = await issueReikiMasterInvitation(String(review.id));
    const origin = new URL(env.siteUrl).origin;
    const message = createReikiMasterMessage("invitation", { name: String(application.name || ""), invitationUrl: `${origin}${invitation.path}`, bridgeRequirement: bridgeRequirement as "needs_bridge" | "already_qualified" });
    return { status: "ready", applicationId, message: "The reviewed invitation is ready. No email was sent and no seat has been reserved.", invitationPath: invitation.path, invitationText: `${message.subject}\n\n${message.text}` };
  } catch {
    return { status: "error", message: "The invitation could not be prepared. Check the application and enrollment setup before trying again. No email was sent." };
  }
}
