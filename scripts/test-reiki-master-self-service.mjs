import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import * as crypto from "node:crypto";
import test from "node:test";
import ts from "typescript";

function load(file, dependencies = {}, globals = {}) {
  const code = ts.transpileModule(fs.readFileSync(new URL(file, import.meta.url), "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const context = { exports: {}, URL, FormData, Response, TextDecoder, Uint8Array, process: { env: {} }, ...globals, require(name) { if (name === "server-only") return {}; if (name === "node:crypto") return crypto; if (name === "@/lib/reiki-master-local-test" && !(name in dependencies)) return { isReikiMasterLocalTestApproved: () => false, getReikiMasterLocalTestContext: () => null, assertReikiMasterLocalTestRecipient: () => undefined }; assert.ok(name in dependencies, name); return dependencies[name]; } };
  vm.runInNewContext(code, context); return context.exports;
}
const program = load("../src/lib/reiki-master-program.ts");
const pure = load("../src/lib/reiki-master-self-service.ts", { "@/lib/reiki-master-admission": { isReikiMasterAdmissionApproved: () => false }, "@/lib/reiki-master-program": program });
const server = load("../src/lib/reiki-master-self-service-server.ts", {
  "@/lib/env": { integrations: {} }, "@/lib/supabase/admin": { createSupabaseAdminClient() { assert.fail("production storage reached"); } },
  "@/lib/reiki-master-enrollment": { REIKI_MASTER_COHORT_ID: "reiki-rising-master-2027-founding" }, "@/lib/reiki-master-program": program,
  "@/lib/reiki-master-admission-server": { hashReikiMasterInvitationToken: token => crypto.createHash("sha256").update(token).digest("hex") },
  "@/lib/reiki-master-self-service": pure,
});
const pdf = Buffer.from("%PDF-1.7\nSynthetic certificate for tests only\n%%EOF");
function form(overrides = {}) {
  const value = new FormData();
  for (const [key, entry] of Object.entries({ applicationRequestId: crypto.randomUUID(), fullName: "Alex Example", email: " ALEX@example.test ", reikiLevel: "reiki_2", teacherLineage: "Synthetic Usui teacher", reiki2CompletedDate: "2026-07-28", holyFirePlacements: "not_received", contactConsent: "yes", certificateAcknowledgment: "yes", ...overrides })) if (entry !== undefined) value.set(key, entry);
  value.set("certificate", new File([pdf], "../../untrusted-name.pdf", { type: "application/pdf" })); return value;
}
function harness(overrides = {}) {
  const calls = { uploaded: [], submitted: [], removed: [], history: [] };
  const process = server.createReikiMasterSelfServiceProcessor({
    approved: () => true, now: () => new Date("2026-12-03T12:00:00Z"), invitationToken: id => server.deriveReikiMasterSelfServiceToken(id, "synthetic-test-secret-with-at-least-32-characters"),
    isReikiRisingStudent: async email => { calls.history.push(email); return false; },
    upload: async input => { calls.uploaded.push(input); return { path: input.key }; },
    submit: async input => { calls.submitted.push(input); return { application_id: input.application_id, review_id: crypto.randomUUID(), admission_method: "certificate_self_enrollment", invitation_expires_at: input.invitation_expires_at, certificate_storage_key: input.certificate_storage_key }; },
    removeUnusedUpload: async key => { calls.removed.push(key); }, ...overrides,
  });
  return { calls, process };
}

test("a disabled admission dependency stops the certificate workflow before parsing or storage", async () => {
  assert.equal(pure.isReikiMasterSelfServiceApproved(), false); assert.equal(server.isReikiMasterSelfServiceConfigured(), false);
  const h = harness({ approved: () => false }); await assert.rejects(h.process({ get() { assert.fail("parsed closed form"); } }), error => error.issue === "application_unavailable");
  assert.equal(h.calls.uploaded.length, 0); assert.equal(h.calls.submitted.length, 0);
});
test("six calendar months uses the program start date and recent graduates need trusted own-course records", async () => {
  assert.equal(pure.getReikiMasterReikiIICutoffDate(), "2026-07-28");
  for (const date of ["2026-07-27", "2026-07-28"]) { const h = harness(); await h.process(form({ reiki2CompletedDate: date })); assert.equal(h.calls.history.length, 0); }
  const h = harness(); await assert.rejects(h.process(form({ reiki2CompletedDate: "2026-07-29", reikiRisingStudent: "yes" })), error => error.issue === "eligibility_review");
  assert.equal(h.calls.history[0], "alex@example.test"); assert.equal(h.calls.uploaded.length, 0);
  const allowed = harness({ isReikiRisingStudent: async email => email === "alex@example.test" }); await allowed.process(form({ reiki2CompletedDate: "2026-11-01" })); assert.equal(allowed.calls.submitted.length, 1);
  const missingCertificate = form({ reiki2CompletedDate: "2026-11-01" }); missingCertificate.delete("certificate");
  const ownStudent = harness({ isReikiRisingStudent: async () => true }); await assert.rejects(ownStudent.process(missingCertificate), error => error.issue === "certificate_required"); assert.equal(ownStudent.calls.uploaded.length, 0); assert.equal(ownStudent.calls.submitted.length, 0);
});
test("missing certificate, forged media, oversized data and missing attestations stop before upload", async () => {
  for (const change of [value => value.delete("certificate"), value => value.set("certificate", "not-a-file"), value => value.set("certificate", new File(["<script>private</script>"], "certificate.pdf", { type: "application/pdf" })), value => value.set("certificate", new File([new Uint8Array(3 * 1024 * 1024 + 1)], "large.pdf", { type: "application/pdf" })), value => value.delete("certificateAcknowledgment"), value => value.set("reiki2CompletedDate", "2026-02-31")]) {
    const value = form(); change(value); const h = harness(); await assert.rejects(h.process(value)); assert.equal(h.calls.uploaded.length, 0); assert.equal(h.calls.submitted.length, 0);
  }
  assert.throws(() => pure.inspectReikiMasterCertificate(pdf, "image/png"));
});
test("private upload precedes durable application; server generates file keys and ignores browser admission claims", async () => {
  const h = harness(); const value = form({ decision: "approved", reviewed_by: "Kate", bonus: "private_30_minutes", certificate_storage_key: "foreign/file.pdf" }); const result = await h.process(value);
  assert.equal(result.status, "ready"); assert.match(result.path, /^\/reiki-master-program\/enroll\/[A-Za-z0-9_-]{43}$/);
  const row = h.calls.submitted[0]; assert.equal(row.student_email, "alex@example.test"); assert.equal(row.certificate_bucket, "reiki-master-certificates");
  assert.ok(row.certificate_storage_key.startsWith(`reiki-rising-master-2027-founding/${row.application_id}/`)); assert.ok(!row.certificate_storage_key.includes("untrusted-name"));
  assert.equal(row.certificate_sha256, crypto.createHash("sha256").update(pdf).digest("hex")); assert.equal(row.decision, undefined); assert.equal(row.reviewed_by, undefined); assert.equal(row.bonus, undefined);
  assert.equal(row.contact_consent, true); assert.equal(row.certificate_acknowledgment, true);
});
test("upload failure never creates admission; uncertain database outcome preserves private evidence", async () => {
  const h = harness({ upload: async () => { throw new Error("provider failure"); } }); await assert.rejects(h.process(form())); assert.equal(h.calls.submitted.length, 0);
  const wrong = harness({ upload: async () => ({ path: "foreign/key" }) }); await assert.rejects(wrong.process(form())); assert.equal(wrong.calls.submitted.length, 0);
  const uncertain = harness({ submit: async () => { throw new Error("connection lost after possible commit"); } }); await assert.rejects(uncertain.process(form())); assert.equal(uncertain.calls.uploaded.length, 1); assert.equal(uncertain.calls.removed.length, 0);
  const rollback = harness({ submit: async () => { throw new pure.ReikiMasterSelfServiceError("already_submitted"); } }); await assert.rejects(rollback.process(form())); assert.equal(rollback.calls.removed.length, 1); assert.equal(rollback.calls.removed[0], rollback.calls.uploaded[0].key);
});
test("idempotent retries use the same token and discard only a newly confirmed unused upload", async () => {
  const id = crypto.randomUUID(); const secret = "dedicated-synthetic-secret-at-least-32-chars";
  assert.equal(server.deriveReikiMasterSelfServiceToken(id, secret), server.deriveReikiMasterSelfServiceToken(id, secret)); assert.notEqual(server.deriveReikiMasterSelfServiceToken(crypto.randomUUID(), secret), server.deriveReikiMasterSelfServiceToken(id, secret)); assert.throws(() => server.deriveReikiMasterSelfServiceToken(id, "short"));
  const retainedId = crypto.randomUUID();
  const h = harness({ submit: async input => ({ application_id: retainedId, review_id: crypto.randomUUID(), admission_method: "certificate_self_enrollment", invitation_expires_at: input.invitation_expires_at, certificate_storage_key: `reiki-rising-master-2027-founding/${retainedId}/retained.pdf` }) });
  await h.process(form()); assert.equal(h.calls.removed.length, 1); assert.equal(h.calls.removed[0], h.calls.uploaded[0].key);
});
test("native multipart endpoint remains closed before reading request data", async () => {
  const route = load("../src/app/api/reiki-master/apply/route.ts", {
    "next/server": { NextResponse: { redirect: (url, init) => ({ url: String(url), ...init }) } }, "@/lib/env": { env: { siteUrl: "https://example.test" } },
    "@/lib/form-security": { isLikelyAutomatedSubmission() { assert.fail(); }, hasValidTurnstileToken() { assert.fail(); } },
    "@/lib/reiki-master-checkout": { isReikiMasterRequestOrigin() { assert.fail(); } },
    "@/lib/reiki-master-self-service-server": { isReikiMasterSelfServiceConfigured: () => false, submitReikiMasterCertificateApplication() { assert.fail(); } }, "@/lib/reiki-master-self-service": pure,
  });
  const response = await route.POST({ formData() { assert.fail(); } }); assert.equal(response.status, 303); assert.equal(response.url, "https://example.test/reiki-master-program/application-help?issue=application_unavailable");
});
