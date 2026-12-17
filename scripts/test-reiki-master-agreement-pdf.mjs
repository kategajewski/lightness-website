import assert from "node:assert/strict";
import fs from "node:fs";
import * as fsPromises from "node:fs/promises";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "node:test";
import { createHash } from "node:crypto";

const root = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const require = createRequire(path.join(root, "package.json"));
const ts = require("typescript");
const pdfLib = require("pdf-lib");
const fontkit = require("@pdf-lib/fontkit");
const pdfjsRoot = process.env.LIGHTNESS_TEST_PDFJS_ROOT ?? "/Users/magicalbeing/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/pdfjs-dist";
const pdfjs = await import(pathToFileURL(path.join(pdfjsRoot, "legacy/build/pdf.mjs")).href);

function load(file, dependencies = {}) {
  const source = ts.transpileModule(fs.readFileSync(path.join(root, file), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  const scope = { exports: {}, Buffer, Intl, process: { cwd: () => root }, require(name) {
    assert.ok(Object.hasOwn(dependencies, name), `Unexpected PDF dependency: ${name}`);
    return dependencies[name];
  } };
  new Function(...Object.keys(scope), source)(...Object.values(scope));
  return scope.exports;
}
const program = load("src/lib/reiki-master-program.ts");
const enrollment = load("src/lib/reiki-master-enrollment.ts", { "@/lib/reiki-master-program": program, "@/lib/reiki-master-local-test": { isReikiMasterLocalTestApproved: () => false } });
const selected = load("src/lib/reiki-master-selected-agreement.ts", { "@/lib/reiki-master-program": program, "@/lib/reiki-master-enrollment": enrollment });
const terms = load("src/lib/reiki-master-enrollment-terms.ts").reikiMasterEnrollmentTerms;
const bridge = load("src/lib/reiki-master-bridge-agreement.ts", { "@/lib/reiki-master-program": program });
const copy = load("src/lib/reiki-master-agreement-copy.ts", { "@/lib/reiki-master-program": program });
const renderer = load("src/lib/reiki-master-agreement-pdf.ts", {
  "server-only": {}, "node:fs/promises": fsPromises, "node:path": path,
  "@pdf-lib/fontkit": fontkit, "pdf-lib": pdfLib, "@/lib/reiki-master-agreement-copy": copy,
});
const directory = path.join(root, "output/pdf");
await fsPromises.mkdir(directory, { recursive: true });
const normalize = text => text.replace(/\s+/g, " ").trim();
function freeze(value) {
  if (value && typeof value === "object") { Object.values(value).forEach(freeze); Object.freeze(value); }
  return value;
}

async function inspect(buffer) {
  assert.ok(Buffer.isBuffer(buffer)); assert.match(buffer.subarray(0, 8).toString(), /^%PDF-/);
  const document = await pdfjs.getDocument({ data: new Uint8Array(buffer), useSystemFonts: false, disableFontFace: true }).promise;
  const body = [];
  for (let number = 1; number <= document.numPages; number++) {
    const page = await document.getPage(number);
    const content = await page.getTextContent();
    const pageBody = [];
    for (const item of content.items) {
      if (!item.str) continue;
      assert.ok(item.transform[4] >= 49, `Text outside left margin on page ${number}`);
      assert.ok(item.transform[4] + item.width <= 563, `Text outside right margin on page ${number}: ${item.str}`);
      assert.ok(item.transform[5] >= 27 && item.transform[5] <= 750, `Text outside page bounds on page ${number}`);
      if (item.transform[5] >= 64 && item.transform[5] <= (number === 1 ? 650 : 685)) pageBody.push(item.str);
    }
    assert.ok(normalize(pageBody.join(" ")).length > 40, `Empty content page ${number}`);
    assert.ok(content.items.some(item => item.str === `Page ${number} of ${document.numPages}`));
    body.push(...pageBody);
  }
  return { document, text: normalize(body.join(" ")) };
}
async function assertPreserved(input, filename) {
  const original = JSON.stringify(input);
  const expected = copy.renderReikiMasterAgreementCopy(input);
  const buffer = await renderer.createReikiMasterAgreementPdf(freeze(input));
  assert.equal(JSON.stringify(input), original);
  const result = await inspect(buffer);
  assert.ok(result.text.includes(input.recordKind === "billing_schedule" ? "YOUR BILLING SCHEDULE" : input.stage === "prepared" ? "YOUR PREPARED AGREEMENT" : "YOUR ENROLLMENT"));
  for (const paragraph of expected.split("\n\n")) assert.ok(result.text.includes(normalize(paragraph)), `Missing retained text: ${paragraph.slice(0, 85)}`);
  if (input.documentFormat === "bridge_text") {
    let styledHeading = false;
    for (let number = 1; number <= result.document.numPages; number++) {
      const content = await (await result.document.getPage(number)).getTextContent();
      styledHeading ||= content.items.some(item => item.str === "Your Bridge Training" && item.height >= 12);
    }
    assert.ok(styledHeading, "Bridge section titles need their own readable heading style");
  }
  const attachments = Object.values(await result.document.getAttachments());
  const copyFilename = input.recordKind === "billing_schedule" ? "confirmed-payment-schedule.txt" : input.stage === "prepared" ? "prepared-agreement.txt" : "accepted-agreement.txt";
  assert.equal(Buffer.from(attachments.find(item => item.filename === copyFilename).content).toString("utf8"), expected);
  const retainedFilename = input.recordKind === "billing_schedule" ? "retained-payment-schedule.json" : input.documentFormat === "bridge_text" ? "retained-agreement.txt" : "retained-agreement.json";
  assert.equal(Buffer.from(attachments.find(item => item.filename === retainedFilename).content).toString("utf8"), input.document);
  await fsPromises.writeFile(path.join(directory, filename), buffer);
  await result.document.destroy();
}

test("Master PDF preserves every retained term, acknowledgment and exact six-payment schedule", async () => {
  await assertPreserved({
    document: JSON.stringify(terms), version: terms.version, name: "Zoë Łukasz Жанна",
    acceptedAt: "2026-12-16T20:15:00.000Z", totalTuitionCents: 219700,
    paymentsCents: [36617, 36617, 36617, 36617, 36617, 36615],
  }, "synthetic-master-agreement.pdf");
});

const baseText = JSON.stringify(terms);
const prepared = selected.createReikiMasterSelectedAgreement({
  baseAgreement: { version: terms.version, hash: createHash("sha256").update(baseText).digest("hex"), document: baseText },
  student: { fullName: "Alex Example", email: "alex@example.test", address: { line1: "123 Example Lane", line2: "", city: "Exampletown", region: "NY", postalCode: "10001", country: "United States" } },
  paymentOption: "plan-6", phase: "early_bird", preparedAt: "2026-12-16T20:00:00.000Z", expiresAt: "2026-12-16T20:15:00.000Z",
});
test("prepared selected PDF is complete and truthful without an acceptance receipt", async () => {
  await assertPreserved({ document: JSON.stringify(prepared), version: prepared.version, stage: "prepared" }, "selected-prepared-agreement.pdf");
});
test("accepted selected PDF preserves the selected terms and electronic consent receipt", async () => {
  await assertPreserved({ document: JSON.stringify(prepared), version: prepared.version, stage: "accepted", acceptedAt: "2026-12-16T20:10:00.000Z", electronicConsent: { version: selected.REIKI_MASTER_ELECTRONIC_DELIVERY_VERSION, consentedAt: "2026-12-16T20:10:00.000Z", pdfRequestedAt: "2026-12-16T20:05:00.000Z", pdfAccessConfirmed: true } }, "selected-accepted-agreement.pdf");
});
test("confirmed billing PDF remains a separate payment record without claiming acceptance", async () => {
  const document = { version: "billing-schedule-1", sections: [
    { title: "Your confirmed billing schedule", paragraphs: ["This separate confirmation records the verified Stripe billing anchor and finite schedule. It does not replace or amend the estimates and terms retained in your accepted enrollment agreement.", "Initial payment received: December 16, 2026 at 3:12 PM Eastern Time (2026-12-16T20:12:00.000Z UTC)."] },
    { title: "Scheduled payments", paragraphs: prepared.selectedEnrollment.quote.paymentsCents.map((amount, index) => `Payment ${index + 1}: ${program.formatReikiMasterMoney(amount)}, scheduled ${selected.reikiMasterMonthlyDate("2026-12-16T20:12:00.000Z", index)} UTC.`) },
    { title: "Your fixed tuition commitment", paragraphs: ["Total scheduled tuition: $2,197. The finite schedule ends after the final scheduled payment and does not renew.", "These are scheduled billing dates. Actual payment completion may occur later when a charge is unsuccessful."] },
  ] };
  await assertPreserved({ document: JSON.stringify(document), version: document.version, recordKind: "billing_schedule", title: "Your Reiki Rising payment schedule" }, "selected-confirmed-payment-schedule.pdf");
});

for (const [option, total] of [["group", 0], ["group", 11100], ["private", 22200]]) {
  test(`${option} Bridge PDF preserves separate retained terms and the exact ${total} cent amount`, async () => {
    await assertPreserved({
      document: bridge.reikiMasterBridgeAgreementText(option, total), documentFormat: "bridge_text",
      version: bridge.reikiMasterBridgeAgreement.version, name: "Alex Integration Test",
      acceptedAt: "2026-12-15T20:15:00.000Z", totalTuitionCents: total, paymentsCents: [total],
      title: "Holy Fire III Bridge Training: Separate Purchase Agreement",
    }, `synthetic-bridge-${option}-${total}.pdf`);
  });
}

test("long historical text and unbroken tokens paginate with original Unicode preserved in attached copies", async () => {
  const markers = Array.from({ length: 95 }, (_, index) => `RETAINED${String(index).padStart(3, "0")}`);
  const retained = {
    version: "historical-retained-1",
    sections: [
      { title: "Original retained agreement", paragraphs: ["FIRST-RETAINED-MARKER. No current template is substituted.", markers.map(marker => `${marker} office affinity This historical paragraph remains unchanged across the page break.`).join("\n")] },
      { title: "Original final section", paragraphs: [`Unbroken token: ${"x".repeat(2000)}`, "LAST-RETAINED-MARKER. Original final terms."] },
    ],
    checkoutAcknowledgments: ["Original acknowledgment remains unchanged."],
  };
  const input = { document: JSON.stringify(retained), version: retained.version, name: "李明 Zoë 🤍", acceptedAt: "2026-12-15T20:15:00.000Z", totalTuitionCents: 199700, paymentsCents: [199700] };
  const before = JSON.stringify(input);
  const expected = copy.renderReikiMasterAgreementCopy(input);
  const buffer = await renderer.createReikiMasterAgreementPdf(freeze(input));
  const result = await inspect(buffer);
  assert.ok(result.document.numPages >= 4);
  for (const marker of [...markers, "FIRST-RETAINED-MARKER", "LAST-RETAINED-MARKER"]) assert.ok(result.text.includes(marker), marker);
  assert.equal((result.text.match(/office affinity/g) || []).length, markers.length);
  assert.ok(result.text.includes("[U+674E][U+660E] Zoë [U+1F90D]"));
  assert.ok(result.text.replace(/\s+/g, "").includes("x".repeat(2000)));
  const attachments = Object.values(await result.document.getAttachments());
  assert.equal(Buffer.from(attachments.find(item => item.filename === "accepted-agreement.txt").content).toString("utf8"), expected);
  assert.equal(Buffer.from(attachments.find(item => item.filename === "retained-agreement.json").content).toString("utf8"), input.document);
  assert.equal(JSON.stringify(input), before);
  await fsPromises.writeFile(path.join(directory, "synthetic-long-unicode-agreement.pdf"), buffer);
  await result.document.destroy();
});

test("PDF generation rejects invalid retained versions and payment schedules before rendering", async () => {
  const valid = { document: JSON.stringify(terms), version: terms.version, totalTuitionCents: 199700, paymentsCents: [199700] };
  await assert.rejects(renderer.createReikiMasterAgreementPdf({ ...valid, version: "wrong-version" }), /invalid/);
  await assert.rejects(renderer.createReikiMasterAgreementPdf({ ...valid, paymentsCents: [1] }), /schedule/);
  await assert.rejects(renderer.createReikiMasterAgreementPdf({ ...valid, totalTuitionCents: 0, paymentsCents: [0] }), /schedule/);
});
