import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import crypto from "node:crypto";
import { test } from "node:test";
import ts from "typescript";

function load(file, dependencies, globals = {}) {
  const source = ts.transpileModule(fs.readFileSync(new URL(file, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const context = { exports: {}, URL, Response, Date, ...globals, require(name) {
    assert.ok(Object.hasOwn(dependencies, name), `Unexpected import: ${name}`);
    return dependencies[name];
  } };
  vm.runInNewContext(source, context);
  return context.exports;
}

const testEnv = { BUNNY_STREAM_EMBED_TOKEN_KEY: "test-only-signing-key" };
const videos = load("../src/lib/reiki-rising-videos.ts", { "server-only": {}, "node:crypto": crypto }, { process: { env: testEnv } });
const member = load("../src/lib/member-access.ts", {
  react: { cache: (fn) => fn },
  "@/lib/site": { isAdminEmail: (email) => email === "admin@example.com" },
  "@/lib/supabase/server": {},
});
const modules = videos.reikiRisingModules;

test("all release boundaries are exact and scheduled modules remain Sunday midnight New York, including DST", () => {
  assert.equal(modules.length, 10);
  for (const [index, module] of modules.entries()) {
    const date = new Date(module.releaseAt);
    const parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "long", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(date);
    const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
    if (index !== 2 && index !== 4 && index !== 6 && index !== 9) {
      assert.equal(values.weekday, "Sunday");
      assert.equal(values.hour, "00");
      assert.equal(values.minute, "00");
      assert.equal(date.getUTCHours(), index <= 5 ? 4 : 5);
    }
    assert.equal(videos.isModuleReleased(module, date.getTime() - 1), false);
    assert.equal(videos.isModuleReleased(module, date.getTime()), true);
    assert.equal(videos.isModuleReleased(module, Date.parse("2027-01-01")), true);
    assert.equal(videos.isModuleReleased(module, NaN), false);
  }
});

test("the four Module 1 lessons stay ordered", () => {
  assert.equal(modules[0].lessons.map(l => l.slug).join(","), "what-is-reiki,holy-fire-reiki,science-behind-reiki,history-of-reiki");
  assert.equal(new Set(modules[0].lessons.map(l => l.videoId)).size, 4);
  assert.equal(videos.findReikiLesson("__proto__"), null);
  assert.equal(videos.findReikiLesson("../../private"), null);
});

test("Module 2 has eleven distinct lessons in teaching order with valid playback metadata", () => {
  assert.equal(modules[1].lessons.map(l => l.title).join(","), "Intro to Energy Anatomy,Chakras,Root Chakra,Sacral Chakra,Solar Plexus Chakra,Heart Chakra,Throat Chakra,Third Eye Chakra,Crown Chakra,Meridians,Aura");
  const lessons = [...modules, ...videos.reikiRisingReplays].flatMap(m => m.lessons);
  assert.equal(new Set(lessons.map(l => l.slug)).size, lessons.length);
  assert.equal(new Set(lessons.map(l => l.videoId)).size, lessons.length);
  for (const lesson of modules[1].lessons) {
    assert.match(lesson.videoId, /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/);
    assert.match(lesson.duration, /^\d+:[0-5]\d$/);
    assert.equal(videos.findReikiLesson(lesson.slug).module.date, "October 4, 2026");
  }
});

test("Module 3 teaches Grounding before Shielding", () => {
  assert.equal(modules[2].lessons.map(l => l.slug).join(","), "grounding,shielding");
  assert.equal(modules[2].lessons.map(l => l.title).join(","), "Grounding,Shielding");
  for (const lesson of modules[2].lessons) {
    assert.match(lesson.videoId, /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/);
    assert.match(lesson.duration, /^\d+:[0-5]\d$/);
    assert.equal(videos.findReikiLesson(lesson.slug).module.date, "October 11, 2026");
  }
});

test("Module 7 contains the three Level 2 symbol practices in teaching order", () => {
  assert.equal(modules[6].date, "November 8, 2026");
  assert.equal(modules[6].releaseAt, "2026-11-07T00:00:00-05:00");
  const expected = [
    ["sei-he-ki", "Sei He Ki", "98202c3a-98ca-4d6b-80e2-5d175c981a7b", "18:17"],
    ["koki-ho", "Koki Ho", "d400a036-61d1-4d9d-8ad6-285f633d4a7a", "9:19"],
    ["gyoshi-ho", "Gyoshi Ho", "df37f195-a11c-4bae-b7d4-7dcac4bbbca1", "8:02"],
  ];
  for (const [index, [slug, title, videoId, duration]] of expected.entries()) {
    const lesson = modules[6].lessons[index];
    assert.equal(lesson.slug, slug);
    assert.equal(lesson.title, title);
    assert.equal(lesson.videoId, videoId);
    assert.equal(lesson.duration, duration);
    assert.equal(videos.findReikiLesson(slug).module, modules[6]);
  }
});

test("Module 4 has six approved lessons in the requested order with verified durations", () => {
  assert.equal(modules[3].date, "October 18, 2026");
  assert.equal(modules[3].releaseAt, "2026-10-18T00:00:00-04:00");
  const expected = [
    ["importance-of-self-reiki", "The Importance of Self-Reiki", "8:19"],
    ["three-pillars-of-reiki", "3 Pillars of Reiki", "3:38"],
    ["preparing-for-a-reiki-session", "Preparing for a Reiki Session", "2:35"],
    ["byosen-scanning", "Byosen Scanning", "6:09"],
    ["self-reiki-hand-positions", "Self-Reiki Hand Positions", "6:54"],
    ["how-to-end-a-reiki-session", "How to End a Reiki Session", "6:30"],
  ];
  assert.equal(modules[3].lessons.length, expected.length);
  for (const [index, [slug, title, duration]] of expected.entries()) {
    const lesson = modules[3].lessons[index];
    assert.equal(lesson.slug, slug);
    assert.equal(lesson.title, title);
    assert.equal(lesson.duration, duration);
    assert.match(lesson.videoId, /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/);
    assert.equal(videos.findReikiLesson(slug).module, modules[3]);
  }
});

test("Module 5 has all four new lessons in teaching order with verified durations", () => {
  assert.equal(modules[4].date, "October 25, 2026");
  assert.equal(modules[4].releaseAt, "2026-10-24T23:40:14-04:00");
  const expected = [
    ["preparing-to-share-reiki-with-others", "Preparing to Share Reiki with Others", "4:28"],
    ["hand-positions-for-sharing-reiki-with-others", "Hand Positions for Sharing Reiki with Others", "9:58"],
    ["sealing-a-reiki-session-with-others", "Sealing a Reiki Session with Others", "10:21"],
    ["reiki-for-animals-and-plants", "Reiki for Animals and Plants", "11:13"],
  ];
  assert.equal(modules[4].lessons.length, expected.length);
  for (const [index, [slug, title, duration]] of expected.entries()) {
    const lesson = modules[4].lessons[index];
    assert.equal(lesson.slug, slug);
    assert.equal(lesson.title, title);
    assert.equal(lesson.duration, duration);
    assert.match(lesson.videoId, /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/);
    assert.equal(videos.findReikiLesson(slug).module, modules[4]);
  }
});

test("Module 6 teaches Intro to Symbols before Cho Ku Rei with the verified source metadata", () => {
  assert.equal(modules[5].date, "November 1, 2026");
  assert.equal(modules[5].releaseAt, "2026-11-01T00:00:00-04:00");
  assert.equal(modules[5].title, "Reiki symbols and Cho Ku Rei");
  const expected = [
    ["intro-to-symbols", "Intro to Symbols", "42d29c33-9679-4b7f-b02c-ed91739d75ec", "9:01"],
    ["cho-ku-rei", "Cho Ku Rei", "b392e04c-cf6d-43da-8057-6e7a9dbbf556", "18:34"],
  ];
  assert.equal(modules[5].lessons.length, expected.length);
  for (const [index, [slug, title, videoId, duration]] of expected.entries()) {
    const lesson = modules[5].lessons[index];
    assert.equal(lesson.slug, slug);
    assert.equal(lesson.title, title);
    assert.equal(lesson.videoId, videoId);
    assert.equal(lesson.duration, duration);
    assert.equal(videos.findReikiLesson(slug).module, modules[5]);
  }
});

test("tokens use the Bunny SHA256 contract, expire in two hours and never contain the secret", () => {
  const now = Date.parse("2026-09-27T04:00:00Z");
  const id = modules[0].lessons[0].videoId;
  const url = new URL(videos.createReikiPlaybackUrl(id, now));
  const expires = Math.floor(now / 1000) + 7200;
  assert.equal(url.origin, "https://player.mediadelivery.net");
  assert.equal(url.pathname, `/embed/762439/${id}`);
  assert.equal(url.searchParams.get("expires"), String(expires));
  assert.equal(url.searchParams.get("token"), crypto.createHash("sha256").update(`test-only-signing-key${id}${expires}`).digest("hex"));
  assert.ok(!url.toString().includes(testEnv.BUNNY_STREAM_EMBED_TOKEN_KEY));
});

function endpoint({ email = "student@example.com", cohort = "reiki-rising-fall-2026", status = "active", now = "2026-09-27T04:00:00Z", preview = false, slug = "what-is-reiki", configured = true } = {}) {
  const clock = Date.parse(now);
  const route = load("../src/app/library/reiki-rising-fall-2026/videos/[lesson]/route.ts", {
    "@/lib/member-access": {
      canAccessReikiRisingFall2026: member.canAccessReikiRisingFall2026,
      getCurrentUserWithAccess: async () => ({ user: email ? { email } : null, accessRows: [{ offer_slug: cohort, access_status: status }] }),
    },
    "@/lib/site": { isAdminEmail: email => email === "admin@example.com" },
    "@/lib/reiki-rising-videos": { ...videos, isModuleReleased: m => videos.isModuleReleased(m, clock), createReikiPlaybackUrl: id => configured ? videos.createReikiPlaybackUrl(id, clock) : null },
  });
  return route.GET(new Request(`https://bethelightness.com/library/reiki-rising-fall-2026/videos/${slug}${preview ? "?preview=1" : ""}`), { params: Promise.resolve({ lesson: slug }) });
}

test("Module 8 teaches Hon Sha Ze Sho Nen before the steps and all three new recordings stay cohort protected", async () => {
  const moduleEight = modules[7];
  assert.equal(moduleEight.date, "November 15, 2026");
  assert.equal(moduleEight.lessons.map(lesson => lesson.slug).join(","), "hon-sha-ze-sho-nen,steps-for-sending-distant-reiki");

  const replay = videos.reikiRisingReplays.find(item => item.date === "November 11, 2026");
  assert.ok(replay);
  assert.equal(replay.lessons.length, 1);
  assert.equal(replay.lessons[0].slug, "live-call-2026-11-11");

  const expectedVideoIds = {
    "hon-sha-ze-sho-nen": "401530e4-3efd-4568-9268-91ee70ed4fda",
    "steps-for-sending-distant-reiki": "c5a8aab9-b808-43b0-8a16-24adb574cff2",
    "live-call-2026-11-11": "c9f3b59e-c4e0-49bb-878b-7d337d226309",
  };

  for (const release of [moduleEight, replay]) {
    const releaseAt = Date.parse(release.releaseAt);
    const before = new Date(releaseAt - 1).toISOString();
    const now = new Date(releaseAt).toISOString();
    for (const { slug } of release.lessons) {
      assert.equal((await endpoint({ slug, now: before })).status, 403);
      const response = await endpoint({ slug, now });
      assert.equal(response.status, 200);
      assert.equal(new URL((await response.json()).url).pathname, `/embed/762439/${expectedVideoIds[slug]}`);
      assert.equal((await endpoint({ slug, now, email: "" })).status, 401);
      assert.equal((await endpoint({ slug, now, cohort: "reiki-rising-spring-2026" })).status, 403);
    }
  }
});

test("unauthenticated, wrong cohort and inactive students cannot obtain tokens even with preview", async () => {
  for (const [overrides, status] of [[{ email: "" }, 401], [{ cohort: "reiki-rising-spring-2026" }, 403], [{ status: "inactive" }, 403]]) {
    const response = await endpoint({ ...overrides, preview: true });
    assert.equal(response.status, status);
    assert.ok(!(await response.json()).url);
    assert.match(response.headers.get("cache-control"), /private, no-store/);
  }
});

test("November 18 replay unlocks on November 19 for active Fall 2026 students", async () => {
  const slug = "live-call-2026-11-18";
  const before = "2026-11-19T04:59:59.999Z";
  const now = "2026-11-19T05:00:00Z";
  assert.equal((await endpoint({ slug, now: before })).status, 403);
  const response = await endpoint({ slug, now });
  assert.equal(response.status, 200);
  assert.equal(new URL((await response.json()).url).pathname, "/embed/762439/b5e8a4ea-bc44-4ad4-9ebc-a09cca8d25b3");
  for (const [overrides, status] of [[{ email: "" }, 401], [{ cohort: "reiki-rising-spring-2026" }, 403], [{ status: "inactive" }, 403], [{ configured: false }, 503]]) {
    const blocked = await endpoint({ slug, now, ...overrides });
    assert.equal(blocked.status, status);
    assert.ok(!(await blocked.json()).url);
  }
});

test("November 4 and November 25 class replays keep their exact playback metadata and cohort protection", async () => {
  const recordings = [
    ["live-call-2026-11-04", "2026-11-05T00:00:00-05:00", "4a3bd9aa-a6d7-4d28-b539-c342056b52b4"],
    ["live-call-2026-11-25", "2026-11-26T00:00:00-05:00", "a9c0528e-9fd1-442c-91ba-e9e32de33909"],
  ];
  for (const [slug, releaseAt, videoId] of recordings) {
    const match = videos.findReikiLesson(slug);
    assert.ok(match);
    assert.equal(match.module.releaseAt, releaseAt);
    const now = new Date(releaseAt).toISOString();
    const before = new Date(Date.parse(releaseAt) - 1).toISOString();
    assert.equal((await endpoint({ slug, now: before })).status, 403);
    const response = await endpoint({ slug, now });
    assert.equal(response.status, 200);
    assert.equal(new URL((await response.json()).url).pathname, `/embed/762439/${videoId}`);
    assert.match(response.headers.get("cache-control"), /private, no-store/);
    for (const [overrides, status] of [[{ email: "" }, 401], [{ cohort: "reiki-rising-spring-2026" }, 403], [{ status: "inactive" }, 403], [{ configured: false }, 503]]) {
      const blocked = await endpoint({ slug, now, ...overrides });
      assert.equal(blocked.status, status);
      assert.ok(!(await blocked.json()).url);
    }
  }
});

test("the final December 2 class replay opens immediately for the active Fall 2026 cohort", async () => {
  const slug = "live-call-2026-12-02";
  const before = "2026-12-02T04:59:59.999Z";
  const now = "2026-12-02T05:00:00Z";
  assert.equal((await endpoint({ slug, now: before })).status, 403);
  const response = await endpoint({ slug, now });
  assert.equal(response.status, 200);
  assert.equal(new URL((await response.json()).url).pathname, "/embed/762439/eb5cf1d1-fdc9-49a1-978e-ca3954489b32");
  assert.match(response.headers.get("cache-control"), /private, no-store/);
  for (const [overrides, status] of [[{ email: "" }, 401], [{ cohort: "reiki-rising-spring-2026" }, 403], [{ status: "inactive" }, 403], [{ configured: false }, 503]]) {
    const blocked = await endpoint({ slug, now, preview: true, ...overrides });
    assert.equal(blocked.status, status);
    assert.ok(!(await blocked.json()).url);
  }
});

test("Week 9 lessons unlock November 22 and remain protected for the Fall 2026 cohort", async () => {
  const moduleNine = modules[8];
  const before = "2026-11-22T04:59:59.999Z";
  const now = "2026-11-22T05:00:00Z";
  assert.equal(moduleNine.date, "November 22, 2026");
  assert.equal(moduleNine.lessons.map(lesson => lesson.slug).join(","), "conducting-a-full-reiki-session-with-symbols,reiki-client-intake-forms");

  for (const lesson of moduleNine.lessons) {
    assert.equal(videos.findReikiLesson(lesson.slug).module, moduleNine);
    assert.equal((await endpoint({ slug: lesson.slug, now: before })).status, 403);
    const response = await endpoint({ slug: lesson.slug, now });
    assert.equal(response.status, 200);
    assert.equal(new URL((await response.json()).url).pathname, `/embed/762439/${lesson.videoId}`);
    for (const [overrides, status] of [[{ email: "" }, 401], [{ cohort: "reiki-rising-spring-2026" }, 403], [{ status: "inactive" }, 403], [{ configured: false }, 503]]) {
      const blocked = await endpoint({ slug: lesson.slug, now, ...overrides });
      assert.equal(blocked.status, status);
      assert.ok(!(await blocked.json()).url);
    }
  }
});

test("Week 10 bonus lessons open early November 28 in order and stay cohort protected", async () => {
  const moduleTen = modules[9];
  const before = "2026-11-28T04:59:59.999Z";
  const now = "2026-11-28T05:00:00Z";
  assert.equal(moduleTen.releaseAt, "2026-11-28T00:00:00-05:00");
  assert.equal(moduleTen.lessons.map(lesson => lesson.slug).join(","), "bonus-aura-clearing-psychic-surgery,bonus-after-training-and-business-questions");
  const videoIds = ["e21da14d-1f27-4b57-a4ee-fa4725cba387", "b4ad15ef-e913-4c95-bc87-177e5c08e9c3"];
  for (const [index, lesson] of moduleTen.lessons.entries()) {
    assert.equal((await endpoint({ slug: lesson.slug, now: before })).status, 403);
    const response = await endpoint({ slug: lesson.slug, now });
    assert.equal(response.status, 200);
    assert.equal(new URL((await response.json()).url).pathname, `/embed/762439/${videoIds[index]}`);
    for (const [overrides, status] of [[{ email: "" }, 401], [{ cohort: "reiki-rising-spring-2026" }, 403], [{ status: "inactive" }, 403], [{ configured: false }, 503]]) {
      const blocked = await endpoint({ slug: lesson.slug, now, ...overrides });
      assert.equal(blocked.status, status);
      assert.ok(!(await blocked.json()).url);
    }
  }
});

test("students stay locked until the exact boundary; admin previews do not unlock students", async () => {
  const before = "2026-09-27T03:59:59.999Z";
  assert.equal((await endpoint({ now: before })).status, 403);
  assert.equal((await endpoint({ now: before, preview: true })).status, 403);
  assert.equal((await endpoint({ now: before, preview: true, email: "admin@example.com" })).status, 200);
  assert.equal((await endpoint({ now: before, email: "admin@example.com" })).status, 403);
  for (const lesson of modules[0].lessons) {
    const response = await endpoint({ slug: lesson.slug });
    assert.equal(response.status, 200);
    assert.ok((await response.json()).url.includes(lesson.videoId));
    assert.equal(response.headers.get("vary"), "Cookie");
  }
});

test("every Module 2 lesson unlocks at October 4 midnight Eastern and remains cohort protected", async () => {
  const before = "2026-10-04T03:59:59.999Z";
  const now = "2026-10-04T04:00:00Z";
  assert.equal(modules[1].releaseAt, "2026-10-04T00:00:00-04:00");
  for (const { slug, videoId } of modules[1].lessons) {
    for (const preview of [false, true]) {
      const locked = await endpoint({ slug, now: before, preview });
      assert.equal(locked.status, 403);
      assert.ok(!(await locked.json()).url);
    }
    assert.equal((await endpoint({ slug, now: before, email: "admin@example.com", preview: true })).status, 200);
    const response = await endpoint({ slug, now });
    assert.equal(response.status, 200);
    assert.equal(new URL((await response.json()).url).pathname, `/embed/762439/${videoId}`);
    assert.match(response.headers.get("cache-control"), /private, no-store/);
    assert.equal(response.headers.get("vary"), "Cookie");
    for (const [overrides, status] of [[{ email: "" }, 401], [{ cohort: "reiki-rising-spring-2026" }, 403], [{ status: "inactive" }, 403]]) {
      const blocked = await endpoint({ slug, now, preview: true, ...overrides });
      assert.equal(blocked.status, status);
      assert.ok(!(await blocked.json()).url);
    }
    const unavailable = await endpoint({ slug, now, configured: false });
    assert.equal(unavailable.status, 503);
    assert.ok(!(await unavailable.json()).url);
  }
});

test("both Module 3 lessons open early on October 10 for active Fall 2026 students", async () => {
  const before = "2026-10-11T03:28:46.999Z";
  const now = "2026-10-11T03:28:47Z";
  assert.equal(modules[2].releaseAt, "2026-10-10T23:28:47-04:00");
  assert.equal(modules[2].lessons.length, 2);
  for (const { slug, videoId } of modules[2].lessons) {
    for (const preview of [false, true]) {
      const locked = await endpoint({ slug, now: before, preview });
      assert.equal(locked.status, 403);
      assert.ok(!(await locked.json()).url);
      assert.match(locked.headers.get("cache-control"), /private, no-store/);
    }
    assert.equal((await endpoint({ slug, now: before, email: "admin@example.com" })).status, 403);
    assert.equal((await endpoint({ slug, now: before, email: "admin@example.com", preview: true })).status, 200);
    const response = await endpoint({ slug, now });
    assert.equal(response.status, 200);
    assert.equal(new URL((await response.json()).url).pathname, `/embed/762439/${videoId}`);
    assert.match(response.headers.get("cache-control"), /private, no-store/);
    assert.equal(response.headers.get("vary"), "Cookie");
    assert.equal(response.headers.get("x-robots-tag"), "noindex, nofollow, noarchive");
    for (const preview of [false, true]) {
      for (const [overrides, status] of [[{ email: "" }, 401], [{ cohort: "reiki-rising-spring-2026" }, 403], [{ status: "inactive" }, 403]]) {
        const blocked = await endpoint({ slug, now, preview, ...overrides });
        assert.equal(blocked.status, status);
        assert.ok(!(await blocked.json()).url);
      }
    }
    const unavailable = await endpoint({ slug, now, configured: false });
    assert.equal(unavailable.status, 503);
    assert.ok(!(await unavailable.json()).url);
  }
  for (const { slug } of modules.slice(0, 2).flatMap(module => module.lessons)) {
    assert.equal((await endpoint({ slug, now })).status, 200);
  }
});

test("all six Module 4 lessons unlock at October 18 midnight Eastern with protected playback", async () => {
  const before = "2026-10-18T03:59:59.999Z";
  const now = "2026-10-18T04:00:00Z";
  assert.equal(modules[3].lessons.length, 6);
  for (const { slug, videoId } of modules[3].lessons) {
    for (const preview of [false, true]) {
      const locked = await endpoint({ slug, now: before, preview });
      assert.equal(locked.status, 403);
      assert.ok(!(await locked.json()).url);
    }
    assert.equal((await endpoint({ slug, now: before, email: "admin@example.com" })).status, 403);
    assert.equal((await endpoint({ slug, now: before, email: "admin@example.com", preview: true })).status, 200);

    const response = await endpoint({ slug, now });
    assert.equal(response.status, 200);
    const url = new URL((await response.json()).url);
    assert.equal(url.origin, "https://player.mediadelivery.net");
    assert.equal(url.pathname, `/embed/762439/${videoId}`);
    assert.ok(url.searchParams.get("token"));
    assert.equal(url.searchParams.get("expires"), String(Date.parse(now) / 1000 + 7200));
    assert.match(response.headers.get("cache-control"), /private, no-store/);
    assert.equal(response.headers.get("vary"), "Cookie");
    assert.equal(response.headers.get("x-robots-tag"), "noindex, nofollow, noarchive");

    for (const preview of [false, true]) {
      for (const [overrides, status] of [[{ email: "" }, 401], [{ cohort: "reiki-rising-spring-2026" }, 403], [{ status: "inactive" }, 403]]) {
        const blocked = await endpoint({ slug, now, preview, ...overrides });
        assert.equal(blocked.status, status);
        assert.ok(!(await blocked.json()).url);
        assert.match(blocked.headers.get("cache-control"), /private, no-store/);
      }
    }
  }
  const unavailable = await endpoint({ slug: modules[3].lessons[0].slug, now, configured: false });
  assert.equal(unavailable.status, 503);
  assert.ok(!(await unavailable.json()).url);
});

test("all four Module 5 lessons open early on October 24 with protected playback", async () => {
  const before = "2026-10-25T03:40:13.999Z";
  const now = "2026-10-25T03:40:14Z";
  const expires = String(Date.parse(now) / 1000 + 7200);
  assert.equal(modules[4].lessons.length, 4);
  for (const { slug, videoId } of modules[4].lessons) {
    for (const preview of [false, true]) {
      const locked = await endpoint({ slug, now: before, preview });
      assert.equal(locked.status, 403);
      assert.ok(!(await locked.json()).url);
      assert.match(locked.headers.get("cache-control"), /private, no-store/);
    }
    assert.equal((await endpoint({ slug, now: before, email: "admin@example.com" })).status, 403);
    const adminPreview = await endpoint({ slug, now: before, email: "admin@example.com", preview: true });
    assert.equal(adminPreview.status, 200);
    assert.equal(new URL((await adminPreview.json()).url).pathname, `/embed/762439/${videoId}`);

    for (const preview of [false, true]) {
      const response = await endpoint({ slug, now, preview });
      assert.equal(response.status, 200);
      const url = new URL((await response.json()).url);
      assert.equal(url.origin, "https://player.mediadelivery.net");
      assert.equal(url.pathname, `/embed/762439/${videoId}`);
      assert.equal(url.searchParams.get("expires"), expires);
      assert.equal(url.searchParams.get("token"), crypto.createHash("sha256").update(`${testEnv.BUNNY_STREAM_EMBED_TOKEN_KEY}${videoId}${expires}`).digest("hex"));
      assert.ok(!url.toString().includes(testEnv.BUNNY_STREAM_EMBED_TOKEN_KEY));
      assert.match(response.headers.get("cache-control"), /private, no-store/);
      assert.equal(response.headers.get("vary"), "Cookie");
      assert.equal(response.headers.get("x-robots-tag"), "noindex, nofollow, noarchive");

      for (const [overrides, status] of [[{ email: "" }, 401], [{ cohort: "reiki-rising-spring-2026" }, 403], [{ status: "inactive" }, 403]]) {
        for (const time of [before, now]) {
          const blocked = await endpoint({ slug, now: time, preview, ...overrides });
          assert.equal(blocked.status, status);
          assert.ok(!(await blocked.json()).url);
          assert.match(blocked.headers.get("cache-control"), /private, no-store/);
          assert.equal(blocked.headers.get("vary"), "Cookie");
          assert.equal(blocked.headers.get("x-robots-tag"), "noindex, nofollow, noarchive");
        }
      }
    }
    const unavailable = await endpoint({ slug, now, configured: false });
    assert.equal(unavailable.status, 503);
    assert.ok(!(await unavailable.json()).url);
  }
});

test("both Module 6 lessons unlock at November 1 midnight EDT and remain cohort protected", async () => {
  const before = "2026-11-01T03:59:59.999Z";
  const now = "2026-11-01T04:00:00Z";
  const expires = String(Date.parse(now) / 1000 + 7200);
  assert.equal(modules[5].lessons.length, 2);
  for (const { slug, videoId } of modules[5].lessons) {
    for (const preview of [false, true]) {
      const locked = await endpoint({ slug, now: before, preview });
      assert.equal(locked.status, 403);
      assert.ok(!(await locked.json()).url);
      assert.match(locked.headers.get("cache-control"), /private, no-store/);
    }
    assert.equal((await endpoint({ slug, now: before, email: "admin@example.com" })).status, 403);
    const adminPreview = await endpoint({ slug, now: before, email: "admin@example.com", preview: true });
    assert.equal(adminPreview.status, 200);
    assert.equal(new URL((await adminPreview.json()).url).pathname, `/embed/762439/${videoId}`);

    for (const preview of [false, true]) {
      const response = await endpoint({ slug, now, preview });
      assert.equal(response.status, 200);
      const url = new URL((await response.json()).url);
      assert.equal(url.origin, "https://player.mediadelivery.net");
      assert.equal(url.pathname, `/embed/762439/${videoId}`);
      assert.equal(url.searchParams.get("expires"), expires);
      assert.equal(url.searchParams.get("token"), crypto.createHash("sha256").update(`${testEnv.BUNNY_STREAM_EMBED_TOKEN_KEY}${videoId}${expires}`).digest("hex"));
      assert.ok(!url.toString().includes(testEnv.BUNNY_STREAM_EMBED_TOKEN_KEY));
      assert.match(response.headers.get("cache-control"), /private, no-store/);
      assert.equal(response.headers.get("vary"), "Cookie");
      assert.equal(response.headers.get("x-robots-tag"), "noindex, nofollow, noarchive");

      for (const [overrides, status] of [[{ email: "" }, 401], [{ cohort: "reiki-rising-spring-2026" }, 403], [{ status: "inactive" }, 403]]) {
        for (const time of [before, now]) {
          const blocked = await endpoint({ slug, now: time, preview, ...overrides });
          assert.equal(blocked.status, status);
          assert.ok(!(await blocked.json()).url);
          assert.match(blocked.headers.get("cache-control"), /private, no-store/);
          assert.equal(blocked.headers.get("vary"), "Cookie");
          assert.equal(blocked.headers.get("x-robots-tag"), "noindex, nofollow, noarchive");
        }
      }
    }
    const unavailable = await endpoint({ slug, now, configured: false });
    assert.equal(unavailable.status, 503);
    assert.ok(!(await unavailable.json()).url);
  }
});

test("missing lesson or signing configuration fails closed", async () => {
  assert.equal((await endpoint({ slug: "__proto__" })).status, 404);
  const response = await endpoint({ configured: false });
  assert.equal(response.status, 503);
  assert.ok(!(await response.json()).url);
  const missing = load("../src/lib/reiki-rising-videos.ts", { "server-only": {}, "node:crypto": crypto }, { process: { env: {} } });
  assert.equal(missing.createReikiPlaybackUrl("any"), null);
});

test("September 30 replay is available only to active Fall 2026 students after release", async () => {
  const slug = "live-call-2026-09-30";
  const now = "2026-10-03T00:00:00Z";
  const response = await endpoint({ slug, now });
  assert.equal(response.status, 200);
  assert.ok((await response.json()).url.includes("5c5fa972-1d82-48e5-9ec1-2aa69818ff89"));
  for (const [overrides, status] of [[{ email: "" }, 401], [{ cohort: "reiki-rising-spring-2026" }, 403], [{ status: "inactive" }, 403], [{ now: "2026-10-01T00:00:00Z" }, 403]]) {
    const blocked = await endpoint({ slug, now, ...overrides });
    assert.equal(blocked.status, status);
    assert.ok(!(await blocked.json()).url);
  }
});

test("October 7 Week 2 replay unlocks at its exact boundary and remains cohort protected", async () => {
  const slug = "live-call-2026-10-07";
  const before = "2026-10-08T03:59:59.999Z";
  const now = "2026-10-08T04:00:00Z";
  const match = videos.findReikiLesson(slug);
  assert.ok(match, "Week 2 replay must have verified playback metadata");
  assert.ok(videos.reikiRisingReplays.includes(match.module));
  assert.equal(match.module.releaseAt, "2026-10-08T00:00:00-04:00");
  assert.match(match.lesson.videoId, /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/);

  for (const preview of [false, true]) {
    const locked = await endpoint({ slug, now: before, preview });
    assert.equal(locked.status, 403);
    assert.ok(!(await locked.json()).url);
    assert.match(locked.headers.get("cache-control"), /private, no-store/);
  }

  const response = await endpoint({ slug, now });
  assert.equal(response.status, 200);
  const url = new URL((await response.json()).url);
  assert.equal(url.origin, "https://player.mediadelivery.net");
  assert.equal(url.pathname, `/embed/762439/${match.lesson.videoId}`);
  assert.ok(url.searchParams.get("token"));
  assert.match(response.headers.get("cache-control"), /private, no-store/);
  assert.equal(response.headers.get("vary"), "Cookie");

  for (const preview of [false, true]) {
    for (const [overrides, status] of [[{ email: "" }, 401], [{ cohort: "reiki-rising-spring-2026" }, 403], [{ status: "inactive" }, 403]]) {
      const blocked = await endpoint({ slug, now, preview, ...overrides });
      assert.equal(blocked.status, status);
      assert.ok(!(await blocked.json()).url);
      assert.match(blocked.headers.get("cache-control"), /private, no-store/);
    }
  }

  const unavailable = await endpoint({ slug, now, configured: false });
  assert.equal(unavailable.status, 503);
  assert.ok(!(await unavailable.json()).url);
});

test("October 14 Week 3 replay unlocks at its exact boundary and remains cohort protected", async () => {
  const slug = "live-call-2026-10-14";
  const before = "2026-10-15T03:59:59.999Z";
  const now = "2026-10-15T04:00:00Z";
  const match = videos.findReikiLesson(slug);
  assert.ok(match, "Week 3 replay must have verified playback metadata");
  assert.ok(videos.reikiRisingReplays.includes(match.module));
  assert.equal(match.module.date, "October 14, 2026");
  assert.equal(match.module.releaseAt, "2026-10-15T00:00:00-04:00");
  assert.equal(match.lesson.title, "October 14: Week 3 Class Replay");
  assert.match(match.lesson.videoId, /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/);
  assert.ok(match.lesson.duration.trim(), "Week 3 replay must show its verified duration");

  for (const preview of [false, true]) {
    const locked = await endpoint({ slug, now: before, preview });
    assert.equal(locked.status, 403);
    assert.ok(!(await locked.json()).url);
    assert.match(locked.headers.get("cache-control"), /private, no-store/);
  }
  assert.equal((await endpoint({ slug, now: before, email: "admin@example.com" })).status, 403);
  assert.equal((await endpoint({ slug, now: before, email: "admin@example.com", preview: true })).status, 200);

  const response = await endpoint({ slug, now });
  assert.equal(response.status, 200);
  const url = new URL((await response.json()).url);
  assert.equal(url.origin, "https://player.mediadelivery.net");
  assert.equal(url.pathname, `/embed/762439/${match.lesson.videoId}`);
  assert.ok(url.searchParams.get("token"));
  assert.match(response.headers.get("cache-control"), /private, no-store/);
  assert.equal(response.headers.get("vary"), "Cookie");
  assert.equal(response.headers.get("x-robots-tag"), "noindex, nofollow, noarchive");

  for (const preview of [false, true]) {
    for (const [overrides, status] of [[{ email: "" }, 401], [{ cohort: "reiki-rising-spring-2026" }, 403], [{ status: "inactive" }, 403]]) {
      const blocked = await endpoint({ slug, now, preview, ...overrides });
      assert.equal(blocked.status, status);
      assert.ok(!(await blocked.json()).url);
      assert.match(blocked.headers.get("cache-control"), /private, no-store/);
    }
  }

  const unavailable = await endpoint({ slug, now, configured: false });
  assert.equal(unavailable.status, 503);
  assert.ok(!(await unavailable.json()).url);

  for (const replay of videos.reikiRisingReplays.filter(item => item !== match.module && Date.parse(item.releaseAt) <= Date.parse(now))) {
    for (const lesson of replay.lessons) {
      assert.equal((await endpoint({ slug: lesson.slug, now })).status, 200);
    }
  }
});

test("October 21 Week 4 replay unlocks at its exact boundary and remains cohort protected", async () => {
  const slug = "live-call-2026-10-21";
  const before = "2026-10-22T03:59:59.999Z";
  const now = "2026-10-22T04:00:00Z";
  const match = videos.findReikiLesson(slug);
  assert.ok(match, "Week 4 replay must have verified playback metadata");
  assert.equal(videos.reikiRisingReplays.length, 10);
  assert.equal(videos.reikiRisingReplays.map(replay => replay.lessons.map(lesson => lesson.slug).join(",")).join(","), "live-call-2026-09-30,live-call-2026-10-07,live-call-2026-10-14,live-call-2026-10-21,live-call-2026-10-28,live-call-2026-11-04,live-call-2026-11-11,live-call-2026-11-18,live-call-2026-11-25,live-call-2026-12-02");
  assert.equal(videos.reikiRisingReplays[3], match.module);
  assert.equal(match.module.date, "October 21, 2026");
  assert.equal(match.module.releaseAt, "2026-10-22T00:00:00-04:00");
  assert.equal(match.module.title, "Week 4 Class Replay");
  assert.equal(match.module.lessons.length, 1);
  assert.equal(match.lesson.title, "October 21: Week 4 Class Replay");
  assert.match(match.lesson.videoId, /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/);
  assert.equal(match.lesson.duration, "52 minutes 55 seconds");

  for (const preview of [false, true]) {
    const locked = await endpoint({ slug, now: before, preview });
    assert.equal(locked.status, 403);
    assert.ok(!(await locked.json()).url);
    assert.match(locked.headers.get("cache-control"), /private, no-store/);
  }
  assert.equal((await endpoint({ slug, now: before, email: "admin@example.com" })).status, 403);
  const adminPreview = await endpoint({ slug, now: before, email: "admin@example.com", preview: true });
  assert.equal(adminPreview.status, 200);
  assert.equal(new URL((await adminPreview.json()).url).pathname, `/embed/762439/${match.lesson.videoId}`);

  for (const preview of [false, true]) {
    const response = await endpoint({ slug, now, preview });
    assert.equal(response.status, 200);
    const url = new URL((await response.json()).url);
    const expires = String(Date.parse(now) / 1000 + 7200);
    assert.equal(url.origin, "https://player.mediadelivery.net");
    assert.equal(url.pathname, `/embed/762439/${match.lesson.videoId}`);
    assert.equal(url.searchParams.get("expires"), expires);
    assert.equal(url.searchParams.get("token"), crypto.createHash("sha256").update(`${testEnv.BUNNY_STREAM_EMBED_TOKEN_KEY}${match.lesson.videoId}${expires}`).digest("hex"));
    assert.ok(!url.toString().includes(testEnv.BUNNY_STREAM_EMBED_TOKEN_KEY));
    assert.match(response.headers.get("cache-control"), /private, no-store/);
    assert.equal(response.headers.get("vary"), "Cookie");
    assert.equal(response.headers.get("x-robots-tag"), "noindex, nofollow, noarchive");

    for (const [overrides, status] of [[{ email: "" }, 401], [{ cohort: "reiki-rising-spring-2026" }, 403], [{ status: "inactive" }, 403]]) {
      for (const time of [before, now]) {
        const blocked = await endpoint({ slug, now: time, preview, ...overrides });
        assert.equal(blocked.status, status);
        assert.ok(!(await blocked.json()).url);
        assert.match(blocked.headers.get("cache-control"), /private, no-store/);
        assert.equal(blocked.headers.get("vary"), "Cookie");
        assert.equal(blocked.headers.get("x-robots-tag"), "noindex, nofollow, noarchive");
      }
    }
  }

  const unavailable = await endpoint({ slug, now, configured: false });
  assert.equal(unavailable.status, 503);
  assert.ok(!(await unavailable.json()).url);

  for (const replay of videos.reikiRisingReplays.filter(item => item !== match.module && Date.parse(item.releaseAt) <= Date.parse(now))) {
    for (const lesson of replay.lessons) {
      assert.equal((await endpoint({ slug: lesson.slug, now })).status, 200);
    }
  }
});

test("October 28 Week 5 replay unlocks at October 29 midnight EDT with protected playback", async () => {
  const slug = "live-call-2026-10-28";
  const before = "2026-10-29T03:59:59.999Z";
  const now = "2026-10-29T04:00:00Z";
  const match = videos.findReikiLesson(slug);
  assert.ok(match, "Week 5 replay must have verified playback metadata");
  assert.equal(videos.reikiRisingReplays[4], match.module);
  assert.equal(match.module.date, "October 28, 2026");
  assert.equal(match.module.releaseAt, "2026-10-29T00:00:00-04:00");
  assert.equal(match.module.title, "Week 5 Class Replay");
  assert.equal(match.module.lessons.length, 1);
  assert.equal(match.lesson.title, "October 28: Week 5 Class Replay");
  assert.equal(match.lesson.videoId, "a4d024d8-7729-4b9c-8d57-480bbf93d5a7");
  assert.equal(match.lesson.duration, "1 hour 13 minutes 28 seconds");

  for (const preview of [false, true]) {
    const locked = await endpoint({ slug, now: before, preview });
    assert.equal(locked.status, 403);
    assert.ok(!(await locked.json()).url);
    assert.match(locked.headers.get("cache-control"), /private, no-store/);
  }
  assert.equal((await endpoint({ slug, now: before, email: "admin@example.com" })).status, 403);
  const adminPreview = await endpoint({ slug, now: before, email: "admin@example.com", preview: true });
  assert.equal(adminPreview.status, 200);
  assert.equal(new URL((await adminPreview.json()).url).pathname, "/embed/762439/" + match.lesson.videoId);

  for (const preview of [false, true]) {
    const response = await endpoint({ slug, now, preview });
    assert.equal(response.status, 200);
    const url = new URL((await response.json()).url);
    const expires = String(Date.parse(now) / 1000 + 7200);
    assert.equal(url.origin, "https://player.mediadelivery.net");
    assert.equal(url.pathname, "/embed/762439/" + match.lesson.videoId);
    assert.equal(url.searchParams.get("expires"), expires);
    assert.equal(url.searchParams.get("token"), crypto.createHash("sha256").update(testEnv.BUNNY_STREAM_EMBED_TOKEN_KEY + match.lesson.videoId + expires).digest("hex"));
    assert.ok(!url.toString().includes(testEnv.BUNNY_STREAM_EMBED_TOKEN_KEY));
    assert.match(response.headers.get("cache-control"), /private, no-store/);
    assert.equal(response.headers.get("vary"), "Cookie");
    assert.equal(response.headers.get("x-robots-tag"), "noindex, nofollow, noarchive");

    for (const [overrides, status] of [[{ email: "" }, 401], [{ cohort: "reiki-rising-spring-2026" }, 403], [{ status: "inactive" }, 403]]) {
      for (const time of [before, now]) {
        const blocked = await endpoint({ slug, now: time, preview, ...overrides });
        assert.equal(blocked.status, status);
        assert.ok(!(await blocked.json()).url);
        assert.match(blocked.headers.get("cache-control"), /private, no-store/);
        assert.equal(blocked.headers.get("vary"), "Cookie");
        assert.equal(blocked.headers.get("x-robots-tag"), "noindex, nofollow, noarchive");
      }
    }
  }

  const unavailable = await endpoint({ slug, now, configured: false });
  assert.equal(unavailable.status, 503);
  assert.ok(!(await unavailable.json()).url);

  for (const replay of videos.reikiRisingReplays.slice(0, 4)) {
    for (const lesson of replay.lessons) {
      assert.equal((await endpoint({ slug: lesson.slug, now })).status, 200);
    }
  }
});
