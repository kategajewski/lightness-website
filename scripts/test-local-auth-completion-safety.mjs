import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import test from "node:test";
import ts from "typescript";
import * as jsx from "react/jsx-runtime";

function load(file, dependencies, environment) {
  const code = ts.transpileModule(fs.readFileSync(new URL(file, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  const context = { exports: {}, URL, process: { env: environment }, console: { error() {} }, require(name) {
    if (name === "react/jsx-runtime") return jsx;
    assert.ok(Object.hasOwn(dependencies, name), `Unexpected auth-completion dependency: ${name}`);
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
const rejected = [
  { NEXT_PUBLIC_SITE_URL: "http://127.0.0.1:3047" },
  { NEXT_PUBLIC_SITE_URL: "http://[::1]:3047" },
  { NEXT_PUBLIC_SITE_URL: "https://localhost:3047" },
  { NEXT_PUBLIC_SITE_URL: "https://bethelightness.com" },
  { NEXT_PUBLIC_SUPABASE_URL: "https://gsdnogcziofykbwqteli.supabase.co", REIKI_MASTER_LOCAL_TEST_SUPABASE_REF: "gsdnogcziofykbwqteli" },
  { STRIPE_SECRET_KEY: "sk_live_syntheticnotacredential" },
  { VERCEL: "1" }, { NEXT_PUBLIC_SITE_URL: "http://127.0.0.1:3017" },
  { REIKI_MASTER_LOCAL_TEST_RECIPIENTS: "" },
];

function harness(environment) {
  const calls = [];
  const local = load("../src/lib/reiki-master-local-test.ts", {}, environment);
  const deps = {
    "@/lib/reiki-master-local-test": local,
    "next/server": { NextResponse: { redirect: (url, status = 307) => new Response(null, { status, headers: { Location: String(url) } }) } },
    "@/lib/supabase/server": { async createSupabaseServerClient() { calls.push("client"); return { auth: {
      async verifyOtp(input) { calls.push(["verify", input.token_hash, input.type]); return { error: null }; },
      async exchangeCodeForSession(code) { calls.push(["exchange", code]); return { error: null }; },
    } }; } },
    "next/link": { default: function Link() {} },
    "@/components/page-shell": { PageShell: function PageShell() {} },
    "@/app/reset-password/reset-password-form": { ResetPasswordForm: function ResetPasswordForm() { calls.push("password-client-initialization-or-update"); assert.fail("A rejected page must not mount its password form"); } },
  };
  return { calls, local, route: file => load(file, deps, environment) };
}
function setupRequest() {
  const body = new FormData(); body.set("token", "test-only-token"); body.set("type", "recovery"); body.set("next", "/create-password");
  return new Request("http://localhost:3047/portal-setup/continue", { method: "POST", body });
}
function descendants(node) {
  if (Array.isArray(node)) return node.flatMap(descendants);
  return node?.props ? [node, ...descendants(node.props.children)] : [];
}

test("context-only assertion rejects invalid requested test environments and stays inert in ordinary production", () => {
  assert.doesNotThrow(() => harness({}).local.assertReikiMasterLocalTestContext());
  assert.doesNotThrow(() => harness(settings()).local.assertReikiMasterLocalTestContext());
  for (const override of rejected) assert.throws(() => harness(settings(override)).local.assertReikiMasterLocalTestContext(), /verified isolated environment/);
});

test("rejected local context cannot initialize a client or consume an OTP", async () => {
  for (const override of rejected) {
    const h = harness(settings(override));
    const response = await h.route("../src/app/portal-setup/continue/route.ts").POST(setupRequest());
    assert.equal(response.status, 303);
    assert.equal(new URL(response.headers.get("location")).pathname, "/portal-setup");
    assert.equal(new URL(response.headers.get("location")).searchParams.get("status"), "expired");
    assert.deepEqual(h.calls, []);
  }
});

test("rejected local context cannot initialize a client or exchange an auth code", async () => {
  for (const override of rejected) {
    const h = harness(settings(override));
    const response = await h.route("../src/app/auth/callback/route.ts").GET(new Request("http://localhost:3047/auth/callback?code=test-only-code&next=/create-password"));
    assert.equal(new URL(response.headers.get("location")).pathname, "/portal-setup");
    assert.deepEqual(h.calls, []);
  }
});

test("rejected local context shows safe password support without mounting a browser auth/update form", () => {
  for (const override of rejected) for (const file of ["../src/app/create-password/page.tsx", "../src/app/reset-password/page.tsx"]) {
    const h = harness(settings(override));
    const page = h.route(file).default();
    assert.equal(page.props.title, "Password support.");
    assert.match(page.props.description, /unavailable right now/);
    assert.ok(!descendants(page).some(node => node.type?.name === "ResetPasswordForm"));
    assert.deepEqual(h.calls, []);
  }
});

test("ordinary production and valid isolated test contexts keep OTP/code exchange and password forms intact", async () => {
  for (const environment of [{}, settings()]) {
    const h = harness(environment);
    const setup = await h.route("../src/app/portal-setup/continue/route.ts").POST(setupRequest());
    assert.equal(new URL(setup.headers.get("location")).pathname, "/create-password");
    const callback = await h.route("../src/app/auth/callback/route.ts").GET(new Request("http://localhost:3047/auth/callback?code=test-only-code&next=/create-password"));
    assert.equal(new URL(callback.headers.get("location")).pathname, "/create-password");
    assert.deepEqual(h.calls, ["client", ["verify", "test-only-token", "recovery"], "client", ["exchange", "test-only-code"]]);
    for (const file of ["../src/app/create-password/page.tsx", "../src/app/reset-password/page.tsx"]) {
      const page = h.route(file).default();
      assert.ok(descendants(page).some(node => node.type?.name === "ResetPasswordForm"));
      assert.notEqual(page.props.title, "Password support.");
    }
  }
});

function passwordFormHarness({ mode = "setup", preview = false, session = { user: { id: "synthetic-user" } }, update = async () => ({ error: null }) } = {}) {
  const slots = [];
  const calls = [];
  let cursor = 0;
  let effect;
  let effectMounted = false;
  let authChanged;
  let tree;
  const hooks = {
    useState(initial) {
      const index = cursor++;
      if (!(index in slots)) slots[index] = initial;
      return [slots[index], value => { slots[index] = typeof value === "function" ? value(slots[index]) : value; }];
    },
    useRef(initial) {
      const index = cursor++;
      if (!(index in slots)) slots[index] = { current: initial };
      return slots[index];
    },
    useEffect(callback) { if (!effectMounted) effect = callback; },
  };
  const { ResetPasswordForm } = load("../src/app/reset-password/reset-password-form.tsx", {
    react: hooks,
    "next/link": { default: function Link() {} },
    "@/lib/supabase/browser": { createSupabaseBrowserClient() {
      calls.push("client");
      return { auth: {
        getSession: async () => ({ data: { session } }),
        onAuthStateChange(callback) { authChanged = callback; return { data: { subscription: { unsubscribe() {} } } }; },
        updateUser(input) { calls.push("update"); return update(input); },
      } };
    } },
  });
  function render() {
    cursor = 0;
    tree = ResetPasswordForm({ mode, preview });
    if (!effectMounted) { effectMounted = true; effect?.(); }
    return tree;
  }
  function text() {
    function collect(node) {
      if (typeof node === "string") return node;
      if (Array.isArray(node)) return node.map(collect).join(" ");
      return node?.props ? collect(node.props.children) : "";
    }
    return collect(tree);
  }
  function fill(password, confirmation = password) {
    const inputs = descendants(render()).filter(node => node.type === "input");
    inputs[0].props.onChange({ target: { value: password } });
    inputs[1].props.onChange({ target: { value: confirmation } });
    render();
  }
  render();
  return {
    calls, render, text, fill,
    async ready() { await Promise.resolve(); render(); },
    emit(event, nextSession = session) { authChanged?.(event, nextSession); render(); },
    submit() { return descendants(render()).find(node => node.type === "form").props.onSubmit({ preventDefault() {} }); },
    button() { return descendants(render()).find(node => node.type === "button"); },
  };
}

test("password update auth events cannot erase saving or the completed confirmation", async () => {
  for (const mode of ["setup", "reset"]) {
    let complete;
    const h = passwordFormHarness({ mode, update: () => new Promise(resolve => { complete = resolve; }) });
    await h.ready(); h.fill("synthetic-test-password");
    const pending = h.submit();
    for (const event of ["USER_UPDATED", "TOKEN_REFRESHED", "SIGNED_IN"]) {
      h.emit(event);
      assert.equal(h.button().props.disabled, true);
      assert.match(h.text(), /Saving/);
    }
    await h.submit();
    assert.equal(h.calls.filter(call => call === "update").length, 1);
    complete({ error: null }); await pending; h.render();
    for (const event of ["USER_UPDATED", "TOKEN_REFRESHED", "SIGNED_IN"]) h.emit(event);
    assert.match(h.text(), mode === "setup" ? /Password created/ : /Password updated/);
    assert.match(h.text(), /Go to Portal Login/);
    assert.equal(descendants(h.render()).some(node => node.type === "form"), false);
  }
});

test("a mismatched confirmation can be corrected and submitted without reloading", async () => {
  for (const mode of ["setup", "reset"]) {
    const h = passwordFormHarness({ mode });
    await h.ready(); h.fill("synthetic-test-password", "different-test-password");
    await h.submit(); h.render();
    assert.match(h.text(), /Passwords do not match/);
    assert.equal(h.calls.filter(call => call === "update").length, 0);
    h.fill("synthetic-test-password"); await h.submit(); h.render();
    assert.equal(h.calls.filter(call => call === "update").length, 1);
    assert.match(h.text(), mode === "setup" ? /Password created/ : /Password updated/);
  }
});

test("a correctable provider rejection can be retried with the valid recovery session", async () => {
  let attempts = 0;
  const h = passwordFormHarness({ update: async () => ++attempts === 1 ? { error: { message: "Test password policy rejection" } } : { error: null } });
  await h.ready(); h.fill("synthetic-first-password"); await h.submit(); h.render();
  assert.match(h.text(), /Test password policy rejection/);
  h.fill("synthetic-corrected-password"); await h.submit(); h.render();
  assert.equal(attempts, 2);
  assert.match(h.text(), /Password created/);
});

test("missing or signed-out sessions remain blocked and preview never initializes auth", async () => {
  const missing = passwordFormHarness({ session: null });
  await missing.ready(); missing.emit("PASSWORD_RECOVERY", null); missing.fill("synthetic-test-password");
  await missing.submit(); missing.render();
  assert.match(missing.text(), /newest portal setup email/);
  assert.equal(missing.calls.filter(call => call === "update").length, 0);
  const signedOut = passwordFormHarness();
  await signedOut.ready(); signedOut.emit("SIGNED_OUT", null); signedOut.fill("synthetic-test-password");
  await signedOut.submit();
  assert.equal(signedOut.calls.filter(call => call === "update").length, 0);
  const preview = passwordFormHarness({ preview: true });
  await preview.ready(); preview.fill("synthetic-test-password"); await preview.submit();
  assert.equal(preview.button().props.disabled, true);
  assert.deepEqual(preview.calls, []);
});
