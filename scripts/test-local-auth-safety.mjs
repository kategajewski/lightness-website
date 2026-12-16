import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import test from "node:test";
import ts from "typescript";

function load(file, dependencies = {}, environment = {}) {
  const code = ts.transpileModule(fs.readFileSync(new URL(file, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const context = { exports: {}, URL, process: { env: environment }, console: { error() {} }, require(name) {
    assert.ok(Object.hasOwn(dependencies, name), `Unexpected auth dependency: ${name}`);
    return dependencies[name];
  } };
  vm.runInNewContext(code, context);
  return context.exports;
}

function settings(overrides = {}) {
  return {
    REIKI_MASTER_LOCAL_TEST_MODE: "true", NEXT_PUBLIC_SITE_URL: "http://localhost:3047",
    STRIPE_SECRET_KEY: "sk_test_syntheticnotacredential", NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: "pk_test_syntheticnotacredential",
    NEXT_PUBLIC_SUPABASE_URL: "https://abcdefghijklmnopqrst.supabase.co",
    REIKI_MASTER_LOCAL_TEST_SUPABASE_REF: "abcdefghijklmnopqrst",
    REIKI_MASTER_LOCAL_TEST_RECIPIENTS: "controlled@example.test", ...overrides,
  };
}

function harness(environment, email = "controlled@example.test") {
  const calls = [];
  const local = load("../src/lib/reiki-master-local-test.ts", {}, environment);
  const admin = {
    auth: { admin: {
      listUsers: async () => { calls.push("list-users"); return { data: { users: [{ id: "user-test", email, user_metadata: {} }] }, error: null }; },
      generateLink: async input => { calls.push(["generate-link", input.email]); return { data: { properties: { hashed_token: "test-only-token", verification_type: "recovery" } }, error: null }; },
      updateUserById: async () => { calls.push("mark-sent"); return { error: null }; },
    } },
    from(table) {
      calls.push(["table", table]);
      const query = { error: null, select: () => query, eq: () => query,
        maybeSingle: async () => ({ data: { id: "access-test" }, error: null }),
        update: () => { calls.push("access-update"); return query; },
      };
      return query;
    },
  };
  const portal = load("../src/lib/portal-access.ts", {
    "server-only": {}, "@/lib/env": { env: { siteUrl: "http://localhost:3047" }, integrations: { supabase: true } },
    "@/lib/supabase/admin": { createSupabaseAdminClient() { calls.push("admin-client"); return admin; } },
    "@/lib/offers": { getOfferBySlug: () => ({ slug: "test-offer", accessSlug: "test-access", portalHref: "/account" }) },
    "@/lib/reiki-master-local-test": local,
  }, environment);
  const actions = load("../src/app/login/actions.ts", {
    "next/navigation": { redirect(path) { throw Object.assign(new Error("redirect"), { path }); } },
    "@/lib/email": { sendPasswordRecoveryEmail: async () => { calls.push("recovery-email"); } },
    "@/lib/form-security": { hasValidTurnstileToken: async () => true },
    "@/lib/portal-access": portal, "@/lib/reiki-master-local-test": local,
    "@/lib/supabase/server": { async createSupabaseServerClient() { calls.push("session-client"); return { auth: { async signInWithPassword(input) { calls.push(["sign-in", input.email, input.password]); return { error: null }; } } }; } },
  }, environment);
  return { calls, portal, actions };
}

function signInForm(email) {
  const form = new FormData(); form.set("email", email); form.set("password", "test-only-password"); return form;
}
function session(email) { return { metadata: { purchaseType: "offer", offerSlug: "test-offer" }, customer_details: { email } }; }

test("invalid explicit isolation blocks recovery before constructing any Supabase admin client", async () => {
  for (const override of [
    { NEXT_PUBLIC_SUPABASE_URL: "https://gsdnogcziofykbwqteli.supabase.co", REIKI_MASTER_LOCAL_TEST_SUPABASE_REF: "gsdnogcziofykbwqteli" },
    { NEXT_PUBLIC_SITE_URL: "https://bethelightness.com" },
    { STRIPE_SECRET_KEY: "sk_live_syntheticnotacredential" },
    { VERCEL: "1" }, { REIKI_MASTER_LOCAL_TEST_RECIPIENTS: "" },
  ]) {
    const h = harness(settings(override));
    await assert.rejects(h.portal.createPasswordRecoveryLink("controlled@example.test"), /Local test delivery/);
    assert.deepEqual(h.calls, []);
  }
});

test("a nonallowlisted recovery or generic provisioning cannot create tokens, users or member access", async () => {
  const h = harness(settings(), "outsider@example.test");
  await assert.rejects(h.portal.createPasswordRecoveryLink("outsider@example.test"), /Local test delivery/);
  assert.equal((await h.portal.provisionOfferPortalAccessFromSession(session("outsider@example.test"))).status, "failed");
  assert.deepEqual(h.calls, []);
});

test("invalid local isolation rejects generic provisioning before member-access storage", async () => {
  const h = harness(settings({ NEXT_PUBLIC_SITE_URL: "http://127.0.0.1:3017" }));
  assert.equal((await h.portal.provisionOfferPortalAccessFromSession(session("controlled@example.test"))).status, "failed");
  assert.deepEqual(h.calls, []);
});

test("sign-in rejects nonallowlisted or invalid-context accounts before auth client initialization", async () => {
  for (const [environment, email] of [[settings(), "outsider@example.test"], [settings({ VERCEL_ENV: "preview" }), "controlled@example.test"]]) {
    const h = harness(environment, email);
    await assert.rejects(h.actions.signInAction(signInForm(email)), error => error.path === "/login?error=Local%20test%20sign-in%20is%20unavailable.");
    assert.deepEqual(h.calls, []);
  }
});

test("forgot-password preserves its generic response while blocking recovery work in invalid test mode", async () => {
  const h = harness(settings({ NEXT_PUBLIC_SITE_URL: "https://bethelightness.com" }));
  const form = new FormData(); form.set("email", "controlled@example.test");
  await assert.rejects(h.actions.requestPasswordResetAction(form), error => error.path === "/forgot-password?status=success");
  assert.deepEqual(h.calls, []);
});

test("allowlisted isolated recovery and existing-account setup keep their normal secure link behavior", async () => {
  const h = harness(settings());
  const recovery = await h.portal.createPasswordRecoveryLink(" CONTROLLED@EXAMPLE.TEST ");
  assert.equal(recovery.status, "ready");
  assert.equal(new URL(recovery.setupUrl).pathname, "/portal-setup");
  assert.equal(new URL(recovery.setupUrl).searchParams.get("next"), "/reset-password");
  const access = await h.portal.provisionOfferPortalAccessFromSession(session("controlled@example.test"));
  assert.equal(access.status, "provisioned");
  assert.equal(new URL(access.setupUrl).searchParams.get("next"), "/create-password");
  assert.equal(h.calls.filter(call => Array.isArray(call) && call[0] === "generate-link").length, 2);
});

test("ordinary production auth and provisioning remain unrestricted without the explicit test flag", async () => {
  const h = harness({}, "ordinary@example.test");
  assert.equal((await h.portal.createPasswordRecoveryLink("ordinary@example.test")).status, "ready");
  assert.equal((await h.portal.provisionOfferPortalAccessFromSession(session("ordinary@example.test"))).status, "provisioned");
  await assert.rejects(h.actions.signInAction(signInForm("ordinary@example.test")), error => error.path === "/account");
  assert.ok(h.calls.some(call => Array.isArray(call) && call[0] === "sign-in" && call[1] === "ordinary@example.test" && call[2] === "test-only-password"));
});
