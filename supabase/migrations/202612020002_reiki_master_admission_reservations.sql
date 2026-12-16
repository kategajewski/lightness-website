-- STAGED ONLY. Every application gate and the seeded database gate stays closed.
-- The nominal 30-minute hold and 60-second provider buffer, including honoring
-- an already-open quote across a cutoff, require Kate's explicit review.
begin;

alter table public.reiki_master_cohorts
  add column agreement_version text,
  add column agreement_hash text check (agreement_hash ~ '^[a-f0-9]{64}$');
alter table public.reiki_master_enrollment_reviews add column student_name text check (length(student_name) <= 120);

create table public.reiki_master_invitations (
  id uuid primary key default gen_random_uuid(),
  review_id uuid not null references public.reiki_master_enrollment_reviews(id),
  token_hash text not null unique check (token_hash ~ '^[a-f0-9]{64}$'),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  issued_by text not null,
  created_at timestamptz not null default now()
);

create table public.reiki_master_checkout_holds (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null unique,
  cohort_id text not null references public.reiki_master_cohorts(id),
  review_id uuid not null references public.reiki_master_enrollment_reviews(id),
  invitation_id uuid not null references public.reiki_master_invitations(id),
  student_key uuid not null,
  student_email text not null,
  status text not null default 'reserved' check (status in ('reserved','attached','confirmed','released')),
  payment_option text not null check (payment_option in ('full','plan-4','plan-6','plan-8')),
  price_phase text not null check (price_phase in ('early_bird','regular')),
  total_tuition_cents integer not null check (total_tuition_cents > 0),
  initial_paid_cents integer not null check (initial_paid_cents > 0),
  payments_cents jsonb not null check (jsonb_typeof(payments_cents) = 'array'),
  stripe_livemode boolean not null,
  agreement_version text not null,
  agreement_hash text not null check (agreement_hash ~ '^[a-f0-9]{64}$'),
  agreement_document text not null check (length(agreement_document) between 20 and 100000),
  agreement_full_name text not null check (length(trim(agreement_full_name)) between 2 and 160),
  acknowledgments jsonb not null,
  accepted_at timestamptz not null default now(),
  expires_at timestamptz not null,
  checkout_session_id text unique,
  checkout_expires_at timestamptz,
  enrollment_id uuid unique references public.reiki_master_enrollments(id),
  released_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (review_id,student_key) references public.reiki_master_enrollment_reviews(id,student_key),
  check (checkout_session_id is null or checkout_session_id ~ '^cs_[A-Za-z0-9_]+$'),
  check ((status = 'confirmed') = (enrollment_id is not null))
);
-- Expired but unreconciled holds still count. The service must verify that a
-- payable Stripe session is expired before releasing its capacity.
create unique index reiki_master_one_open_hold_per_student on public.reiki_master_checkout_holds(cohort_id,student_key)
  where status in ('reserved','attached');

create table public.reiki_master_fulfillment (
  enrollment_id uuid primary key references public.reiki_master_enrollments(id),
  delivery_status text not null default 'pending' check (delivery_status in ('pending','processing','completed','manual_review')),
  lease_token uuid,
  lease_until timestamptz,
  attempts integer not null default 0,
  completed_at timestamptz,
  last_error_code text check (length(last_error_code) <= 100),
  updated_at timestamptz not null default now()
);

create function public.review_reiki_master_application(p_input jsonb) returns jsonb
language plpgsql security definer set search_path = public,pg_temp as $$
declare v_cohort public.reiki_master_cohorts%rowtype; v_review public.reiki_master_enrollment_reviews%rowtype;
begin
  select * into v_cohort from public.reiki_master_cohorts where id=p_input->>'cohort_id' for update;
  if not found or not v_cohort.checkout_approved then raise exception 'Master activation approval is pending'; end if;
  if clock_timestamp() >= v_cohort.enrollment_ends_exclusive then raise exception 'Master enrollment deadline passed'; end if;
  if nullif(trim(p_input->>'reviewed_by'),'') is null then raise exception 'Authenticated administrator is required'; end if;
  if exists(select 1 from public.reiki_master_checkout_holds where cohort_id=v_cohort.id and student_key=(p_input->>'student_key')::uuid and status in ('reserved','attached','confirmed'))
    or exists(select 1 from public.reiki_master_enrollments where cohort_id=v_cohort.id and student_key=(p_input->>'student_key')::uuid) then
    raise exception 'Reconcile the existing checkout or enrollment before changing its eligibility review';
  end if;
  insert into public.reiki_master_enrollment_reviews(cohort_id,student_key,student_email,student_name,decision,bridge_requirement,reviewed_by,reviewed_at)
  values (v_cohort.id,(p_input->>'student_key')::uuid,lower(trim(p_input->>'student_email')),nullif(trim(p_input->>'student_name'),''),
    p_input->>'decision',p_input->>'bridge_requirement',p_input->>'reviewed_by',clock_timestamp())
  on conflict (cohort_id,student_email) do update set student_key=excluded.student_key,student_name=excluded.student_name,
    decision=excluded.decision,bridge_requirement=excluded.bridge_requirement,reviewed_by=excluded.reviewed_by,reviewed_at=excluded.reviewed_at
  returning * into v_review;
  return to_jsonb(v_review);
end $$;

create function public.issue_reiki_master_invitation(p_input jsonb) returns jsonb
language plpgsql security definer set search_path = public,pg_temp as $$
declare v_review public.reiki_master_enrollment_reviews%rowtype; v_cohort public.reiki_master_cohorts%rowtype; v_invite public.reiki_master_invitations%rowtype;
begin
  select * into v_review from public.reiki_master_enrollment_reviews where id=(p_input->>'review_id')::uuid;
  if not found or v_review.decision <> 'approved' or v_review.student_key is null or v_review.bridge_requirement='unknown' then raise exception 'Approved eligibility review required'; end if;
  select * into v_cohort from public.reiki_master_cohorts where id=v_review.cohort_id for update;
  if not v_cohort.checkout_approved then raise exception 'Master activation approval is pending'; end if;
  if clock_timestamp() >= v_cohort.enrollment_ends_exclusive then raise exception 'Master enrollment deadline passed'; end if;
  select * into v_review from public.reiki_master_enrollment_reviews where id=v_review.id for update;
  if v_review.decision <> 'approved' or v_review.student_key is null or v_review.bridge_requirement='unknown' then raise exception 'Approved eligibility review required'; end if;
  if nullif(trim(p_input->>'issued_by'),'') is null then raise exception 'Authenticated administrator is required'; end if;
  if (p_input->>'expires_at')::timestamptz <= clock_timestamp() or (p_input->>'expires_at')::timestamptz > least(clock_timestamp()+interval '7 days',v_cohort.enrollment_ends_exclusive) then raise exception 'Invalid invitation expiry'; end if;
  update public.reiki_master_invitations set revoked_at=clock_timestamp() where review_id=v_review.id and revoked_at is null;
  insert into public.reiki_master_invitations(review_id,token_hash,expires_at,issued_by)
    values(v_review.id,p_input->>'token_hash',(p_input->>'expires_at')::timestamptz,p_input->>'issued_by') returning * into v_invite;
  return jsonb_build_object('id',v_invite.id,'review_id',v_review.id,'expires_at',v_invite.expires_at);
end $$;

create function public.lookup_reiki_master_invitation(p_input jsonb) returns jsonb
language sql security definer set search_path = public,pg_temp as $$
  select jsonb_build_object('review_id',r.id,'student_email',r.student_email,'student_name',r.student_name,
    'bridge_requirement',r.bridge_requirement,'decision',r.decision,'expires_at',i.expires_at,
    'already_enrolled',exists(select 1 from public.reiki_master_enrollments e where e.cohort_id=r.cohort_id and e.student_key=r.student_key))
  from public.reiki_master_invitations i join public.reiki_master_enrollment_reviews r on r.id=i.review_id
    join public.reiki_master_cohorts c on c.id=r.cohort_id
  where i.token_hash=p_input->>'token_hash' and i.revoked_at is null and i.expires_at > clock_timestamp()
    and r.decision='approved' and r.student_key is not null and r.bridge_requirement <> 'unknown' and c.checkout_approved
  limit 1
$$;

create function public.create_reiki_master_checkout_hold(p_input jsonb) returns jsonb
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

create function public.attach_reiki_master_checkout_session(p_input jsonb) returns jsonb
language plpgsql security definer set search_path = public,pg_temp as $$
declare v_hold public.reiki_master_checkout_holds%rowtype; v_cohort public.reiki_master_cohorts%rowtype;
begin
  select c.* into v_cohort from public.reiki_master_cohorts c join public.reiki_master_checkout_holds h on h.cohort_id=c.id where h.id=(p_input->>'hold_id')::uuid for update of c;
  if not found or not v_cohort.checkout_approved then raise exception 'Master checkout approval is pending'; end if;
  select * into v_hold from public.reiki_master_checkout_holds where id=(p_input->>'hold_id')::uuid for update;
  if v_hold.status='attached' and v_hold.checkout_session_id=p_input->>'checkout_session_id' and v_hold.stripe_livemode=(p_input->>'stripe_livemode')::boolean and v_hold.checkout_expires_at=(p_input->>'checkout_expires_at')::timestamptz then return to_jsonb(v_hold) || jsonb_build_object('hold_id',v_hold.id); end if;
  if v_hold.status <> 'reserved' or v_hold.expires_at <= clock_timestamp() or v_hold.stripe_livemode is distinct from (p_input->>'stripe_livemode')::boolean then raise exception 'Current matching checkout hold required'; end if;
  if (p_input->>'checkout_expires_at') is null or (p_input->>'checkout_expires_at')::timestamptz < v_hold.expires_at or (p_input->>'checkout_expires_at')::timestamptz > v_hold.expires_at+interval '60 seconds' then raise exception 'Checkout expiration does not match the reserved window'; end if;
  update public.reiki_master_checkout_holds set status='attached',checkout_session_id=p_input->>'checkout_session_id',checkout_expires_at=(p_input->>'checkout_expires_at')::timestamptz where id=v_hold.id returning * into v_hold;
  return to_jsonb(v_hold) || jsonb_build_object('hold_id',v_hold.id);
end $$;

create function public.expire_reiki_master_checkout_hold(p_input jsonb) returns jsonb
language plpgsql security definer set search_path = public,pg_temp as $$
declare v_hold public.reiki_master_checkout_holds%rowtype; v_cohort public.reiki_master_cohorts%rowtype;
begin
  select c.* into v_cohort from public.reiki_master_cohorts c join public.reiki_master_checkout_holds h on h.cohort_id=c.id where h.id=(p_input->>'hold_id')::uuid for update of c;
  if not found or not v_cohort.checkout_approved then raise exception 'Master checkout approval is pending'; end if;
  select * into v_hold from public.reiki_master_checkout_holds where id=(p_input->>'hold_id')::uuid for update;
  if v_hold.status='released' then return to_jsonb(v_hold) || jsonb_build_object('hold_id',v_hold.id); end if;
  if v_hold.status='confirmed' then raise exception 'Confirmed enrollment cannot be released as an expired hold'; end if;
  if v_hold.checkout_session_id is not null then
    if p_input->'stripe_session_expired' is distinct from 'true'::jsonb or p_input->>'checkout_session_id' is distinct from v_hold.checkout_session_id then raise exception 'Verified matching expired Stripe session is required'; end if;
  elsif p_input->'no_checkout_created' is distinct from 'true'::jsonb then raise exception 'Verified no-checkout-created outcome is required'; end if;
  update public.reiki_master_checkout_holds set status='released',released_at=clock_timestamp() where id=v_hold.id returning * into v_hold;
  return to_jsonb(v_hold) || jsonb_build_object('hold_id',v_hold.id);
end $$;

create function public.finalize_reiki_master_checkout_hold(p_input jsonb) returns jsonb
language plpgsql security definer set search_path = public,pg_temp as $$
declare v_cohort public.reiki_master_cohorts%rowtype; v_hold public.reiki_master_checkout_holds%rowtype;
  v_review public.reiki_master_enrollment_reviews%rowtype; v_record public.reiki_master_enrollments%rowtype;
  v_paid_at timestamptz; v_number integer; v_bonus text;
begin
  select c.* into v_cohort from public.reiki_master_cohorts c join public.reiki_master_checkout_holds h on h.cohort_id=c.id where h.id=(p_input->>'hold_id')::uuid for update of c;
  if not found then raise exception 'Unknown Master checkout hold'; end if;
  select * into v_hold from public.reiki_master_checkout_holds where id=(p_input->>'hold_id')::uuid for update;
  if v_hold.checkout_session_id is distinct from p_input->>'checkout_session_id' or v_hold.stripe_livemode is distinct from (p_input->>'stripe_livemode')::boolean
    or v_hold.review_id is distinct from coalesce(p_input->>'review_id',p_input->>'eligibility_review_id')::uuid
    or v_hold.agreement_version is distinct from p_input->>'agreement_version' or v_hold.agreement_hash is distinct from p_input->>'agreement_hash'
    or v_hold.student_email is distinct from lower(trim(p_input->>'student_email')) or v_hold.payment_option is distinct from p_input->>'payment_option'
    or v_hold.price_phase is distinct from p_input->>'price_phase' or v_hold.total_tuition_cents is distinct from (p_input->>'total_tuition_cents')::integer
    or v_hold.initial_paid_cents is distinct from (p_input->>'initial_paid_cents')::integer then raise exception 'Verified payment does not match its reservation'; end if;
  if v_hold.status='confirmed' then
    select * into v_record from public.reiki_master_enrollments where id=v_hold.enrollment_id;
    return jsonb_build_object('outcome','idempotent','enrollment',to_jsonb(v_record));
  end if;
  if not v_cohort.checkout_approved then raise exception 'Master checkout approval is pending'; end if;
  if v_hold.status <> 'attached' then raise exception 'Attached pre-checkout reservation is required'; end if;
  v_paid_at := (p_input->>'payment_confirmed_at')::timestamptz;
  if v_paid_at is null or v_hold.checkout_expires_at is null or v_paid_at < v_hold.created_at-interval '5 seconds' or v_paid_at >= v_hold.checkout_expires_at
    or v_hold.created_at >= v_cohort.enrollment_ends_exclusive or v_paid_at > clock_timestamp()+interval '60 seconds'
    or (v_hold.price_phase='early_bird' and v_hold.created_at >= v_cohort.early_bird_ends_exclusive)
    or (v_hold.price_phase='regular' and v_hold.created_at < v_cohort.early_bird_ends_exclusive) then raise exception 'Payment completion time is outside its approved reservation'; end if;
  select * into v_review from public.reiki_master_enrollment_reviews where id=v_hold.review_id for update;
  if v_review.decision <> 'approved' or v_review.student_key is distinct from v_hold.student_key or v_review.student_email is distinct from v_hold.student_email or v_review.bridge_requirement='unknown' then raise exception 'Approved matching eligibility review required'; end if;
  if v_cohort.enrollment_count >= v_cohort.maximum_students then raise exception 'Master cohort is full'; end if;
  v_number:=v_cohort.enrollment_count+1;
  v_bonus:=case when v_number>v_cohort.bonus_enrollment_limit then 'none' when v_review.bridge_requirement='needs_bridge' then 'group_bridge' else 'private_30_minutes' end;
  insert into public.reiki_master_enrollments(cohort_id,eligibility_review_id,student_key,student_email,enrollment_number,checkout_session_id,stripe_livemode,
    payment_option,price_phase,total_tuition_cents,initial_paid_cents,bonus_kind,bonus_value_cents,additional_private_minutes,bonus_delivery_status,confirmed_at)
  values(v_cohort.id,v_review.id,v_hold.student_key,v_hold.student_email,v_number,v_hold.checkout_session_id,v_hold.stripe_livemode,
    v_hold.payment_option,v_hold.price_phase,v_hold.total_tuition_cents,v_hold.initial_paid_cents,v_bonus,case when v_bonus='group_bridge' then v_cohort.group_bridge_cents else null end,
    case when v_bonus='private_30_minutes' then 30 else 0 end,case when v_bonus='none' then 'not_applicable' else 'allocated_pending_delivery' end,v_paid_at) returning * into v_record;
  update public.reiki_master_cohorts set enrollment_count=v_number where id=v_cohort.id;
  update public.reiki_master_checkout_holds set status='confirmed',enrollment_id=v_record.id where id=v_hold.id;
  insert into public.reiki_master_fulfillment(enrollment_id) values(v_record.id) on conflict do nothing;
  return jsonb_build_object('outcome','created','enrollment',to_jsonb(v_record));
end $$;

-- The old post-payment-only path cannot bypass or consume reserved capacity.
create or replace function public.record_reiki_master_enrollment(p_input jsonb) returns jsonb
language plpgsql security definer set search_path = public,pg_temp as $$
begin raise exception 'A verified pre-checkout reservation is required'; end $$;

create function public.claim_reiki_master_fulfillment(p_input jsonb) returns jsonb
language plpgsql security definer set search_path = public,pg_temp as $$
declare v_delivery public.reiki_master_fulfillment%rowtype; v_enrollment public.reiki_master_enrollments%rowtype; v_hold public.reiki_master_checkout_holds%rowtype; v_bridge text; v_token uuid;
begin
  select * into v_enrollment from public.reiki_master_enrollments where id=(p_input->>'enrollment_id')::uuid for update;
  if not found then raise exception 'Confirmed enrollment is required'; end if;
  if not exists(select 1 from public.reiki_master_cohorts where id=v_enrollment.cohort_id and checkout_approved) then raise exception 'Master activation approval is pending'; end if;
  select * into v_hold from public.reiki_master_checkout_holds where enrollment_id=v_enrollment.id and status='confirmed';
  if not found then raise exception 'Confirmed reservation evidence is required'; end if;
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
  return jsonb_build_object('claimed',true,'enrollment',to_jsonb(v_enrollment),'bridge_requirement',v_bridge,'agreement_document',v_hold.agreement_document,
    'agreement_version',v_hold.agreement_version,'agreement_hash',v_hold.agreement_hash,'agreement_full_name',v_hold.agreement_full_name,'accepted_at',v_hold.accepted_at,'lease_token',v_token);
end $$;

create function public.finish_reiki_master_fulfillment(p_input jsonb) returns jsonb
language plpgsql security definer set search_path = public,pg_temp as $$
declare v_delivery public.reiki_master_fulfillment%rowtype; v_status text;
begin
  select * into v_delivery from public.reiki_master_fulfillment where enrollment_id=(p_input->>'enrollment_id')::uuid for update;
  if not found or v_delivery.delivery_status <> 'processing' or v_delivery.lease_token is distinct from (p_input->>'lease_token')::uuid or v_delivery.lease_until <= clock_timestamp() then raise exception 'Current fulfillment lease is required'; end if;
  v_status:=case p_input->>'outcome' when 'completed' then 'completed' when 'retry' then 'pending' when 'manual_review' then 'manual_review' else null end;
  if v_status is null then raise exception 'Invalid fulfillment outcome'; end if;
  update public.reiki_master_fulfillment set delivery_status=v_status,lease_token=null,lease_until=null,
    completed_at=case when v_status='completed' then clock_timestamp() else null end,last_error_code=nullif(p_input->>'error_code',''),updated_at=clock_timestamp()
    where enrollment_id=v_delivery.enrollment_id returning * into v_delivery;
  return to_jsonb(v_delivery);
end $$;

alter table public.reiki_master_invitations enable row level security;
alter table public.reiki_master_checkout_holds enable row level security;
alter table public.reiki_master_fulfillment enable row level security;
revoke all on public.reiki_master_invitations,public.reiki_master_checkout_holds,public.reiki_master_fulfillment from public,anon,authenticated;
grant all on public.reiki_master_invitations,public.reiki_master_checkout_holds,public.reiki_master_fulfillment to service_role;
revoke all on function public.review_reiki_master_application(jsonb),public.issue_reiki_master_invitation(jsonb),public.lookup_reiki_master_invitation(jsonb),
  public.create_reiki_master_checkout_hold(jsonb),public.attach_reiki_master_checkout_session(jsonb),public.expire_reiki_master_checkout_hold(jsonb),public.finalize_reiki_master_checkout_hold(jsonb),
  public.claim_reiki_master_fulfillment(jsonb),public.finish_reiki_master_fulfillment(jsonb) from public,anon,authenticated;
grant execute on function public.review_reiki_master_application(jsonb),public.issue_reiki_master_invitation(jsonb),public.lookup_reiki_master_invitation(jsonb),
  public.create_reiki_master_checkout_hold(jsonb),public.attach_reiki_master_checkout_session(jsonb),public.expire_reiki_master_checkout_hold(jsonb),public.finalize_reiki_master_checkout_hold(jsonb),
  public.claim_reiki_master_fulfillment(jsonb),public.finish_reiki_master_fulfillment(jsonb) to service_role;

commit;
