import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import test from "node:test";
import ts from "typescript";
import * as jsxRuntime from "react/jsx-runtime";

function load(file, dependencies = {}, globals = {}) {
  const js = ts.transpileModule(fs.readFileSync(new URL(file, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  const context = { exports: {}, URL, ...globals, require: (name) => {
    if (name === "react/jsx-runtime") return jsxRuntime;
    if (name === "@/components/reiki-master-review.module.css") return { default: new Proxy({}, { get: (_target, key) => String(key) }) };
    if (name === "@/lib/reiki-master-billing-schedule" && !(name in dependencies)) return { createReikiMasterBillingScheduleDocument: () => assert.fail("Legacy message inputs must not invent a billing confirmation") };
    if (name === "@/lib/reiki-master-local-test" && !(name in dependencies)) return { isReikiMasterLocalTestApproved: () => false, getReikiMasterLocalTestContext: () => null, assertReikiMasterLocalTestRecipient: () => undefined }; assert.ok(name in dependencies, `Unexpected dependency ${name}`);
    return dependencies[name];
  } };
  vm.runInNewContext(js, context);
  return context.exports;
}

const program = load("../src/lib/reiki-master-program.ts");
const messages = load("../src/lib/reiki-master-messages.ts", { "@/lib/reiki-master-program": program });

function preview(env, file = "../src/app/reiki-master-program/review/page.tsx") {
  return load(file, {
    "next/navigation": { notFound() { throw new Error("not-found"); } },
    "@/components/page-shell": { PageShell() {} },
    "next/link": { default: function Link() {} },
    "@/components/reiki-master-student-home": { ReikiMasterStudentHome() {} },
    "@/components/reiki-master-review-journey": { ReikiMasterJourneyReview() {} },
  }, { process: { env } });
}

test("journey review is unavailable by default and on remote or malformed site configuration", () => {
  for (const env of [
    {},
    { REIKI_MASTER_REVIEW_PREVIEW: "true" },
    { NEXT_PUBLIC_SITE_URL: "http://localhost:3017" },
    { REIKI_MASTER_REVIEW_PREVIEW: "false", NEXT_PUBLIC_SITE_URL: "http://localhost:3017" },
    { REIKI_MASTER_REVIEW_PREVIEW: "true", NEXT_PUBLIC_SITE_URL: "http://localhost:3017", VERCEL: "1" },
    { REIKI_MASTER_REVIEW_PREVIEW: "true", NEXT_PUBLIC_SITE_URL: "http://localhost:3017", VERCEL_ENV: "preview" },
    ...["https://bethelightness.com", "https://localhost.evil.test", "file://localhost", "http://name:password@localhost:3017", "not-a-url"].map((url) => ({ REIKI_MASTER_REVIEW_PREVIEW: "true", NEXT_PUBLIC_SITE_URL: url })),
  ]) assert.throws(() => preview(env).default(), /not-found/);
});

test("explicit loopback-only review renders and remains unindexed", () => {
  for (const url of ["http://localhost:3017", "http://127.0.0.1:3017", "http://[::1]:3017"]) {
    const page = preview({ REIKI_MASTER_REVIEW_PREVIEW: "true", NEXT_PUBLIC_SITE_URL: url });
    assert.ok(page.default());
    assert.equal(page.dynamic, "force-dynamic");
    assert.equal(page.metadata.robots.index, false);
    assert.equal(page.metadata.robots.follow, false);
  }
});

test("proposed messages require reviewed Placement status before describing exemption or Bridge preparation", () => {
  for (const kind of ["invitation", "welcome", "bridge"]) assert.throws(() => messages.createReikiMasterMessage(kind), /Reviewed Placement history/);
  assert.match(messages.createReikiMasterMessage("bridge", { bridgeRequirement: "already_qualified" }).text, /No Bridge purchase is needed/);
  assert.match(messages.createReikiMasterMessage("bridge", { bridgeRequirement: "needs_bridge" }).text, /alternative method.*pending teaching-guideline confirmation/);
});

test("welcome stays brief while separate payment copy retains exact installment details and safe links", () => {
  const data = { name: "Alex", bridgeRequirement: "already_qualified", bonusKind: "private_30_minutes", totalTuitionCents: 219700, paymentScheduleCents: [36617, 36617, 36617, 36617, 36617, 36615] };
  const welcome = messages.createReikiMasterMessage("welcome", { ...data, agreementText: "Retained agreement" });
  assert.ok(welcome.text.split(/\s+/).length < 260);
  assert.match(welcome.text, /enrollment agreement is attached/);
  assert.ok(!/\$|monthly payments|45-minute|30-minute|Ignitions|practice logs/.test(welcome.text));
  const confirmed = messages.createReikiMasterMessage("payment_confirmed", data);
  assert.match(confirmed.text, /\$2,197.*6 monthly payments/s);
  assert.match(confirmed.text, /final payment is \$366\.15/);
  const unsafe = messages.createReikiMasterMessage("application_receipt", { programUrl: "javascript:alert(1)" });
  assert.ok(!unsafe.text.includes("javascript:"));
  for (const kind of messages.reikiMasterMessageKinds) {
    const message = messages.createReikiMasterMessage(kind, data);
    assert.ok(message.subject && message.text);
    assert.ok(!message.text.includes("—"));
    assert.ok(!message.text.includes(", and "));
  }
});

test("review uses the actual disabled enrollment form without exposing the full private teaching blueprint", () => {
  const source = fs.readFileSync(new URL("../src/components/reiki-master-review-journey.tsx", import.meta.url), "utf8");
  assert.ok(source.includes("ReikiMasterEnrollmentForm"));
  assert.match(source, /requestId="preview-request-only" preview/);
  assert.ok(!source.includes("reiki-master-curriculum"));
  assert.ok(source.includes('sandbox=""'));
});

test("Bridge confirmations use the selected independent purchase and never invent a purchase for exempt students", () => {
  const privateMessage = messages.createReikiMasterMessage("bridge", { name: "Alex", bridgeRequirement: "needs_bridge", bridgeOption: "private", amountCents: 22200, agreementText: "Retained separate Bridge agreement" });
  assert.match(privateMessage.text, /private Bridge appointment is confirmed.*\$222/s);
  assert.ok(!privateMessage.text.includes("live group training takes place"));
  assert.match(privateMessage.text, /copy of your separate Bridge purchase agreement/);
  const exempt = messages.createReikiMasterMessage("bridge", { bridgeRequirement: "already_qualified", agreementText: "Unrelated Master agreement" });
  assert.ok(!exempt.text.includes("copy of your separate Bridge purchase agreement"));
  assert.throws(() => messages.createReikiMasterMessage("bridge", { bridgeRequirement: "needs_bridge", bridgeOption: "private", amountCents: 0, bonusKind: "group_bridge" }), /price does not match/);
});


test("actual student-home preview has the same loopback-only gate and noindex protection", () => {
  const file = "../src/app/reiki-master-program/review/student-home/page.tsx";
  const local = { REIKI_MASTER_REVIEW_PREVIEW: "true", NEXT_PUBLIC_SITE_URL: "http://localhost:3017" };
  for (const env of [
    {},
    { ...local, REIKI_MASTER_REVIEW_PREVIEW: "false" },
    { ...local, NEXT_PUBLIC_SITE_URL: "https://bethelightness.com" },
    { ...local, NEXT_PUBLIC_SITE_URL: "https://localhost.evil.test" },
    { ...local, NEXT_PUBLIC_SITE_URL: "file://localhost" },
    { ...local, NEXT_PUBLIC_SITE_URL: "http://name:password@localhost" },
    { ...local, NEXT_PUBLIC_SITE_URL: "not-a-url" },
    { ...local, VERCEL: "1" },
    { ...local, VERCEL_ENV: "preview" },
  ]) assert.throws(() => preview(env, file).default(), /not-found/);
  for (const url of ["http://localhost:3017", "http://127.0.0.1:3017", "http://[::1]:3017"]) {
    const page = preview({ ...local, NEXT_PUBLIC_SITE_URL: url }, file);
    const result = page.default();
    const elements = result.props.children;
    assert.equal(elements[1].type.name, "ReikiMasterStudentHome");
    assert.equal(page.dynamic, "force-dynamic");
    assert.equal(page.metadata.robots.index, false);
    assert.equal(page.metadata.robots.follow, false);
  }
  const gallery = fs.readFileSync(new URL("../src/components/reiki-master-review-journey.tsx", import.meta.url), "utf8");
  assert.ok(gallery.includes("Condensed illustration"));
  assert.ok(gallery.includes('href="/reiki-master-program/review/student-home"'));
  assert.ok(!gallery.includes("reiki-master-student-home"));
});


test("self-service enrollment copy never claims a certificate or training was personally verified", () => {
  const data = { name: "Alex", admissionMethod: "certificate_self_enrollment", bridgeRequirement: "already_qualified" };
  const receipt = messages.createReikiMasterMessage("application_receipt", data);
  assert.match(receipt.text, /certificate upload and training answers have been saved/);
  assert.ok(!receipt.text.includes("I’ll review your Reiki training and follow up"));
  const invitation = messages.createReikiMasterMessage("invitation", data);
  assert.equal(invitation.subject, "Continue your Reiki Rising enrollment");
  assert.match(invitation.text, /does not mean it has been verified by Kate/);
  assert.ok(!invitation.text.includes("After reviewing your training"));
  assert.match(invitation.text, /You indicated that you have already received/);
  const welcome = messages.createReikiMasterMessage("welcome", data);
  assert.ok(!/personally verified|Kate has reviewed|certification is approved/i.test(welcome.text));
  assert.throws(() => messages.createReikiMasterMessage("invitation", { ...data, admissionMethod: "browser_approved" }), /Unknown enrollment route/);
});

test("new and existing students receive accurate account guidance in the same welcome", () => {
  const noSend = () => assert.fail("Account guidance review must not send an email");
  const template = load("../src/lib/reiki-master-email-template.ts");
  const delivery = load("../src/lib/reiki-master-delivery.ts", {
    "server-only": {}, "@/lib/email": { sendWebsiteEmail: noSend },
    "@/lib/env": { env: { siteUrl: "https://example.test" }, integrations: { emailDelivery: false } },
    "@/lib/reiki-master-messages": messages, "@/lib/reiki-master-email-template": template,
    "@/lib/reiki-master-agreement-pdf": { createReikiMasterAgreementPdf: noSend },
  });
  const common = { status: "provisioned", portalHref: "https://example.test/library/reiki-master-program" };
  const secureSetupUrl = "https://example.test/portal-setup?token=private-one-time-token&type=recovery&next=%2Fcreate-password";
  for (const [accountSetup, expectedUrl, label] of [["new_setup", secureSetupUrl, "Create my password"], ["existing_login", common.portalHref, "Open my student account"]]) {
    const access = delivery.reikiMasterPortalEmailAccess({ ...common, accountSetup, ...(accountSetup === "new_setup" ? { setupUrl: secureSetupUrl } : {}) });
    assert.equal(access.portalUrl, expectedUrl); assert.equal(access.actionLabel, label);
    const welcome = messages.createReikiMasterMessage("welcome", { name: "Alex", bridgeRequirement: "already_qualified", ...access });
    assert.equal(welcome.subject, "Welcome to Reiki Rising"); assert.ok(welcome.text.includes(expectedUrl));
    assert.ok(!welcome.text.includes("will receive secure account setup")); assert.ok(!welcome.text.includes("Stripe receipt will arrive"));
    const html = template.renderReikiMasterEmailHtml(welcome, access);
    assert.ok(html.includes(label));
    if (accountSetup === "new_setup") {
      assert.match(welcome.text, /Create your password using the link above/);
      assert.ok(!welcome.text.includes("Sign in with your usual email and password"));
    } else {
      assert.match(welcome.text, /Sign in with your usual email and password/);
      assert.ok(!welcome.text.includes("private-one-time-token")); assert.ok(!html.includes("private-one-time-token"));
      assert.ok(!welcome.text.includes("create your password"));
    }
  }
  for (const invalid of [undefined, common, { ...common, accountSetup: "new_setup" }, { ...common, accountSetup: "existing_login", setupUrl: secureSetupUrl }]) {
    assert.throws(() => delivery.reikiMasterPortalEmailAccess(invalid), /account/);
  }
  assert.ok(!messages.createReikiMasterMessage("payment_confirmed", { bridgeRequirement: "already_qualified" }).text.includes("Stripe receipt will arrive"));
});

test("actual welcome renders the secure setup button at the account paragraph without displaying its token", () => {
  const template = load("../src/lib/reiki-master-email-template.ts");
  const portalUrl = `https://example.test/portal-setup?token=${"synthetic-private-token".repeat(12)}&type=recovery&next=%2Fcreate-password`;
  const message = messages.createReikiMasterMessage("welcome", {
    name: "Alex", bridgeRequirement: "already_qualified", accountSetup: "new_setup", portalUrl,
  });
  const originalText = message.text;
  const html = template.renderReikiMasterEmailHtml(message, { portalUrl, actionLabel: "Create my password" });
  const visibleText = html.replace(/<[^>]*>/g, "");
  assert.ok(originalText.includes(portalUrl));
  assert.equal(message.text, originalText);
  assert.ok(!visibleText.includes("synthetic-private-token"));
  assert.ok(!visibleText.includes("/portal-setup?token="));
  assert.ok(html.includes(`href="${portalUrl.replace(/&/g, "&amp;")}"`));
  assert.equal((html.match(/<a href=/g) || []).length, 1);
  assert.ok(html.indexOf("Create my password") > html.indexOf("For now, there’s just one thing to do:"));
  assert.ok(html.indexOf("Create my password") < html.indexOf("Your portal will be our home"));
});

test("HTML action fallback remains available and all user text, labels and URL attributes stay escaped", () => {
  const template = load("../src/lib/reiki-master-email-template.ts");
  const actionUrl = "https://example.test/account?next=%22test%22&from=welcome";
  const message = { subject: '<script>alert("subject")</script>', text: 'Your account is ready.\n\n<img src=x onerror="alert(1)">\nhttps://other.test/unrelated' };
  const html = template.renderReikiMasterEmailHtml(message, { actionUrl, actionLabel: 'Open <account> & "continue"' });
  assert.equal((html.match(/<a href=/g) || []).length, 1);
  assert.ok(html.includes(`href="${actionUrl.replace(/&/g, "&amp;")}"`));
  assert.ok(html.includes("Open &lt;account&gt; &amp; &quot;continue&quot;"));
  assert.ok(html.includes("&lt;img src=x onerror=&quot;alert(1)&quot;&gt;"));
  assert.ok(!html.includes("<script>")); assert.ok(!html.includes("<img"));
  assert.ok(html.indexOf("Open &lt;account&gt;") > html.indexOf("https://other.test/unrelated"));
  const canonical = template.renderReikiMasterEmailHtml({ subject: "Ready", text: "Your account:\nhttps://example.test/" }, { actionUrl: "https://EXAMPLE.test", actionLabel: "Open account" });
  assert.equal((canonical.match(/<a href=/g) || []).length, 1);
  assert.ok(!canonical.replace(/<[^>]*>/g, "").includes("https://example.test/"));
});

test("unsafe action URLs never become inline or fallback buttons", () => {
  const template = load("../src/lib/reiki-master-email-template.ts");
  for (const actionUrl of ["javascript:alert(1)", "data:text/html,<script>alert(1)</script>", "https://user:password@example.test/account", "http://example.test/account"]) {
    const html = template.renderReikiMasterEmailHtml({ subject: "Account", text: `Open your account:\n${actionUrl}\n\n<strong>Keep this private</strong>` }, { actionUrl, actionLabel: "Open account" });
    assert.ok(!html.includes("<a "));
    assert.ok(!html.includes("<script>"));
    assert.ok(!html.includes("<strong>Keep this private</strong>"));
    assert.ok(html.includes("&lt;strong&gt;Keep this private&lt;/strong&gt;"));
  }
});

test("Master and separate Bridge confirmations attach the retained PDF with their correct document format", async () => {
  const calls = [];
  const documents = [];
  const delivery = load("../src/lib/reiki-master-delivery.ts", {
    "server-only": {},
    "@/lib/email": { sendWebsiteEmail: async (message) => { calls.push(message); } },
    "@/lib/env": { env: { siteUrl: "https://example.test", emailFrom: "sender@example.test" }, integrations: { emailDelivery: true } },
    "@/lib/reiki-master-messages": messages,
    "@/lib/reiki-master-email-template": load("../src/lib/reiki-master-email-template.ts"),
    "@/lib/reiki-master-agreement-pdf": { createReikiMasterAgreementPdf: async (input) => { documents.push(input); return Buffer.from("%PDF-synthetic-agreement"); } },
    "@/lib/reiki-master-local-test": { isReikiMasterLocalTestApproved: () => true, assertReikiMasterLocalTestRecipient: (email) => assert.equal(email, "student@example.test") },
  });
  const common = { email: "student@example.test", name: "Alex", bridgeRequirement: "needs_bridge", bonusKind: "group_bridge", portalAccess: { status: "provisioned", portalHref: "https://example.test/library/reiki-master-program", accountSetup: "existing_login" }, agreementText: "Exact retained record", agreementVersion: "retained-version", agreementAcceptedAt: "2026-12-15T20:28:00.000Z", idempotencyKey: "synthetic-preview" };
  await delivery.sendReikiMasterEnrollmentEmail({ ...common, totalTuitionCents: 199700, paymentScheduleCents: [199700] });
  await delivery.sendReikiMasterBridgeEmail({ ...common, amountCents: 0, bridgeOption: "group" });
  assert.equal(calls.length, 2); assert.equal(documents.length, 2);
  assert.equal(documents[0].document, common.agreementText);
  assert.equal(documents[0].version, common.agreementVersion);
  assert.equal(documents[0].documentFormat, undefined);
  assert.equal(documents[1].documentFormat, "bridge_text");
  assert.equal(documents[1].totalTuitionCents, 0);
  assert.deepEqual(Array.from(documents[1].paymentsCents), [0]);
  for (const call of calls) {
    assert.equal(call.to, common.email); assert.equal(call.idempotencyKey, common.idempotencyKey);
    assert.equal(call.attachments.length, 1);
    assert.match(call.attachments[0].filename, /retained-version\.pdf$/);
    assert.equal(call.attachments[0].contentType, "application/pdf");
    assert.equal(call.attachments[0].content.toString(), "%PDF-synthetic-agreement");
  }
});

test("agreement rendering failure cannot send a confirmation with a missing financial record", async () => {
  let sent = 0;
  const delivery = load("../src/lib/reiki-master-delivery.ts", {
    "server-only": {}, "@/lib/email": { sendWebsiteEmail: async () => { sent++; } },
    "@/lib/env": { env: { siteUrl: "https://example.test" }, integrations: { emailDelivery: true } },
    "@/lib/reiki-master-messages": messages,
    "@/lib/reiki-master-email-template": load("../src/lib/reiki-master-email-template.ts"),
    "@/lib/reiki-master-agreement-pdf": { createReikiMasterAgreementPdf: async () => { throw new Error("retained record unavailable"); } },
    "@/lib/reiki-master-local-test": { isReikiMasterLocalTestApproved: () => true, assertReikiMasterLocalTestRecipient() {} },
  });
  const common = { email: "student@example.test", bridgeRequirement: "needs_bridge", bonusKind: "none", portalAccess: { status: "provisioned", portalHref: "https://example.test/account", accountSetup: "existing_login" }, agreementText: "retained", agreementVersion: "v1" };
  await assert.rejects(delivery.sendReikiMasterEnrollmentEmail(common), /retained record unavailable/);
  await assert.rejects(delivery.sendReikiMasterBridgeEmail({ ...common, bridgeOption: "group", amountCents: 11100 }), /retained record unavailable/);
  assert.equal(sent, 0);
});
