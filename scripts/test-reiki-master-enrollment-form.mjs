import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { createHash } from "node:crypto";
import test from "node:test";
import ts from "typescript";
import * as jsx from "react/jsx-runtime";

function load(file, dependencies = {}, globals = {}) {
  const code = ts.transpileModule(fs.readFileSync(new URL(file, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  const context = { exports: {}, FormData, ...globals, require(name) {
    if (name === "react/jsx-runtime") return jsx;
    assert.ok(name in dependencies, `Unexpected enrollment-form dependency: ${name}`);
    return dependencies[name];
  } };
  vm.runInNewContext(code, context);
  return context.exports;
}
const program = load("../src/lib/reiki-master-program.ts");
const enrollment = load("../src/lib/reiki-master-enrollment.ts", {
  "@/lib/reiki-master-program": program,
  "@/lib/reiki-master-local-test": { isReikiMasterLocalTestApproved: () => false },
});
const selected = load("../src/lib/reiki-master-selected-agreement.ts", {
  "@/lib/reiki-master-program": program,
  "@/lib/reiki-master-enrollment": enrollment,
});
const terms = load("../src/lib/reiki-master-enrollment-terms.ts");
const flatten = node => Array.isArray(node) ? node.flatMap(flatten) : node?.props ? [node, ...flatten(node.props.children)] : [];
const content = node => typeof node === "string" || typeof node === "number" ? String(node) : Array.isArray(node) ? node.map(content).join(" ") : node?.props ? content(node.props.children) : "";

function harness(overrides = {}, browserCrypto) {
  let props = { invitationToken: "A".repeat(43), email: "alex@example.test", name: "Alex Example", phase: "early_bird", requestId: "00000000-0000-4000-8000-000000000001", bridgeRequirement: "needs_bridge", enabled: true, installmentsAvailable: true, ...overrides };
  const slots = [], effects = [], calls = [], revoked = [], timers = new Map();
  let cursor = 0, dirty = false, tree, responder, uuid = 10, blob = 0, timerId = 0, focusCount = 0;
  const hooks = {
    useState(initial) {
      const i = cursor++;
      if (!(i in slots)) slots[i] = typeof initial === "function" ? initial() : initial;
      return [slots[i], value => { slots[i] = typeof value === "function" ? value(slots[i]) : value; dirty = true; }];
    },
    useRef(initial) { const i = cursor++; if (!(i in slots)) slots[i] = { current: initial }; return slots[i]; },
    useEffect(callback, deps) {
      const i = cursor++, previous = slots[i];
      if (!previous || deps.some((value, n) => !Object.is(value, previous.deps[n]))) {
        effects.push(() => { previous?.cleanup?.(); slots[i] = { deps, cleanup: callback() }; });
      }
    },
  };
  class BrowserFormData extends Map {
    constructor(form) {
      super();
      if (form) {
        const walk = (node, disabled = false) => {
          if (Array.isArray(node)) return node.forEach(child => walk(child, disabled));
          if (!node?.props) return;
          disabled ||= node.type === "fieldset" && node.props.disabled;
          const p = node.props;
          if (node.type === "input" && p.name && !disabled && !p.disabled && (p.type !== "radio" && p.type !== "checkbox" || p.checked)) this.set(p.name, String(p.value ?? ""));
          walk(p.children, disabled);
        };
        walk(tree);
        this.set("website", ""); this.set("startedAt", "1700000000000"); this.set("cf-turnstile-response", "synthetic-single-use-token");
      }
    }
    get(key) { return super.get(key) ?? null; }
  }
  const jsonResponse = (value, status = 200) => ({ ok: status < 400, status, json: async () => value });
  function preparedResponse(body) {
    const details = selected.parseReikiMasterAgreementDetails(body);
    const preparedAt = new Date().toISOString(), expiresAt = new Date(Date.now() + 15 * 60_000).toISOString();
    const document = selected.createReikiMasterSelectedAgreement({
      baseAgreement: { version: terms.reikiMasterEnrollmentTerms.version, hash: "a".repeat(64), document: JSON.stringify(terms.reikiMasterEnrollmentTerms) },
      student: { ...details, email: props.email }, paymentOption: body.get("paymentOption"), phase: body.get("quotedPricePhase"), preparedAt, expiresAt,
    });
    return jsonResponse({ ok: true, draft: { id: `synthetic-draft-${calls.length}`, selectedAgreementHash: createHash("sha256").update(JSON.stringify(document)).digest("hex"), expiresAt, selectedAgreement: document } });
  }
  const Form = load("../src/components/reiki-master-enrollment-form.tsx", {
    react: hooks,
    "@/components/form-security-fields": { FormSecurityFields() {} },
    "@/lib/reiki-master-enrollment-terms": terms,
    "@/lib/reiki-master-enrollment": enrollment,
    "@/lib/reiki-master-program": program,
    "@/lib/reiki-master-selected-agreement": selected,
  }, {
    FormData: BrowserFormData,
    crypto: browserCrypto ?? { randomUUID: () => `00000000-0000-4000-8000-${String(++uuid).padStart(12, "0")}` },
    URL: { createObjectURL: () => `blob:synthetic-${++blob}`, revokeObjectURL: value => revoked.push(value) },
    setTimeout(callback) { const id = ++timerId; timers.set(id, callback); return id; },
    clearTimeout(id) { timers.delete(id); },
    fetch: async (url, options) => {
      calls.push({ url, body: options.body });
      const normal = () => url.endsWith("/pdf") ? { ok: true, headers: new Headers({ "content-type": "application/pdf" }), blob: async () => new Blob(["synthetic PDF"]) } : preparedResponse(options.body);
      return responder ? responder(url, options.body, normal) : normal();
    },
  }).ReikiMasterEnrollmentForm;
  function render() {
    let turns = 0;
    do {
      dirty = false; cursor = 0; tree = Form(props);
      tree.props.ref.current = { syntheticForm: true };
      for (const node of flatten(tree)) if (node.props.ref && node !== tree) node.props.ref.current = { focus() { focusCount++; } };
      while (effects.length) effects.shift()();
      assert.ok(++turns < 12, "Effects must settle");
    } while (dirty);
    return tree;
  }
  const input = name => flatten(render()).find(node => node.type === "input" && node.props.name === name);
  const button = text => flatten(render()).find(node => node.type === "button" && content(node).includes(text));
  function fill(name, value) { input(name).props.onChange({ target: { value } }); render(); }
  async function click(text) { const node = button(text); assert.ok(node, `Missing button ${text}`); await node.props.onClick(); render(); }
  render();
  return {
    calls, revoked, render, input, button, fill, click,
    text: () => content(render()),
    setProps(value) { props = { ...props, ...value }; render(); },
    setResponder(value) { responder = value; },
    jsonResponse,
    preparedResponse,
    fillAddress() { for (const [key, value] of Object.entries({ agreementAddressLine1: "123 Example Lane", agreementAddressCity: "Exampletown", agreementAddressRegion: "NY", agreementAddressPostalCode: "10001" })) fill(key, value); },
    select(option) { flatten(render()).find(node => node.type === "input" && node.props.name === "paymentOption" && node.props.value === option).props.onChange(); render(); },
    submit() { let prevented = false; render().props.onSubmit({ preventDefault() { prevented = true; } }); render(); return prevented; },
    check(name, checked = true) { const node = input(name); assert.equal(node.props.disabled, false); node.props.onChange({ target: { checked } }); render(); },
    openPdf() { const link = flatten(render()).find(node => node.type === "a" && content(node) === "Open agreement PDF"); assert.ok(link); link.props.onClick(); render(); },
    expire() { for (const callback of [...timers.values()]) callback(); render(); },
    unmount() { for (const slot of slots) slot?.cleanup?.(); },
    focusCount: () => focusCount,
  };
}

test("preview and closed forms cannot prepare, fetch a private PDF or submit checkout", async () => {
  for (const mode of [{ preview: true }, { enabled: false }]) {
    const h = harness(mode); h.fillAddress(); await h.click("Prepare my agreement");
    assert.equal(h.submit(), true); assert.deepEqual(h.calls, []);
    assert.equal(h.button("payment is inactive").props.disabled, true);
    if (mode.preview) assert.ok(flatten(h.render()).some(node => node.type === "a" && node.props.href === "/api/reiki-master/agreement/sample?paymentOption=full&phase=early_bird"));
  }
});

test("correctable address validation preserves entered values and never starts payment", async () => {
  const h = harness(); h.fill("agreementAddressLine1", "123 Example Lane"); await h.click("Prepare my agreement");
  assert.match(h.text(), /Please check your name and mailing address/);
  assert.equal(h.input("agreementAddressLine1").props.value, "123 Example Lane");
  assert.equal(h.input("agreementAddressCity").props["aria-invalid"], true);
  assert.ok(h.focusCount() > 0); assert.deepEqual(h.calls, []);
  h.fillAddress(); await h.click("Prepare my agreement"); assert.equal(h.calls.length, 1);
  assert.ok(h.input("agreementDraftId").props.value);
});

test("international addresses do not inherit a United States ZIP/state requirement", async () => {
  const h = harness(); h.fill("agreementAddressLine1", "123 Example Street"); h.fill("agreementAddressCity", "Dublin"); h.fill("agreementAddressCountry", "Ireland");
  assert.equal(h.input("agreementAddressRegion").props.required, false);
  assert.equal(h.input("agreementAddressPostalCode").props.required, false);
  await h.click("Prepare my agreement"); assert.equal(h.calls.length, 1); assert.ok(h.input("agreementDraftId").props.value);
});

test("preparing uses a fresh draft key and leaves final request ID and Turnstile untouched", async () => {
  const h = harness(); h.fillAddress(); h.select("plan-6"); await h.click("Prepare my agreement");
  const first = h.calls[0].body.get("requestId");
  assert.notEqual(first, h.input("requestId").props.value);
  assert.equal(h.calls[0].body.get("cf-turnstile-response"), null);
  h.fill("agreementAddressLine2", "Unit 2"); await h.click("Prepare my agreement");
  assert.notEqual(h.calls[1].body.get("requestId"), first);
  assert.equal(h.input("requestId").props.value, "00000000-0000-4000-8000-000000000001");
  assert.match(h.text(), /47\.81/); assert.match(h.text(), /\$366\.15/);
});

test("PDF retrieval alone cannot enable consent; explicit access and consent precede existing acknowledgments", async () => {
  const h = harness(); h.fillAddress(); h.select("plan-6"); await h.click("Prepare my agreement");
  assert.equal(h.submit(), true); await h.click("Get my agreement PDF");
  assert.equal(h.input("agreementPdfAccessConfirmed").props.disabled, true);
  assert.equal(h.input("electronicDeliveryConsent").props.disabled, true);
  h.openPdf(); h.check("agreementPdfAccessConfirmed");
  assert.equal(h.button("Continue to secure payment").props.disabled, true);
  h.check("electronicDeliveryConsent");
  assert.equal(h.button("Continue to secure payment").props.disabled, false);
  assert.equal(h.submit(), false);
  const acks = flatten(h.render()).filter(node => node.type === "input" && node.props.name?.startsWith("acknowledgment_"));
  assert.equal(acks.length, 6); assert.ok(acks.every(node => node.props.required));
  assert.match(h.text(), /Bridge Training is optional/);
  assert.match(h.text(), /Any early-payment right or credit required by applicable law will be honored/);
  assert.equal(h.calls.length, 2);
});

test("payment guidance links to the exact missing step and gives the Stripe time limit only when ready", async () => {
  const h = harness();
  function jump(id) {
    const nodes = flatten(h.render());
    assert.ok(nodes.some(node => node.type === "a" && node.props.href === "#" + id));
    assert.ok(nodes.some(node => node.props.id === id && !node.props.disabled));
    assert.doesNotMatch(h.text(), /30-minute payment window/);
  }
  jump("prepare-agreement");
  h.fillAddress(); h.select("plan-8"); await h.click("Prepare my agreement");
  jump("get-agreement"); await h.click("Get my agreement PDF");
  jump("open-agreement"); h.openPdf();
  jump("confirm-access"); h.check("agreementPdfAccessConfirmed");
  jump("confirm-delivery"); h.check("electronicDeliveryConsent");
  assert.match(h.text(), /30-minute payment window starts only when you continue to Stripe/);
  h.expire(); jump("prepare-agreement");
});

test("a browser missing randomUUID gets recovery instructions instead of a stuck button", async () => {
  const h = harness({}, {}); h.fillAddress(); await h.click("Prepare my agreement");
  assert.match(h.text(), /updated version of Safari or Chrome/);
  assert.equal(h.button("Prepare my agreement").props.disabled, false);
  assert.equal(h.button("Continue to secure payment").props.disabled, true);
  assert.equal(h.calls.length, 0);
});

test("changed binding invalidates a ready document and all electronic acknowledgments", async () => {
  for (const change of [h => h.fill("agreementFullName", "Alex Updated"), h => h.fill("agreementAddressCity", "Other Town"), h => h.select("plan-4"), h => h.setProps({ phase: "regular" })]) {
    const h = harness(); h.fillAddress(); await h.click("Prepare my agreement"); await h.click("Get my agreement PDF"); h.openPdf(); h.check("agreementPdfAccessConfirmed"); h.check("electronicDeliveryConsent");
    change(h);
    assert.equal(h.input("agreementDraftId").props.value, ""); assert.equal(h.input("selectedAgreementHash").props.value, "");
    assert.equal(h.input("agreementPdfAccessConfirmed").props.checked, false); assert.equal(h.input("electronicDeliveryConsent").props.checked, false);
    assert.equal(h.button("Continue to secure payment").props.disabled, true); assert.equal(h.submit(), true);
    assert.ok(h.revoked.includes("blob:synthetic-1"));
  }
});

test("late prepare and PDF responses cannot restore a document after details change", async () => {
  for (const stage of ["prepare", "pdf"]) {
    const h = harness(); h.fillAddress(); if (stage === "pdf") await h.click("Prepare my agreement");
    let complete;
    h.setResponder((_url, _body, normal) => new Promise(resolve => { complete = () => resolve(normal()); }));
    const pending = h.click(stage === "prepare" ? "Prepare my agreement" : "Get my agreement PDF");
    h.fill("agreementAddressLine2", "Changed while waiting"); complete(); await pending;
    assert.equal(h.input("agreementDraftId").props.value, "");
    assert.ok(!flatten(h.render()).some(node => node.type === "a" && content(node) === "Open agreement PDF"));
    assert.equal(h.submit(), true);
  }
});

test("server validation and failed PDF retrieval can be corrected without reloading or clearing address", async () => {
  const h = harness(); h.fillAddress();
  h.setResponder(() => h.jsonResponse({ ok: false, message: "Check your mailing address.", fieldErrors: { agreementAddressCity: "Enter your city." } }, 400));
  await h.click("Prepare my agreement"); assert.equal(h.input("agreementAddressCity").props["aria-invalid"], true);
  assert.equal(h.input("agreementAddressLine1").props.value, "123 Example Lane");
  h.setResponder(undefined); await h.click("Prepare my agreement");
  h.setResponder(() => ({ ok: false, headers: new Headers() })); await h.click("Get my agreement PDF"); assert.match(h.text(), /PDF could not be opened/);
  h.setResponder(undefined); await h.click("Get my agreement PDF"); assert.ok(flatten(h.render()).some(node => node.type === "a" && content(node) === "Open agreement PDF"));
});

test("expiry blocks checkout, preserves details and revokes the old document URL", async () => {
  const h = harness(); h.fillAddress(); await h.click("Prepare my agreement"); await h.click("Get my agreement PDF"); h.openPdf(); h.check("agreementPdfAccessConfirmed"); h.check("electronicDeliveryConsent");
  h.expire(); assert.match(h.text(), /prepared agreement has expired/); assert.equal(h.submit(), true);
  assert.equal(h.input("agreementDraftId").props.value, ""); assert.equal(h.input("agreementAddressLine1").props.value, "123 Example Lane");
  assert.ok(h.revoked.includes("blob:synthetic-1"));
});
