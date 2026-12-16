import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { test } from "node:test";
import ts from "typescript";
import * as crypto from "node:crypto";

function load(file, dependencies = {}) {
  const js = ts.transpileModule(fs.readFileSync(new URL(file, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  const context = { exports: {}, console: { error() {} }, require(name) {
    if (name === "@/lib/reiki-master-local-test" && !(name in dependencies)) return { isReikiMasterLocalTestApproved: () => false, getReikiMasterLocalTestContext: () => null, assertReikiMasterLocalTestRecipient: () => undefined }; assert.ok(Object.hasOwn(dependencies, name), `Unexpected import: ${name}`);
    return dependencies[name];
  } };
  vm.runInNewContext(js, context);
  return context.exports;
}

const interest = load("../src/lib/reiki-master-interest.ts");
const security = load("../src/lib/form-security.ts", {
  "@/lib/env": { env: {}, integrations: { turnstile: false } },
});

function createHarness(options = {}) {
  const stored = [];
  const forwarded = [];
  const receipts = [];
  const action = load("../src/app/reiki-master-program/inquire/actions.ts", {
    "node:crypto": crypto,
    "@/lib/reiki-master-local-test": { isReikiMasterLocalTestApproved: () => false, assertReikiMasterLocalTestRecipient(email) {
      assert.equal(email, "student@example.com");
      if (options.localRecipientRejected) throw new Error("Synthetic local recipient rejection");
    } },
    "@/lib/reiki-master-delivery": { REIKI_MASTER_MESSAGE_DELIVERY_APPROVED: options.receiptApproved === true, sendReikiMasterApplicationReceiptEmail: async (input) => { receipts.push(input); if (options.receiptFailure) throw new Error("Ambiguous provider outcome"); } },
    "@/lib/env": { integrations: { supabase: options.storageConfigured !== false, emailForwarding: options.forwardingConfigured !== false, emailDelivery: true } },
    "@/lib/email": { async sendInquiryForwardEmail(value) {
      forwarded.push(JSON.parse(JSON.stringify(value)));
      if (options.forwardFailure) throw new Error("Simulated forwarding error");
      return { skipped: false };
    } },
    "@/lib/form-security": { ...security, hasValidTurnstileToken: async () => options.validToken !== false },
    "@/lib/reiki-master-interest": interest,
    "@/lib/reiki-master-program": { getReikiMasterEnrollmentWindow: () => options.enrollmentClosed ? "closed" : "early_bird" },
    "@/lib/supabase/admin": { createSupabaseAdminClient() {
      if (options.throwStorage) throw new Error("Simulated unavailable connection");
      return { from(table) {
        assert.equal(table, "contact_inquiries");
        return { async insert(row) {
          stored.push(JSON.parse(JSON.stringify(row)));
          return { error: options.storageFailure ? { message: "Simulated storage error" } : null };
        } };
      } };
    } },
  });
  return { stored, forwarded, receipts, async submit(overrides = {}) {
    const formData = new FormData();
    const fields = {
      name: "Student Example", email: "STUDENT@EXAMPLE.COM", reikiTraining: "Reiki II, completed last year.",
      holyFirePlacements: "unsure",
      questions: "What will the live schedule be?", contactConsent: "yes", startedAt: String(Date.now() - 5000),
      ...overrides,
    };
    for (const [key, value] of Object.entries(fields)) if (value !== undefined) formData.set(key, value);
    return action.submitReikiMasterInterest(interest.initialReikiMasterInterestState, formData);
  } };
}

test("closed enrollment rejects stale applications without storage or email", async () => {
  const harness = createHarness({ enrollmentClosed: true });
  const result = await harness.submit();
  assert.equal(result.status, "error");
  assert.match(result.message, /closed/);
  assert.equal(harness.stored.length, 0);
  assert.equal(harness.forwarded.length, 0);
});

test("legacy interest rejects an unauthorized local test identity before saving or notifying", async () => {
  const harness = createHarness({ localRecipientRejected: true });
  const result = await harness.submit();
  assert.equal(result.status, "error");
  assert.equal(harness.stored.length, 0);
  assert.equal(harness.forwarded.length, 0);
  assert.equal(harness.receipts.length, 0);
});

test("applicant receipts stay approval-gated and never turn delivery errors into duplicate application requests", async () => {
  const closed = createHarness();
  await closed.submit();
  assert.equal(closed.receipts.length, 0);
  const approved = createHarness({ receiptApproved: true, forwardFailure: true });
  const result = await approved.submit();
  assert.equal(result.status, "saved");
  assert.equal(approved.stored.length, 1);
  assert.equal(approved.receipts.length, 1);
  assert.equal(approved.receipts[0].email, "student@example.com");
  assert.match(approved.receipts[0].idempotencyKey, /^reiki-master-application-[a-f0-9]{64}$/);
  const failed = createHarness({ receiptApproved: true, receiptFailure: true });
  assert.equal((await failed.submit()).status, "saved");
  assert.equal(failed.stored.length, 1);
  assert.equal(failed.receipts.length, 1);
  const invalid = createHarness({ receiptApproved: true });
  assert.equal((await invalid.submit({ contactConsent: "" })).status, "error");
  assert.equal(invalid.receipts.length, 0);
});

test("valid interest is saved before owner forwarding with dedicated type and consent record", async () => {
  const harness = createHarness();
  const result = await harness.submit({ name: "  Student Example  " });
  assert.equal(result.status, "saved");
  assert.equal(harness.stored.length, 1);
  assert.equal(harness.forwarded.length, 1);
  const row = harness.stored[0];
  assert.equal(row.name, "Student Example");
  assert.equal(row.email, "student@example.com");
  assert.equal(row.inquiry_type, "reiki-master-mentorship");
  assert.equal(row.status, "new");
  assert.match(row.message, /Consent version: 2026-12-02/);
  assert.match(row.message, /No general marketing subscription requested/);
  assert.equal(harness.forwarded[0].message, row.message);
});

test("Placement question rejects an empty, missing or unrecognized self-report without saving", async () => {
  for (const holyFirePlacements of [undefined, "", " ", "automatically_eligible", "ALREADY_RECEIVED"]) {
    const harness = createHarness();
    const result = await harness.submit({ holyFirePlacements });
    assert.equal(result.status, "error");
    assert.match(result.errors.holyFirePlacements, /Kate can review/);
    assert.equal(harness.stored.length, 0);
    assert.equal(harness.forwarded.length, 0);
  }
});

test("each allowed Placement answer is preserved as self-report for review, never automatic eligibility or a bonus", async () => {
  for (const holyFirePlacements of ["already_received", "needs_bridge", "unsure"]) {
    const harness = createHarness();
    const result = await harness.submit({ holyFirePlacements });
    assert.equal(result.status, "saved");
    assert.equal(harness.stored.length, 1);
    const row = harness.stored[0];
    assert.match(row.message, new RegExp(`Self-report category: ${holyFirePlacements}`));
    assert.match(row.message, /applicant self-report, pending Kate's review/);
    assert.match(row.message, /No automatic eligibility decision has been made/);
    assert.match(row.message, /No payment has been collected/);
    assert.match(row.message, /No first-three enrollment bonus is confirmed/);
    assert.match(result.message, /does not reserve a place or confirm an enrollment bonus/);
    assert.equal(harness.forwarded[0].message, row.message);
  }
});

function renderForm({ placement = "", saved = false } = {}) {
  const node = (type, props) => ({ type, props });
  const component = load("../src/components/reiki-master-interest-form.tsx", {
    "react/jsx-runtime": { jsx: node, jsxs: node, Fragment: "fragment" },
    react: {
      useActionState: () => [saved ? { status: "saved", message: "Application saved for review.", errors: {} } : interest.initialReikiMasterInterestState, () => {}, false],
      useState: (initial) => [{ ...initial, holyFirePlacements: placement }, () => {}],
      useEffect() {},
      useRef: () => ({ current: null }),
    },
    "next/link": { default: "Link" },
    "@/app/reiki-master-program/inquire/actions": { submitReikiMasterInterest() {} },
    "@/components/form-security-fields": { FormSecurityFields: "SecurityFields" },
    "@/lib/reiki-master-interest": interest,
  });
  return component.ReikiMasterInterestForm({ securityWidget: null });
}

function nodes(tree) {
  if (Array.isArray(tree)) return tree.flatMap(nodes);
  if (!tree || typeof tree !== "object") return [];
  return [tree, ...nodes(tree.props?.children)];
}

function textContent(tree) {
  if (Array.isArray(tree)) return tree.map(textContent).join(" ");
  if (tree === null || tree === undefined || tree === false) return "";
  if (typeof tree !== "object") return String(tree);
  return textContent(tree.props?.children);
}

test("application starts without a preselected Placement answer and keeps it required", () => {
  const form = renderForm();
  const select = nodes(form).find((item) => item.type === "select" && item.props.name === "holyFirePlacements");
  assert.ok(select);
  assert.equal(select.props.value, "");
  assert.equal(select.props.required, true);
  assert.match(textContent(form), /Enrollment application for review/);
  assert.match(textContent(form), /Checkout is inactive/);
  assert.match(textContent(form), /does not reserve a place or secure a first-three enrollment bonus/);
});

test("optional Bridge guidance preserves choice and never treats a recording as completed Placements", () => {
  const received = textContent(renderForm({ placement: "already_received" }));
  assert.match(received, /additional Bridge Training is not needed/);
  assert.match(received, /Bridge Training is optional/);
  assert.doesNotMatch(received, /\$111|\$222/);
  const needsBridge = textContent(renderForm({ placement: "needs_bridge" }));
  assert.match(needsBridge, /\$111/);
  assert.match(needsBridge, /\$222/);
  assert.match(needsBridge, /alternative method for receiving Placements remains pending confirmation/);
  assert.match(needsBridge, /educational recording alone does not complete the Placements included in the optional Bridge Training/);
  assert.match(needsBridge, /You may apply for the Master Program without taking it/);
  assert.doesNotMatch(needsBridge, /must complete Bridge Training|Kate.s requirement for this program/);
  const unsure = textContent(renderForm({ placement: "unsure" }));
  assert.match(unsure, /Kate can review your training and Placement history/);
  assert.match(unsure, /whether the optional Bridge would be useful/);
  assert.doesNotMatch(unsure, /\$111|\$222/);
});

test("saved application view does not imply payment, admission, a reserved place or a secured bonus", () => {
  const saved = textContent(renderForm({ saved: true }));
  assert.match(saved, /Application received for review/);
  assert.match(saved, /does not enroll you in the program, reserve a place, confirm an enrollment bonus or create a payment obligation/);
  assert.match(saved, /Kate will review your training and Placement history/);
  assert.doesNotMatch(saved, /Your (?:place|bonus|enrollment) (?:is|has been) (?:reserved|secured|confirmed)/i);
});

test("missing fields, malformed email, long values and missing consent never save or email", async () => {
  const invalid = [
    { name: " " }, { name: "One\nTwo" }, { email: "bad@example" }, { email: "one@example.com\nother@example.com" },
    { reikiTraining: " " }, { reikiTraining: "a".repeat(4001) }, { questions: "a".repeat(2001) },
    { contactConsent: undefined }, { contactConsent: "true" },
  ];
  for (const fields of invalid) {
    const harness = createHarness();
    const result = await harness.submit(fields);
    assert.equal(result.status, "error");
    assert.ok(Object.keys(result.errors).length > 0);
    assert.equal(harness.stored.length, 0);
    assert.equal(harness.forwarded.length, 0);
  }
});

test("honeypot, too-fast submission and failed Turnstile never claim a saved inquiry", async () => {
  for (const [options, overrides] of [[{}, { website: "spam" }], [{}, { startedAt: String(Date.now()) }], [{ validToken: false }, {}]]) {
    const harness = createHarness(options);
    const result = await harness.submit(overrides);
    assert.equal(result.status, "error");
    assert.match(result.message, /not been saved/);
    assert.equal(harness.stored.length, 0);
    assert.equal(harness.forwarded.length, 0);
  }
});

test("missing storage config, failed insert and thrown connection errors never forward or report success", async () => {
  for (const options of [{ storageConfigured: false }, { storageFailure: true }, { throwStorage: true }]) {
    const harness = createHarness(options);
    const result = await harness.submit();
    assert.equal(result.status, "error");
    assert.equal(harness.forwarded.length, 0);
  }
});

test("forwarding failure after storage remains saved and asks for no duplicate submission", async () => {
  const harness = createHarness({ forwardFailure: true });
  const result = await harness.submit();
  assert.equal(harness.stored.length, 1);
  assert.equal(result.status, "saved");
  assert.match(result.message, /do not need to submit again/);
});

test("saved inquiry succeeds without email forwarding or optional questions", async () => {
  const harness = createHarness({ forwardingConfigured: false });
  const result = await harness.submit({ questions: undefined });
  assert.equal(result.status, "saved");
  assert.equal(harness.stored.length, 1);
  assert.equal(harness.forwarded.length, 0);
});

test("both Master checkout aliases redirect before offer lookup or Stripe side effects", async () => {
  const forbidden = () => { throw new Error("Closed enrollment reached a side effect"); };
  const route = load("../src/app/api/checkout/route.ts", {
    "next/server": { NextResponse: { redirect: (url, options) => ({ url, ...options }) } },
    "@/lib/env": { env: { siteUrl: "https://bethelightness.com/" }, integrations: { stripe: true } },
    "@/lib/offers": { getOfferBySlug: forbidden, isPurchaseOptionAvailable: forbidden },
    "@/lib/reiki-rising-agreement": {},
    "@/lib/holiday-gift-campaign": { addHolidayCheckoutMetadata: forbidden, isHolidayCampaignActive: forbidden },
    "@/lib/holiday-gift-order": { parseHolidayGiftOrder: forbidden },
  });
  for (const slug of ["reiki-master-mentorship", "reiki-master-program"]) {
    const form = new FormData();
    form.set("slug", slug);
    form.set("optionKey", "early-bird-full");
    const result = await route.POST({ formData: async () => form });
    assert.equal(result.status, 303);
    assert.equal(result.url, "https://bethelightness.com/reiki-master-program/inquire");
  }
});
