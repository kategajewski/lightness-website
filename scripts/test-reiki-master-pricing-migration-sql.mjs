import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import test from "node:test";

// A fresh local PostgreSQL fixture only. Historical migration suites deliberately
// keep their original prices; this suite explicitly installs the additive 009.
const require = createRequire(path.join(process.env.REIKI_MASTER_SQL_TEST_MODULE_ROOT || "/private/tmp/reiki-master-enrollment-test-runtime", "package.json"));
const { default: EmbeddedPostgres } = await import(require.resolve("embedded-postgres"));
const listener = net.createServer();
await new Promise((resolve, reject) => { listener.once("error", reject); listener.listen(0, "127.0.0.1", resolve); });
const port = listener.address().port;
await new Promise((resolve) => listener.close(resolve));
const directory = await mkdtemp(path.join(os.tmpdir(), "reiki-master-pricing-"));
const pg = new EmbeddedPostgres({ databaseDir: path.join(directory, "db"), port, user: "postgres", password: randomBytes(20).toString("hex"), persistent: false,
  postgresFlags: ["-c", "listen_addresses=127.0.0.1", "-c", `unix_socket_directories=${directory}`], onLog: () => {}, onError: () => {} });
await pg.initialise(); await pg.start();
const db = pg.getPgClient("postgres", "127.0.0.1"); await db.connect();
test.after(async () => { await db.end(); await pg.stop(); await rm(directory, { recursive: true, force: true }); });
await db.query("create role anon;create role authenticated;create role service_role bypassrls;create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text,metadata jsonb,unique(bucket_id,name));alter table storage.objects enable row level security;create table public.member_access(email text,offer_slug text,access_status text)");
for (const file of ["202612020001_reiki_master_founding_enrollment.sql", "202612020002_reiki_master_admission_reservations.sql", "202612020004_reiki_master_bridge.sql", "202612020005_reiki_master_payment_care.sql", "202612020006_reiki_master_payment_notifications_portal.sql", "202612020007_reiki_master_bridge_operations.sql", "202612030008_reiki_master_certificate_self_enrollment.sql"]) {
  await db.query(await readFile(new URL(`../supabase/migrations/${file}`, import.meta.url), "utf8"));
}
const migration = await readFile(new URL("../supabase/migrations/202612160009_reiki_master_installment_price_update.sql", import.meta.url), "utf8");
const cohort = "reiki-rising-master-2027-founding";
const hash = (value) => createHash("sha256").update(value).digest("hex");
const document = JSON.stringify({ version: "synthetic-pricing-009", policy: "Synthetic retained agreement for local pricing verification" });
const agreementHash = hash(document);
const acknowledgments = Object.fromEntries(["tuition", "payment_schedule", "refunds", "missed_payments", "attendance_certification", "bridge_requirements"].map((key) => [key, true]));
const row = async () => (await db.query("select * from public.reiki_master_cohorts where id=$1", [cohort])).rows[0];
const rpc = async (name, input) => (await db.query(`select public.${name}($1::jsonb) as result`, [JSON.stringify(input)])).rows[0].result;
async function rejectsMigration(pattern) {
  await assert.rejects(db.query(migration), pattern);
  await db.query("rollback");
}
test.beforeEach(async () => {
  await db.query("truncate public.reiki_master_certificate_applications,public.reiki_master_enrollment_reviews,public.reiki_master_checkout_holds,public.reiki_master_enrollments cascade;truncate storage.objects");
  await db.query("delete from public.reiki_master_cohorts where id<>$1", [cohort]);
  await db.query("update public.reiki_master_cohorts set checkout_approved=false,certificate_enrollment_approved=false,payment_care_approved=false,payment_portal_approved=false,enrollment_count=0,agreement_version=null,agreement_hash=null,early_full_cents=199700,regular_full_cents=219700,early_plan_total_cents=229700,regular_plan_total_cents=249700 where id=$1", [cohort]);
});
async function enable(phase = "early_bird") {
  await db.query("update public.reiki_master_cohorts set checkout_approved=true,certificate_enrollment_approved=true,agreement_version='synthetic-pricing-009',agreement_hash=$1,early_bird_ends_exclusive=now()+$2::interval,enrollment_ends_exclusive=now()+interval '2 hours' where id=$3", [agreementHash, phase === "early_bird" ? "1 hour" : "-1 hour", cohort]);
}
async function student() {
  const id = randomUUID();
  const value = { application_id: id, request_id: randomUUID(), cohort_id: cohort, student_name: "Synthetic Pricing Student", student_email: `${id}@example.test`, reiki_level: "reiki_2", teacher_lineage: "Synthetic local teacher", reiki2_completed_date: "2026-07-28", holy_fire_placements: "not_received", contact_consent: true, certificate_acknowledgment: true,
    certificate_bucket: "reiki-master-certificates", certificate_storage_key: `${cohort}/${id}/${randomUUID()}.pdf`, certificate_mime_type: "application/pdf", certificate_size_bytes: 48,
    certificate_sha256: hash(id), input_hash: hash(randomUUID()), invitation_token_hash: hash(randomUUID()), invitation_expires_at: new Date(Date.now() + 3600000).toISOString() };
  await db.query("insert into storage.objects(bucket_id,name,metadata) values($1,$2,$3)", [value.certificate_bucket, value.certificate_storage_key, { size: value.certificate_size_bytes, mimetype: value.certificate_mime_type }]);
  const accepted = await rpc("submit_reiki_master_certificate_application", value);
  return { ...value, review_id: accepted.review_id };
}
function holdInput(person, phase, option, total, first) {
  return { cohort_id: cohort, review_id: person.review_id, invitation_token_hash: person.invitation_token_hash, request_id: randomUUID(), payment_option: option,
    price_phase: phase, total_tuition_cents: total, initial_paid_cents: first, ack_price_phase: phase, ack_total_cents: total, stripe_livemode: false,
    agreement_version: "synthetic-pricing-009", agreement_hash: agreementHash, agreement_document: document, agreement_full_name: person.student_name, acknowledgments };
}

test("009 changes only two future plan totals, preserves other cohorts and leaves every gate closed", async () => {
  const before = await row();
  const other = { ...before, id: "other-unrelated-cohort" };
  await db.query("insert into public.reiki_master_cohorts select * from jsonb_populate_record(null::public.reiki_master_cohorts,$1::jsonb)", [JSON.stringify(other)]);
  const otherBefore = (await db.query("select to_jsonb(c) as value from public.reiki_master_cohorts c where id=$1", [other.id])).rows[0].value;
  await db.query(migration);
  assert.deepEqual(await row(), { ...before, early_plan_total_cents: 219700, regular_plan_total_cents: 239700 });
  assert.deepEqual((await db.query("select to_jsonb(c) as value from public.reiki_master_cohorts c where id=$1", [other.id])).rows[0].value, otherBefore);
  await db.query(migration); // A closed, untouched installation may safely replay.
  assert.deepEqual(await row(), { ...before, early_plan_total_cents: 219700, regular_plan_total_cents: 239700 });
});

test("009 refuses open gates, launched counters, approved terms or unknown tuition without changing prices", async () => {
  for (const change of ["checkout_approved=true", "certificate_enrollment_approved=true", "payment_care_approved=true", "payment_portal_approved=true", "enrollment_count=1", "agreement_version='already-approved'", `agreement_hash='${"a".repeat(64)}'`, "early_full_cents=1", "regular_plan_total_cents=1"]) {
    const original = await row();
    await db.query(`update public.reiki_master_cohorts set ${change} where id=$1`, [cohort]);
    const beforeAttempt = await row();
    await rejectsMigration(/requires a closed|unexpected tuition/);
    assert.deepEqual(await row(), beforeAttempt);
    await db.query("update public.reiki_master_cohorts c set (checkout_approved,certificate_enrollment_approved,payment_care_approved,payment_portal_approved,enrollment_count,agreement_version,agreement_hash,early_full_cents,regular_plan_total_cents)=(select checkout_approved,certificate_enrollment_approved,payment_care_approved,payment_portal_approved,enrollment_count,agreement_version,agreement_hash,early_full_cents,regular_plan_total_cents from jsonb_populate_record(null::public.reiki_master_cohorts,$1::jsonb)) where c.id=$2", [JSON.stringify(original), cohort]);
  }
});

test("009 refuses retained accepted reservations even when their checkout is later closed", async () => {
  await enable();
  const person = await student();
  const oldHold = await rpc("create_reiki_master_checkout_hold", holdInput(person, "early_bird", "plan-6", 229700, 38283));
  await db.query("update public.reiki_master_cohorts set checkout_approved=false,certificate_enrollment_approved=false,agreement_version=null,agreement_hash=null where id=$1", [cohort]);
  await rejectsMigration(/accepted financial snapshots/);
  assert.equal((await row()).early_plan_total_cents, 229700);
  assert.deepEqual((await db.query("select to_jsonb(h)||jsonb_build_object('hold_id',h.id) as value from public.reiki_master_checkout_holds h where id=$1", [oldHold.hold_id])).rows[0].value, oldHold);
});

test("009 refuses existing enrollments even when the stored count is zero", async () => {
  const key = randomUUID();
  const review = (await db.query("insert into public.reiki_master_enrollment_reviews(cohort_id,student_key,student_email) values($1,$2,'synthetic@example.test') returning id", [cohort, key])).rows[0];
  await db.query("insert into public.reiki_master_enrollments(cohort_id,eligibility_review_id,student_key,student_email,enrollment_number,checkout_session_id,stripe_livemode,payment_option,price_phase,total_tuition_cents,initial_paid_cents,bonus_kind) values($1,$2,$3,'synthetic@example.test',1,'cs_test_historical',false,'plan-4','early_bird',229700,57425,'none')", [cohort, review.id, key]);
  const before = (await db.query("select to_jsonb(e) as value from public.reiki_master_enrollments e")).rows[0].value;
  await rejectsMigration(/accepted financial snapshots/);
  assert.deepEqual((await db.query("select to_jsonb(e) as value from public.reiki_master_enrollments e")).rows[0].value, before);
});

test("009 makes all six actual reservation schedules exact and rejects superseded displayed or server quotes", async () => {
  await db.query(migration);
  for (const [phase, total, oldTotal, schedules] of [
    ["early_bird", 219700, 229700, [[4, 54925, 54925], [6, 36617, 36615], [8, 27463, 27459]]],
    ["regular", 239700, 249700, [[4, 59925, 59925], [6, 39950, 39950], [8, 29963, 29959]]],
  ]) {
    await enable(phase);
    for (const [count, first, final] of schedules) {
      const person = await student();
      const input = holdInput(person, phase, `plan-${count}`, total, first);
      await assert.rejects(rpc("create_reiki_master_checkout_hold", { ...input, ack_total_cents: oldTotal }), /Displayed tuition changed/);
      await assert.rejects(rpc("create_reiki_master_checkout_hold", { ...input, total_tuition_cents: oldTotal, initial_paid_cents: Math.round(oldTotal / count) }), /does not match server configuration/);
      const hold = await rpc("create_reiki_master_checkout_hold", input);
      assert.equal(hold.total_tuition_cents, total);
      assert.deepEqual(hold.payments_cents, [...Array(count - 1).fill(first), final]);
      assert.equal(hold.payments_cents.reduce((sum, cents) => sum + cents, 0), total);
      assert.equal(hold.agreement_document, document);
      assert.equal(hold.agreement_hash, agreementHash);
    }
    const person = await student();
    const cash = phase === "early_bird" ? 199700 : 219700;
    const full = await rpc("create_reiki_master_checkout_hold", holdInput(person, phase, "full", cash, cash));
    assert.deepEqual(full.payments_cents, [cash]);
  }
});
