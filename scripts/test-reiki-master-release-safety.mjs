import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import test from "node:test";
import ts from "typescript";
import * as jsx from "react/jsx-runtime";

function load(relative, dependencies) {
  const js = ts.transpileModule(fs.readFileSync(new URL(relative, import.meta.url), "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX } }).outputText;
  const context = { exports: {}, require(name) { if (name === "react/jsx-runtime") return jsx; if (name === "server-only") return {}; assert.ok(name in dependencies, `Unexpected dependency ${name}`); return dependencies[name]; } };
  vm.runInNewContext(js, context);
  return context.exports;
}

for (const purchaseType of ["reiki_master_program", "reiki_master_bridge"]) {
  test(`generic confirmation never processes a ${purchaseType} purchase from a crafted success page or shared webhook`, async () => {
    let retrievals = 0;
    const forbidden = () => { throw new Error("Generic side effect reached"); };
    const loaded = load("../src/lib/checkout-confirmation.ts", {
      "@/lib/email": { canSendPurchaseOwnerNotification: forbidden, sendPurchaseConfirmationEmail: forbidden, sendPurchaseOwnerNotificationEmail: forbidden },
      "@/lib/event-attendance": { recordEventAttendanceFromSession: forbidden },
      "@/lib/env": { integrations: { emailDelivery: true } },
      "@/lib/installment-schedules": { configureInstallmentScheduleFromSession: forbidden },
      "@/lib/portal-access": { provisionOfferPortalAccessFromSession: forbidden },
      "@/lib/stripe/server": { getStripe: async () => ({ checkout: { sessions: { retrieve: async () => { retrievals++; return { id: "cs_test_master", status: "complete", payment_status: "paid", metadata: { purchaseType, offerSlug: "reiki-rising", fixedInstallmentPlan: "true" } }; }, update: forbidden } } }) },
    });
    for (const source of ["success_page", "webhook"]) {
      const result = await loaded.processCheckoutSessionConfirmation("cs_test_master", source);
      assert.equal(result.paymentStatus, "unknown");
      assert.equal(result.customerEmail, "skipped");
      assert.equal(result.ownerEmail, "skipped");
      assert.equal(result.portalAccess, undefined);
    }
    assert.equal(retrievals, 2);
  });
}

for (const scenario of ["unconfigured", "signed_out", "student", "administrator"]) {
  test(`proposed agreement review is private for ${scenario}`, async () => {
    let authCalls = 0;
    const user = scenario === "signed_out" || scenario === "unconfigured" ? null : { email: scenario === "administrator" ? "kate@example.test" : "student@example.test" };
    const loaded = load("../src/app/reiki-master-program/enrollment-terms/page.tsx", {
      "next/link": { default() {} },
      "next/navigation": { notFound() { throw new Error("NOT_FOUND"); } },
      "@/components/page-shell": { PageShell() {} },
      "@/lib/reiki-master-enrollment-terms": { reikiMasterEnrollmentTerms: { sections: [], checkoutAcknowledgments: [], version: "proposed" } },
      "@/lib/reiki-master-program": { reikiMasterCertificationScope: "Private lineage certification" },
      "@/lib/seo": { createPageMetadata: (value) => value },
      "@/lib/env": { integrations: { supabase: scenario !== "unconfigured" } },
      "@/lib/member-access": { getCurrentUserWithAccess: async () => { authCalls++; return { user, accessRows: [] }; } },
      "@/lib/site": { isAdminEmail: (email) => email === "kate@example.test" },
    });
    if (scenario === "administrator") assert.ok(await loaded.default());
    else await assert.rejects(loaded.default(), /NOT_FOUND/);
    assert.equal(authCalls, scenario === "unconfigured" ? 0 : 1);
    assert.equal(loaded.metadata.robots.index, false);
  });
}

test("retained agreement copy stays readable, exact and rejects a mismatched schedule or version", () => {
  const program = load("../src/lib/reiki-master-program.ts", {});
  const terms = load("../src/lib/reiki-master-enrollment-terms.ts", {}).reikiMasterEnrollmentTerms;
  const loaded = load("../src/lib/reiki-master-agreement-copy.ts", { "@/lib/reiki-master-program": program });
  const input = { document: JSON.stringify(terms), version: terms.version, totalTuitionCents: 219700, paymentsCents: [36617,36617,36617,36617,36617,36615] };
  const copy = loaded.renderReikiMasterAgreementCopy(input);
  assert.ok(copy.includes("Full tuition: $2,197"));
  assert.ok(copy.includes("Payment 6 monthly: $366.15"));
  for (const section of terms.sections) for (const paragraph of section.paragraphs) assert.ok(copy.includes(paragraph));
  assert.throws(() => loaded.renderReikiMasterAgreementCopy({ ...input, version: "old" }), /invalid/);
  assert.throws(() => loaded.renderReikiMasterAgreementCopy({ ...input, totalTuitionCents: 1 }), /schedule/);
});

test("quoted Bridge text preserves the accepted separate purchase including a complimentary group option", () => {
  const program = load("../src/lib/reiki-master-program.ts", {});
  const bridge = load("../src/lib/reiki-master-bridge-agreement.ts", { "@/lib/reiki-master-program": program });
  const copy = load("../src/lib/reiki-master-agreement-copy.ts", { "@/lib/reiki-master-program": program });
  for (const [option, amount] of [["group", 0], ["group", 11100], ["private", 22200], ["recorded", 11100]]) {
    const document = bridge.reikiMasterBridgeAgreementText(option, amount);
    const input = { document, documentFormat: "bridge_text", version: bridge.reikiMasterBridgeAgreement.version, name: "Alex", acceptedAt: "2026-12-15T20:28:00Z", totalTuitionCents: amount, paymentsCents: [amount] };
    const rendered = copy.renderReikiMasterAgreementCopy(input);
    assert.ok(rendered.includes("Student: Alex")); assert.ok(rendered.includes(input.acceptedAt));
    for (const section of bridge.reikiMasterBridgeAgreement.sections) for (const paragraph of section.paragraphs) assert.ok(rendered.includes(paragraph));
    assert.ok(rendered.includes(amount === 0 ? "Complimentary confirmed group enrollment bonus" : program.formatReikiMasterMoney(amount)));
    assert.throws(() => copy.renderReikiMasterAgreementCopy({ ...input, version: "different-version" }), /invalid/);
    assert.throws(() => copy.renderReikiMasterAgreementCopy({ ...input, totalTuitionCents: amount + 1, paymentsCents: [amount + 1] }), /quote/);
    assert.throws(() => copy.renderReikiMasterAgreementCopy({ ...input, documentFormat: "json" }));
  }
  const terms = load("../src/lib/reiki-master-enrollment-terms.ts", {}).reikiMasterEnrollmentTerms;
  assert.throws(() => copy.renderReikiMasterAgreementCopy({ document: JSON.stringify(terms), version: terms.version, totalTuitionCents: 0, paymentsCents: [0] }), /schedule/);
});
