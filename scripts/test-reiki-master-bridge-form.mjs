import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import test from "node:test";
import ts from "typescript";
import * as React from "react";
import * as jsxRuntime from "react/jsx-runtime";
import { renderToStaticMarkup } from "react-dom/server";

function load(file, dependencies = {}) {
  const source = ts.transpileModule(fs.readFileSync(new URL(file, import.meta.url), "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX } }).outputText;
  const context = { exports: {}, Intl, require: (name) => { if (name === "react") return React; if (name === "react/jsx-runtime") return jsxRuntime; assert.ok(name in dependencies, `Unexpected dependency ${name}`); return dependencies[name]; } };
  vm.runInNewContext(source, context); return context.exports;
}
const program = load("../src/lib/reiki-master-program.ts");
const agreement = load("../src/lib/reiki-master-bridge-agreement.ts", { "@/lib/reiki-master-program": program });
const { ReikiMasterBridgePurchaseForm } = load("../src/components/reiki-master-bridge-purchase-form.tsx", { "@/lib/reiki-master-program": program, "@/lib/reiki-master-bridge-agreement": agreement });
const options = [{ key: "group", amountCents: 11100, complimentaryGroup: false }, { key: "private", amountCents: 22200, complimentaryGroup: false }, { key: "recorded", amountCents: 11100, complimentaryGroup: false }];
function render(props = {}) { return renderToStaticMarkup(React.createElement(ReikiMasterBridgePurchaseForm, { options, ...props })); }

test("preview shows exact separate agreement while disabling acceptance, payment and security transport", () => {
  const markup = render({ preview: true, invitationToken: "secret-token", securityFields: React.createElement("span", null, "SECURITY_FIELDS"), securityWidget: React.createElement("span", null, "SECURITY_WIDGET") });
  assert.match(markup, /<fieldset disabled=""/); assert.match(markup, /type="submit" disabled=""/);
  assert.ok(!markup.includes('action="/api/reiki-master/bridge"')); assert.ok(!markup.includes("secret-token"));
  assert.ok(!markup.includes("SECURITY_FIELDS")); assert.ok(!markup.includes("SECURITY_WIDGET"));
  assert.ok(markup.includes("alternative Placement delivery method"));
  for (const section of agreement.reikiMasterBridgeAgreement.sections) assert.ok(markup.includes(section.title));
});
test("actual form includes only reviewed supplied options, security fields and the required agreement/name", () => {
  const markup = render({ options: [options[0]], invitationToken: "reviewed-token", securityFields: React.createElement("span", null, "SECURITY_FIELDS"), securityWidget: React.createElement("span", null, "SECURITY_WIDGET") });
  assert.ok(markup.includes('action="/api/reiki-master/bridge"')); assert.ok(markup.includes("reviewed-token"));
  assert.ok(markup.includes("SECURITY_FIELDS")); assert.ok(markup.includes("SECURITY_WIDGET"));
  assert.match(markup, /<input(?=[^>]*name="bridgeAcknowledgment")(?=[^>]*required="")[^>]*>/); assert.match(markup, /<input(?=[^>]*name="agreementFullName")(?=[^>]*required="")[^>]*>/);
  assert.ok(!markup.includes('value="private"')); assert.ok(!markup.includes('value="recorded"'));
});
test("selected private/recorded prices follow canonical trusted option props and group bonuses stay group-only", () => {
  for (const [key, amount] of [["private", "$222"], ["recorded", "$111"]]) {
    const markup = render({ defaultOption: key, preview: true });
    assert.ok(markup.includes(`Separate Bridge tuition: ${amount}.`));
    assert.match(markup, new RegExp(`name="bridgeOption"[^>]*checked=""[^>]*value="${key}"|name="bridgeOption"[^>]*value="${key}"[^>]*checked=""`));
  }
  const bonusOptions = [{ ...options[0], amountCents: 0, complimentaryGroup: true }, ...options.slice(1)];
  assert.ok(render({ options: bonusOptions, preview: true }).includes("No Bridge tuition payment is due."));
  assert.ok(render({ options: bonusOptions, defaultOption: "private", preview: true }).includes("Separate Bridge tuition: $222."));
});
test("empty reviewed context cannot submit and dates come from canonical Eastern boundaries", () => {
  const markup = render({ options: [] }); assert.ok(markup.includes("No reviewed Bridge option")); assert.match(markup, /type="submit" disabled=""/);
  assert.ok(markup.includes("January 19, 2027")); assert.ok(markup.includes("5:00 PM ET")); assert.ok(markup.includes("January 25, 2027"));
});
test("actual Bridge page and private gallery reuse the same form presentation", () => {
  const page = fs.readFileSync(new URL("../src/app/reiki-master-program/bridge/[token]/page.tsx", import.meta.url), "utf8");
  const gallery = fs.readFileSync(new URL("../src/components/reiki-master-review-journey.tsx", import.meta.url), "utf8");
  assert.match(page, /<ReikiMasterBridgePurchaseForm invitationToken=\{token\} options=\{available\}/);
  assert.match(gallery, /<ReikiMasterBridgePurchaseForm[^>]*preview options=/);
  assert.ok(page.includes("loadReikiMasterBridgeContext")); assert.ok(page.includes("quoteReikiMasterBridge"));
});
