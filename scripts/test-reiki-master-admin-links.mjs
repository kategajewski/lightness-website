import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import vm from "node:vm";
import test from "node:test";
import ts from "typescript";

function harness(options = {}) {
  const reviewId = randomUUID();
  const studentKey = randomUUID();
  let authCalls = 0;
  let issueCalls = 0;
  let queries = 0;
  const bridgeRequirement = options.qualified ? "already_qualified" : "needs_bridge";
  const review = { id: reviewId, student_key: studentKey, student_name: "Alex", student_email: "alex@example.test", decision: options.declined ? "declined" : "approved", bridge_requirement: bridgeRequirement };
  const dependencies = {
    "node:crypto": { randomUUID },
    "@/lib/env": { env: { siteUrl: "https://example.test" }, integrations: { supabase: options.configured !== false } },
    "@/lib/member-access": { getCurrentUserWithAccess: async () => { authCalls++; return { user: options.signedOut ? null : { email: options.student ? "student@example.test" : "kate@example.test" } }; } },
    "@/lib/site": { isAdminEmail: (email) => email === "kate@example.test" },
    "@/lib/reiki-master-admission": { isReikiMasterAdmissionApproved: () => options.closed !== true },
    "@/lib/reiki-master-local-test": { isReikiMasterLocalTestApproved: () => false, assertReikiMasterLocalTestRecipient(email) {
      if ((options.localActorRejected && email === "kate@example.test") || (options.localStudentRejected && email === review.student_email)) throw new Error("Synthetic local identity rejection");
    } },
    "@/lib/reiki-master-enrollment": { REIKI_MASTER_COHORT_ID: "synthetic-cohort" },
    "@/lib/reiki-master-interest": { REIKI_MASTER_INTEREST_TYPE: "reiki-master-mentorship" },
    "@/lib/reiki-master-messages": { createReikiMasterMessage: () => ({ subject: "Invitation", text: "Reviewed invitation text" }) },
    "@/lib/reiki-master-delivery": { REIKI_MASTER_MESSAGE_DELIVERY_APPROVED: false, sendReikiMasterInvitationEmail: () => { throw new Error("No message should be sent"); } },
    "@/lib/reiki-master-admission-server": {
      reviewReikiMasterApplicant: () => { throw new Error("Existing eligibility must not be changed"); },
      issueReikiMasterInvitation: async (value) => { assert.equal(value, reviewId); issueCalls++; return { token: "A".repeat(43), path: `/reiki-master-program/enroll/${"A".repeat(43)}`, expiresAt: "2027-01-18T22:00:00Z" }; },
      loadReikiMasterInvitation: async () => ({ reviewId, email: options.changedEmail ? "other@example.test" : review.student_email, name: review.student_name, bridgeRequirement, alreadyEnrolled: options.enrolled !== false }),
    },
    "@/lib/supabase/admin": { createSupabaseAdminClient: () => ({ from(table) {
      queries++;
      const query = { select() { return query; }, eq(key, value) {
        if (key === "cohort_id") assert.equal(value, "synthetic-cohort");
        if (key === "id") assert.equal(value, reviewId);
        if (key === "student_key") assert.equal(value, studentKey);
        return query;
      }, async maybeSingle() { return { data: table === "reiki_master_enrollment_reviews" ? review : options.enrolled === false ? null : { id: randomUUID() }, error: null }; } };
      return query;
    } }) },
  };
  const source = ts.transpileModule(fs.readFileSync(new URL("../src/app/admin/reiki-master/actions.ts", import.meta.url), "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  const context = { exports: {}, URL, require(name) { if (name === "@/lib/reiki-master-local-test" && !(name in dependencies)) return { isReikiMasterLocalTestApproved: () => false, getReikiMasterLocalTestContext: () => null, assertReikiMasterLocalTestRecipient: () => undefined }; assert.ok(name in dependencies, name); return dependencies[name]; } };
  vm.runInNewContext(source, context);
  return { async prepare() { const form = new FormData(); form.set("existingReviewId", reviewId); form.set("email", "untrusted@example.test"); return await context.exports.prepareExistingMasterLink({ status: "idle", message: "" }, form); }, stats: () => ({ authCalls, issueCalls, queries }) };
}

test("refreshing existing links stays approval gated and administrator only", async () => {
  for (const options of [{ closed: true }, { configured: false }, { signedOut: true }, { student: true }]) {
    const value = harness(options);
    assert.equal((await value.prepare()).status, "error");
    assert.equal(value.stats().issueCalls, 0);
    assert.equal(value.stats().queries, 0);
    if (options.closed || options.configured === false) assert.equal(value.stats().authCalls, 0);
  }
});

test("local test link preparation bounds both administrator and stored student before mutations", async () => {
  const actor = harness({ localActorRejected: true });
  assert.equal((await actor.prepare()).status, "error");
  assert.equal(actor.stats().queries, 0);
  assert.equal(actor.stats().issueCalls, 0);
  const student = harness({ localStudentRejected: true });
  assert.equal((await student.prepare()).status, "error");
  assert.equal(student.stats().queries, 1);
  assert.equal(student.stats().issueCalls, 0);
});

test("enrolled Bridge students receive only a reviewed Bridge path without eligibility edits or email", async () => {
  const value = harness();
  const result = await value.prepare();
  assert.equal(result.status, "ready");
  assert.equal(result.kind, "bridge");
  assert.match(result.path, /^\/reiki-master-program\/bridge\/A{43}$/);
  assert.match(result.text, /Master Program enrollment is already recorded/);
  assert.match(result.text, /Bridge Training is optional and is not required for Master Program enrollment or certification/);
  assert.match(result.text, /If you choose the Bridge Training/);
  assert.doesNotMatch(result.text, /Please complete the required preparation/);
  assert.match(result.text, /https:\/\/example.test\/reiki-master-program\/bridge\//);
  assert.doesNotMatch(result.text, /untrusted@example/);
  assert.equal(value.stats().issueCalls, 1);
});

test("unenrolled students retain enrollment links while qualified enrolled students need no new invitation", async () => {
  const unenrolled = harness({ enrolled: false });
  assert.equal((await unenrolled.prepare()).kind, "enrollment");
  const exempt = harness({ qualified: true });
  const result = await exempt.prepare();
  assert.equal(result.status, "ready");
  assert.equal(result.path, undefined);
  assert.equal(exempt.stats().issueCalls, 0);
});

test("unapproved or mismatched stored identities cannot produce a personal link", async () => {
  const declined = harness({ declined: true });
  assert.equal((await declined.prepare()).status, "error");
  assert.equal(declined.stats().issueCalls, 0);
  const mismatch = harness({ changedEmail: true });
  const result = await mismatch.prepare();
  assert.equal(result.status, "error");
  assert.equal(result.path, undefined);
});
