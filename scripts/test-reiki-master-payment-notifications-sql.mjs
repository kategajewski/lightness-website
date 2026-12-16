import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import test from "node:test";

const require = createRequire(path.join(process.env.REIKI_MASTER_SQL_TEST_MODULE_ROOT || "/private/tmp/reiki-master-enrollment-test-runtime", "package.json"));
const { default: EmbeddedPostgres } = await import(require.resolve("embedded-postgres"));
const listener = net.createServer(); await new Promise((resolve, reject) => { listener.once("error", reject); listener.listen(0, "127.0.0.1", resolve); });
const port = listener.address().port; await new Promise((resolve) => listener.close(resolve));
const directory = await mkdtemp(path.join(os.tmpdir(), "reiki-master-notifications-"));
const pg = new EmbeddedPostgres({ databaseDir: path.join(directory, "db"), port, user: "postgres", password: randomBytes(20).toString("hex"), persistent: false,
  postgresFlags: ["-c", "listen_addresses=127.0.0.1", "-c", `unix_socket_directories=${directory}`], onLog: () => {}, onError: () => {} });
await pg.initialise(); await pg.start();
const clients = await Promise.all(Array.from({ length: 16 }, async () => { const client = pg.getPgClient("postgres", "127.0.0.1"); await client.connect(); await client.query("set statement_timeout='15s';set lock_timeout='12s'"); return client; }));
const db = clients[0];
test.after(async () => { await Promise.all(clients.map((client) => client.end())); await pg.stop(); await rm(directory, { recursive: true, force: true }); });
await db.query("create role anon;create role authenticated;create role service_role bypassrls");
for (const file of ["202612020001_reiki_master_founding_enrollment.sql", "202612020002_reiki_master_admission_reservations.sql", "202612020005_reiki_master_payment_care.sql", "202612020006_reiki_master_payment_notifications_portal.sql"]) await db.query(await readFile(new URL(`../supabase/migrations/${file}`, import.meta.url), "utf8"));
const cohort = "reiki-rising-master-2027-founding";
async function rpc(name, value, client = db) { return (await client.query(`select public.${name}($1::jsonb) as result`, [JSON.stringify(value)])).rows[0].result; }
async function reset() {
  await db.query("truncate public.reiki_master_payment_method_updates,public.reiki_master_invoice_events,public.reiki_master_payment_issues,public.reiki_master_payment_plan_accounts,public.reiki_master_checkout_holds,public.reiki_master_fulfillment,public.reiki_master_invitations,public.reiki_master_enrollments,public.reiki_master_enrollment_reviews");
  await db.query("update public.reiki_master_cohorts set checkout_approved=true,payment_care_approved=true,payment_portal_approved=true where id=$1", [cohort]);
}
async function account() {
  const email = `student-${randomUUID()}@example.test`; const key = randomUUID();
  const review = (await db.query("insert into public.reiki_master_enrollment_reviews(cohort_id,student_key,student_email,student_name,decision,bridge_requirement,reviewed_by,reviewed_at) values($1,$2,$3,'Alex','approved','already_qualified','kate@example.test',now()) returning *", [cohort, key, email])).rows[0];
  const enrollment = (await db.query("insert into public.reiki_master_enrollments(cohort_id,eligibility_review_id,student_key,student_email,enrollment_number,checkout_session_id,stripe_livemode,payment_option,price_phase,total_tuition_cents,initial_paid_cents,bonus_kind) values($1,$2,$3,$4,(select count(*)+1 from public.reiki_master_enrollments),$5,false,'plan-6','early_bird',229700,38283,'none') returning *", [cohort, review.id, key, email, `cs_test_${randomUUID().replaceAll("-", "")}`])).rows[0];
  const row = await rpc("register_reiki_master_payment_plan", { enrollment_id: enrollment.id, subscription_id: `sub_test_${randomUUID().replaceAll("-", "")}`, customer_id: `cus_test_${randomUUID().replaceAll("-", "")}`, stripe_livemode: false });
  return { ...row, student_email: email };
}
async function failure(a) {
  const value = { event_id: `evt_test_${randomUUID().replaceAll("-", "")}`, event_type: "invoice.payment_failed", event_created: new Date(Date.now() - 3600000).toISOString(),
    invoice_id: `in_test_${randomUUID().replaceAll("-", "")}`, subscription_id: a.subscription_id, customer_id: a.customer_id, stripe_livemode: false,
    state: "failed", amount_due_cents: 38283, amount_remaining_cents: 38283, attempt_count: 1 };
  await rpc("record_reiki_master_invoice_event", value); return value;
}
async function update(a) {
  const value = await rpc("create_reiki_master_payment_update", { student_email: a.student_email, account_id: a.id, baseline_payment_method_id: "pm_test_old" });
  await rpc("attach_reiki_master_payment_update", { student_email: a.student_email, update_id: value.id, portal_session_id: `bps_test_${randomUUID().replaceAll("-", "")}` }); return value;
}

test("notification and portal migrations seed closed database gates", async () => {
  const row = (await db.query("select payment_care_approved,payment_portal_approved from public.reiki_master_cohorts where id=$1", [cohort])).rows[0];
  assert.equal(row.payment_care_approved, false); assert.equal(row.payment_portal_approved, false);
  assert.equal(await rpc("lookup_reiki_master_student_payment_account", { student_email: "student@example.test" }), null);
});
test("sixteen concurrent notification claims produce one lease and stored recipient", async () => {
  await reset(); const a = await account(); const failed = await failure(a);
  const claims = await Promise.all(clients.map((client) => rpc("claim_reiki_master_payment_notification", { invoice_id: failed.invoice_id }, client)));
  const winners = claims.filter((claim) => claim.claimed); assert.equal(winners.length, 1); assert.equal(winners[0].student_email, a.student_email); assert.equal(winners[0].student_name, "Alex");
  await assert.rejects(rpc("finish_reiki_master_payment_notification", { invoice_id: failed.invoice_id, lease_token: randomUUID(), outcome: "sent" }), /Current notification lease/);
  await rpc("finish_reiki_master_payment_notification", { invoice_id: failed.invoice_id, lease_token: winners[0].lease_token, outcome: "sent" });
  assert.equal((await rpc("claim_reiki_master_payment_notification", { invoice_id: failed.invoice_id })).claimed, false);
  assert.equal((await db.query("select notification_attempts from public.reiki_master_payment_issues where invoice_id=$1", [failed.invoice_id])).rows[0].notification_attempts, 1);
});
test("ambiguous send and abandoned leases require manual review without another send claim", async () => {
  await reset(); const a = await account(); const failed = await failure(a);
  const claim = await rpc("claim_reiki_master_payment_notification", { invoice_id: failed.invoice_id });
  await rpc("finish_reiki_master_payment_notification", { invoice_id: failed.invoice_id, lease_token: claim.lease_token, outcome: "manual_review", error_code: "delivery_outcome_uncertain" });
  assert.equal((await rpc("claim_reiki_master_payment_notification", { invoice_id: failed.invoice_id })).status, "manual_review");
  const abandoned = await failure(a); await rpc("claim_reiki_master_payment_notification", { invoice_id: abandoned.invoice_id });
  await db.query("update public.reiki_master_payment_issues set notification_lease_until=now()-interval '1 second' where invoice_id=$1", [abandoned.invoice_id]);
  const queue = await rpc("list_reiki_master_payment_review_queue", {}); assert.equal(queue.length, 2); assert.ok(queue.every((item) => item.action === "notification_delivery_needs_review"));
  const expired = await rpc("claim_reiki_master_payment_notification", { invoice_id: abandoned.invoice_id }); assert.equal(expired.claimed, false); assert.equal(expired.status, "manual_review");
});
test("paid invoices and approved arrangements prevent notification claims", async () => {
  await reset(); const a = await account(); const failed = await failure(a);
  await rpc("record_reiki_master_invoice_event", { ...failed, event_id: "evt_test_paid", event_type: "invoice.paid", state: "paid", amount_remaining_cents: 0, paid_at: new Date().toISOString() });
  assert.equal((await rpc("claim_reiki_master_payment_notification", { invoice_id: failed.invoice_id })).claimed, false);
  const arranged = await failure(a); await rpc("set_reiki_master_payment_arrangement", { enrollment_id: a.enrollment_id, approved: true, reviewed_by: "kate@example.test" });
  assert.equal((await rpc("claim_reiki_master_payment_notification", { invoice_id: arranged.invoice_id })).claimed, false);
});
test("student lookup uses canonical own email and requires all database approvals", async () => {
  await reset(); const a = await account();
  assert.equal((await rpc("lookup_reiki_master_student_payment_account", { student_email: ` ${a.student_email.toUpperCase()} ` })).id, a.id);
  assert.equal(await rpc("lookup_reiki_master_student_payment_account", { student_email: "other@example.test" }), null);
  await db.query("update public.reiki_master_cohorts set payment_portal_approved=false where id=$1", [cohort]);
  assert.equal(await rpc("lookup_reiki_master_student_payment_account", { student_email: a.student_email }), null);
});
test("update states bind account/email, verified provider references and finite expiry", async () => {
  await reset(); const a = await account(); const b = await account(); const state = await update(a);
  assert.equal((await rpc("lookup_reiki_master_payment_update", { student_email: a.student_email, update_id: state.id })).account_id, a.id);
  assert.equal(await rpc("lookup_reiki_master_payment_update", { student_email: b.student_email, update_id: state.id }), null);
  await assert.rejects(rpc("finish_reiki_master_payment_update", { student_email: b.student_email, update_id: state.id, payment_method_id: "pm_test_new" }), /Current authenticated/);
  await assert.rejects(rpc("attach_reiki_master_payment_update", { student_email: a.student_email, update_id: state.id, portal_session_id: "cs_wrong" }), /billing portal/);
  await assert.rejects(rpc("attach_reiki_master_payment_update", { student_email: a.student_email, update_id: state.id, portal_session_id: "bps_test_other" }), /identity cannot change/);
  await db.query("update public.reiki_master_payment_method_updates set expires_at=now()-interval '1 second' where id=$1", [state.id]);
  assert.equal(await rpc("lookup_reiki_master_payment_update", { student_email: a.student_email, update_id: state.id }), null);
  await assert.rejects(rpc("finish_reiki_master_payment_update", { student_email: a.student_email, update_id: state.id, payment_method_id: "pm_test_new" }), /Current authenticated/);
});
test("completion preserves one verified payment-method identity across retries", async () => {
  await reset(); const a = await account(); const state = await update(a); const input = { student_email: a.student_email, update_id: state.id, payment_method_id: "pm_test_new" };
  const first = await rpc("finish_reiki_master_payment_update", input); const second = await rpc("finish_reiki_master_payment_update", input);
  assert.equal(first.completed_at, second.completed_at);
  await assert.rejects(rpc("finish_reiki_master_payment_update", { ...input, payment_method_id: "pm_test_other" }), /cannot change identity/);
});
test("ordinary roles cannot read recipients/card references or execute delivery/portal functions", async () => {
  await reset(); const a = await account(); const failed = await failure(a);
  for (const role of ["anon", "authenticated"]) {
    await db.query(`set role ${role}`);
    try {
      await assert.rejects(db.query("select * from public.reiki_master_payment_method_updates"), /permission denied/);
      await assert.rejects(rpc("claim_reiki_master_payment_notification", { invoice_id: failed.invoice_id }), /permission denied/);
      await assert.rejects(rpc("lookup_reiki_master_student_payment_account", { student_email: a.student_email }), /permission denied/);
      await assert.rejects(rpc("create_reiki_master_payment_update", { student_email: a.student_email, account_id: a.id }), /permission denied/);
    } finally { await db.query("reset role"); }
  }
});
