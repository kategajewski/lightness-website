import { formatReikiMasterMoney } from "@/lib/reiki-master-program";
import type { ReikiMasterAdmissionMethod } from "@/lib/reiki-master-admission";

export const reikiMasterMessageKinds = ["application_receipt", "invitation", "welcome", "agreement_copy", "bridge", "payment_failed", "payment_confirmed"] as const;
export type ReikiMasterMessageKind = typeof reikiMasterMessageKinds[number];
export type ReikiMasterMessageData = {
  name?: string;
  admissionMethod?: ReikiMasterAdmissionMethod;
  programUrl?: string;
  portalUrl?: string;
  accountSetup?: "new_setup" | "existing_login";
  invitationUrl?: string;
  paymentUpdateUrl?: string;
  bridgeOption?: "group" | "private" | "recorded";
  amountCents?: number;
  bridgeRequirement?: "needs_bridge" | "already_qualified";
  bonusKind?: "none" | "group_bridge" | "private_30_minutes";
  paymentOption?: string;
  totalTuitionCents?: number;
  paymentScheduleCents?: readonly number[];
  agreementText?: string;
  agreementVersion?: string;
  agreementAcceptedAt?: string;
};

export type ReikiMasterMessage = { subject: string; text: string };

function amount(cents: number | undefined) {
  return typeof cents === "number" && Number.isSafeInteger(cents) && cents > 0 ? formatReikiMasterMoney(cents) : undefined;
}

function safeLink(candidate: string | undefined, fallback: string) {
  if (!candidate) return fallback;
  try {
    const url = new URL(candidate);
    if ((url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password) return url.href;
  } catch { /* Use the public fallback rather than place an invalid link in a message. */ }
  return fallback;
}

function greeting(name: string | undefined) {
  const clean = name?.replace(/[\r\n\t]+/g, " ").trim().slice(0, 80);
  return clean ? `Hi ${clean},` : "Hi there,";
}

function bonusText(kind: ReikiMasterMessageData["bonusKind"]) {
  if (kind === "group_bridge") return "Your confirmed founding enrollment bonus gives you the option of complimentary group Bridge Training. Taking the Bridge is optional. The bonus applies to the group option and is separate from the private 45-minute Personal Integration Session included for every student.";
  if (kind === "private_30_minutes") return "Your confirmed founding enrollment bonus includes an additional private 30-minute Reiki or coaching session with me. This is separate from your included 45-minute Personal Integration Session.";
  return undefined;
}

function paymentText(data: ReikiMasterMessageData) {
  const total = amount(data.totalTuitionCents);
  const schedule = data.paymentScheduleCents;
  if (!total || !schedule?.length || !schedule.every((entry) => Number.isSafeInteger(entry) && entry > 0) || schedule.reduce((sum, entry) => sum + entry, 0) !== data.totalTuitionCents) return undefined;
  if (schedule.length === 1) return `Your selected tuition is ${total}, paid in full.`;
  const first = formatReikiMasterMoney(schedule[0]);
  const last = formatReikiMasterMoney(schedule[schedule.length - 1]);
  const differs = schedule[schedule.length - 1] !== schedule[0];
  return `Your selected tuition is ${total} in ${schedule.length} monthly payments. Your first payment is ${first}.${differs ? ` The final payment is ${last} to match the exact tuition total.` : ""} Your agreed schedule may continue after the program concludes and ends after the final scheduled payment.`;
}

// Pure proposed dialogue for review and the gated delivery adapter. Calling this
// function does not send email, accept an agreement, charge or grant access.
export function createReikiMasterMessage(kind: ReikiMasterMessageKind, data: ReikiMasterMessageData = {}): ReikiMasterMessage {
  if (["invitation", "welcome", "bridge"].includes(kind) && !["needs_bridge", "already_qualified"].includes(data.bridgeRequirement ?? "")) throw new Error("Reviewed Placement history is required for this message");
  if (data.admissionMethod !== undefined && !["owner_review", "certificate_self_enrollment"].includes(data.admissionMethod)) throw new Error("Unknown enrollment route");
  const selfEnrollment = data.admissionMethod === "certificate_self_enrollment";
  if (data.accountSetup !== undefined && !["new_setup", "existing_login"].includes(data.accountSetup)) throw new Error("Unknown student account setup");
  const program = safeLink(data.programUrl, "https://bethelightness.com/reiki-master-program");
  const portal = safeLink(data.portalUrl, "https://bethelightness.com/account");
  const invite = safeLink(data.invitationUrl, program);
  const updatePayment = safeLink(data.paymentUpdateUrl, "mailto:kate@bethelightness.com");
  const hello = greeting(data.name);
  const accountLink = `${data.accountSetup === "new_setup" ? "Set up" : "Open"} your student account here:\n${portal}`;
  const accountInstructions = data.accountSetup === "new_setup"
    ? "Use the secure link in this email to create your password and open your student account. Your access belongs to the email used for your enrollment."
    : data.accountSetup === "existing_login"
      ? "Your training has been added to your existing student account. Sign in with your usual email and password."
      : "If you’re new, use the secure setup link in this email to create your password. If you already have a student account, sign in with your usual email and password.";
  const signoff = "With love,\nKate\nThe Lightness of Being\nkate@bethelightness.com";
  let subject: string;
  let paragraphs: Array<string | undefined>;

  switch (kind) {
    case "application_receipt":
      subject = selfEnrollment ? "Your Reiki Rising enrollment details are saved" : "I’ve received your Reiki Rising application";
      paragraphs = [hello, selfEnrollment ? "Your Reiki II certificate upload and training answers have been saved for the Reiki Rising Usui / Holy Fire® III Reiki Master Teacher Program." : "Thank you for sharing a little of your Reiki path with me. I’ve received your application for the Reiki Rising Usui / Holy Fire® III Reiki Master Teacher Program.", selfEnrollment ? "You can continue to review tuition and the complete enrollment agreement before choosing to pay. The upload records your document; it does not mean Kate has verified it or personally reviewed your training. Bridge Training remains optional." : "I’ll review your Reiki training and follow up personally about your next steps. If you trained in another Reiki lineage, we can also discuss the optional Holy Fire® III Bridge Training. Taking the Bridge is not a condition of Master enrollment.", selfEnrollment ? "Saving these details does not confirm paid enrollment, reserve a place or secure a first-three enrollment bonus. No payment has been collected." : "Your application begins that conversation. It does not confirm admission, reserve a place or secure a first-three enrollment bonus. No payment has been collected.", `You can return to the program details here:\n${program}`, "If another question comes up, you’re welcome to reply to this email.", signoff];
      break;
    case "invitation":
      subject = selfEnrollment ? "Continue your Reiki Rising enrollment" : "Your invitation to Reiki Rising";
      paragraphs = [hello, selfEnrollment ? "Thank you for sharing your Reiki journey. Your certificate upload and training answers have been saved. You can now review your tuition options and agreement before choosing to complete enrollment. Uploading a certificate does not mean it has been verified by Kate." : "Thank you for sharing your Reiki journey with me. After reviewing your training, I’d love to invite you to take the next step toward joining our founding Master Teacher cohort.", data.bridgeRequirement === "needs_bridge" ? "If you would like an introduction to Holy Fire® III before Master training, you may choose the optional Bridge Training. It includes educational preparation and the opportunity to receive Holy Fire® III Level I & II Placements. The live group meets January 19, 2027, from 7–9 PM ET. If you choose it, complete its preparation and Placements by January 25. We’ll confirm arrangements before a separate purchase. You can enroll in the Master Program without taking the Bridge." : selfEnrollment ? "You indicated that you have already received Holy Fire® III Reiki Level I & II Placements. Additional Bridge Training is not needed for the Master Program." : "You have already received Holy Fire® III Reiki Level I & II Placements. Additional Bridge Training is not needed for the Master Program.", "Your personal enrollment page brings together the tuition options, participation requirements and full enrollment agreement. Please take time to read them before choosing to enroll.", `Review your invitation here:\n${invite}`, "The cohort is limited to 12 students. An invitation alone does not reserve a place or confirm an enrollment bonus. Your enrollment confirmation will explain what is included once enrollment and payment have been verified.", "If you have a question before deciding, reply here and we can talk it through.", signoff];
      break;
    case "payment_confirmed":
      subject = "Your Reiki Rising enrollment is confirmed";
      paragraphs = [hello, "Your enrollment in the Reiki Rising Usui / Holy Fire® III Reiki Master Teacher Program is confirmed. I’m so grateful for your trust and look forward to sharing this journey with you.", paymentText(data), bonusText(data.bonusKind), "Your welcome email and enrollment agreement copy include your next steps and student portal guidance.", `Your student account:\n${portal}`, "If you have any trouble finding those messages, reply here before attempting another payment.", signoff];
      break;
    case "welcome":
      subject = "Welcome to Reiki Rising";
      paragraphs = [
        hello,
        "You’re in! I’m so happy to welcome you to the Reiki Rising Master Teacher Program.",
        "Thank you for saying yes to this next chapter of your Reiki journey. Over these 18 weeks, we’ll deepen our practice, learn from one another and give you space to grow into your own voice as a teacher. I can’t wait to share it with you.",
        `For now, there’s just one thing to do:\n${portal}`,
        data.accountSetup === "new_setup"
          ? "Create your password using the link above, then take a look around your student portal. Use the email address you enrolled with."
          : data.accountSetup === "existing_login"
            ? "Sign in with your usual email and password, then take a look around your student portal."
            : "Open your student portal using the link above. If you’re new, create your password; if you already have an account, use your usual login.",
        "We begin January 28, 2027, with your first prerecorded teaching. Our first live gathering is Wednesday, February 3, from 7–8 PM ET. I’ll send the joining details about a week before we meet.",
        "Your portal will be our home for teachings, community updates and the practical details as they become available.",
        data.agreementText ? "Your enrollment agreement is attached for your records." : undefined,
        "For now, take a breath and let yourself celebrate this step. I’m so glad you’re here.",
        "If anything comes up before we begin, you’re always welcome to reply.",
        signoff,
      ];
      break;
    case "agreement_copy":
      subject = "Your Reiki Rising enrollment agreement";
      paragraphs = [hello, "Here is a copy of your Reiki Rising Master Teacher Program enrollment agreement for your records.", data.agreementVersion ? `Agreement version: ${data.agreementVersion}` : undefined, data.agreementAcceptedAt ? `Acceptance recorded: ${data.agreementAcceptedAt}` : undefined, paymentText(data), data.agreementText || "The complete agreement accepted during enrollment will be included here. No agreement has been accepted in this preview.", "Master tuition and separately purchased Bridge Training are handled independently. Please keep the agreement and confirmation for each purchase with your records.", "If you need to make a written cancellation or refund request, contact me at kate@bethelightness.com.", signoff];
      break;
    case "bridge": {
      const qualified = data.bridgeRequirement === "already_qualified";
      const purchased = !qualified && data.bridgeOption && typeof data.amountCents === "number";
      if (purchased && !((data.bridgeOption === "group" && (data.amountCents === 11100 || (data.amountCents === 0 && data.bonusKind === "group_bridge"))) || (data.bridgeOption === "private" && data.amountCents === 22200) || (data.bridgeOption === "recorded" && data.amountCents === 11100))) throw new Error("Verified Bridge purchase price does not match the selected option");
      subject = qualified ? "Your Reiki Rising preparation" : purchased ? data.amountCents === 0 ? "Your complimentary group Bridge Training" : "Your Bridge Training confirmation and preparation" : "Your Holy Fire® III Bridge Training preparation";
      paragraphs = [
        hello,
        qualified ? "You have already received Holy Fire® III Reiki Level I & II Placements. No Bridge purchase is needed for the Master Program. The Bridge is optional for all Master applicants." : "Holy Fire® III Bridge Training is an optional addition for practitioners whose Reiki I & II training was in another lineage. It offers an introduction to Holy Fire® III and the opportunity to receive its Level I & II Placements before Master training. Taking the Bridge is not required for Master enrollment or certification.",
        purchased ? `Your ${data.bridgeOption === "private" ? "private Bridge appointment" : data.bridgeOption === "recorded" ? "recorded Bridge education with approved Placement arrangements" : "live group Bridge Training"} is confirmed. ${data.amountCents === 0 ? "Your verified founding enrollment bonus covers the group option." : `Your separate Bridge payment is ${formatReikiMasterMoney(data.amountCents!)}.`} This does not replace Master Program enrollment.` : undefined,
        qualified ? "Your first Master module opens January 28. You’ll find the preparation details for your cohort in your student portal." : data.bridgeOption === "private" ? "Your private appointment follows the arrangements confirmed with me before your purchase. Complete all required preparation and Level I & II Placements by January 25, 2027. Please give at least 24 hours’ notice if you need to cancel or reschedule, with reasonable emergency exceptions at my discretion." : data.bridgeOption === "recorded" ? "The educational recording is available January 20. Follow the Placement arrangements reviewed with me before your purchase and complete all required preparation and Level I & II Placements by January 25, 2027. The educational recording alone does not complete the Placement requirement." : "The live group training takes place online on Tuesday, January 19, 2027, from 7–9 PM ET. Live registration closes that day at 5 PM ET. The educational recording is available January 20. If you choose this Bridge Training, complete its preparation and Level I & II Placements by January 25.",
        !qualified && !purchased ? "Founding cohort Bridge tuition is $111 for the live group option or recorded educational material with approved Placement arrangements. Private Bridge Training is $222 by appointment. The alternative method for receiving Placements remains pending teaching-guideline confirmation, so a recording alone does not complete the Placement requirement." : undefined,
        data.bonusKind === "group_bridge" ? "Your confirmed founding enrollment bonus covers the optional group Bridge option if you choose to attend. It does not cover private Bridge Training." : undefined,
        !qualified ? "Your separately purchased Bridge Training and Master Program tuition have independent refund eligibility. Starting services for one purchase does not change the refund eligibility of the other." : undefined,
        !qualified && data.agreementText ? "A copy of your separate Bridge purchase agreement is included with this message for your records." : undefined,
        data.accountSetup ? accountLink : undefined,
        data.accountSetup ? accountInstructions : undefined,
        "Reply here if you need to discuss your preparation or attendance.",
        signoff,
      ];
      break;
    }
    case "payment_failed":
      subject = "A quick note about your Reiki Rising payment";
      paragraphs = [hello, "Your scheduled Reiki Rising tuition payment was unsuccessful. Please review your payment details so we can keep your agreed schedule on track.", `Update your payment details here:\n${updatePayment}`, "You have a seven-calendar-day grace period to resolve the outstanding payment. No late fee will be charged.", "If the payment is still unresolved after the grace period, access to course materials, live sessions, Telegram guidance and private sessions may be temporarily suspended. Access will be restored once the overdue payment is resolved or an alternative arrangement has been approved by me.", "If you’re experiencing financial hardship, please reply so we can talk about your circumstances. You do not need to navigate it without a conversation.", "An agreed payment plan may continue after the program concludes. You do not need to pay the entire tuition balance before receiving your certificate when your training and practice-log requirements have been completed and approved.", signoff];
      break;
    default:
      throw new Error("Unknown Reiki Master message kind");
  }
  return { subject, text: paragraphs.filter((paragraph): paragraph is string => Boolean(paragraph)).join("\n\n") };
}
