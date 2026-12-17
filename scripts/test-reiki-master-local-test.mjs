import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import test from "node:test";
import ts from "typescript";
import { NextRequest } from "next/server.js";

function load(environment = {}) {
  return loadModule("../src/lib/reiki-master-local-test.ts", {}, environment);
}

function loadModule(relative, dependencies, environment, transform = value => value) {
  const source = transform(fs.readFileSync(new URL(relative, import.meta.url), "utf8"));
  const code = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const context = { exports: {}, URL, process: { env: environment }, require(name) { assert.ok(Object.hasOwn(dependencies, name), `Unexpected dependency: ${name}`); return dependencies[name]; } };
  vm.runInNewContext(code, context);
  return context.exports;
}

const isolatedRef = "abcdefghijklmnopqrst";
function settings(overrides = {}) {
  return {
    REIKI_MASTER_LOCAL_TEST_MODE: "true",
    NEXT_PUBLIC_SITE_URL: "http://localhost:3047",
    STRIPE_SECRET_KEY: "sk_test_syntheticnotacredential123",
    NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: "pk_test_syntheticnotacredential123",
    NEXT_PUBLIC_SUPABASE_URL: `https://${isolatedRef}.supabase.co`,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: "synthetic-anon-key",
    SUPABASE_SERVICE_ROLE_KEY: "synthetic-service-role-key",
    REIKI_MASTER_LOCAL_TEST_SUPABASE_REF: isolatedRef,
    REIKI_MASTER_LOCAL_TEST_RECIPIENTS: "controlled@example.test,second@example.test",
    ...overrides,
  };
}

const helper = load();

test("credentials alone and missing explicit test mode leave the local override closed", () => {
  assert.equal(helper.REIKI_MASTER_LOCAL_TEST_PORT, 3047);
  assert.equal(helper.isReikiMasterLocalTestApproved(), false);
  assert.equal(helper.getReikiMasterLocalTestContext(), null);
  for (const flag of [undefined, "", "false", "TRUE", "1"]) {
    const environment = settings({ REIKI_MASTER_LOCAL_TEST_MODE: flag });
    assert.equal(helper.isReikiMasterLocalTestApproved(environment), false);
    assert.equal(helper.getReikiMasterLocalTestContext(environment), null);
  }
});

test("an explicit isolated loopback context exposes no credentials", () => {
  const environment = settings();
  const context = helper.getReikiMasterLocalTestContext(environment);
  assert.ok(context);
  assert.equal(helper.isReikiMasterLocalTestApproved(environment), true);
  assert.equal(context.origin, "http://localhost:3047");
  assert.equal(context.supabaseRef, isolatedRef);
  assert.deepEqual(Array.from(context.recipients), ["controlled@example.test", "second@example.test"]);
  const serialized = JSON.stringify(context);
  for (const value of [environment.STRIPE_SECRET_KEY, environment.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY, environment.SUPABASE_SERVICE_ROLE_KEY, environment.NEXT_PUBLIC_SUPABASE_ANON_KEY]) assert.ok(!serialized.includes(value));
  assert.ok(load(environment).isReikiMasterLocalTestApproved());
});

test("only canonical http://localhost:3047 is accepted for connected tests", () => {
  for (const origin of [
    "https://bethelightness.com:3047",
    "https://localhost:3047",
    "http://127.0.0.1:3047",
    "http://[::1]:3047",
    "http://localhost.attacker.test:3047",
    "http://127.0.0.1.attacker.test:3047",
    "http://127.0.0.1:3017",
    "http://localhost:3000",
    "http://localhost",
    "http://user:password@localhost:3047",
    "http://localhost:3047/other-path",
    "http://localhost:3047/?test=true",
    "http://localhost:3047/#test",
    "ftp://localhost:3047",
    "invalid-url",
  ]) assert.equal(helper.isReikiMasterLocalTestApproved(settings({ NEXT_PUBLIC_SITE_URL: origin })), false, origin);
  assert.equal(helper.isReikiMasterLocalTestApproved(settings({ NEXT_PUBLIC_SITE_URL: "http://localhost:3047" })), true);
});

test("Vercel identity blocks the override even when its value says false", () => {
  for (const key of ["VERCEL", "VERCEL_ENV"]) for (const value of ["", "1", "true", "false", "preview", "development", "production"]) {
    assert.equal(helper.isReikiMasterLocalTestApproved(settings({ [key]: value })), false, `${key}=${value}`);
  }
});

test("canonical local context agrees with actual NextRequest URLs without relaxing production origin checks", () => {
  const checkout = loadModule("../src/lib/reiki-master-checkout.ts", {
    "@/lib/reiki-master-enrollment": { REIKI_MASTER_COHORT_ID: "test-cohort" },
    "@/lib/reiki-master-program": { REIKI_MASTER_PROGRAM_NAME: "Test program" },
    "@/lib/reiki-master-admission": {},
    "@/lib/reiki-master-selected-agreement": { parseReikiMasterAgreementDetails: () => { throw new Error("Unused in origin fixture"); } },
  }, {});
  const context = helper.getReikiMasterLocalTestContext(settings());
  const local = new NextRequest(`${context.origin}/api/reiki-master/apply`, { method: "POST", headers: { Origin: context.origin } });
  assert.equal(new URL(local.url).origin, context.origin);
  assert.equal(checkout.isReikiMasterRequestOrigin(local, context.origin), true);
  for (const origin of ["http://127.0.0.1:3047", "http://[::1]:3047"]) {
    const request = new NextRequest(`${origin}/api/reiki-master/apply`, { method: "POST", headers: { Origin: origin } });
    assert.equal(new URL(request.url).origin, "http://localhost:3047");
    assert.equal(helper.isReikiMasterLocalTestApproved(settings({ NEXT_PUBLIC_SITE_URL: origin })), false);
    assert.equal(checkout.isReikiMasterRequestOrigin(request, origin), false);
  }
  const production = "https://bethelightness.com";
  const request = new NextRequest(`${production}/api/reiki-master/apply`, { method: "POST", headers: { Origin: production } });
  assert.equal(checkout.isReikiMasterRequestOrigin(request, production), true);
  assert.equal(checkout.isReikiMasterRequestOrigin(local, production), false);
});

test("live or mismatched Stripe key modes cannot enable local testing", () => {
  for (const overrides of [
    { STRIPE_SECRET_KEY: "sk_live_synthetic_not_a_credential" },
    { STRIPE_SECRET_KEY: "rk_live_synthetic_not_a_credential" },
    { NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: "pk_live_synthetic_not_a_credential" },
    { STRIPE_SECRET_KEY: "" },
    { NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: "" },
    { STRIPE_SECRET_KEY: "test_synthetic" },
  ]) assert.equal(helper.isReikiMasterLocalTestApproved(settings(overrides)), false);
  assert.equal(helper.isReikiMasterLocalTestApproved(settings({ STRIPE_SECRET_KEY: "rk_test_syntheticnotacredential123" })), true);
});

test("the known live database remains denied even if explicitly named as expected", () => {
  assert.equal(helper.REIKI_MASTER_LIVE_SUPABASE_REF, "gsdnogcziofykbwqteli");
  assert.equal(helper.isReikiMasterLocalTestApproved(settings({
    NEXT_PUBLIC_SUPABASE_URL: `https://${helper.REIKI_MASTER_LIVE_SUPABASE_REF}.supabase.co`,
    REIKI_MASTER_LOCAL_TEST_SUPABASE_REF: helper.REIKI_MASTER_LIVE_SUPABASE_REF,
  })), false);
});

test("a declared isolated database must exactly match the hosted Supabase URL", () => {
  for (const overrides of [
    { REIKI_MASTER_LOCAL_TEST_SUPABASE_REF: "otherisolatedprojectx" },
    { REIKI_MASTER_LOCAL_TEST_SUPABASE_REF: "" },
    { NEXT_PUBLIC_SUPABASE_URL: `http://${isolatedRef}.supabase.co` },
    { NEXT_PUBLIC_SUPABASE_URL: `https://${isolatedRef}.supabase.co.attacker.test` },
    { NEXT_PUBLIC_SUPABASE_URL: `https://${isolatedRef}.supabase.co/other` },
    { NEXT_PUBLIC_SUPABASE_URL: `https://${isolatedRef}.supabase.co/?ref=${isolatedRef}` },
    { NEXT_PUBLIC_SUPABASE_URL: `https://${isolatedRef}.supabase.co/#database` },
    { NEXT_PUBLIC_SUPABASE_URL: `https://user:password@${isolatedRef}.supabase.co` },
    { NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321" },
  ]) assert.equal(helper.isReikiMasterLocalTestApproved(settings(overrides)), false);
});

test("a missing or malformed controlled recipient list keeps the entire override closed", () => {
  for (const recipients of [undefined, "", "   ", "not-an-email", "controlled@example.test,invalid", "Alex <controlled@example.test>", "controlled@example.test\nBcc: outsider@example.test"]) {
    const environment = settings({ REIKI_MASTER_LOCAL_TEST_RECIPIENTS: recipients });
    assert.equal(helper.isReikiMasterLocalTestApproved(environment), false, String(recipients));
    assert.throws(() => helper.assertReikiMasterLocalTestRecipient("controlled@example.test", environment));
  }
});

test("only controlled addresses pass delivery and arrays are all-or-nothing", () => {
  const environment = settings();
  assert.doesNotThrow(() => helper.assertReikiMasterLocalTestRecipient("controlled@example.test", environment));
  assert.doesNotThrow(() => helper.assertReikiMasterLocalTestRecipient(["controlled@example.test", "second@example.test"], environment));
  for (const recipient of ["outsider@example.test", ["controlled@example.test", "outsider@example.test"], "controlled@example.test,outsider@example.test", "Alex <controlled@example.test>", "controlled@example.test\r\nBcc: outsider@example.test"]) {
    assert.throws(() => helper.assertReikiMasterLocalTestRecipient(recipient, environment));
  }
});

test("explicit test mode with invalid isolation never falls through to unrestricted delivery", () => {
  for (const overrides of [{ VERCEL: "1" }, { NEXT_PUBLIC_SITE_URL: "https://bethelightness.com" }, { STRIPE_SECRET_KEY: "sk_live_synthetic" }, { REIKI_MASTER_LOCAL_TEST_SUPABASE_REF: "wrong" }]) {
    assert.throws(() => helper.assertReikiMasterLocalTestRecipient("controlled@example.test", settings(overrides)));
  }
});

test("a missing test mode does not impose new restrictions on ordinary delivery", () => {
  assert.doesNotThrow(() => helper.assertReikiMasterLocalTestRecipient("ordinary@example.test", {}));
  assert.doesNotThrow(() => helper.assertReikiMasterLocalTestRecipient("ordinary@example.test", settings({ REIKI_MASTER_LOCAL_TEST_MODE: "false" })));
});

function gateTree(environment, disabled) {
  const read = (file, dependencies) => loadModule(file, dependencies, environment, source => {
    if (disabled?.file !== file) return source;
    const current = `${disabled.field}: true`; assert.ok(source.includes(current), current);
    return source.replace(current, `${disabled.field}: false`);
  });
  const local = load(environment);
  const program = read("../src/lib/reiki-master-program.ts", {});
  const shared = { "@/lib/reiki-master-local-test": local, "@/lib/reiki-master-program": program };
  const enrollment = read("../src/lib/reiki-master-enrollment.ts", shared);
  const admission = read("../src/lib/reiki-master-admission.ts", { ...shared, "@/lib/reiki-master-enrollment": enrollment });
  const inherited = { ...shared, "@/lib/reiki-master-enrollment": enrollment, "@/lib/reiki-master-admission": admission };
  const selfService = read("../src/lib/reiki-master-self-service.ts", inherited);
  const care = read("../src/lib/reiki-master-payment-care.ts", inherited);
  const operations = read("../src/lib/reiki-master-bridge-operations.ts", shared);
  const bridgeAgreement = read("../src/lib/reiki-master-bridge-agreement.ts", shared);
  const bridge = read("../src/lib/reiki-master-bridge.ts", { ...inherited, "@/lib/reiki-master-bridge-agreement": bridgeAgreement, "@/lib/reiki-master-checkout": { reikiMasterCheckoutOrigin: value => new URL(value).origin } });
  return { enrollment, admission, selfService, care, operations, bridge };
}

const approvedGroups = [
  ["reiki-master-enrollment.ts", "enrollment", "REIKI_MASTER_CHECKOUT_REVIEW", "isReikiMasterCheckoutApproved"],
  ["reiki-master-admission.ts", "admission", "REIKI_MASTER_ADMISSION_REVIEW", "isReikiMasterAdmissionApproved"],
  ["reiki-master-self-service.ts", "selfService", "REIKI_MASTER_SELF_SERVICE_REVIEW", "isReikiMasterSelfServiceApproved"],
  ["reiki-master-payment-care.ts", "care", "REIKI_MASTER_PAYMENT_CARE_REVIEW", "isReikiMasterPaymentCareApproved"],
  ["reiki-master-bridge.ts", "bridge", "REIKI_MASTER_BRIDGE_REVIEW", "isReikiMasterBridgeApproved"],
];
test("approved release enables Master and group Bridge while private, recorded and owner operations remain closed", () => {
  const tree = gateTree({});
  for (const [, key, , predicate] of approvedGroups) assert.equal(tree[key][predicate](), true);
  assert.equal(tree.bridge.isReikiMasterBridgeOptionApproved("group"), true);
  assert.equal(tree.bridge.isReikiMasterBridgeOptionApproved("private"), false);
  assert.equal(tree.bridge.isReikiMasterBridgeOptionApproved("recorded"), false);
  assert.equal(tree.operations.isReikiMasterBridgeOperationsApproved(true), false);
  assert.equal(tree.care.getReikiMasterPaymentPortalConfigurationId(), tree.care.REIKI_MASTER_PAYMENT_PORTAL_CONFIGURATION_ID);
});
test("each individual approval remains an effective gate in the approved release", () => {
  const approved = gateTree({});
  for (const [filename, key, constant, predicate] of approvedGroups) for (const [field, value] of Object.entries(approved[key][constant])) {
    if (!value) continue;
    const controlled = gateTree({}, { file: `../src/lib/${filename}`, field });
    assert.equal(controlled[key][predicate](), false, `${filename}:${field}`);
  }
});
test("invalid explicit local test contexts cannot inherit production approval or use the live payment portal", () => {
  for (const overrides of [{ NEXT_PUBLIC_SITE_URL: "https://bethelightness.com" }, { NEXT_PUBLIC_SUPABASE_URL: "https://gsdnogcziofykbwqteli.supabase.co" }, { VERCEL: "1" }]) {
    const tree = gateTree(settings(overrides));
    for (const [, key, , predicate] of approvedGroups) assert.equal(tree[key][predicate](), false);
  }
  const missingPortal = gateTree(settings());
  assert.throws(() => missingPortal.care.getReikiMasterPaymentPortalConfigurationId(), /test payment portal/);
});

test("actual local gate wiring opens only test operations and requires a portal configuration for installments", () => {
  const tree = gateTree(settings());
  assert.equal(tree.enrollment.isReikiMasterCheckoutApproved(), true);
  assert.equal(tree.admission.isReikiMasterAdmissionApproved(), true);
  assert.equal(tree.selfService.isReikiMasterSelfServiceApproved(), true);
  assert.equal(tree.bridge.isReikiMasterBridgeApproved(), true);
  assert.equal(tree.operations.isReikiMasterBridgeOperationsApproved(false), true);
  assert.equal(tree.operations.isReikiMasterBridgeOperationsApproved(true), false);
  assert.equal(tree.operations.isReikiMasterBridgeOperationsApproved(null), false);
  assert.equal(tree.care.isReikiMasterPaymentCareApproved(), false);
  const configured = gateTree(settings({ REIKI_MASTER_LOCAL_TEST_PAYMENT_PORTAL_CONFIGURATION_ID: "bpc_synthetic_configuration" }));
  assert.equal(configured.care.isReikiMasterPaymentCareApproved(), true);
  assert.equal(configured.care.getReikiMasterPaymentPortalConfigurationId(), "bpc_synthetic_configuration");
  assert.equal(configured.care.REIKI_MASTER_PAYMENT_PORTAL_CONFIGURATION_ID, tree.care.REIKI_MASTER_PAYMENT_PORTAL_CONFIGURATION_ID);
  assert.notEqual(configured.care.REIKI_MASTER_PAYMENT_PORTAL_CONFIGURATION_ID, "bpc_synthetic_configuration");
});
