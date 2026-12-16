export const REIKI_MASTER_QUESTIONS_TYPE = "reiki-master-eligibility-question";
export const REIKI_MASTER_QUESTIONS_CONSENT_VERSION = "2026-12-03";

export type ReikiMasterQuestionValues = {
  name: string;
  email: string;
  message: string;
  preferredContact: "email" | "phone" | "";
  phone: string;
  contactConsent: boolean;
};
export type ReikiMasterQuestionErrors = Partial<Record<keyof ReikiMasterQuestionValues, string>>;
export type ReikiMasterQuestionState = { status: "idle" | "error" | "saved"; message: string; errors: ReikiMasterQuestionErrors };
export const initialReikiMasterQuestionState: ReikiMasterQuestionState = { status: "idle", message: "", errors: {} };

export function parseReikiMasterQuestion(form: FormData) {
  const text = (key: string) => typeof form.get(key) === "string" ? String(form.get(key)).trim() : "";
  const preference = text("preferredContact");
  const values: ReikiMasterQuestionValues = {
    name: text("name"),
    email: text("email").toLowerCase(),
    message: text("message"),
    preferredContact: ["email", "phone"].includes(preference) ? preference as "email" | "phone" : "",
    // Do not retain an unnecessary phone number when email is preferred.
    phone: preference === "phone" ? text("phone") : "",
    contactConsent: form.get("contactConsent") === "yes",
  };
  const errors: ReikiMasterQuestionErrors = {};
  if (values.name.length < 2 || values.name.length > 120 || /[\r\n]/.test(values.name)) errors.name = "Please enter your name using 2 to 120 characters.";
  if (values.email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) errors.email = "Please enter a valid email address.";
  if (values.message.length < 10 || values.message.length > 4000) errors.message = "Please share your question using 10 to 4,000 characters.";
  if (!values.preferredContact) errors.preferredContact = "Choose email or phone for Kate's reply.";
  if (values.preferredContact === "phone" && (!/^[+\d().\s-]+$/.test(values.phone) || /[\r\n]/.test(values.phone) || values.phone.length > 40 || values.phone.replace(/\D/g, "").length < 7 || values.phone.replace(/\D/g, "").length > 15)) errors.phone = "Please enter a valid phone number, including your country or area code.";
  if (!values.contactConsent) errors.contactConsent = "Please confirm Kate may contact you about your question.";
  return { values, errors };
}
