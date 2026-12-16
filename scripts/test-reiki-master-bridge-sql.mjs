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
const directory = await mkdtemp(path.join(os.tmpdir(), "reiki-bridge-pg-"));
const pg = new EmbeddedPostgres({ databaseDir: path.join(directory, "db"), port, user: "postgres", password: randomBytes(20).toString("hex"), persistent: false, postgresFlags: ["-c", "listen_addresses=127.0.0.1", "-c", `unix_socket_directories=${directory}`], onLog: () => {}, onError: () => {} });
await pg.initialise(); await pg.start();
const clients = await Promise.all(Array.from({ length: 8 }, async () => { const client = pg.getPgClient("postgres", "127.0.0.1"); await client.connect(); await client.query("set statement_timeout='15s'; set lock_timeout='12s'"); return client; }));
const db = clients[0];
await db.query("create role anon; create role authenticated; create role service_role bypassrls");
for (const name of ["202612020001_reiki_master_founding_enrollment.sql", "202612020002_reiki_master_admission_reservations.sql", "202612020004_reiki_master_bridge.sql", "202612020005_reiki_master_payment_care.sql", "202612020006_reiki_master_payment_notifications_portal.sql", "202612020007_reiki_master_bridge_operations.sql"]) await db.query(await readFile(new URL(`../supabase/migrations/${name}`, import.meta.url), "utf8"));
const cohort = "reiki-rising-master-2027-founding";
const agreementText = "Separate Bridge agreement synthetic test snapshot: independent purchase, preparation and refund requirements.";
const agreementHash = createHash("sha256").update(agreementText).digest("hex");
let bonusNumber = 0;

async function student(requirement = "needs_bridge") {
  const review = (await db.query(`insert into public.reiki_master_enrollment_reviews(cohort_id,student_key,student_email,student_name,decision,bridge_requirement,reviewed_by,reviewed_at)
    values($1,$2,$3,'Alex Example','approved',$4,'kate@example.test',now()) returning *`, [cohort, randomUUID(), `${randomUUID()}@example.test`, requirement])).rows[0];
  const tokenHash = randomBytes(32).toString("hex");
  await db.query("insert into public.reiki_master_invitations(review_id,token_hash,expires_at,issued_by) values($1,$2,now()+interval '1 day','kate@example.test')", [review.id, tokenHash]);
  return { review, tokenHash };
}
function input(who, option = "group", extra = {}) { return { cohort_id: cohort, review_id: who.review.id, invitation_token_hash: who.tokenHash, bridge_option: option, stripe_livemode: false, agreement_version: "2026-12-02-bridge-proposed-3", agreement_hash: agreementHash, agreement_document: agreementText, agreement_full_name: "Alex Example", acknowledged: true, ...extra }; }
async function call(client, name, value) { return (await client.query(`select public.${name}($1::jsonb) as result`, [JSON.stringify(value)])).rows[0].result; }
async function reserve(who, option = "group", extra = {}, client = db) { return call(client, "reserve_reiki_master_bridge_order", input(who, option, extra)); }
async function enable() { await db.query("update public.reiki_master_bridge_launch set checkout_approved=true,group_workflow_approved=true,private_workflow_approved=true,formal_placement_arrangements_approved=true,messaging_approved=true,webhook_and_delivery_ready=true,live_registration_ends=now()+interval '2 hours',preparation_complete_by=(now() at time zone 'America/New_York')::date+7 where cohort_id=$1", [cohort]); await db.query("update public.reiki_master_cohorts set checkout_approved=true where id=$1", [cohort]); }
async function arrangement(who, option) { return (await db.query(`insert into public.reiki_master_bridge_arrangements(review_id,bridge_option,status,appointment_starts_at,preparation_complete_by,reviewed_by,reviewed_at,arrangement_note)
    values($1,$2,'approved',now()+interval '1 day',(now() at time zone 'America/New_York')::date+2,'kate@example.test',now(),'Synthetic reviewed arrangement only') returning *`, [who.review.id, option])).rows[0]; }
async function bonus(who) { bonusNumber += 1; return (await db.query(`insert into public.reiki_master_enrollments(cohort_id,eligibility_review_id,student_key,student_email,enrollment_number,checkout_session_id,stripe_livemode,payment_option,price_phase,total_tuition_cents,initial_paid_cents,bonus_kind,bonus_value_cents,bonus_delivery_status)
    values($1,$2,$3,$4,$5,$6,false,'full','early_bird',199700,199700,'group_bridge',11100,'allocated_pending_delivery') returning *`, [cohort, who.review.id, who.review.student_key, who.review.student_email, bonusNumber, `cs_test_Master_${randomUUID().replaceAll("-", "")}`])).rows[0]; }
async function finalize(order, extra = {}, client = db) { return call(client, "finalize_reiki_master_bridge_payment", { order_id: order.id, review_id: order.review_id, student_email: order.student_email, bridge_option: order.bridge_option, amount_cents: order.amount_cents, stripe_livemode: false, checkout_session_id: order.stripe_checkout_session_id || `cs_test_Bridge_${order.id.replaceAll("-", "")}`, agreement_version: order.agreement_version, agreement_hash: order.agreement_hash, event_id: `evt_test_Bridge_${order.id.replaceAll("-", "")}`, payment_confirmed_at: new Date().toISOString(), ...extra }); }

test("Bridge migration starts independently closed and requires a reviewed separate agreement", async () => {
  const row = (await db.query("select * from public.reiki_master_bridge_launch")).rows[0];
  assert.equal(row.checkout_approved, false); assert.equal(row.group_workflow_approved, false); assert.equal(row.private_workflow_approved, false); assert.equal(row.formal_placement_arrangements_approved, false); assert.equal(row.messaging_approved, false); assert.equal(row.webhook_and_delivery_ready, false); assert.equal(row.operations_approved, false); assert.equal(row.live_operations_approved, false);
  const masterLaunch = (await db.query("select checkout_approved,payment_care_approved,payment_portal_approved from public.reiki_master_cohorts where id=$1", [cohort])).rows[0];
  assert.ok(Object.values(masterLaunch).every((value) => value === false));
  const who = await student(); await assert.rejects(reserve(who), /approval is pending/);
  await enable();
  await assert.rejects(reserve(who, "group", { acknowledged: false }), /agreement must be reviewed/);
  await assert.rejects(reserve(who, "group", { invitation_token_hash: "0".repeat(64) }), /current reviewed invitation/);
});

test("reviewed live group enrollment can proceed while recorded and private delivery remain pending", async () => {
  await enable();
  await db.query("update public.reiki_master_bridge_launch set formal_placement_arrangements_approved=false,private_workflow_approved=false");
  const group = await reserve(await student()); assert.equal(group.amount_cents,11100);
  assert.equal((await finalize(group)).status,"paid");
  const who = await student(); await arrangement(who,"recorded");
  await assert.rejects(reserve(who,"recorded"), /selected Bridge delivery option is not approved/);
  const privateStudent = await student(); await arrangement(privateStudent,"private");
  await assert.rejects(reserve(privateStudent,"private"), /selected Bridge delivery option is not approved/);
  await enable();
});

test("qualified students cannot create Bridge orders even through service-side calls", async () => {
  const who = await student("already_qualified");
  await assert.rejects(reserve(who), /Reviewed Bridge requirement/);
  assert.equal((await db.query("select count(*) from public.reiki_master_bridge_orders where review_id=$1", [who.review.id])).rows[0].count, "0");
});

test("eight concurrent retries create one independent order and preserve the retained agreement", async () => {
  const who = await student();
  const before = (await db.query("select enrollment_count from public.reiki_master_cohorts where id=$1", [cohort])).rows[0].enrollment_count;
  const rows = await Promise.all(clients.map((client) => reserve(who, "group", {}, client)));
  assert.equal(new Set(rows.map((row) => row.id)).size, 1);
  assert.equal(rows[0].amount_cents, 11100); assert.equal(rows[0].agreement_document, agreementText); assert.equal(rows[0].agreement_hash, agreementHash);
  assert.ok(rows[0].accepted_at); assert.equal(rows[0].agreement_full_name, "Alex Example");
  assert.equal((await db.query("select enrollment_count from public.reiki_master_cohorts where id=$1", [cohort])).rows[0].enrollment_count, before);
  await assert.rejects(reserve(who, "private"), /reconciled before changing/);
  await assert.rejects(reserve(who, "group", { agreement_hash: "b".repeat(64) }), /reconciled before changing/);
});

test("only a verified group bonus creates a zero-dollar group entitlement, never free private training", async () => {
  const group = await student(); await bonus(group);
  const order = await reserve(group); assert.equal(order.amount_cents, 0); assert.equal(order.status, "bonus_entitled"); assert.equal(order.delivery_status, "allocated_pending_delivery"); assert.equal(order.stripe_checkout_session_id, null);
  const privateStudent = await student(); await bonus(privateStudent); await arrangement(privateStudent, "private");
  assert.equal((await reserve(privateStudent, "private")).amount_cents, 22200);
});

test("recorded education needs explicit arrangements and private approval cannot omit its note", async () => {
  const who = await student(); await assert.rejects(reserve(who, "recorded"), /Approved Bridge Placement arrangements/);
  await assert.rejects(db.query("insert into public.reiki_master_bridge_arrangements(review_id,bridge_option,status,preparation_complete_by,reviewed_by,reviewed_at) values($1,'recorded','approved',current_date,'kate@example.test',now())", [who.review.id]), /check constraint/);
  await arrangement(who, "recorded"); assert.equal((await reserve(who, "recorded")).amount_cents, 11100);
});

test("verified payment can recover an unattached Checkout, is idempotent and rejects altered price or agreement", async () => {
  const who = await student(); const order = await reserve(who);
  await assert.rejects(finalize(order, { amount_cents: 22200 }), /identity mismatch/);
  await assert.rejects(finalize(order, { agreement_hash: "c".repeat(64) }), /identity mismatch/);
  const paid = await finalize(order); assert.equal(paid.status, "paid"); assert.ok(paid.paid_at);
  const retries = await Promise.all(clients.map((client) => finalize(paid, {}, client)));
  assert.equal(new Set(retries.map((row) => row.id)).size, 1);
  await assert.rejects(finalize(paid, { checkout_session_id: "cs_test_Different" }), /identity mismatch/);
});

test("delivery leases allow one sender and uncertain outcomes require manual review", async () => {
  const who = await student(); const order = await finalize(await reserve(who));
  const claims = await Promise.all(clients.map((client) => call(client, "claim_reiki_master_bridge_fulfillment", { order_id: order.id })));
  assert.equal(claims.filter((claim) => claim.claimed).length, 1);
  const claim = claims.find((row) => row.claimed);
  await call(db, "finish_reiki_master_bridge_fulfillment", { order_id: order.id, lease_token: claim.lease_token, status: "completed" });
  const after = await call(db, "claim_reiki_master_bridge_fulfillment", { order_id: order.id }); assert.equal(after.claimed, false); assert.equal(after.status, "completed");
  const second = await student(); const other = await finalize(await reserve(second)); await call(db, "claim_reiki_master_bridge_fulfillment", { order_id: other.id });
  await db.query("update public.reiki_master_bridge_fulfillment set lease_until=now()-interval '1 minute' where order_id=$1", [other.id]);
  assert.equal((await call(db, "claim_reiki_master_bridge_fulfillment", { order_id: other.id })).status, "manual_review");
});

test("a pre-cutoff group order may finalize within its provider expiry after the cutoff, but no new order opens", async () => {
  await enable();
  const who = await student(); const order = await reserve(who);
  await db.query("update public.reiki_master_bridge_orders set created_at=now()-interval '2 minutes',accepted_at=now()-interval '2 minutes' where id=$1", [order.id]);
  const expiredStudent = await student(); const expired = await reserve(expiredStudent);
  await db.query("update public.reiki_master_bridge_orders set created_at=now()-interval '2 minutes',accepted_at=now()-interval '2 minutes',checkout_expires_at=now()-interval '1 second' where id=$1", [expired.id]);
  await db.query("update public.reiki_master_bridge_launch set live_registration_ends=now()-interval '1 second'");
  assert.equal((await reserve(who)).id, order.id);
  assert.equal((await finalize(order)).status, "paid");
  await assert.rejects(finalize(expired), /timing requires review/);
  await assert.rejects(reserve(await student()), /registration has closed/);
});

test("registration deadline closes new group purchases and public clients cannot read or mutate Bridge ledgers", async () => {
  await db.query("update public.reiki_master_bridge_launch set live_registration_ends=now()-interval '1 second'");
  const who = await student(); await assert.rejects(reserve(who), /registration has closed/);
  for (const role of ["anon", "authenticated"]) {
    await db.query(`set role ${role}`);
    try {
      await assert.rejects(db.query("select * from public.reiki_master_bridge_orders"), /permission denied/);
      await assert.rejects(call(db, "reserve_reiki_master_bridge_order", input(who)), /permission denied/);
      await assert.rejects(call(db, "claim_reiki_master_bridge_fulfillment", { order_id: randomUUID() }), /permission denied/);
    } finally { await db.query("reset role"); }
  }
});


const ownerInput = (extra = {}) => ({ cohort_id: cohort, stripe_livemode: false, reviewed_by: "kate@example.test", ...extra });

test("Bridge owner operations are separately closed and isolate test from live records", async () => {
  await assert.rejects(call(db, "list_reiki_master_bridge_operations", ownerInput()), /operations are closed/);
  await db.query("update public.reiki_master_bridge_launch set operations_approved=true where cohort_id=$1", [cohort]);
  await assert.rejects(call(db, "list_reiki_master_bridge_operations", ownerInput({ stripe_livemode: true })), /operations are closed/);
  await assert.rejects(call(db, "list_reiki_master_bridge_operations", { cohort_id: cohort, reviewed_by: "kate@example.test" }), /operations are closed/);
  assert.ok(Array.isArray((await call(db, "list_reiki_master_bridge_operations", ownerInput())).reviews));
});

test("Bridge arrangement CRUD retains review history and rejects changes to purchased arrangements", async () => {
  await enable();
  const who = await student();
  const data = ownerInput({ review_id: who.review.id, bridge_option: "private", status: "pending", appointment_starts_at: new Date(Date.now()+86400000).toISOString(), preparation_complete_by: new Date(Date.now()+2*86400000).toISOString().slice(0,10), arrangement_note: "Reviewed test preparation and private appointment arrangements", placement_guidelines_checked: true });
  assert.equal((await call(db, "save_reiki_master_bridge_arrangement", data)).status, "pending");
  await assert.rejects(call(db, "save_reiki_master_bridge_arrangement", { ...data, status: "approved", placement_guidelines_checked: false }), /Verified teaching guidelines/);
  assert.equal((await call(db, "save_reiki_master_bridge_arrangement", { ...data, status: "approved" })).status, "approved");
  await assert.rejects(call(db, "save_reiki_master_bridge_arrangement", { ...data, status: "delete" }), /Only an unused pending/);
  await reserve(who, "private");
  await assert.rejects(call(db, "save_reiki_master_bridge_arrangement", { ...data, status: "withdrawn" }), /Purchased or reserved arrangements are retained/);
  const unused = await student();
  const pending = { ...data, review_id: unused.review.id };
  await call(db, "save_reiki_master_bridge_arrangement", pending);
  assert.equal((await call(db, "save_reiki_master_bridge_arrangement", { ...pending, status: "delete" })).status, "delete");
  assert.equal((await db.query("select count(*) from public.reiki_master_bridge_arrangements where review_id=$1", [unused.review.id])).rows[0].count, "0");
  assert.ok(Number((await db.query("select count(*) from public.reiki_master_bridge_operations_audit where action='arrangement_delete'")).rows[0].count)>0);
});

test("expired unpaid checkout reconciliation preserves its provider history and reopening is a separate guarded transition", async () => {
  await enable();
  const who = await student();
  let order = await reserve(who);
  const sessionId = `cs_test_Expired_${order.id.replaceAll("-", "")}`;
  const expiry = new Date(Date.now()-1000).toISOString();
  await db.query("update public.reiki_master_bridge_orders set stripe_checkout_session_id=$2,status='checkout_open',checkout_expires_at=$3 where id=$1", [order.id,sessionId,expiry]);
  const data = ownerInput({ order_id: order.id, checkout_session_id: sessionId, checkout_attempt: 1, provider_status: "expired", payment_status: "unpaid", checkout_expires_at: expiry, amount_cents: 11100, agreement_hash: order.agreement_hash });
  await assert.rejects(call(db, "reconcile_reiki_master_bridge_checkout", { ...data, payment_status: "paid" }), /verified expired unpaid/);
  await assert.rejects(call(db, "reopen_reiki_master_bridge_order", ownerInput({ order_id: order.id, checkout_attempt: 1 })), /separately reconciled/);
  order = await call(db, "reconcile_reiki_master_bridge_checkout", data); assert.equal(order.status, "expired");
  await db.query("update public.reiki_master_bridge_launch set live_registration_ends=now()-interval '1 second'");
  await assert.rejects(call(db, "reopen_reiki_master_bridge_order", ownerInput({ order_id: order.id, checkout_attempt: 1 })), /registration has closed/);
  await enable();
  order = await call(db, "reopen_reiki_master_bridge_order", ownerInput({ order_id: order.id, checkout_attempt: 1 }));
  assert.equal(order.status, "reserved"); assert.equal(order.checkout_attempt, 2); assert.equal(order.stripe_checkout_session_id, null);
  assert.equal((await db.query("select checkout_session_id from public.reiki_master_bridge_checkout_history where order_id=$1", [order.id])).rows[0].checkout_session_id, sessionId);
  await assert.rejects(call(db, "reconcile_reiki_master_bridge_checkout", data), /verified expired unpaid/);
});

test("Bridge refund reviews record separately verified existing refunds without altering Master accounting or student access", async () => {
  await enable();
  const who = await student(); const order = await finalize(await reserve(who));
  const before = (await db.query("select enrollment_count from public.reiki_master_cohorts where id=$1", [cohort])).rows[0].enrollment_count;
  const data = ownerInput({ order_id: order.id, checkout_session_id: order.stripe_checkout_session_id, requested_at: new Date().toISOString(), services_begun: "unknown", written_request: "Synthetic separate Bridge refund request for owner review.", facts: { purchase_scope: "bridge_only", policy_decision: "owner_review_required", paid_cents: 11100, refunded_cents: 2500, agreement_hash: order.agreement_hash } });
  await assert.rejects(call(db, "record_reiki_master_bridge_refund_review", { ...data, facts: { ...data.facts, paid_cents: 199700, purchase_scope: "master" } }), /independent Bridge refund facts/);
  const review = await call(db, "record_reiki_master_bridge_refund_review", data); assert.equal(review.services_begun, "unknown");
  assert.equal((await db.query("select refunded_cents,status from public.reiki_master_bridge_orders where id=$1", [order.id])).rows[0].refunded_cents, 2500);
  assert.equal((await db.query("select enrollment_count from public.reiki_master_cohorts where id=$1", [cohort])).rows[0].enrollment_count,before);
  await assert.rejects(call(db, "record_reiki_master_bridge_refund_review", { ...data, facts: { ...data.facts, refunded_cents: 0 } }), /independent Bridge refund facts/);
  for (const role of ["anon", "authenticated"]) {
    await db.query(`set role ${role}`);
    try { await assert.rejects(call(db, "list_reiki_master_bridge_operations", ownerInput()), /permission denied/); await assert.rejects(db.query("select * from public.reiki_master_bridge_operations_audit"), /permission denied/); }
    finally { await db.query("reset role"); }
  }
});

test.after(async () => { await Promise.all(clients.map((client) => client.end())); await pg.stop(); await rm(directory, { recursive: true, force: true }); });
