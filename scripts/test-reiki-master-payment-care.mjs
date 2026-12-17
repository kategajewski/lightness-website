import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { randomUUID } from "node:crypto";
import test from "node:test";
import ts from "typescript";

function load(file, dependencies) {
  const source = ts.transpileModule(fs.readFileSync(new URL(file, import.meta.url), "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  const context = { exports: {}, require: (name) => { if (name === "@/lib/reiki-master-local-test" && !(name in dependencies)) return { isReikiMasterLocalTestApproved: () => false, getReikiMasterLocalTestContext: () => null, assertReikiMasterLocalTestRecipient: () => undefined }; assert.ok(name in dependencies, `Unexpected dependency ${name}`); return dependencies[name]; } };
  vm.runInNewContext(source, context); return context.exports;
}
const care = load("../src/lib/reiki-master-payment-care.ts", { "@/lib/reiki-master-admission": { isReikiMasterAdmissionApproved: () => false } });
const server = load("../src/lib/reiki-master-payment-care-server.ts", {
  "server-only": {}, "@/lib/env": { env: { siteUrl: "https://example.test" }, integrations: { supabase: false, emailDelivery: false } },
  "@/lib/member-access": { getCurrentUserWithAccess: () => { throw new Error("Unexpected auth"); } },
  "@/lib/site": { isAdminEmail: () => false }, "@/lib/supabase/admin": { createSupabaseAdminClient: () => { throw new Error("Unexpected storage"); } },
  "@/lib/reiki-master-messages": { createReikiMasterMessage: (kind) => ({ subject: kind, text: "Review-only reminder" }) },
  "@/lib/reiki-master-delivery": { REIKI_MASTER_MESSAGE_DELIVERY_APPROVED: false, sendReikiMasterPaymentFailureEmail: () => { throw new Error("Unexpected delivery"); } },
  "@/lib/reiki-master-checkout": { reikiMasterCheckoutOrigin: (value) => new URL(value).origin },
  "@/lib/reiki-master-payment-care": care,
});
function event(overrides = {}) {
  return { type: "invoice.payment_failed", eventId: "evt_test_failure", eventCreated: 1796227200,
    invoice: { id: "in_test_invoice", object: "invoice", status: "open", currency: "usd", livemode: false, amount_due: 38283, amount_remaining: 38283,
      customer: "cus_test_customer", parent: { subscription_details: { subscription: "sub_test_plan", metadata: { purchaseType: "reiki_master_program" } } }, attempt_count: 1 }, ...overrides };
}
function harness(options = {}) {
  const calls = []; let delivered = false;
  const service = server.createReikiMasterPaymentCareService({ approved: () => options.approved !== false,
    administrator: options.administrator ?? (async () => "kate@example.test"),
    notificationApproved: () => options.notifications === true,
    siteUrl: "https://example.test",
    async sendFailureEmail(input) { calls.push({ name: "send_email", input }); if (options.ambiguousDelivery) throw new Error("Provider timeout"); },
    async rpc(name, input) {
      calls.push({ name, input });
      if (name === "lookup_reiki_master_payment_plan") return options.noAccount ? null : { id: randomUUID(), customer_id: "cus_test_customer", stripe_livemode: false };
      if (name === "record_reiki_master_invoice_event") return { issue_status: input.state === "paid" ? "resolved" : "open", notification_status: input.state === "paid" ? "not_needed" : "pending", alternative_arrangement_approved: options.arrangement === true };
      if (name === "claim_reiki_master_payment_notification") return delivered ? { claimed: false } : { claimed: true, lease_token: randomUUID(), student_email: "student@example.test", student_name: "Alex" };
      if (name === "finish_reiki_master_payment_notification") { delivered = true; return { status: input.outcome }; }
      return { id: randomUUID() };
    } });
  return { service, calls };
}

test("a disabled admission dependency closes payment care before parsing, storage or delivery", async () => {
  assert.equal(care.isReikiMasterPaymentCareApproved(), false);
  assert.ok(Object.values(care.REIKI_MASTER_PAYMENT_CARE_REVIEW).every((flag) => flag === true));
  const h = harness({ approved: false });
  assert.equal((await h.service.processReikiMasterInvoiceEvent(null)).status, "closed");
  await assert.rejects(server.registerReikiMasterPaymentPlan({ enrollmentId: randomUUID(), subscriptionId: "sub_test", customerId: "cus_test", stripeLivemode: false }), /pending review/);
  assert.equal(h.calls.length, 0);
});

test("seven-day grace proposal uses Eastern calendar dates through daylight-saving changes", () => {
  const dates = care.getReikiMasterGraceDates("2027-03-07T05:30:00Z");
  assert.equal(dates.failedDate, "2027-03-07"); assert.equal(dates.graceThroughDate, "2027-03-14");
  const issue = { status: "open", graceThroughDate: dates.graceThroughDate, alternativeArrangementApproved: false };
  assert.equal(care.needsReikiMasterPaymentReview(issue, new Date("2027-03-15T03:59:59Z")), false);
  assert.equal(care.needsReikiMasterPaymentReview(issue, new Date("2027-03-15T04:00:00Z")), true);
  assert.equal(care.needsReikiMasterPaymentReview({ ...issue, alternativeArrangementApproved: true }, new Date("2027-03-16T12:00:00Z")), false);
  assert.equal(care.needsReikiMasterPaymentReview({ ...issue, status: "resolved" }, new Date("2027-03-16T12:00:00Z")), false);
});

test("only a retrieved matching Master invoice creates a failure record and reviewable message", async () => {
  const h = harness(); const result = await h.service.processReikiMasterInvoiceEvent(event());
  assert.equal(result.status, "recorded"); assert.equal(result.proposedReminder.subject, "payment_failed");
  const stored = h.calls.find((call) => call.name === "record_reiki_master_invoice_event").input;
  assert.equal(stored.invoice_id, "in_test_invoice"); assert.equal(stored.subscription_id, "sub_test_plan"); assert.equal(stored.state, "failed");
  assert.equal(stored.amount_remaining_cents, 38283);
  for (const change of [{ currency: "eur" }, { customer: "cus_other" }, { livemode: true }, { status: "open", amount_due: -1 }]) {
    const invalid = harness(); await assert.rejects(invalid.service.processReikiMasterInvoiceEvent(event({ invoice: { ...event().invoice, ...change } })));
    assert.ok(invalid.calls.every((call) => call.name !== "record_reiki_master_invoice_event"));
  }
});

test("unmapped initial failed Checkout is not student delinquency, while paid/recurring Master mapping requires retry", async () => {
  const h = harness({ noAccount: true });
  const initial = event(); initial.invoice.billing_reason = "subscription_create";
  assert.equal((await h.service.processReikiMasterInvoiceEvent(initial)).reason, "initial_payment_not_enrolled");
  await assert.rejects(h.service.processReikiMasterInvoiceEvent(event()), /registration is not ready/);
  const foreign = event(); foreign.invoice.parent.subscription_details.metadata = {};
  assert.equal((await h.service.processReikiMasterInvoiceEvent(foreign)).reason, "not_registered_master_plan");
});

test("a current retrieved paid invoice resolves a stale failure event without another reminder", async () => {
  const h = harness(); const value = event(); value.invoice.status = "paid"; value.invoice.amount_remaining = 0; value.invoice.status_transitions = { paid_at: value.eventCreated + 60 };
  const result = await h.service.processReikiMasterInvoiceEvent(value);
  assert.equal(result.proposedReminder, undefined);
  assert.equal(h.calls.at(-1).input.state, "paid");
});

test("an approved alternative arrangement suppresses automatic reminder proposals", async () => {
  const h = harness({ arrangement: true });
  assert.equal((await h.service.processReikiMasterInvoiceEvent(event())).proposedReminder, undefined);
});

test("only authenticated administrator decisions can change payment arrangements or inspect the grace queue", async () => {
  const h = harness({ administrator: async () => { throw new Error("Admin required"); } });
  await assert.rejects(h.service.approveReikiMasterPaymentArrangement({ enrollmentId: randomUUID(), approved: true }), /Admin required/);
  await assert.rejects(h.service.listReikiMasterPaymentReviewQueue(), /Admin required/);
  assert.equal(h.calls.length, 0);
});

test("payment-care policy adds no late fees, automatic Telegram suspension or certification balance gate", () => {
  assert.equal(care.reikiMasterPaymentCarePolicy.lateFeeCents, 0);
  assert.equal(care.reikiMasterPaymentCarePolicy.telegramSuspensionAutomated, false);
  assert.equal(care.reikiMasterPaymentCarePolicy.certificateBalanceGate, false);
  assert.equal(care.reikiMasterPaymentCarePolicy.escalation, "owner_review_only");
});

test("approved notification dispatch follows durable failure and claims one stable recipient/key", async () => {
  const h = harness({ notifications: true });
  assert.equal((await h.service.processReikiMasterInvoiceEvent(event())).notification.status, "sent");
  await h.service.processReikiMasterInvoiceEvent(event());
  const sends = h.calls.filter((call) => call.name === "send_email"); assert.equal(sends.length, 1);
  assert.equal(sends[0].input.email, "student@example.test");
  assert.equal(sends[0].input.paymentUpdateUrl, "https://example.test/account/reiki-master-payments");
  assert.equal(sends[0].input.idempotencyKey, "reiki-master-payment-failed-in_test_invoice");
  assert.ok(h.calls.findIndex((call) => call.name === "record_reiki_master_invoice_event") < h.calls.findIndex((call) => call.name === "claim_reiki_master_payment_notification"));
});

test("ambiguous provider outcome enters manual review and prevents automatic resend", async () => {
  const h = harness({ notifications: true, ambiguousDelivery: true });
  assert.equal((await h.service.processReikiMasterInvoiceEvent(event())).notification.status, "manual_review");
  await h.service.processReikiMasterInvoiceEvent(event());
  assert.equal(h.calls.filter((call) => call.name === "send_email").length, 1);
  assert.equal(h.calls.find((call) => call.name === "finish_reiki_master_payment_notification").input.outcome, "manual_review");
});
