// Owner-confirmed founding-cohort terms. Their status records Kate's decisions,
// not legal clearance or an instruction to enable checkout.
export const reikiMasterEnrollmentTerms = {
  version: "2026-12-16-final-1",
  status: "owner_approved",
  operator: "Be The Lightness Inc.",
  operatorAddress: "98 Medford Ave, Patchogue, NY 11772, United States",
  refundDays: 14,
  missedPaymentGraceDays: 7,
  privateSessionCancellationHours: 24,
  lateFeeCents: 0,
  sections: [
    {
      title: "Your certificate and enrollment details",
      paragraphs: [
        "All students must upload their Reiki II certificate and provide accurate training details before continuing to tuition and payment. You confirm that the certificate belongs to you and that you have completed Reiki Level II or higher.",
        "Students must have six months of Reiki II practice by January 28, 2027. Kate's Reiki Rising students may use the approved practice-period exception when their email matches an existing qualifying student record. This exception does not waive the certificate requirement: Reiki Rising students must still have and upload their certificates. If your details need clarification or you do not have a certificate, contact Kate before paying.",
        "Your certificate is collected privately for program administration. The upload and training answers are student-provided information; continuing to payment does not mean that Kate has personally reviewed or verified the document. Master Teacher certification remains subject to completion of the program's training and practice requirements and Kate's manual review.",
      ],
    },
    {
      title: "Refunds and cancellation",
      paragraphs: [
        "Students may request a full refund within 14 calendar days of enrollment in the purchased training, provided they have not begun receiving services for that purchase.",
        "Master Program tuition and separately purchased Bridge Training are handled independently. Beginning services for a separately purchased Bridge Training does not change Master Program refund eligibility. Beginning Master Program services does not change refund eligibility for a separately purchased Bridge Training. Each purchase is evaluated using its own enrollment date and the services received for that purchase.",
        "After the 14-day cancellation period or commencement of the purchased training, tuition is nonrefundable except where otherwise required by applicable law.",
        "Enrollment reserves a space within an intimate, limited-capacity program and represents a commitment to the complete educational experience.",
        "Missed classes, voluntary withdrawal or failure to complete certification requirements do not automatically entitle a student to a refund.",
        "Exceptional circumstances, including serious illness, family emergencies or significant personal hardship, may be reviewed individually by Kate. All cancellation and refund requests must be submitted in writing.",
      ],
    },
    {
      title: "Optional Bridge Training",
      paragraphs: [
        "Holy Fire® III Bridge Training is optional. Qualified Reiki Level II practitioners from other lineages may enroll in and complete the Master Program without purchasing or attending the Bridge.",
        "The Bridge offers additional Holy Fire® III education and the opportunity to receive Holy Fire® III Reiki Level I & II Placements before Master training. Choosing not to attend does not prevent Master enrollment or certification when the Master Program requirements are met.",
        "If you choose the Bridge, its selected format, tuition, preparation and Placement arrangements are covered by a separate agreement. The January 25 Bridge completion deadline applies only to students who choose that training. Master tuition and Bridge refund eligibility remain independent.",
      ],
    },
    {
      title: "Your secure checkout reservation",
      paragraphs: [
        "When you open a secure payment page, your displayed tuition and a temporary place are held until the expiration shown on that page, for up to 31 minutes.",
        "A valid payment page opened before an early bird or enrollment deadline may be completed at its displayed tuition until that payment page expires, even if the deadline passes meanwhile. New reservations use the current tuition and cannot begin after enrollment closes.",
        "An application or enrollment invitation does not reserve a place. Opening a payment page does not confirm enrollment or an enrollment bonus. Confirmation follows verified successful payment and the required enrollment review.",
      ],
    },
    {
      title: "Payment plan commitment",
      paragraphs: [
        "Payment plans are installments toward the full program tuition rather than cancel-anytime memberships.",
        "Students selecting a payment plan agree to complete all scheduled payments, including installments scheduled after the conclusion of the program.",
        "The selected payment plan has a fixed total and an agreed schedule of four, six or eight monthly payments. The plan ends after its final scheduled payment and does not renew.",
        "No additional discretionary discount or tuition refund is offered solely for paying earlier. Any right to pay early or receive a credit or refund required by applicable law remains protected.",
        "Voluntary withdrawal does not automatically release the student from their remaining financial commitment, subject to applicable law and the agreed enrollment terms.",
      ],
    },
    {
      title: "Your agreement and electronic records",
      paragraphs: [
        "You can download your complete prepared agreement and selected payment disclosure before accepting. Preparing or downloading a document does not accept an agreement, reserve a place or collect payment.",
        "Electronic delivery covers this enrollment's agreement, financial disclosures, payment schedules and confirmations. You need an email address, a browser that supports this enrollment form and a PDF viewer that lets you open, save or print these records. Open the prepared PDF before continuing and retain a copy. You may request a paper copy at no charge, update your contact details or withdraw consent for future electronic delivery by emailing kate@bethelightness.com or writing to Be The Lightness Inc., 98 Medford Ave, Patchogue, NY 11772. Withdrawing consent does not by itself cancel enrollment or your payment obligation.",
        "Before continuing to secure payment, you confirm that you opened the PDF, can save or print it and consent to receive these records electronically and sign the agreement electronically. Your accepted document and the confirmed billing schedule are retained separately from the earlier estimated dates. You receive a copy following verified payment.",
      ],
    },
    {
      title: "Missed payments",
      paragraphs: [
        "If a scheduled payment is unsuccessful, the student will receive an automated notification with instructions to update their payment information. A seven-calendar-day grace period will be provided to resolve the outstanding payment.",
        "If the payment remains unresolved after seven days, access to course materials, live sessions, Telegram guidance and private sessions may be temporarily suspended.",
        "Access will be restored once the overdue payment has been resolved or an alternative payment arrangement has been approved by Kate. No additional late fees will be charged.",
        "Students experiencing financial hardship are encouraged to communicate with Kate before their payment becomes overdue.",
      ],
    },
    {
      title: "Certification and payment plans",
      paragraphs: [
        "Students are not required to pay their entire tuition balance before receiving their Reiki Master Teacher certificate.",
        "Certification is based on successful completion of all required training, live receipt of the Master Practitioner Placement and four Ignitions and submission and approval of Reiki practice logs.",
        "Students may receive their certificates while continuing their agreed payment schedules.",
      ],
    },
    {
      title: "Private session cancellation",
      paragraphs: [
        "A minimum of 24 hours' notice is required to cancel or reschedule a private session. This applies to the included 45-minute Personal Integration Session, complimentary enrollment bonus sessions, private Placement or Ignition make-up sessions and private Bridge Training appointments.",
        "Late cancellations or missed appointments may result in forfeiture of the scheduled session, with reasonable exceptions for emergencies at Kate's discretion.",
      ],
    },
    {
      title: "Program cancellation or rescheduling",
      paragraphs: [
        "If Be The Lightness Inc. cancels the program before commencement, students will receive a full refund.",
        "If an individual class must be rescheduled, an alternative date or appropriate make-up opportunity will be provided.",
        "If the program cannot be completed as promised, an appropriate refund or alternative arrangement will be provided in accordance with applicable law.",
      ],
    },
  ],
  checkoutAcknowledgments: [
    "The full tuition amount.",
    "Their selected payment schedule.",
    "Refund and cancellation terms.",
    "Missed-payment policies.",
    "Attendance and certification requirements.",
    "Bridge Training is optional and any voluntary purchase has separate terms.",
  ],
  agreementCopy: "Students must receive a copy of their enrollment agreement following purchase.",
} as const;
