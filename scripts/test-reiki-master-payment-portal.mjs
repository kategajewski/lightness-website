import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { randomUUID } from "node:crypto";
import test from "node:test";
import ts from "typescript";

function load(file, dependencies) {
  const source = ts.transpileModule(fs.readFileSync(new URL(file, import.meta.url), "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX } }).outputText;
  const context = { exports: {}, URL, require: (name) => { if (name === "@/lib/reiki-master-local-test" && !(name in dependencies)) return { isReikiMasterLocalTestApproved: () => false, getReikiMasterLocalTestContext: () => null, assertReikiMasterLocalTestRecipient: () => undefined }; assert.ok(name in dependencies, `Unexpected dependency ${name}`); return dependencies[name]; } };
  vm.runInNewContext(source, context); return context.exports;
}
const cohort = "reiki-rising-master-2027-founding";
const portal = load("../src/lib/reiki-master-payment-portal-server.ts", {
  "server-only": {}, "@/lib/env": { env: { siteUrl: "https://example.test" }, integrations: { supabase: false } },
  "@/lib/member-access": { getCurrentUserWithAccess: () => { throw new Error("Unexpected auth"); } },
  "@/lib/supabase/admin": { createSupabaseAdminClient: () => { throw new Error("Unexpected storage"); } },
  "@/lib/stripe/server": { getStripe: () => { throw new Error("Unexpected Stripe"); } },
  "@/lib/reiki-master-checkout-server": { getVerifiedReikiMasterStripeLiveMode: () => null },
  "@/lib/reiki-master-checkout": { reikiMasterCheckoutOrigin: (value) => new URL(value).origin },
  "@/lib/reiki-master-enrollment": { REIKI_MASTER_COHORT_ID: cohort },
  "@/lib/reiki-master-payment-care": { isReikiMasterPaymentCareApproved: () => false, getReikiMasterPaymentPortalConfigurationId: () => "", REIKI_MASTER_PAYMENT_PORTAL_CONFIGURATION_ID: "" },
});
function harness(options = {}) {
  const calls = []; const updateId = randomUUID(); const accountId = randomUUID(); let applied = false;
  const account = { id: accountId, enrollment_id: randomUUID(), student_email: "student@example.test", subscription_id: "sub_test_master", customer_id: "cus_test_master", stripe_livemode: false };
  const subscription = () => ({ id: account.subscription_id, customer: account.customer_id, livemode: false, default_payment_method: applied ? "pm_test_new" : "pm_test_old", metadata: { purchaseType: "reiki_master_program", cohortId: cohort } });
  const service = portal.createReikiMasterPaymentPortalService({
    approved: () => options.approved !== false,
    currentStudent: async () => { calls.push({ name: "auth" }); return options.signedOut ? null : { email: " Student@Example.Test " }; },
    expectedLiveMode: () => false, configurationId: "bpc_test_reviewed", siteUrl: "https://example.test/path",
    async rpc(name, input) {
      calls.push({ name, input });
      if (name === "lookup_reiki_master_student_payment_account") return options.foreignAccount ? { ...account, student_email: "someone@example.test" } : account;
      if (name === "create_reiki_master_payment_update") return { id: updateId };
      if (name === "lookup_reiki_master_payment_update") return options.foreignUpdate ? { account_id: randomUUID() } : { id: updateId, account_id: accountId, baseline_payment_method_id: "pm_test_old", portal_session_id: "bps_test", completed_at: options.completed ? new Date().toISOString() : null };
      return { id: updateId };
    },
    async retrieveConfiguration() { calls.push({ name: "configuration" }); return { id: "bpc_test_reviewed", active: true, livemode: false, login_page: { enabled: false }, features: { payment_method_update: { enabled: true }, subscription_cancel: { enabled: options.cancelEnabled === true }, invoice_history: { enabled: false } } }; },
    async retrieveCustomer() { calls.push({ name: "customer" }); return { id: account.customer_id, livemode: false, invoice_settings: { default_payment_method: options.unchanged ? "pm_test_old" : "pm_test_new" } }; },
    async retrieveSubscription() { calls.push({ name: "subscription" }); return options.foreignSubscription ? { ...subscription(), customer: "cus_other" } : subscription(); },
    async retrievePaymentMethod() { calls.push({ name: "method" }); return { id: "pm_test_new", customer: options.foreignMethod ? "cus_other" : account.customer_id, type: "card", livemode: false }; },
    async createPortalSession(input, key) { calls.push({ name: "portal", input, key }); return { id: "bps_test_session", url: options.badUrl ? "https://attacker.example.test" : "https://billing.stripe.com/p/session/test", livemode: false, customer: account.customer_id, configuration: "bpc_test_reviewed" }; },
    async applyPaymentMethod(input) { calls.push({ name: "apply", input }); applied = true; },
  });
  return { service, calls, account, updateId };
}

test("production and staged closed gate perform no auth, storage or provider effects", async () => {
  const h = harness({ approved: false });
  assert.equal((await h.service.createReikiMasterPaymentMethodSession()).status, "closed");
  assert.equal((await h.service.completeReikiMasterPaymentMethodUpdate(randomUUID())).status, "closed");
  assert.equal(await portal.loadReikiMasterStudentPaymentAccount(), null); assert.equal(h.calls.length, 0);
});
test("account identity derives from authenticated canonical email and rejects foreign mappings", async () => {
  const h = harness(); assert.equal((await h.service.loadReikiMasterStudentPaymentAccount()).id, h.account.id);
  assert.equal(h.calls.find((call) => call.name === "lookup_reiki_master_student_payment_account").input.student_email, "student@example.test");
  assert.equal(await harness({ signedOut: true }).service.loadReikiMasterStudentPaymentAccount(), null);
  assert.equal(await harness({ foreignAccount: true }).service.loadReikiMasterStudentPaymentAccount(), null);
});
test("only payment-method portal is allowed with stored customer and fixed account return", async () => {
  const h = harness(); assert.equal((await h.service.createReikiMasterPaymentMethodSession()).status, "ready");
  const params = h.calls.find((call) => call.name === "portal").input;
  assert.equal(params.customer, "cus_test_master"); assert.equal(params.configuration, "bpc_test_reviewed");
  assert.equal(params.flow_data.type, "payment_method_update"); assert.equal(params.return_url, "https://example.test/account/reiki-master-payments");
  assert.equal(params.flow_data.after_completion.redirect.return_url, `https://example.test/account/reiki-master-payments?updated=${h.updateId}`);
  await assert.rejects(harness({ cancelEnabled: true }).service.createReikiMasterPaymentMethodSession(), /unapproved features/);
  await assert.rejects(harness({ badUrl: true }).service.createReikiMasterPaymentMethodSession(), /could not be verified/);
});
test("explicit card application verifies customer, card and Master subscription with read-back", async () => {
  const h = harness(); assert.equal((await h.service.completeReikiMasterPaymentMethodUpdate(h.updateId)).status, "updated");
  const apply = h.calls.find((call) => call.name === "apply").input;
  assert.equal(apply.subscription.id, "sub_test_master"); assert.equal(apply.paymentMethodId, "pm_test_new");
  assert.equal(h.calls.filter((call) => call.name === "subscription").length, 2);
  assert.ok(h.calls.findIndex((call) => call.name === "apply") < h.calls.findIndex((call) => call.name === "finish_reiki_master_payment_update"));
});
test("foreign update state, payment method or subscription cannot change a plan", async () => {
  const state = harness({ foreignUpdate: true }); assert.equal((await state.service.completeReikiMasterPaymentMethodUpdate(state.updateId)).status, "unavailable");
  for (const options of [{ foreignMethod: true }, { foreignSubscription: true }]) {
    const h = harness(options); await assert.rejects(h.service.completeReikiMasterPaymentMethodUpdate(h.updateId));
    assert.equal(h.calls.some((call) => call.name === "apply"), false);
  }
});
test("unchanged card and completed update do not repeat provider writes", async () => {
  for (const [options, status] of [[{ unchanged: true }, "unchanged"], [{ completed: true }, "already_updated"]]) {
    const h = harness(options); assert.equal((await h.service.completeReikiMasterPaymentMethodUpdate(h.updateId)).status, status);
    assert.equal(h.calls.some((call) => call.name === "apply"), false);
  }
});
test("forged success query never renders an unverified card-update success message", async () => {
  const element = (type, props) => ({ type, props });
  const page = load("../src/app/account/reiki-master-payments/page.tsx", {
    "react/jsx-runtime": { jsx: element, jsxs: element }, "next/link": { default: "a" },
    "next/navigation": { redirect: () => { throw new Error("Unexpected redirect"); } },
    "@/components/page-shell": { PageShell: "main" }, "@/lib/env": { integrations: { supabase: true } },
    "@/components/reiki-master-payment-card": { ReikiMasterPaymentCard: "section" },
    "@/lib/member-access": { getCurrentUserWithAccess: async () => ({ user: { email: "student@example.test" } }) },
    "@/lib/reiki-master-payment-portal-server": { loadReikiMasterStudentPaymentAccount: async () => ({ id: randomUUID() }), loadReikiMasterPaymentUpdate: async () => null },
    "./actions": { applyReikiMasterPaymentUpdate: () => {}, openReikiMasterPaymentUpdate: () => {} },
  });
  const rendered = JSON.stringify(await page.default({ searchParams: Promise.resolve({ status: "updated", updated: randomUUID() }) }));
  assert.equal(rendered.includes("has been applied"), false);
});
