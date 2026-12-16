-- STAGED owner-only operations. Never applies itself or activates payments.
begin;
alter table public.reiki_master_bridge_launch
  add column operations_approved boolean not null default false,
  add column live_operations_approved boolean not null default false;
alter table public.reiki_master_bridge_arrangements add column stripe_livemode boolean not null default false;
alter table public.reiki_master_bridge_orders add column checkout_attempt integer not null default 1 check(checkout_attempt > 0);
alter table public.reiki_master_bridge_orders drop constraint reiki_master_bridge_orders_status_check;
alter table public.reiki_master_bridge_orders add constraint reiki_master_bridge_orders_status_check check(status in ('reserved','checkout_open','paid','bonus_entitled','manual_review','expired'));

create table public.reiki_master_bridge_checkout_history (
  order_id uuid not null references public.reiki_master_bridge_orders(id),
  checkout_attempt integer not null,
  checkout_session_id text not null unique,
  stripe_livemode boolean not null,
  provider_status text not null check(provider_status='expired'),
  payment_status text not null check(payment_status='unpaid'),
  checkout_expires_at timestamptz not null,
  amount_cents integer not null check(amount_cents > 0),
  agreement_hash text not null,
  reviewed_by text not null,
  reviewed_at timestamptz not null default now(),
  primary key(order_id,checkout_attempt)
);
create table public.reiki_master_bridge_operations_audit (
  id uuid primary key default gen_random_uuid(),
  cohort_id text not null references public.reiki_master_cohorts(id),
  action text not null,
  record_id uuid not null,
  stripe_livemode boolean not null,
  reviewed_by text not null,
  before_record jsonb,
  after_record jsonb,
  created_at timestamptz not null default now()
);
create table public.reiki_master_bridge_refund_reviews (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.reiki_master_bridge_orders(id),
  requested_at timestamptz not null,
  services_begun text not null check(services_begun in ('yes','no','unknown')),
  written_request text not null check(length(trim(written_request)) between 10 and 2000),
  facts jsonb not null,
  reviewed_by text not null,
  reviewed_at timestamptz not null default now()
);

create function public.require_reiki_master_bridge_operations(p_input jsonb) returns void
language plpgsql security definer set search_path=public,pg_temp as $$
declare v_launch public.reiki_master_bridge_launch%rowtype;
begin
  select * into v_launch from public.reiki_master_bridge_launch where cohort_id=p_input->>'cohort_id';
  if not found or not v_launch.operations_approved or coalesce(p_input->>'stripe_livemode','') not in ('true','false')
    or ((p_input->>'stripe_livemode')::boolean and not v_launch.live_operations_approved)
    or coalesce(length(trim(p_input->>'reviewed_by')),0) < 3 then raise exception 'Bridge owner operations are closed for this payment environment'; end if;
end $$;

create function public.list_reiki_master_bridge_operations(p_input jsonb) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
begin
  perform public.require_reiki_master_bridge_operations(p_input);
  return jsonb_build_object(
    'reviews',coalesce((select jsonb_agg(to_jsonb(r)) from (select id,student_name,student_email from public.reiki_master_enrollment_reviews where cohort_id=p_input->>'cohort_id' and decision='approved' and bridge_requirement='needs_bridge' order by created_at desc limit 200) r),'[]'::jsonb),
    'arrangements',coalesce((select jsonb_agg(to_jsonb(a)) from (select a.* from public.reiki_master_bridge_arrangements a join public.reiki_master_enrollment_reviews r on r.id=a.review_id where r.cohort_id=p_input->>'cohort_id' and a.stripe_livemode=(p_input->>'stripe_livemode')::boolean order by a.created_at desc limit 200) a),'[]'::jsonb),
    'orders',coalesce((select jsonb_agg(to_jsonb(o)) from (select * from public.reiki_master_bridge_orders where cohort_id=p_input->>'cohort_id' and stripe_livemode=(p_input->>'stripe_livemode')::boolean order by created_at desc limit 200) o),'[]'::jsonb),
    'refundReviews',coalesce((select jsonb_agg(to_jsonb(v)) from (select v.* from public.reiki_master_bridge_refund_reviews v join public.reiki_master_bridge_orders o on o.id=v.order_id where o.cohort_id=p_input->>'cohort_id' and o.stripe_livemode=(p_input->>'stripe_livemode')::boolean order by reviewed_at desc limit 200) v),'[]'::jsonb)
  );
end $$;

create function public.save_reiki_master_bridge_arrangement(p_input jsonb) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare v_review public.reiki_master_enrollment_reviews%rowtype; v_old public.reiki_master_bridge_arrangements%rowtype; v_new public.reiki_master_bridge_arrangements%rowtype; v_status text:=p_input->>'status'; v_option text:=p_input->>'bridge_option'; v_date date:=(p_input->>'preparation_complete_by')::date; v_appointment timestamptz:=nullif(p_input->>'appointment_starts_at','')::timestamptz; v_launch public.reiki_master_bridge_launch%rowtype;
begin
  perform public.require_reiki_master_bridge_operations(p_input);
  select * into v_launch from public.reiki_master_bridge_launch where cohort_id=p_input->>'cohort_id' for share;
  select * into v_review from public.reiki_master_enrollment_reviews where id=(p_input->>'review_id')::uuid and cohort_id=v_launch.cohort_id for update;
  if not found or v_review.decision <> 'approved' or v_review.bridge_requirement <> 'needs_bridge' then raise exception 'A reviewed Bridge requirement is required'; end if;
  if v_status not in ('pending','approved','withdrawn','delete') or v_option not in ('private','recorded') or v_date > v_launch.preparation_complete_by or coalesce(length(trim(p_input->>'arrangement_note')),0) not between 10 and 2000 then raise exception 'Valid reviewed Bridge arrangements are required'; end if;
  select * into v_old from public.reiki_master_bridge_arrangements where review_id=v_review.id and bridge_option=v_option for update;
  if found and v_old.stripe_livemode is distinct from (p_input->>'stripe_livemode')::boolean then raise exception 'Test and live arrangements cannot overwrite each other; use a separately reviewed record'; end if;
  if v_old.id is not null and exists(select 1 from public.reiki_master_bridge_orders where arrangement_id=v_old.id) then raise exception 'Purchased or reserved arrangements are retained; reconcile the purchase before changing its training'; end if;
  if v_status='delete' then
    if v_old.id is null or v_old.status <> 'pending' then raise exception 'Only an unused pending arrangement may be deleted'; end if;
    delete from public.reiki_master_bridge_arrangements where id=v_old.id;
  else
    if v_status='approved' and ((v_option='recorded' and not v_launch.formal_placement_arrangements_approved) or (v_option='private' and not v_launch.private_workflow_approved) or p_input->>'placement_guidelines_checked' is distinct from 'true' or (v_option='private' and (v_appointment is null or v_appointment <= clock_timestamp() or (v_appointment at time zone 'America/New_York')::date > v_date))) then raise exception 'Verified teaching guidelines and a current private appointment are required'; end if;
    insert into public.reiki_master_bridge_arrangements(review_id,bridge_option,status,appointment_starts_at,preparation_complete_by,arrangement_note,reviewed_by,reviewed_at,stripe_livemode)
    values(v_review.id,v_option,v_status,v_appointment,v_date,trim(p_input->>'arrangement_note'),p_input->>'reviewed_by',clock_timestamp(),(p_input->>'stripe_livemode')::boolean)
    on conflict(review_id,bridge_option) do update set status=excluded.status,appointment_starts_at=excluded.appointment_starts_at,preparation_complete_by=excluded.preparation_complete_by,arrangement_note=excluded.arrangement_note,reviewed_by=excluded.reviewed_by,reviewed_at=excluded.reviewed_at
    returning * into v_new;
  end if;
  insert into public.reiki_master_bridge_operations_audit(cohort_id,action,record_id,stripe_livemode,reviewed_by,before_record,after_record) values(v_launch.cohort_id,'arrangement_'||v_status,coalesce(v_new.id,v_old.id),(p_input->>'stripe_livemode')::boolean,p_input->>'reviewed_by',case when v_old.id is not null then to_jsonb(v_old) end,case when v_new.id is not null then to_jsonb(v_new) end);
  return jsonb_build_object('status',v_status,'arrangement',case when v_new.id is not null then to_jsonb(v_new) end);
end $$;

create function public.check_reiki_master_bridge_arrangement_mode() returns trigger
language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if new.arrangement_id is not null and not exists(select 1 from public.reiki_master_bridge_arrangements where id=new.arrangement_id and stripe_livemode=new.stripe_livemode) then raise exception 'Bridge arrangement payment environment mismatch'; end if;
  return new;
end $$;
create trigger reiki_master_bridge_arrangement_mode before insert or update of arrangement_id,stripe_livemode on public.reiki_master_bridge_orders for each row execute function public.check_reiki_master_bridge_arrangement_mode();

create function public.reconcile_reiki_master_bridge_checkout(p_input jsonb) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare v_order public.reiki_master_bridge_orders%rowtype; v_before jsonb;
begin
  perform public.require_reiki_master_bridge_operations(p_input);
  select * into v_order from public.reiki_master_bridge_orders where id=(p_input->>'order_id')::uuid and cohort_id=p_input->>'cohort_id' for update;
  if not found or v_order.stripe_livemode is distinct from (p_input->>'stripe_livemode')::boolean or v_order.status not in ('reserved','checkout_open','expired') or v_order.amount_cents <= 0 or v_order.stripe_checkout_session_id is null
    or v_order.stripe_checkout_session_id is distinct from p_input->>'checkout_session_id' or v_order.checkout_attempt is distinct from (p_input->>'checkout_attempt')::integer or v_order.agreement_hash is distinct from p_input->>'agreement_hash' or v_order.amount_cents is distinct from (p_input->>'amount_cents')::integer
    or p_input->>'provider_status' is distinct from 'expired' or p_input->>'payment_status' is distinct from 'unpaid' or v_order.checkout_expires_at is distinct from (p_input->>'checkout_expires_at')::timestamptz or v_order.checkout_expires_at > clock_timestamp() then raise exception 'Independently verified expired unpaid checkout facts are required'; end if;
  v_before:=to_jsonb(v_order);
  insert into public.reiki_master_bridge_checkout_history(order_id,checkout_attempt,checkout_session_id,stripe_livemode,provider_status,payment_status,checkout_expires_at,amount_cents,agreement_hash,reviewed_by)
    values(v_order.id,v_order.checkout_attempt,v_order.stripe_checkout_session_id,v_order.stripe_livemode,'expired','unpaid',v_order.checkout_expires_at,v_order.amount_cents,v_order.agreement_hash,p_input->>'reviewed_by') on conflict(order_id,checkout_attempt) do nothing;
  update public.reiki_master_bridge_orders set status='expired',updated_at=clock_timestamp() where id=v_order.id returning * into v_order;
  insert into public.reiki_master_bridge_operations_audit(cohort_id,action,record_id,stripe_livemode,reviewed_by,before_record,after_record) values(v_order.cohort_id,'checkout_verified_expired',v_order.id,v_order.stripe_livemode,p_input->>'reviewed_by',v_before,to_jsonb(v_order));
  return to_jsonb(v_order);
end $$;

create function public.reopen_reiki_master_bridge_order(p_input jsonb) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare v_order public.reiki_master_bridge_orders%rowtype; v_launch public.reiki_master_bridge_launch%rowtype; v_before jsonb; v_expected integer;
begin
  perform public.require_reiki_master_bridge_operations(p_input);
  select * into v_launch from public.reiki_master_bridge_launch where cohort_id=p_input->>'cohort_id' for share;
  select * into v_order from public.reiki_master_bridge_orders where id=(p_input->>'order_id')::uuid and cohort_id=v_launch.cohort_id for update;
  if not found or v_order.status <> 'expired' or v_order.stripe_livemode is distinct from (p_input->>'stripe_livemode')::boolean or v_order.checkout_attempt is distinct from (p_input->>'checkout_attempt')::integer or not exists(select 1 from public.reiki_master_bridge_checkout_history where order_id=v_order.id and checkout_attempt=v_order.checkout_attempt and checkout_session_id=v_order.stripe_checkout_session_id) then raise exception 'A separately reconciled unpaid checkout is required'; end if;
  if not(v_launch.checkout_approved and v_launch.group_workflow_approved and v_launch.messaging_approved and v_launch.webhook_and_delivery_ready) or (clock_timestamp() at time zone 'America/New_York')::date > v_launch.preparation_complete_by or v_order.agreement_version <> v_launch.agreement_version then raise exception 'Current Bridge launch, agreement and preparation window are required'; end if;
  if not exists(select 1 from public.reiki_master_enrollment_reviews where id=v_order.review_id and cohort_id=v_launch.cohort_id and decision='approved' and bridge_requirement='needs_bridge') then raise exception 'Reviewed Bridge eligibility has changed'; end if;
  if v_order.bridge_option='group' then
    if clock_timestamp() >= v_launch.live_registration_ends then raise exception 'Group Bridge registration has closed'; end if;
    v_expected:=case when exists(select 1 from public.reiki_master_enrollments where eligibility_review_id=v_order.review_id and bonus_kind='group_bridge' and stripe_livemode=v_order.stripe_livemode and not manual_review_required) then 0 else v_launch.group_cents end;
  else
    if (v_order.bridge_option='private' and not v_launch.private_workflow_approved) or (v_order.bridge_option='recorded' and not v_launch.formal_placement_arrangements_approved) then raise exception 'The selected Bridge delivery option is not approved'; end if;
    if not exists(select 1 from public.reiki_master_bridge_arrangements where id=v_order.arrangement_id and review_id=v_order.review_id and bridge_option=v_order.bridge_option and stripe_livemode=v_order.stripe_livemode and status='approved' and preparation_complete_by<=v_launch.preparation_complete_by and (v_order.bridge_option<>'private' or (appointment_starts_at>clock_timestamp() and (appointment_starts_at at time zone 'America/New_York')::date<=preparation_complete_by))) then raise exception 'Current approved Bridge arrangements are required'; end if;
    v_expected:=case when v_order.bridge_option='private' then v_launch.private_cents else v_launch.recorded_cents end;
  end if;
  if v_expected <> v_order.amount_cents then raise exception 'The reviewed Bridge price has changed; prepare a separate review before another checkout'; end if;
  v_before:=to_jsonb(v_order);
  update public.reiki_master_bridge_orders set status='reserved',stripe_checkout_session_id=null,checkout_attempt=checkout_attempt+1,checkout_expires_at=date_trunc('second',clock_timestamp()+interval '31 minutes'),updated_at=clock_timestamp() where id=v_order.id returning * into v_order;
  insert into public.reiki_master_bridge_operations_audit(cohort_id,action,record_id,stripe_livemode,reviewed_by,before_record,after_record) values(v_order.cohort_id,'checkout_reopened',v_order.id,v_order.stripe_livemode,p_input->>'reviewed_by',v_before,to_jsonb(v_order));
  return to_jsonb(v_order);
end $$;

create function public.record_reiki_master_bridge_refund_review(p_input jsonb) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare v_order public.reiki_master_bridge_orders%rowtype; v_review public.reiki_master_bridge_refund_reviews%rowtype; v_facts jsonb:=p_input->'facts'; v_refunded integer:=(v_facts->>'refunded_cents')::integer;
begin
  perform public.require_reiki_master_bridge_operations(p_input);
  select * into v_order from public.reiki_master_bridge_orders where id=(p_input->>'order_id')::uuid and cohort_id=p_input->>'cohort_id' for update;
  if not found or v_order.status <> 'paid' or v_order.amount_cents<=0 or v_order.stripe_livemode is distinct from (p_input->>'stripe_livemode')::boolean or v_order.stripe_checkout_session_id is distinct from p_input->>'checkout_session_id' or v_facts->>'purchase_scope' is distinct from 'bridge_only' or v_facts->>'policy_decision' is distinct from 'owner_review_required' or (v_facts->>'paid_cents')::integer is distinct from v_order.amount_cents or v_facts->>'agreement_hash' is distinct from v_order.agreement_hash or v_refunded is null or v_refunded<v_order.refunded_cents or v_refunded>v_order.amount_cents or (p_input->>'requested_at')::timestamptz>clock_timestamp() then raise exception 'Verified independent Bridge refund facts are required'; end if;
  insert into public.reiki_master_bridge_refund_reviews(order_id,requested_at,services_begun,written_request,facts,reviewed_by) values(v_order.id,(p_input->>'requested_at')::timestamptz,p_input->>'services_begun',trim(p_input->>'written_request'),v_facts,p_input->>'reviewed_by') returning * into v_review;
  -- This reflects a refund Stripe already reports. It never creates a refund,
  -- changes Master tuition or revokes either program's access.
  update public.reiki_master_bridge_orders set refunded_cents=v_refunded,updated_at=clock_timestamp() where id=v_order.id;
  insert into public.reiki_master_bridge_operations_audit(cohort_id,action,record_id,stripe_livemode,reviewed_by,after_record) values(v_order.cohort_id,'refund_facts_reviewed',v_order.id,v_order.stripe_livemode,p_input->>'reviewed_by',to_jsonb(v_review));
  return to_jsonb(v_review);
end $$;

alter table public.reiki_master_bridge_checkout_history enable row level security;
alter table public.reiki_master_bridge_operations_audit enable row level security;
alter table public.reiki_master_bridge_refund_reviews enable row level security;
revoke all on public.reiki_master_bridge_checkout_history,public.reiki_master_bridge_operations_audit,public.reiki_master_bridge_refund_reviews from public,anon,authenticated;
grant all on public.reiki_master_bridge_checkout_history,public.reiki_master_bridge_operations_audit,public.reiki_master_bridge_refund_reviews to service_role;
revoke all on function public.require_reiki_master_bridge_operations(jsonb),public.list_reiki_master_bridge_operations(jsonb),public.save_reiki_master_bridge_arrangement(jsonb),public.check_reiki_master_bridge_arrangement_mode(),public.reconcile_reiki_master_bridge_checkout(jsonb),public.reopen_reiki_master_bridge_order(jsonb),public.record_reiki_master_bridge_refund_review(jsonb) from public,anon,authenticated;
grant execute on function public.require_reiki_master_bridge_operations(jsonb),public.list_reiki_master_bridge_operations(jsonb),public.save_reiki_master_bridge_arrangement(jsonb),public.reconcile_reiki_master_bridge_checkout(jsonb),public.reopen_reiki_master_bridge_order(jsonb),public.record_reiki_master_bridge_refund_review(jsonb) to service_role;
commit;
