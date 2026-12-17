import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import test from "node:test";
import React from "react";
import * as jsxRuntime from "react/jsx-runtime";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

function load(file, dependencies = {}) {
  const source = ts.transpileModule(fs.readFileSync(new URL(file, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  const context = {
    exports: {}, URL, Intl, Date,
    require(name) {
      if (name === "react/jsx-runtime") return jsxRuntime;
      assert.ok(Object.hasOwn(dependencies, name), `Unexpected dependency ${name}`);
      return dependencies[name];
    },
  };
  vm.runInNewContext(source, context);
  return context.exports;
}

function Link({ href, children, className }) {
  return React.createElement("a", { href, className }, children);
}
function Image({ src, alt }) {
  return React.createElement("img", { src, alt });
}
function PageShell({ title, description, children }) {
  return React.createElement("main", null, React.createElement("h1", null, title), React.createElement("p", null, description), children);
}
function SecurityFields() { return null; }
function TurnstileWidget() { return null; }
function CertificateForm() { return null; }
function EnrollmentForm() { return null; }

function elements(node, found = []) {
  if (Array.isArray(node)) {
    for (const child of node) elements(child, found);
  } else if (node && typeof node === "object" && node.props) {
    found.push(node);
    elements(node.props.children, found);
  }
  return found;
}

const program = load("../src/lib/reiki-master-program.ts");
const enrollment = load("../src/lib/reiki-master-enrollment.ts", {
  "@/lib/reiki-master-program": program,
  "@/lib/reiki-master-local-test": { isReikiMasterLocalTestApproved: () => false },
});
const terms = load("../src/lib/reiki-master-enrollment-terms.ts");
const selectedAgreement = load("../src/lib/reiki-master-selected-agreement.ts", {
  "@/lib/reiki-master-enrollment": enrollment,
  "@/lib/reiki-master-program": program,
});
const early = new Date("2027-01-04T17:00:00.000Z");
const regular = new Date("2027-01-11T05:00:00.000Z");
const cutoff = new Date("2027-01-28T05:00:00.000Z");

function availability({ configured = false, installments = false, now = early } = {}) {
  return {
    "@/lib/reiki-master-program": { ...program, getReikiMasterEnrollmentWindow: () => program.getReikiMasterEnrollmentWindow(now) },
    "@/lib/reiki-master-self-service-server": { isReikiMasterSelfServiceConfigured: () => configured },
    "@/lib/reiki-master-payment-care": { isReikiMasterPaymentCareApproved: () => installments },
  };
}

function sales(options) {
  const page = load("../src/app/reiki-master-program/page.tsx", {
    ...availability(options),
    "next/image": { default: Image }, "next/link": { default: Link },
    "@/components/brand-motif": { FlowerOfLife: () => null },
    "@/lib/seo": { createPageMetadata: value => value },
    "./page.module.css": { default: {} },
  });
  const tree = page.default();
  return { tree, nodes: elements(tree), html: renderToStaticMarkup(tree) };
}

function inquire(options) {
  const page = load("../src/app/reiki-master-program/inquire/page.tsx", {
    ...availability(options),
    "next/link": { default: Link }, "node:crypto": { randomUUID: () => "00000000-0000-4000-8000-000000000001" },
    "@/components/page-shell": { PageShell },
    "@/components/reiki-master-certificate-form": { ReikiMasterCertificateForm: CertificateForm },
    "@/components/turnstile-widget": { TurnstileWidget },
    "@/lib/seo": { createPageMetadata: value => value },
  });
  const tree = page.default();
  return { tree, nodes: elements(tree), html: renderToStaticMarkup(tree) };
}

function form({ selected = "full", ...props } = {}) {
  let stateCalls = 0;
  const formModule = load("../src/components/reiki-master-enrollment-form.tsx", {
    react: {
      useState: initial => [stateCalls++ === 0 ? selected : typeof initial === "function" ? initial() : initial, () => {}],
      useRef: initial => ({ current: initial }),
      useEffect() {},
    },
    "@/components/form-security-fields": { FormSecurityFields: SecurityFields },
    "@/lib/reiki-master-enrollment-terms": { reikiMasterEnrollmentTerms: terms.reikiMasterEnrollmentTerms },
    "@/lib/reiki-master-enrollment": enrollment,
    "@/lib/reiki-master-program": program,
    "@/lib/reiki-master-selected-agreement": selectedAgreement,
  });
  const tree = formModule.ReikiMasterEnrollmentForm({
    invitationToken: "A".repeat(43), email: "student@example.test", name: "Alex",
    admissionMethod: "certificate_self_enrollment", bridgeRequirement: "needs_bridge",
    phase: "early_bird", requestId: "availability-test-only", enabled: true, ...props,
  });
  const nodes = elements(tree);
  return {
    tree, nodes, html: renderToStaticMarkup(tree),
    options: nodes.filter(node => node.type === "input" && node.props.name === "paymentOption"),
    quote: nodes.find(node => node.type === "input" && node.props.name === "quotedTotalCents").props.value,
    submit: nodes.find(node => node.type === "button" && node.props.type === "submit"),
  };
}

test("closed sales availability directs students to questions without offering enrollment", () => {
  const page = sales({ configured: false, installments: false });
  assert.ok(page.nodes.some(node => node.props.href === "/reiki-master-program/questions"));
  assert.ok(!page.nodes.some(node => node.props.href === "/reiki-master-program/inquire"));
  assert.ok(!page.html.includes("Begin Enrollment"));
  assert.ok(!page.html.includes("Monthly payment options"));
  assert.ok(!page.nodes.some(node => node.type === "table"));
});

test("paid-in-full enrollment can open while monthly plans remain unavailable", () => {
  const page = sales({ configured: true, installments: false });
  assert.ok(page.nodes.some(node => node.props.href === "/reiki-master-program/inquire"));
  assert.ok(page.html.includes("Begin Enrollment"));
  assert.ok(page.html.includes("$1,997")); assert.ok(page.html.includes("$2,197"));
  assert.ok(!page.html.includes("Monthly payment options"));
  assert.ok(!page.nodes.some(node => node.type === "table"));
});

test("approved monthly plans expose all existing prices without changing paid-in-full tuition", () => {
  const earlyPage = sales({ configured: true, installments: true });
  assert.ok(earlyPage.html.includes("Monthly payment options"));
  assert.ok(earlyPage.nodes.some(node => node.type === "table"));
  for (const amount of ["$1,997", "$2,197", "$2,397"]) assert.ok(earlyPage.html.includes(amount), amount);
  for (const superseded of ["$2,297", "$2,497"]) assert.ok(!earlyPage.html.includes(superseded), superseded);
  for (const count of [4, 6, 8]) assert.match(earlyPage.html, new RegExp(`${count} monthly`));
  const regularPage = sales({ configured: true, installments: true, now: regular });
  assert.ok(!regularPage.html.includes("$1,997"));
  for (const superseded of ["$2,297", "$2,497"]) assert.ok(!regularPage.html.includes(superseded), superseded);
  assert.ok(regularPage.html.includes("$2,197")); assert.ok(regularPage.html.includes("$2,397"));
});

test("the real enrollment cutoff overrides otherwise configured sales availability", () => {
  const page = sales({ configured: true, installments: true, now: cutoff });
  assert.ok(page.html.includes("Enrollment for this cohort has closed."));
  assert.ok(!page.html.includes("Begin Enrollment"));
  assert.ok(!page.nodes.some(node => node.props.href === "/reiki-master-program/inquire"));
  assert.ok(page.nodes.some(node => node.props.href === "/reiki-master-program/questions"));
});

test("certificate-page sidebar advertises monthly plans only when their workflow is approved", () => {
  for (const now of [early, regular]) {
    const fullOnly = inquire({ configured: true, installments: false, now });
    assert.ok(!fullOnly.html.includes("Payment plan total"));
    assert.ok(!fullOnly.html.includes("Choose 4, 6 or 8 monthly payments"));
    assert.ok(fullOnly.html.includes(now === early ? "$1,997" : "$2,197"));
    assert.equal(fullOnly.nodes.find(node => node.type === CertificateForm).props.enabled, true);
    const withPlans = inquire({ configured: true, installments: true, now });
    assert.ok(withPlans.html.includes("$2,397"));
    assert.ok(withPlans.html.includes("Choose 4, 6 or 8 monthly payments"));
    if (now === early) assert.ok(withPlans.html.includes("$2,197"));
    for (const superseded of ["$2,297", "$2,497"]) assert.ok(!withPlans.html.includes(superseded), superseded);
  }
});

test("the certificate page closes at the real cutoff without displaying an upload form", () => {
  const page = inquire({ configured: true, installments: true, now: cutoff });
  assert.ok(page.html.includes("Enrollment for this cohort has closed."));
  assert.ok(!page.nodes.some(node => node.type === CertificateForm));
  assert.ok(page.nodes.some(node => node.props.href === "/reiki-master-program/questions"));
});

test("participation questions link opens the contact form rather than certificate enrollment", () => {
  const page = load("../src/app/reiki-master-program/participation/page.tsx", {
    "next/link": { default: Link },
    "@/components/page-shell": { PageShell },
    "@/components/reiki-master-class-calendar": { ReikiMasterClassCalendar: function Calendar() { return null; } },
    "@/lib/seo": { createPageMetadata: value => value },
    "@/lib/reiki-master-program": program,
    "@/lib/reiki-master-practice": load("../src/lib/reiki-master-practice.ts"),
  });
  const questionLink = elements(page.default()).find(node => node.type === Link && node.props.children === "Ask Kate a Question");
  assert.ok(questionLink);
  assert.equal(questionLink.props.href, "/reiki-master-program/questions");
});

test("actual tuition form defaults to paid in full and rejects stale hidden plan selection", () => {
  for (const phase of ["early_bird", "regular"]) {
    for (const selected of ["full", "plan-4", "plan-6", "plan-8"]) {
      const page = form({ phase, selected });
      assert.deepEqual(page.options.map(node => node.props.value), ["full"]);
      assert.equal(page.options[0].props.checked, true);
      assert.equal(page.quote, phase === "early_bird" ? 199700 : 219700);
      assert.equal(page.tree.props.action, "/api/reiki-master/checkout");
      // Choosing tuition alone cannot bypass the prepared-document and
      // electronic-access acknowledgments, even for paid-in-full checkout.
      assert.equal(page.submit.props.disabled, true);
      let prevented = false;
      page.tree.props.onSubmit({ preventDefault() { prevented = true; } });
      assert.equal(prevented, true);
      assert.ok(!page.html.includes('value="plan-'));
    }
  }
});

test("approved installment form preserves all four choices and exact six-payment totals", () => {
  for (const phase of ["early_bird", "regular"]) {
    const page = form({ phase, selected: "plan-6", installmentsAvailable: true });
    assert.deepEqual(page.options.map(node => node.props.value), ["full", "plan-4", "plan-6", "plan-8"]);
    assert.equal(page.options.find(node => node.props.checked).props.value, "plan-6");
    assert.equal(page.quote, phase === "early_bird" ? 219700 : 239700);
    const quote = enrollment.quoteReikiMasterTuitionForPhase("plan-6", phase);
    assert.equal(quote.paymentsCents.reduce((sum, amount) => sum + amount, 0), page.quote);
    assert.ok(page.html.includes(program.formatReikiMasterMoney(quote.paymentsCents.at(-1))));
    assert.equal(page.submit.props.disabled, true);
  }
});

test("explicit form preview can show proposed plans but has no live action or usable submit", () => {
  const page = form({ preview: true, installmentsAvailable: false, selected: "plan-6" });
  assert.deepEqual(page.options.map(node => node.props.value), ["full", "plan-4", "plan-6", "plan-8"]);
  assert.equal(page.tree.props.action, undefined);
  assert.equal(page.submit.props.disabled, true);
  let prevented = false;
  page.tree.props.onSubmit({ preventDefault() { prevented = true; } });
  assert.equal(prevented, true);
});

test("trusted enrollment route passes actual plan availability to the tuition form", async () => {
  for (const installmentsAvailable of [false, true]) {
    const page = load("../src/app/reiki-master-program/enroll/[token]/page.tsx", {
      ...availability({ configured: true, installments: installmentsAvailable }),
      "node:crypto": { randomUUID: () => "00000000-0000-4000-8000-000000000002" },
      "next/navigation": { notFound() { assert.fail("Trusted invitation must be available"); }, redirect() { assert.fail("Certificate-backed invitation must not redirect"); } },
      "next/cache": { unstable_noStore() {} },
      "@/components/page-shell": { PageShell },
      "@/components/reiki-master-enrollment-form": { ReikiMasterEnrollmentForm: EnrollmentForm },
      "@/components/turnstile-widget": { TurnstileWidget },
      "@/lib/reiki-master-admission": { isReikiMasterAdmissionApproved: () => true },
      "@/lib/reiki-master-admission-server": { loadReikiMasterInvitation: async () => ({
        email: "student@example.test", name: "Alex", admissionMethod: "certificate_self_enrollment",
        bridgeRequirement: "needs_bridge", alreadyEnrolled: false,
        certificateApplicationId: "00000000-0000-4000-8000-000000000003",
      }) },
    });
    const tree = await page.default({ params: Promise.resolve({ token: "A".repeat(43) }) });
    const child = elements(tree).find(node => node.type === EnrollmentForm);
    assert.equal(child.props.installmentsAvailable, installmentsAvailable);
    assert.equal(child.props.enabled, true);
  }
});
