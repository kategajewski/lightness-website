import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import test from "node:test";
import ts from "typescript";

function load(file, dependencies = {}) {
  const js = ts.transpileModule(fs.readFileSync(new URL(file, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const context = { exports: {}, require(name) {
    if (name === "@/lib/reiki-master-local-test" && !(name in dependencies)) return { isReikiMasterLocalTestApproved: () => false, getReikiMasterLocalTestContext: () => null, assertReikiMasterLocalTestRecipient: () => undefined }; assert.ok(Object.hasOwn(dependencies, name), `Unexpected dependency ${name}`);
    return dependencies[name];
  } };
  vm.runInNewContext(js, context);
  return context.exports;
}

const program = load("../src/lib/reiki-master-program.ts");
const rules = load("../src/lib/reiki-master-enrollment.ts", { "@/lib/reiki-master-program": program });
const forbidden = () => assert.fail("Closed enrollment must not create side effects");
const server = load("../src/lib/reiki-master-enrollment-server.ts", {
  "server-only": {},
  "@/lib/reiki-master-enrollment": rules,
  "@/lib/stripe/server": { getStripe: forbidden },
  "@/lib/supabase/admin": { createSupabaseAdminClient: forbidden },
});

test("price phase includes the full last early-bird minute and closes at Eastern midnight after Jan27", () => {
  assert.equal(rules.getReikiMasterPricePhase(new Date("2027-01-11T04:59:59.999Z")), "early_bird");
  assert.equal(rules.getReikiMasterPricePhase(new Date("2027-01-11T05:00:00.000Z")), "regular");
  assert.equal(rules.getReikiMasterPricePhase(new Date("2027-01-28T04:59:59.999Z")), "regular");
  assert.equal(rules.getReikiMasterPricePhase(new Date("2027-01-28T05:00:00.000Z")), "closed");
  assert.throws(() => rules.getReikiMasterPricePhase(new Date("invalid")));
});

test("all payment choices use server-derived founding tuition and exact installment totals", () => {
  const early = new Date("2027-01-10T18:00:00Z");
  const regular = new Date("2027-01-11T18:00:00Z");
  assert.equal(rules.quoteReikiMasterTuition("full", early).totalCents, 199700);
  assert.equal(rules.quoteReikiMasterTuition("full", regular).totalCents, 219700);
  for (const option of ["plan-4", "plan-6", "plan-8"]) {
    for (const [clock, total] of [[early, 219700], [regular, 239700]]) {
      const quote = rules.quoteReikiMasterTuition(option, clock);
      assert.equal(quote.paymentsCents.reduce((sum, cents) => sum + cents, 0), total);
      assert.equal(quote.totalCents, total);
      assert.equal(quote.paymentsCents.length, Number(option.slice(5)));
    }
  }
  assert.throws(() => rules.quoteReikiMasterTuition("plan-3", early));
  assert.throws(() => rules.quoteReikiMasterTuition("full", new Date("2027-01-28T05:00:00Z")));
});

test("approved checkout still enforces verified capacity and the enrollment deadline", () => {
  const early = new Date("2027-01-01T12:00:00Z");
  assert.equal(rules.getReikiMasterEnrollmentState(early).remainingSeats, null);
  assert.equal(rules.getReikiMasterEnrollmentState(early, 0).enrollmentOpen, true);
  assert.equal(rules.getReikiMasterEnrollmentState(early, 12).reason, "capacity");
  assert.equal(rules.getReikiMasterEnrollmentState(early, 13).remainingSeats, 0);
  assert.equal(rules.getReikiMasterEnrollmentState(new Date("2027-01-28T05:00:00Z"), 0).reason, "deadline");
  assert.equal(rules.isReikiMasterCheckoutApproved(), true);
  assert.throws(() => rules.getReikiMasterEnrollmentState(early, -1));
});

test("only the first three confirmed enrollment numbers receive the qualifying bonus", () => {
  for (const number of [1, 2, 3]) {
    const bridge = rules.getReikiMasterFoundingBonus(number, "needs_bridge");
    assert.equal(bridge.kind, "group_bridge");
    assert.equal(bridge.bridgeValueCents, 11100);
    assert.equal(bridge.additionalPrivateMinutes, 0);
    const qualified = rules.getReikiMasterFoundingBonus(number, "already_qualified");
    assert.equal(qualified.kind, "private_30_minutes");
    assert.equal(qualified.additionalPrivateMinutes, 30);
    assert.equal(qualified.bridgeValueCents, null);
    assert.equal(qualified.includedPersonalSessionMinutes, 45);
  }
  assert.equal(rules.getReikiMasterFoundingBonus(4, "needs_bridge").kind, "none");
  assert.throws(() => rules.getReikiMasterFoundingBonus(1, "unknown"));
  assert.throws(() => rules.getReikiMasterFoundingBonus(0, "needs_bridge"));
});

function session(option = "full", phase = "early_bird") {
  const quote = rules.quoteReikiMasterTuitionForPhase(option, phase);
  return {
    id: "cs_test_synthetic_master", object: "checkout.session", status: "complete", payment_status: "paid",
    currency: "usd", amount_total: quote.initialPaymentCents, livemode: false,
    mode: option === "full" ? "payment" : "subscription",
    customer_details: { email: "STUDENT@EXAMPLE.TEST" },
    metadata: {
      purchaseType: "reiki_master_program", cohortId: rules.REIKI_MASTER_COHORT_ID,
      eligibilityReviewId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", paymentOption: option,
      pricePhase: phase, tuitionTotalCents: String(quote.totalCents),
    },
  };
}

test("malformed production references and an injected closed processor stop before external access", async () => {
  await assert.rejects(server.confirmReikiMasterEnrollment("anything"), /Invalid checkout session reference/);
  const process = server.createReikiMasterEnrollmentProcessor({ checkoutApproved: () => false, retrieveCheckout: forbidden, allocate: forbidden });
  assert.equal((await process("anything")).status, "closed");
});

test("processor rejects unpaid, wrong-product, forged-price and missing-review sessions before allocation", async () => {
  const corruptions = [
    (s) => { s.status = "open"; }, (s) => { s.payment_status = "unpaid"; },
    (s) => { s.currency = "eur"; }, (s) => { s.id = "cs_test_other"; },
    (s) => { s.metadata.purchaseType = "offer"; }, (s) => { s.metadata.cohortId = "another"; },
    (s) => { s.metadata.eligibilityReviewId = ""; }, (s) => { s.amount_total = 1; },
    (s) => { s.metadata.tuitionTotalCents = "1"; }, (s) => { s.metadata.pricePhase = "invalid"; },
    (s) => { s.metadata.paymentOption = "free"; }, (s) => { s.customer_details.email = ""; },
    (s) => { s.mode = "subscription"; },
  ];
  for (const corrupt of corruptions) {
    const value = session(); corrupt(value);
    const process = server.createReikiMasterEnrollmentProcessor({ checkoutApproved: () => true, retrieveCheckout: async () => value, allocate: forbidden });
    await assert.rejects(process("cs_test_synthetic_master"));
  }
});

test("verified synthetic paid sessions reach only the atomic allocator with normalized server facts", async () => {
  for (const phase of ["early_bird", "regular"]) for (const option of ["full", "plan-4", "plan-6", "plan-8"]) {
    let captured;
    const process = server.createReikiMasterEnrollmentProcessor({
      checkoutApproved: () => true, retrieveCheckout: async () => session(option, phase),
      allocate: async (input) => { captured = input; return { outcome: "created" }; },
    });
    assert.equal((await process("cs_test_synthetic_master")).status, "recorded");
    assert.equal(captured.student_email, "student@example.test");
    assert.equal(captured.payment_option, option);
    assert.equal(captured.price_phase, phase);
    assert.equal(captured.cohort_id, rules.REIKI_MASTER_COHORT_ID);
    assert.equal(captured.stripe_livemode, false);
  }
});

test("atomic allocation errors propagate rather than claiming enrollment or granting access", async () => {
  const process = server.createReikiMasterEnrollmentProcessor({
    checkoutApproved: () => true, retrieveCheckout: async () => session(),
    allocate: async () => { throw new Error("Cohort full or enrollment deadline passed"); },
  });
  await assert.rejects(process("cs_test_synthetic_master"), /Cohort full/);
});

test("browser endpoint never parses paid/eligibility/capacity fields or creates side effects", async () => {
  const route = load("../src/app/api/reiki-master/enrollment/route.ts", {
    "next/server": { NextResponse: { json: (body, options) => ({ body, ...options }) } },
    "@/lib/reiki-master-enrollment": rules,
  });
  const result = await route.POST({ json: forbidden, formData: forbidden });
  assert.equal(result.status, 503);
  assert.equal(result.body.code, "enrollment_not_open");
  assert.equal(result.headers["Cache-Control"], "no-store");
});
