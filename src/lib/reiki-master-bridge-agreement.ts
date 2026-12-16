import { formatReikiMasterMoney } from "@/lib/reiki-master-program";

// Proposed separate-purchase terms. These do not accept an agreement or enable
// registration, money collection, formal Placements or appointment booking.
export const reikiMasterBridgeAgreement = {
  version: "2026-12-02-bridge-proposed-3",
  status: "proposed_pending_approval_and_legal_review",
  sections: [
    { title: "Your Bridge Training", paragraphs: [
      "Holy Fire® III Bridge Training is an optional opportunity for Reiki Level II practitioners from other lineages to learn about Holy Fire® III Reiki and receive its Level I & II Placements before the Master Program. It is not a prerequisite for Master Program enrollment or certification.",
      "The live group training is Tuesday, January 19, 2027, from 7–9 PM ET. Live registration closes January 19 at 5 PM ET. The educational recording is available January 20. If you choose Bridge Training, complete the preparation and Level I & II Placements included in that training by January 25.",
      "Private training is by appointment, with the arrangements confirmed by Kate before purchase. Recorded educational training requires separately approved Placement arrangements. An educational recording alone does not complete the Placement requirement.",
    ] },
    { title: "Tuition and separate purchases", paragraphs: [
      "Founding cohort Bridge tuition is $111 for the live group option, $111 for recorded education with approved Placement arrangements or $222 for private training by appointment. The selected option and exact amount are shown before payment.",
      "Bridge Training is an optional separate purchase from Master Program tuition. You may enroll in and complete the Master Program without taking Bridge Training, subject to the Master Program's own eligibility and certification requirements. Purchasing Bridge Training does not enroll you in the Master Program, reserve a Master place or confirm a founding enrollment bonus.",
      "A secure payment page started before the live group registration deadline keeps its quoted Bridge option and price until the expiry shown on that payment page, for up to 31 minutes. New live group payment reservations close January 19 at 5 PM ET. This short checkout window does not extend the January 25 preparation and Placement deadline.",
      "A confirmed complimentary group Bridge bonus applies only to the group option. It does not cover private training or automatically convert to a recorded option. It does not replace the private 45-minute Personal Integration Session included in the Master Program.",
    ] },
    { title: "Refunds and cancellation", paragraphs: [
      "You may request a full refund within 14 calendar days of enrollment in the purchased Bridge Training, provided you have not begun receiving services for that purchase. After that period or commencement of the purchased training, the fee is nonrefundable except where otherwise required by applicable law.",
      "Master tuition and separately purchased Bridge Training have independent refund eligibility. Starting one purchase does not change the refund eligibility of the other.",
      "All cancellation and refund requests must be submitted in writing. Exceptional circumstances, including serious illness, family emergencies or significant personal hardship, may be reviewed individually by Kate.",
    ] },
    { title: "Private appointment changes", paragraphs: [
      "A minimum of 24 hours' notice is required to cancel or reschedule a private Bridge appointment. A late cancellation or missed appointment may result in forfeiture of that scheduled session, with reasonable emergency exceptions at Kate's discretion.",
    ] },
    { title: "Provider cancellation or rescheduling", paragraphs: [
      "If Be The Lightness Inc. cancels the purchased training before it begins, you will receive a full refund. If a class must be rescheduled, an alternative date or appropriate make-up opportunity will be provided.",
      "If the purchased training cannot be completed as promised, an appropriate refund or alternative arrangement will be provided in accordance with applicable law.",
    ] },
  ],
  checkoutAcknowledgments: [
    "I understand my selected Bridge option and its full price, or the confirmed complimentary group entitlement where applicable.",
    "I have reviewed the separate Bridge purchase, refund and private appointment cancellation terms.",
    "I am choosing optional Bridge Training and understand its preparation deadline and Level I & II Placement requirements. An educational recording alone does not complete those Placements. Bridge Training is not required for Master Program enrollment or certification.",
  ],
} as const;

export function reikiMasterBridgeAgreementText(option: "group" | "private" | "recorded", amountCents: number) {
  if (!["group", "private", "recorded"].includes(option) || ![0, 11100, 22200].includes(amountCents) ||
    (option === "private" && amountCents !== 22200) || (option === "recorded" && amountCents !== 11100) || (option === "group" && ![0, 11100].includes(amountCents))) throw new Error("Invalid Bridge agreement quote.");
  return [
    "Holy Fire III Bridge Training: separate purchase agreement",
    `Agreement version: ${reikiMasterBridgeAgreement.version}`,
    `Selected option: ${option === "group" ? "Live group" : option === "private" ? "Private appointment" : "Recorded education with approved Placement arrangements"}`,
    `Selected amount: ${amountCents === 0 ? "Complimentary confirmed group enrollment bonus" : formatReikiMasterMoney(amountCents)}`,
    ...reikiMasterBridgeAgreement.sections.map((section) => `${section.title}\n${section.paragraphs.join("\n\n")}`),
    "Please keep this agreement with your separate Bridge purchase records.",
  ].join("\n\n");
}
