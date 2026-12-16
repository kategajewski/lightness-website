import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import test from "node:test";
import ts from "typescript";

function load(file, dependencies = {}) {
  const source = ts.transpileModule(fs.readFileSync(new URL(file, import.meta.url), "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const context = { exports: {}, console: { error() {} }, require(name) { if (name === "@/lib/reiki-master-local-test" && !(name in dependencies)) return { isReikiMasterLocalTestApproved: () => false, getReikiMasterLocalTestContext: () => null, assertReikiMasterLocalTestRecipient: () => undefined }; assert.ok(Object.hasOwn(dependencies, name), `Unexpected question dependency ${name}`); return dependencies[name]; } };
  vm.runInNewContext(source, context);
  return context.exports;
}
const questions = load("../src/lib/reiki-master-questions.ts");
const security = load("../src/lib/form-security.ts", { "@/lib/env": { env: {}, integrations: { turnstile: false } } });
function harness(options = {}) {
  const stored = [], forwarded = [], calls = [];
  const action = load("../src/app/reiki-master-program/questions/actions.ts", {
    ...(options.recipientGuard ? { "@/lib/reiki-master-local-test": { assertReikiMasterLocalTestRecipient: options.recipientGuard } } : {}),
    "@/lib/env": { integrations: { supabase: options.configured !== false, emailForwarding: options.forwarding !== false } },
    "@/lib/reiki-master-questions": questions,
    "@/lib/form-security": { ...security, hasValidTurnstileToken: async (_form, expectedAction) => { calls.push(expectedAction); return options.security !== false; } },
    "@/lib/email": { sendInquiryForwardEmail: async (row) => { assert.equal(stored.length, 1, "Owner email must follow durable storage"); forwarded.push(JSON.parse(JSON.stringify(row))); if (options.forwardError) throw new Error("Uncertain notification"); } },
    "@/lib/supabase/admin": { createSupabaseAdminClient() {
      if (options.storageThrow) throw new Error("Unavailable");
      return { from(table) { assert.equal(table, "contact_inquiries"); return { async insert(row) { stored.push(JSON.parse(JSON.stringify(row))); return { error: options.storageError ? { message: "Synthetic failure" } : null }; } }; } };
    } },
  });
  return { stored, forwarded, calls, async submit(changes = {}) {
    const form = new FormData();
    const values = { name: "Student Example", email: "STUDENT@EXAMPLE.TEST", message: "I trained in another lineage. Can I ask about my certificate?", preferredContact: "email", contactConsent: "yes", startedAt: String(Date.now() - 5000), ...changes };
    for (const [key,value] of Object.entries(values)) if (value !== undefined) form.set(key, value);
    return await action.submitReikiMasterQuestion(questions.initialReikiMasterQuestionState, form);
  } };
}

test("an eligibility question stores before notification and never creates payment or admission from forged fields", async () => {
  const h = harness();
  const result = await h.submit({ paid: "true", eligibilityApproved: "true", firstThreeBonus: "true", certificateVerified: "true" });
  assert.equal(result.status, "saved");
  assert.match(result.message, /selected email/);
  assert.equal(h.stored.length, 1);
  assert.equal(h.forwarded.length, 1);
  const row = h.stored[0];
  assert.equal(row.inquiry_type, "reiki-master-eligibility-question");
  assert.equal(row.email, "student@example.test");
  assert.equal(row.phone, null);
  assert.match(row.message, /Consent version: 2026-12-03/);
  assert.match(row.message, /No payment, place reservation, enrollment bonus or program access/);
  assert.equal(row.paid, undefined);
  assert.equal(row.eligibilityApproved, undefined);
  assert.deepEqual(h.calls, ["reiki_master_question"]);
});

test("a local-test recipient rejection stops before security, storage or owner notification", async () => {
  const checked = [];
  const h = harness({ recipientGuard(email) { checked.push(email); throw new Error("Outside controlled local recipients"); } });
  const result = await h.submit();
  assert.equal(result.status, "error");
  assert.match(result.message, /has not been saved/);
  assert.deepEqual(checked, ["student@example.test"]);
  assert.deepEqual(h.calls, []);
  assert.deepEqual(h.stored, []);
  assert.deepEqual(h.forwarded, []);
});

test("phone preference requires a usable number and preserves preferred personal contact", async () => {
  const h = harness();
  assert.equal((await h.submit({ preferredContact: "phone", phone: "+1 (631) 555-0199" })).status, "saved");
  assert.equal(h.stored[0].phone, "+1 (631) 555-0199");
  assert.match(h.stored[0].message, /Preferred contact: Phone/);
  assert.match(h.stored[0].message, /Kate may reply about this question using my preferred contact method \(phone\)/);
  assert.equal(h.forwarded[0].phone, h.stored[0].phone);
});

test("email preference does not retain or forward an unnecessary phone number", async () => {
  const h = harness();
  assert.equal((await h.submit({ preferredContact: "email", phone: "+1 6315550199" })).status, "saved");
  assert.equal(h.stored[0].phone, null);
  assert.equal(h.forwarded[0].phone, null);
  assert.ok(!h.stored[0].message.includes("6315550199"));
});

test("invalid identity, consent, preference or phone never saves or notifies", async () => {
  for (const fields of [{ name: "a" }, { name: "Name\nInjected" }, { email: "invalid" }, { message: "short" }, { message: "x".repeat(4001) }, { preferredContact: "sms" }, { preferredContact: "" }, { preferredContact: "phone" }, { preferredContact: "phone", phone: "not a number" }, { preferredContact: "phone", phone: "+1 6315550199\nInjected" }, { preferredContact: "phone", phone: "1".repeat(16) }, { contactConsent: "" }]) {
    const h = harness();
    assert.equal((await h.submit(fields)).status, "error");
    assert.equal(h.stored.length, 0);
    assert.equal(h.forwarded.length, 0);
  }
});

test("honeypot, timing and security failures never report a saved question", async () => {
  for (const [options, fields] of [[{}, { website: "spam" }], [{}, { startedAt: undefined }], [{}, { startedAt: String(Date.now()) }], [{ security: false }, {}]]) {
    const h = harness(options);
    const result = await h.submit(fields);
    assert.equal(result.status, "error");
    assert.match(result.message, /has not been saved/);
    assert.equal(h.stored.length, 0);
    assert.equal(h.forwarded.length, 0);
  }
});

test("unconfigured storage and insert or connection failures do not notify or claim success", async () => {
  for (const options of [{ configured: false }, { storageError: true }, { storageThrow: true }]) {
    const h = harness(options);
    assert.equal((await h.submit()).status, "error");
    assert.equal(h.forwarded.length, 0);
  }
});

test("uncertain owner notification preserves the saved question without asking for another submission", async () => {
  const h = harness({ forwardError: true });
  const result = await h.submit({ preferredContact: "phone", phone: "6315550199" });
  assert.equal(result.status, "saved");
  assert.match(result.message, /selected phone/);
  assert.match(result.message, /notification was delayed/);
  assert.match(result.message, /do not need to submit again/);
  assert.equal(h.stored.length, 1);
  assert.equal(h.forwarded.length, 1);
});

test("a saved question does not depend on email-forwarding configuration", async () => {
  const h = harness({ forwarding: false });
  assert.equal((await h.submit()).status, "saved");
  assert.equal(h.stored.length, 1);
  assert.equal(h.forwarded.length, 0);
});
