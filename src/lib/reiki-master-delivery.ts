import "server-only";
import { sendWebsiteEmail } from "@/lib/email";
import { env, integrations } from "@/lib/env";
import type { ReikiMasterAdmissionMethod } from "@/lib/reiki-master-admission";
import type { PortalProvisioningResult } from "@/lib/portal-access";
import { createReikiMasterMessage } from "@/lib/reiki-master-messages";
import { renderReikiMasterEmailHtml } from "@/lib/reiki-master-email-template";
import { createReikiMasterAgreementPdf } from "@/lib/reiki-master-agreement-pdf";
import { assertReikiMasterLocalTestRecipient, isReikiMasterLocalTestApproved } from "@/lib/reiki-master-local-test";
import { createReikiMasterBillingScheduleDocument, type ReikiMasterBillingSchedule } from "@/lib/reiki-master-billing-schedule";

// Kate requested a visual and wording review before any messages are sent.
export const REIKI_MASTER_MESSAGE_DELIVERY_APPROVED = true;

function requireMasterDeliveryApproval(email: string) {
  if (!(REIKI_MASTER_MESSAGE_DELIVERY_APPROVED || isReikiMasterLocalTestApproved())) throw new Error("Master message delivery awaits Kate's review");
  assertReikiMasterLocalTestRecipient(email);
}

export type ReikiMasterEnrollmentEmailInput = {
  email: string;
  name?: string;
  admissionMethod?: ReikiMasterAdmissionMethod;
  portalAccess?: PortalProvisioningResult;
  bridgeRequirement: "needs_bridge" | "already_qualified";
  bonusKind: "none" | "group_bridge" | "private_30_minutes";
  paymentOption?: string;
  totalTuitionCents?: number;
  paymentScheduleCents?: readonly number[];
  agreementText?: string;
  agreementVersion?: string;
  agreementAcceptedAt?: string;
  electronicConsent?: { version: string; consentedAt: string; pdfRequestedAt: string; pdfAccessConfirmed: true };
  billingSchedule?: ReikiMasterBillingSchedule;
  idempotencyKey?: string;
};

export function reikiMasterPortalEmailAccess(access: PortalProvisioningResult | undefined) {
  if (access?.status !== "provisioned" || !access.portalHref) throw new Error("Student account access is incomplete");
  if (access.accountSetup === "new_setup" && access.setupUrl) return { portalUrl: access.setupUrl, accountSetup: access.accountSetup, actionLabel: "Create my password" };
  if (access.accountSetup === "existing_login" && !access.setupUrl) return { portalUrl: access.portalHref, accountSetup: access.accountSetup, actionLabel: "Open my student account" };
  throw new Error("Student account setup could not be verified");
}

export async function sendReikiMasterEnrollmentEmail(input: ReikiMasterEnrollmentEmailInput): Promise<void> {
  requireMasterDeliveryApproval(input.email);
  if (!integrations.emailDelivery) throw new Error("Master email delivery is not configured");
  const base = env.siteUrl.replace(/\/$/, "");
  const { portalUrl, accountSetup, actionLabel } = reikiMasterPortalEmailAccess(input.portalAccess);
  const agreementPdf = input.agreementText && input.agreementVersion ? await createReikiMasterAgreementPdf({ document: input.agreementText, version: input.agreementVersion, acceptedAt: input.agreementAcceptedAt, name: input.name, totalTuitionCents: input.totalTuitionCents, paymentsCents: input.paymentScheduleCents, ...(input.agreementAcceptedAt ? { stage: "accepted" as const } : {}), electronicConsent: input.electronicConsent }) : undefined;
  const billingPdf = input.billingSchedule ? await createReikiMasterAgreementPdf({ document: JSON.stringify(createReikiMasterBillingScheduleDocument(input.billingSchedule)), version: "billing-schedule-1", recordKind: "billing_schedule", title: "Your Reiki Rising payment schedule", totalTuitionCents: input.billingSchedule.totalTuitionCents, paymentsCents: input.billingSchedule.scheduledPayments.map(payment => payment.amountCents) }) : undefined;
  const message = createReikiMasterMessage("welcome", {
    ...input,
    paymentScheduleCents: input.paymentScheduleCents ? Array.from(input.paymentScheduleCents) : undefined,
    programUrl: `${base}/reiki-master-program`,
    portalUrl,
    accountSetup,
  });
  // Render the retained accepted snapshot as a readable PDF. Never substitute
  // today's terms or infer an agreement from a URL.
  await sendWebsiteEmail({
    from: env.emailFrom,
    to: input.email,
    replyTo: "kate@bethelightness.com",
    subject: message.subject,
    text: message.text,
    html: renderReikiMasterEmailHtml(message, { portalUrl, actionLabel }),
    idempotencyKey: input.idempotencyKey,
    ...(agreementPdf ? { attachments: [
      { filename: `reiki-rising-enrollment-agreement-${input.agreementVersion || "accepted"}.pdf`, content: agreementPdf, contentType: "application/pdf" },
      ...(billingPdf ? [{ filename: "reiki-rising-confirmed-payment-schedule.pdf", content: billingPdf, contentType: "application/pdf" }] : []),
    ] } : {}),
  });
}

export async function sendReikiMasterBridgeEmail(input: { email: string; name?: string; portalAccess?: PortalProvisioningResult; bridgeRequirement: "needs_bridge"; bonusKind: "none" | "group_bridge"; bridgeOption?: "group" | "private" | "recorded"; idempotencyKey?: string; agreementText?: string; agreementVersion?: string; agreementAcceptedAt?: string; amountCents?: number }): Promise<void> {
  requireMasterDeliveryApproval(input.email);
  if (!integrations.emailDelivery) throw new Error("Bridge email delivery is not configured");
  const base = env.siteUrl.replace(/\/$/, "");
  const { portalUrl, accountSetup, actionLabel } = reikiMasterPortalEmailAccess(input.portalAccess);
  const message = createReikiMasterMessage("bridge", { ...input, programUrl: `${base}/reiki-master-program`, portalUrl, accountSetup });
  const agreementPdf = input.agreementText && input.agreementVersion ? await createReikiMasterAgreementPdf({ document: input.agreementText, version: input.agreementVersion, acceptedAt: input.agreementAcceptedAt, name: input.name, totalTuitionCents: input.amountCents, paymentsCents: typeof input.amountCents === "number" ? [input.amountCents] : undefined, title: "Holy Fire III Bridge Training: Separate Purchase Agreement", documentFormat: "bridge_text" }) : undefined;
  await sendWebsiteEmail({ from: env.emailFrom, to: input.email, replyTo: "kate@bethelightness.com", subject: message.subject, text: message.text, html: renderReikiMasterEmailHtml(message, { portalUrl, actionLabel }), idempotencyKey: input.idempotencyKey, ...(agreementPdf ? { attachments: [{ filename: `reiki-rising-bridge-agreement-${input.agreementVersion}.pdf`, content: agreementPdf, contentType: "application/pdf" }] } : {}) });
}

export async function sendReikiMasterPaymentFailureEmail(input: { email: string; name?: string; paymentUpdateUrl?: string; idempotencyKey?: string }): Promise<void> {
  requireMasterDeliveryApproval(input.email);
  if (!integrations.emailDelivery) throw new Error("Payment care email delivery is not configured");
  const message = createReikiMasterMessage("payment_failed", { ...input, paymentUpdateUrl: input.paymentUpdateUrl || `${env.siteUrl.replace(/\/$/, "")}/account/reiki-master-payments` });
  await sendWebsiteEmail({ from: env.emailFrom, to: input.email, replyTo: "kate@bethelightness.com", subject: message.subject, text: message.text, html: renderReikiMasterEmailHtml(message, { actionUrl: input.paymentUpdateUrl || `${env.siteUrl.replace(/\/$/, "")}/account/reiki-master-payments`, actionLabel: "Update My Payment Details" }), idempotencyKey: input.idempotencyKey });
}

export async function sendReikiMasterApplicationReceiptEmail(input: { email: string; name: string; idempotencyKey: string }): Promise<void> {
  requireMasterDeliveryApproval(input.email);
  if (!integrations.emailDelivery) throw new Error("Application receipt delivery is not configured");
  const message = createReikiMasterMessage("application_receipt", { name: input.name, programUrl: `${env.siteUrl.replace(/\/$/, "")}/reiki-master-program` });
  await sendWebsiteEmail({ from: env.emailFrom, to: input.email, replyTo: "kate@bethelightness.com", subject: message.subject, text: message.text, html: renderReikiMasterEmailHtml(message, { actionUrl: `${env.siteUrl.replace(/\/$/, "")}/reiki-master-program`, actionLabel: "Return to the Program" }), idempotencyKey: input.idempotencyKey });
}

export async function sendReikiMasterInvitationEmail(input: { email: string; name?: string; invitationUrl: string; bridgeRequirement: "needs_bridge" | "already_qualified"; idempotencyKey: string }): Promise<void> {
  requireMasterDeliveryApproval(input.email);
  if (!integrations.emailDelivery) throw new Error("Invitation email delivery is not configured");
  const message = createReikiMasterMessage("invitation", { ...input, programUrl: `${env.siteUrl.replace(/\/$/, "")}/reiki-master-program` });
  await sendWebsiteEmail({ from: env.emailFrom, to: input.email, replyTo: "kate@bethelightness.com", subject: message.subject, text: message.text, html: renderReikiMasterEmailHtml(message, { actionUrl: input.invitationUrl, actionLabel: "Review My Invitation" }), idempotencyKey: input.idempotencyKey });
}
