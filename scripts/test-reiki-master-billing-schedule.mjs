import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import test from "node:test";
import ts from "typescript";

function load(file, dependencies = {}) {
  const compiled = ts.transpileModule(fs.readFileSync(new URL(file, import.meta.url), "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const context = { exports: {}, Date, Intl, FormData, require(name) { assert.ok(name in dependencies, name); return dependencies[name]; } };
  vm.runInNewContext(compiled, context); return context.exports;
}
const program = load("../src/lib/reiki-master-program.ts");
const enrollment = load("../src/lib/reiki-master-enrollment.ts", { "@/lib/reiki-master-program": program, "@/lib/reiki-master-local-test": { isReikiMasterLocalTestApproved: () => false } });
const selected = load("../src/lib/reiki-master-selected-agreement.ts", { "@/lib/reiki-master-enrollment": enrollment, "@/lib/reiki-master-program": program });
const installments = load("../src/lib/reiki-master-installments.ts", { "@/lib/reiki-master-enrollment": enrollment });
const billing = load("../src/lib/reiki-master-billing-schedule.ts", { "@/lib/reiki-master-installments": installments, "@/lib/reiki-master-selected-agreement": selected, "@/lib/reiki-master-program": program });
function fixture(option = "plan-6", phase = "early_bird") {
  const quote = enrollment.quoteReikiMasterTuitionForPhase(option, phase);
  const anchor = "2027-01-31T18:30:00.000Z";
  const at = month => Date.parse(selected.reikiMasterMonthlyDate(anchor, month)) / 1000;
  const session = { id: "cs_test_fixed", mode: "subscription", status: "complete", payment_status: "paid", livemode: false, customer: "cus_test_student", subscription: "sub_test_fixed", invoice: "in_test_initial", amount_total: quote.initialPaymentCents,
    metadata: { purchaseType: "reiki_master_program", cohortId: enrollment.REIKI_MASTER_COHORT_ID, checkoutHoldId: "hold-fixture", pricePhase: phase, paymentOption: option, tuitionTotalCents: String(quote.totalCents), installmentCount: String(quote.installmentCount) } };
  const subscription = { id: session.subscription, customer: session.customer, schedule: "sub_sched_test_fixed", livemode: false, metadata: { checkoutHoldId: session.metadata.checkoutHoldId } };
  const same = quote.paymentsCents.at(-1) === quote.initialPaymentCents;
  const price = amount => ({ id: "price_test", currency: "usd", unit_amount: amount, recurring: { interval: "month", interval_count: 1 } });
  const makePhase = (start, end, amount) => ({ start_date: at(start), end_date: at(end), items: [{ quantity: 1, price: price(amount) }] });
  const schedule = { id: subscription.schedule, customer: session.customer, subscription: session.subscription, livemode: false, end_behavior: "cancel", metadata: { masterCheckoutSessionId: session.id, tuitionTotalCents: String(quote.totalCents), installmentCount: String(quote.installmentCount) },
    phases: same ? [makePhase(0, quote.installmentCount, quote.initialPaymentCents)] : [makePhase(0, quote.installmentCount - 1, quote.initialPaymentCents), makePhase(quote.installmentCount - 1, quote.installmentCount, quote.paymentsCents.at(-1))] };
  const invoice = { id: session.invoice, customer: session.customer, parent: { subscription_details: { subscription: session.subscription } }, livemode: false, status: "paid", currency: "usd", amount_paid: quote.initialPaymentCents, status_transitions: { paid_at: at(0) + 42 } };
  const calls = [];
  const stripe = { subscriptions: { retrieve: async id => { assert.equal(id, session.subscription); calls.push("subscription"); return subscription; } }, subscriptionSchedules: { retrieve: async (id, options) => { assert.equal(id, schedule.id); assert.deepEqual(Array.from(options.expand), ["phases.items.price"]); calls.push("schedule"); return schedule; } }, invoices: { retrieve: async id => { assert.equal(id, invoice.id); calls.push("invoice"); return invoice; } } };
  return { quote, anchor, at, session, subscription, schedule, invoice, stripe, calls };
}

test("all six schedules retain verified amounts, month-end anchors and a separate actual receipt time", async () => {
  for (const phase of ["early_bird", "regular"]) for (const count of [4, 6, 8]) {
    const h = fixture(`plan-${count}`, phase); const evidence = await billing.retrieveReikiMasterBillingSchedule(h.session, h.stripe);
    assert.equal(evidence.anchorAt, h.anchor);
    assert.equal(evidence.initialPaidAt, new Date(h.at(0) * 1000 + 42000).toISOString());
    assert.equal(evidence.scheduledPayments.length, count);
    assert.equal(evidence.scheduledPayments[1].scheduledAt, "2027-02-28T18:30:00.000Z");
    assert.equal(evidence.scheduledPayments[2].scheduledAt, "2027-03-31T18:30:00.000Z");
    assert.deepEqual(Array.from(evidence.scheduledPayments, payment => payment.amountCents), Array.from(h.quote.paymentsCents));
    assert.equal(evidence.endAt, selected.reikiMasterMonthlyDate(h.anchor, count));
    assert.equal(evidence.endBehavior, "cancel");
    assert.deepEqual(evidence, await billing.retrieveReikiMasterBillingSchedule(h.session, h.stripe));
    assert.ok(h.calls.every(name => ["subscription", "schedule", "invoice"].includes(name)));
  }
});
test("unverified provider identity, amounts, phase dates or receipt facts never become confirmation evidence", async () => {
  for (const mutate of [
    h => { h.subscription.customer = "cus_unrelated"; }, h => { h.schedule.livemode = true; },
    h => { h.invoice.customer = "cus_unrelated"; }, h => { h.invoice.status = "open"; },
    h => { h.invoice.amount_paid = 1; }, h => { h.invoice.status_transitions.paid_at = null; },
    h => { h.schedule.phases[0].items[0].price.unit_amount = 1; }, h => { h.schedule.phases[0].items[0].price.currency = "eur"; },
    h => { h.schedule.phases[0].end_date += 86400; }, h => { h.schedule.end_behavior = "release"; },
    h => { h.session.invoice = null; }, h => { h.schedule.metadata.masterCheckoutSessionId = "cs_unrelated"; },
  ]) {
    const h = fixture(); mutate(h); await assert.rejects(billing.retrieveReikiMasterBillingSchedule(h.session, h.stripe));
  }
});
test("billing confirmation is a separate record of scheduled dates, never a rewrite of accepted estimates", async () => {
  const h = fixture(); const evidence = await billing.retrieveReikiMasterBillingSchedule(h.session, h.stripe);
  const copy = billing.createReikiMasterBillingScheduleDocument(evidence);
  assert.equal(copy.version, "billing-schedule-1");
  assert.ok(copy.sections[0].paragraphs[0].includes("does not replace or amend"));
  assert.equal(copy.sections[1].paragraphs.length, 6);
  assert.ok(copy.sections[2].paragraphs[1].includes("Actual payment completion may occur later"));
  assert.equal(copy.acceptedAt, undefined);
  assert.deepEqual(copy.billingScheduleEvidence, evidence);
});
