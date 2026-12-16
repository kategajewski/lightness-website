-- STAGED ONLY. Independent Bridge purchase foundation, not a live workflow.
-- Master tuition, enrollment seats and refund accounting are not changed here.
begin;

create table public.reiki_master_bridge_launch (
  cohort_id text primary key references public.reiki_master_cohorts(id),
  checkout_approved boolean not null default false,
  group_workflow_approved boolean not null default false,
  private_workflow_approved boolean not null default false,
  formal_placement_arrangements_approved boolean not null default false,
  messaging_approved boolean not null default false,
  webhook_and_delivery_ready boolean not null default false,
  agreement_version text not null default '2026-12-02-bridge-proposed-3',
  group_cents integer not null default 11100 check (group_cents=11100),
  recorded_cents integer not null default 11100 check (recorded_cents=11100),
  private_cents integer not null default 22200 check (private_cents=22200),
  live_registration_ends timestamptz not null default '2027-01-19T22:00:00Z',
  preparation_complete_by date not null default '2027-01-25'
);
insert into public.reiki_master_bridge_launch(cohort_id) values ('reiki-rising-master-2027-founding');

create table public.reiki_master_bridge_arrangements (
  id uuid primary key default gen_random_uuid(),
  review_id uuid not null references public.reiki_master_enrollment_reviews(id),
  bridge_option text not null check (bridge_option in ('private','recorded')),
  status text not null default 'pending' check (status in ('pending','approved','withdrawn')),
  appointment_starts_at timestamptz,
  preparation_complete_by date not null,
  reviewed_by text,
  reviewed_at timestamptz,
  arrangement_note text check (length(arrangement_note) <= 2000),
  created_at timestamptz not null default now(),
  unique(review_id,bridge_option),
  check (status <> 'approved' or (nullif(trim(reviewed_by),'') is not null and reviewed_at is not null and coalesce(length(trim(arrangement_note)),0) >= 10)),
  check (status <> 'approved' or bridge_option <> 'private' or appointment_starts_at is not null)
);

create table public.reiki_master_bridge_orders (
  id uuid primary key default gen_random_uuid(),
  cohort_id text not null references public.reiki_master_cohorts(id),
  review_id uuid not null unique references public.reiki_master_enrollment_reviews(id),
  invitation_id uuid not null references public.reiki_master_invitations(id),
  student_email text not null,
  bridge_option text not null check (bridge_option in ('group','private','recorded')),
  amount_cents integer not null check (amount_cents in (0,11100,22200)),
  currency text not null default 'usd' check (currency='usd'),
  stripe_livemode boolean not null,
  status text not null check (status in ('reserved','checkout_open','paid','bonus_entitled','manual_review')),
  delivery_status text not null default 'pending' check (delivery_status in ('pending','allocated_pending_delivery','delivered')),
  arrangement_id uuid references public.reiki_master_bridge_arrangements(id),
  group_bonus_enrollment_id uuid references public.reiki_master_enrollments(id),
  stripe_checkout_session_id text unique check (stripe_checkout_session_id ~ '^cs_[A-Za-z0-9_]+$'),
  checkout_expires_at timestamptz,
  paid_at timestamptz,
  agreement_version text not null,
  agreement_hash text not null check (agreement_hash ~ '^[a-f0-9]{64}$'),
  agreement_document text not null check (length(agreement_document) between 20 and 100000),
  agreement_full_name text not null check (length(trim(agreement_full_name)) between 2 and 160),
  accepted_at timestamptz not null default now(),
  refunded_cents integer not null default 0 check (refunded_cents >= 0 and refunded_cents <= amount_cents),
  stripe_event_id text unique check (stripe_event_id ~ '^evt_[A-Za-z0-9_]+$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((amount_cents=0) = (group_bonus_enrollment_id is not null)),
  check (amount_cents <> 0 or (bridge_option='group' and status='bonus_entitled' and stripe_checkout_session_id is null)),
  check (bridge_option <> 'private' or (amount_cents=22200 and arrangement_id is not null)),
  check (bridge_option <> 'recorded' or (amount_cents=11100 and arrangement_id is not null)),
  check (bridge_option <> 'group' or amount_cents in (0,11100))
  ,check ((amount_cents=0) = (checkout_expires_at is null))
);

create table public.reiki_master_bridge_fulfillment (
  order_id uuid primary key references public.reiki_master_bridge_orders(id),
  status text not null default 'pending' check (status in ('pending','processing','completed','manual_review')),
  lease_token uuid,
  lease_until timestamptz,
  attempts integer not null default 0,
  completed_at timestamptz,
  reason text check (length(reason) <= 100),
  updated_at timestamptz not null default now()
);

create function public.reserve_reiki_master_bridge_order(p_input jsonb) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare
  v_launch public.reiki_master_bridge_launch%rowtype;
  v_review public.reiki_master_enrollment_reviews%rowtype;
  v_invite public.reiki_master_invitations%rowtype;
  v_arrangement public.reiki_master_bridge_arrangements%rowtype;
  v_bonus public.reiki_master_enrollments%rowtype;
  v_order public.reiki_master_bridge_orders%rowtype;
  v_option text := p_input->>'bridge_option';
  v_now timestamptz := clock_timestamp();
  v_amount integer;
begin
  select * into v_launch from public.reiki_master_bridge_launch where cohort_id=p_input->>'cohort_id' for share;
  if not found or not(v_launch.checkout_approved and v_launch.group_workflow_approved and v_launch.messaging_approved and v_launch.webhook_and_delivery_ready) then raise exception 'Bridge activation approval is pending'; end if;
  select * into v_review from public.reiki_master_enrollment_reviews where id=(p_input->>'review_id')::uuid and cohort_id=v_launch.cohort_id for update;
  if not found or v_review.decision <> 'approved' or v_review.student_key is null or v_review.bridge_requirement <> 'needs_bridge' then raise exception 'Reviewed Bridge requirement is required'; end if;
  select * into v_invite from public.reiki_master_invitations where review_id=v_review.id and token_hash=p_input->>'invitation_token_hash' and revoked_at is null and expires_at > v_now;
  if not found then raise exception 'A current reviewed invitation is required'; end if;
  if p_input->>'agreement_version' is distinct from v_launch.agreement_version or p_input->>'acknowledged' is distinct from 'true'
    or p_input->>'agreement_hash' !~ '^[a-f0-9]{64}$' or coalesce(length(p_input->>'agreement_document'),0) < 20
    or coalesce(length(trim(p_input->>'agreement_full_name')),0) not between 2 and 160 then raise exception 'The separate Bridge agreement must be reviewed and acknowledged'; end if;
  select * into v_order from public.reiki_master_bridge_orders where review_id=v_review.id;
  if found then
    if v_order.bridge_option is distinct from v_option or v_order.stripe_livemode is distinct from (p_input->>'stripe_livemode')::boolean
      or v_order.agreement_version is distinct from p_input->>'agreement_version' or v_order.agreement_hash is distinct from p_input->>'agreement_hash'
      or v_order.agreement_full_name is distinct from trim(p_input->>'agreement_full_name') then raise exception 'Existing Bridge order must be reconciled before changing options or agreement'; end if;
    return to_jsonb(v_order);
  end if;
  if (v_now at time zone 'America/New_York')::date > v_launch.preparation_complete_by then raise exception 'Bridge preparation deadline passed'; end if;
  if v_option='group' then
    if v_now >= v_launch.live_registration_ends then raise exception 'Live Bridge registration has closed'; end if;
    select * into v_bonus from public.reiki_master_enrollments where eligibility_review_id=v_review.id and cohort_id=v_launch.cohort_id and bonus_kind='group_bridge' and stripe_livemode=(p_input->>'stripe_livemode')::boolean and not manual_review_required;
    v_amount := case when found then 0 else v_launch.group_cents end;
  elsif v_option in ('private','recorded') then
    if (v_option='private' and not v_launch.private_workflow_approved) or (v_option='recorded' and not v_launch.formal_placement_arrangements_approved) then raise exception 'The selected Bridge delivery option is not approved'; end if;
    select * into v_arrangement from public.reiki_master_bridge_arrangements where review_id=v_review.id and bridge_option=v_option and status='approved';
    if not found or v_arrangement.preparation_complete_by > v_launch.preparation_complete_by then raise exception 'Approved Bridge Placement arrangements are required'; end if;
    if v_option='private' and (v_arrangement.appointment_starts_at <= v_now or (v_arrangement.appointment_starts_at at time zone 'America/New_York')::date > v_launch.preparation_complete_by) then raise exception 'A current approved private appointment is required'; end if;
    v_amount := case when v_option='private' then v_launch.private_cents else v_launch.recorded_cents end;
  else raise exception 'Invalid Bridge option'; end if;
  insert into public.reiki_master_bridge_orders(cohort_id,review_id,invitation_id,student_email,bridge_option,amount_cents,stripe_livemode,status,
    delivery_status,arrangement_id,group_bonus_enrollment_id,checkout_expires_at,agreement_version,agreement_hash,agreement_document,agreement_full_name)
  values(v_launch.cohort_id,v_review.id,v_invite.id,v_review.student_email,v_option,v_amount,(p_input->>'stripe_livemode')::boolean,
    case when v_amount=0 then 'bonus_entitled' else 'reserved' end,case when v_amount=0 then 'allocated_pending_delivery' else 'pending' end,
    case when v_option in ('private','recorded') then v_arrangement.id else null end,case when v_amount=0 then v_bonus.id else null end,
    case when v_amount>0 then date_trunc('second',v_now+interval '31 minutes') else null end,
    p_input->>'agreement_version',p_input->>'agreement_hash',p_input->>'agreement_document',trim(p_input->>'agreement_full_name'))
  returning * into v_order;
  if v_amount=0 then insert into public.reiki_master_bridge_fulfillment(order_id) values(v_order.id) on conflict do nothing; end if;
  return to_jsonb(v_order);
end $$;

create function public.attach_reiki_master_bridge_checkout(p_input jsonb) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare v_order public.reiki_master_bridge_orders%rowtype;
begin
  select * into v_order from public.reiki_master_bridge_orders where id=(p_input->>'order_id')::uuid for update;
  if not found or v_order.amount_cents <= 0 or v_order.stripe_livemode is distinct from (p_input->>'stripe_livemode')::boolean then raise exception 'Reserved paid Bridge order required'; end if;
  if v_order.stripe_checkout_session_id is not null then
    if v_order.stripe_checkout_session_id is distinct from p_input->>'checkout_session_id' then raise exception 'A different Bridge Checkout is already attached'; end if;
    return to_jsonb(v_order);
  end if;
  if v_order.status <> 'reserved' or v_order.checkout_expires_at is distinct from (p_input->>'checkout_expires_at')::timestamptz then raise exception 'Bridge Checkout reservation mismatch'; end if;
  update public.reiki_master_bridge_orders set stripe_checkout_session_id=p_input->>'checkout_session_id',status='checkout_open',updated_at=clock_timestamp() where id=v_order.id returning * into v_order;
  return to_jsonb(v_order);
end $$;

create function public.finalize_reiki_master_bridge_payment(p_input jsonb) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare v_order public.reiki_master_bridge_orders%rowtype; v_launch public.reiki_master_bridge_launch%rowtype; v_at timestamptz := (p_input->>'payment_confirmed_at')::timestamptz;
begin
  select * into v_order from public.reiki_master_bridge_orders where id=(p_input->>'order_id')::uuid for update;
  if not found or v_order.amount_cents <= 0 then raise exception 'A paid Bridge order is required'; end if;
  if v_order.review_id is distinct from (p_input->>'review_id')::uuid or v_order.student_email is distinct from lower(trim(p_input->>'student_email')) or v_order.bridge_option is distinct from p_input->>'bridge_option'
    or v_order.amount_cents is distinct from (p_input->>'amount_cents')::integer or v_order.stripe_livemode is distinct from (p_input->>'stripe_livemode')::boolean
    or v_order.agreement_version is distinct from p_input->>'agreement_version' or v_order.agreement_hash is distinct from p_input->>'agreement_hash'
    or (v_order.stripe_checkout_session_id is not null and v_order.stripe_checkout_session_id is distinct from p_input->>'checkout_session_id') then raise exception 'Bridge payment identity mismatch'; end if;
  if p_input->>'checkout_session_id' !~ '^cs_[A-Za-z0-9_]+$' or p_input->>'event_id' !~ '^evt_[A-Za-z0-9_]+$' or v_at is null then raise exception 'Verified Bridge payment evidence required'; end if;
  if v_order.status='paid' then return to_jsonb(v_order); end if;
  select * into v_launch from public.reiki_master_bridge_launch where cohort_id=v_order.cohort_id;
  if not(v_launch.checkout_approved and v_launch.group_workflow_approved and v_launch.messaging_approved and v_launch.webhook_and_delivery_ready) then raise exception 'Bridge activation approval is pending'; end if;
  if v_order.status not in ('reserved','checkout_open') or v_at > clock_timestamp()+interval '30 seconds' or v_at < v_order.created_at-interval '2 seconds'
    or v_at >= v_order.checkout_expires_at or (v_order.bridge_option='group' and v_order.created_at >= v_launch.live_registration_ends) then raise exception 'Bridge payment timing requires review'; end if;
  if (v_order.bridge_option='private' and not v_launch.private_workflow_approved) or (v_order.bridge_option='recorded' and not v_launch.formal_placement_arrangements_approved) then raise exception 'The selected Bridge delivery option is not approved'; end if;
  if v_order.arrangement_id is not null and not exists(select 1 from public.reiki_master_bridge_arrangements a where a.id=v_order.arrangement_id and a.review_id=v_order.review_id and a.bridge_option=v_order.bridge_option and a.status='approved') then raise exception 'Bridge arrangements require review'; end if;
  update public.reiki_master_bridge_orders set status='paid',stripe_checkout_session_id=p_input->>'checkout_session_id',stripe_event_id=p_input->>'event_id',paid_at=v_at,updated_at=clock_timestamp() where id=v_order.id returning * into v_order;
  insert into public.reiki_master_bridge_fulfillment(order_id) values(v_order.id) on conflict do nothing;
  return to_jsonb(v_order);
end $$;

create function public.claim_reiki_master_bridge_fulfillment(p_input jsonb) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare v_order public.reiki_master_bridge_orders%rowtype; v_delivery public.reiki_master_bridge_fulfillment%rowtype; v_name text;
begin
  select * into v_order from public.reiki_master_bridge_orders where id=(p_input->>'order_id')::uuid for update;
  if not found or v_order.status not in ('paid','bonus_entitled') then raise exception 'Verified Bridge entitlement is required'; end if;
  if not exists(select 1 from public.reiki_master_bridge_launch l where l.cohort_id=v_order.cohort_id and l.checkout_approved and l.group_workflow_approved and l.messaging_approved and l.webhook_and_delivery_ready) then raise exception 'Bridge activation approval is pending'; end if;
  if v_order.amount_cents=0 and not exists(select 1 from public.reiki_master_enrollments e where e.id=v_order.group_bonus_enrollment_id and e.eligibility_review_id=v_order.review_id and e.bonus_kind='group_bridge' and not e.manual_review_required and e.stripe_livemode=v_order.stripe_livemode) then raise exception 'Verified group Bridge bonus is required'; end if;
  insert into public.reiki_master_bridge_fulfillment(order_id) values(v_order.id) on conflict do nothing;
  select * into v_delivery from public.reiki_master_bridge_fulfillment where order_id=v_order.id for update;
  if v_delivery.status in ('completed','manual_review') then return jsonb_build_object('claimed',false,'status',v_delivery.status); end if;
  if v_delivery.status='processing' then
    if v_delivery.lease_until > clock_timestamp() then return jsonb_build_object('claimed',false,'status','processing'); end if;
    -- An expired send may have reached the student. Do not automatically send
    -- another setup link or confirmation without a person reviewing it.
    update public.reiki_master_bridge_fulfillment set status='manual_review',reason='expired_delivery_lease_requires_review',updated_at=clock_timestamp() where order_id=v_order.id;
    return jsonb_build_object('claimed',false,'status','manual_review');
  end if;
  update public.reiki_master_bridge_fulfillment set status='processing',lease_token=gen_random_uuid(),lease_until=clock_timestamp()+interval '5 minutes',attempts=attempts+1,updated_at=clock_timestamp() where order_id=v_order.id returning * into v_delivery;
  select student_name into v_name from public.reiki_master_enrollment_reviews where id=v_order.review_id;
  return jsonb_build_object('claimed',true,'lease_token',v_delivery.lease_token,'order',to_jsonb(v_order),'name',coalesce(v_order.agreement_full_name,v_name));
end $$;

create function public.finish_reiki_master_bridge_fulfillment(p_input jsonb) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare v_delivery public.reiki_master_bridge_fulfillment%rowtype;
begin
  select * into v_delivery from public.reiki_master_bridge_fulfillment where order_id=(p_input->>'order_id')::uuid for update;
  if not found or v_delivery.status <> 'processing' or v_delivery.lease_token is distinct from (p_input->>'lease_token')::uuid or p_input->>'status' not in ('completed','manual_review') then raise exception 'Current Bridge delivery lease required'; end if;
  update public.reiki_master_bridge_fulfillment set status=p_input->>'status',reason=left(p_input->>'reason',100),completed_at=case when p_input->>'status'='completed' then clock_timestamp() else null end,updated_at=clock_timestamp() where order_id=v_delivery.order_id returning * into v_delivery;
  if v_delivery.status='completed' then update public.reiki_master_bridge_orders set delivery_status='delivered',updated_at=clock_timestamp() where id=v_delivery.order_id; end if;
  return to_jsonb(v_delivery);
end $$;

alter table public.reiki_master_bridge_launch enable row level security;
alter table public.reiki_master_bridge_arrangements enable row level security;
alter table public.reiki_master_bridge_orders enable row level security;
alter table public.reiki_master_bridge_fulfillment enable row level security;
revoke all on public.reiki_master_bridge_launch,public.reiki_master_bridge_arrangements,public.reiki_master_bridge_orders,public.reiki_master_bridge_fulfillment from public,anon,authenticated;
grant all on public.reiki_master_bridge_launch,public.reiki_master_bridge_arrangements,public.reiki_master_bridge_orders,public.reiki_master_bridge_fulfillment to service_role;
revoke all on function public.reserve_reiki_master_bridge_order(jsonb),public.attach_reiki_master_bridge_checkout(jsonb),public.finalize_reiki_master_bridge_payment(jsonb),public.claim_reiki_master_bridge_fulfillment(jsonb),public.finish_reiki_master_bridge_fulfillment(jsonb) from public,anon,authenticated;
grant execute on function public.reserve_reiki_master_bridge_order(jsonb),public.attach_reiki_master_bridge_checkout(jsonb),public.finalize_reiki_master_bridge_payment(jsonb),public.claim_reiki_master_bridge_fulfillment(jsonb),public.finish_reiki_master_bridge_fulfillment(jsonb) to service_role;

commit;
