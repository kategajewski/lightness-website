import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import test from "node:test";
import { createHash } from "node:crypto";
import ts from "typescript";

function load(file, dependencies = {}, globals = {}) {
  const js = ts.transpileModule(fs.readFileSync(new URL(file, import.meta.url), "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  const context = { exports: {}, URL, Intl, FormData, Request, Response, ...globals, require: (name) => { if (name === "@/lib/reiki-master-local-test" && !(name in dependencies)) return { isReikiMasterLocalTestApproved: () => false, getReikiMasterLocalTestContext: () => null, assertReikiMasterLocalTestRecipient: () => undefined }; assert.ok(name in dependencies, `Unexpected dependency ${name}`); return dependencies[name]; } };
  vm.runInNewContext(js, context);
  return context.exports;
}
const program = load("../src/lib/reiki-master-program.ts");
const cohort = "reiki-rising-master-2027-founding";
const admission = { isReikiMasterAdmissionApproved: () => false, isReikiMasterInvitationToken: (token) => typeof token === "string" && /^[A-Za-z0-9_-]{43}$/.test(token) };
const checkout = { reikiMasterCheckoutOrigin: (url) => new URL(url).origin };
const bridgeAgreement = load("../src/lib/reiki-master-bridge-agreement.ts", { "@/lib/reiki-master-program": program });
const bridge = load("../src/lib/reiki-master-bridge.ts", { "@/lib/reiki-master-admission": admission, "@/lib/reiki-master-enrollment": { REIKI_MASTER_COHORT_ID: cohort }, "@/lib/reiki-master-program": program, "@/lib/reiki-master-checkout": checkout, "@/lib/reiki-master-bridge-agreement": bridgeAgreement });
const noCalls = () => { throw new Error("Unexpected production side effect"); };
const server = load("../src/lib/reiki-master-bridge-server.ts", {
  "server-only": {}, "node:crypto": { createHash }, "@/lib/reiki-master-bridge-agreement": bridgeAgreement, "@/lib/env": { env: { siteUrl: "http://localhost:3017" }, integrations: { supabase: false } },
  "@/lib/supabase/admin": { createSupabaseAdminClient: noCalls }, "@/lib/stripe/server": { getStripe: noCalls },
  "@/lib/reiki-master-admission-server": { hashReikiMasterInvitationToken: () => "a".repeat(64), loadReikiMasterInvitation: noCalls },
  "@/lib/reiki-master-checkout-server": { getVerifiedReikiMasterStripeLiveMode: () => null },
  "@/lib/reiki-master-enrollment": { REIKI_MASTER_COHORT_ID: cohort }, "@/lib/reiki-master-bridge": bridge,
  "@/lib/reiki-master-program": program,
  "@/lib/reiki-master-fulfillment": { provisionReikiMasterBridgePortalAccess: noCalls }, "@/lib/reiki-master-delivery": { sendReikiMasterBridgeEmail: noCalls },
});

const now = new Date("2027-01-10T12:00:00Z");
const context = { reviewId: "22222222-2222-4222-8222-222222222222", email: "alex@example.test", bridgeRequirement: "needs_bridge", groupBonusConfirmed: false };
const agreementDocument = bridgeAgreement.reikiMasterBridgeAgreementText("group", 11100);
const agreementHash = createHash("sha256").update(agreementDocument).digest("hex");
const order = { agreement_version: bridgeAgreement.reikiMasterBridgeAgreement.version, agreement_hash: agreementHash, agreement_document: agreementDocument, agreement_full_name: "Alex Example", accepted_at: now.toISOString(), id: "11111111-1111-4111-8111-111111111111", review_id: context.reviewId, student_email: context.email, bridge_option: "group", amount_cents: 11100, stripe_livemode: false, status: "reserved", delivery_status: "pending", checkout_expires_at: new Date(now.getTime() + 1860000).toISOString() };
const input = { token: "A".repeat(43), option: "group", agreementVersion: bridgeAgreement.reikiMasterBridgeAgreement.version, agreementFullName: "Alex Example" };

function session(overrides = {}) {
  return { id: "cs_test_Bridge", object: "checkout.session", mode: "payment", status: "open", payment_status: "unpaid", url: "https://checkout.stripe.com/c/pay/test_bridge", livemode: false, expires_at: Math.floor(Date.parse(order.checkout_expires_at) / 1000), amount_total: 11100, currency: "usd", payment_method_types: ["card"], customer_details: { email: context.email }, metadata: { purchaseType: "reiki_master_bridge", cohortId: cohort, bridgeOrderId: order.id, eligibilityReviewId: context.reviewId, bridgeOption: "group", agreementVersion: order.agreement_version, agreementHash: order.agreement_hash }, ...overrides };
}

function checkoutHarness(overrides = {}) {
  const calls = [];
  const dependencies = {
    approved: () => true, expectedLiveMode: () => false, now: () => now, siteUrl: "https://bethelightness.com",
    loadContext: async () => { calls.push("context"); return { ...context }; },
    reserveOrder: async () => { calls.push("reserve"); return { ...order }; },
    createSession: async () => { calls.push("create"); return session(); },
    retrieveSession: async () => { calls.push("retrieve"); return session(); },
    attachSession: async () => { calls.push("attach"); },
    fulfillBonus: async () => { calls.push("bonus-fulfill"); return { status: "completed" }; },
    ...overrides,
  };
  return { calls, process: server.createReikiMasterBridgeProcessor(dependencies) };
}

test("group approval retains private and recorded restrictions and disabled admission stops side effects", async () => {
  assert.equal(bridge.isReikiMasterBridgeApproved(), false);
  assert.equal(bridge.REIKI_MASTER_BRIDGE_REVIEW.groupWorkflowApproved, true);
  assert.equal(bridge.REIKI_MASTER_BRIDGE_REVIEW.formalPlacementArrangementsApproved, false);
  assert.equal(bridge.REIKI_MASTER_BRIDGE_REVIEW.privateAppointmentWorkflowApproved, false);
  assert.equal((await server.createReikiMasterBridgeCheckout(input)).status, "closed");
  const harness = checkoutHarness({ approved: () => false });
  assert.equal((await harness.process(input)).status, "closed");
  assert.equal(harness.calls.length, 0);
});

test("qualifying Placements bypass the Bridge purchase without reserving an order", async () => {
  assert.equal(bridge.quoteReikiMasterBridge("group", { ...context, bridgeRequirement: "already_qualified" }, now).status, "exempt");
  const harness = checkoutHarness({ loadContext: async () => ({ ...context, bridgeRequirement: "already_qualified" }) });
  assert.equal((await harness.process(input)).status, "exempt");
  assert.equal(harness.calls.length, 0);
});

test("live group quote preserves the exact 5PM Eastern registration cutoff", () => {
  assert.equal(bridge.quoteReikiMasterBridge("group", context, new Date("2027-01-19T21:59:59.999Z")).amountCents, 11100);
  assert.throws(() => bridge.quoteReikiMasterBridge("group", context, new Date("2027-01-19T22:00:00Z")), /registration has closed/);
  assert.equal(bridge.quoteReikiMasterBridge("group", { ...context, groupBonusConfirmed: true }, now).amountCents, 0);
});

test("private and recorded purchases require their own server-reviewed arrangements and retain separate prices", () => {
  for (const option of ["private", "recorded"]) assert.throws(() => bridge.quoteReikiMasterBridge(option, { ...context, groupBonusConfirmed: true }, now), /approve.*arrangements/);
  const arrangement = { id: order.id, option: "private", approved: true, appointmentStartsAt: "2027-01-21T20:00:00Z", preparationCompleteBy: "2027-01-25" };
  assert.equal(bridge.quoteReikiMasterBridge("private", { ...context, groupBonusConfirmed: true, arrangement }, now).amountCents, 22200);
  assert.equal(bridge.quoteReikiMasterBridge("recorded", { ...context, groupBonusConfirmed: true, arrangement: { ...arrangement, option: "recorded" } }, now).amountCents, 11100);
  assert.throws(() => bridge.quoteReikiMasterBridge("private", { ...context, arrangement: { ...arrangement, appointmentStartsAt: "2027-01-26T20:00:00Z" } }, now), /current private Bridge appointment/);
});

test("browser price, paid, eligibility and bonus fields cannot replace the reviewed purchase context", () => {
  const form = new FormData();
  form.set("invitationToken", input.token); form.set("bridgeOption", "group"); form.set("bridgeAcknowledgment", "yes"); form.set("agreementVersion", input.agreementVersion); form.set("agreementFullName", input.agreementFullName);
  form.set("amount_cents", "0"); form.set("paid", "true"); form.set("bonus", "group_bridge");
  assert.equal(Object.keys(bridge.parseReikiMasterBridgeRequest(form)).sort().join(","), "agreementFullName,agreementVersion,option,token");
  form.delete("bridgeAcknowledgment"); assert.throws(() => bridge.parseReikiMasterBridgeRequest(form), /Review the Bridge/);
});

test("new Bridge checkout is a separate one-time order and mismatched server prices never reach Stripe", async () => {
  const params = bridge.buildReikiMasterBridgeCheckoutParameters(order, "https://bethelightness.com", now);
  assert.equal(params.mode, "payment");
  assert.equal(params.metadata.purchaseType, "reiki_master_bridge");
  assert.equal(params.line_items[0].price_data.unit_amount, 11100);
  assert.ok(params.custom_text.submit.message.includes("handled independently"));
  const harness = checkoutHarness();
  assert.equal((await harness.process(input)).status, "ready");
  assert.equal(harness.calls.join(","), "context,reserve,create,attach");
  const mismatch = checkoutHarness({ reserveOrder: async () => ({ ...order, amount_cents: 22200 }) });
  await assert.rejects(mismatch.process(input), /does not match/);
  assert.ok(!mismatch.calls.includes("create"));
});

test("a verified group bonus delivers its separate entitlement without opening a zero-dollar Stripe session", async () => {
  const harness = checkoutHarness({ loadContext: async () => ({ ...context, groupBonusConfirmed: true }), reserveOrder: async (value) => ({ ...order, amount_cents: 0, status: "bonus_entitled", agreement_document: value.agreementDocument, agreement_hash: value.agreementHash }) });
  assert.equal((await harness.process(input)).status, "group_bonus_ready");
  assert.equal(harness.calls.join(","), "bonus-fulfill");
});

test("resuming an existing Checkout does not create another session or falsely confirm a paid URL", async () => {
  const harness = checkoutHarness({ reserveOrder: async () => ({ ...order, status: "checkout_open", stripe_checkout_session_id: "cs_test_Bridge" }) });
  assert.equal((await harness.process(input)).status, "ready");
  assert.equal(harness.calls.join(","), "context,retrieve");
  const pending = checkoutHarness({ reserveOrder: async () => ({ ...order, status: "checkout_open", stripe_checkout_session_id: "cs_test_Bridge" }), retrieveSession: async () => session({ status: "complete", payment_status: "paid" }) });
  assert.equal((await pending.process(input)).status, "verification_pending");
  assert.ok(!pending.calls.includes("create"));
});

test("the proposed short quote hold permits the full group registration window without opening new sessions afterward", async () => {
  const lastMinute = new Date("2027-01-19T21:59:00Z");
  const expires = "2027-01-19T22:30:00Z";
  const lateOrder = { ...order, checkout_expires_at: expires };
  const params = bridge.buildReikiMasterBridgeCheckoutParameters(lateOrder, "https://bethelightness.com", lastMinute);
  assert.equal(params.expires_at, Date.parse(expires) / 1000);
  const resume = checkoutHarness({ now: () => new Date("2027-01-19T22:01:00Z"), reserveOrder: async () => ({ ...lateOrder, status: "checkout_open", stripe_checkout_session_id: "cs_test_Bridge" }), retrieveSession: async () => session({ expires_at: Date.parse(expires) / 1000 }) });
  assert.equal((await resume.process(input)).status, "ready");
  assert.ok(!resume.calls.includes("create"));
  const notOpened = checkoutHarness({ now: () => new Date("2027-01-19T22:01:00Z"), reserveOrder: async () => lateOrder });
  await assert.rejects(notOpened.process(input), /cannot open after the registration deadline/);
  assert.ok(!notOpened.calls.includes("create"));
});

function fulfillmentHarness(overrides = {}) {
  const calls = [];
  const paidOrder = { ...order, status: "paid", stripe_checkout_session_id: "cs_test_Bridge" };
  const dependencies = {
    approved: () => true, expectedLiveMode: () => false,
    retrieveSession: async () => { calls.push("retrieve"); return session({ status: "complete", payment_status: "paid" }); },
    loadOrder: async () => { calls.push("order"); return paidOrder; },
    finalize: async () => { calls.push("finalize"); return paidOrder; },
    claim: async () => { calls.push("claim"); return { claimed: true, lease_token: context.reviewId, order: paidOrder, name: "Alex" }; },
    provisionAccess: async () => { calls.push("bridge-access"); return { status: "provisioned", accessSlug: "reiki-master-bridge", accountSetup: "new_setup", portalHref: "https://example.test/library/reiki-master-bridge", setupUrl: "https://example.test/setup" }; },
    sendConfirmation: async (input) => { calls.push("message"); assert.equal(input.bridgeRequirement, "needs_bridge"); assert.equal(input.portalAccess.accessSlug, "reiki-master-bridge"); },
    finish: async (input) => { calls.push(input.status); },
    ...overrides,
  };
  return { calls, process: server.createReikiMasterBridgeFulfillmentProcessor(dependencies) };
}
const evidence = { eventId: "evt_test_Bridge", eventCreated: Math.floor(now.getTime() / 1000), eventType: "checkout.session.completed" };

test("Bridge confirmation verifies paid server evidence before granting only Bridge access and delivering once", async () => {
  const harness = fulfillmentHarness();
  assert.equal((await harness.process.confirm("cs_test_Bridge", evidence)).status, "completed");
  assert.equal(harness.calls.join(","), "retrieve,order,finalize,claim,bridge-access,message,completed");
  const duplicate = fulfillmentHarness({ claim: async () => ({ claimed: false, status: "completed" }) });
  assert.equal((await duplicate.process.confirm("cs_test_Bridge", evidence)).status, "already_completed");
  assert.ok(!duplicate.calls.includes("message"));
});

test("existing Bridge accounts use current login while new accounts require a setup link", async () => {
  const access = { status: "provisioned", accessSlug: "reiki-master-bridge", accountSetup: "existing_login", portalHref: "https://example.test/library/reiki-master-bridge" };
  let confirmation;
  const existing = fulfillmentHarness({ provisionAccess: async () => access, sendConfirmation: async (value) => { confirmation = value; } });
  assert.equal((await existing.process.confirm("cs_test_Bridge", evidence)).status, "completed");
  assert.equal(confirmation.portalAccess.accountSetup, "existing_login"); assert.equal(confirmation.portalAccess.setupUrl, undefined);
  const missing = fulfillmentHarness({ provisionAccess: async () => ({ ...access, accountSetup: "new_setup" }) });
  await assert.rejects(missing.process.confirm("cs_test_Bridge", evidence), /Bridge-only/);
  assert.ok(missing.calls.includes("manual_review")); assert.ok(!missing.calls.includes("message"));
});

test("unpaid, wrong-product and wrong-mode sessions never finalize or provision Bridge access", async () => {
  for (const change of [{ payment_status: "unpaid" }, { livemode: true }, { mode: "subscription" }, { metadata: { ...session().metadata, purchaseType: "reiki_master_program" } }, { amount_total: 22200 }]) {
    const harness = fulfillmentHarness({ retrieveSession: async () => session({ status: "complete", payment_status: "paid", ...change }) });
    await assert.rejects(harness.process.confirm("cs_test_Bridge", evidence));
    assert.ok(!harness.calls.includes("finalize"));
    assert.ok(!harness.calls.includes("bridge-access"));
  }
});

test("wrong portal entitlement or uncertain email delivery is marked for manual review, never silently completed", async () => {
  const wrong = fulfillmentHarness({ provisionAccess: async () => ({ status: "provisioned", accessSlug: "reiki-master-mentorship", setupUrl: "https://example.test/setup" }) });
  await assert.rejects(wrong.process.confirm("cs_test_Bridge", evidence), /Bridge-only/);
  assert.ok(wrong.calls.includes("manual_review"));
  assert.ok(!wrong.calls.includes("message"));
  const uncertain = fulfillmentHarness({ sendConfirmation: async () => { throw new Error("transport timeout"); } });
  await assert.rejects(uncertain.process.confirm("cs_test_Bridge", evidence), /transport timeout/);
  assert.ok(uncertain.calls.includes("manual_review"));
});

test("public Bridge and its dedicated webhook stop before request parsing while gates remain closed", async () => {
  const response = { json: (value, init) => new Response(JSON.stringify(value), init), redirect: (url, init) => new Response(null, { ...init, headers: { ...init.headers, Location: String(url) } }) };
  const dependencies = { "next/server": { NextResponse: response }, "@/lib/env": { env: { siteUrl: "https://bethelightness.com" } }, "@/lib/form-security": { hasValidTurnstileToken: noCalls, isLikelyAutomatedSubmission: noCalls }, "@/lib/reiki-master-checkout": { isReikiMasterRequestOrigin: noCalls }, "@/lib/reiki-master-bridge": bridge, "@/lib/reiki-master-bridge-server": { createReikiMasterBridgeCheckout: noCalls, processReikiMasterBridgeSession: noCalls }, "@/lib/stripe/server": { getStripe: noCalls } };
  for (const path of ["../src/app/api/reiki-master/bridge/route.ts", "../src/app/api/reiki-master/bridge-webhook/route.ts"]) {
    const route = load(path, dependencies, { process: { env: {} } });
    const result = await route.POST({ formData: noCalls, text: noCalls, headers: { get: noCalls } });
    assert.equal(result.status, path.endsWith("bridge/route.ts") ? 303 : 503);
  }
});
