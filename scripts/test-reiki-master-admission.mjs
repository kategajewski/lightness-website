import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import * as crypto from "node:crypto";
import test from "node:test";
import ts from "typescript";

function load(file, dependencies = {}) {
  const compiled = ts.transpileModule(fs.readFileSync(new URL(file, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const context = { exports: {}, require: (name) => {
    if (name === "@/lib/reiki-master-local-test" && !(name in dependencies)) return { isReikiMasterLocalTestApproved: () => false, getReikiMasterLocalTestContext: () => null, assertReikiMasterLocalTestRecipient: () => undefined }; assert.ok(name in dependencies, `Unexpected dependency ${name}`);
    return dependencies[name];
  } };
  vm.runInNewContext(compiled, context);
  return context.exports;
}
const program = load("../src/lib/reiki-master-program.ts");
const enrollment = load("../src/lib/reiki-master-enrollment.ts", { "@/lib/reiki-master-program": program });
const admission = load("../src/lib/reiki-master-admission.ts", { "@/lib/reiki-master-enrollment": enrollment });
const terms = load("../src/lib/reiki-master-enrollment-terms.ts");
const server = load("../src/lib/reiki-master-admission-server.ts", {
  "server-only": {}, "node:crypto": crypto,
  "@/lib/env": { integrations: { supabase: false } },
  "@/lib/member-access": { getCurrentUserWithAccess: () => { throw new Error("Unexpected auth call"); } },
  "@/lib/site": { isAdminEmail: () => false },
  "@/lib/supabase/admin": { createSupabaseAdminClient: () => { throw new Error("Unexpected production storage call"); } },
  "@/lib/reiki-master-enrollment-terms": terms,
  "@/lib/reiki-master-enrollment": enrollment,
  "@/lib/reiki-master-program": program,
  "@/lib/reiki-master-admission": admission,
});
const token = crypto.randomBytes(32).toString("base64url");
const reviewId = crypto.randomUUID();
const acknowledgments = Object.fromEntries(admission.reikiMasterAcknowledgmentKeys.map((key) => [key, true]));
const invitationRow = { certificate_application_id: crypto.randomUUID(), review_id: reviewId, student_email: "student@example.test", student_name: "Student", bridge_requirement: "needs_bridge", expires_at: "2027-01-01T00:00:00Z", decision: "approved", already_enrolled: false };

function harness(approved = true, administrator = async () => "kate@example.test", lookupRow = invitationRow) {
  const calls = [];
  const service = server.createReikiMasterAdmissionService({
    approved: () => approved, administrator, now: () => new Date("2026-12-02T12:00:00Z"),
    async rpc(name, input) {
      calls.push({ name, input });
      if (name === "lookup_reiki_master_invitation") return lookupRow;
      if (name === "issue_reiki_master_invitation") return { expires_at: input.expires_at };
      return { ...input, hold_id: crypto.randomUUID(), status: "reserved" };
    },
  });
  return { service, calls };
}
function input(overrides = {}) {
  return { agreementAddress: { line1: "123 Example Road", line2: "", city: "Patchogue", region: "NY", postalCode: "11772", country: "United States" }, agreementDraftId: "55555555-5555-4555-8555-555555555555", selectedAgreementHash: "b".repeat(64), electronicDeliveryConsent: true, agreementPdfAccessConfirmed: true, token, paymentOption: "plan-6", agreementVersion: terms.reikiMasterEnrollmentTerms.version,
    agreementFullName: "Student Example", quotedPricePhase: "early_bird", quotedTotalCents: 219700, acknowledgments, stripeLivemode: false, ...overrides };
}

test("approved admission still rejects an unconfigured store and injected closed workflow", async () => {
  assert.equal(admission.isReikiMasterAdmissionApproved(), true);
  assert.ok(Object.values(admission.REIKI_MASTER_ADMISSION_REVIEW).every((value) => value === true));
  await assert.rejects(server.loadReikiMasterInvitation(token), /storage is unavailable/);
  await assert.rejects(server.issueReikiMasterInvitation(reviewId), /administration is unavailable/);
  const h = harness(false, async () => { throw new Error("Unexpected admin lookup"); });
  await assert.rejects(h.service.createReikiMasterCheckoutHold(input()), /pending review/);
  assert.equal(h.calls.length, 0);
});

test("review and invitation issue require a trusted authenticated administrator", async () => {
  const h = harness(true, async () => { throw new Error("Admin required"); });
  await assert.rejects(h.service.reviewReikiMasterApplicant({ email: "student@example.test", studentKey: crypto.randomUUID(), bridgeRequirement: "needs_bridge", decision: "approved" }), /Admin required/);
  await assert.rejects(h.service.issueReikiMasterInvitation(reviewId), /Admin required/);
  assert.equal(h.calls.length, 0);
});

test("invitation issue returns a high-entropy token once and stores only its digest", async () => {
  const h = harness(); const result = await h.service.issueReikiMasterInvitation(reviewId);
  assert.match(result.token, /^[A-Za-z0-9_-]{43}$/);
  assert.match(h.calls[0].input.token_hash, /^[a-f0-9]{64}$/);
  assert.equal(h.calls[0].input.token_hash, crypto.createHash("sha256").update(result.token).digest("hex"));
  assert.ok(!JSON.stringify(h.calls).includes(result.token));
  assert.equal(result.path, `/reiki-master-program/enroll/${result.token}`);
});

test("invitation lookup bounds input and derives eligibility from the stored review", async () => {
  const h = harness();
  for (const value of ["", "short", "x".repeat(10000), "<script>"]) assert.equal(await h.service.loadReikiMasterInvitation(value), null);
  assert.equal(h.calls.length, 0);
  const result = await h.service.loadReikiMasterInvitation(token);
  assert.equal(result.reviewId, reviewId);
  assert.equal(result.bridgeRequirement, "needs_bridge");
  assert.equal(result.admissionMethod, "owner_review");
  assert.ok(!JSON.stringify(h.calls).includes(token));
});

test("checkout requires every explicit acknowledgment, current terms and a bounded full name", async () => {
  for (const overrides of [
    { acknowledgments: { ...acknowledgments, refunds: "true" } },
    { acknowledgments: { ...acknowledgments, attendance_certification: false } },
    { agreementVersion: "stale" }, { agreementFullName: " " }, { agreementFullName: "x".repeat(161) },
    { quotedPricePhase: "closed" }, { quotedTotalCents: 0 },
  ]) {
    const h = harness(); await assert.rejects(h.service.createReikiMasterCheckoutHold(input(overrides)));
    assert.ok(h.calls.every((call) => call.name === "lookup_reiki_master_invitation"));
  }
});

test("hold quotes and agreement evidence are derived on the server", async () => {
  const h = harness(); await h.service.createReikiMasterCheckoutHold(input({ amount: 1, total: 1 }));
  const call = h.calls.find((item) => item.name === "create_reiki_master_checkout_hold");
  assert.equal(call.input.total_tuition_cents, 219700);
  assert.equal(call.input.initial_paid_cents, 36617);
  assert.equal(call.input.review_id, reviewId);
  assert.equal(call.input.agreement_full_name, "Student Example");
  assert.equal(call.input.ack_price_phase, "early_bird"); assert.equal(call.input.ack_total_cents, 219700);
  assert.equal(call.input.agreement_hash, crypto.createHash("sha256").update(call.input.agreement_document, "utf8").digest("hex"));
  assert.equal(call.input.agreement_document, JSON.stringify(terms.reikiMasterEnrollmentTerms));
  assert.ok(!JSON.stringify(call).includes(token));
});

test("reviewed applicant identities are normalized and cannot be replaced by a client paid assertion", async () => {
  const h = harness(); const studentKey = crypto.randomUUID();
  await h.service.reviewReikiMasterApplicant({ email: " Student@Example.Test ", studentKey, name: " Student ", bridgeRequirement: "already_qualified", decision: "approved" });
  assert.equal(h.calls[0].input.student_email, "student@example.test");
  assert.equal(h.calls[0].input.student_key, studentKey);
  assert.equal(h.calls[0].input.reviewed_by, "kate@example.test");
  assert.ok(!("paid" in h.calls[0].input));
});


test("certificate self-enrollment is derived from retained server evidence and never a browser route assertion", async () => {
  const applicationId = crypto.randomUUID();
  const row = { ...invitationRow, admission_method: "certificate_self_enrollment", certificate_application_id: applicationId };
  const h = harness(true, undefined, row);
  const invitation = await h.service.loadReikiMasterInvitation(token);
  assert.equal(invitation.admissionMethod, "certificate_self_enrollment");
  assert.equal(invitation.certificateApplicationId, applicationId);
  await h.service.createReikiMasterCheckoutHold(input({ admissionMethod: "owner_review", certificateApplicationId: "forged" }));
  const hold = h.calls.find(call => call.name === "create_reiki_master_checkout_hold");
  assert.equal(hold.input.review_id, row.review_id);
  assert.ok(!Object.hasOwn(hold.input, "admission_method"));
  assert.ok(!Object.hasOwn(hold.input, "certificate_application_id"));
  for (const bad of [
    { ...row, certificate_application_id: undefined },
    { ...row, certificate_application_id: "not-an-application" },
    { ...row, admission_method: "browser_approved" },
  ]) {
    const rejected = harness(true, undefined, bad);
    assert.equal(await rejected.service.loadReikiMasterInvitation(token), null);
    await assert.rejects(rejected.service.createReikiMasterCheckoutHold(input()), /approved enrollment invitation/);
    assert.ok(rejected.calls.every(call => call.name === "lookup_reiki_master_invitation"));
  }
});


test("owner-reviewed invitations without a certificate remain readable but cannot reserve or charge", async () => {
  const h = harness(true, undefined, { ...invitationRow, admission_method: "owner_review", certificate_application_id: undefined });
  const invitation = await h.service.loadReikiMasterInvitation(token);
  assert.equal(invitation.admissionMethod, "owner_review");
  assert.equal(invitation.certificateApplicationId, undefined);
  await assert.rejects(h.service.createReikiMasterCheckoutHold(input()), /Upload your Reiki II certificate/);
  assert.ok(h.calls.every(call => call.name === "lookup_reiki_master_invitation"));
});
