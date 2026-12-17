import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { test } from "node:test";
import ts from "typescript";

function load(path) {
  const source = fs.readFileSync(new URL(path, import.meta.url), "utf8");
  const js = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const context = { exports: {} };
  vm.runInNewContext(js, context);
  return context.exports;
}

const practice = load("../src/lib/reiki-master-practice.ts");
const curriculum = load("../src/lib/reiki-master-curriculum.ts");

test("practice policy preserves the five approved categories without inventing durations", () => {
  const actual = Object.fromEntries(practice.reikiMasterPracticeRequirements.map((item) => [
    item.key, [item.count, item.minimumMinutes],
  ]));
  assert.equal(JSON.stringify(actual), JSON.stringify({
    "self-reiki": [18, 20],
    "reiki-for-others": [6, 45],
    "distance-reiki": [4, 30],
    "experience-facilitation": [1, null],
    "independent-exchange": [1, null],
  }));
  assert.match(practice.reikiMasterPracticeGuidelines.join(" "), /45 minutes.*30-minute distance session alone does not meet the 45-minute requirement/);
});

test("gridwork and moving meditation remain educational and explicitly optional for certification", () => {
  for (const number of [4, 5]) {
    const week = curriculum.reikiMasterCurriculum.find((item) => item.number === number);
    assert.equal(week.assignment.length, 0);
    assert.ok(week.prerecorded.length > 0);
    assert.ok(week.optionalPractice.length > 0);
    assert.match(week.optionalPractice.join(" "), /optional.*not a practice-log or certification requirement/);
  }
  assert.ok(!practice.reikiMasterPracticeRequirements.some((item) => /Grid|Meditation/.test(item.label)));
});

test("Aura Clearing remains an optional practice and one unified teaching", () => {
  const week = curriculum.reikiMasterCurriculum.find((item) => item.number === 6);
  assert.ok(!practice.reikiMasterPracticeRequirements.some((item) => /aura/i.test(item.key)));
  assert.equal(week.assignment.length, 0);
  assert.match(week.optionalPractice.join(" "), /optional practice, not a practice-log or certification requirement/);
  assert.ok(week.prerecorded.some((item) => item.includes("Aura Clearing")));
  assert.ok(!JSON.stringify([practice.reikiMasterPracticeRequirements, curriculum.reikiMasterCurriculum, curriculum.reikiMasterBonusLibrary]).includes("Aura Balancing"));
  assert.ok(!week.prerecorded.join(" ").includes("not included in the traditional training manual"));
  const auraBonuses = curriculum.reikiMasterBonusLibrary.filter((item) => /Aura Clearing/.test(item.title));
  assert.equal(auraBonuses.length, 1);
  assert.match(auraBonuses[0].description, /same technique/);
});

test("certification remains a manual educational decision independent of an agreed unpaid balance", () => {
  assert.equal(practice.reikiMasterRequiredLiveEvents.length, 5);
  assert.match(practice.reikiMasterCertificationRequirements.join(" "), /Recordings cannot substitute/);
  assert.match(practice.reikiMasterCertificationRequirements.join(" "), /manual review and approval/);
  assert.equal(practice.reikiMasterLogSubmissionPolicy.monthsAfterProgram, 6);
  assert.equal(practice.reikiMasterLogSubmissionPolicy.deadlineDate, "2027-12-02");
  assert.equal(practice.reikiMasterRecordingAccessPolicy.monthsAfterFinalGathering, 12);
  assert.equal(practice.reikiMasterRecordingAccessPolicy.availableThroughDate, "2028-06-02");
  assert.ok(!/T|:/.test(practice.reikiMasterLogSubmissionPolicy.deadlineDate));
  assert.match(practice.reikiMasterLogSubmissionPolicy.paymentPlan, /outstanding tuition balance under an agreed payment plan does not prevent certification/);
  assert.match(practice.reikiMasterMakeupGuidance.join(" "), /for each Placement or Ignition/);
  assert.match(practice.reikiMasterMakeupGuidance.join(" "), /\$75 per Placement or Ignition/);
  assert.match(practice.reikiMasterMakeupGuidance.join(" "), /separate from the complimentary 45-minute/);
});
