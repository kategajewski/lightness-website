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
const directory = await mkdtemp(path.join(os.tmpdir(), "reiki-master-care-"));
const pg = new EmbeddedPostgres({ databaseDir: path.join(directory, "db"), port, user: "postgres", password: randomBytes(20).toString("hex"), persistent: false,
  postgresFlags: ["-c", "listen_addresses=127.0.0.1", "-c", `unix_socket_directories=${directory}`], onLog: () => {}, onError: () => {} });
await pg.initialise(); await pg.start();
const clients = await Promise.all(Array.from({ length: 16 }, async () => { const client = pg.getPgClient("postgres", "127.0.0.1"); await client.connect(); await client.query("set statement_timeout='15s';set lock_timeout='12s'"); return client; }));
const db = clients[0];
test.after(async () => { await Promise.all(clients.map((client) => client.end())); await pg.stop(); await rm(directory, { recursive: true, force: true }); });
await db.query("create role anon;create role authenticated;create role service_role bypassrls");
for (const file of ["202612020001_reiki_master_founding_enrollment.sql", "202612020005_reiki_master_payment_care.sql"]) await db.query(await readFile(new URL(`../supabase/migrations/${file}`, import.meta.url), "utf8"));
const cohort = "reiki-rising-master-2027-founding";
async function rpc(name, value, client = db) { return (await client.query(`select public.${name}($1::jsonb) as result`, [JSON.stringify(value)])).rows[0].result; }
async function reset() {
  await db.query("truncate public.reiki_master_invoice_events,public.reiki_master_payment_issues,public.reiki_master_payment_plan_accounts,public.reiki_master_enrollments,public.reiki_master_enrollment_reviews");
  await db.query("update public.reiki_master_cohorts set checkout_approved=true,payment_care_approved=true where id=$1", [cohort]);
}
async function enrollment(index = randomUUID()) {
  const email = `student-${index}@example.test`; const key = randomUUID();
  const review = (await db.query("insert into public.reiki_master_enrollment_reviews(cohort_id,student_key,student_email,decision,bridge_requirement,reviewed_by,reviewed_at) values($1,$2,$3,'approved','already_qualified','kate@example.test',now()) returning *", [cohort, key, email])).rows[0];
  return (await db.query("insert into public.reiki_master_enrollments(cohort_id,eligibility_review_id,student_key,student_email,enrollment_number,checkout_session_id,stripe_livemode,payment_option,price_phase,total_tuition_cents,initial_paid_cents,bonus_kind) values($1,$2,$3,$4,(select count(*)+1 from public.reiki_master_enrollments),$5,false,'plan-6','early_bird',229700,38283,'none') returning *", [cohort, review.id, key, email, `cs_test_${randomUUID().replaceAll("-", "")}`])).rows[0];
}
async function account() {
  const enrolled = await enrollment();
  const input = { enrollment_id: enrolled.id, subscription_id: `sub_test_${randomUUID().replaceAll("-", "")}`, customer_id: `cus_test_${randomUUID().replaceAll("-", "")}`, stripe_livemode: false };
  return { account: await rpc("register_reiki_master_payment_plan", input), enrollment: enrolled, input };
}
function failure(a, overrides = {}) { return { event_id: `evt_test_${randomUUID().replaceAll("-", "")}`, event_type: "invoice.payment_failed", event_created: new Date(Date.now() - 3600000).toISOString(),
  invoice_id: `in_test_${randomUUID().replaceAll("-", "")}`, subscription_id: a.subscription_id, customer_id: a.customer_id, stripe_livemode: false,
  state: "failed", amount_due_cents: 38283, amount_remaining_cents: 38283, attempt_count: 1, ...overrides }; }
async function issues() { return (await db.query("select * from public.reiki_master_payment_issues")).rows; }

test("payment care migration seeds its own closed database gate", async () => {
  assert.equal((await db.query("select payment_care_approved from public.reiki_master_cohorts where id=$1", [cohort])).rows[0].payment_care_approved, false);
  const enrolled = await enrollment();
  await assert.rejects(rpc("register_reiki_master_payment_plan", { enrollment_id: enrolled.id, subscription_id: "sub_test", customer_id: "cus_test", stripe_livemode: false }), /approval is pending/);
});

test("sixteen concurrent registrations preserve one verified subscription mapping", async () => {
  await reset(); const enrolled = await enrollment(); const value = { enrollment_id: enrolled.id, subscription_id: "sub_test_one", customer_id: "cus_test_one", stripe_livemode: false };
  const results = await Promise.all(clients.map((client) => rpc("register_reiki_master_payment_plan", value, client)));
  assert.equal(new Set(results.map((result) => result.id)).size, 1);
  await assert.rejects(rpc("register_reiki_master_payment_plan", { ...value, customer_id: "cus_other" }), /identity mismatch/);
});

test("sixteen duplicate failure events create one issue and preserve its first failure and grace date", async () => {
  await reset(); const a = (await account()).account; const value = failure(a);
  const results = await Promise.all(clients.map((client) => rpc("record_reiki_master_invoice_event", value, client)));
  assert.equal(new Set(results.map((result) => result.first_failed_at)).size, 1);
  assert.equal(new Set(results.map((result) => result.grace_through_date)).size, 1);
  assert.equal((await issues()).length, 1);
  assert.equal((await db.query("select count(*)::int as count from public.reiki_master_invoice_events")).rows[0].count, 1);
  const initial = (await issues())[0];
  await rpc("record_reiki_master_invoice_event", { ...value, event_id: "evt_test_retry", event_created: new Date().toISOString(), attempt_count: 4 });
  const retried = (await issues())[0];
  assert.equal(retried.first_failed_at.toISOString(), initial.first_failed_at.toISOString());
  assert.equal(String(retried.grace_through_date), String(initial.grace_through_date)); assert.equal(retried.attempt_count, 4);
});

test("payment resolves only its own invoice and stale failures cannot reopen it", async () => {
  await reset(); const a = (await account()).account; const first = failure(a); const second = failure(a);
  await rpc("record_reiki_master_invoice_event", first); await rpc("record_reiki_master_invoice_event", second);
  await rpc("record_reiki_master_invoice_event", { ...first, event_id: "evt_test_paid", event_type: "invoice.paid", state: "paid", amount_remaining_cents: 0, paid_at: new Date().toISOString() });
  await rpc("record_reiki_master_invoice_event", { ...first, event_id: "evt_test_stale" });
  const stored = await issues(); assert.equal(stored.find((issue) => issue.invoice_id === first.invoice_id).issue_status, "resolved");
  assert.equal(stored.find((issue) => issue.invoice_id === second.invoice_id).issue_status, "open");
});

test("a duplicate stale event can reconcile a currently verified paid invoice", async () => {
  await reset(); const a = (await account()).account; const value = failure(a);
  await rpc("record_reiki_master_invoice_event", value);
  const result = await rpc("record_reiki_master_invoice_event", { ...value, state: "paid", amount_remaining_cents: 0, paid_at: new Date().toISOString() });
  assert.equal(result.issue_status, "resolved"); assert.equal(result.notification_status, "not_needed");
});

test("grace queue does not escalate before the proposed Eastern calendar date has passed", async () => {
  await reset(); const a = (await account()).account;
  await rpc("record_reiki_master_invoice_event", failure(a, { event_created: new Date(Date.now() - 6 * 86400000).toISOString() }));
  assert.equal((await rpc("list_reiki_master_payment_review_queue", {})).length, 0);
  await rpc("record_reiki_master_invoice_event", failure(a, { event_created: new Date(Date.now() - 9 * 86400000).toISOString() }));
  const queue = await rpc("list_reiki_master_payment_review_queue", {});
  assert.equal(queue.length, 1); assert.equal(queue[0].action, "owner_review_required");
});

test("Kate-approved alternative arrangements suppress grace escalation and queued reminders", async () => {
  await reset(); const { account: a, enrollment: enrolled } = await account();
  await rpc("record_reiki_master_invoice_event", failure(a, { event_created: new Date(Date.now() - 9 * 86400000).toISOString() }));
  assert.equal((await rpc("list_reiki_master_payment_review_queue", {})).length, 1);
  await rpc("set_reiki_master_payment_arrangement", { enrollment_id: enrolled.id, approved: true, reviewed_by: "kate@example.test", note: "Approved test arrangement" });
  assert.equal((await rpc("list_reiki_master_payment_review_queue", {})).length, 0);
  assert.equal((await issues())[0].notification_status, "not_needed");
  const result = await rpc("record_reiki_master_invoice_event", failure(a, { event_created: new Date(Date.now() - 9 * 86400000).toISOString() }));
  assert.equal(result.notification_status, "not_needed");
});

test("invoice and Stripe identities cannot be reassigned across accounts", async () => {
  await reset(); const first = (await account()).account; const second = (await account()).account; const value = failure(first);
  await rpc("record_reiki_master_invoice_event", value);
  await assert.rejects(rpc("record_reiki_master_invoice_event", { ...failure(second), invoice_id: value.invoice_id }), /another payment plan/);
  await assert.rejects(rpc("record_reiki_master_invoice_event", { ...failure(first), customer_id: "cus_wrong" }), /identity does not match/);
  await assert.rejects(rpc("record_reiki_master_invoice_event", { ...failure(first), stripe_livemode: true }), /identity does not match/);
});

test("concurrent paid and failed events converge to resolved without reopening", async () => {
  await reset(); const a = (await account()).account; const failed = failure(a);
  const paid = { ...failed, event_id: "evt_test_race_paid", event_type: "invoice.paid", state: "paid", amount_remaining_cents: 0, paid_at: new Date().toISOString() };
  await Promise.all([rpc("record_reiki_master_invoice_event", failed, clients[0]), rpc("record_reiki_master_invoice_event", paid, clients[1])]);
  assert.equal((await issues())[0].issue_status, "resolved");
});

test("ordinary roles cannot read issues, register subscriptions or alter arrangements", async () => {
  await reset(); const { account: a, enrollment: enrolled } = await account();
  for (const role of ["anon", "authenticated"]) {
    await db.query(`set role ${role}`);
    try {
      await assert.rejects(db.query("select * from public.reiki_master_payment_issues"), /permission denied/);
      await assert.rejects(rpc("lookup_reiki_master_payment_plan", { subscription_id: a.subscription_id }), /permission denied/);
      await assert.rejects(rpc("set_reiki_master_payment_arrangement", { enrollment_id: enrolled.id, approved: true, reviewed_by: "forged@example.test" }), /permission denied/);
    } finally { await db.query("reset role"); }
  }
});
