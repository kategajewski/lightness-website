import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import test from "node:test";
import ts from "typescript";

function load(file, dependencies = {}) {
  const source = fs.readFileSync(new URL(file, import.meta.url), "utf8");
  const js = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS } }).outputText;
  const context = { exports: {}, URL, Date, Intl, require: (name) => { if (name === "@/lib/reiki-master-local-test" && !(name in dependencies)) return { isReikiMasterLocalTestApproved: () => false, getReikiMasterLocalTestContext: () => null, assertReikiMasterLocalTestRecipient: () => undefined }; assert.ok(name in dependencies, `Unexpected dependency ${name}`); return dependencies[name]; } };
  vm.runInNewContext(js, context);
  return context.exports;
}
const cohort = "reiki-rising-master-2027-founding";
const program = load("../src/lib/reiki-master-program.ts");
const operations = load("../src/lib/reiki-master-bridge-operations.ts");
const noCalls = () => { throw new Error("Production adapter must not run in tests"); };
const service = load("../src/lib/reiki-master-bridge-operations-server.ts", {
  "server-only": {}, "@/lib/env": { integrations: { supabase: false } }, "@/lib/member-access": { getCurrentUserWithAccess: noCalls }, "@/lib/site": { isAdminEmail: noCalls },
  "@/lib/supabase/admin": { createSupabaseAdminClient: noCalls }, "@/lib/stripe/server": { getStripe: noCalls }, "@/lib/reiki-master-checkout-server": { getVerifiedReikiMasterStripeLiveMode: noCalls },
  "@/lib/reiki-master-enrollment": { REIKI_MASTER_COHORT_ID: cohort }, "@/lib/reiki-master-program": program, "@/lib/reiki-master-bridge-operations": operations,
});
const orderId = "00000000-0000-4000-8000-000000000001", reviewId = "00000000-0000-4000-8000-000000000002";
function harness(changes = {}) {
  const calls = [];
  const order = { id: orderId, review_id: reviewId, student_email: "alex@example.test", bridge_option: "group", amount_cents: 11100, stripe_livemode: false, status: "checkout_open", delivery_status: "pending", stripe_checkout_session_id: "cs_test_Bridge", checkout_expires_at: "2027-01-04T12:00:00.000Z", agreement_version: "proposed", agreement_hash: "a".repeat(64), agreement_document: "Separate retained Bridge agreement", agreement_full_name: "Alex Example", accepted_at: "2027-01-03T12:00:00.000Z", created_at: "2027-01-03T12:00:00.000Z", paid_at: "2027-01-03T12:00:00.000Z", checkout_attempt: 1, refunded_cents: 0, ...changes.order };
  const session = { id: order.stripe_checkout_session_id, object: "checkout.session", status: "expired", payment_status: "unpaid", mode: "payment", livemode: false, amount_total: 11100, currency: "usd", expires_at: Date.parse(order.checkout_expires_at) / 1000, customer_email: order.student_email, payment_intent: null, metadata: { purchaseType: "reiki_master_bridge", cohortId: cohort, bridgeOrderId: order.id, eligibilityReviewId: order.review_id, bridgeOption: order.bridge_option, agreementVersion: order.agreement_version, agreementHash: order.agreement_hash }, ...changes.session };
  const api = service.createReikiMasterBridgeOperationsService({ approved: () => true, expectedLiveMode: () => false, now: () => new Date("2027-01-05T18:00:00.000Z"), administrator: async () => { calls.push("owner"); return "kate@example.test"; }, loadOrder: async () => { calls.push("order"); return order; }, retrieveSession: async () => { calls.push("stripe-read"); return session; }, rpc: async (name, input) => { calls.push({ name, input }); return input; }, ...changes.dependencies });
  return { api, calls, order, session };
}

test("owner and live operations start closed and reject every operation before storage or Stripe", async () => {
  assert.equal(operations.isReikiMasterBridgeOperationsApproved(false), false);
  assert.equal(operations.isReikiMasterBridgeOperationsApproved(true), false);
  assert.equal(operations.isReikiMasterBridgeOperationsApproved(null), false);
  const h = harness({ dependencies: { approved: () => false } });
  for (const work of [() => h.api.list("test"), () => h.api.saveArrangement("test", {}), () => h.api.reconcileExpired("test", orderId), () => h.api.reopen("test", orderId), () => h.api.reviewRefund("test", {})]) await assert.rejects(work(), /operations are closed/);
  assert.equal(h.calls.length, 0);
});
test("test/live mismatches and missing owner authorization cannot reach ledgers", async () => {
  for (const mode of [true, null]) {
    const h = harness({ dependencies: { expectedLiveMode: () => mode } });
    await assert.rejects(h.api.list("test"), /operations are closed/); assert.equal(h.calls.length, 0);
  }
  const h = harness({ dependencies: { administrator: async () => { throw new Error("Owner access is required"); } } });
  await assert.rejects(h.api.reconcileExpired("test", orderId), /Owner access/); assert.equal(h.calls.length, 0);
});
test("private and recorded approvals retain owner review and require confirmed teaching arrangements", async () => {
  const h = harness();
  const input = { reviewId, option: "private", status: "approved", appointmentStartsAt: "2027-01-20T14:00:00-05:00", preparationCompleteBy: "2027-01-25", note: "Individually verified private Placement arrangements", placementGuidelinesChecked: true };
  for (const invalid of [{ placementGuidelinesChecked: false }, { appointmentStartsAt: "2027-01-20T14:00:00" }, { appointmentStartsAt: "2027-01-26T14:00:00-05:00" }, { preparationCompleteBy: "2027-02-30" }]) await assert.rejects(h.api.saveArrangement("test", { ...input, ...invalid }));
  const result = await h.api.saveArrangement("test", input);
  assert.equal(result.reviewed_by, "kate@example.test"); assert.equal(result.stripe_livemode, false); assert.equal(result.status, "approved");
});
test("only freshly retrieved, matched, expired unpaid checkouts can be reconciled", async () => {
  const h = harness(); await h.api.reconcileExpired("test", orderId);
  assert.equal(h.calls[0], "owner"); assert.equal(h.calls[2], "stripe-read"); assert.equal(h.calls[3].name, "reconcile_reiki_master_bridge_checkout");
  for (const session of [{ status: "open" }, { status: "complete", payment_status: "paid" }, { livemode: true }, { amount_total: 22200 }, { customer_email: "other@example.test" }, { payment_intent: "pi_unexpanded" }, { payment_intent: { id: "pi_1", object: "payment_intent", status: "processing", amount_received: 0 } }]) {
    const bad = harness({ session }); await assert.rejects(bad.api.reconcileExpired("test", orderId)); assert.ok(!bad.calls.some((call) => typeof call === "object"));
  }
  const orphan = harness({ order: { stripe_checkout_session_id: null } });
  await assert.rejects(orphan.api.reconcileExpired("test", orderId), /attached unpaid/); assert.ok(!orphan.calls.includes("stripe-read"));
});
test("reopening requires a separately reconciled expired order and never creates a payment itself", async () => {
  const bad = harness(); await assert.rejects(bad.api.reopen("test", orderId), /separately reconciled/);
  const h = harness({ order: { status: "expired" } }); await h.api.reopen("test", orderId);
  assert.equal(h.calls[2].name, "reopen_reiki_master_bridge_order"); assert.ok(!h.calls.includes("stripe-read"));
});
test("refund review retrieves this Bridge charge only and records facts without refund or access operations", async () => {
  const h = harness({ order: { status: "paid" }, session: { status: "complete", payment_status: "paid", payment_intent: { id: "pi_Bridge", object: "payment_intent", status: "succeeded", amount_received: 11100, latest_charge: { id: "ch_Bridge", object: "charge", payment_intent: "pi_Bridge", amount: 11100, amount_refunded: 2500, currency: "usd", livemode: false, paid: true } } } });
  const result = await h.api.reviewRefund("test", { orderId, requestedAt: "2027-01-05T10:00:00-05:00", servicesBegun: "unknown", writtenRequest: "Student requested a written review of their Bridge purchase." });
  assert.equal(h.calls[3].name, "record_reiki_master_bridge_refund_review"); assert.equal(result.facts.purchase_scope, "bridge_only"); assert.equal(result.facts.refunded_cents, 2500); assert.equal(result.facts.remaining_cents, 8600); assert.equal(result.facts.policy_decision, "owner_review_required");
  const bad = harness({ order: { status: "paid" }, session: { status: "complete", payment_status: "paid", payment_intent: "pi_not_independently_expanded" } });
  await assert.rejects(bad.api.reviewRefund("test", { orderId, requestedAt: "2027-01-05T10:00:00-05:00", servicesBegun: "no", writtenRequest: "Written Bridge request." }), /could not be verified/);
  assert.ok(!bad.calls.some((call) => typeof call === "object"));
});
