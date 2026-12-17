import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import test from "node:test";
import ts from "typescript";
import * as jsx from "react/jsx-runtime";

function load(file, dependencies) {
  const source = ts.transpileModule(fs.readFileSync(new URL(file, import.meta.url), "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText;
  const context = { exports: {}, URL, require(name) { if (name === "react/jsx-runtime") return jsx; assert.ok(name in dependencies, name); return dependencies[name]; } };
  vm.runInNewContext(source, context);
  return context.exports;
}

function harness(kind, options = {}) {
  const calls = { form: 0, origin: 0, security: 0, parse: 0, process: 0 };
  const process = async () => { calls.process++; if (options.failure) throw new Error(options.failure); return options.result || { status: "ready", checkoutUrl: "https://checkout.stripe.com/c/pay/synthetic" }; };
  const parse = () => { calls.parse++; return {}; };
  const loaded = load(`../src/app/api/reiki-master/${kind}/route.ts`, {
    "next/server": { NextResponse: { redirect: (url, init) => new Response(null, { ...init, headers: { ...init.headers, Location: String(url) } }) } },
    "@/lib/env": { env: { siteUrl: "https://example.test" } },
    "@/lib/form-security": { isLikelyAutomatedSubmission: () => false, hasValidTurnstileToken: async () => { calls.security++; return options.security !== false; } },
    "@/lib/reiki-master-enrollment": { isReikiMasterCheckoutApproved: () => options.approved !== false },
    "@/lib/reiki-master-checkout": { isReikiMasterRequestOrigin: () => { calls.origin++; return options.origin !== false; }, parseReikiMasterCheckoutRequest: parse },
    "@/lib/reiki-master-checkout-server": { createReikiMasterCheckout: process },
    "@/lib/reiki-master-agreement-http": { readReikiMasterAgreementForm: async request => request.formData() },
    "@/lib/reiki-master-bridge": { isReikiMasterBridgeApproved: () => options.approved !== false, parseReikiMasterBridgeRequest: parse },
    "@/lib/reiki-master-bridge-server": { createReikiMasterBridgeCheckout: process },
  });
  return { calls, run: () => loaded.POST({ async formData() { calls.form++; return new FormData(); } }) };
}

for (const kind of ["checkout", "bridge"]) {
  test(`${kind} shows a styled support destination without bypassing closed, origin or security gates`, async () => {
    for (const options of [{ approved: false }, { origin: false }, { security: false }]) {
      const value = harness(kind, options);
      const response = await value.run();
      assert.equal(response.status, 303);
      const location = new URL(response.headers.get("location"));
      assert.equal(location.origin, "https://example.test");
      assert.equal(location.pathname, "/reiki-master-program/payment-help");
      assert.equal(response.headers.get("cache-control"), "no-store");
      assert.equal(response.headers.get("referrer-policy"), "no-referrer");
      assert.equal(value.calls.process, 0);
      assert.equal(value.calls.parse, 0);
      if (options.approved === false) assert.equal(value.calls.origin, 0);
      if (options.approved === false || options.origin === false) assert.equal(value.calls.form, 0);
    }
  });

  test(`${kind} never reflects tokens, provider errors or submitted content in the support redirect`, async () => {
    const value = harness(kind, { failure: "secret_token_AAAAAAAAAAAAAAAAAAAAA provider_secret_whsec_example" });
    const response = await value.run();
    assert.equal(response.status, 303);
    const location = response.headers.get("location");
    assert.doesNotMatch(location, /secret|AAAA|whsec|provider/);
    assert.equal(new URL(location).searchParams.get("issue"), kind === "checkout" ? "payment_unavailable" : "bridge_payment_unavailable");
    assert.equal(value.calls.process, 1);
  });
}

test("stale tuition receives the dedicated review-current-quote message and successful checkout still uses Stripe", async () => {
  const stale = await harness("checkout", { failure: "Displayed tuition changed; review the current quote" }).run();
  assert.equal(new URL(stale.headers.get("location")).searchParams.get("issue"), "quote_changed");
  const success = await harness("checkout").run();
  assert.equal(success.headers.get("location"), "https://checkout.stripe.com/c/pay/synthetic");
});

test("nonpayable Bridge outcomes lead to a neutral status view rather than URL-based confirmation", async () => {
  for (const status of ["exempt", "group_bonus_allocated", "group_bonus_ready", "already_purchased", "verification_pending"]) {
    const response = await harness("bridge", { result: { status } }).run();
    assert.equal(response.headers.get("location"), "https://example.test/reiki-master-program/bridge-status");
  }
});

test("support page uses only known copy and never echoes a forged issue or claims verified enrollment", async () => {
  const page = load("../src/app/reiki-master-program/payment-help/page.tsx", { "next/link": { default() {} }, "@/components/page-shell": { PageShell() {} } });
  const known = await page.default({ searchParams: Promise.resolve({ issue: "quote_changed" }) });
  assert.equal(known.props.title, "Please review your current tuition.");
  const unknown = await page.default({ searchParams: Promise.resolve({ issue: "token_private_example" }) });
  assert.equal(unknown.props.title, "Your payment page needs another look.");
  assert.doesNotMatch(JSON.stringify(unknown), /token_private_example/);
  assert.equal(page.metadata.robots.index, false);
  assert.equal(page.metadata.referrer, "same-origin");
});
