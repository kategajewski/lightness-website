import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import test from "node:test";
import ts from "typescript";
import * as jsx from "react/jsx-runtime";

function load(file, dependencies = {}) {
  const source = ts.transpileModule(fs.readFileSync(new URL(file, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  const context = { exports: {}, Date, Intl, TextEncoder, URL, Response, require(name) {
    if (name === "react/jsx-runtime") return jsx;
    assert.ok(name in dependencies, `Unexpected calendar dependency: ${name}`);
    return dependencies[name];
  } };
  vm.runInNewContext(source, context);
  return context.exports;
}

const program = load("../src/lib/reiki-master-program.ts");
const schedule = load("../src/lib/reiki-master-schedule.ts", { "@/lib/reiki-master-program": program });
const calendar = load("../src/lib/reiki-master-calendar.ts", { "@/lib/reiki-master-schedule": schedule });
const weeks = schedule.reikiMasterSchedule;
const calls = weeks.filter(week => !week.independentExchange);
const expectedDates = ["2027-02-03", "2027-02-10", "2027-02-17", "2027-02-24", "2027-03-03", "2027-03-10", "2027-03-17", "2027-03-24", "2027-03-31", "2027-04-07", "2027-04-14", "2027-04-21", "2027-04-28", "2027-05-12", "2027-05-19", "2027-05-26", "2027-06-02"];
const generatedAt = new Date("2026-12-14T17:00:00.000Z");

function localParts(instant) {
  return Object.fromEntries(new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23", weekday: "long",
  }).formatToParts(new Date(instant)).map(part => [part.type, part.value]));
}

test("18 Thursday-to-Wednesday weeks contain exactly the 17 approved live dates", () => {
  assert.equal(weeks.length, 18);
  assert.deepEqual(Array.from(calls, week => week.liveDate), expectedDates);
  assert.equal(weeks[0].startsOn, "2027-01-28");
  assert.equal(weeks[0].liveDate, "2027-02-03");
  assert.equal(weeks.at(-1).endsOn, "2027-06-02");
  assert.equal(weeks.filter(week => week.lessonDate).length, 17);
  for (const [index, week] of weeks.entries()) {
    assert.equal(week.number, index + 1);
    assert.equal(new Date(`${week.startsOn}T12:00:00Z`).getUTCDay(), 4);
    assert.equal(new Date(`${week.endsOn}T12:00:00Z`).getUTCDay(), 3);
    assert.equal(Date.parse(week.endsOn) - Date.parse(week.startsOn), 6 * 86400000);
    if (index) assert.equal(Date.parse(week.startsOn) - Date.parse(weeks[index - 1].endsOn), 86400000);
  }
  assert.equal(calls[0].liveStartsAt, program.reikiMasterProgram.firstLiveStarts);
  assert.equal(calls[0].liveEndsAt, program.reikiMasterProgram.firstLiveEnds);
});

test("exchange week has neither a May 5 call nor a new required lesson", () => {
  const exchange = weeks.filter(week => week.independentExchange);
  assert.equal(exchange.length, 1);
  assert.equal(exchange[0].number, 14);
  assert.equal(exchange[0].startsOn, "2027-04-29");
  assert.equal(exchange[0].endsOn, "2027-05-05");
  for (const field of ["lessonDate", "liveDate", "liveStartsAt", "liveEndsAt"]) assert.equal(exchange[0][field], null);
  assert.ok(!calls.some(week => week.liveDate === "2027-05-05"));
});

test("all calls remain Wednesday 7–8 PM New York time across daylight saving", () => {
  for (const week of calls) {
    const start = localParts(week.liveStartsAt);
    const end = localParts(week.liveEndsAt);
    assert.equal(`${start.year}-${start.month}-${start.day}`, week.liveDate);
    assert.equal(start.weekday, "Wednesday");
    assert.equal(start.hour, "19"); assert.equal(start.minute, "00");
    assert.equal(end.hour, "20"); assert.equal(end.minute, "00");
    assert.equal(Date.parse(week.liveEndsAt) - Date.parse(week.liveStartsAt), 3600000);
  }
  assert.equal(calls.find(week => week.liveDate === "2027-03-10").liveStartsAt, "2027-03-11T00:00:00.000Z");
  assert.equal(calls.find(week => week.liveDate === "2027-03-17").liveStartsAt, "2027-03-17T23:00:00.000Z");
  assert.equal(calls.at(-1).liveStartsAt, "2027-06-02T23:00:00.000Z");
});

test("optional Bridge stays January 19 7–9 PM and is separate from Master weeks", () => {
  const bridge = schedule.reikiMasterOptionalBridgeSchedule;
  assert.equal(bridge.optional, true); assert.equal(bridge.date, "2027-01-19");
  const start = localParts(bridge.startsAt); const end = localParts(bridge.endsAt);
  assert.equal(start.weekday, "Tuesday"); assert.equal(start.day, "19");
  assert.equal(start.hour, "19"); assert.equal(end.hour, "21");
  assert.equal(Date.parse(bridge.endsAt) - Date.parse(bridge.startsAt), 7200000);
  assert.ok(!calls.some(week => week.liveStartsAt === bridge.startsAt));
});

test("date-only labels do not shift days and week ranges stay readable across months", () => {
  assert.equal(schedule.formatReikiMasterScheduleDate("2027-01-28"), "Jan 28");
  assert.equal(schedule.formatReikiMasterScheduleDate("2027-01-19", true), "January 19");
  assert.equal(schedule.formatReikiMasterWeekRange(weeks[0]), "Jan 28–Feb 3");
  assert.equal(schedule.formatReikiMasterWeekRange(weeks[1]), "Feb 4–10");
  assert.equal(schedule.formatReikiMasterWeekRange(weeks[13]), "Apr 29–May 5");
});

test("Master calendar contains 17 timed calls plus one transparent exchange reminder without private details", () => {
  const file = calendar.createReikiMasterCalendarFile("master", generatedAt);
  const content = file.content.replace(/\r\n /g, "");
  assert.equal((content.match(/BEGIN:VEVENT/g) || []).length, 18);
  assert.equal((content.match(/^DTSTART:\d{8}T/gm) || []).length, 17);
  assert.match(content, /DTSTART;VALUE=DATE:20270429\r\nDTEND;VALUE=DATE:20270506/);
  assert.match(content, /No live class or new required prerecorded lesson this week/);
  assert.match(content, /TRANSP:TRANSPARENT/);
  assert.match(content, /DTSTART:20270311T000000Z/);
  assert.match(content, /DTSTART:20270317T230000Z/);
  assert.ok(!content.includes("DTSTART:20270505"));
  assert.ok(!content.includes("optional-bridge"));
  assert.equal(new Set(content.match(/^UID:.+$/gm)).size, 18);
  assert.ok(!/meet\.google|zoom\.|^URL:|^LOCATION:|^ATTENDEE:|Ignition|Practitioner Placement/m.test(content));
  assert.ok(file.content.endsWith("\r\n"));
  assert.ok(!/(?<!\r)\n/.test(file.content));
  for (const line of file.content.split("\r\n")) assert.ok(Buffer.byteLength(line, "utf8") <= 75);
});

test("separate Bridge calendar has only its optional two-hour event", () => {
  const file = calendar.createReikiMasterCalendarFile("bridge", generatedAt);
  const content = file.content.replace(/\r\n /g, "");
  assert.equal((content.match(/BEGIN:VEVENT/g) || []).length, 1);
  assert.match(content, /DTSTART:20270120T000000Z\r\nDTEND:20270120T020000Z/);
  assert.match(content, /optional Holy Fire® III Bridge Training/);
  assert.ok(!content.includes("reiki-master-2027-week-"));
  assert.notEqual(file.filename, calendar.createReikiMasterCalendarFile("master", generatedAt).filename);
});

function elements(node) {
  if (Array.isArray(node)) return node.flatMap(elements);
  if (!node || typeof node !== "object" || !node.props) return [];
  return [node, ...elements(node.props.children)];
}
function text(node) {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(text).join(" ");
  return node?.props ? text(node.props.children) : "";
}

test("shared calendar uses table headers and clear exchange text without importing private teaching content", () => {
  const component = load("../src/components/reiki-master-class-calendar.tsx", { "@/lib/reiki-master-schedule": schedule });
  const tree = component.ReikiMasterClassCalendar(); const nodes = elements(tree);
  assert.equal(nodes.filter(node => node.type === "th" && node.props.scope === "col").length, 3);
  assert.equal(nodes.filter(node => node.type === "th" && node.props.scope === "row").length, 18);
  assert.equal(nodes.filter(node => node.type === "caption").length, 1);
  const exchange = nodes.find(node => node.type === "tr" && text(node).includes("Independent exchange"));
  assert.match(text(exchange), /No new lesson.*No live class/);
  assert.match(text(tree), /daylight saving time/);
  assert.match(text(tree), /Bridge Training is not required/);
  const downloads = nodes.filter(node => node.type === "a");
  assert.ok(downloads.every(node => Object.hasOwn(node.props, "download")));
  assert.ok(!/Ignition|Aura|Psychic Surgery/.test(text(tree)));
});

test("public calendar GET returns attachment data without auth or enrollment side effects", async () => {
  const route = load("../src/app/api/calendar/reiki-master-program/route.ts", { "@/lib/reiki-master-calendar": calendar });
  for (const query of ["", "?training=bridge"]) {
    const response = route.GET(new Request(`https://example.test/api/calendar/reiki-master-program${query}`));
    assert.equal(response.status, 200);
    assert.match(response.headers.get("Content-Disposition"), /^attachment; filename="reiki-rising-[a-z-]+-2027\.ics"$/);
    assert.match(response.headers.get("Content-Type"), /^text\/calendar/);
    assert.equal(response.headers.get("X-Content-Type-Options"), "nosniff");
    assert.ok((await response.text()).startsWith("BEGIN:VCALENDAR\r\n"));
  }
});
