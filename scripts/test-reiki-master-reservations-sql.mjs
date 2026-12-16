import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import test from "node:test";

const require = createRequire(path.join(process.env.REIKI_MASTER_SQL_TEST_MODULE_ROOT || "/private/tmp/reiki-master-enrollment-test-runtime", "package.json"));
const { default: EmbeddedPostgres } = await import(require.resolve("embedded-postgres"));
const listener = net.createServer();
await new Promise((resolve, reject) => { listener.once("error", reject); listener.listen(0, "127.0.0.1", resolve); });
const port = listener.address().port;
await new Promise((resolve) => listener.close(resolve));
const directory = await mkdtemp(path.join(os.tmpdir(), "reiki-master-reservations-"));
const pg = new EmbeddedPostgres({ databaseDir: path.join(directory, "db"), port, user: "postgres", password: randomBytes(20).toString("hex"), persistent: false,
  postgresFlags: ["-c", "listen_addresses=127.0.0.1", "-c", `unix_socket_directories=${directory}`], onLog: () => {}, onError: () => {} });
await pg.initialise(); await pg.start();
const clients = await Promise.all(Array.from({ length: 16 }, async () => {
  const client = pg.getPgClient("postgres", "127.0.0.1"); await client.connect();
  await client.query("set statement_timeout='15s';set lock_timeout='12s'"); return client;
}));
const db = clients[0];
test.after(async () => { await Promise.all(clients.map((client) => client.end())); await pg.stop(); await rm(directory, { recursive: true, force: true }); });
await db.query("create role anon;create role authenticated;create role service_role bypassrls");
for (const file of ["202612020001_reiki_master_founding_enrollment.sql", "202612020002_reiki_master_admission_reservations.sql"]) await db.query(await readFile(new URL(`../supabase/migrations/${file}`, import.meta.url), "utf8"));
const cohort = "reiki-rising-master-2027-founding";
const document = JSON.stringify({ version: "synthetic-final-1", policy: "Only synthetic approved test agreement text" });
const hash = createHash("sha256").update(document).digest("hex");
const acknowledgments = Object.fromEntries(["tuition", "payment_schedule", "refunds", "missed_payments", "attendance_certification", "bridge_requirements"].map((key) => [key, true]));
async function rpc(name, value, client = db) { return (await client.query(`select public.${name}($1::jsonb) as result`, [JSON.stringify(value)])).rows[0].result; }
async function reset() {
  await db.query("truncate public.reiki_master_fulfillment,public.reiki_master_checkout_holds,public.reiki_master_invitations,public.reiki_master_enrollments,public.reiki_master_enrollment_reviews");
  await db.query("update public.reiki_master_cohorts set enrollment_count=0,checkout_approved=true,agreement_version='synthetic-final-1',agreement_hash=$1,early_bird_ends_exclusive=now()+interval '1 hour',enrollment_ends_exclusive=now()+interval '2 hours' where id=$2", [hash, cohort]);
}
async function student(index = randomUUID(), bridge = "needs_bridge") {
  const review = (await db.query("insert into public.reiki_master_enrollment_reviews(cohort_id,student_key,student_email,decision,bridge_requirement,reviewed_by,reviewed_at) values($1,$2,$3,'approved',$4,'kate@example.test',now()) returning *", [cohort, randomUUID(), `student-${index}@example.test`, bridge])).rows[0];
  const tokenHash = createHash("sha256").update(randomBytes(32)).digest("hex");
  await db.query("insert into public.reiki_master_invitations(review_id,token_hash,expires_at,issued_by) values($1,$2,now()+interval '1 hour','kate@example.test')", [review.id, tokenHash]);
  return { review, tokenHash };
}
function holdInput(student, overrides = {}) {
  const value = { cohort_id: cohort, review_id: student.review.id, invitation_token_hash: student.tokenHash, request_id: randomUUID(), payment_option: "full", price_phase: "early_bird", total_tuition_cents: 199700, initial_paid_cents: 199700, stripe_livemode: false, agreement_version: "synthetic-final-1", agreement_hash: hash, agreement_document: document, agreement_full_name: "Synthetic Student", acknowledgments, ...overrides };
  return { ...value, ack_price_phase: overrides.ack_price_phase ?? value.price_phase, ack_total_cents: overrides.ack_total_cents ?? value.total_tuition_cents };
}
async function attach(hold, overrides = {}) {
  return await rpc("attach_reiki_master_checkout_session", { hold_id: hold.id, checkout_session_id: `cs_test_${randomUUID().replaceAll("-", "")}`, stripe_livemode: false, checkout_expires_at: new Date(Date.parse(hold.expires_at) + 59000).toISOString(), ...overrides });
}
function payment(hold, overrides = {}) { return { hold_id: hold.id, checkout_session_id: hold.checkout_session_id, stripe_livemode: false, review_id: hold.review_id, agreement_version: hold.agreement_version, agreement_hash: hold.agreement_hash, student_email: hold.student_email, payment_option: hold.payment_option, price_phase: hold.price_phase, total_tuition_cents: hold.total_tuition_cents, initial_paid_cents: hold.initial_paid_cents, payment_confirmed_at: new Date().toISOString(), ...overrides }; }
async function counter() { return (await db.query("select enrollment_count from public.reiki_master_cohorts where id=$1", [cohort])).rows[0].enrollment_count; }

test("new migration leaves activation and approved agreement unset", async () => {
  const row = (await db.query("select * from public.reiki_master_cohorts where id=$1", [cohort])).rows[0];
  assert.equal(row.checkout_approved, false); assert.equal(row.agreement_version, null); assert.equal(row.agreement_hash, null);
  const s = await student(); await assert.rejects(rpc("create_reiki_master_checkout_hold", holdInput(s)), /approval is pending/);
});

test("invitation rotation revokes the previous digest and reveals only reviewed eligibility", async () => {
  await reset(); const s = await student();
  const rotatedHash = createHash("sha256").update("new synthetic invitation").digest("hex");
  await rpc("issue_reiki_master_invitation", { review_id: s.review.id, token_hash: rotatedHash, expires_at: new Date(Date.now() + 30 * 60000).toISOString(), issued_by: "kate@example.test" });
  assert.equal(await rpc("lookup_reiki_master_invitation", { token_hash: s.tokenHash }), null);
  const actual = await rpc("lookup_reiki_master_invitation", { token_hash: rotatedHash });
  assert.equal(actual.review_id, s.review.id); assert.equal(actual.bridge_requirement, "needs_bridge");
  assert.ok(!("token_hash" in actual));
});

test("16 independent checkout requests cannot reserve more than 12 places before any payment", async () => {
  await reset(); const students = [];
  for (let index = 0; index < clients.length; index++) students.push(await student(index, index % 2 ? "already_qualified" : "needs_bridge"));
  const results = await Promise.allSettled(clients.map((client, index) => rpc("create_reiki_master_checkout_hold", holdInput(students[index]), client)));
  assert.equal(results.filter((item) => item.status === "fulfilled").length, 12);
  assert.equal(results.filter((item) => item.status === "rejected").length, 4);
  assert.equal(await counter(), 0);
  assert.equal((await db.query("select count(*)::int as count from public.reiki_master_checkout_holds where status='reserved'")).rows[0].count, 12);
});

test("an enrolled student can receive a fresh Bridge preparation link without a repeated eligibility decision", async () => {
  await reset();
  const s = await student();
  const held = await attach(await rpc("create_reiki_master_checkout_hold", holdInput(s)));
  await rpc("finalize_reiki_master_checkout_hold", payment(held));
  const freshHash = createHash("sha256").update("enrolled bridge preparation link").digest("hex");
  await rpc("issue_reiki_master_invitation", { review_id: s.review.id, token_hash: freshHash, expires_at: new Date(Date.now() + 1800000).toISOString(), issued_by: "kate@example.test" });
  const invitation = await rpc("lookup_reiki_master_invitation", { token_hash: freshHash });
  assert.equal(invitation.already_enrolled, true);
  assert.equal(invitation.bridge_requirement, "needs_bridge");
  assert.equal(invitation.student_email, s.review.student_email);
  assert.equal(invitation.review_id, s.review.id);
  assert.equal(await rpc("lookup_reiki_master_invitation", { token_hash: s.tokenHash }), null);
  assert.equal(await counter(), 1);
  const unchanged = (await db.query("select student_key,bridge_requirement from public.reiki_master_enrollment_reviews where id=$1", [s.review.id])).rows[0];
  assert.equal(unchanged.student_key, s.review.student_key);
  assert.equal(unchanged.bridge_requirement, s.review.bridge_requirement);
});

test("concurrent same-request retries create one hold while a changed request cannot consume a second place", async () => {
  await reset(); const s = await student(); const value = holdInput(s);
  const holds = await Promise.all(clients.map((client) => rpc("create_reiki_master_checkout_hold", value, client)));
  assert.equal(new Set(holds.map((hold) => hold.id)).size, 1);
  await assert.rejects(rpc("create_reiki_master_checkout_hold", holdInput(s)), /Existing checkout/);
  await assert.rejects(rpc("create_reiki_master_checkout_hold", { ...value, agreement_full_name: "Other Name" }), /identity mismatch/);
});

test("stale agreement, modified snapshot and nonboolean acknowledgments cannot reserve capacity", async () => {
  await reset(); const s = await student();
  for (const change of [{ agreement_version: "stale" }, { agreement_document: document + " changed" }, { acknowledgments: { ...acknowledgments, refunds: "true" } }, { total_tuition_cents: 1 }]) {
    await assert.rejects(rpc("create_reiki_master_checkout_hold", holdInput(s, change)));
  }
  assert.equal((await db.query("select count(*)::int as count from public.reiki_master_checkout_holds")).rows[0].count, 0);
});

test("a quote opened just before the price boundary keeps its snapshot through provider expiry", async () => {
  await reset(); const early = await student(); const regular = await student();
  const boundary = (await db.query("update public.reiki_master_cohorts set early_bird_ends_exclusive=clock_timestamp()+interval '1.2 seconds' where id=$1 returning early_bird_ends_exclusive", [cohort])).rows[0].early_bird_ends_exclusive;
  const h = await attach(await rpc("create_reiki_master_checkout_hold", holdInput(early)));
  assert.ok(Date.parse(h.created_at) < new Date(boundary).getTime());
  assert.equal(h.price_phase, "early_bird"); assert.equal(h.total_tuition_cents, 199700);
  await db.query("select pg_sleep(1.3)");
  await assert.rejects(rpc("create_reiki_master_checkout_hold", holdInput(regular, { price_phase: "regular", total_tuition_cents: 219700, initial_paid_cents: 219700, ack_price_phase: "early_bird", ack_total_cents: 199700 })), /Displayed tuition changed/);
  assert.equal((await db.query("select count(*)::int as count from public.reiki_master_checkout_holds")).rows[0].count, 1);
  await assert.rejects(rpc("create_reiki_master_checkout_hold", holdInput(early, { request_id: h.request_id, price_phase: "regular", total_tuition_cents: 219700, initial_paid_cents: 219700 })), /Displayed tuition changed/);
  const resumed = await rpc("create_reiki_master_checkout_hold", holdInput(early, { request_id: h.request_id, price_phase: "regular", total_tuition_cents: 219700, initial_paid_cents: 219700, ack_price_phase: "early_bird", ack_total_cents: 199700 }));
  assert.equal(resumed.id, h.id); assert.equal(resumed.total_tuition_cents, 199700);
  const current = await rpc("create_reiki_master_checkout_hold", holdInput(regular, { price_phase: "regular", total_tuition_cents: 219700, initial_paid_cents: 219700 }));
  assert.equal(current.price_phase, "regular"); assert.equal(current.total_tuition_cents, 219700);
  const result = await rpc("finalize_reiki_master_checkout_hold", payment(h));
  assert.equal(result.outcome, "created"); assert.equal(result.enrollment.price_phase, "early_bird"); assert.equal(result.enrollment.total_tuition_cents, 199700);
});

test("a pre-deadline Checkout can finish in its finite window but new late invitations and holds are rejected", async () => {
  await reset(); const timely = await student(); const late = await student();
  const boundary = (await db.query("update public.reiki_master_cohorts set early_bird_ends_exclusive=clock_timestamp()-interval '1 minute',enrollment_ends_exclusive=clock_timestamp()+interval '1.2 seconds' where id=$1 returning enrollment_ends_exclusive", [cohort])).rows[0].enrollment_ends_exclusive;
  const h = await attach(await rpc("create_reiki_master_checkout_hold", holdInput(timely, { price_phase: "regular", total_tuition_cents: 219700, initial_paid_cents: 219700 })));
  assert.ok(Date.parse(h.created_at) < new Date(boundary).getTime());
  await db.query("select pg_sleep(1.3)");
  await assert.rejects(rpc("create_reiki_master_checkout_hold", holdInput(late, { price_phase: "regular", total_tuition_cents: 219700, initial_paid_cents: 219700 })), /deadline passed/);
  await assert.rejects(rpc("issue_reiki_master_invitation", { review_id: late.review.id, token_hash: createHash("sha256").update("late invitation").digest("hex"), expires_at: new Date(Date.now()+1800000).toISOString(), issued_by: "kate@example.test" }), /deadline passed/);
  const result = await rpc("finalize_reiki_master_checkout_hold", payment(h));
  assert.equal(result.outcome, "created"); assert.ok(Date.parse(result.enrollment.confirmed_at) > new Date(boundary).getTime());
  assert.equal(result.enrollment.total_tuition_cents, 219700); assert.equal(await counter(), 1);
});

test("payment at or beyond provider expiry and missing expiry evidence cannot finalize a reservation", async () => {
  await reset(); const h = await attach(await rpc("create_reiki_master_checkout_hold", holdInput(await student())));
  await db.query("update public.reiki_master_checkout_holds set checkout_expires_at=clock_timestamp()-interval '1 second' where id=$1", [h.id]);
  await assert.rejects(rpc("finalize_reiki_master_checkout_hold", payment(h)), /outside its approved reservation/);
  await db.query("update public.reiki_master_checkout_holds set checkout_expires_at=null where id=$1", [h.id]);
  await assert.rejects(rpc("finalize_reiki_master_checkout_hold", payment(h)), /outside its approved reservation/);
  const other = await rpc("create_reiki_master_checkout_hold", holdInput(await student()));
  await assert.rejects(attach(other, { checkout_expires_at: null }), /expiration does not match/);
  assert.equal(await counter(), 0);
});

test("expired but unreconciled Stripe sessions retain capacity until verified expired", async () => {
  await reset(); const attached = [];
  for (let i = 0; i < 12; i++) attached.push(await attach(await rpc("create_reiki_master_checkout_hold", holdInput(await student(i)))));
  await db.query("update public.reiki_master_checkout_holds set expires_at=now()-interval '2 minutes',checkout_expires_at=now()-interval '1 minute'");
  const next = await student(); await assert.rejects(rpc("create_reiki_master_checkout_hold", holdInput(next)), /temporarily held/);
  await assert.rejects(rpc("expire_reiki_master_checkout_hold", { hold_id: attached[0].id, checkout_session_id: attached[0].checkout_session_id }), /Verified matching/);
  await rpc("expire_reiki_master_checkout_hold", { hold_id: attached[0].id, checkout_session_id: attached[0].checkout_session_id, stripe_session_expired: true });
  assert.equal((await rpc("create_reiki_master_checkout_hold", holdInput(next))).status, "reserved");
});

test("payment confirmation cannot bypass holds, change agreement/amount or use another session", async () => {
  await reset(); const h = await attach(await rpc("create_reiki_master_checkout_hold", holdInput(await student())));
  for (const change of [{ checkout_session_id: "cs_test_other" }, { agreement_hash: "f".repeat(64) }, { review_id: randomUUID() }, { initial_paid_cents: 1 }, { payment_confirmed_at: new Date(Date.now() + 3600000).toISOString() }]) await assert.rejects(rpc("finalize_reiki_master_checkout_hold", payment(h, change)));
  await assert.rejects(rpc("record_reiki_master_enrollment", payment(h)), /pre-checkout reservation/);
  assert.equal(await counter(), 0);
});

test("a reviewed other-lineage practitioner can enroll and fulfill without optional Bridge purchase or completion", async () => {
  await reset();
  const candidate = await student("optional-bridge-declined", "needs_bridge");
  // This isolated Master schema deliberately has no Bridge order or completion
  // ledger. Its absence must not prevent a reviewed practitioner from enrolling.
  assert.equal((await db.query("select to_regclass('public.reiki_master_bridge_orders') as table_name")).rows[0].table_name, null);
  const hold = await attach(await rpc("create_reiki_master_checkout_hold", holdInput(candidate)));
  const confirmed = await rpc("finalize_reiki_master_checkout_hold", payment(hold));
  assert.equal(confirmed.outcome, "created");
  assert.equal(confirmed.enrollment.student_email, candidate.review.student_email);
  assert.equal(confirmed.enrollment.bonus_kind, "group_bridge");
  const claim = await rpc("claim_reiki_master_fulfillment", { enrollment_id: confirmed.enrollment.id });
  assert.equal(claim.claimed, true);
  assert.equal(claim.bridge_requirement, "needs_bridge");
  await rpc("finish_reiki_master_fulfillment", { enrollment_id: confirmed.enrollment.id, lease_token: claim.lease_token, outcome: "completed" });
  assert.equal(await counter(), 1);
});

test("reserved payments finalize once, award three correct bonuses and preserve agreement evidence", async () => {
  await reset(); const holds = [];
  for (let index = 0; index < 12; index++) {
    const s = await student(index, index % 2 ? "already_qualified" : "needs_bridge");
    const option = index % 3 ? {} : { payment_option: "plan-6", total_tuition_cents: 229700, initial_paid_cents: 38283 };
    holds.push(await attach(await rpc("create_reiki_master_checkout_hold", holdInput(s, option))));
  }
  const results = await Promise.all(holds.map((hold, index) => rpc("finalize_reiki_master_checkout_hold", payment(hold), clients[index])));
  assert.equal(await counter(), 12);
  const reviewed = (await db.query("select e.enrollment_number,e.bonus_kind,r.bridge_requirement from public.reiki_master_enrollments e join public.reiki_master_enrollment_reviews r on r.id=e.eligibility_review_id")).rows;
  for (const row of reviewed) assert.equal(row.bonus_kind, row.enrollment_number > 3 ? "none" : row.bridge_requirement === "needs_bridge" ? "group_bridge" : "private_30_minutes");
  for (const hold of holds) assert.equal(hold.payments_cents.reduce((sum, amount) => sum + amount, 0), hold.total_tuition_cents);
  assert.equal(results.filter((result) => result.enrollment.bonus_kind !== "none").length, 3);
  for (const result of results) {
    const hold = holds.find((item) => item.review_id === result.enrollment.eligibility_review_id);
    const retry = await rpc("finalize_reiki_master_checkout_hold", payment(hold));
    assert.equal(retry.outcome, "idempotent");
    assert.equal(retry.enrollment.id, result.enrollment.id);
    assert.equal(result.enrollment.included_personal_session_minutes, 45);
    if (result.enrollment.enrollment_number > 3) assert.equal(result.enrollment.bonus_kind, "none");
  }
  assert.equal(await counter(), 12);
  await assert.rejects(rpc("expire_reiki_master_checkout_hold", { hold_id: holds[0].id, checkout_session_id: holds[0].checkout_session_id, stripe_session_expired: true }), /Confirmed enrollment/);
});

test("a delayed verified webhook can record an on-time payment after the price boundary", async () => {
  await reset(); const h = await attach(await rpc("create_reiki_master_checkout_hold", holdInput(await student())));
  await db.query("update public.reiki_master_checkout_holds set created_at=now()-interval '4 minutes',expires_at=now()-interval '2 minutes',checkout_expires_at=now()-interval '90 seconds' where id=$1", [h.id]);
  await db.query("update public.reiki_master_cohorts set early_bird_ends_exclusive=now()-interval '1 minute' where id=$1", [cohort]);
  const result = await rpc("finalize_reiki_master_checkout_hold", payment(h, { payment_confirmed_at: new Date(Date.now() - 120000).toISOString() }));
  assert.equal(result.outcome, "created"); assert.equal(result.enrollment.price_phase, "early_bird");
});

test("fulfillment leases prevent concurrent duplicate delivery and retain the exact accepted agreement", async () => {
  await reset(); const h = await attach(await rpc("create_reiki_master_checkout_hold", holdInput(await student())));
  const enrolled = await rpc("finalize_reiki_master_checkout_hold", payment(h));
  const claims = await Promise.all(clients.map((client) => rpc("claim_reiki_master_fulfillment", { enrollment_id: enrolled.enrollment.id }, client)));
  assert.equal(claims.filter((claim) => claim.claimed).length, 1);
  const claim = claims.find((item) => item.claimed);
  assert.equal(claim.agreement_document, document); assert.equal(claim.agreement_full_name, "Synthetic Student");
  await assert.rejects(rpc("finish_reiki_master_fulfillment", { enrollment_id: enrolled.enrollment.id, lease_token: randomUUID(), outcome: "completed" }), /Current fulfillment lease/);
  await rpc("finish_reiki_master_fulfillment", { enrollment_id: enrolled.enrollment.id, lease_token: claim.lease_token, outcome: "completed" });
  assert.equal((await rpc("claim_reiki_master_fulfillment", { enrollment_id: enrolled.enrollment.id })).claimed, false);
});

test("expired fulfillment processing lease requires review without reprovisioning or claiming again", async () => {
  await reset(); const h = await attach(await rpc("create_reiki_master_checkout_hold", holdInput(await student())));
  const enrolled = await rpc("finalize_reiki_master_checkout_hold", payment(h));
  const first = await rpc("claim_reiki_master_fulfillment", { enrollment_id: enrolled.enrollment.id });
  assert.equal(first.claimed, true);
  await db.query("update public.reiki_master_fulfillment set lease_until=now()-interval '1 second' where enrollment_id=$1", [enrolled.enrollment.id]);
  const retries = await Promise.all(clients.map((client) => rpc("claim_reiki_master_fulfillment", { enrollment_id: enrolled.enrollment.id }, client)));
  assert.ok(retries.every((retry) => !retry.claimed && retry.status === "manual_review"));
  const stored = (await db.query("select * from public.reiki_master_fulfillment where enrollment_id=$1", [enrolled.enrollment.id])).rows[0];
  assert.equal(stored.attempts, 1); assert.equal(stored.last_error_code, "expired_delivery_lease");
  assert.equal(stored.lease_token, null);
  await assert.rejects(rpc("finish_reiki_master_fulfillment", { enrollment_id: enrolled.enrollment.id, lease_token: first.lease_token, outcome: "completed" }), /Current fulfillment lease/);
  assert.equal(await counter(), 1);
});

test("anonymous and ordinary authenticated roles cannot inspect invitations or mutate reservations", async () => {
  await reset(); const s = await student();
  for (const role of ["anon", "authenticated"]) {
    await db.query(`set role ${role}`);
    try {
      await assert.rejects(db.query("select * from public.reiki_master_invitations"), /permission denied/);
      await assert.rejects(rpc("lookup_reiki_master_invitation", { token_hash: s.tokenHash }), /permission denied/);
      await assert.rejects(rpc("create_reiki_master_checkout_hold", holdInput(s)), /permission denied/);
    } finally { await db.query("reset role"); }
  }
});
