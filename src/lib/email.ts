import nodemailer from "nodemailer";
import { env, integrations } from "@/lib/env";
import { assertReikiMasterLocalTestRecipient } from "@/lib/reiki-master-local-test";
import {
  createGiftCertificateCode,
  createGiftCertificatePdf,
  giftOrderFromMetadata,
  type GiftCertificateBookingCoupon,
} from "@/lib/gift-certificates";
import { getOfferBySlug } from "@/lib/offers";
import type { PortalProvisioningResult } from "@/lib/portal-access";
import type { ReikiQuizResult } from "@/lib/reiki-quiz-results";
import {
  reikiRisingCalendarAttachment,
  reikiRisingGoogleCalendarHref,
  reikiRisingLiveCalls,
} from "@/lib/reiki-rising-live-calls";
import { site } from "@/lib/site";

type StripeCheckoutSession = {
  purchaseDescription?: string;
  amount_total?: number | null;
  created?: number | null;
  currency?: string | null;
  customer_details?: {
    email?: string | null;
    name?: string | null;
  } | null;
  id?: string | null;
  metadata?: Record<string, string | undefined> | null;
  payment_intent?: string | { id?: string | null } | null;
  payment_status?: string | null;
};

type WebsiteEmailInput = {
  from: string;
  to: string | string[];
  replyTo?: string;
  subject: string;
  text: string;
  html: string;
  attachments?: WebsiteEmailAttachment[];
  idempotencyKey?: string;
};

type WebsiteEmailAttachment = {
  filename: string;
  content: Buffer;
  contentType: string;
};

function createTransport() {
  return nodemailer.createTransport({
    service: "gmail",
    auth: {
      user: env.gmailAuthUser || env.emailFrom,
      pass: env.gmailAppPassword,
    },
  });
}

function canSendGmailEmail() {
  return (
    Boolean(env.gmailAuthUser || env.emailFrom) &&
    Boolean(env.gmailAppPassword)
  );
}

function canSendWebsiteEmail() {
  return (
    Boolean(env.emailFrom) &&
    (Boolean(env.resendApiKey) || canSendGmailEmail())
  );
}

function getOwnerNotificationRecipients() {
  const configuredRecipients = env.contactForwardTo
    .split(",")
    .map((email) => email.trim())
    .filter(Boolean);

  return Array.from(new Set([...configuredRecipients, ...site.adminEmails]));
}

export async function sendWebsiteEmail(input: WebsiteEmailInput) {
  assertReikiMasterLocalTestRecipient(input.to);
  if (env.resendApiKey) {
    try {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${env.resendApiKey}`,
          "Content-Type": "application/json",
          ...(input.idempotencyKey ? { "Idempotency-Key": input.idempotencyKey } : {}),
        },
        body: JSON.stringify({
          from: input.from,
          to: input.to,
          reply_to: input.replyTo,
          subject: input.subject,
          text: input.text,
          html: input.html,
          attachments: input.attachments?.map((attachment) => ({
            filename: attachment.filename,
            content: attachment.content.toString("base64"),
          })),
        }),
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Resend email failed: ${response.status} ${errorText}`);
      }

      return;
    } catch (error) {
      if (input.idempotencyKey || !canSendGmailEmail()) {
        throw error;
      }

      console.error("Resend email failed; falling back to Gmail", error);
    }
  }

  const transporter = createTransport();

  await transporter.sendMail({
    from: input.from,
    to: input.to,
    replyTo: input.replyTo,
    subject: input.subject,
    text: input.text,
    html: input.html,
    attachments: input.attachments,
  });
}

export async function sendClientIntakeOwnerNotification(input: {
  id: string;
  submittedAt: string;
}): Promise<{ skipped: boolean }> {
  const recipients = getOwnerNotificationRecipients();

  if (!recipients.length || !canSendWebsiteEmail()) {
    return { skipped: true };
  }

  const subject = "A signed client intake is ready to review";
  const reviewUrl = "https://bethelightness.com/client-intakes";
  const text = [
    subject,
    "",
    `Submission reference: ${input.id}`,
    `Submitted at: ${input.submittedAt}`,
    reviewUrl,
  ].join("\n");
  const html = `
    <div style="font-family: Georgia, serif; color: #3e342e; line-height: 1.6;">
      <p>${subject}</p>
      <p>Submission reference: ${escapeHtml(input.id)}</p>
      <p>Submitted at: ${escapeHtml(input.submittedAt)}</p>
      <p><a href="${reviewUrl}">${reviewUrl}</a></p>
    </div>
  `;

  await sendWebsiteEmail({
    from: env.emailFrom,
    to: recipients,
    subject,
    text,
    html,
  });

  return { skipped: false };
}

export async function sendPasswordRecoveryEmail(input: {
  email: string;
  recoveryUrl: string;
}) {
  if (!canSendWebsiteEmail()) {
    throw new Error("Website email delivery is not configured.");
  }

  const subject = "Your secure Lightness portal link";
  const text = [
    "Hi there,",
    "",
    "A secure password link was requested for your Lightness student or member portal account.",
    "",
    `Choose a new password: ${input.recoveryUrl}`,
    "",
    "Please use the newest link you received. For your security, this link is one-time use and may expire.",
    "",
    "If you did not request this link, you can safely ignore this email.",
    "",
    "With love,",
    "Kate",
    "The Lightness of Being",
  ].join("\n");

  const html = `
    <div style="margin: 0; padding: 32px 16px; background: #f6eee5;">
      <div style="max-width: 640px; margin: 0 auto; overflow: hidden; border: 1px solid rgba(76,58,48,0.1); border-radius: 28px; background: #fffaf4; font-family: Arial, sans-serif; color: #3e342e;">
        <div style="padding: 34px; background: linear-gradient(135deg, #fffaf4 0%, #f2e3d5 100%);">
          <p style="margin: 0 0 10px; color: #7b6c62; font-size: 11px; font-weight: 700; letter-spacing: 0.18em; text-transform: uppercase;">The Lightness of Being</p>
          <h1 style="margin: 0; font-family: Georgia, serif; font-size: 34px; font-weight: 400;">Choose your portal password.</h1>
          <p style="margin: 18px 0 0; color: #5f524a; font-size: 16px; line-height: 1.7;">A secure password link was requested for your Lightness student or member portal account.</p>
        </div>
        <div style="padding: 30px 34px; text-align: center;">
          <a href="${escapeHtml(input.recoveryUrl)}" style="display: inline-block; border-radius: 999px; background: #4c3a30; color: #fffaf4; font-size: 13px; font-weight: 700; letter-spacing: 0.08em; padding: 15px 24px; text-decoration: none; text-transform: uppercase;">Choose Your Password</a>
          <p style="margin: 20px auto 0; max-width: 430px; color: #7b6c62; font-size: 14px; line-height: 1.65;">Please use the newest link you received. For your security, this link is one-time use and may expire.</p>
          <p style="margin: 12px auto 0; max-width: 430px; color: #7b6c62; font-size: 14px; line-height: 1.65;">If you did not request this link, you can safely ignore this email.</p>
        </div>
        <div style="padding: 24px 34px 30px; border-top: 1px solid rgba(76,58,48,0.08); background: #f8eee4;">
          <p style="margin: 0; color: #5f524a; font-family: Georgia, serif; font-size: 22px; font-style: italic;">With love,<br />Kate</p>
        </div>
      </div>
    </div>
  `;

  await sendWebsiteEmail({
    from: env.emailFrom,
    to: input.email,
    replyTo: env.contactForwardTo || undefined,
    subject,
    text,
    html,
  });

  return { skipped: false };
}

type InquiryEmailInput = {
  name: string;
  email: string;
  phone?: string | null;
  inquiryType: string;
  message: string;
  customOrderDetails?: {
    label: string;
    value: string;
  }[];
};

export async function sendInquiryForwardEmail(input: InquiryEmailInput) {
  if (!integrations.emailForwarding) {
    return { skipped: true };
  }

  const isCustomRoseOrder = input.inquiryType === "rose-frequency";
  const inquiryLabel = isCustomRoseOrder
    ? "Divine Rose Frequency custom order"
    : input.inquiryType || "general";
  const customOrderLines = input.customOrderDetails?.length
    ? [
        "",
        "Custom Order Details:",
        ...input.customOrderDetails.map(
          (detail) => `${detail.label}: ${detail.value}`,
        ),
      ]
    : [];
  const customOrderHtml = input.customOrderDetails?.length
    ? `
      <div style="margin-top: 24px;">
        <strong>Custom order details:</strong>
        <table style="border-collapse: collapse; margin-top: 10px; width: 100%;">
          <tbody>
            ${input.customOrderDetails
              .map(
                (detail) => `
                  <tr>
                    <td style="border-top: 1px solid #eadfd5; padding: 8px 12px 8px 0; font-weight: bold; vertical-align: top;">${escapeHtml(detail.label)}</td>
                    <td style="border-top: 1px solid #eadfd5; padding: 8px 0; vertical-align: top; white-space: pre-line;">${escapeHtml(detail.value)}</td>
                  </tr>
                `,
              )
              .join("")}
          </tbody>
        </table>
      </div>
    `
    : "";
  const subject = isCustomRoseOrder
    ? `New custom rosary order: ${input.name}`
    : `New website inquiry: ${input.name}`;
  const text = [
    "A new inquiry was submitted on bethelightness.com.",
    "",
    `Name: ${input.name}`,
    `Email: ${input.email}`,
    `Phone: ${input.phone || "Not provided"}`,
    `Inquiry Type: ${inquiryLabel}`,
    ...customOrderLines,
    "",
    "Message:",
    input.message,
  ].join("\n");

  const html = `
    <div style="font-family: Georgia, serif; color: #3e342e; line-height: 1.6;">
      <h2 style="margin-bottom: 16px;">New website inquiry</h2>
      <p><strong>Name:</strong> ${escapeHtml(input.name)}</p>
      <p><strong>Email:</strong> ${escapeHtml(input.email)}</p>
      <p><strong>Phone:</strong> ${escapeHtml(input.phone || "Not provided")}</p>
      <p><strong>Inquiry Type:</strong> ${escapeHtml(inquiryLabel)}</p>
      ${customOrderHtml}
      <div style="margin-top: 24px;">
        <strong>Message:</strong>
        <p style="white-space: pre-line;">${escapeHtml(input.message)}</p>
      </div>
    </div>
  `;

  await sendWebsiteEmail({
    from: env.emailFrom,
    to: env.contactForwardTo,
    replyTo: input.email,
    subject,
    text,
    html,
  });

  return { skipped: false };
}

type ReikiQuizResultEmailInput = {
  firstName: string;
  email: string;
  result: ReikiQuizResult;
  reflection?: string;
};

function getAbsoluteWebsiteHref(href: string) {
  if (href.startsWith("https://") || href.startsWith("http://")) {
    return href;
  }

  return `${env.siteUrl.replace(/\/$/, "")}${href.startsWith("/") ? href : `/${href}`}`;
}

export async function sendReikiQuizResultEmail(
  input: ReikiQuizResultEmailInput,
) {
  if (!integrations.emailDelivery) {
    return { skipped: true };
  }

  const primaryHref = getAbsoluteWebsiteHref(input.result.href);
  const links = [
    { label: input.result.cta, href: primaryHref },
    input.result.secondaryCta && input.result.secondaryHref
      ? {
          label: input.result.secondaryCta,
          href: getAbsoluteWebsiteHref(input.result.secondaryHref),
        }
      : null,
    input.result.tertiaryCta && input.result.tertiaryHref
      ? {
          label: input.result.tertiaryCta,
          href: getAbsoluteWebsiteHref(input.result.tertiaryHref),
        }
      : null,
  ].filter((link): link is { label: string; href: string } => Boolean(link));
  const subject = `Your Reiki path quiz result: ${input.result.title}`;
  const text = [
    `Hi ${input.firstName},`,
    "",
    `Your Reiki path quiz result is ${input.result.title}.`,
    "",
    input.result.description,
    "",
    "Why this path may fit you:",
    ...input.result.reasons.map((reason) => `- ${reason}`),
    ...(input.reflection ? ["", input.reflection] : []),
    "",
    "This recommendation is here to offer clarity and support. Take time to explore the suggested path or paths and notice what feels most aligned for you.",
    "",
    ...links.map((link) => `${link.label}: ${link.href}`),
    "",
    "With love,",
    "Kate",
    "The Lightness of Being",
  ].join("\n");
  const logoUrl = `${env.siteUrl.replace(/\/$/, "")}/homepage-images/hand-logo.png`;
  const reasonsHtml = input.result.reasons
    .map(
      (reason) => `
        <li style="margin: 0 0 12px; color: #5f524a; font-family: 'Lato', Arial, sans-serif; font-size: 15px; line-height: 1.65;">
          ${escapeHtml(reason)}
        </li>
      `,
    )
    .join("");
  const linksHtml = links
    .map(
      (link, index) => `
        <a href="${escapeHtml(link.href)}" style="display: inline-block; margin: 6px; border: 1px solid #4c3a30; border-radius: 999px; background: ${index === 0 ? "#4c3a30" : "#fffaf4"}; color: ${index === 0 ? "#fffaf4" : "#4c3a30"}; font-family: 'Lato', Arial, sans-serif; font-size: 13px; font-weight: 700; letter-spacing: 0.06em; padding: 14px 22px; text-decoration: none; text-transform: uppercase;">
          ${escapeHtml(link.label)}
        </a>
      `,
    )
    .join("");
  const html = `
    <div style="margin: 0; padding: 32px 16px; background: #f6eee5;">
      <div style="max-width: 680px; margin: 0 auto; color: #3e342e;">
        <div style="padding: 8px 0 22px; text-align: center;">
          <img src="${escapeHtml(logoUrl)}" alt="The Lightness of Being" width="64" height="64" style="display: inline-block; width: 64px; height: 64px; border-radius: 999px; object-fit: cover;" />
          <p style="margin: 12px 0 0; color: #7b6c62; font-family: 'Lato', Arial, sans-serif; font-size: 11px; font-weight: 700; letter-spacing: 0.18em; text-transform: uppercase;">
            The Lightness of Being
          </p>
        </div>

        <div style="overflow: hidden; border: 1px solid rgba(76,58,48,0.1); border-radius: 28px; background: #fffaf4; box-shadow: 0 20px 60px rgba(59,41,31,0.08);">
          <div style="padding: 34px; background: linear-gradient(135deg, #fffaf4 0%, #ead8cc 100%); border-bottom: 1px solid rgba(76,58,48,0.08);">
            <p style="margin: 0 0 10px; color: #7b6c62; font-family: 'Lato', Arial, sans-serif; font-size: 11px; font-weight: 700; letter-spacing: 0.18em; text-transform: uppercase;">
              Your Reiki Path
            </p>
            <h1 style="margin: 0; color: #342923; font-family: 'Cormorant Garamond', Georgia, serif; font-size: 38px; line-height: 1.08; font-weight: 400;">
              ${escapeHtml(input.result.title)}
            </h1>
            <p style="margin: 18px 0 0; color: #5f524a; font-family: 'Lato', Arial, sans-serif; font-size: 16px; line-height: 1.7;">
              Hi ${escapeHtml(input.firstName)}, ${escapeHtml(input.result.description)}
            </p>
          </div>

          <div style="padding: 30px 34px 12px;">
            <h2 style="margin: 0 0 16px; color: #342923; font-family: 'Cormorant Garamond', Georgia, serif; font-size: 26px; font-weight: 400;">
              Why this path may fit you
            </h2>
            <ul style="margin: 0; padding-left: 20px;">${reasonsHtml}</ul>
            ${
              input.reflection
                ? `<p style="margin: 22px 0 0; border-radius: 18px; background: #f2e3d5; color: #5f524a; font-family: 'Lato', Arial, sans-serif; font-size: 15px; line-height: 1.7; padding: 18px;">${escapeHtml(input.reflection)}</p>`
                : ""
            }
            <p style="margin: 22px 0 0; border-top: 1px solid rgba(76,58,48,0.1); color: #7b6c62; font-family: 'Lato', Arial, sans-serif; font-size: 14px; line-height: 1.65; padding-top: 20px;">
              This recommendation is here to offer clarity and support. Take time to explore the suggested path or paths and notice what feels most aligned for you.
            </p>
          </div>

          <div style="padding: 18px 28px 30px; text-align: center;">
            ${linksHtml}
          </div>

          <div style="padding: 24px 34px 30px; background: #f8eee4; border-top: 1px solid rgba(76,58,48,0.08);">
            <p style="margin: 0; color: #5f524a; font-family: 'Cormorant Garamond', Georgia, serif; font-size: 22px; line-height: 1.35; font-style: italic;">
              With love,<br />Kate
            </p>
          </div>
        </div>
      </div>
    </div>
  `;

  await sendWebsiteEmail({
    from: env.emailFrom,
    to: input.email,
    replyTo: env.contactForwardTo || undefined,
    subject,
    text,
    html,
  });

  return { skipped: false };
}

const eventEmailContent = {
  "rise-into-light": {
    title: "Rise into Light",
    intro:
      "Your place is confirmed. I'm so glad you'll be joining Rise into Light for this summer solstice yoga and sound journey.",
    detailLines: [
      "Date: Sunday, June 21, 2026",
      "Time: 8:00 AM",
      "Length: 75 minutes",
      "Location: The Lightness Grounds, corner of Gillette Avenue and Academy Street, Bayport, NY",
      "Refund policy: All purchases are final and non-refundable.",
    ],
    reminderLines: [
      "Please bring a yoga mat, blanket, water, and anything that helps you feel comfortable outdoors.",
      "There is no rain date for this event. All purchases are final and non-refundable.",
    ],
    href: `${env.siteUrl}${site.links.riseIntoLight}`,
    hrefLabel: "View event details",
  },
  "golden-hour-summer-solstice-sound-journey": {
    title: "Golden Hour: A Summer Solstice Sound Journey",
    intro:
      "Your place is confirmed. I’m so glad you’ll be joining this golden-hour summer solstice sound journey.",
    detailLines: [
      "Date: Wednesday, June 24, 2026",
      "Time: 7:30 PM",
      "Location: The Lightness Grounds, Bayport, NY",
      "Rain date: Thursday, June 25, 2026 at 7:30 PM",
      "Day-of tickets: $35 if space is still available",
    ],
    reminderLines: [
      "Please dress in layers and bring a yoga mat, blanket, or anything else that helps you feel cozy, settled, and supported.",
      "This is a fully outdoor gathering and there are no bathroom facilities on site.",
      "If weather shifts the event, tickets move to the rain date and remain non-refundable.",
    ],
    href: `${env.siteUrl}${site.links.sacredSoundsUnderTheSky}`,
    hrefLabel: "View event details",
  },
  "golden-hour-july-28-2026": {
    title: "Golden Hour: An Outdoor Sound Journey",
    intro:
      "Your place is confirmed. I'm so glad you'll be joining this golden-hour outdoor sound journey.",
    detailLines: [
      "Date: Tuesday, July 28, 2026",
      "Time: 7:30 PM",
      "Location: The Lightness Grounds, Bayport, NY",
      "Rain date: Wednesday, July 29, 2026 at 7:30 PM",
      "Ticket price: $35",
    ],
    reminderLines: [
      "Please dress in layers and bring a yoga mat, blanket, or anything else that helps you feel cozy, settled, and supported.",
      "This is a fully outdoor gathering and there are no bathroom facilities on site.",
      "If weather shifts the event, tickets move to the rain date and remain non-refundable.",
    ],
    href: `${env.siteUrl}${site.links.goldenHourJuly}`,
    hrefLabel: "View event details",
  },
  "golden-hour-august-25-2026": {
    title: "Golden Hour: An Outdoor Sound Journey",
    intro:
      "Your place is confirmed. I'm so glad you'll be joining this golden-hour outdoor sound journey.",
    detailLines: [
      "Date: Tuesday, August 25, 2026",
      "Time: 7:00 PM",
      "Location: The Lightness Grounds, Bayport, NY",
      "Rain date: Thursday, August 27, 2026 at 7:00 PM",
      "Ticket price: $35",
    ],
    reminderLines: [
      "Please dress in layers and bring a yoga mat, blanket, or anything else that helps you feel cozy, settled, and supported.",
      "This is a fully outdoor gathering and there are no bathroom facilities on site.",
      "If weather shifts the event, tickets move to the rain date and remain non-refundable.",
    ],
    href: `${env.siteUrl}/golden-hour-august-25`,
    hrefLabel: "View event details",
  },
  "reiki-share-july-1-2026": {
    title: "Reiki Share",
    intro:
      "Your place is confirmed. I’m so glad you’ll be joining Reiki Share.",
    detailLines: [
      "Date: Wednesday, July 1, 2026",
      "Time: 7:00-9:00 PM",
      "Location: The Lightness of Being, 98 Medford Ave, Patchogue, NY 11772",
      "This gathering is for Reiki practitioners only.",
      "Space is limited to 7 people.",
    ],
    reminderLines: [
      "We will gather to form community, talk all things Reiki, and share practice with one another.",
      "Please come as you are, ready to connect, practice, and receive.",
      "All purchases are final and non-refundable.",
    ],
    href: `${env.siteUrl}${site.links.reikiShareJuly}`,
    hrefLabel: "View event details",
  },
  "reiki-share-august-6-2026": {
    title: "Reiki Share",
    intro:
      "Your place is confirmed. I'm so glad you'll be joining Reiki Share.",
    detailLines: [
      "Date: Thursday, August 6, 2026",
      "Time: 7:00-9:00 PM",
      "Location: The Lightness of Being, 98 Medford Ave, Patchogue, NY 11772",
      "This gathering is for Reiki practitioners only.",
      "Space is limited to 7 people.",
    ],
    reminderLines: [
      "We will gather to form community, talk all things Reiki, and share practice with one another.",
      "Please come as you are, ready to connect, practice, and receive.",
      "All purchases are final and non-refundable.",
    ],
    href: `${env.siteUrl}${site.links.reikiShare}`,
    hrefLabel: "View event details",
  },
  "reiki-share-november-5-2026": {
    title: "Reiki Share",
    intro:
      "Your place is confirmed. I'm so glad you'll be joining Reiki Share.",
    detailLines: [
      "Date: Thursday, November 19, 2026",
      "Time: 7:00-9:00 PM",
      "Location: The Lightness of Being, 98 Medford Ave, Patchogue, NY 11772",
      "This gathering is for Reiki practitioners only.",
      "Space is limited to 7 people.",
    ],
    reminderLines: [
      "We will gather to form community, talk all things Reiki, and share practice with one another.",
      "Please come as you are, ready to connect, practice, and receive.",
      "All purchases are final and non-refundable.",
    ],
    href: `${env.siteUrl}${site.links.reikiShare}`,
    hrefLabel: "View event details",
  },
  "reiki-share-october-15-2026": {
    title: "Reiki Share",
    intro:
      "Your place is confirmed. I'm so glad you'll be joining Reiki Share.",
    detailLines: [
      "Date: Thursday, October 15, 2026",
      "Time: 7:00-9:00 PM",
      "Location: The Lightness of Being, 98 Medford Ave, Patchogue, NY 11772",
      "This gathering is for Reiki practitioners only.",
      "Space is limited to 7 people.",
    ],
    reminderLines: [
      "We will gather to form community, talk all things Reiki, and share practice with one another.",
      "Please come as you are, ready to connect, practice, and receive.",
      "All purchases are final and non-refundable.",
    ],
    href: `${env.siteUrl}${site.links.reikiShareOctober}`,
    hrefLabel: "View event details",
  },
  "the-weekend-reset-july-11-2026": {
    title: "The Weekend Reset",
    intro:
      "Your place is confirmed. I'm so glad you'll be joining The Weekend Reset for this gentle morning of yoga and sound healing.",
    detailLines: [
      "Date: Saturday, July 11, 2026",
      "Time: 8:00-9:15 AM",
      "Length: 75 minutes",
      "Location: The Lightness Grounds, corner of Gillette Avenue and Academy Street, Bayport, NY",
      "Rain date: Sunday, July 12, 2026",
    ],
    reminderLines: [
      "Please bring a yoga mat, blanket, water, and anything that helps you feel comfortable outdoors.",
      "If rain moves the gathering, tickets move to the Sunday, July 12, 2026 rain date and remain non-refundable.",
    ],
    href: `${env.siteUrl}${site.links.theWeekendReset}`,
    hrefLabel: "View event details",
  },
  "flow-field-august-16-2026": {
    title: "Flow Field",
    intro:
      "Your place is confirmed. I'm so glad you'll be joining Flow Field with Kate Gajewski and Kelly Fitzsimons.",
    detailLines: [
      "Date: Wednesday, September 2, 2026",
      "Time: 6:00-7:30 PM",
      "Length: 90 minutes",
      "Location: The Lightness Grounds, corner of Gillette Avenue and Academy Street, Bayport, NY",
      "Exchange: $45",
    ],
    reminderLines: [
      "Please bring a yoga mat, blanket or towel, water and layers for the sound healing portion.",
      "All event payments are final and non-refundable.",
      "If weather requires another date change, tickets will transfer to the rescheduled date and everyone will be alerted by email.",
    ],
    href: `${env.siteUrl}${site.links.events}`,
    hrefLabel: "View current events",
  },
  "soothing-sunday-may-17-2026": {
    title: "Soothing Sunday - May 17, 2026",
    intro:
      "Your ticket is confirmed. I’m looking forward to sharing this gentle community gathering with you.",
    detailLines: [
      "Date: Sunday, May 17, 2026",
      "Location: Lindenhurst Village Square Gazebo",
      "Weather plan: outdoors if weather allows, otherwise indoors at Island Kava in Lindenhurst",
    ],
    reminderLines: [
      "You do not need any previous experience to come.",
      "Please dress comfortably, in layers and bring a yoga mat and blanket.",
    ],
    href: `${env.siteUrl}/soothing-sunday`,
    hrefLabel: "View Soothing Sunday details",
  },
  "soothing-sunday-june-14-2026": {
    title: "Soothing Sunday - June 14, 2026",
    intro:
      "Your ticket is confirmed. I’m looking forward to sharing this gentle community gathering with you.",
    detailLines: [
      "Date: Sunday, June 14, 2026",
      "Location: Lindenhurst Village Square Gazebo",
      "Weather plan: outdoors if weather allows, otherwise indoors at Island Kava in Lindenhurst",
    ],
    reminderLines: [
      "You do not need any previous experience to come.",
      "Please dress comfortably, in layers and bring a yoga mat and blanket.",
    ],
    href: `${env.siteUrl}/soothing-sunday`,
    hrefLabel: "View Soothing Sunday details",
  },
} as const;

export async function sendPurchaseConfirmationEmail(
  session: StripeCheckoutSession,
  portalAccess?: PortalProvisioningResult,
) {
  if (!integrations.emailDelivery) {
    return { skipped: true };
  }

  const email = session.customer_details?.email?.trim();

  if (!email) {
    return { skipped: true };
  }

  const metadata = session.metadata ?? {};
  const purchaseType = metadata.purchaseType;
  const amountLabel = formatAmount(session.amount_total, session.currency);
  const customerName = session.customer_details?.name?.trim() || "there";
  const isGiftCertificate =
    purchaseType === "offer" && metadata.offerSlug === "gift-certificate";
  const bookingCoupons: GiftCertificateBookingCoupon[] =
    isGiftCertificate && session.payment_status === "paid"
      ? [
          {
            service: "Rest & Receive",
            code: env.giftCertificateRestReceiveCoupon,
            deposit: "$40",
            href: "https://calendly.com/thelightnessofbeing/restandreceiveenergy",
          },
          {
            service: "Sacred Reset",
            code: env.giftCertificateSacredResetCoupon,
            deposit: "$100",
            href: "https://calendly.com/thelightnessofbeing/sacredreset",
          },
        ].filter(({ code }) => Boolean(code))
      : [];
  const paidGiftOrder = isGiftCertificate
    ? giftOrderFromMetadata(metadata, session.amount_total)
    : null;
  if (paidGiftOrder && session.currency !== "usd") {
    throw new Error("Gift certificate purchase currency does not match.");
  }
  const giftAmountLabel = !isGiftCertificate ? "" : paidGiftOrder
    ? formatAmount(paidGiftOrder.unitAmountCents, "usd")
    : getGiftCertificateAmountLabel(metadata.optionKey, amountLabel);
  const giftCertificates: Awaited<ReturnType<typeof createGiftCertificatePdf>>[] = [];
  if (isGiftCertificate) {
    for (let index = 1; index <= (paidGiftOrder?.quantity ?? 1); index += 1) {
      giftCertificates.push(await createGiftCertificatePdf({
        amountLabel: giftAmountLabel,
        buyerName: session.customer_details?.name,
        purchasedAt: session.created,
        sessionId: session.id,
        certificateIndex: (paidGiftOrder?.quantity ?? 1) > 1 ? index : undefined,
        bookingCoupons,
      }));
    }
  }
  const giftCertificate = giftCertificates[0] ?? null;

  const baseEmailContent =
    purchaseType === "event"
      ? getEventPurchaseEmailContent(metadata.eventSlug, amountLabel)
      : getOfferPurchaseEmailContent(
          metadata.offerSlug,
          metadata.optionKey,
          amountLabel,
          giftCertificate?.certificateCode,
          bookingCoupons,
          portalAccess,
        );
  const emailContent = isGiftCertificate
    ? {
        ...baseEmailContent,
        detailLines: [
          ...baseEmailContent.detailLines.filter((line) => !line.startsWith("Gift amount:") && !line.startsWith("Certificate code:")),
          ...giftCertificates.map((certificate, index) => `${giftCertificates.length > 1 ? `Paid certificate ${index + 1}` : "Paid gift certificate"}: ${giftAmountLabel}. Code: ${certificate.certificateCode}`),
        ],
        reminderLines: giftCertificates.length > 1
          ? ["Each attached PDF is a separate paid gift certificate. Share each one with its recipient.", ...baseEmailContent.reminderLines]
          : baseEmailContent.reminderLines,
      }
    : baseEmailContent;
  const giftAttachmentMessage = giftCertificates.length > 1
    ? `Your ${giftCertificates.length} printable gift certificate PDFs are attached to this email.`
    : "Your printable gift certificate PDF is attached to this email.";
  const extraLinks: ReadonlyArray<{ label: string; href: string }> =
    "extraLinks" in emailContent && Array.isArray(emailContent.extraLinks)
      ? (emailContent.extraLinks as ReadonlyArray<{
          label: string;
          href: string;
        }>)
      : [];
  const calendarAttachment: WebsiteEmailAttachment | undefined =
    "calendarAttachment" in emailContent
      ? (emailContent.calendarAttachment as WebsiteEmailAttachment | undefined)
      : undefined;

  const text = [
    `Hi ${customerName},`,
    "",
    emailContent.intro,
    "",
    ...emailContent.detailLines,
    "",
    ...emailContent.reminderLines,
    "",
    `${emailContent.hrefLabel}: ${emailContent.href}`,
    ...extraLinks.map((link) => `${link.label}: ${link.href}`),
    "",
    giftCertificate
      ? giftAttachmentMessage
      : "A Stripe receipt should also arrive separately at this email address.",
    "",
    "With love,",
    "Kate",
    "The Lightness of Being",
  ].join("\n");
  const siteUrl = env.siteUrl.replace(/\/$/, "");
  const logoUrl = `${siteUrl}/homepage-images/hand-logo.png`;
  const detailHtml = emailContent.detailLines
    .map(
      (line) => `
        <tr>
          <td style="padding: 10px 0; border-bottom: 1px solid rgba(76,58,48,0.08);">
            <p style="margin: 0; color: #4c3a30; font-family: 'Lato', Arial, sans-serif; font-size: 15px; line-height: 1.55; font-weight: 600;">${escapeHtml(line)}</p>
          </td>
        </tr>
      `,
    )
    .join("");
  const reminderHtml = emailContent.reminderLines
    .map(
      (line) => `
        <li style="margin: 0 0 12px; padding-left: 2px; color: #6f625a; font-family: 'Lato', Arial, sans-serif; font-size: 15px; line-height: 1.65;">
          ${escapeHtml(line)}
        </li>
      `,
    )
    .join("");
  const extraLinksHtml = extraLinks
    .map(
      (link, index) => `
        <a href="${escapeHtml(link.href)}" style="display: inline-block; margin: 6px; border: 1px solid #4c3a30; border-radius: 999px; background: ${index === 0 ? "#4c3a30" : "#fffaf4"}; color: ${index === 0 ? "#fffaf4" : "#4c3a30"}; font-family: 'Lato', Arial, sans-serif; font-size: 13px; font-weight: 700; letter-spacing: 0.06em; padding: 14px 20px; text-decoration: none; text-transform: uppercase;">
          ${escapeHtml(link.label)}
        </a>
      `,
    )
    .join("");

  const html = `
    <style>
      @import url('https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,300;0,400;0,500;1,400&family=Lato:wght@300;400;700&display=swap');
    </style>
    <div style="margin: 0; padding: 32px 16px; background: #f6eee5;">
      <div style="max-width: 680px; margin: 0 auto; font-family: 'Lato', Arial, sans-serif; color: #3e342e;">
        <div style="text-align: center; padding: 8px 0 22px;">
          <img src="${escapeHtml(logoUrl)}" alt="The Lightness of Being" width="64" height="64" style="display: inline-block; width: 64px; height: 64px; border-radius: 999px; object-fit: cover; opacity: 0.95;" />
          <p style="margin: 12px 0 0; color: #7b6c62; font-family: 'Lato', Arial, sans-serif; font-size: 11px; font-weight: 700; letter-spacing: 0.18em; text-transform: uppercase;">
            The Lightness of Being
          </p>
        </div>

        <div style="overflow: hidden; border: 1px solid rgba(76,58,48,0.1); border-radius: 28px; background: #fffaf4; box-shadow: 0 20px 60px rgba(59,41,31,0.08);">
          <div style="padding: 34px 34px 26px; background: linear-gradient(135deg, #fffaf4 0%, #f2e3d5 100%); border-bottom: 1px solid rgba(76,58,48,0.08);">
            <p style="margin: 0 0 10px; color: #7b6c62; font-family: 'Lato', Arial, sans-serif; font-size: 11px; font-weight: 700; letter-spacing: 0.18em; text-transform: uppercase;">
              ${escapeHtml(emailContent.subject)}
            </p>
            <h1 style="margin: 0; color: #342923; font-family: 'Cormorant Garamond', Georgia, 'Times New Roman', serif; font-size: 36px; line-height: 1.08; font-weight: 300;">
              Hi ${escapeHtml(customerName)},
            </h1>
            <p style="margin: 18px 0 0; color: #5f524a; font-family: 'Lato', Arial, sans-serif; font-size: 16px; line-height: 1.7;">
              ${escapeHtml(emailContent.intro)}
            </p>
          </div>

          <div style="padding: 28px 34px 10px;">
            <div style="padding: 22px 22px 12px; border-radius: 22px; background: #fff4eb; border: 1px solid rgba(76,58,48,0.08);">
              <p style="margin: 0 0 8px; color: #7b6c62; font-family: 'Lato', Arial, sans-serif; font-size: 11px; font-weight: 700; letter-spacing: 0.16em; text-transform: uppercase;">
                Details
              </p>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse: collapse;">
                <tbody>${detailHtml}</tbody>
              </table>
            </div>
          </div>

          <div style="padding: 18px 34px 4px;">
            <p style="margin: 0 0 14px; color: #7b6c62; font-family: 'Lato', Arial, sans-serif; font-size: 11px; font-weight: 700; letter-spacing: 0.16em; text-transform: uppercase;">
              Next Steps
            </p>
            <ul style="margin: 0; padding-left: 20px;">
              ${reminderHtml}
            </ul>
          </div>

          <div style="padding: 22px 34px 28px; text-align: center;">
            ${extraLinksHtml}
            <div style="height: 8px;"></div>
            <a href="${escapeHtml(emailContent.href)}" style="display: inline-block; border-radius: 999px; background: #4c3a30; color: #fffaf4; font-family: 'Lato', Arial, sans-serif; font-size: 13px; font-weight: 700; letter-spacing: 0.08em; text-decoration: none; text-transform: uppercase; padding: 15px 24px;">
              ${escapeHtml(emailContent.hrefLabel)}
            </a>
            <p style="margin: 18px auto 0; max-width: 420px; color: #7b6c62; font-family: 'Lato', Arial, sans-serif; font-size: 14px; line-height: 1.65;">
              ${
                giftCertificate
                  ? giftAttachmentMessage
                  : "A Stripe receipt should also arrive separately at this email address."
              }
            </p>
          </div>

          <div style="padding: 24px 34px 30px; background: #f8eee4; border-top: 1px solid rgba(76,58,48,0.08);">
            <p style="margin: 0; color: #5f524a; font-family: 'Cormorant Garamond', Georgia, 'Times New Roman', serif; font-size: 22px; line-height: 1.35; font-style: italic;">
              With love,<br />
              Kate
            </p>
            <p style="margin: 8px 0 0; color: #7b6c62; font-family: 'Lato', Arial, sans-serif; font-size: 12px; font-weight: 700; letter-spacing: 0.16em; text-transform: uppercase;">
              The Lightness of Being
            </p>
          </div>
        </div>
      </div>
    </div>
  `;

  await sendWebsiteEmail({
    from: env.emailFrom,
    to: email,
    subject: emailContent.subject,
    text,
    html,
    attachments: [
      ...giftCertificates.map((certificate) => ({
        filename: certificate.filename,
        content: certificate.pdf,
        contentType: "application/pdf",
      })),
      ...(calendarAttachment ? [calendarAttachment] : []),
    ],
  });

  return { skipped: false };
}

export async function sendPurchaseOwnerNotificationEmail(
  session: StripeCheckoutSession,
  chargeId: string,
) {
  if (!canSendWebsiteEmail() || !env.resendApiKey) {
    return { skipped: true };
  }

  const metadata = session.metadata ?? {};
  const amountLabel = formatAmount(session.amount_total, session.currency);
  const paymentLabel = session.id?.startsWith("cs_") ? "session" : session.id?.startsWith("in_") ? "invoice" : "charge";
  const purchaseIntro = "Stripe received a payment for The Lightness Of Being.";
  const summary = getOwnerPurchaseSummary(
    metadata.purchaseType,
    metadata.eventSlug,
    metadata.offerSlug,
    metadata.optionKey,
  );
  const description = session.purchaseDescription?.replace(/[\r\n]+/g, " ").trim().slice(0, 180);
  const purchase = summary === "Website purchase" ? description || "Stripe payment" : summary;
  const dashboard = `https://dashboard.stripe.com/payments/${encodeURIComponent(chargeId)}`;
  const customerName = session.customer_details?.name?.trim() || "Not provided";
  const customerEmail =
    session.customer_details?.email?.trim() || "Not provided";
  const paymentIntent =
    typeof session.payment_intent === "string"
      ? session.payment_intent
      : session.payment_intent?.id;
  const purchasedAt = session.created
    ? new Intl.DateTimeFormat("en-US", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "America/New_York",
      }).format(new Date(session.created * 1000))
    : "Not provided";
  const agreementAccepted = metadata.agreementAccepted === "true";
  const agreementFullName = metadata.agreementFullName?.trim() || "";
  const agreementVersion = metadata.agreementVersion?.trim() || "";
  const agreementAcceptedAt = metadata.agreementAcceptedAt?.trim() || "";
  const mediaReleaseAccepted = metadata.mediaReleaseAccepted === "true";
  const isGiftCertificate = paymentLabel === "session" && metadata.purchaseType === "offer" && metadata.offerSlug === "gift-certificate";
  let giftOrder: ReturnType<typeof giftOrderFromMetadata> = null;
  let giftNeedsReview = false;
  if (isGiftCertificate) {
    try {
      giftOrder = giftOrderFromMetadata(metadata, session.amount_total);
    } catch {
      // An unverified gift order must never block notice of captured funds.
      giftNeedsReview = true;
    }
  }
  const giftCertificateCodes = isGiftCertificate && !giftNeedsReview
    ? Array.from({ length: giftOrder?.quantity ?? 1 }, (_, index) => createGiftCertificateCode(session.id, (giftOrder?.quantity ?? 1) > 1 ? index + 1 : undefined))
    : [];

  const lines = [
    purchaseIntro,
    "",
    `Purchase: ${purchase}`,
    `Amount: ${amountLabel || "Not provided"}`,
    `Customer: ${customerName}`,
    `Customer email: ${customerEmail}`,
    `Purchased at: ${purchasedAt}`,
    agreementAccepted
      ? `Enrollment agreement: Accepted by ${agreementFullName || customerName}`
      : null,
    agreementAccepted && agreementVersion
      ? `Agreement version: ${agreementVersion}`
      : null,
    agreementAccepted && agreementAcceptedAt
      ? `Agreement accepted at: ${agreementAcceptedAt}`
      : null,
    agreementAccepted
      ? `Optional media permission: ${mediaReleaseAccepted ? "Yes" : "No"}`
      : null,
    giftNeedsReview ? "Please check the gift certificate details in Stripe before issuing a code." : null,
    giftOrder ? `Paid gift certificates: ${giftOrder.quantity} at ${formatAmount(giftOrder.unitAmountCents, "usd")} each` : null,
    ...giftCertificateCodes.map((code, index) => `Gift certificate${giftCertificateCodes.length > 1 ? ` ${index + 1}` : ""} code: ${code}`),
    `Stripe ${paymentLabel}: ${session.id || "Not provided"}`,
    `Payment intent: ${paymentIntent || "Not provided"}`,
    `View payment in Stripe: ${dashboard}`,
  ].filter(Boolean) as string[];

  const text = lines.join("\n");
  const html = `
    <div style="font-family: Georgia, serif; color: #3e342e; line-height: 1.6;">
      <h2 style="margin-bottom: 16px;">Payment received</h2>
      <p>${escapeHtml(purchaseIntro)}</p>
      <p><strong>Purchase:</strong> ${escapeHtml(purchase)}</p>
      <p><strong>Amount:</strong> ${escapeHtml(amountLabel || "Not provided")}</p>
      <p><strong>Customer:</strong> ${escapeHtml(customerName)}</p>
      <p><strong>Customer email:</strong> ${escapeHtml(customerEmail)}</p>
      <p><strong>Purchased at:</strong> ${escapeHtml(purchasedAt)}</p>
      ${
        agreementAccepted
          ? `<p><strong>Enrollment agreement:</strong> Accepted by ${escapeHtml(agreementFullName || customerName)}</p>
      <p><strong>Agreement version:</strong> ${escapeHtml(agreementVersion || "Not provided")}</p>
      <p><strong>Agreement accepted at:</strong> ${escapeHtml(agreementAcceptedAt || "Not provided")}</p>
      <p><strong>Optional media permission:</strong> ${mediaReleaseAccepted ? "Yes" : "No"}</p>`
          : ""
      }
      ${
        giftCertificateCodes.map((code, index) => `<p><strong>Gift certificate${giftCertificateCodes.length > 1 ? ` ${index + 1}` : ""} code:</strong> ${escapeHtml(code)}</p>`).join("")
      }
      <p><strong>Stripe ${paymentLabel}:</strong> ${escapeHtml(session.id || "Not provided")}</p>
      ${giftNeedsReview ? "<p>Please check the gift certificate details in Stripe before issuing a code.</p>" : ""}
      <p><a href="${dashboard}">View payment in Stripe</a></p>
    </div>
  `;

  await sendWebsiteEmail({
    from: env.emailFrom,
    to: "kate@bethelightness.com",
    idempotencyKey: `stripe-purchase-alert/${chargeId}`,
    subject: `Payment received · ${amountLabel} · ${summary === "Website purchase" ? "Stripe" : summary}`,
    text,
    html,
  });

  return { skipped: false };
}

function getEventPurchaseEmailContent(
  eventSlug: string | undefined,
  amountLabel: string,
) {
  const event =
    eventSlug && eventEmailContent[eventSlug as keyof typeof eventEmailContent];

  if (event) {
    return {
      subject: `You're confirmed for ${event.title}`,
      intro: event.intro,
      detailLines: amountLabel
        ? [`Payment received: ${amountLabel}`, ...event.detailLines]
        : event.detailLines,
      reminderLines: event.reminderLines,
      href: event.href,
      hrefLabel: event.hrefLabel,
      ...("extraLinks" in event ? { extraLinks: event.extraLinks } : {}),
      ...("calendarAttachment" in event
        ? { calendarAttachment: event.calendarAttachment }
        : {}),
    };
  }

  return {
    subject: "Your event purchase is confirmed",
    intro:
      "Your purchase has been received, and your spot is confirmed.",
    detailLines: amountLabel ? [`Payment received: ${amountLabel}`] : [],
    reminderLines: [
      "If you have any questions before the event, you are always welcome to reach out.",
    ],
    href: `${env.siteUrl}${site.links.events}`,
    hrefLabel: "Browse events",
  };
}

function getOfferPurchaseEmailContent(
  offerSlug: string | undefined,
  optionKey: string | undefined,
  amountLabel: string,
  giftCertificateCode: string | undefined,
  bookingCoupons: readonly GiftCertificateBookingCoupon[],
  portalAccess?: PortalProvisioningResult,
) {
  const offer = offerSlug ? getOfferBySlug(offerSlug) : undefined;
  const option = offer?.purchaseOptions?.find((item) => item.key === optionKey);
  const title = option?.label || offer?.name || "your purchase";
  const detailLines = [amountLabel ? `Payment received: ${amountLabel}` : null]
    .filter(Boolean) as string[];

  if (offer?.slug === "monthly-membership") {
    return {
      subject: "Your Monthly Membership is confirmed",
      intro:
        "Your Monthly Rest & Reset Membership has been received. Thank you for saying yes to this rhythm of ongoing support.",
      detailLines,
      reminderLines: [
        "A Stripe receipt should arrive separately, and your membership access flow can be connected next through the site.",
        "If you need anything in the meantime, you are always welcome to reach out.",
      ],
      href: `${env.siteUrl}${site.links.membership}`,
      hrefLabel: "View membership details",
    };
  }

  if (offer?.slug === "sound-training") {
    return {
      subject: "Your Sound Practitioner Training purchase is confirmed",
      intro:
        "You’re in! Raquel and I are so glad you’re joining us for Sound Practitioner Training, January 29–31, 2027.",
      detailLines,
      reminderLines: [
        option
          ? `Your selected option: ${option.label}.`
          : "Your training purchase has been recorded successfully.",
        "Free Spirits Yoga • 648 NY-25A, Suite B, Rocky Point, NY 11778.",
        "Friday 7:30–9:30 PM; Saturday and Sunday 11:30 AM–7:30 PM. All times Eastern.",
        option?.key === "january-2027-plan"
          ? "$333 first payment, followed by five automatic monthly payments of $222.22 starting one month after registration. Total tuition: $1,444.10. Billing ends automatically and does not renew."
          : "Your $1,344 tuition is paid in full.",
        "Your training manual and hands-on guidance are included. More preparation details will follow as our weekend approaches.",
      ],
      href: `${env.siteUrl}${site.links.soundTraining}`,
      hrefLabel: "View training details",
    };
  }

  if (offer?.slug === "gift-certificate") {
    return {
      subject: "Your gift certificate purchase is confirmed",
      intro:
        "Your gift certificate purchase has been received. Thank you for offering such a thoughtful kind of support.",
      detailLines: [
        ...detailLines,
        option ? `Gift amount: ${option.priceLabel}` : null,
        giftCertificateCode ? `Certificate code: ${giftCertificateCode}` : null,
        ...bookingCoupons.map(
          ({ service, code, deposit }) =>
            `${service} coupon code: ${code} (waives the ${deposit} deposit)`,
        ),
      ].filter(Boolean) as string[],
      reminderLines: bookingCoupons.length
        ? [
            "Share the printable gift certificate with your recipient.",
            "Enter the coupon for your chosen session in the Coupon code field on Calendly.",
            "Add the certificate code to the booking notes so Kate can apply the gift to the session total.",
            "If the gift covers part of the session, the remaining balance is still due.",
            "For other offerings, contact Kate before booking.",
          ]
        : [
            "The recipient can contact Kate at bethelightness.com/contact with the certificate code before booking. Kate will apply the gift and confirm any deposit or balance due.",
          ],
      href: `${env.siteUrl}${site.links.giftCertificate}`,
      hrefLabel: "View gift certificate details",
      extraLinks: bookingCoupons.length
        ? [
            ...bookingCoupons.map(({ service, href }) => ({
              label: `Book ${service}`,
              href,
            })),
            {
              label: "Contact Kate",
              href: `${env.siteUrl}${site.links.contact}`,
            },
          ]
        : [],
    };
  }

  if (offer?.slug === "reiki-rising") {
    const siteUrl = env.siteUrl.replace(/\/$/, "");
    const hasTemporaryPassword = Boolean(portalAccess?.temporaryPassword);
    const portalHref = hasTemporaryPassword
      ? `${siteUrl}/login`
      : portalAccess?.setupUrl ?? `${siteUrl}/forgot-password`;

    return {
      subject: "Welcome to Reiki Rising Fall 2026",
      intro:
        "Your Reiki Rising enrollment has been received. I'm so grateful for your trust and so excited to welcome you into this Fall 2026 cohort.",
      detailLines: [
        ...detailLines,
        "Program dates: September 27 - December 5, 2026",
        "Weekly modules: Released on Sundays",
        "Live calls: Wednesdays at 7:00 PM (Eastern Time)",
        "Call time: 7:00-8:15 PM (Eastern Time)",
        "Telegram support: Open through Saturday, December 5, 2026",
        option ? `Selected option: ${option.label}` : null,
        portalAccess?.loginEmail
          ? `Portal login email: ${portalAccess.loginEmail}`
          : null,
        portalAccess?.temporaryPassword
          ? `Temporary portal password: ${portalAccess.temporaryPassword}`
          : null,
      ].filter(Boolean) as string[],
      reminderLines: [
        option?.installmentCount
          ? `Your fixed payment plan includes ${option.installmentCount} monthly payments and ends automatically after the final payment.`
          : null,
        `You can review the Reiki Rising Enrollment Agreement here: ${siteUrl}/reiki-rising/enrollment-agreement`,
        hasTemporaryPassword
          ? "Your Reiki Rising student portal is ready. Use the login email and unique temporary password shown above. You can keep this password or change it from your portal at any time."
          : portalAccess?.setupUrl
            ? "Your Reiki Rising access has been added to your existing Lightness account. Use your current password or choose a new password through the secure link below."
            : "Your Reiki Rising access is connected to the email address you enrolled with. Open the portal login and use Forgot Password if you need a new password.",
        "Use the Join Weekly Google Meet button below when it is time for each live call.",
        "A recurring calendar file is attached for Apple Calendar, Outlook and other calendar apps.",
        "Once you sign in, you'll be able to enter the Fall 2026 portal. Your welcome materials, weekly modules, live-call links, replays, placement information and make-up-call details will be added there as the cohort approaches.",
        "Use the Purchase Reiki Level 1 & 2 Textbook button below to order the required book before the program begins.",
        "The bookstore automatically selects the digital edition, so please choose whether you would like the digital book, printed book, or both before completing your purchase.",
        "You may also want to choose a special notebook or journal for reflections, practice notes, and questions throughout your Reiki Rising journey.",
        "Your enrollment also includes a complimentary 45-minute private session with Kate. You can choose to focus on receiving Reiki, personal guidance, practice support, business support or integration.",
        "You'll receive another email closer to the start date with preparation guidance, the Telegram community link, and everything you need for your first week.",
      ].filter(Boolean) as string[],
      href: portalHref,
      hrefLabel: hasTemporaryPassword
        ? "Open Portal Login"
        : portalAccess?.setupUrl
          ? "Choose a New Password"
          : "Open Portal Login",
      extraLinks: [
        {
          label: "Join Weekly Google Meet",
          href: reikiRisingLiveCalls.meetHref,
        },
        {
          label: "Add Weekly Calls to Google Calendar",
          href: reikiRisingGoogleCalendarHref,
        },
        {
          label: "Purchase Reiki Level 1 & 2 Textbook",
          href: "https://www.reiki.org/store/books/reiki-healing-touch",
        },
        {
          label: "Reset or Change Your Password",
          href: `${siteUrl}/forgot-password`,
        },
      ],
      calendarAttachment: reikiRisingCalendarAttachment,
    };
  }

  return {
    subject: `Your purchase is confirmed`,
    intro: `Your payment for ${title} has been received.`,
    detailLines,
    reminderLines: [
      "A Stripe receipt should also arrive separately at this email address.",
    ],
    href: `${env.siteUrl}${site.links.courses}`,
    hrefLabel: "Browse offers",
  };
}

function getOwnerPurchaseSummary(
  purchaseType: string | undefined,
  eventSlug: string | undefined,
  offerSlug: string | undefined,
  optionKey: string | undefined,
) {
  if (purchaseType === "reiki_master_program") return "Reiki Rising Master Teacher Program";
  if (purchaseType === "reiki_master_bridge") return "Holy Fire® III Bridge Training";
  if (purchaseType === "event") {
    const event = eventSlug
      ? eventEmailContent[eventSlug as keyof typeof eventEmailContent]
      : undefined;

    return event?.title || "Event ticket";
  }

  const offer = offerSlug ? getOfferBySlug(offerSlug) : undefined;
  const option = offer?.purchaseOptions?.find((item) => item.key === optionKey);

  if (offer?.slug === "sound-training") {
    return offer.name;
  }

  return option?.label || offer?.name || "Website purchase";
}

function formatAmount(amountTotal?: number | null, currency?: string | null) {
  if (amountTotal == null || !currency) {
    return "";
  }

  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: currency.toUpperCase(),
  }).format(amountTotal / 100);
}

function getGiftCertificateAmountLabel(
  optionKey: string | undefined,
  fallbackAmountLabel: string,
) {
  const offer = getOfferBySlug("gift-certificate");
  const option = offer?.purchaseOptions?.find((item) => item.key === optionKey);

  return option?.priceLabel || fallbackAmountLabel || "Gift Certificate";
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}
