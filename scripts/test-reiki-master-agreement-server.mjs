import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import * as crypto from "node:crypto";
import test from "node:test";
import ts from "typescript";

function load(file, dependencies = {}, globals = {}) {
  const code = ts.transpileModule(fs.readFileSync(new URL(file, import.meta.url), "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const context = { exports: {}, URL, FormData, Response, Request, Uint8Array, Date, Buffer, process: { env: {} }, ...globals, require(name) {
    if (name === "server-only") return {}; if (name === "node:crypto") return crypto;
    if (name === "@/lib/reiki-master-local-test") return { isReikiMasterLocalTestApproved: () => false };
    assert.ok(name in dependencies, `Unexpected dependency ${name}`); return dependencies[name];
  } };
  vm.runInNewContext(code, context); return context.exports;
}
const program = load("../src/lib/reiki-master-program.ts");
const enrollment = load("../src/lib/reiki-master-enrollment.ts", { "@/lib/reiki-master-program": program });
const admission = load("../src/lib/reiki-master-admission.ts", { "@/lib/reiki-master-enrollment": enrollment });
const selected = load("../src/lib/reiki-master-selected-agreement.ts", { "@/lib/reiki-master-enrollment": enrollment, "@/lib/reiki-master-program": program });
const terms = load("../src/lib/reiki-master-enrollment-terms.ts").reikiMasterEnrollmentTerms;
const document = JSON.stringify(terms); const hash = value => crypto.createHash("sha256").update(value).digest("hex");
const base = { version: terms.version, document, hash: hash(document) };
const forbidden = () => assert.fail("Unexpected side effect");
const server = load("../src/lib/reiki-master-agreement-server.ts", {
  "@/lib/env": { integrations: { supabase: false } }, "@/lib/supabase/admin": { createSupabaseAdminClient: forbidden },
  "@/lib/reiki-master-admission": admission, "@/lib/reiki-master-admission-server": { getReikiMasterAgreementSnapshot: () => base, loadReikiMasterInvitation: forbidden },
  "@/lib/reiki-master-enrollment": enrollment, "@/lib/reiki-master-selected-agreement": selected,
  "@/lib/reiki-master-agreement-pdf": { createReikiMasterAgreementPdf: forbidden },
});
const token = "A".repeat(43); const review = crypto.randomUUID();
const now = new Date("2027-01-04T17:00:00Z");
const invitation = { reviewId: review, email: "student@example.test", name: "Student", certificateApplicationId: crypto.randomUUID(), expiresAt: "2027-01-05T17:00:00Z", alreadyEnrolled: false };
function form(overrides = {}) {
  const value = new FormData();
  for (const [key, entry] of Object.entries({ invitationToken: token, paymentOption: "plan-6", agreementVersion: terms.version, quotedPricePhase: "early_bird", quotedTotalCents: "219700", requestId: crypto.randomUUID(), agreementFullName: "Student Example", agreementAddressLine1: "123 Example Road", agreementAddressLine2: "", agreementAddressCity: "Patchogue", agreementAddressRegion: "NY", agreementAddressPostalCode: "11772", agreementAddressCountry: "United States", ...overrides })) value.set(key, entry);
  return value;
}
function harness(overrides = {}) {
  const calls = []; const drafts = new Map(); let clock = now;
  const deps = { approved: () => true, now: () => clock, loadInvitation: async () => invitation,
    rpc: async (name, input) => {
      calls.push({ name, input });
      if (name === "prepare_reiki_master_agreement_draft") {
        const value = { ...input, id: crypto.randomUUID(), pdf_requested_at: null }; drafts.set(input.request_id, value); return value;
      }
      if (input.review_id !== review || input.invitation_token_hash !== hash(token)) return null;
      const value = input.request_id ? drafts.get(input.request_id) : [...drafts.values()].find(draft => draft.id === input.agreement_draft_id && draft.selected_agreement_hash === input.selected_agreement_hash);
      if (name === "mark_reiki_master_agreement_pdf_requested") { if (!value) throw new Error("No draft"); value.pdf_requested_at = clock.toISOString(); }
      return value ?? null;
    }, renderPdf: async input => { calls.push({ name: "render", input }); return Buffer.from("synthetic-pdf"); }, ...overrides };
  return { service: server.createReikiMasterAgreementService(deps), calls, drafts, setClock(value) { clock = value; } };
}

test("preparation is closed before parsing, database access or PDF rendering", async () => {
  assert.equal(server.isReikiMasterAgreementConfigured(), false);
  const h = harness({ approved: () => false });
  await assert.rejects(h.service.prepare({ get: forbidden }), /not available/);
  assert.equal(h.calls.length, 0);
});
test("a certificate-backed invitation and valid address/current quote are required before drafting", async () => {
  for (const value of [null, { ...invitation, certificateApplicationId: undefined }, { ...invitation, alreadyEnrolled: true }]) {
    const h = harness({ loadInvitation: async () => value }); await assert.rejects(h.service.prepare(form())); assert.equal(h.calls.length, 0);
  }
  const invalid = harness();
  await assert.rejects(invalid.service.prepare(form({ agreementAddressPostalCode: "bad" })), error => Boolean(error.status === 400 && error.fieldErrors.agreementAddressPostalCode));
  await assert.rejects(invalid.service.prepare(form({ quotedTotalCents: "229700" })), /changed/);
  assert.equal(invalid.calls.length, 0);
});
test("preparation retains server-derived selection without accepting terms or reserving capacity", async () => {
  const h = harness(); const result = await h.service.prepare(form());
  assert.equal(result.selectedAgreement.selectedEnrollment.quote.totalCents, 219700);
  assert.equal(result.selectedAgreement.selectedEnrollment.disclosure.financeChargeCents, 20000);
  assert.equal(result.selectedAgreement.selectedEnrollment.student.email, invitation.email);
  assert.equal(result.selectedAgreementHash, hash(JSON.stringify(result.selectedAgreement)));
  assert.equal(result.expiresAt, "2027-01-04T17:15:00.000Z");
  assert.deepEqual(h.calls.map(call => call.name), ["load_reiki_master_agreement_draft", "prepare_reiki_master_agreement_draft"]);
  assert.ok(!JSON.stringify(h.calls).includes(token));
  assert.ok(!("accepted_at" in h.calls[1].input));
});
test("lost-response retries return original document/time and changed details cannot reuse the request", async () => {
  const h = harness(); const input = form(); const first = await h.service.prepare(input);
  h.setClock(new Date(now.getTime() + 60000)); const retry = await h.service.prepare(input);
  assert.deepEqual(retry, first);
  assert.equal(h.calls.filter(call => call.name === "prepare_reiki_master_agreement_draft").length, 1);
  input.set("agreementAddressLine1", "456 Changed Road"); await assert.rejects(h.service.prepare(input), /details changed/);
});
test("PDF retrieval is bound to invitation/document and marks delivery only after rendering succeeds", async () => {
  const h = harness(); const prepared = await h.service.prepare(form());
  const input = new FormData(); input.set("invitationToken", token); input.set("agreementDraftId", prepared.id); input.set("selectedAgreementHash", prepared.selectedAgreementHash);
  assert.equal((await h.service.pdf(input)).toString(), "synthetic-pdf");
  const tail = h.calls.slice(-3); assert.deepEqual(tail.map(call => call.name), ["load_reiki_master_agreement_draft", "render", "mark_reiki_master_agreement_pdf_requested"]);
  assert.equal(tail[1].input.stage, "prepared"); assert.equal(tail[1].input.acceptedAt, undefined);
  input.set("selectedAgreementHash", "f".repeat(64)); await assert.rejects(h.service.pdf(input));
  const broken = harness({ renderPdf: async () => { throw new Error("Font unavailable"); } }); const draft = await broken.service.prepare(form());
  input.set("agreementDraftId", draft.id); input.set("selectedAgreementHash", draft.selectedAgreementHash);
  await assert.rejects(broken.service.pdf(input), /Font unavailable/);
  assert.equal(broken.calls.filter(call => call.name === "mark_reiki_master_agreement_pdf_requested").length, 0);
});

test("agreement HTTP parser enforces exact origin, streamed size and text-only fields", async () => {
  const http = load("../src/lib/reiki-master-agreement-http.ts", { "@/lib/reiki-master-checkout": { isReikiMasterRequestOrigin: (request, siteUrl) => request.headers.get("origin") === siteUrl && new URL(request.url).origin === siteUrl } });
  const request = body => new Request("https://example.test/api/reiki-master/agreement", { method: "POST", headers: { Origin: "https://example.test" }, body });
  const parsed = await http.readReikiMasterAgreementForm(request(new URLSearchParams({ value: "safe" })), "https://example.test"); assert.equal(parsed.get("value"), "safe");
  await assert.rejects(http.readReikiMasterAgreementForm(new Request("https://example.test/api", { method: "POST", headers: { Origin: "https://wrong.test" }, body: new URLSearchParams() }), "https://example.test"), /origin/);
  await assert.rejects(http.readReikiMasterAgreementForm(request(new URLSearchParams({ value: "x".repeat(33000) })), "https://example.test"), /size/);
  const upload = new FormData(); upload.set("file", new File(["no"], "file.txt")); await assert.rejects(http.readReikiMasterAgreementForm(request(upload), "https://example.test"), /form/);
});
test("agreement endpoints remain closed before reading a body or consuming checkout security tokens", async () => {
  const next = { NextResponse: { json: (value, options) => Response.json(value, options) } };
  const dependencies = { "next/server": next, "@/lib/env": { env: { siteUrl: "https://example.test" } }, "@/lib/form-security": { isLikelyAutomatedSubmission: forbidden }, "@/lib/reiki-master-agreement-http": { readReikiMasterAgreementForm: forbidden, reikiMasterAgreementPrivateHeaders: { "Cache-Control": "private, no-store" } }, "@/lib/reiki-master-agreement-server": { isReikiMasterAgreementConfigured: () => false, prepareReikiMasterAgreement: forbidden, loadReikiMasterAgreementPdf: forbidden, ReikiMasterAgreementError: server.ReikiMasterAgreementError } };
  for (const filename of ["../src/app/api/reiki-master/agreement/route.ts", "../src/app/api/reiki-master/agreement/pdf/route.ts"]) {
    const endpoint = load(filename, dependencies); const response = await endpoint.POST({ body: { getReader: forbidden } });
    assert.equal(response.status, 503); assert.equal(response.headers.get("cache-control"), "private, no-store");
  }
});
test("the sample PDF is local-review-only and never accepts an agreement or queries storage", async () => {
  const sampleDependencies = { "@/lib/reiki-master-agreement-pdf": { createReikiMasterAgreementPdf: async input => { assert.equal(input.stage, "prepared"); assert.equal(input.acceptedAt, undefined); return Buffer.from("synthetic-pdf"); } }, "@/lib/reiki-master-admission-server": { getReikiMasterAgreementSnapshot: () => base }, "@/lib/reiki-master-selected-agreement": selected, "@/lib/reiki-master-agreement-http": { reikiMasterAgreementPrivateHeaders: { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } } };
  for (const settings of [{}, { REIKI_MASTER_REVIEW_PREVIEW: "true", NEXT_PUBLIC_SITE_URL: "https://example.test" }, { REIKI_MASTER_REVIEW_PREVIEW: "true", NEXT_PUBLIC_SITE_URL: "http://localhost:3069", VERCEL: "1" }]) {
    const endpoint = load("../src/app/api/reiki-master/agreement/sample/route.ts", sampleDependencies, { process: { env: settings } });
    assert.equal((await endpoint.GET(new Request("http://localhost:3069/api/reiki-master/agreement/sample"))).status, 404);
  }
  const endpoint = load("../src/app/api/reiki-master/agreement/sample/route.ts", sampleDependencies, { process: { env: { REIKI_MASTER_REVIEW_PREVIEW: "true", NEXT_PUBLIC_SITE_URL: "http://localhost:3069" } } });
  const response = await endpoint.GET(new Request("http://localhost:3069/api/reiki-master/agreement/sample?paymentOption=plan-6&phase=early_bird"));
  assert.equal(response.status, 200); assert.equal(response.headers.get("content-type"), "application/pdf");
  assert.equal((await endpoint.GET(new Request("http://localhost:3069/api/reiki-master/agreement/sample?paymentOption=free"))).status, 400);
});
