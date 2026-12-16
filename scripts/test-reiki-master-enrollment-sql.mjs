import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import test from "node:test";

// Native PostgreSQL is required: this test verifies real independent-connection
// row locking rather than a JavaScript imitation or serialized SQL emulator.
const require = createRequire(path.join(process.env.REIKI_MASTER_SQL_TEST_MODULE_ROOT || "/private/tmp/reiki-master-enrollment-test-runtime", "package.json"));
const { default: EmbeddedPostgres } = await import(require.resolve("embedded-postgres"));
const listener = net.createServer();
await new Promise((resolve, reject) => { listener.once("error", reject); listener.listen(0, "127.0.0.1", resolve); });
const port = listener.address().port;
await new Promise((resolve) => listener.close(resolve));
const directory = await mkdtemp(path.join(os.tmpdir(), "reiki-master-pg-"));
const pg = new EmbeddedPostgres({
  databaseDir: path.join(directory, "db"), port, user: "postgres", password: randomBytes(20).toString("hex"), persistent: false,
  postgresFlags: ["-c", "listen_addresses=127.0.0.1", "-c", `unix_socket_directories=${directory}`], onLog: () => {}, onError: () => {},
});
await pg.initialise();
await pg.start();
const clients = await Promise.all(Array.from({ length: 16 }, async () => {
  const client = pg.getPgClient("postgres", "127.0.0.1");
  await client.connect();
  await client.query("set statement_timeout='15s'; set lock_timeout='12s'");
  return client;
}));
const db = clients[0];
await db.query("create role anon; create role authenticated; create role service_role bypassrls");
await db.query(await readFile(new URL("../supabase/migrations/202612020001_reiki_master_founding_enrollment.sql", import.meta.url), "utf8"));
const cohort = "reiki-rising-master-2027-founding";

async function reset(approved = true) {
  await db.query("truncate public.reiki_master_enrollments, public.reiki_master_enrollment_reviews");
  await db.query(`update public.reiki_master_cohorts set enrollment_count=0, checkout_approved=$1,
    early_bird_ends_exclusive=now()+interval '1 hour', enrollment_ends_exclusive=now()+interval '2 hours' where id=$2`, [approved, cohort]);
}
async function review(index = randomUUID(), bridge = "needs_bridge", decision = "approved") {
  const row = (await db.query(`insert into public.reiki_master_enrollment_reviews
    (cohort_id,student_key,student_email,decision,bridge_requirement,reviewed_by,reviewed_at)
    values ($1,$2,$3,$4,$5,'kate@example.test',now()) returning *`, [cohort, randomUUID(), `student-${index}@example.test`, decision, bridge])).rows[0];
  return row;
}
function input(row, overrides = {}) {
  return { cohort_id: cohort, review_id: row.id, student_email: row.student_email,
    checkout_session_id: `cs_test_${randomUUID().replaceAll("-", "")}`, stripe_livemode: false,
    payment_option: "full", price_phase: "early_bird", total_tuition_cents: 199700, initial_paid_cents: 199700, ...overrides };
}
async function allocate(client, value) {
  return (await client.query("select public.record_reiki_master_enrollment($1::jsonb) as result", [JSON.stringify(value)])).rows[0].result;
}
async function counter() { return (await db.query("select enrollment_count from public.reiki_master_cohorts where id=$1", [cohort])).rows[0].enrollment_count; }

test("migration seeds the approved capacity/prices but leaves checkout closed", async () => {
  const row = (await db.query("select * from public.reiki_master_cohorts where id=$1", [cohort])).rows[0];
  assert.equal(row.checkout_approved, false);
  assert.equal(row.maximum_students, 12);
  assert.equal(row.bonus_enrollment_limit, 3);
  assert.equal(row.group_bridge_cents, 11100);
  const student = await review();
  await assert.rejects(allocate(db, input(student)), /approval is pending/);
  assert.equal(await counter(), 0);
});

test("16 independent connections cannot exceed 12 students or three correct bonus awards", async () => {
  await reset();
  const students = [];
  for (let index = 0; index < clients.length; index++) students.push(await review(index, index % 2 ? "already_qualified" : "needs_bridge"));
  const results = await Promise.allSettled(clients.map((client, index) => allocate(client, input(students[index],
    index % 3 === 0 ? { payment_option: "plan-4", total_tuition_cents: 229700, initial_paid_cents: 57425 } : {}))));
  assert.equal(results.filter((result) => result.status === "fulfilled").length, 12);
  assert.equal(results.filter((result) => result.status === "rejected").length, 4);
  assert.equal(await counter(), 12);
  const rows = (await db.query(`select e.*,r.bridge_requirement from public.reiki_master_enrollments e
    join public.reiki_master_enrollment_reviews r on r.id=e.eligibility_review_id order by enrollment_number`)).rows;
  assert.deepEqual(rows.map((row) => row.enrollment_number), Array.from({ length: 12 }, (_, i) => i + 1));
  assert.equal(rows.filter((row) => row.bonus_kind !== "none").length, 3);
  for (const row of rows) {
    assert.equal(row.included_personal_session_minutes, 45);
    if (row.enrollment_number > 3) assert.equal(row.bonus_kind, "none");
    else if (row.bridge_requirement === "needs_bridge") { assert.equal(row.bonus_kind, "group_bridge"); assert.equal(row.bonus_value_cents, 11100); }
    else { assert.equal(row.bonus_kind, "private_30_minutes"); assert.equal(row.additional_private_minutes, 30); }
  }
});

test("simultaneous retries of the same paid Checkout reserve one seat and one bonus", async () => {
  await reset();
  const student = await review(); const value = input(student);
  const results = await Promise.all(clients.map((client) => allocate(client, value)));
  assert.equal(new Set(results.map((result) => result.enrollment.id)).size, 1);
  assert.equal(results.filter((result) => result.outcome === "created").length, 1);
  assert.equal(await counter(), 1);
});

test("different paid Checkouts for one reviewed student do not consume more seats or bonuses", async () => {
  await reset();
  const student = await review();
  const results = await Promise.all(clients.map((client) => allocate(client, input(student))));
  assert.equal(new Set(results.map((result) => result.enrollment.id)).size, 1);
  assert.equal(results.filter((result) => result.outcome === "created").length, 1);
  assert.equal(await counter(), 1);
  assert.equal((await db.query("select manual_review_required from public.reiki_master_enrollments")).rows[0].manual_review_required, true);
});

test("reviewer-controlled person identity prevents a second seat through an updated email", async () => {
  await reset();
  const student = await review();
  const first = await allocate(db, input(student));
  student.student_email = "reviewed-alias@example.test";
  await db.query("update public.reiki_master_enrollment_reviews set student_email=$1 where id=$2", [student.student_email, student.id]);
  const second = await allocate(db, input(student));
  assert.equal(second.outcome, "duplicate_student_review_required");
  assert.equal(second.enrollment.id, first.enrollment.id);
  assert.equal(await counter(), 1);
  await assert.rejects(db.query("update public.reiki_master_enrollment_reviews set student_key=$1 where id=$2", [randomUUID(), student.id]), /foreign key/);
});

test("deadline rejects new students but an already recorded paid-session retry remains idempotent", async () => {
  await reset();
  const first = await review(); const value = input(first); const existing = await allocate(db, value);
  await db.query("update public.reiki_master_cohorts set early_bird_ends_exclusive=now()-interval '2 hours',enrollment_ends_exclusive=now()-interval '1 hour' where id=$1", [cohort]);
  assert.equal((await allocate(db, value)).enrollment.id, existing.enrollment.id);
  const second = await review();
  await assert.rejects(allocate(db, input(second)), /deadline passed/);
  assert.equal(await counter(), 1);
});

test("regular phase rejects stale early-bird amounts and accepts the correct current tuition", async () => {
  await reset();
  await db.query("update public.reiki_master_cohorts set early_bird_ends_exclusive=now()-interval '1 hour' where id=$1", [cohort]);
  const student = await review();
  await assert.rejects(allocate(db, input(student)), /does not match/);
  assert.equal(await counter(), 0);
  const result = await allocate(db, input(student, { price_phase: "regular", payment_option: "plan-6", total_tuition_cents: 249700, initial_paid_cents: 41617 }));
  assert.equal(result.enrollment.total_tuition_cents, 249700);
});

test("matching approved eligibility and complete server payment facts are required", async () => {
  await reset();
  const pending = await review("pending", "unknown", "pending");
  await assert.rejects(allocate(db, input(pending)), /Approved matching eligibility/);
  const student = await review();
  await assert.rejects(allocate(db, input(student, { student_email: "other@example.test" })), /Approved matching eligibility/);
  for (const field of ["price_phase", "total_tuition_cents", "initial_paid_cents"]) {
    const value = input(student); delete value[field];
    await assert.rejects(allocate(db, value), /does not match/);
  }
  assert.equal(await counter(), 0);
});

test("anonymous and authenticated clients cannot read student records or execute allocations", async () => {
  await reset();
  const student = await review(); const value = input(student);
  for (const role of ["anon", "authenticated"]) {
    await db.query(`set role ${role}`);
    try {
      await assert.rejects(db.query("select * from public.reiki_master_enrollments"), /permission denied/);
      await assert.rejects(allocate(db, value), /permission denied/);
    } finally { await db.query("reset role"); }
  }
  assert.equal(await counter(), 0);
});

test.after(async () => {
  await Promise.all(clients.map((client) => client.end()));
  await pg.stop();
  await rm(directory, { recursive: true, force: true });
});
