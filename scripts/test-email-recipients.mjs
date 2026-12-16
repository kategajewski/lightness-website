import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { test } from "node:test";
import ts from "typescript";

const source = ts.transpileModule(fs.readFileSync(new URL("../src/lib/email.ts", import.meta.url), "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const reference = { id: "e62d16ea-46e5-417f-b145-c8a70634be55", submittedAt: "2026-10-28T19:00:00.000Z" };

function localGuard(environment) {
  const code = ts.transpileModule(fs.readFileSync(new URL("../src/lib/reiki-master-local-test.ts", import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const context = { exports: {}, URL, process: { env: environment } };
  vm.runInNewContext(code, context);
  return context.exports;
}

function harness({ resend = true, gmail = true, rejected = false, forwarding = " owner@example.invalid, second@example.invalid, owner@example.invalid ", admins = ["second@example.invalid", "admin@example.invalid"], localEnvironment = {} } = {}) {
  const requests = [];
  const messages = [];
  const errors = [];
  let transportCreations = 0;
  const env = {
    emailFrom: "Lightness <sender@example.invalid>", contactForwardTo: forwarding,
    resendApiKey: resend ? "synthetic-resend-key" : "",
    gmailAuthUser: gmail ? "sender@example.invalid" : "",
    gmailAppPassword: gmail ? "synthetic-gmail-password" : "",
    siteUrl: "https://example.invalid",
  };
  const dependencies = {
    nodemailer: { default: { createTransport: () => { transportCreations++; return { sendMail: async message => { messages.push(message); return { messageId: "synthetic-only" }; } }; } } },
    "@/lib/reiki-master-local-test": localGuard(localEnvironment),
    "@/lib/env": { env, integrations: {} },
    "@/lib/gift-certificates": {}, "@/lib/offers": {}, "@/lib/reiki-rising-live-calls": {},
    "@/lib/site": { site: { adminEmails: admins, links: {} } },
  };
  const context = {
    exports: {}, Buffer, URL,
    console: { error: (...args) => errors.push(args) },
    require(name) { assert.ok(Object.hasOwn(dependencies, name), `Unexpected import: ${name}`); return dependencies[name]; },
    fetch: async (url, options) => {
      assert.equal(url, "https://api.resend.com/emails");
      requests.push({ url, options, body: JSON.parse(options.body) });
      return { ok: !rejected, status: rejected ? 422 : 200, text: async () => "Synthetic provider rejection" };
    },
  };
  vm.runInNewContext(source, context, { filename: "email.ts" });
  return { email: context.exports, requests, messages, errors, transportCreations: () => transportCreations };
}

const recipients = ["owner@example.invalid", "second@example.invalid", "admin@example.invalid"];

test("intake notifications send distinct owner addresses as a Resend recipient array without Gmail fallback", async () => {
  const h = harness();
  const result = await h.email.sendClientIntakeOwnerNotification(reference);
  assert.equal(result.skipped, false);
  assert.equal(h.requests.length, 1);
  assert.deepEqual(h.requests[0].body.to, recipients);
  assert.equal(h.messages.length, 0);
  assert.equal(h.errors.length, 0);
  const body = h.requests[0].body;
  assert.deepEqual(Object.keys(body).sort(), ["from", "html", "subject", "text", "to"]);
  assert.equal(body.subject, "A signed client intake is ready to review");
  assert.equal(body.text, `A signed client intake is ready to review\n\nSubmission reference: ${reference.id}\nSubmitted at: ${reference.submittedAt}\nhttps://bethelightness.com/client-intakes`);
  assert.equal(body.attachments, undefined);
  assert.equal(body.reply_to, undefined);
});

test("intake notification Gmail transport accepts the same owner recipient array", async () => {
  const h = harness({ resend: false });
  assert.equal((await h.email.sendClientIntakeOwnerNotification(reference)).skipped, false);
  assert.equal(h.requests.length, 0);
  assert.equal(h.messages.length, 1);
  assert.deepEqual(Array.from(h.messages[0].to), recipients);
  assert.equal(h.messages[0].attachments, undefined);
  assert.equal(h.messages[0].replyTo, undefined);
});

test("a rejected Resend request preserves the recipient array for Gmail fallback", async () => {
  const h = harness({ rejected: true });
  assert.equal((await h.email.sendClientIntakeOwnerNotification(reference)).skipped, false);
  assert.equal(h.requests.length, 1);
  assert.deepEqual(h.requests[0].body.to, recipients);
  assert.equal(h.messages.length, 1);
  assert.deepEqual(Array.from(h.messages[0].to), recipients);
  assert.equal(h.errors.length, 1);
});

for (const resend of [true, false]) {
  test(`existing single-recipient email remains a string through ${resend ? "Resend" : "Gmail"}`, async () => {
    const h = harness({ resend });
    await h.email.sendPasswordRecoveryEmail({ email: "client@example.invalid", recoveryUrl: "https://example.invalid/reset?token=synthetic" });
    assert.equal(resend ? h.requests[0].body.to : h.messages[0].to, "client@example.invalid");
    assert.equal(h.requests.length, resend ? 1 : 0);
    assert.equal(h.messages.length, resend ? 0 : 1);
  });
}

test("unconfigured intake notifications skip without calling either mail provider", async () => {
  const h = harness({ resend: false, gmail: false });
  assert.equal((await h.email.sendClientIntakeOwnerNotification(reference)).skipped, true);
  assert.equal(h.requests.length + h.messages.length, 0);
});

test("Resend failure without Gmail remains an error for the save-safe caller to handle", async () => {
  const h = harness({ rejected: true, gmail: false });
  await assert.rejects(() => h.email.sendClientIntakeOwnerNotification(reference), /Resend email failed: 422/);
  assert.equal(h.requests.length, 1);
  assert.equal(h.messages.length, 0);
});

const isolatedEnvironment = {
  REIKI_MASTER_LOCAL_TEST_MODE: "true",
  NEXT_PUBLIC_SITE_URL: "http://localhost:3047",
  STRIPE_SECRET_KEY: "sk_test_syntheticnotacredential123",
  NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: "pk_test_syntheticnotacredential123",
  NEXT_PUBLIC_SUPABASE_URL: "https://abcdefghijklmnopqrst.supabase.co",
  REIKI_MASTER_LOCAL_TEST_SUPABASE_REF: "abcdefghijklmnopqrst",
  REIKI_MASTER_LOCAL_TEST_RECIPIENTS: "controlled@example.test",
};

for (const resend of [true, false]) {
  test(`local test delivery rejects an unrelated recipient before ${resend ? "Resend fetch" : "Gmail transport"}`, async () => {
    const h = harness({ resend, localEnvironment: isolatedEnvironment });
    await assert.rejects(h.email.sendPasswordRecoveryEmail({ email: "unrelated@example.test", recoveryUrl: "http://localhost:3047/reset-password?token=synthetic" }), /controlled recipients/);
    assert.equal(h.requests.length, 0);
    assert.equal(h.messages.length, 0);
    assert.equal(h.transportCreations(), 0);
  });
}

test("a mixed owner recipient set cannot partially send in local test mode", async () => {
  const h = harness({ localEnvironment: isolatedEnvironment, forwarding: "controlled@example.test", admins: ["unrelated@example.test"] });
  await assert.rejects(h.email.sendClientIntakeOwnerNotification(reference), /controlled recipients/);
  assert.equal(h.requests.length, 0);
  assert.equal(h.messages.length, 0);
  assert.equal(h.transportCreations(), 0);
});

test("explicit test delivery with invalid isolation fails closed before provider work", async () => {
  const h = harness({ localEnvironment: { ...isolatedEnvironment, VERCEL: "1" } });
  await assert.rejects(h.email.sendWebsiteEmail({ from: "sender@example.test", to: "controlled@example.test", subject: "Synthetic test", text: "Synthetic test", html: "<p>Synthetic test</p>" }), /controlled recipients/);
  assert.equal(h.requests.length, 0);
  assert.equal(h.transportCreations(), 0);
});

test("an allowlisted test recipient can use the existing mocked provider path", async () => {
  const h = harness({ localEnvironment: isolatedEnvironment });
  await h.email.sendWebsiteEmail({ from: "sender@example.test", to: "controlled@example.test", subject: "Synthetic test", text: "Synthetic test", html: "<p>Synthetic test</p>" });
  assert.equal(h.requests.length, 1);
  assert.equal(h.requests[0].body.to, "controlled@example.test");
  assert.equal(h.messages.length, 0);
});
