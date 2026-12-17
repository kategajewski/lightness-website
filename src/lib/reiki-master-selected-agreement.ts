import { quoteReikiMasterTuitionForPhase, type ReikiMasterPaymentOption } from "@/lib/reiki-master-enrollment";
import { reikiMasterTuition } from "@/lib/reiki-master-program";

export const REIKI_MASTER_AGREEMENT_SCHEMA = 1 as const;
export const REIKI_MASTER_ELECTRONIC_DELIVERY_VERSION = "2026-12-16-1";
export const REIKI_MASTER_OPERATOR_ADDRESS = "Be The Lightness Inc., 98 Medford Ave, Patchogue, NY 11772, United States";
export const REIKI_MASTER_PAYMENT_TIMING_TEXT = "Your first payment is due when you complete enrollment. Further payments are due monthly based on when that payment is completed. The calendar dates shown before payment are estimates in Eastern Time. Your confirmation will include your verified billing schedule. Actual payment completion can occur later if a scheduled charge is unsuccessful.";
export const REIKI_MASTER_ELECTRONIC_DELIVERY_TEXT = "Electronic delivery covers this enrollment's agreement, financial disclosures, payment schedules and confirmations. You need an email address, a browser that supports this enrollment form and a PDF viewer that lets you open, save or print these records. Open the prepared PDF before continuing and retain a copy. You may request a paper copy at no charge, update your contact details or withdraw consent for future electronic delivery by emailing kate@bethelightness.com or writing to Be The Lightness Inc., 98 Medford Ave, Patchogue, NY 11772. Withdrawing consent does not by itself cancel enrollment or your payment obligation.";
export const REIKI_MASTER_ELECTRONIC_DELIVERY_ACKNOWLEDGMENT = "I opened the PDF and can save or print it. I consent to receive these records electronically and to sign this enrollment agreement electronically.";

export type ReikiMasterAgreementAddress = {
  line1: string;
  line2: string;
  city: string;
  region: string;
  postalCode: string;
  country: string;
};
export type ReikiMasterAgreementDetails = { fullName: string; address: ReikiMasterAgreementAddress };
export type ReikiMasterAgreementField = "agreementFullName" | "agreementAddressLine1" | "agreementAddressLine2" | "agreementAddressCity" | "agreementAddressRegion" | "agreementAddressPostalCode" | "agreementAddressCountry";
export class ReikiMasterAgreementValidationError extends Error {
  readonly fieldErrors: Partial<Record<ReikiMasterAgreementField, string>>;
  constructor(fieldErrors: Partial<Record<ReikiMasterAgreementField, string>>) {
    super("Please check your name and mailing address before preparing your agreement.");
    this.name = "ReikiMasterAgreementValidationError";
    this.fieldErrors = fieldErrors;
  }
}

export function parseReikiMasterAgreementDetails(form: Pick<FormData, "get">): ReikiMasterAgreementDetails {
  const errors: Partial<Record<ReikiMasterAgreementField, string>> = {};
  function field(key: ReikiMasterAgreementField, label: string, minimum: number, maximum: number) {
    const raw = form.get(key);
    const value = typeof raw === "string" ? raw.trim().replace(/\s+/g, " ") : "";
    if (typeof raw === "string" && /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(raw)) errors[key] = `Enter a valid ${label}.`;
    else if (value.length < minimum || value.length > maximum) errors[key] = minimum ? `Enter your ${label}.` : `Keep ${label} within ${maximum} characters.`;
    return value;
  }
  const fullName = field("agreementFullName", "full name", 2, 160);
  const address: ReikiMasterAgreementAddress = {
    line1: field("agreementAddressLine1", "street address", 2, 180),
    line2: field("agreementAddressLine2", "apartment or unit", 0, 120),
    city: field("agreementAddressCity", "city or locality", 1, 100),
    region: field("agreementAddressRegion", "state, province or region", 0, 100),
    postalCode: field("agreementAddressPostalCode", "ZIP or postal code", 0, 24),
    country: field("agreementAddressCountry", "country", 2, 80),
  };
  if (/^(us|usa|united states|united states of america)$/i.test(address.country)) {
    if (!address.region) errors.agreementAddressRegion = "Enter your state.";
    if (!/^\d{5}(?:-\d{4})?$/.test(address.postalCode)) errors.agreementAddressPostalCode = "Enter a valid ZIP code.";
  }
  if (Object.keys(errors).length) throw new ReikiMasterAgreementValidationError(errors);
  return { fullName, address };
}

export type ReikiMasterFinancialDisclosure = {
  cashPriceCents: number;
  initialPaymentCents: number;
  amountFinancedCents: number;
  financeChargeCents: number;
  totalFuturePaymentsCents: number;
  totalSalePriceCents: number;
  aprPercent: number | null;
  aprDisplay: string | null;
  aprBasis: "regular_monthly_intervals";
};

// Solve the equal-month cashflow equation; retain its full precision and round
// only the displayed APR. This calculation does not add interest to the price.
function annualPercentageRate(principal: number, futurePayments: readonly number[]) {
  if (!Number.isSafeInteger(principal) || principal <= 0 || !futurePayments.length) throw new Error("Invalid financed tuition.");
  const sum = futurePayments.reduce((total, amount) => total + amount, 0);
  if (sum < principal) throw new Error("Invalid financed tuition.");
  if (sum === principal) return 0;
  const presentValue = (rate: number) => futurePayments.reduce((total, amount, index) => total + amount / (1 + rate) ** (index + 1), 0);
  let lower = 0;
  let upper = 1;
  while (presentValue(upper) > principal && upper < 1024) upper *= 2;
  if (presentValue(upper) > principal) throw new Error("Unable to calculate the selected tuition disclosure.");
  for (let index = 0; index < 160; index++) {
    const middle = (lower + upper) / 2;
    if (presentValue(middle) > principal) lower = middle;
    else upper = middle;
  }
  return (lower + upper) / 2 * 12 * 100;
}

export function createReikiMasterFinancialDisclosure(paymentOption: ReikiMasterPaymentOption, phase: "early_bird" | "regular"): ReikiMasterFinancialDisclosure {
  const quote = quoteReikiMasterTuitionForPhase(paymentOption, phase);
  const cashPriceCents = phase === "early_bird" ? reikiMasterTuition.earlyBirdPaidInFullCents : reikiMasterTuition.regularPaidInFullCents;
  const full = quote.installmentCount === 1;
  const financeChargeCents = full ? 0 : quote.totalCents - cashPriceCents;
  if (financeChargeCents < 0) throw new Error("Invalid installment price.");
  const amountFinancedCents = full ? 0 : cashPriceCents - quote.initialPaymentCents;
  const totalFuturePaymentsCents = quote.paymentsCents.slice(1).reduce((sum, amount) => sum + amount, 0);
  if (amountFinancedCents + financeChargeCents !== totalFuturePaymentsCents) throw new Error("The selected financial disclosure does not balance.");
  const aprPercent = full ? null : annualPercentageRate(amountFinancedCents, quote.paymentsCents.slice(1));
  return { cashPriceCents, initialPaymentCents: quote.initialPaymentCents, amountFinancedCents, financeChargeCents, totalFuturePaymentsCents,
    totalSalePriceCents: quote.totalCents, aprPercent, aprDisplay: aprPercent === null ? null : aprPercent.toFixed(2), aprBasis: "regular_monthly_intervals" };
}

export function reikiMasterMonthlyDate(anchor: string | Date, monthOffset: number) {
  const start = new Date(anchor);
  if (!Number.isFinite(start.getTime()) || !Number.isSafeInteger(monthOffset) || monthOffset < 0 || monthOffset > 24) throw new Error("Invalid monthly payment date.");
  const result = new Date(start);
  result.setUTCDate(1);
  result.setUTCMonth(start.getUTCMonth() + monthOffset);
  const lastDay = new Date(Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)).getUTCDate();
  result.setUTCDate(Math.min(start.getUTCDate(), lastDay));
  return result.toISOString();
}

export function formatReikiMasterAgreementDate(value: string) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) throw new Error("Invalid agreement date.");
  return new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", year: "numeric", month: "short", day: "numeric" }).format(date);
}

type RetainedBaseTerms = {
  version: string;
  sections: { title: string; paragraphs: readonly string[] }[];
  checkoutAcknowledgments?: readonly string[];
  [key: string]: unknown;
};
export type ReikiMasterSelectedAgreement = RetainedBaseTerms & {
  selectedAgreementSchema: 1;
  baseAgreementHash: string;
  preparedAt: string;
  expiresAt: string;
  selectedEnrollment: {
    student: { fullName: string; email: string; address: ReikiMasterAgreementAddress };
    quote: ReturnType<typeof quoteReikiMasterTuitionForPhase>;
    disclosure: ReikiMasterFinancialDisclosure;
    estimatedPayments: { number: number; amountCents: number; estimatedAt: string; estimatedDate: string }[];
    paymentTiming: string;
    electronicDelivery: { version: string; text: string };
  };
};

export function createReikiMasterSelectedAgreement(input: {
  baseAgreement: { version: string; hash: string; document: string };
  student: { fullName: string; email: string; address: ReikiMasterAgreementAddress };
  paymentOption: ReikiMasterPaymentOption;
  phase: "early_bird" | "regular";
  preparedAt: string;
  expiresAt: string;
}): ReikiMasterSelectedAgreement {
  const retained = JSON.parse(input.baseAgreement.document) as RetainedBaseTerms;
  if (!/^[a-f0-9]{64}$/i.test(input.baseAgreement.hash) || retained.version !== input.baseAgreement.version || !Array.isArray(retained.sections)) throw new Error("A current base agreement is required.");
  const prepared = Date.parse(input.preparedAt);
  const expiry = Date.parse(input.expiresAt);
  if (!Number.isFinite(prepared) || !Number.isFinite(expiry) || expiry <= prepared || expiry - prepared > 30 * 60_000) throw new Error("The prepared agreement validity is invalid.");
  const detailForm = new FormData();
  detailForm.set("agreementFullName", input.student.fullName);
  for (const [key, field] of Object.entries({ line1: "Line1", line2: "Line2", city: "City", region: "Region", postalCode: "PostalCode", country: "Country" })) detailForm.set(`agreementAddress${field}`, input.student.address[key as keyof ReikiMasterAgreementAddress]);
  const details = parseReikiMasterAgreementDetails(detailForm);
  const email = input.student.email.trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("A matching student email is required.");
  const quote = quoteReikiMasterTuitionForPhase(input.paymentOption, input.phase);
  return {
    ...retained,
    selectedAgreementSchema: REIKI_MASTER_AGREEMENT_SCHEMA,
    baseAgreementHash: input.baseAgreement.hash,
    preparedAt: new Date(prepared).toISOString(),
    expiresAt: new Date(expiry).toISOString(),
    selectedEnrollment: {
      student: { fullName: details.fullName, email, address: details.address },
      quote,
      disclosure: createReikiMasterFinancialDisclosure(input.paymentOption, input.phase),
      estimatedPayments: quote.paymentsCents.map((amountCents, index) => {
        const estimatedAt = reikiMasterMonthlyDate(input.preparedAt, index);
        return { number: index + 1, amountCents, estimatedAt, estimatedDate: formatReikiMasterAgreementDate(estimatedAt) };
      }),
      paymentTiming: REIKI_MASTER_PAYMENT_TIMING_TEXT,
      electronicDelivery: { version: REIKI_MASTER_ELECTRONIC_DELIVERY_VERSION, text: REIKI_MASTER_ELECTRONIC_DELIVERY_TEXT },
    },
  };
}
