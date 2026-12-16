import assert from "node:assert/strict";
import * as crypto from "node:crypto";
import fs from "node:fs";
import vm from "node:vm";
import test from "node:test";
import ts from "typescript";

const cohort = "reiki-rising-master-2027-founding";
const source = ts.transpileModule(fs.readFileSync(new URL("../src/lib/reiki-master-certificate-admin.ts", import.meta.url), "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const context = { exports: {}, Response, Buffer, require(name) {
  if (name === "server-only") return {};
  if (name === "node:crypto") return crypto;
  if (name === "@/lib/reiki-master-enrollment") return { REIKI_MASTER_COHORT_ID: cohort };
  throw new Error(`Unexpected dependency ${name}`);
} };
vm.runInNewContext(source, context);
const { createReikiMasterCertificateDownload: createDownload } = context.exports;
const id = crypto.randomUUID();
const bytes = new Uint8Array(Buffer.from("%PDF-1.7\nSynthetic certificate bytes.\n"));
const proof = { id, cohortId: cohort, objectKey: `${cohort}/${id}/certificate.pdf`, mediaType: "application/pdf", sizeBytes: bytes.byteLength, sha256: crypto.createHash("sha256").update(bytes).digest("hex") };
function harness(overrides = {}) {
  const calls = [];
  const run = createDownload({ configured: () => true, administrator: async () => { calls.push("auth"); return true; }, lookup: async () => { calls.push("lookup"); return proof; }, download: async () => { calls.push("download"); return bytes; }, ...overrides });
  return { calls, run };
}

test("private certificate downloads stop before data and storage when unconfigured or unauthorized", async () => {
  const closed = harness({ configured: () => false });
  assert.equal((await closed.run(id)).status, 404);
  assert.equal(closed.calls.length, 0);
  const unauthorized = harness({ administrator: async () => false });
  assert.equal((await unauthorized.run(id)).status, 403);
  assert.equal(unauthorized.calls.length, 0);
});

test("foreign, malformed and unsafe certificate records never reach storage", async () => {
  const malformed = harness();
  assert.equal((await malformed.run("not-a-uuid")).status, 404);
  assert.deepEqual(malformed.calls, ["auth"]);
  for (const change of [{ id: crypto.randomUUID() }, { cohortId: "another-cohort" }, { objectKey: `${cohort}/../secret.pdf` }, { objectKey: `${cohort}/another-application/certificate.pdf` }, { sizeBytes: 4 * 1024 * 1024 }, { sha256: "bad" }]) {
    const h = harness({ lookup: async () => ({ ...proof, ...change }) });
    assert.equal((await h.run(id)).status, 404);
    assert.ok(!h.calls.includes("download"));
  }
});

test("verified retained bytes download only as an attachment with private response headers", async () => {
  const h = harness();
  const result = await h.run(id);
  assert.equal(result.status, 200);
  assert.equal(result.headers.get("content-type"), "application/pdf");
  assert.equal(result.headers.get("content-disposition"), `attachment; filename="reiki-certificate-${id}.pdf"`);
  assert.match(result.headers.get("cache-control"), /private, no-store/);
  assert.equal(result.headers.get("x-content-type-options"), "nosniff");
  assert.match(result.headers.get("x-robots-tag"), /noindex/);
  assert.deepEqual(new Uint8Array(await result.arrayBuffer()), bytes);
  assert.deepEqual(h.calls, ["auth", "lookup", "download"]);
});

test("changed bytes, mismatched type and download failures cannot expose a document", async () => {
  for (const overrides of [{ download: async () => new Uint8Array([1, 2, 3]) }, { lookup: async () => ({ ...proof, mediaType: "text/html" }) }, { download: async () => null }]) {
    const h = harness(overrides);
    const result = await h.run(id);
    assert.equal(result.status, 404);
    assert.ok(!result.headers.get("content-disposition"));
  }
  const failed = harness({ lookup: async () => { throw new Error("Do not expose provider details"); } });
  const result = await failed.run(id);
  assert.equal(result.status, 503);
  assert.ok(!(await result.text()).includes("provider"));
});

function routeHarness({ configured = true, email = "kate@example.test", row = proof, bucket = "reiki-master-certificates" } = {}) {
  const calls = [];
  const query = { select: () => query, eq: () => query, maybeSingle: async () => ({ data: row && { id: row.id, cohort_id: row.cohortId, certificate_bucket: bucket, certificate_storage_key: row.objectKey, certificate_mime_type: row.mediaType, certificate_size_bytes: row.sizeBytes, certificate_sha256: row.sha256 }, error: null }) };
  const db = { from(table) { calls.push(`query:${table}`); return query; }, storage: { from(name) { calls.push(`bucket:${name}`); return { async download(key) { calls.push(`file:${key}`); return { data: { async arrayBuffer() { return bytes.buffer; } }, error: null }; } }; } } };
  const code = ts.transpileModule(fs.readFileSync(new URL("../src/app/api/reiki-master/certificates/[applicationId]/route.ts", import.meta.url), "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const dependencies = {
    "@/lib/env": { integrations: { supabase: configured } },
    "@/lib/member-access": { async getCurrentUserWithAccess() { calls.push("authenticate"); return { user: email ? { email } : null }; } },
    "@/lib/site": { isAdminEmail: value => value === "kate@example.test" },
    "@/lib/supabase/admin": { createSupabaseAdminClient() { calls.push("client"); return db; } },
    "@/lib/reiki-master-enrollment": { REIKI_MASTER_COHORT_ID: cohort },
    "@/lib/reiki-master-certificate-admin": { createReikiMasterCertificateDownload: createDownload },
  };
  const scope = { exports: {}, Uint8Array, require(name) { assert.ok(name in dependencies, name); return dependencies[name]; } };
  vm.runInNewContext(code, scope);
  return { calls, run: () => scope.exports.GET({}, { params: Promise.resolve({ applicationId: id }) }) };
}

test("actual owner certificate endpoint authorizes before private record or storage access", async () => {
  for (const options of [{ configured: false }, { email: null }, { email: "student@example.test" }]) {
    const h = routeHarness(options);
    const response = await h.run();
    assert.ok([403, 404].includes(response.status));
    assert.ok(!h.calls.some(call => call.startsWith("query:") || call.startsWith("bucket:")));
  }
  const h = routeHarness();
  const response = await h.run();
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-disposition"), /^attachment;/);
  assert.ok(h.calls.includes("bucket:reiki-master-certificates"));
  assert.ok(h.calls.indexOf("authenticate") < h.calls.findIndex(call => call.startsWith("query:")));
});

test("actual endpoint refuses foreign bucket metadata without creating a public or signed URL", async () => {
  const h = routeHarness({ bucket: "another-private-bucket" });
  assert.equal((await h.run()).status, 404);
  assert.ok(!h.calls.some(call => call.startsWith("bucket:")));
});
