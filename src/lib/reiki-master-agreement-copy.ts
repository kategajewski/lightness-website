import { formatReikiMasterMoney } from "@/lib/reiki-master-program";
import type { ReikiMasterSelectedAgreement } from "@/lib/reiki-master-selected-agreement";

export type ReikiMasterAgreementCopyInput = {
  document: string; version: string; acceptedAt?: string; name?: string;
  totalTuitionCents?: number; paymentsCents?: readonly number[]; title?: string;
  documentFormat?: "json" | "bridge_text"; stage?: "prepared" | "accepted";
  recordKind?: "enrollment_agreement" | "billing_schedule";
  electronicConsent?: { version: string; consentedAt: string; pdfRequestedAt: string; pdfAccessConfirmed: true };
};

function selectedAgreementBlocks(document: ReikiMasterSelectedAgreement, input: ReikiMasterAgreementCopyInput) {
  const selected = document.selectedEnrollment;
  const quote = selected?.quote;
  const disclosure = selected?.disclosure;
  const address = selected?.student?.address;
  const amounts = quote?.paymentsCents;
  const full = quote?.option === "full";
  const validMoney = (value: unknown): value is number => Number.isSafeInteger(value) && Number(value) >= 0;
  if (document.selectedAgreementSchema !== 1 || !/^[a-f0-9]{64}$/i.test(document.baseAgreementHash || "")
    || !Number.isFinite(Date.parse(document.preparedAt)) || !Number.isFinite(Date.parse(document.expiresAt))
    || Date.parse(document.expiresAt) <= Date.parse(document.preparedAt)
    || !quote || !disclosure || !address || quote.currency !== "usd"
    || !["early_bird", "regular"].includes(quote.phase) || !["full", "plan-4", "plan-6", "plan-8"].includes(quote.option)
    || quote.installmentCount !== (full ? 1 : Number(quote.option.slice(5)))
    || !Array.isArray(amounts) || amounts.length !== quote.installmentCount || amounts.some(amount => !validMoney(amount) || amount <= 0)
    || amounts[0] !== quote.initialPaymentCents || amounts.reduce((sum, amount) => sum + amount, 0) !== quote.totalCents
    || ![disclosure.cashPriceCents, disclosure.initialPaymentCents, disclosure.amountFinancedCents, disclosure.financeChargeCents, disclosure.totalFuturePaymentsCents, disclosure.totalSalePriceCents].every(validMoney)
    || disclosure.initialPaymentCents !== quote.initialPaymentCents || disclosure.totalSalePriceCents !== quote.totalCents
    || disclosure.cashPriceCents + disclosure.financeChargeCents !== quote.totalCents
    || disclosure.amountFinancedCents !== (full ? 0 : disclosure.cashPriceCents - quote.initialPaymentCents)
    || disclosure.totalFuturePaymentsCents !== amounts.slice(1).reduce((sum, amount) => sum + amount, 0)
    || disclosure.amountFinancedCents + disclosure.financeChargeCents !== disclosure.totalFuturePaymentsCents
    || (full ? disclosure.aprPercent !== null || disclosure.aprDisplay !== null || disclosure.financeChargeCents !== 0
      : !Number.isFinite(disclosure.aprPercent) || Number(disclosure.aprPercent) < 0 || disclosure.aprDisplay !== Number(disclosure.aprPercent).toFixed(2))
    || typeof selected.student.fullName !== "string" || !selected.student.fullName || typeof selected.student.email !== "string" || !selected.student.email
    || Object.values(address).some(value => typeof value !== "string") || !address.line1 || !address.city || !address.country
    || !Array.isArray(selected.estimatedPayments) || selected.estimatedPayments.length !== amounts.length
    || selected.estimatedPayments.some((payment, index) => payment.number !== index + 1 || payment.amountCents !== amounts[index] || !Number.isFinite(Date.parse(payment.estimatedAt)) || !payment.estimatedDate)
    || !selected.paymentTiming || !selected.electronicDelivery?.version || !selected.electronicDelivery.text) throw new Error("The retained selected agreement is incomplete or invalid");
  if ((input.name && input.name !== selected.student.fullName) || (input.totalTuitionCents !== undefined && input.totalTuitionCents !== quote.totalCents)
    || (input.paymentsCents && JSON.stringify(input.paymentsCents) !== JSON.stringify(amounts))) throw new Error("The retained selected agreement and payment schedule do not match");
  const addressText = [address.line1, address.line2, [address.city, address.region, address.postalCode].filter(Boolean).join(", "), address.country].filter(Boolean).join("\n");
  return [
    "Your selected agreement details",
    `Student: ${selected.student.fullName}\nEmail: ${selected.student.email}\nMailing address:\n${addressText}`,
    `Draft prepared at: ${document.preparedAt}\nDraft acceptance deadline: ${document.expiresAt}\nTuition period: ${quote.phase === "early_bird" ? "Early bird" : "Regular"}`,
    ...(full ? ["Your selected tuition", `Paid-in-full tuition: ${formatReikiMasterMoney(quote.totalCents)}\nPayment due when enrollment is completed.`]
      : [
        "Your selected financial disclosure",
        `ANNUAL PERCENTAGE RATE: ${disclosure.aprDisplay}%`,
        `FINANCE CHARGE: ${formatReikiMasterMoney(disclosure.financeChargeCents)}`,
        `Amount financed: ${formatReikiMasterMoney(disclosure.amountFinancedCents)}\nTotal of future payments: ${formatReikiMasterMoney(disclosure.totalFuturePaymentsCents)}\nTotal sale price: ${formatReikiMasterMoney(disclosure.totalSalePriceCents)}, including your ${formatReikiMasterMoney(disclosure.initialPaymentCents)} initial payment.\nLate fee: $0.`,
        "APR expresses the included installment cost as a yearly comparison rate using regular monthly intervals. It adds no charge to your agreed total.",
        "Itemization of amount financed",
        `Cash tuition: ${formatReikiMasterMoney(disclosure.cashPriceCents)}\nInitial payment applied to cash tuition: ${formatReikiMasterMoney(disclosure.initialPaymentCents)}\nAmount financed: ${formatReikiMasterMoney(disclosure.amountFinancedCents)}\nThe ${formatReikiMasterMoney(disclosure.financeChargeCents)} finance charge is included in the future payments. No additional installment fee, insurance charge or security interest is included.`,
      ]),
    "Estimated payment dates",
    selected.paymentTiming,
    selected.estimatedPayments.map(payment => `${payment.number === 1 ? "At enrollment" : `Monthly installment ${payment.number}`} (estimated ${payment.estimatedDate} ET): ${formatReikiMasterMoney(payment.amountCents)}`).join("\n"),
    "Electronic records and document access",
    selected.electronicDelivery.text,
  ];
}

export function renderReikiMasterAgreementCopy(input: ReikiMasterAgreementCopyInput) {
  if ((input.stage === "accepted" && !input.acceptedAt) || (input.acceptedAt && !Number.isFinite(Date.parse(input.acceptedAt)))) throw new Error("A recorded acceptance time is required for an accepted agreement");
  const isAccepted = Boolean(input.acceptedAt) && input.stage !== "prepared";
  const billing = input.recordKind === "billing_schedule";
  const schedule = input.paymentsCents;
  const complimentaryBridge = input.documentFormat === "bridge_text" && input.totalTuitionCents === 0 && schedule?.length === 1 && schedule[0] === 0;
  if (schedule && (schedule.some((amount) => !Number.isSafeInteger(amount) || amount < 0 || (amount === 0 && !complimentaryBridge)) || schedule.reduce((sum, amount) => sum + amount, 0) !== input.totalTuitionCents)) throw new Error("The retained payment schedule is invalid");
  const details = [
    input.name ? `Student: ${input.name}` : undefined,
    input.acceptedAt ? `Accepted at: ${input.acceptedAt}` : undefined,
    typeof input.totalTuitionCents === "number" ? `Full tuition: ${formatReikiMasterMoney(input.totalTuitionCents)}` : undefined,
    schedule ? `Selected schedule:\n${schedule.map((amount, index) => `Payment ${index + 1}${index === 0 ? " at enrollment" : " monthly"}: ${formatReikiMasterMoney(amount)}`).join("\n")}` : undefined,
  ];
  if (input.documentFormat === "bridge_text") {
    // Bridge orders retain their quoted plain-text document. Never substitute
    // today's terms or infer this format for a malformed Master JSON record.
    const blocks = input.document.replace(/\r\n?/g, "\n").split("\n\n");
    if (blocks[0] !== "Holy Fire III Bridge Training: separate purchase agreement" || !input.version || /[\r\n]/.test(input.version) || blocks[1] !== `Agreement version: ${input.version}` ||
      !/^Selected option: (Live group|Private appointment|Recorded education with approved Placement arrangements)$/.test(blocks[2] || "") || !blocks[3]?.startsWith("Selected amount: ") || blocks.length < 6) throw new Error("The retained Bridge agreement is invalid");
    if (typeof input.totalTuitionCents === "number") {
      const quotedAmount = input.totalTuitionCents === 0 ? "Complimentary confirmed group enrollment bonus" : formatReikiMasterMoney(input.totalTuitionCents);
      if (blocks[3] !== `Selected amount: ${quotedAmount}` || (input.totalTuitionCents === 0 && blocks[2] !== "Selected option: Live group")) throw new Error("The retained Bridge quote is invalid");
    }
    return [blocks[0], "Be The Lightness Inc.", blocks[1], ...details, ...blocks.slice(2)].filter(Boolean).join("\n\n");
  }
  const retained = JSON.parse(input.document) as { version?: unknown; sections?: { title?: unknown; paragraphs?: unknown }[]; checkoutAcknowledgments?: unknown; operatorAddress?: unknown; selectedAgreementSchema?: unknown; selectedEnrollment?: unknown };
  if (retained.version !== input.version || !Array.isArray(retained.sections)) throw new Error("The retained agreement is invalid");
  const sections = retained.sections.map((section) => {
    if (typeof section.title !== "string" || !Array.isArray(section.paragraphs) || section.paragraphs.some((paragraph) => typeof paragraph !== "string")) throw new Error("The retained agreement is incomplete");
    return `${section.title}\n\n${section.paragraphs.join("\n\n")}`;
  });
  const selected = retained.selectedAgreementSchema !== undefined || retained.selectedEnrollment !== undefined
    ? selectedAgreementBlocks(retained as ReikiMasterSelectedAgreement, input) : [];
  if (isAccepted && selected.length && !input.electronicConsent) throw new Error("The retained electronic delivery receipt is required");
  if (input.electronicConsent && (!isAccepted || !selected.length || input.electronicConsent.pdfAccessConfirmed !== true
    || input.electronicConsent.version !== (retained as ReikiMasterSelectedAgreement).selectedEnrollment.electronicDelivery.version
    || !Number.isFinite(Date.parse(input.electronicConsent.consentedAt)) || !Number.isFinite(Date.parse(input.electronicConsent.pdfRequestedAt))
    || Date.parse(input.electronicConsent.consentedAt) !== Date.parse(input.acceptedAt!)
    || Date.parse(input.electronicConsent.pdfRequestedAt) < Date.parse((retained as ReikiMasterSelectedAgreement).preparedAt)
    || Date.parse(input.electronicConsent.pdfRequestedAt) > Date.parse(input.acceptedAt!)
    || Date.parse(input.acceptedAt!) > Date.parse((retained as ReikiMasterSelectedAgreement).expiresAt))) throw new Error("The retained electronic delivery receipt is invalid");
  return [
    input.title || (billing ? "Your Reiki Rising payment schedule" : "Reiki Rising: Usui / Holy Fire III Reiki Master Teacher Program"),
    "Be The Lightness Inc.",
    typeof retained.operatorAddress === "string" ? `Seller address: ${retained.operatorAddress}` : undefined,
    billing ? `Payment schedule confirmation version: ${input.version}` : `Enrollment agreement version: ${input.version}`,
    billing ? "Confirmed billing record. Retain this separately from your accepted enrollment agreement."
      : isAccepted ? "Accepted enrollment agreement."
      : "Prepared review copy. This document does not record acceptance, reserve a place or confirm payment.",
    ...details,
    ...selected,
    ...sections,
    !billing && Array.isArray(retained.checkoutAcknowledgments) ? `${isAccepted ? "Acknowledgments accepted" : "Acknowledgments to review"}:\n${retained.checkoutAcknowledgments.filter((item) => typeof item === "string").map((item) => `- ${item}`).join("\n")}` : undefined,
    input.electronicConsent ? `Electronic delivery receipt:\nConsent version: ${input.electronicConsent.version}\nConsent recorded at: ${input.electronicConsent.consentedAt}\nPDF access request recorded at: ${input.electronicConsent.pdfRequestedAt}\nThe student confirmed that they opened the PDF and could save or print it. The request record alone does not verify human reading.` : undefined,
    billing ? "Keep this billing confirmation with your retained enrollment agreement. Questions: kate@bethelightness.com."
      : "Please retain this agreement with your confirmation. Master tuition and separately purchased Bridge Training are handled independently. Written questions or cancellation requests: kate@bethelightness.com.",
  ].filter(Boolean).join("\n\n");
}
