import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { createHash } from "node:crypto";
import test from "node:test";
import ts from "typescript";

function load(relative, dependencies = {}) {
  const source = ts.transpileModule(fs.readFileSync(new URL(relative, import.meta.url), "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const context = { exports: {}, FormData, Intl, require(name) { assert.ok(name in dependencies, `Unexpected dependency ${name}`); return dependencies[name]; } };
  vm.runInNewContext(source, context);
  return context.exports;
}
const program = load("../src/lib/reiki-master-program.ts");
const enrollment = load("../src/lib/reiki-master-enrollment.ts", {
  "@/lib/reiki-master-program": program,
  "@/lib/reiki-master-local-test": { isReikiMasterLocalTestApproved: () => false },
});
const selected = load("../src/lib/reiki-master-selected-agreement.ts", { "@/lib/reiki-master-enrollment": enrollment, "@/lib/reiki-master-program": program });
const terms = load("../src/lib/reiki-master-enrollment-terms.ts").reikiMasterEnrollmentTerms;
const copy = load("../src/lib/reiki-master-agreement-copy.ts", { "@/lib/reiki-master-program": program });
const baseDocument = JSON.stringify(terms);
const base = { version: terms.version, hash: createHash("sha256").update(baseDocument).digest("hex"), document: baseDocument };
const student = { fullName: "Alex Example", email: "alex@example.test", address: { line1: "123 Example Lane", line2: "", city: "Example City", region: "NY", postalCode: "10001", country: "United States" } };
function draft(option = "plan-6", phase = "early_bird", changes = {}) {
  return selected.createReikiMasterSelectedAgreement({ baseAgreement: base, student, paymentOption: option, phase,
    preparedAt: "2026-12-31T00:15:00.000Z", expiresAt: "2026-12-31T00:30:00.000Z", ...changes });
}

test("all six selected disclosures balance and independently satisfy their APR cashflow", () => {
  const expected = { early_bird: ["81.12", "47.81", "33.89"], regular: ["73.64", "43.48", "30.84"] };
  for (const phase of ["early_bird", "regular"]) for (const [index, count] of [4, 6, 8].entries()) {
    const document = draft(`plan-${count}`, phase);
    const { disclosure: values, quote } = document.selectedEnrollment;
    assert.equal(values.aprDisplay, expected[phase][index]);
    assert.equal(values.financeChargeCents, 20000);
    assert.equal(values.cashPriceCents - values.initialPaymentCents, values.amountFinancedCents);
    assert.equal(values.amountFinancedCents + values.financeChargeCents, values.totalFuturePaymentsCents);
    assert.equal(values.initialPaymentCents + values.totalFuturePaymentsCents, values.totalSalePriceCents);
    const monthlyRate = values.aprPercent / 1200;
    const presentValue = quote.paymentsCents.slice(1).reduce((sum, amount, position) => sum + amount / (1 + monthlyRate) ** (position + 1), 0);
    assert.ok(Math.abs(presentValue - values.amountFinancedCents) < 0.000001);
  }
});

test("paid-in-full records have no financed balance, charge or invented APR", () => {
  for (const phase of ["early_bird", "regular"]) {
    const values = draft("full", phase).selectedEnrollment.disclosure;
    assert.equal(values.amountFinancedCents, 0);
    assert.equal(values.financeChargeCents, 0);
    assert.equal(values.totalFuturePaymentsCents, 0);
    assert.equal(values.aprPercent, null);
    assert.equal(values.aprDisplay, null);
  }
});

test("estimates clamp from the original UTC anchor and show Eastern dates honestly", () => {
  assert.equal(selected.reikiMasterMonthlyDate("2026-12-31T00:15:00.000Z", 2), "2027-02-28T00:15:00.000Z");
  assert.equal(selected.reikiMasterMonthlyDate("2026-12-31T00:15:00.000Z", 3), "2027-03-31T00:15:00.000Z");
  assert.equal(selected.reikiMasterMonthlyDate("2028-01-31T12:00:00.000Z", 1), "2028-02-29T12:00:00.000Z");
  const values = draft().selectedEnrollment;
  assert.equal(values.estimatedPayments[0].estimatedDate, "Dec 30, 2026");
  assert.equal(values.estimatedPayments[2].estimatedDate, "Feb 27, 2027");
  assert.match(values.paymentTiming, /dates.*estimates in Eastern Time/);
  assert.match(values.paymentTiming, /verified billing schedule/);
  assert.throws(() => selected.reikiMasterMonthlyDate("invalid", 1));
  assert.throws(() => selected.reikiMasterMonthlyDate("2027-01-01", -1));
});

test("address parsing is international-friendly and reports field errors without echoing private inputs", () => {
  const form = new FormData();
  for (const [key, value] of Object.entries({ agreementFullName: "  Zoë   Example  ", agreementAddressLine1: "12 Example Road", agreementAddressCity: "Hong Kong", agreementAddressCountry: "Hong Kong" })) form.set(key, value);
  const result = selected.parseReikiMasterAgreementDetails(form);
  assert.equal(result.fullName, "Zoë Example");
  assert.equal(result.address.region, "");
  assert.equal(result.address.postalCode, "");
  form.set("agreementAddressCountry", "United States");
  assert.throws(() => selected.parseReikiMasterAgreementDetails(form), error => Boolean(error.fieldErrors.agreementAddressRegion && error.fieldErrors.agreementAddressPostalCode));
  form.set("agreementAddressRegion", "NY"); form.set("agreementAddressPostalCode", "11772");
  assert.equal(selected.parseReikiMasterAgreementDetails(form).address.postalCode, "11772");
  form.set("agreementFullName", "private\u0000input");
  assert.throws(() => selected.parseReikiMasterAgreementDetails(form), error => !error.message.includes("private") && Boolean(error.fieldErrors.agreementFullName));
});

test("selected preparation keeps base terms immutable and rejects invalid document validity", () => {
  const before = JSON.stringify(student);
  const document = draft();
  assert.equal(JSON.stringify(student), before);
  assert.equal(JSON.stringify(terms), baseDocument);
  assert.equal(document.baseAgreementHash, base.hash);
  assert.deepEqual(JSON.parse(JSON.stringify(document.sections)), JSON.parse(JSON.stringify(terms.sections)));
  assert.throws(() => draft("plan-6", "early_bird", { expiresAt: "2026-12-31T01:15:00.000Z" }), /validity/);
  assert.throws(() => draft("plan-6", "early_bird", { baseAgreement: { ...base, hash: "wrong" } }), /base agreement/);
});

test("prepared copies never assert acceptance and include the complete selected disclosure", () => {
  const document = draft();
  const text = copy.renderReikiMasterAgreementCopy({ document: JSON.stringify(document), version: document.version, stage: "prepared" });
  for (const fragment of ["Prepared review copy", "Acknowledgments to review", "Alex Example", "123 Example Lane", "ANNUAL PERCENTAGE RATE: 47.81%", "FINANCE CHARGE: $200", "Amount financed: $1,630.83", "Total of future payments: $1,830.83", "Total sale price: $2,197", "Estimated payment dates", "at no charge", "98 Medford Ave"]) assert.ok(text.includes(fragment), fragment);
  assert.ok(!text.includes("Acknowledgments accepted:"));
  assert.ok(!text.includes("Accepted at:"));
  assert.match(text, /No additional discretionary discount/);
  assert.match(text, /required by applicable law remains protected/);
});

test("accepted copies add the actual consent receipt without replacing the prepared estimates", () => {
  const document = draft();
  const input = { document: JSON.stringify(document), version: document.version, stage: "accepted", acceptedAt: "2026-12-31T00:20:00.000Z", electronicConsent: {
    version: selected.REIKI_MASTER_ELECTRONIC_DELIVERY_VERSION, consentedAt: "2026-12-31T00:20:00.000Z", pdfRequestedAt: "2026-12-31T00:18:00.000Z", pdfAccessConfirmed: true,
  } };
  const text = copy.renderReikiMasterAgreementCopy(input);
  assert.match(text, /Accepted enrollment agreement/);
  assert.match(text, /Acknowledgments accepted:/);
  assert.match(text, /Electronic delivery receipt/);
  assert.match(text, /Estimated payment dates/);
  assert.match(text, /request record alone does not verify human reading/);
  assert.throws(() => copy.renderReikiMasterAgreementCopy({ ...input, acceptedAt: undefined }), /acceptance time/);
  assert.throws(() => copy.renderReikiMasterAgreementCopy({ ...input, electronicConsent: { ...input.electronicConsent, version: "different" } }), /delivery receipt/);
  assert.throws(() => copy.renderReikiMasterAgreementCopy({ ...input, electronicConsent: undefined }), /delivery receipt/);
  assert.throws(() => copy.renderReikiMasterAgreementCopy({ ...input, electronicConsent: { ...input.electronicConsent, pdfRequestedAt: "2026-12-31T00:21:00.000Z" } }), /delivery receipt/);
  assert.throws(() => copy.renderReikiMasterAgreementCopy({ ...input, acceptedAt: "2026-12-31T01:20:00.000Z", electronicConsent: { ...input.electronicConsent, consentedAt: "2026-12-31T01:20:00.000Z" } }), /delivery receipt/);
});

test("retained disclosure tampering and mismatched input schedules are rejected", () => {
  const original = draft();
  const altered = JSON.parse(JSON.stringify(original));
  altered.selectedEnrollment.disclosure.financeChargeCents = 0;
  assert.throws(() => copy.renderReikiMasterAgreementCopy({ document: JSON.stringify(altered), version: original.version, stage: "prepared" }), /selected agreement/);
  assert.throws(() => copy.renderReikiMasterAgreementCopy({ document: JSON.stringify(original), version: original.version, name: "Different person" }), /do not match/);
});

test("confirmed billing records do not claim agreement acceptance or alter original contract terms", () => {
  const document = { version: "billing-schedule-1", sections: [{ title: "Verified schedule", paragraphs: ["Initial payment received December 30, 2026. Scheduled billing dates remain separate from actual paid dates."] }] };
  const text = copy.renderReikiMasterAgreementCopy({ document: JSON.stringify(document), version: document.version, recordKind: "billing_schedule", totalTuitionCents: 219700, paymentsCents: [36617, 36617, 36617, 36617, 36617, 36615] });
  assert.match(text, /Confirmed billing record/);
  assert.ok(!text.includes("Acknowledgments accepted"));
  assert.ok(!text.includes("Prepared review copy"));
});
