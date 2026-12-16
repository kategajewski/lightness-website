import assert from "node:assert/strict";
import * as crypto from "node:crypto";
import fs from "node:fs";
import vm from "node:vm";
import test from "node:test";
import ts from "typescript";

function load(file, dependencies = {}) {
  const compiled = ts.transpileModule(fs.readFileSync(new URL(file, import.meta.url), "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const context = { exports: {}, URL, FormData, Request, Response, Date, require(name) { if (name === "@/lib/reiki-master-local-test" && !(name in dependencies)) return { isReikiMasterLocalTestApproved: () => false, getReikiMasterLocalTestContext: () => null, assertReikiMasterLocalTestRecipient: () => undefined }; assert.ok(Object.hasOwn(dependencies, name), `Unexpected dependency: ${name}`); return dependencies[name]; } };
  vm.runInNewContext(compiled, context);
  return context.exports;
}
const program = load("../src/lib/reiki-master-program.ts");
const rules = load("../src/lib/reiki-master-enrollment.ts", { "@/lib/reiki-master-program": program });
const admission = load("../src/lib/reiki-master-admission.ts", { "@/lib/reiki-master-enrollment": rules });
const terms = load("../src/lib/reiki-master-enrollment-terms.ts");
const checkout = load("../src/lib/reiki-master-checkout.ts", { "@/lib/reiki-master-enrollment": rules, "@/lib/reiki-master-program": program, "@/lib/reiki-master-admission": admission });
const forbidden = () => assert.fail("A closed or rejected enrollment must not access an external service");
const server = load("../src/lib/reiki-master-checkout-server.ts", {
  "server-only": {}, "node:crypto": crypto, "@/lib/env": { env: { siteUrl: "https://example.test" } },
  "@/lib/reiki-master-enrollment": rules, "@/lib/reiki-master-enrollment-terms": terms, "@/lib/reiki-master-checkout": checkout,
  "@/lib/stripe/server": { getStripe: forbidden },
  "@/lib/reiki-master-payment-care-server": { registerReikiMasterPaymentPlan: forbidden },
  "@/lib/reiki-master-admission-server": { createReikiMasterCheckoutHold: forbidden, attachReikiMasterCheckoutSession: forbidden, expireReikiMasterCheckoutHold: forbidden },
  "@/lib/reiki-master-delivery": { REIKI_MASTER_MESSAGE_DELIVERY_APPROVED: false },
  "@/lib/reiki-master-payment-care": { isReikiMasterPaymentCareApproved: () => false },
});
const installments = load("../src/lib/reiki-master-installments.ts", { "@/lib/reiki-master-enrollment": rules });
const fulfillment = load("../src/lib/reiki-master-fulfillment.ts", {
  "server-only": {}, "node:crypto": crypto, "@/lib/env": { env: { siteUrl: "https://example.test" }, integrations: { supabase: false } },
  "@/lib/supabase/admin": { createSupabaseAdminClient: forbidden }, "@/lib/reiki-master-enrollment": rules,
  "@/lib/reiki-master-checkout-server": server, "@/lib/reiki-master-checkout": checkout, "@/lib/reiki-master-installments": installments,
  "@/lib/reiki-master-admission-server": { finalizeReikiMasterCheckoutHold: forbidden },
  "@/lib/reiki-master-delivery": { sendReikiMasterEnrollmentEmail: forbidden, REIKI_MASTER_MESSAGE_DELIVERY_APPROVED: false },
  "@/lib/stripe/server": { getStripe: forbidden },
  "@/lib/reiki-master-payment-care-server": { registerReikiMasterPaymentPlan: forbidden },
});
const now = new Date("2027-01-04T17:00:00Z");
const holdId = "11111111-1111-4111-8111-111111111111";
const reviewId = "22222222-2222-4222-8222-222222222222";
const enrollmentId = "33333333-3333-4333-8333-333333333333";
const token = "A".repeat(43);
const input = { token, paymentOption: "plan-6", agreementVersion: terms.reikiMasterEnrollmentTerms.version, agreementFullName: "Example Student", quotedPricePhase: "early_bird", quotedTotalCents: 229700, requestId: "44444444-4444-4444-8444-444444444444", acknowledgments: Object.fromEntries(checkout.REIKI_MASTER_ACKNOWLEDGMENT_KEYS.map((key) => [key, true])) };
function hold(option = "plan-6", phase = "early_bird") {
  const quote = rules.quoteReikiMasterTuitionForPhase(option, phase);
  return { hold_id: holdId, review_id: reviewId, student_email: "student@example.test", payment_option: option, price_phase: phase, total_tuition_cents: quote.totalCents,
    initial_paid_cents: quote.initialPaymentCents, payments_cents: Array.from(quote.paymentsCents), expires_at: new Date(now.getTime() + 1800000).toISOString(), status: "reserved" };
}
function paidSession(option = "plan-6", phase = "early_bird") {
  const params = checkout.buildReikiMasterCheckoutParameters(hold(option, phase), "https://example.test", { version: terms.reikiMasterEnrollmentTerms.version, hash: "a".repeat(64) }, now.getTime() / 1000);
  return { id: "cs_test_master_synthetic", object: "checkout.session", status: "complete", payment_status: "paid", livemode: false, currency: "usd", mode: params.mode,
    amount_total: hold(option, phase).initial_paid_cents, metadata: params.metadata, subscription: params.mode === "subscription" ? "sub_master_synthetic" : null,
    client_reference_id: reviewId, payment_method_types: ["card"], customer: "cus_master_synthetic", customer_details: { email: "student@example.test" }, created: now.getTime() / 1000 };
}

test("checkout requires the real invitation format, typed name and every explicit acknowledgment", () => {
  const form = new FormData();
  form.set("invitationToken", token); form.set("paymentOption", "plan-6"); form.set("agreementVersion", input.agreementVersion); form.set("agreementFullName", "  Example   Student  ");
  form.set("quotedPricePhase", "early_bird"); form.set("quotedTotalCents", "229700");
  for (const key of checkout.REIKI_MASTER_ACKNOWLEDGMENT_KEYS) form.set(`acknowledgment_${key}`, "yes");
  assert.equal(checkout.parseReikiMasterCheckoutRequest(form).agreementFullName, "Example Student");
  for (const key of checkout.REIKI_MASTER_ACKNOWLEDGMENT_KEYS) { form.delete(`acknowledgment_${key}`); assert.throws(() => checkout.parseReikiMasterCheckoutRequest(form)); form.set(`acknowledgment_${key}`, "yes"); }
  form.set("invitationToken", "a".repeat(64)); assert.throws(() => checkout.parseReikiMasterCheckoutRequest(form));
  form.set("invitationToken", token); form.set("agreementFullName", ""); assert.throws(() => checkout.parseReikiMasterCheckoutRequest(form));
});

test("Checkout uses the server hold only, card payment and canonical safe return URLs", () => {
  const reserved = hold();
  const params = checkout.buildReikiMasterCheckoutParameters(reserved, "https://example.test", { version: input.agreementVersion, hash: "a".repeat(64) }, now.getTime() / 1000);
  assert.equal(params.mode, "subscription"); assert.equal(params.line_items[0].price_data.unit_amount, 38283);
  assert.deepEqual(Array.from(params.payment_method_types), ["card"]); assert.equal(params.allow_promotion_codes, false);
  assert.equal(params.metadata.checkoutHoldId, holdId); assert.equal(params.metadata.tuitionTotalCents, "229700");
  assert.ok(!params.success_url.includes(token)); assert.ok(!params.cancel_url.includes(token));
  assert.throws(() => checkout.buildReikiMasterCheckoutParameters({ ...reserved, payments_cents: [1] }, "https://example.test", { version: input.agreementVersion, hash: "a".repeat(64) }, now.getTime() / 1000));
  assert.throws(() => checkout.reikiMasterCheckoutOrigin("http://example.test"));
  assert.throws(() => checkout.reikiMasterCheckoutOrigin("https://name:password@example.test"));
  assert.equal(checkout.isReikiMasterRequestOrigin(new Request("https://example.test/api/reiki-master/checkout", { headers: { Origin: "https://evil.test" } }), "https://example.test"), false);
});

function checkoutHarness(overrides = {}) {
  const calls = []; const reserved = hold();
  const deps = { approved: () => true, expectedLiveMode: () => false, installmentsApproved: () => true, now: () => now, siteUrl: "https://example.test",
    createHold: async (value) => { calls.push(["hold", value]); return reserved; },
    createSession: async (params, key) => { calls.push(["stripe", params, key]); return { id: "cs_test_new", status: "open", url: "https://checkout.stripe.com/c/pay/test", livemode: false, expires_at: params.expires_at }; },
    retrieveSession: async () => { calls.push(["retrieve"]); return { id: "cs_test_existing", status: "open", url: "https://checkout.stripe.com/c/pay/existing", livemode: false, expires_at: now.getTime() / 1000 + 60 }; },
    attachSession: async (value) => { calls.push(["attach", value]); },
    expireSession: async (id) => { calls.push(["expire", id]); return { id, status: "expired" }; },
    releaseExpiredHold: async (value) => { calls.push(["release", value]); }, ...overrides };
  return { calls, run: server.createReikiMasterCheckoutProcessor(deps) };
}

test("production and injected closed checkout stop before reservation or Stripe", async () => {
  assert.equal((await server.createReikiMasterCheckout(input)).status, "closed");
  const h = checkoutHarness({ approved: () => false }); assert.equal((await h.run(input)).status, "closed"); assert.equal(h.calls.length, 0);
  const unset = checkoutHarness({ expectedLiveMode: () => null }); await assert.rejects(unset.run(input)); assert.equal(unset.calls.length, 0);
  const noCare = checkoutHarness({ installmentsApproved: () => false }); assert.equal((await noCare.run(input)).status, "closed"); assert.equal(noCare.calls.length, 0);
});
test("successful Checkout attaches the server reservation with a stable idempotency key", async () => {
  const h = checkoutHarness(); assert.equal((await h.run(input)).status, "ready");
  assert.deepEqual(h.calls.map(([kind]) => kind), ["hold", "stripe", "attach"]);
  assert.equal(h.calls[1][2], `reiki-master-checkout-${holdId}`); assert.equal(h.calls[2][1].stripeLivemode, false);
  assert.equal(h.calls[0][1].agreementFullName, "Example Student");
});
test("a stale displayed quote cannot reach Stripe, while an existing matching held quote remains usable", async () => {
  const stale = checkoutHarness({ createHold: async () => hold("plan-6", "regular") });
  await assert.rejects(stale.run(input), /Displayed tuition changed/); assert.ok(!stale.calls.some(([kind]) => kind === "stripe"));
  const wrongAcknowledgment = checkoutHarness({ createHold: async () => ({ ...hold(), checkout_session_id: "cs_test_existing", status: "attached" }) });
  await assert.rejects(wrongAcknowledgment.run({ ...input, quotedPricePhase: "regular", quotedTotalCents: 249700 }), /Displayed tuition changed/);
  assert.equal(wrongAcknowledgment.calls.length, 0);
  const matching = checkoutHarness({ now: () => new Date("2027-01-11T05:00:01Z"), createHold: async () => ({ ...hold(), checkout_session_id: "cs_test_existing", status: "attached" }),
    retrieveSession: async () => ({ id: "cs_test_existing", status: "open", url: "https://checkout.stripe.com/c/pay/existing", livemode: false, expires_at: Date.parse("2027-01-11T05:20:00Z") / 1000 }) });
  assert.equal((await matching.run(input)).status, "ready");
});
test("uncertain Stripe creation retains capacity until absence of a payable session is proved", async () => {
  const h = checkoutHarness({ createSession: async () => { throw new Error("network timeout"); } });
  await assert.rejects(h.run(input)); assert.deepEqual(h.calls.map(([kind]) => kind), ["hold"]);
});
test("attach failure releases a hold only after explicit verified Stripe expiry", async () => {
  const h = checkoutHarness({ attachSession: async () => { throw new Error("storage failed"); } });
  await assert.rejects(h.run(input)); assert.deepEqual(h.calls.map(([kind]) => kind), ["hold", "stripe", "expire", "release"]);
  const uncertain = checkoutHarness({ attachSession: async () => { throw new Error("storage failed"); }, expireSession: async () => { throw new Error("network timeout"); } });
  await assert.rejects(uncertain.run(input)); assert.ok(!uncertain.calls.some(([kind]) => kind === "release"));
});
test("an existing attached Checkout is reused without creating a second payable session", async () => {
  const h = checkoutHarness({ createHold: async () => ({ ...hold(), checkout_session_id: "cs_test_existing", status: "attached" }) });
  assert.equal((await h.run(input)).checkoutUrl, "https://checkout.stripe.com/c/pay/existing"); assert.deepEqual(h.calls.map(([kind]) => kind), ["retrieve"]);
});

function stripeForSchedule(session, { configured = false, mismatch = false } = {}) {
  const writes = []; const quote = rules.quoteReikiMasterTuitionForPhase(session.metadata.paymentOption, session.metadata.pricePhase);
  const subscription = { id: session.subscription, customer: "cus_master_synthetic", livemode: false, start_date: now.getTime() / 1000, schedule: "sub_sched_existing", metadata: { ...session.metadata },
    items: { data: [{ quantity: 1, price: { id: "price_original", product: "prod_master", currency: "usd", unit_amount: quote.initialPaymentCents + (mismatch ? 1 : 0), recurring: { interval: "month", interval_count: 1 } } }] } };
  const schedule = { id: "sub_sched_existing", status: "active", current_phase: { start_date: now.getTime() / 1000 }, end_behavior: "cancel", metadata: configured
    ? { masterFixedPlanConfigured: "true", masterCheckoutSessionId: session.id, tuitionTotalCents: String(quote.totalCents), installmentCount: String(quote.installmentCount) } : null };
  return { writes, stripe: { subscriptions: { retrieve: async () => subscription }, subscriptionSchedules: { retrieve: async () => schedule,
    create: forbidden, update: async (...args) => { writes.push(args); return schedule; } } } };
}
test("all six fixed plans include the paid first month, exact final cents and automatic cancellation", async () => {
  for (const phase of ["early_bird", "regular"]) for (const option of ["plan-4", "plan-6", "plan-8"]) {
    const session = paidSession(option, phase); const h = stripeForSchedule(session);
    assert.equal(await installments.configureReikiMasterInstallments(session, h.stripe), "configured");
    const [, update] = h.writes[0]; const quote = rules.quoteReikiMasterTuitionForPhase(option, phase);
    assert.equal(update.end_behavior, "cancel"); assert.equal(update.proration_behavior, "none");
    assert.equal(update.phases.reduce((sum, p) => sum + p.duration.interval_count, 0), quote.installmentCount);
    const total = update.phases.reduce((sum, p) => sum + p.duration.interval_count * (p.items[0].price_data?.unit_amount ?? quote.initialPaymentCents), 0);
    assert.equal(total, quote.totalCents); assert.equal(update.phases[0].start_date, now.getTime() / 1000);
    if (option !== "plan-4") assert.equal(update.phases.at(-1).items[0].price_data.unit_amount, quote.paymentsCents.at(-1));
  }
});
test("fixed plan retries are idempotent and mismatched subscription prices never get scheduled", async () => {
  const session = paidSession(); const existing = stripeForSchedule(session, { configured: true });
  assert.equal(await installments.configureReikiMasterInstallments(session, existing.stripe), "already_configured"); assert.equal(existing.writes.length, 0);
  const mismatch = stripeForSchedule(session, { mismatch: true }); await assert.rejects(installments.configureReikiMasterInstallments(session, mismatch.stripe)); assert.equal(mismatch.writes.length, 0);
});

const evidence = { eventId: "evt_master_synthetic", eventCreated: now.getTime() / 1000 + 5, eventType: "checkout.session.completed" };
function fulfillmentHarness(overrides = {}) {
  const calls = []; let completed = false; let manual = false;
  const session = paidSession(); const enrollment = { id: enrollmentId, student_email: "student@example.test", checkout_session_id: session.id, bonus_kind: "private_30_minutes" };
  const deps = { approved: () => true, expectedLiveMode: () => false,
    retrieveSession: async () => { calls.push("retrieve"); return session; },
    configureInstallments: async () => { calls.push("schedule"); },
    finalize: async (value) => { calls.push("finalize"); assert.equal(value.payment_confirmed_at, new Date(evidence.eventCreated * 1000).toISOString()); return { outcome: "created", enrollment }; },
    registerPaymentPlan: async () => { calls.push("register"); return { status: "registered" }; },
    claim: async () => { calls.push("claim"); return completed ? { claimed: false, status: "completed" } : manual ? { claimed: false, status: "manual_review" } : { claimed: true, lease_token: "lease", bridge_requirement: "already_qualified", agreement_document: "retained agreement", agreement_version: input.agreementVersion, accepted_at: now.toISOString(), agreement_full_name: "Example Student" }; },
    provisionAccess: async () => { calls.push("portal"); return { status: "provisioned", accessSlug: "reiki-master-mentorship", accountSetup: "new_setup", setupUrl: "https://example.test/portal-setup?token=synthetic", portalHref: "https://example.test/library/reiki-master-program" }; },
    sendWelcome: async (value) => { calls.push("email"); assert.equal(value.idempotencyKey, `reiki-master-welcome-${enrollmentId}`); assert.equal(value.agreementText, "retained agreement"); },
    finish: async (value) => { calls.push(value.status); if (value.status === "completed") completed = true; if (value.status === "manual_review") manual = true; }, ...overrides };
  return { session, calls, run: fulfillment.createReikiMasterFulfillmentProcessor(deps) };
}
test("production and injected closed fulfillment do not retrieve payment or grant access", async () => {
  assert.equal((await fulfillment.fulfillReikiMasterCheckout("cs_test_master_synthetic", evidence)).status, "closed");
  const h = fulfillmentHarness({ approved: () => false }); assert.equal((await h.run("cs_test_master_synthetic", evidence)).status, "closed"); assert.equal(h.calls.length, 0);
});
test("unpaid, wrong-mode, unbound or forged-price sessions stop before schedule, ledger or access", async () => {
  for (const mutation of [
    (s) => { s.payment_status = "unpaid"; }, (s) => { s.livemode = true; }, (s) => { s.client_reference_id = "other"; },
    (s) => { s.metadata.agreementHash = ""; }, (s) => { s.amount_total = 1; }, (s) => { s.payment_method_types = ["us_bank_account"]; },
  ]) {
    const h = fulfillmentHarness(); mutation(h.session); await assert.rejects(h.run(h.session.id, evidence)); assert.deepEqual(h.calls, ["retrieve"]);
  }
});
test("verified payment configures the finite plan then records and fulfills once", async () => {
  const h = fulfillmentHarness(); assert.equal((await h.run(h.session.id, evidence)).status, "completed");
  assert.deepEqual(h.calls, ["retrieve", "schedule", "finalize", "register", "claim", "portal", "email", "completed"]);
  assert.equal((await h.run(h.session.id, evidence)).status, "already_completed"); assert.equal(h.calls.filter((item) => item === "email").length, 1); assert.equal(h.calls.filter((item) => item === "portal").length, 1);
});
test("self-enrollment welcome receives its trusted admission route after paid fulfillment", async () => {
  let welcome;
  const h = fulfillmentHarness({
    claim: async () => ({ claimed: true, lease_token: "lease", admission_method: "certificate_self_enrollment", bridge_requirement: "already_qualified", agreement_document: "retained agreement", agreement_version: input.agreementVersion, accepted_at: now.toISOString(), agreement_full_name: "Example Student" }),
    sendWelcome: async value => { welcome = value; },
  });
  assert.equal((await h.run(h.session.id, evidence)).status, "completed");
  assert.equal(welcome.admissionMethod, "certificate_self_enrollment");
  assert.equal(welcome.bridgeRequirement, "already_qualified");
});
test("ambiguous delivery is retained for manual review instead of automatically sending a second email", async () => {
  const h = fulfillmentHarness({ sendWelcome: async () => { h.calls.push("email"); throw new Error("transport timeout"); } });
  await assert.rejects(h.run(h.session.id, evidence)); assert.equal(h.calls.at(-1), "manual_review");
  assert.equal((await h.run(h.session.id, evidence)).status, "manual_review"); assert.equal(h.calls.filter((item) => item === "email").length, 1);
});

function provisioningHarness({ existingAccount = false, concurrentCreation = false, setupError = false } = {}) {
  const writes = []; const calls = []; let lookups = 0;
  const client = {
    auth: { admin: {
      listUsers: async () => { calls.push("lookup"); lookups++; return { data: { users: existingAccount || (concurrentCreation && lookups > 1) ? [{ email: "student@example.test" }] : [] }, error: null }; },
      createUser: async (input) => { calls.push("create"); assert.equal(input.email, "student@example.test"); assert.ok(input.password); return { error: concurrentCreation ? new Error("Account concurrently created") : null }; },
      generateLink: async (input) => { calls.push("setup"); assert.equal(input.type, "recovery"); assert.equal(input.email, "student@example.test"); return { data: { properties: { hashed_token: "synthetic-secure-link", verification_type: "recovery" } }, error: setupError ? new Error("Setup unavailable") : null }; },
    } },
    from(table) {
      assert.equal(table, "member_access");
      const query = { select: () => query, eq: () => query, maybeSingle: async () => ({ data: null, error: null }), insert: async (value) => { writes.push(value); return { error: null }; } };
      return query;
    },
  };
  const provisioning = load("../src/lib/reiki-master-fulfillment.ts", {
    "server-only": {}, "node:crypto": crypto, "@/lib/env": { env: { siteUrl: "https://example.test" }, integrations: { supabase: true } },
    "@/lib/supabase/admin": { createSupabaseAdminClient: () => client }, "@/lib/reiki-master-enrollment": rules,
    "@/lib/reiki-master-checkout-server": server, "@/lib/reiki-master-checkout": checkout, "@/lib/reiki-master-installments": installments,
    "@/lib/reiki-master-admission-server": { finalizeReikiMasterCheckoutHold: forbidden },
    "@/lib/reiki-master-delivery": { sendReikiMasterEnrollmentEmail: forbidden, REIKI_MASTER_MESSAGE_DELIVERY_APPROVED: false },
    "@/lib/stripe/server": { getStripe: forbidden }, "@/lib/reiki-master-payment-care-server": { registerReikiMasterPaymentPlan: forbidden },
  });
  return { calls, writes, provisioning };
}

test("existing Master and Bridge students keep their current password with no recovery link", async () => {
  for (const [method, slug, path] of [["provisionReikiMasterPortalAccess", "reiki-master-mentorship", "reiki-master-program"], ["provisionReikiMasterBridgePortalAccess", "reiki-master-bridge", "reiki-master-bridge"]]) {
    const h = provisioningHarness({ existingAccount: true });
    const result = await h.provisioning[method]("Student@example.test");
    assert.equal(result.status, "provisioned"); assert.equal(result.accountSetup, "existing_login");
    assert.equal(result.accessSlug, slug); assert.equal(result.portalHref, `https://example.test/library/${path}`);
    assert.equal(h.writes.length, 1); assert.equal(h.writes[0].offer_slug, slug);
    assert.equal(result.setupUrl, undefined); assert.equal(result.temporaryPassword, undefined);
    assert.deepEqual(h.calls, ["lookup"]);
  }
});

test("new Master and Bridge students receive the same protected create-password flow", async () => {
  for (const method of ["provisionReikiMasterPortalAccess", "provisionReikiMasterBridgePortalAccess"]) {
    const h = provisioningHarness();
    const result = await h.provisioning[method]("Student@example.test");
    assert.equal(result.accountSetup, "new_setup"); assert.equal(result.temporaryPassword, undefined);
    const link = new URL(result.setupUrl);
    assert.equal(link.origin, "https://example.test"); assert.equal(link.pathname, "/portal-setup");
    assert.equal(link.searchParams.get("token"), "synthetic-secure-link"); assert.equal(link.searchParams.get("type"), "recovery");
    assert.equal(link.searchParams.get("next"), "/create-password"); assert.deepEqual(h.calls, ["lookup", "create", "setup"]);
  }
  const failed = provisioningHarness({ setupError: true });
  await assert.rejects(failed.provisioning.provisionReikiMasterPortalAccess("student@example.test"), /Setup unavailable/);
});

test("concurrent Master and Bridge account creation never replaces the creator's setup link", async () => {
  const h = provisioningHarness({ concurrentCreation: true });
  const result = await h.provisioning.provisionReikiMasterBridgePortalAccess("student@example.test");
  assert.equal(result.accountSetup, "existing_login"); assert.equal(result.setupUrl, undefined);
  assert.equal(h.writes[0].offer_slug, "reiki-master-bridge"); assert.deepEqual(h.calls, ["lookup", "create", "lookup"]);
});

test("paid fulfillment supports existing login but refuses incomplete or unknown new-account setup", async () => {
  let welcome;
  const portalAccess = { status: "provisioned", accessSlug: "reiki-master-mentorship", accountSetup: "existing_login", portalHref: "https://example.test/library/reiki-master-program" };
  const existing = fulfillmentHarness({ provisionAccess: async () => portalAccess, sendWelcome: async (input) => { welcome = input; } });
  assert.equal((await existing.run(existing.session.id, evidence)).status, "completed");
  assert.equal(welcome.portalAccess.accountSetup, "existing_login"); assert.equal(welcome.portalAccess.setupUrl, undefined);
  for (const invalid of [{ ...portalAccess, accountSetup: "new_setup" }, { ...portalAccess, accountSetup: undefined }, { ...portalAccess, setupUrl: "https://example.test/portal-setup?token=unexpected" }]) {
    const h = fulfillmentHarness({ provisionAccess: async () => invalid });
    await assert.rejects(h.run(h.session.id, evidence), /Secure Master account setup/);
    assert.ok(!h.calls.includes("email")); assert.equal(h.calls.at(-1), "manual_review");
  }
});

test("dedicated browser checkout and webhook stay closed before parsing request bodies", async () => {
  const next = { NextResponse: { json: (value, init) => Response.json(value, init), redirect: (url, init) => new Response(null, { ...init, headers: { ...init.headers, Location: String(url) } }) } };
  const route = load("../src/app/api/reiki-master/checkout/route.ts", {
    "next/server": next, "@/lib/env": { env: { siteUrl: "https://example.test" } }, "@/lib/form-security": { hasValidTurnstileToken: forbidden, isLikelyAutomatedSubmission: forbidden },
    "@/lib/reiki-master-enrollment": rules, "@/lib/reiki-master-checkout": checkout, "@/lib/reiki-master-checkout-server": { createReikiMasterCheckout: forbidden },
  });
  const webhook = load("../src/app/api/reiki-master/webhook/route.ts", {
    "next/server": next, "@/lib/stripe/server": { getStripe: forbidden }, "@/lib/reiki-master-fulfillment": fulfillment,
    "@/lib/reiki-master-admission-server": { expireReikiMasterCheckoutHold: forbidden }, "@/lib/reiki-master-checkout-server": server,
    "@/lib/reiki-master-payment-care-server": { processReikiMasterInvoiceEvent: forbidden },
  });
  const stopped = await route.POST({ formData: forbidden });
  assert.equal(stopped.status, 303);
  assert.equal(new URL(stopped.headers.get("location")).searchParams.get("issue"), "enrollment_unavailable");
  assert.equal((await webhook.POST({ text: forbidden })).status, 503);
});
