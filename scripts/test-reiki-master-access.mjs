import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { createRequire } from "node:module";
import { test } from "node:test";
import * as jsxRuntime from "react/jsx-runtime";
import ts from "typescript";

function load(path, dependencies, globals = {}) {
  const js = ts.transpileModule(
    fs.readFileSync(new URL(path, import.meta.url), "utf8"),
    {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2020,
        jsx: ts.JsxEmit.ReactJSX,
      },
    },
  ).outputText;
  const context = {
    ...globals,
    exports: {},
    require: (name) => {
      if (name === "react/jsx-runtime") return jsxRuntime;
    if (name === "@/components/portal-redesign.module.css") return { default: new Proxy({}, { get: (_target, key) => String(key) }) };
      assert.ok(name in dependencies, `Unexpected dependency: ${name}`);
      return dependencies[name];
    },
  };
  vm.runInNewContext(js, context);
  return context.exports;
}

function redirect(path) {
  throw Object.assign(new Error("Redirect"), { path });
}

function hasActiveAccess(rows, slug) {
  return rows.some(
    (row) => row.offer_slug === slug && row.access_status === "active",
  );
}

const entitlement = (slug, status = "active") => ({
  offer_slug: slug,
  access_status: status,
  created_at: "2026-11-30T00:00:00.000Z",
});

const curriculumData = load("../src/lib/reiki-master-curriculum.ts", {});
const programData = load("../src/lib/reiki-master-program.ts", {});
const practiceData = load("../src/lib/reiki-master-practice.ts", {});
const brandMotif = load("../src/components/brand-motif.tsx", {});
const studentHome = load("../src/components/reiki-master-student-home.tsx", {
  "@/components/reiki-master-class-calendar": { ReikiMasterClassCalendar: function ReikiMasterClassCalendar() {} },
  "next/link": { default: function Link() {} },
  "@/components/page-shell": { PageShell: function PageShell() {} },
  "@/lib/reiki-master-curriculum": curriculumData,
  "@/lib/reiki-master-practice": practiceData,
});

function pageDependencies(user, accessRows) {
  return {
    "next/link": { default: function Link() {} },
    "next/navigation": { redirect },
    "@/components/page-shell": { PageShell: function PageShell() {} },
    "@/lib/env": { integrations: { supabase: true } },
    "@/components/reiki-master-student-home": studentHome,
    "@/lib/reiki-master-curriculum": curriculumData,
    "@/lib/reiki-master-program": programData,
    "@/lib/reiki-master-practice": practiceData,
    "@/lib/reiki-master-student-bonus-server": { loadReikiMasterStudentBonus: async () => null },
    "@/lib/member-access": {
      getCurrentUserWithAccess: async () => ({ user, accessRows }),
      hasActiveAccess,
      canAccessReikiRisingFall2026: (_email, rows) =>
        hasActiveAccess(rows, "reiki-rising-fall-2026"),
    },
  };
}

function descendantElements(element) {
  if (Array.isArray(element)) return element.flatMap(descendantElements);
  if (!element || typeof element !== "object" || !element.props) return [];
  return [element, ...descendantElements(element.props.children)];
}

function descendantText(element) {
  if (typeof element === "string" || typeof element === "number") return String(element);
  if (Array.isArray(element)) return element.map(descendantText).join(" ");
  return element?.props ? descendantText(element.props.children) : "";
}

test("public overview does not load the private syllabus or expose practice assignments", () => {
  const page = load("../src/app/reiki-master-program/page.tsx", {
    "@/components/brand-motif": brandMotif,
    "next/image": { default: function Image() {} },
    "next/link": { default: function Link() {} },
    "@/lib/seo": { createPageMetadata: (value) => value },
    "@/lib/reiki-master-program": { ...programData, getReikiMasterEnrollmentWindow: () => "early_bird" },
    "@/lib/reiki-master-self-service-server": { isReikiMasterSelfServiceConfigured: () => false },
    "@/lib/reiki-master-payment-care": { isReikiMasterPaymentCareApproved: () => false },
    "./page.module.css": { default: new Proxy({}, { get: (_target, key) => String(key) }) },
  });
  const result = page.default();
  const elements = descendantElements(result);
  const journey = elements.find((element) => element.props.id === "journey");
  assert.ok(journey);
  assert.equal(descendantElements(journey).filter((element) => element.type === "article").length, 6);
  assert.equal(descendantElements(journey).filter((element) => element.type === "details").length, 0);
  const text = descendantText(result);
  for (const week of curriculumData.reikiMasterCurriculum) {
    for (const assignment of week.assignment) assert.ok(!text.includes(assignment), `Public copy exposed an assignment from week ${week.number}`);
  }
  assert.ok(text.includes("January 28, 2027"));
  assert.ok(!text.includes("February 8, 2027"));
});

test("master portal redirects safely before auth when Supabase is unconfigured", async () => {
  const dependencies = pageDependencies(null, []);
  const page = load("../src/app/library/reiki-master-program/page.tsx", {
    ...dependencies,
    "@/lib/env": { integrations: { supabase: false } },
    "@/lib/member-access": {
      ...dependencies["@/lib/member-access"],
      getCurrentUserWithAccess: () => {
        assert.fail("Unconfigured portal must not construct a Supabase client");
      },
    },
  });
  await assert.rejects(page.default(), (error) => error.path === "/reiki-master-program#enrollment");
});

test("master portal sends signed-out visitors to login", async () => {
  const page = load(
    "../src/app/library/reiki-master-program/page.tsx",
    pageDependencies(null, []),
  );
  await assert.rejects(page.default(), (error) =>
    error.path?.startsWith("/login?"),
  );
});

for (const [label, rows] of [
  ["no entitlement", []],
  ["Fall 2026 entitlement", [entitlement("reiki-rising-fall-2026")]],
  ["Spring entitlement", [entitlement("reiki-rising")]],
  ["inactive master entitlement", [entitlement("reiki-master-mentorship", "inactive")]],
]) {
  test(`master portal denies ${label}`, async () => {
    const page = load(
      "../src/app/library/reiki-master-program/page.tsx",
      pageDependencies({ email: "student@example.com" }, rows),
    );
    await assert.rejects(page.default(), (error) => error.path === "/account");
  });
}

test("master portal renders only for its exact active entitlement and stays out of search", async () => {
  const page = load(
    "../src/app/library/reiki-master-program/page.tsx",
    pageDependencies(
      { email: "student@example.com" },
      [entitlement("reiki-master-mentorship")],
    ),
  );
  const sharedHomeElement = await page.default();
  assert.equal(sharedHomeElement.type, studentHome.ReikiMasterStudentHome);
  const result = sharedHomeElement.type(sharedHomeElement.props);
  assert.ok(result.props.children);
  assert.equal(page.metadata.robots.index, false);
  assert.equal(page.metadata.robots.follow, false);
  const links = descendantElements(result).filter((element) => element.props.href);
  assert.ok(links.some((element) => element.props.href === "/account"));
  const elements = descendantElements(result);
  assert.equal(elements.filter((element) => element.type === "details").length, 18);
  const text = descendantText(result);
  for (const week of curriculumData.reikiMasterCurriculum) {
    assert.ok(text.includes(week.title));
    for (const assignment of week.assignment) assert.ok(text.includes(assignment));
  }
  for (const bonus of curriculumData.reikiMasterBonusLibrary) assert.ok(text.includes(bonus.title));
});

test("master portal loads a saved bonus only after its existing authentication and access checks", async () => {
  for (const [user, rows] of [[null, []], [{ email: "student@example.com" }, []], [{ email: "student@example.com" }, [entitlement("reiki-master-bridge")]], [{ email: "student@example.com" }, [entitlement("reiki-master-mentorship", "inactive")]]]) {
    const page = load("../src/app/library/reiki-master-program/page.tsx", {
      ...pageDependencies(user, rows),
      "@/lib/reiki-master-student-bonus-server": { loadReikiMasterStudentBonus: () => assert.fail("Denied visitors must not query enrollment bonuses") },
    });
    await assert.rejects(page.default(), (error) => error.path?.startsWith("/login?") || error.path === "/account");
  }
  let reads = 0;
  const page = load("../src/app/library/reiki-master-program/page.tsx", {
    ...pageDependencies({ email: "student@example.com" }, [entitlement("reiki-master-mentorship")]),
    "@/lib/reiki-master-student-bonus-server": { loadReikiMasterStudentBonus: async () => { reads++; return "group_bridge"; } },
  });
  const result = await page.default();
  assert.equal(reads, 1);
  assert.equal(result.props.enrollmentBonus, "group_bridge");
});

test("private bonus cards preserve their actual entitlement and static previews make no bonus claim", () => {
  const group = descendantText(studentHome.ReikiMasterStudentHome({ enrollmentBonus: "group_bridge" }));
  assert.match(group, /complimentary live group/);
  assert.match(group, /Bridge is optional/);
  assert.match(group, /does not include private Bridge Training or automatically convert to recorded training/);
  assert.ok(!group.includes("additional private 30-minute"));
  const privateSession = descendantText(studentHome.ReikiMasterStudentHome({ enrollmentBonus: "private_30_minutes" }));
  assert.match(privateSession, /additional private 30-minute Reiki or coaching/);
  assert.match(privateSession, /separate from your included 45-minute/);
  assert.match(privateSession, /Booking instructions will be shared here when appointments open/);
  assert.ok(!privateSession.includes("complimentary live group"));
  for (const value of [undefined, null, "none", "unrecognized"]) {
    const text = descendantText(studentHome.ReikiMasterStudentHome({ enrollmentBonus: value }));
    assert.ok(!text.includes("Your enrollment bonus."));
    assert.ok(!text.includes("Your confirmed founding enrollment bonus"));
  }
});

test("account exposes the master portal card only for exact active master access", async () => {
  for (const rows of [
    [],
    [entitlement("reiki-rising-fall-2026")],
    [entitlement("reiki-master-mentorship", "inactive")],
    [entitlement("reiki-master-mentorship")],
  ]) {
    const page = load("../src/app/account/page.tsx", {
      ...pageDependencies({ email: "student@example.com" }, rows),
      "@/app/login/actions": { signOutAction: () => {} },
      "@/lib/site": { isAdminEmail: () => false },
    });
    const elements = descendantElements(await page.default());
    const hasMasterLink = elements.some(
      (element) => element.props.href === "/library/reiki-master-program",
    );
    assert.equal(
      hasMasterLink,
      hasActiveAccess(rows, "reiki-master-mentorship"),
    );
  }
});

test("crafted master success URLs never confirm payment or invoke fulfillment", async () => {
  const forbidden = () => {
    assert.fail("Staged master success URLs must not confirm or fulfill purchases");
  };
  const page = load("../src/app/checkout/success/page.tsx", {
    "next/link": { default: function Link() {} },
    "next/navigation": { redirect },
    "@/lib/checkout-confirmation": {
      processCheckoutSessionConfirmation: forbidden,
    },
    "@/lib/events": { getEventBySlug: forbidden },
    "@/lib/offers": { getOfferBySlug: forbidden },
    "@/lib/site": { site: {} },
  });

  for (const slug of ["reiki-master-mentorship", "reiki-master-program"]) for (const sessionId of [undefined, "crafted-session"]) {
    await assert.rejects(
      page.default({
        searchParams: Promise.resolve({
          slug,
          session_id: sessionId,
        }),
      }),
      (error) =>
        error.path === "/reiki-master-program?enrollment=closed#enrollment",
    );
  }
});


test("old Master page and library addresses redirect to the program routes", async () => {
  const preflight = createRequire(import.meta.url)("./reiki-master-release-preflight.js");
  const config = load("../next.config.ts", {
    "./scripts/reiki-master-release-preflight.js": preflight,
  }, { process: { env: {} } }).default;
  const aliases = await config.redirects();
  for (const [source,destination] of [["/reiki-master-mentorship/:path*","/reiki-master-program/:path*"],["/library/reiki-master-mentorship/:path*","/library/reiki-master-program/:path*"]]) {
    const rule = aliases.find(row => row.source === source);
    assert.equal(rule?.destination, destination);
    assert.equal(rule?.permanent, true);
  }
});


test("legacy owner invitations require a certificate before the actual payment form while recorded statuses remain accessible", async () => {
  const Form = function ReikiMasterEnrollmentForm() {};
  const base = { reviewId: "11111111-1111-4111-8111-111111111111", email: "student@example.test", bridgeRequirement: "needs_bridge", admissionMethod: "owner_review", alreadyEnrolled: false };
  function invitedPage(invitation, window = "early_bird") {
    return load("../src/app/reiki-master-program/enroll/[token]/page.tsx", {
      "node:crypto": { randomUUID: () => "22222222-2222-4222-8222-222222222222" },
      "next/navigation": { redirect, notFound() { throw new Error("not-found"); } },
      "next/cache": { unstable_noStore() {} },
      "@/components/page-shell": { PageShell: function PageShell() {} },
      "@/components/reiki-master-enrollment-form": { ReikiMasterEnrollmentForm: Form },
      "@/components/turnstile-widget": { TurnstileWidget: function TurnstileWidget() {} },
      "@/lib/reiki-master-admission-server": { loadReikiMasterInvitation: async () => invitation },
      "@/lib/reiki-master-admission": { isReikiMasterAdmissionApproved: () => true },
      "@/lib/reiki-master-program": { getReikiMasterEnrollmentWindow: () => window },
      "@/lib/reiki-master-payment-care": { isReikiMasterPaymentCareApproved: () => false },
    });
  }
  const params = { params: Promise.resolve({ token: "A".repeat(43) }) };
  await assert.rejects(invitedPage(base).default(params), error => error.path === "/reiki-master-program/inquire");
  for (const [invitation, window] of [[{ ...base, alreadyEnrolled: true }, "early_bird"], [base, "closed"]]) {
    const result = await invitedPage(invitation, window).default(params);
    assert.ok(!descendantElements(result).some(element => element.type === Form));
  }
  const result = await invitedPage({ ...base, certificateApplicationId: "33333333-3333-4333-8333-333333333333" }).default(params);
  assert.ok(descendantElements(result).some(element => element.type === Form));
});
