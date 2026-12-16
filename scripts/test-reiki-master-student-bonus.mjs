import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import test from "node:test";
import ts from "typescript";

const source = ts.transpileModule(fs.readFileSync(new URL("../src/lib/reiki-master-student-bonus-server.ts", import.meta.url), "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const cohort = "reiki-rising-master-2027-founding";
const active = [{ offer_slug: "reiki-master-mentorship", access_status: "active" }];
const ownRow = { cohort_id: cohort, student_email: "student@example.test", bonus_kind: "group_bridge", manual_review_required: false };

function harness(options = {}) {
  const calls = [];
  const dependencies = {
    "server-only": {},
    "@/lib/env": { integrations: { supabase: options.configured !== false } },
    "@/lib/reiki-master-enrollment": { REIKI_MASTER_COHORT_ID: cohort },
    "@/lib/member-access": {
      async getCurrentUserWithAccess() {
        calls.push(["auth"]);
        if (options.authError) throw new Error("Synthetic auth failure");
        return { user: options.user === undefined ? { email: "  STUDENT@EXAMPLE.TEST  " } : options.user, accessRows: options.accessRows ?? active };
      },
      hasActiveAccess: (rows, slug) => rows.some(row => row.offer_slug === slug && row.access_status === "active"),
    },
    "@/lib/reiki-master-local-test": { assertReikiMasterLocalTestRecipient(email) {
      calls.push(["recipient", email]);
      if (options.recipientError) throw new Error("Outside controlled local recipients");
    } },
    "@/lib/supabase/admin": { createSupabaseAdminClient() {
      calls.push(["admin"]);
      if (options.adminError) throw new Error("Synthetic connection failure");
      const query = {
        select(fields) { calls.push(["select", fields]); return query; },
        eq(column, value) { calls.push(["eq", column, value]); return query; },
        async maybeSingle() {
          calls.push(["read"]);
          if (options.queryError) throw new Error("Synthetic read failure");
          return { data: options.row === undefined ? ownRow : options.row, error: options.storageError ? { message: "Synthetic storage failure" } : null };
        },
      };
      return { from(table) { calls.push(["from", table]); return query; } };
    } },
  };
  const scope = { exports: {}, require(name) { assert.ok(Object.hasOwn(dependencies, name), `Unexpected bonus dependency ${name}`); return dependencies[name]; } };
  vm.runInNewContext(source, scope);
  return { calls, load: scope.exports.loadReikiMasterStudentBonus };
}

test("unconfigured bonus storage never initializes auth or an admin client", async () => {
  const h = harness({ configured: false });
  assert.equal(await h.load(), null);
  assert.deepEqual(h.calls, []);
});

test("missing identity, another course or inactive Master access cannot read a bonus", async () => {
  for (const options of [
    { user: null }, { user: {} }, { user: { email: "invalid" } },
    { accessRows: [] },
    { accessRows: [{ offer_slug: "reiki-master-bridge", access_status: "active" }] },
    { accessRows: [{ offer_slug: "reiki-rising-fall-2026", access_status: "active" }] },
    { accessRows: [{ offer_slug: "reiki-master-mentorship", access_status: "inactive" }] },
  ]) {
    const h = harness(options);
    assert.equal(await h.load(), null);
    assert.ok(!h.calls.some(([name]) => name === "admin"));
  }
});

test("a bonus read uses only the canonical authenticated email and exact cohort without allocating or exposing identifiers", async () => {
  const h = harness();
  assert.equal(await h.load(), "group_bridge");
  assert.deepEqual(h.calls, [
    ["auth"], ["recipient", "student@example.test"], ["admin"], ["from", "reiki_master_enrollments"],
    ["select", "cohort_id,student_email,bonus_kind,manual_review_required"],
    ["eq", "cohort_id", cohort], ["eq", "student_email", "student@example.test"], ["eq", "manual_review_required", false], ["read"],
  ]);
});

test("the saved private-session bonus is returned without inferring a first-three allocation", async () => {
  const h = harness({ row: { ...ownRow, bonus_kind: "private_30_minutes" } });
  assert.equal(await h.load(), "private_30_minutes");
});

test("no record, none, unknown, foreign or unresolved rows never become a bonus claim", async () => {
  for (const row of [null, { ...ownRow, bonus_kind: "none" }, { ...ownRow, bonus_kind: "first_three" }, { ...ownRow, student_email: "other@example.test" }, { ...ownRow, cohort_id: "another-cohort" }, { ...ownRow, manual_review_required: true }]) {
    const h = harness({ row });
    assert.equal(await h.load(), null);
  }
});

test("auth, connection and storage errors omit the bonus without blocking the student home", async () => {
  for (const options of [{ authError: true }, { adminError: true }, { queryError: true }, { storageError: true }]) {
    assert.equal(await harness(options).load(), null);
  }
});

test("controlled local-recipient rejection stops before the enrollment client is created", async () => {
  const h = harness({ recipientError: true });
  assert.equal(await h.load(), null);
  assert.deepEqual(h.calls, [["auth"], ["recipient", "student@example.test"]]);
});
