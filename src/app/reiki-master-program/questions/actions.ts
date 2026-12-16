"use server";

import { integrations } from "@/lib/env";
import { sendInquiryForwardEmail } from "@/lib/email";
import { hasValidTurnstileToken, isLikelyAutomatedSubmission } from "@/lib/form-security";
import { parseReikiMasterQuestion, REIKI_MASTER_QUESTIONS_CONSENT_VERSION, REIKI_MASTER_QUESTIONS_TYPE, type ReikiMasterQuestionState } from "@/lib/reiki-master-questions";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { assertReikiMasterLocalTestRecipient } from "@/lib/reiki-master-local-test";

export async function submitReikiMasterQuestion(_previous: ReikiMasterQuestionState, form: FormData): Promise<ReikiMasterQuestionState> {
  const { values, errors } = parseReikiMasterQuestion(form);
  if (Object.keys(errors).length) return { status: "error", message: "Please check the fields below and try again.", errors };
  try { assertReikiMasterLocalTestRecipient(values.email); }
  catch { return { status: "error", message: "Your message has not been saved. Please contact Kate directly.", errors: {} }; }
  if (isLikelyAutomatedSubmission(form) || !(await hasValidTurnstileToken(form, "reiki_master_question"))) return { status: "error", message: "Your message has not been saved. Please wait a moment, complete the security check if shown and try again.", errors: {} };
  if (!integrations.supabase) return { status: "error", message: "We cannot save your message right now. Please email Kate using the link below.", errors: {} };
  const message = [
    "Reiki Rising Master Teacher Program: eligibility question",
    "",
    "Question for Kate:", values.message, "",
    `Preferred contact: ${values.preferredContact === "phone" ? "Phone" : "Email"}`,
    values.preferredContact === "phone" ? `Phone for reply: ${values.phone}` : `Email for reply: ${values.email}`,
    "",
    `Contact consent: Yes. Kate may reply about this question using my preferred contact method (${values.preferredContact}).`,
    `Consent version: ${REIKI_MASTER_QUESTIONS_CONSENT_VERSION}`,
    `Consent recorded at: ${new Date().toISOString()}`,
    "No general marketing subscription requested. This is a question, not an enrollment application or qualification decision.",
    "No certificate was submitted through this form. No payment, place reservation, enrollment bonus or program access is created by this message.",
  ].join("\n");
  const payload = { name: values.name, email: values.email, phone: values.preferredContact === "phone" ? values.phone : null, inquiryType: REIKI_MASTER_QUESTIONS_TYPE, message };
  try {
    const { error } = await createSupabaseAdminClient().from("contact_inquiries").insert({ name: payload.name, email: payload.email, phone: payload.phone, inquiry_type: payload.inquiryType, message, source: "website", status: "new" });
    if (error) throw new Error("Question storage failed");
  } catch {
    console.error("Reiki Master question could not be saved");
    return { status: "error", message: "Your message could not be saved. Please try again or email Kate using the link below.", errors: {} };
  }
  let forwardingDelayed = false;
  if (integrations.emailForwarding) {
    try { await sendInquiryForwardEmail(payload); }
    catch { forwardingDelayed = true; console.error("Saved Reiki Master question notification could not be delivered"); }
  }
  const reply = values.preferredContact === "phone" ? "You selected phone for Kate's reply." : "You selected email for Kate's reply.";
  return { status: "saved", message: `Your question has been saved for Kate. ${reply} ${forwardingDelayed ? "The email notification was delayed. You can follow up at kate@bethelightness.com if needed." : "She can follow up with you personally about your training and next steps."} You do not need to submit again.`, errors: {} };
}
