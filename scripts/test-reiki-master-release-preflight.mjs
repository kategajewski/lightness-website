import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import test from "node:test";
import ts from "typescript";

const optIn = "REIKI_MASTER_RELEASE_PREFLIGHT";
const checkNames = [
  "VERCEL_ENV", "NEXT_PUBLIC_SITE_URL", "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY", "SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_CREDENTIALS_DISTINCT",
  "STRIPE_SECRET_KEY", "NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY",
  "REIKI_MASTER_STRIPE_WEBHOOK_SECRET", "STRIPE_REIKI_MASTER_BRIDGE_WEBHOOK_SECRET",
  "REIKI_MASTER_DEDICATED_WEBHOOK_SECRETS_DISTINCT", "REIKI_MASTER_SELF_ENROLLMENT_TOKEN_SECRET",
  "NEXT_PUBLIC_TURNSTILE_SITE_KEY", "TURNSTILE_SECRET_KEY", "EMAIL_FROM", "EMAIL_DELIVERY_CREDENTIALS",
  "REIKI_MASTER_LOCAL_TEST_MODE", "REIKI_MASTER_REVIEW_PREVIEW", "REIKI_MASTER_LOCAL_TEST_SUPABASE_REF",
];

function fixture(changes = {}) {
  return {
    [optIn]: "true",
    VERCEL_ENV: "production",
    NEXT_PUBLIC_SITE_URL: "https://bethelightness.com",
    NEXT_PUBLIC_SUPABASE_URL: "https://gsdnogcziofykbwqteli.supabase.co",
    NEXT_PUBLIC_SUPABASE_ANON_KEY: "SYNTHETIC_ANON_KEY_NEVER_USE",
    SUPABASE_SERVICE_ROLE_KEY: "SYNTHETIC_SERVICE_ROLE_KEY_NEVER_USE",
    STRIPE_SECRET_KEY: "sk_live_SYNTHETIC_ONLY_NEVER_USE",
    NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: "pk_live_SYNTHETIC_ONLY_NEVER_USE",
    REIKI_MASTER_STRIPE_WEBHOOK_SECRET: `whsec_MASTER_SYNTHETIC_${"A".repeat(40)}`,
    STRIPE_REIKI_MASTER_BRIDGE_WEBHOOK_SECRET: `whsec_BRIDGE_SYNTHETIC_${"B".repeat(40)}`,
    STRIPE_WEBHOOK_SECRET: `whsec_SHARED_SYNTHETIC_${"C".repeat(40)}`,
    REIKI_MASTER_SELF_ENROLLMENT_TOKEN_SECRET: "SYNTHETIC_HMAC_NEVER_USE_".repeat(3),
    NEXT_PUBLIC_TURNSTILE_SITE_KEY: "0x4AAAAAAASYNTHETIC_SITE_NEVER_USE",
    TURNSTILE_SECRET_KEY: "0x4AAAAAAASYNTHETIC_SECRET_NEVER_USE",
    EMAIL_FROM: "Synthetic Sender <sender@example.invalid>",
    RESEND_API_KEY: "re_SYNTHETIC_ONLY_NEVER_USE",
    REIKI_MASTER_LOCAL_TEST_MODE: "false",
    REIKI_MASTER_REVIEW_PREVIEW: "false",
    REIKI_MASTER_LOCAL_TEST_SUPABASE_REF: "",
    ...changes,
  };
}

function forbidden(operation) {
  assert.fail(`Preflight must not use ${operation}`);
}

function isolatedGlobals() {
  return {
    URL,
    console: new Proxy({}, { get() { return () => forbidden("console"); } }),
    process: new Proxy({}, { get() { return forbidden("ambient process state"); } }),
    fetch: () => forbidden("fetch"),
    XMLHttpRequest: () => forbidden("XMLHttpRequest"),
    WebSocket: () => forbidden("WebSocket"),
    require: name => forbidden(`module ${name}`),
  };
}

function loadHelper() {
  const moduleRecord = { exports: {} };
  const context = { ...isolatedGlobals(), module: moduleRecord, exports: moduleRecord.exports };
  vm.runInNewContext(fs.readFileSync(new URL("./reiki-master-release-preflight.js", import.meta.url), "utf8"), context);
  return moduleRecord.exports;
}

const helper = loadHelper();

function guardedOptOut(value) {
  const reads = [];
  const environment = new Proxy({}, {
    get(_target, name) {
      reads.push(name);
      assert.equal(name, optIn, "Ordinary builds must not inspect release credentials");
      return value;
    },
    ownKeys() { return forbidden("environment enumeration on an ordinary build"); },
  });
  return { environment, reads };
}

function expectFailure(changes, expectedNames) {
  const environment = Object.freeze(fixture(changes));
  const checks = helper.checkReikiMasterReleaseEnvironment(environment);
  for (const name of expectedNames) assert.equal(checks[name], false, name);
  assert.throws(() => helper.assertReikiMasterReleasePreflight(environment), error => {
    assert.equal(error.message, `Reiki Master release preflight failed: ${Object.entries(checks).filter(([, passed]) => !passed).map(([name]) => name).join(", ")}`);
    return true;
  });
}

function loadNextConfig(environment) {
  const source = ts.transpileModule(fs.readFileSync(new URL("../next.config.ts", import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const calls = [];
  const context = {
    ...isolatedGlobals(), exports: {}, process: { env: environment },
    require(name) {
      assert.equal(name, "./scripts/reiki-master-release-preflight.js", "Config must use the pure release helper without loading environment files");
      return { ...helper, assertReikiMasterReleasePreflight(value) {
        calls.push(value);
        return helper.assertReikiMasterReleasePreflight(value);
      } };
    },
  };
  vm.runInNewContext(source, context);
  return { configuration: context.exports.default, calls };
}

test("a synthetic production release passes with named boolean results only", () => {
  const environment = Object.freeze(fixture());
  const checks = helper.checkReikiMasterReleaseEnvironment(environment);
  assert.deepEqual(Object.keys(checks), checkNames);
  assert.ok(Object.values(checks).every(value => typeof value === "boolean" && value));
  const asserted = helper.assertReikiMasterReleasePreflight(environment);
  assert.deepEqual({ ...asserted }, { ...checks });
  assert.ok(!JSON.stringify(checks).includes("SYNTHETIC"));
});

test("ordinary builds opt out before reading or enumerating any other environment field", () => {
  for (const value of [undefined, "", "false", "TRUE", "true ", "1", true]) {
    const { environment, reads } = guardedOptOut(value);
    assert.equal(helper.assertReikiMasterReleasePreflight(environment), undefined);
    assert.deepEqual(reads, [optIn]);
  }
});

test("production identity checks reject preview, localhost and different site or Supabase projects", () => {
  for (const value of [undefined, "preview", "development", "Production"]) expectFailure({ VERCEL_ENV: value }, ["VERCEL_ENV"]);
  for (const value of ["http://bethelightness.com", "http://127.0.0.1:3017", "https://www.bethelightness.com", "https://bethelightness.com/other", "https://bethelightness.com?preview=true", "https://bethelightness.com#private", "https://user:secret@bethelightness.com", "https://bethelightness.com.evil.invalid", "https://bethelightness.com:443"]) {
    expectFailure({ NEXT_PUBLIC_SITE_URL: value }, ["NEXT_PUBLIC_SITE_URL"]);
  }
  for (const value of [undefined, "http://gsdnogcziofykbwqteli.supabase.co", "https://another-project.supabase.co", "https://gsdnogcziofykbwqteli.supabase.co/other", "https://gsdnogcziofykbwqteli.supabase.co.evil.invalid"]) {
    expectFailure({ NEXT_PUBLIC_SUPABASE_URL: value }, ["NEXT_PUBLIC_SUPABASE_URL"]);
  }
  const checks = helper.checkReikiMasterReleaseEnvironment(fixture({ NEXT_PUBLIC_SITE_URL: "https://bethelightness.com/", NEXT_PUBLIC_SUPABASE_URL: "https://gsdnogcziofykbwqteli.supabase.co/" }));
  assert.equal(checks.NEXT_PUBLIC_SITE_URL, true); assert.equal(checks.NEXT_PUBLIC_SUPABASE_URL, true);
});

test("Supabase public and service credentials must both exist and be distinct", () => {
  expectFailure({ NEXT_PUBLIC_SUPABASE_ANON_KEY: "" }, ["NEXT_PUBLIC_SUPABASE_ANON_KEY", "SUPABASE_CREDENTIALS_DISTINCT"]);
  expectFailure({ SUPABASE_SERVICE_ROLE_KEY: "   " }, ["SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_CREDENTIALS_DISTINCT"]);
  const value = fixture().NEXT_PUBLIC_SUPABASE_ANON_KEY;
  expectFailure({ SUPABASE_SERVICE_ROLE_KEY: value }, ["SUPABASE_CREDENTIALS_DISTINCT"]);
});

test("Stripe credentials require a live secret or restricted key and a live publishable key", () => {
  for (const value of [undefined, "sk_test_SYNTHETIC", "rk_test_SYNTHETIC", "pk_live_SYNTHETIC"]) expectFailure({ STRIPE_SECRET_KEY: value }, ["STRIPE_SECRET_KEY"]);
  for (const value of [undefined, "pk_test_SYNTHETIC", "sk_live_SYNTHETIC"]) expectFailure({ NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: value }, ["NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY"]);
  assert.equal(helper.checkReikiMasterReleaseEnvironment(fixture({ STRIPE_SECRET_KEY: "rk_live_SYNTHETIC_ONLY_NEVER_USE" })).STRIPE_SECRET_KEY, true);
});

test("dedicated Master and Bridge webhook secrets must be valid and cannot reuse each other or the shared secret", () => {
  for (const name of ["REIKI_MASTER_STRIPE_WEBHOOK_SECRET", "STRIPE_REIKI_MASTER_BRIDGE_WEBHOOK_SECRET"]) {
    for (const value of [undefined, "", "whsec_too_short", "not_a_webhook_secret_".repeat(4)]) expectFailure({ [name]: value }, [name]);
    expectFailure({ [name]: fixture().STRIPE_WEBHOOK_SECRET }, ["REIKI_MASTER_DEDICATED_WEBHOOK_SECRETS_DISTINCT"]);
  }
  expectFailure({ STRIPE_REIKI_MASTER_BRIDGE_WEBHOOK_SECRET: fixture().REIKI_MASTER_STRIPE_WEBHOOK_SECRET }, ["REIKI_MASTER_DEDICATED_WEBHOOK_SECRETS_DISTINCT"]);
});

test("the self-enrollment token secret requires at least 32 characters after trimming", () => {
  for (const value of [undefined, " ", "x".repeat(31)]) expectFailure({ REIKI_MASTER_SELF_ENROLLMENT_TOKEN_SECRET: value }, ["REIKI_MASTER_SELF_ENROLLMENT_TOKEN_SECRET"]);
  assert.equal(helper.checkReikiMasterReleaseEnvironment(fixture({ REIKI_MASTER_SELF_ENROLLMENT_TOKEN_SECRET: "x".repeat(32) })).REIKI_MASTER_SELF_ENROLLMENT_TOKEN_SECRET, true);
});

test("Turnstile fields must exist and reject all three documented dummy-key families", () => {
  for (const name of ["NEXT_PUBLIC_TURNSTILE_SITE_KEY", "TURNSTILE_SECRET_KEY"]) {
    for (const value of [undefined, "", "1x00000000000000000000AA", "2x00000000000000000000AB", "3X00000000000000000000FF"]) {
      expectFailure({ [name]: value }, [name]);
    }
  }
});

test("release delivery requires a sender and either Resend or Gmail credentials", () => {
  expectFailure({ EMAIL_FROM: "" }, ["EMAIL_FROM"]);
  expectFailure({ RESEND_API_KEY: "", GMAIL_APP_PASSWORD: "", GMAIL_AUTH_USER: "" }, ["EMAIL_DELIVERY_CREDENTIALS"]);
  expectFailure({ RESEND_API_KEY: "", GMAIL_APP_PASSWORD: "", GMAIL_AUTH_USER: "sender@example.invalid" }, ["EMAIL_DELIVERY_CREDENTIALS"]);
  for (const user of ["sender@example.invalid", ""]) {
    const checks = helper.checkReikiMasterReleaseEnvironment(fixture({ RESEND_API_KEY: "", GMAIL_APP_PASSWORD: "SYNTHETIC_APP_PASSWORD_NEVER_USE", GMAIL_AUTH_USER: user }));
    assert.equal(checks.EMAIL_DELIVERY_CREDENTIALS, true);
    assert.equal(checks.EMAIL_FROM, true);
  }
});

test("production preflight rejects active local review modes and any nonempty local-test project reference", () => {
  for (const name of ["REIKI_MASTER_LOCAL_TEST_MODE", "REIKI_MASTER_REVIEW_PREVIEW"]) expectFailure({ [name]: "true" }, [name]);
  expectFailure({ REIKI_MASTER_LOCAL_TEST_SUPABASE_REF: "synthetic-local-project" }, ["REIKI_MASTER_LOCAL_TEST_SUPABASE_REF"]);
  const checks = helper.checkReikiMasterReleaseEnvironment(fixture({ REIKI_MASTER_LOCAL_TEST_MODE: undefined, REIKI_MASTER_REVIEW_PREVIEW: undefined, REIKI_MASTER_LOCAL_TEST_SUPABASE_REF: "   " }));
  assert.equal(checks.REIKI_MASTER_LOCAL_TEST_MODE, true); assert.equal(checks.REIKI_MASTER_REVIEW_PREVIEW, true); assert.equal(checks.REIKI_MASTER_LOCAL_TEST_SUPABASE_REF, true);
});

test("failure messages contain only the fixed prefix and failed check names, never supplied values", () => {
  const environment = fixture({ VERCEL_ENV: "SYNTHETIC_PRIVATE_ENVIRONMENT", STRIPE_SECRET_KEY: "sk_test_SYNTHETIC_PRIVATE_SECRET", NEXT_PUBLIC_SUPABASE_URL: "https://synthetic-private-project.supabase.co", REIKI_MASTER_SELF_ENROLLMENT_TOKEN_SECRET: "SYNTHETIC_PRIVATE_SHORT_SECRET", REIKI_MASTER_REVIEW_PREVIEW: "true" });
  const checks = helper.checkReikiMasterReleaseEnvironment(environment);
  assert.ok(Object.values(checks).every(value => typeof value === "boolean"));
  const failures = Object.entries(checks).filter(([, passed]) => !passed).map(([name]) => name);
  assert.throws(() => helper.assertReikiMasterReleasePreflight(environment), error => {
    assert.equal(error.message, `Reiki Master release preflight failed: ${failures.join(", ")}`);
    for (const value of Object.values(environment).filter(value => value && value.includes("SYNTHETIC"))) assert.ok(!error.message.includes(value));
    return true;
  });
});

test("Next config invokes the pure preflight exactly once using only its synthetic environment", () => {
  const environment = Object.freeze(fixture());
  const result = loadNextConfig(environment);
  assert.ok(result.configuration); assert.equal(result.calls.length, 1); assert.equal(result.calls[0], environment);
  assert.throws(() => loadNextConfig(fixture({ STRIPE_SECRET_KEY: "sk_test_SYNTHETIC_ONLY" })), /Reiki Master release preflight failed: STRIPE_SECRET_KEY/);
});

test("ordinary Next config loading does not inspect any release credentials", () => {
  const { environment, reads } = guardedOptOut(undefined);
  const result = loadNextConfig(environment);
  assert.ok(result.configuration); assert.equal(result.calls.length, 1);
  assert.deepEqual(reads, [optIn]);
});
