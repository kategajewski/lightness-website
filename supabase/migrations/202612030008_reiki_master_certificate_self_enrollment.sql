-- STAGED ONLY. The new code and database self-enrollment gates remain false.
-- Upload is document collection plus student attestation, not verification by Kate.
begin;

alter table public.reiki_master_cohorts
  add column certificate_enrollment_approved boolean not null default false,
  add column program_starts_date date not null default '2027-01-28';

create table public.reiki_master_certificate_applications (
  id uuid primary key,
  request_id uuid not null unique,
  cohort_id text not null references public.reiki_master_cohorts(id),
  review_id uuid references public.reiki_master_enrollment_reviews(id),
  student_name text not null check(length(trim(student_name)) between 2 and 120),
  student_email text not null check(student_email=lower(trim(student_email)) and length(student_email) between 3 and 254),
  reiki_level text not null check(reiki_level in ('reiki_2','master')),
  teacher_lineage text not null check(length(trim(teacher_lineage)) between 2 and 2000),
  reiki2_completed_date date not null check(reiki2_completed_date>='1900-01-01'),
  holy_fire_placements text not null check(holy_fire_placements in ('already_received','not_received')),
  reiki_rising_exception_used boolean not null default false,
  certificate_bucket text not null check(certificate_bucket='reiki-master-certificates'),
  certificate_storage_key text not null unique,
  certificate_mime_type text not null check(certificate_mime_type in ('application/pdf','image/jpeg','image/png')),
  certificate_size_bytes integer not null check(certificate_size_bytes between 8 and 3145728),
  certificate_sha256 text not null check(certificate_sha256 ~ '^[a-f0-9]{64}$'),
  input_hash text not null check(input_hash ~ '^[a-f0-9]{64}$'),
  contact_consent boolean not null check(contact_consent),
  certificate_acknowledgment boolean not null check(certificate_acknowledgment),
  invitation_id uuid references public.reiki_master_invitations(id),
  created_at timestamptz not null default now(),
  unique(cohort_id,student_email),
  unique(cohort_id,certificate_sha256),
  check(certificate_storage_key like cohort_id || '/' || id::text || '/%')
);

alter table public.reiki_master_enrollment_reviews
  add column admission_method text not null default 'owner_review' check(admission_method in ('owner_review','certificate_self_enrollment')),
  add column certificate_application_id uuid references public.reiki_master_certificate_applications(id),
  add constraint reiki_master_certificate_admission_evidence check(admission_method<>'certificate_self_enrollment' or certificate_application_id is not null);

alter table public.reiki_master_certificate_applications enable row level security;
revoke all on public.reiki_master_certificate_applications from public,anon,authenticated;
grant select,insert,update,delete on public.reiki_master_certificate_applications to service_role;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('reiki-master-certificates','reiki-master-certificates',false,3145728,array['application/pdf','image/jpeg','image/png'])
 on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;
-- Restrictive policies continue to deny this private bucket even if an older
-- permissive policy grants another website bucket to ordinary browser roles.
create policy reiki_master_private_certificates_only on storage.objects as restrictive for all to anon,authenticated
 using(bucket_id<>'reiki-master-certificates') with check(bucket_id<>'reiki-master-certificates');

create function public.has_reiki_master_certificate_proof(p_review_id uuid) returns boolean
language sql stable security definer set search_path=public,pg_temp as $$
 select exists(select 1 from public.reiki_master_enrollment_reviews r
 join public.reiki_master_certificate_applications a on a.id=r.certificate_application_id and a.review_id=r.id
 join storage.objects o on o.bucket_id=a.certificate_bucket and o.name=a.certificate_storage_key
 where r.id=p_review_id and a.cohort_id=r.cohort_id and a.student_email=r.student_email
 and (o.metadata->>'size')::bigint=a.certificate_size_bytes and o.metadata->>'mimetype'=a.certificate_mime_type)
$$;

create function public.guard_reiki_master_certificate_review() returns trigger
language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if new.admission_method='certificate_self_enrollment' and not exists(
  select 1 from public.reiki_master_certificate_applications a join storage.objects o on o.bucket_id=a.certificate_bucket and o.name=a.certificate_storage_key
  where a.id=new.certificate_application_id and a.cohort_id=new.cohort_id and a.student_email=new.student_email
  and (a.review_id is null or a.review_id=new.id) and (o.metadata->>'size')::bigint=a.certificate_size_bytes and o.metadata->>'mimetype'=a.certificate_mime_type
 ) then raise exception 'Stored matching private certificate evidence is required'; end if;
 return new;
end $$;
create trigger reiki_master_certificate_review_guard before insert or update on public.reiki_master_enrollment_reviews
 for each row execute function public.guard_reiki_master_certificate_review();

create function public.guard_reiki_master_certificate_hold() returns trigger
language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if not public.has_reiki_master_certificate_proof(new.review_id) then raise exception 'Stored matching private certificate evidence is required'; end if;
 return new;
end $$;
create trigger reiki_master_certificate_hold_guard before insert on public.reiki_master_checkout_holds
 for each row execute function public.guard_reiki_master_certificate_hold();

create function public.submit_reiki_master_certificate_application(p_input jsonb) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare
 v_cohort public.reiki_master_cohorts%rowtype; v_app public.reiki_master_certificate_applications%rowtype;
 v_review public.reiki_master_enrollment_reviews%rowtype; v_invite public.reiki_master_invitations%rowtype;
 v_email text:=lower(trim(p_input->>'student_email')); v_exception boolean:=false; v_now timestamptz:=clock_timestamp();
begin
 select * into v_cohort from public.reiki_master_cohorts where id=p_input->>'cohort_id' for update;
 if not found or not v_cohort.checkout_approved or not v_cohort.certificate_enrollment_approved then raise exception 'Certificate enrollment activation is pending'; end if;
 if v_now>=v_cohort.enrollment_ends_exclusive then raise exception 'Master enrollment deadline passed'; end if;
 select * into v_app from public.reiki_master_certificate_applications where request_id=(p_input->>'request_id')::uuid;
 if found then
  if v_app.cohort_id is distinct from v_cohort.id or v_app.student_email is distinct from v_email or v_app.input_hash is distinct from p_input->>'input_hash' then raise exception 'Application retry identity mismatch'; end if;
  select * into v_invite from public.reiki_master_invitations where id=v_app.invitation_id and token_hash=p_input->>'invitation_token_hash' and revoked_at is null and expires_at>v_now;
  if not found then raise exception 'Existing submission requires contact before a new link'; end if;
  select * into v_review from public.reiki_master_enrollment_reviews where id=v_app.review_id;
  if not found or v_review.decision<>'approved' then raise exception 'Existing application needs owner review'; end if;
  return jsonb_build_object('application_id',v_app.id,'review_id',v_review.id,'admission_method',v_review.admission_method,'invitation_expires_at',v_invite.expires_at,'certificate_storage_key',v_app.certificate_storage_key);
 end if;
 if exists(select 1 from public.reiki_master_certificate_applications where cohort_id=v_cohort.id and student_email=v_email) then raise exception 'Existing submission requires the original link or owner contact'; end if;
 if v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' or length(v_email)>254
  or p_input->'contact_consent' is distinct from 'true'::jsonb or p_input->'certificate_acknowledgment' is distinct from 'true'::jsonb
  or p_input->>'invitation_token_hash' !~ '^[a-f0-9]{64}$' or p_input->>'input_hash' !~ '^[a-f0-9]{64}$'
  or (p_input->>'invitation_expires_at')::timestamptz<=v_now or (p_input->>'invitation_expires_at')::timestamptz>least(v_now+interval '7 days',v_cohort.enrollment_ends_exclusive)
  or (p_input->>'reiki2_completed_date')::date>(v_now at time zone 'America/New_York')::date then raise exception 'Complete certificate application details are required'; end if;
 if (p_input->>'reiki2_completed_date')::date>(v_cohort.program_starts_date-interval '6 months')::date then
  select exists(select 1 from public.member_access where lower(trim(email))=v_email and access_status='active' and offer_slug in ('reiki-rising','reiki-rising-fall-2026')) into v_exception;
  if not v_exception then raise exception 'Eligibility requires a personal review'; end if;
 end if;
 select * into v_review from public.reiki_master_enrollment_reviews where cohort_id=v_cohort.id and student_email=v_email for update;
 if found then
  if v_review.decision<>'approved' or v_review.student_key is null or v_review.admission_method<>'owner_review' then raise exception 'Existing application needs owner review'; end if;
  if exists(select 1 from public.reiki_master_checkout_holds where cohort_id=v_cohort.id and student_key=v_review.student_key and status in ('reserved','attached','confirmed'))
   or exists(select 1 from public.reiki_master_enrollments where cohort_id=v_cohort.id and student_key=v_review.student_key) then raise exception 'Existing checkout or enrollment must be reconciled'; end if;
 end if;
 if not exists(select 1 from storage.objects where bucket_id=p_input->>'certificate_bucket' and name=p_input->>'certificate_storage_key'
  and (metadata->>'size')::bigint=(p_input->>'certificate_size_bytes')::integer and metadata->>'mimetype'=p_input->>'certificate_mime_type') then raise exception 'Stored private certificate upload is required'; end if;
 insert into public.reiki_master_certificate_applications(id,request_id,cohort_id,student_name,student_email,reiki_level,teacher_lineage,reiki2_completed_date,holy_fire_placements,reiki_rising_exception_used,
  certificate_bucket,certificate_storage_key,certificate_mime_type,certificate_size_bytes,certificate_sha256,input_hash,contact_consent,certificate_acknowledgment)
 values((p_input->>'application_id')::uuid,(p_input->>'request_id')::uuid,v_cohort.id,p_input->>'student_name',v_email,p_input->>'reiki_level',p_input->>'teacher_lineage',
  (p_input->>'reiki2_completed_date')::date,p_input->>'holy_fire_placements',v_exception,p_input->>'certificate_bucket',p_input->>'certificate_storage_key',p_input->>'certificate_mime_type',
  (p_input->>'certificate_size_bytes')::integer,p_input->>'certificate_sha256',p_input->>'input_hash',true,true) returning * into v_app;
 if v_review.id is null then
  insert into public.reiki_master_enrollment_reviews(cohort_id,student_key,student_email,student_name,decision,bridge_requirement,reviewed_by,reviewed_at,admission_method,certificate_application_id)
  values(v_cohort.id,gen_random_uuid(),v_email,p_input->>'student_name','approved',case when p_input->>'holy_fire_placements'='already_received' then 'already_qualified' else 'needs_bridge' end,
   'certificate_self_enrollment_policy',v_now,'certificate_self_enrollment',v_app.id) returning * into v_review;
 else
  -- An owner invitation is not a certificate waiver. Preserve the canonical
  -- reviewed identity/history while attaching the student's retained file.
  update public.reiki_master_enrollment_reviews set certificate_application_id=v_app.id where id=v_review.id returning * into v_review;
 end if;
 update public.reiki_master_certificate_applications set review_id=v_review.id where id=v_app.id returning * into v_app;
 update public.reiki_master_invitations set revoked_at=v_now where review_id=v_review.id and revoked_at is null;
 insert into public.reiki_master_invitations(review_id,token_hash,expires_at,issued_by)
 values(v_review.id,p_input->>'invitation_token_hash',(p_input->>'invitation_expires_at')::timestamptz,'certificate_self_enrollment_policy') returning * into v_invite;
 update public.reiki_master_certificate_applications set invitation_id=v_invite.id where id=v_app.id;
 return jsonb_build_object('application_id',v_app.id,'review_id',v_review.id,'admission_method',v_review.admission_method,'invitation_expires_at',v_invite.expires_at,'certificate_storage_key',v_app.certificate_storage_key);
end $$;

create or replace function public.create_reiki_master_checkout_hold(p_input jsonb) returns jsonb
language plpgsql security definer set search_path = public,pg_temp as $$
declare
  v_cohort public.reiki_master_cohorts%rowtype; v_review public.reiki_master_enrollment_reviews%rowtype;
  v_invite public.reiki_master_invitations%rowtype; v_hold public.reiki_master_checkout_holds%rowtype;
  v_now timestamptz; v_phase text; v_total integer; v_first integer; v_count integer;
  v_payments jsonb; v_index integer; v_open integer; v_key text;
begin
  select * into v_cohort from public.reiki_master_cohorts where id=p_input->>'cohort_id' for update;
  if not found then raise exception 'Unknown Master cohort'; end if;
  v_now := clock_timestamp();
  if not v_cohort.checkout_approved then raise exception 'Master checkout approval is pending'; end if;
  if v_now >= v_cohort.enrollment_ends_exclusive then raise exception 'Master enrollment deadline passed'; end if;
  select * into v_review from public.reiki_master_enrollment_reviews where id=(p_input->>'review_id')::uuid and cohort_id=v_cohort.id for update;
  if not found or v_review.decision <> 'approved' or v_review.student_key is null or v_review.bridge_requirement='unknown' then raise exception 'Approved matching eligibility review required'; end if;
  -- All new payment attempts require a retained private certificate, including owner-reviewed invitations.
  if not public.has_reiki_master_certificate_proof(v_review.id) then raise exception 'Stored matching private certificate evidence is required'; end if;
  select * into v_invite from public.reiki_master_invitations where token_hash=p_input->>'invitation_token_hash' and review_id=v_review.id and revoked_at is null and expires_at > v_now;
  if not found then raise exception 'Current enrollment invitation required'; end if;
  if exists(select 1 from public.reiki_master_enrollments where cohort_id=v_cohort.id and student_key=v_review.student_key) then raise exception 'Student is already enrolled'; end if;
  select * into v_hold from public.reiki_master_checkout_holds where request_id=(p_input->>'request_id')::uuid;
  if found then
    if v_hold.review_id is distinct from v_review.id or v_hold.invitation_id is distinct from v_invite.id or v_hold.payment_option is distinct from p_input->>'payment_option'
      or v_hold.agreement_hash is distinct from p_input->>'agreement_hash' or v_hold.agreement_full_name is distinct from trim(p_input->>'agreement_full_name')
      or v_hold.stripe_livemode is distinct from (p_input->>'stripe_livemode')::boolean then raise exception 'Checkout request identity mismatch'; end if;
    if p_input->>'ack_price_phase' is distinct from v_hold.price_phase or (p_input->>'ack_total_cents')::integer is distinct from v_hold.total_tuition_cents then raise exception 'Displayed tuition changed; review the current quote'; end if;
    if v_hold.status not in ('reserved','attached') or coalesce(v_hold.checkout_expires_at,v_hold.expires_at) <= v_now then raise exception 'Checkout request needs reconciliation'; end if;
    return to_jsonb(v_hold) || jsonb_build_object('hold_id',v_hold.id);
  end if;
  if exists(select 1 from public.reiki_master_checkout_holds where cohort_id=v_cohort.id and student_key=v_review.student_key and status in ('reserved','attached')) then raise exception 'Existing checkout must be resumed or reconciled'; end if;
  select count(*) into v_open from public.reiki_master_checkout_holds where cohort_id=v_cohort.id and status in ('reserved','attached');
  if v_cohort.enrollment_count + v_open >= v_cohort.maximum_students then raise exception 'Master cohort is full or places are temporarily held'; end if;
  v_phase := case when v_now < v_cohort.early_bird_ends_exclusive then 'early_bird' else 'regular' end;
  -- Proposed owner-review policy: the quote is fixed when this hold is created.
  -- An already-open Checkout may complete within its finite provider expiry
  -- after a tuition/enrollment cutoff. New holds still stop at the deadline.
  if p_input->>'payment_option'='full' then
    v_count:=1; v_total:=case when v_phase='early_bird' then v_cohort.early_full_cents else v_cohort.regular_full_cents end; v_first:=v_total;
  elsif p_input->>'payment_option' in ('plan-4','plan-6','plan-8') then
    v_count:=substring(p_input->>'payment_option' from 6)::integer;
    v_total:=case when v_phase='early_bird' then v_cohort.early_plan_total_cents else v_cohort.regular_plan_total_cents end;
    v_first:=round(v_total::numeric/v_count)::integer;
  else raise exception 'Invalid Master tuition option'; end if;
  -- A stale rendered page must not authorize a higher post-cutoff price. These
  -- are acknowledgment expectations only; the charge is always server-derived.
  if p_input->>'ack_price_phase' is distinct from v_phase or (p_input->>'ack_total_cents')::integer is distinct from v_total then raise exception 'Displayed tuition changed; review the current quote'; end if;
  if p_input->>'price_phase' is distinct from v_phase or (p_input->>'total_tuition_cents')::integer is distinct from v_total or (p_input->>'initial_paid_cents')::integer is distinct from v_first then raise exception 'Master tuition does not match server configuration'; end if;
  if v_cohort.agreement_version is null or v_cohort.agreement_hash is null or p_input->>'agreement_version' is distinct from v_cohort.agreement_version
    or p_input->>'agreement_hash' is distinct from v_cohort.agreement_hash
    or encode(sha256(convert_to(p_input->>'agreement_document','UTF8')),'hex') is distinct from v_cohort.agreement_hash then raise exception 'Approved agreement version and document required'; end if;
  foreach v_key in array array['tuition','payment_schedule','refunds','missed_payments','attendance_certification','bridge_requirements'] loop
    if p_input->'acknowledgments'->v_key is distinct from 'true'::jsonb then raise exception 'Every enrollment acknowledgment is required'; end if;
  end loop;
  v_payments:='[]'::jsonb;
  for v_index in 1..v_count loop v_payments:=v_payments || jsonb_build_array(case when v_index=v_count then v_total-v_first*(v_count-1) else v_first end); end loop;
  insert into public.reiki_master_checkout_holds(request_id,cohort_id,review_id,invitation_id,student_key,student_email,payment_option,price_phase,
    total_tuition_cents,initial_paid_cents,payments_cents,stripe_livemode,agreement_version,agreement_hash,agreement_document,agreement_full_name,acknowledgments,accepted_at,expires_at,created_at)
  values((p_input->>'request_id')::uuid,v_cohort.id,v_review.id,v_invite.id,v_review.student_key,v_review.student_email,p_input->>'payment_option',v_phase,
    v_total,v_first,v_payments,(p_input->>'stripe_livemode')::boolean,p_input->>'agreement_version',p_input->>'agreement_hash',p_input->>'agreement_document',trim(p_input->>'agreement_full_name'),p_input->'acknowledgments',v_now,v_now+interval '30 minutes',v_now) returning * into v_hold;
  return to_jsonb(v_hold) || jsonb_build_object('hold_id',v_hold.id);
end $$;

create or replace function public.lookup_reiki_master_invitation(p_input jsonb) returns jsonb
language sql security definer set search_path = public,pg_temp as $$
  select jsonb_build_object('review_id',r.id,'student_email',r.student_email,'student_name',r.student_name,
    'bridge_requirement',r.bridge_requirement,'decision',r.decision,'expires_at',i.expires_at,
    'admission_method',r.admission_method,'certificate_application_id',r.certificate_application_id,
    'already_enrolled',exists(select 1 from public.reiki_master_enrollments e where e.cohort_id=r.cohort_id and e.student_key=r.student_key))
  from public.reiki_master_invitations i join public.reiki_master_enrollment_reviews r on r.id=i.review_id
    join public.reiki_master_cohorts c on c.id=r.cohort_id
  where i.token_hash=p_input->>'token_hash' and i.revoked_at is null and i.expires_at > clock_timestamp()
    and (r.admission_method='owner_review' or public.has_reiki_master_certificate_proof(r.id))
    and r.decision='approved' and r.student_key is not null and r.bridge_requirement <> 'unknown' and c.checkout_approved
  limit 1
$$;

create or replace function public.claim_reiki_master_fulfillment(p_input jsonb) returns jsonb
language plpgsql security definer set search_path = public,pg_temp as $$
declare v_delivery public.reiki_master_fulfillment%rowtype; v_enrollment public.reiki_master_enrollments%rowtype; v_hold public.reiki_master_checkout_holds%rowtype; v_bridge text; v_token uuid; v_review public.reiki_master_enrollment_reviews%rowtype;
begin
  select * into v_enrollment from public.reiki_master_enrollments where id=(p_input->>'enrollment_id')::uuid for update;
  if not found then raise exception 'Confirmed enrollment is required'; end if;
  if not exists(select 1 from public.reiki_master_cohorts where id=v_enrollment.cohort_id and checkout_approved) then raise exception 'Master activation approval is pending'; end if;
  select * into v_hold from public.reiki_master_checkout_holds where enrollment_id=v_enrollment.id and status='confirmed';
  if not found then raise exception 'Confirmed reservation evidence is required'; end if;
  select * into v_review from public.reiki_master_enrollment_reviews where id=v_enrollment.eligibility_review_id;
  if v_review.admission_method='certificate_self_enrollment' and not public.has_reiki_master_certificate_proof(v_review.id) then raise exception 'Retained private certificate evidence is unavailable'; end if;
  insert into public.reiki_master_fulfillment(enrollment_id) values(v_enrollment.id) on conflict do nothing;
  select * into v_delivery from public.reiki_master_fulfillment where enrollment_id=v_enrollment.id for update;
  if v_delivery.delivery_status in ('completed','manual_review') then return jsonb_build_object('claimed',false,'status',v_delivery.delivery_status); end if;
  if v_delivery.delivery_status='processing' then
    if v_delivery.lease_until>clock_timestamp() then return jsonb_build_object('claimed',false,'status','processing'); end if;
    -- A worker may have provisioned access or delivered a recovery link before
    -- it stopped. An expired lease is ambiguous, never permission to resend.
    update public.reiki_master_fulfillment set delivery_status='manual_review',lease_token=null,lease_until=null,last_error_code='expired_delivery_lease',updated_at=clock_timestamp() where enrollment_id=v_enrollment.id;
    return jsonb_build_object('claimed',false,'status','manual_review');
  end if;
  v_token:=gen_random_uuid();
  update public.reiki_master_fulfillment set delivery_status='processing',lease_token=v_token,lease_until=clock_timestamp()+interval '5 minutes',attempts=attempts+1,updated_at=clock_timestamp() where enrollment_id=v_enrollment.id;
  select bridge_requirement into v_bridge from public.reiki_master_enrollment_reviews where id=v_enrollment.eligibility_review_id;
  return jsonb_build_object('claimed',true,'enrollment',to_jsonb(v_enrollment),'bridge_requirement',v_bridge,
    'admission_method',v_review.admission_method,'certificate_application_id',v_review.certificate_application_id,'agreement_document',v_hold.agreement_document,
    'agreement_version',v_hold.agreement_version,'agreement_hash',v_hold.agreement_hash,'agreement_full_name',v_hold.agreement_full_name,'accepted_at',v_hold.accepted_at,'lease_token',v_token);
end $$;

revoke all on function public.has_reiki_master_certificate_proof(uuid),public.guard_reiki_master_certificate_review(),public.guard_reiki_master_certificate_hold(),public.submit_reiki_master_certificate_application(jsonb) from public,anon,authenticated;
grant execute on function public.has_reiki_master_certificate_proof(uuid),public.submit_reiki_master_certificate_application(jsonb) to service_role;
commit;
