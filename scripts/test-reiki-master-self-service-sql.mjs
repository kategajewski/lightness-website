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
const listener = net.createServer(); await new Promise((resolve,reject) => { listener.once("error",reject); listener.listen(0,"127.0.0.1",resolve); }); const port = listener.address().port; await new Promise(resolve=>listener.close(resolve));
const directory = await mkdtemp(path.join(os.tmpdir(), "reiki-master-certificates-"));
const pg = new EmbeddedPostgres({ databaseDir:path.join(directory,"db"),port,user:"postgres",password:randomBytes(20).toString("hex"),persistent:false,postgresFlags:["-c","listen_addresses=127.0.0.1","-c",`unix_socket_directories=${directory}`],onLog:()=>{},onError:()=>{} });
await pg.initialise(); await pg.start();
const clients=await Promise.all(Array.from({length:8},async()=>{const c=pg.getPgClient("postgres","127.0.0.1");await c.connect();return c;})); const db=clients[0];
test.after(async()=>{await Promise.all(clients.map(c=>c.end()));await pg.stop();await rm(directory,{recursive:true,force:true});});
await db.query("create role anon;create role authenticated;create role service_role bypassrls;create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text,metadata jsonb,unique(bucket_id,name));alter table storage.objects enable row level security;grant usage on schema storage to anon,authenticated,service_role;grant select,insert,update,delete on storage.objects to anon,authenticated,service_role;create policy older_broad_policy on storage.objects for all to anon,authenticated using(true) with check(true);create table public.member_access(email text,offer_slug text,access_status text)");
for(const file of ["202612020001_reiki_master_founding_enrollment.sql","202612020002_reiki_master_admission_reservations.sql","202612020004_reiki_master_bridge.sql","202612020005_reiki_master_payment_care.sql","202612020006_reiki_master_payment_notifications_portal.sql","202612020007_reiki_master_bridge_operations.sql","202612030008_reiki_master_certificate_self_enrollment.sql"]) await db.query(await readFile(new URL(`../supabase/migrations/${file}`,import.meta.url),"utf8"));
const cohort="reiki-rising-master-2027-founding"; const hash=value=>createHash("sha256").update(value).digest("hex");
async function rpc(name,input,c=db){return(await c.query(`select public.${name}($1::jsonb) as result`,[JSON.stringify(input)])).rows[0].result;}
async function enable(){await db.query("update public.reiki_master_cohorts set checkout_approved=true,certificate_enrollment_approved=true,early_bird_ends_exclusive=now()+interval '1 hour',enrollment_ends_exclusive=now()+interval '2 hours' where id=$1",[cohort]);}
async function input(overrides={}){const id=randomUUID();const value={application_id:id,request_id:randomUUID(),cohort_id:cohort,student_name:"Synthetic Example",student_email:`${randomUUID()}@example.test`,reiki_level:"reiki_2",teacher_lineage:"Synthetic Reiki teacher",reiki2_completed_date:"2026-07-28",holy_fire_placements:"not_received",contact_consent:true,certificate_acknowledgment:true,certificate_bucket:"reiki-master-certificates",certificate_storage_key:`${cohort}/${id}/${randomUUID()}.pdf`,certificate_mime_type:"application/pdf",certificate_size_bytes:48,certificate_sha256:hash(`synthetic file ${id}`),input_hash:hash(randomUUID()),invitation_token_hash:hash(randomUUID()),invitation_expires_at:new Date(Date.now()+3600000).toISOString(),...overrides};await db.query("insert into storage.objects(bucket_id,name,metadata) values($1,$2,$3)",[value.certificate_bucket,value.certificate_storage_key,{size:value.certificate_size_bytes,mimetype:value.certificate_mime_type}]);return value;}

test("certificate storage and database enrollment remain private and independently closed",async()=>{
 const flags=(await db.query("select checkout_approved,certificate_enrollment_approved from public.reiki_master_cohorts where id=$1",[cohort])).rows[0];assert.equal(flags.checkout_approved,false);assert.equal(flags.certificate_enrollment_approved,false);
 const bucket=(await db.query("select * from storage.buckets where id='reiki-master-certificates'")).rows[0];assert.equal(bucket.public,false);assert.equal(Number(bucket.file_size_limit),3145728);
 await assert.rejects(rpc("submit_reiki_master_certificate_application",await input()),/activation is pending/);
});
test("a retained private certificate creates self-policy admission without claiming owner verification",async()=>{
 await enable();const value=await input();const result=await rpc("submit_reiki_master_certificate_application",value);assert.equal(result.admission_method,"certificate_self_enrollment");
 const row=(await db.query("select * from public.reiki_master_enrollment_reviews where id=$1",[result.review_id])).rows[0];assert.equal(row.reviewed_by,"certificate_self_enrollment_policy");assert.equal(row.bridge_requirement,"needs_bridge");assert.equal(row.certificate_application_id,value.application_id);
 const invitation=await rpc("lookup_reiki_master_invitation",{token_hash:value.invitation_token_hash});assert.equal(invitation.admission_method,"certificate_self_enrollment");assert.equal(invitation.certificate_application_id,value.application_id);assert.equal(invitation.already_enrolled,false);
 assert.ok(!("certificate_storage_key" in invitation));assert.ok(!("certificate_sha256" in invitation));
});
test("eight concurrent exact retries retain one review, application and invitation",async()=>{
 const value=await input();const results=await Promise.all(clients.map(c=>rpc("submit_reiki_master_certificate_application",value,c)));assert.equal(new Set(results.map(r=>r.application_id)).size,1);assert.equal(new Set(results.map(r=>r.review_id)).size,1);
 assert.equal((await db.query("select count(*)::int n from public.reiki_master_certificate_applications where request_id=$1",[value.request_id])).rows[0].n,1);assert.equal((await db.query("select count(*)::int n from public.reiki_master_invitations where review_id=$1",[results[0].review_id])).rows[0].n,1);
 await assert.rejects(rpc("submit_reiki_master_certificate_application",{...value,input_hash:hash("changed")}),/retry identity/);
 await assert.rejects(rpc("submit_reiki_master_certificate_application",{...value,invitation_token_hash:hash("rotated secret")}),/Existing submission/);
});
test("new request IDs cannot rotate an existing submission or create multiple person records",async()=>{
 const value=await input();const accepted=await rpc("submit_reiki_master_certificate_application",value);await assert.rejects(rpc("submit_reiki_master_certificate_application",await input({student_email:value.student_email})),/Existing submission/);
 assert.equal((await rpc("lookup_reiki_master_invitation",{token_hash:value.invitation_token_hash})).review_id,accepted.review_id);
});
test("six-month cutoff is inclusive and only active existing Reiki I and II course access permits a recent graduate",async()=>{
 await rpc("submit_reiki_master_certificate_application",await input({reiki2_completed_date:"2026-07-28"}));
 for(const access of [undefined,["reiki-rising-fall-2026","inactive"],["reiki-master-mentorship","active"],["reiki-master-bridge","active"],["sound-training","active"]]){const value=await input({reiki2_completed_date:"2026-07-29"});if(access)await db.query("insert into public.member_access values($1,$2,$3)",[value.student_email,...access]);await assert.rejects(rpc("submit_reiki_master_certificate_application",{...value,reiki_rising_student:true}),/personal review/);}
 const ownMissing=await input({reiki2_completed_date:"2026-11-01"});await db.query("insert into public.member_access values($1,'reiki-rising-fall-2026','active')",[ownMissing.student_email]);await db.query("delete from storage.objects where name=$1",[ownMissing.certificate_storage_key]);await assert.rejects(rpc("submit_reiki_master_certificate_application",ownMissing),/Stored private certificate/);
 for(const slug of ["reiki-rising","reiki-rising-fall-2026"]){const value=await input({reiki2_completed_date:"2026-11-01"});await db.query("insert into public.member_access values($1,$2,'active')",[value.student_email,slug]);const result=await rpc("submit_reiki_master_certificate_application",value);const stored=(await db.query("select reiki_rising_exception_used from public.reiki_master_certificate_applications where id=$1",[result.application_id])).rows[0];assert.equal(stored.reiki_rising_exception_used,true);}
});
test("existing owner-reviewed identity and Holy Fire history are preserved",async()=>{
 const value=await input({holy_fire_placements:"not_received"});const key=randomUUID();const review=(await db.query("insert into public.reiki_master_enrollment_reviews(cohort_id,student_key,student_email,student_name,decision,bridge_requirement,reviewed_by,reviewed_at) values($1,$2,$3,'Owner reviewed name','approved','already_qualified','kate@example.test',now()) returning id",[cohort,key,value.student_email])).rows[0];
 const result=await rpc("submit_reiki_master_certificate_application",value);assert.equal(result.review_id,review.id);assert.equal(result.admission_method,"owner_review");const stored=(await db.query("select student_key,bridge_requirement,student_name,reviewed_by,certificate_application_id from public.reiki_master_enrollment_reviews where id=$1",[review.id])).rows[0];assert.equal(stored.certificate_application_id,result.application_id);assert.equal(stored.student_key,key);assert.equal(stored.bridge_requirement,"already_qualified");assert.equal(stored.student_name,"Owner reviewed name");assert.equal(stored.reviewed_by,"kate@example.test");
});
test("missing private objects and mismatched metadata cannot establish admission or checkout proof",async()=>{
 const missing=await input();await db.query("delete from storage.objects where name=$1",[missing.certificate_storage_key]);await assert.rejects(rpc("submit_reiki_master_certificate_application",missing),/Stored private certificate/);
 const mismatch=await input();await assert.rejects(rpc("submit_reiki_master_certificate_application",{...mismatch,certificate_size_bytes:49}),/Stored private certificate/);
 const value=await input();const result=await rpc("submit_reiki_master_certificate_application",value);await db.query("delete from storage.objects where name=$1",[value.certificate_storage_key]);assert.equal(await rpc("lookup_reiki_master_invitation",{token_hash:value.invitation_token_hash}),null);assert.equal((await db.query("select public.has_reiki_master_certificate_proof($1) proof",[result.review_id])).rows[0].proof,false);
 await assert.rejects(db.query("insert into public.reiki_master_enrollment_reviews(cohort_id,student_key,student_email,decision,bridge_requirement,reviewed_by,reviewed_at,admission_method,certificate_application_id) values($1,$2,$3,'approved','needs_bridge','certificate_self_enrollment_policy',now(),'certificate_self_enrollment',$4)",[cohort,randomUUID(),`${randomUUID()}@example.test`,value.application_id]),/matching private certificate/);
});
test("ordinary roles cannot read certificate rows or objects despite older permissive storage rules",async()=>{
 const value=await input();await rpc("submit_reiki_master_certificate_application",value);await db.query("insert into storage.objects(bucket_id,name,metadata) values('ordinary-bucket','ordinary-file','{}')");
 for(const role of ["anon","authenticated"]){await db.query(`set role ${role}`);await assert.rejects(db.query("select * from public.reiki_master_certificate_applications"),/permission denied/);await assert.rejects(rpc("submit_reiki_master_certificate_application",value),/permission denied/);const objects=(await db.query("select bucket_id from storage.objects")).rows;assert.ok(objects.every(row=>row.bucket_id!=="reiki-master-certificates"));assert.ok(objects.some(row=>row.bucket_id==="ordinary-bucket"));await assert.rejects(db.query("insert into storage.objects(bucket_id,name,metadata) values('reiki-master-certificates','forged','{}')"),/row-level security/);await db.query("reset role");}
});


test("an owner invitation cannot open a new payment hold until its matching private certificate is retained",async()=>{
 const email=`${randomUUID()}@example.test`;const review=(await db.query("insert into public.reiki_master_enrollment_reviews(cohort_id,student_key,student_email,student_name,decision,bridge_requirement,reviewed_by,reviewed_at) values($1,$2,$3,'Owner reviewed','approved','already_qualified','kate@example.test',now()) returning *",[cohort,randomUUID(),email])).rows[0];
 const oldToken=hash(randomUUID());await db.query("insert into public.reiki_master_invitations(review_id,token_hash,expires_at,issued_by) values($1,$2,now()+interval '1 hour','kate@example.test')",[review.id,oldToken]);
 const document=JSON.stringify({version:"certificate-test-1",policy:"Synthetic certificate-first checkout agreement only"});const agreementHash=hash(document);await db.query("update public.reiki_master_cohorts set agreement_version='certificate-test-1',agreement_hash=$1 where id=$2",[agreementHash,cohort]);
 const details={cohort_id:cohort,review_id:review.id,invitation_token_hash:oldToken,request_id:randomUUID(),payment_option:"full",price_phase:"early_bird",total_tuition_cents:199700,initial_paid_cents:199700,stripe_livemode:false,agreement_version:"certificate-test-1",agreement_hash:agreementHash,agreement_document:document,agreement_full_name:"Owner reviewed",ack_price_phase:"early_bird",ack_total_cents:199700,acknowledgments:{tuition:true,payment_schedule:true,refunds:true,missed_payments:true,attendance_certification:true,bridge_requirements:true}};
 await assert.rejects(rpc("create_reiki_master_checkout_hold",details),/Stored matching private certificate/);
 const certificate=await input({student_email:email});const accepted=await rpc("submit_reiki_master_certificate_application",certificate);assert.equal(accepted.review_id,review.id);assert.equal(accepted.admission_method,"owner_review");
 const hold=await rpc("create_reiki_master_checkout_hold",{...details,invitation_token_hash:certificate.invitation_token_hash});assert.equal(hold.review_id,review.id);assert.equal(hold.status,"reserved");
 await db.query("delete from storage.objects where name=$1",[certificate.certificate_storage_key]);await assert.rejects(rpc("create_reiki_master_checkout_hold",{...details,invitation_token_hash:certificate.invitation_token_hash}),/Stored matching private certificate/);
});

test("the identical certificate cannot create another student or bonus identity under a different email",async()=>{
 const first=await input();const accepted=await rpc("submit_reiki_master_certificate_application",first);const other=await input({certificate_sha256:first.certificate_sha256});
 await assert.rejects(rpc("submit_reiki_master_certificate_application",other),error=>error.code==="23505");
 assert.equal((await db.query("select count(*)::int n from public.reiki_master_certificate_applications where cohort_id=$1 and certificate_sha256=$2",[cohort,first.certificate_sha256])).rows[0].n,1);
 assert.equal((await db.query("select count(*)::int n from public.reiki_master_enrollment_reviews where cohort_id=$1 and student_email=$2",[cohort,other.student_email])).rows[0].n,0);
 assert.equal((await rpc("lookup_reiki_master_invitation",{token_hash:first.invitation_token_hash})).review_id,accepted.review_id);
});
