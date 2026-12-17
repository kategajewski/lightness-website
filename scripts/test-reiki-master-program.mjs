import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { test } from "node:test";
import ts from "typescript";

const compiled = ts.transpileModule(fs.readFileSync(new URL("../src/lib/reiki-master-program.ts", import.meta.url), "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const context = { exports: {} };
vm.runInNewContext(compiled, context);
const { reikiMasterProgram: program, reikiMasterTuition: tuition, getReikiMasterEnrollmentWindow: windowAt, splitReikiMasterTuition: split } = context.exports;

test("tuition and application windows transition at Eastern midnight without dropping the final minute", () => {
  assert.equal(windowAt(new Date("2027-01-11T04:59:59.999Z")), "early_bird");
  assert.equal(windowAt(new Date("2027-01-11T05:00:00.000Z")), "regular");
  assert.equal(windowAt(new Date("2027-01-28T04:59:59.999Z")), "regular");
  assert.equal(windowAt(new Date("2027-01-28T05:00:00.000Z")), "closed");
  assert.equal(windowAt(new Date("invalid")), "closed");
});

test("bridge and first class instants render on the approved Eastern dates and hours", () => {
  const formatter = new Intl.DateTimeFormat("en-US", { timeZone: program.timeZone, month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const parts = (value) => Object.fromEntries(formatter.formatToParts(new Date(value)).map(({ type, value: part }) => [type, part]));
  assert.equal(parts(program.liveBridgeRegistrationEnds).hour, "17");
  assert.equal(parts(program.bridgeStarts).day, "19");
  assert.equal(parts(program.bridgeStarts).hour, "19");
  assert.equal(parts(program.bridgeEnds).hour, "21");
  assert.equal(parts(program.firstLiveStarts).month, "02");
  assert.equal(parts(program.firstLiveStarts).day, "03");
  assert.equal(parts(program.firstLiveStarts).hour, "19");
  for (const key of ["bridgeRecordingAvailableDate", "bridgeCompletionDate", "firstModuleDate", "finalLiveDate"]) assert.match(program[key], /^\d{4}-\d{2}-\d{2}$/);
});

test("all six installment schedules preserve the approved totals and adjust only the last installment", () => {
  for (const [total, expected] of [
    [tuition.earlyBirdInstallmentTotalCents, [[4, 54925, 54925], [6, 36617, 36615], [8, 27463, 27459]]],
    [tuition.regularInstallmentTotalCents, [[4, 59925, 59925], [6, 39950, 39950], [8, 29963, 29959]]],
  ]) {
    for (const [count, monthly, final] of expected) {
      const payments = Array.from(split(total, count));
      assert.equal(payments.length, count);
      assert.equal(payments.reduce((sum, amount) => sum + amount, 0), total);
      assert.ok(payments.every((amount) => Number.isSafeInteger(amount) && amount > 0));
      assert.ok(payments.slice(0, -1).every((amount) => amount === monthly));
      assert.equal(payments.at(-1), final);
    }
  }
  assert.equal(tuition.earlyBirdPaidInFullCents, 199700);
  assert.equal(tuition.regularPaidInFullCents, 219700);
  assert.equal(tuition.earlyBirdInstallmentTotalCents - tuition.earlyBirdPaidInFullCents, 20000);
  assert.equal(tuition.regularInstallmentTotalCents - tuition.regularPaidInFullCents, 20000);
  assert.equal(tuition.bridgeGroupCents, 11100);
  assert.equal(tuition.bridgeRecordedEducationCents, 11100);
  assert.equal(tuition.bridgePrivateCents, 22200);
});

test("installment helper rejects superseded tuition totals and unsupported schedules", () => {
  for (const [total, count] of [[0, 4], [-1, 4], [1.5, 4], [199700, 4], [229700, 4], [249700, 6], [219700, 3], [239700, 4.5], [NaN, 6]]) assert.throws(() => split(total, count));
});


test("confirmed program weeks count prep and opening together and omit the exchange call", () => {
  const source = ts.transpileModule(fs.readFileSync(new URL("../src/lib/reiki-master-curriculum.ts", import.meta.url), "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  const curriculumContext = { exports: {} };
  vm.runInNewContext(source, curriculumContext);
  const weeks = curriculumContext.exports.reikiMasterCurriculum;
  assert.equal(weeks.length, program.durationWeeks);
  assert.equal(weeks.filter(week => !week.independentExchange).length, program.liveSessionCount);
  const exchange = weeks.filter(week => week.independentExchange);
  assert.equal(exchange.length, 1);
  assert.equal(exchange[0].number, program.independentExchangeWeek);
  assert.equal(exchange[0].live.length, 0);
  assert.equal(exchange[0].prerecorded.length, 0);
  const start = new Date(`${program.firstModuleDate}T00:00:00Z`);
  const final = new Date(`${program.finalLiveDate}T00:00:00Z`);
  assert.equal((final - start) / 86400000 + 1, program.durationWeeks * 7);
  assert.equal(program.independentExchangeStarts, "2027-04-29");
  assert.equal(program.independentExchangeEnds, "2027-05-05");
  assert.equal(program.finalLiveDate, "2027-06-02");
});
