"use server";

import { createHash } from "node:crypto";
import { integrations } from "@/lib/env";
import { sendInquiryForwardEmail } from "@/lib/email";
import { hasValidTurnstileToken, isLikelyAutomatedSubmission } from "@/lib/form-security";
import {
  parseReikiMasterInterest,
  getReikiMasterPlacementReview,
  REIKI_MASTER_CONTACT_CONSENT_VERSION,
  REIKI_MASTER_INTEREST_TYPE,
  type ReikiMasterInterestState,
} from "@/lib/reiki-master-interest";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getReikiMasterEnrollmentWindow } from "@/lib/reiki-master-program";
import { REIKI_MASTER_MESSAGE_DELIVERY_APPROVED, sendReikiMasterApplicationReceiptEmail } from "@/lib/reiki-master-delivery";
import { assertReikiMasterLocalTestRecipient, isReikiMasterLocalTestApproved } from "@/lib/reiki-master-local-test";

export async function submitReikiMasterInterest(
  _previous: ReikiMasterInterestState,
  formData: FormData,
): Promise<ReikiMasterInterestState> {
  if (getReikiMasterEnrollmentWindow() === "closed") {
    return { status: "error", message: "Applications for this cohort have closed. Please email Kate with questions about future programs.", errors: {} };
  }
  const { values, errors } = parseReikiMasterInterest(formData);
  if (Object.keys(errors).length > 0) {
    return { status: "error", message: "Please check the fields below and try again.", errors };
  }
  try { assertReikiMasterLocalTestRecipient(values.email); }
  catch { return { status: "error", message: "Your application has not been saved. Please contact Kate directly.", errors: {} }; }

  if (
    isLikelyAutomatedSubmission(formData) ||
    !(await hasValidTurnstileToken(formData, "reiki_master_interest"))
  ) {
    return {
      status: "error",
      message: "Your application has not been saved. Please wait a moment, complete the security check if shown and try again.",
      errors: {},
    };
  }

  if (!integrations.supabase) {
    return {
      status: "error",
      message: "We cannot save your application right now. Please email Kate using the link below.",
      errors: {},
    };
  }

  const message = [
    "Reiki Rising: Usui / Holy Fire® III Reiki Master Teacher Program application for review",
    "",
    "Current Reiki training and experience:",
    values.reikiTraining,
    "",
    "Holy Fire III Reiki Level I and II Placement history (applicant self-report, pending Kate's review):",
    `Self-report category: ${values.holyFirePlacements}`,
    values.holyFirePlacements ? getReikiMasterPlacementReview(values.holyFirePlacements) : "Not provided",
    "Kate will review Reiki training for Master eligibility and can discuss the optional Bridge Training. Bridge attendance is not a Master enrollment or certification requirement. No automatic eligibility decision has been made.",
    "",
    "Questions for Kate:",
    values.questions || "No questions provided",
    "",
    "Contact consent: Yes. Kate may contact me by email about this program.",
    `Consent version: ${REIKI_MASTER_CONTACT_CONSENT_VERSION}`,
    `Consent recorded at: ${new Date().toISOString()}`,
    "Founding Cohort Tuition and any optional, separately chosen Bridge Training remain subject to their own confirmed enrollment terms before payment.",
    "No general marketing subscription requested. This is an application for review, not admission or a place reservation.",
    "No payment has been collected. No first-three enrollment bonus is confirmed by this application.",
  ].join("\n");

  try {
    const supabase = createSupabaseAdminClient();
    const { error } = await supabase.from("contact_inquiries").insert({
      name: values.name,
      email: values.email,
      phone: null,
      inquiry_type: REIKI_MASTER_INTEREST_TYPE,
      message,
      source: "website",
      status: "new",
    });
    if (error) throw new Error("Interest storage failed");
  } catch {
    // Do not log personal information or forward an inquiry that was not saved.
    console.error("Reiki Master Teacher Program application could not be saved");
    return {
      status: "error",
      message: "Your application could not be saved. Please try again or email Kate using the link below.",
      errors: {},
    };
  }

  let forwardingDelayed = false;
  if (integrations.emailForwarding) {
    try {
      await sendInquiryForwardEmail({
        name: values.name,
        email: values.email,
        phone: null,
        inquiryType: REIKI_MASTER_INTEREST_TYPE,
        message,
      });
    } catch {
      console.error("Saved Reiki Master interest notification could not be delivered");
      forwardingDelayed = true;
    }
  }

  if ((REIKI_MASTER_MESSAGE_DELIVERY_APPROVED || isReikiMasterLocalTestApproved()) && integrations.emailDelivery) {
    try {
      const submissionKey = createHash("sha256").update(`${values.email}\0${String(formData.get("startedAt") ?? "")}`).digest("hex");
      await sendReikiMasterApplicationReceiptEmail({ email: values.email, name: values.name, idempotencyKey: `reiki-master-application-${submissionKey}` });
    } catch {
      // The durable application remains saved. Do not ask for another form
      // submission or automatically retry an ambiguous email outcome.
      console.error("Saved Reiki Master application receipt could not be delivered");
    }
  }

  if (forwardingDelayed) return {
    status: "saved",
    message: "Your application has been saved for Kate to review. The email notification was delayed, so please keep kate@bethelightness.com handy if you would like to follow up. You do not need to submit again. This does not reserve a place or confirm an enrollment bonus.",
    errors: {},
  };

  return {
    status: "saved",
    message: "Your application has been saved for Kate to review. She can follow up with you personally about your training, Founding Cohort Tuition and next steps. You do not need to submit again. This does not reserve a place or confirm an enrollment bonus.",
    errors: {},
  };
}
