-- STAGED ONLY. Date-only grace review and all delivery workflows need approval.
-- This migration does not send email, suspend access or impose late fees.
begin;
alter table public.reiki_master_cohorts add column payment_care_approved boolean not null default false;

create table public.reiki_master_payment_plan_accounts (
  id uuid primary key default gen_random_uuid(),
  enrollment_id uuid not null unique references public.reiki_master_enrollments(id),
  subscription_id text not null unique check (subscription_id ~ '^sub_[A-Za-z0-9_]+$'),
  customer_id text not null check (customer_id ~ '^cus_[A-Za-z0-9_]+$'),
  stripe_livemode boolean not null,
  alternative_arrangement_approved boolean not null default false,
  arrangement_reviewed_by text,
  arrangement_reviewed_at timestamptz,
  arrangement_note text check (length(arrangement_note) <= 500),
  created_at timestamptz not null default now()
);

create table public.reiki_master_payment_issues (
  invoice_id text primary key check (invoice_id ~ '^in_[A-Za-z0-9_]+$'),
  account_id uuid not null references public.reiki_master_payment_plan_accounts(id),
  issue_status text not null check (issue_status in ('open','resolved')),
  first_failed_at timestamptz,
  grace_through_date date,
  amount_due_cents integer not null check (amount_due_cents >= 0),
  amount_remaining_cents integer not null check (amount_remaining_cents >= 0),
  attempt_count integer not null default 0 check (attempt_count >= 0),
  notification_status text not null default 'not_needed' check (notification_status in ('not_needed','pending','sent','manual_review')),
  resolved_at timestamptz,
  updated_at timestamptz not null default now(),
  check (issue_status <> 'open' or (first_failed_at is not null and grace_through_date is not null))
);

create table public.reiki_master_invoice_events (
  event_id text primary key check (event_id ~ '^evt_[A-Za-z0-9_]+$'),
  account_id uuid not null references public.reiki_master_payment_plan_accounts(id),
  invoice_id text not null,
  event_type text not null check (event_type in ('invoice.payment_failed','invoice.paid')),
  event_created timestamptz not null,
  processed_at timestamptz not null default now()
);

create function public.register_reiki_master_payment_plan(p_input jsonb) returns jsonb
language plpgsql security definer set search_path = public,pg_temp as $$
declare v_enrollment public.reiki_master_enrollments%rowtype; v_account public.reiki_master_payment_plan_accounts%rowtype;
begin
  select * into v_enrollment from public.reiki_master_enrollments where id=(p_input->>'enrollment_id')::uuid for update;
  if not found or v_enrollment.payment_option='full' then raise exception 'Confirmed Master installment enrollment required'; end if;
  if not exists(select 1 from public.reiki_master_cohorts where id=v_enrollment.cohort_id and checkout_approved and payment_care_approved) then raise exception 'Master payment care approval is pending'; end if;
  if v_enrollment.stripe_livemode is distinct from (p_input->>'stripe_livemode')::boolean then raise exception 'Subscription mode does not match enrollment'; end if;
  select * into v_account from public.reiki_master_payment_plan_accounts where enrollment_id=v_enrollment.id or subscription_id=p_input->>'subscription_id' for update;
  if found then
    if v_account.enrollment_id is distinct from v_enrollment.id or v_account.subscription_id is distinct from p_input->>'subscription_id'
      or v_account.customer_id is distinct from p_input->>'customer_id' or v_account.stripe_livemode is distinct from (p_input->>'stripe_livemode')::boolean then raise exception 'Subscription registration identity mismatch'; end if;
    return to_jsonb(v_account);
  end if;
  insert into public.reiki_master_payment_plan_accounts(enrollment_id,subscription_id,customer_id,stripe_livemode)
    values(v_enrollment.id,p_input->>'subscription_id',p_input->>'customer_id',(p_input->>'stripe_livemode')::boolean) returning * into v_account;
  return to_jsonb(v_account);
end $$;

create function public.lookup_reiki_master_payment_plan(p_input jsonb) returns jsonb
language sql security definer set search_path = public,pg_temp as $$
  select to_jsonb(a) from public.reiki_master_payment_plan_accounts a
  join public.reiki_master_enrollments e on e.id=a.enrollment_id join public.reiki_master_cohorts c on c.id=e.cohort_id
  where a.subscription_id=p_input->>'subscription_id' and c.checkout_approved and c.payment_care_approved limit 1
$$;

create function public.record_reiki_master_invoice_event(p_input jsonb) returns jsonb
language plpgsql security definer set search_path = public,pg_temp as $$
declare v_account public.reiki_master_payment_plan_accounts%rowtype; v_issue public.reiki_master_payment_issues%rowtype;
  v_existing public.reiki_master_invoice_events%rowtype; v_state text:=p_input->>'state'; v_failed timestamptz; v_paid timestamptz; v_duplicate boolean:=false;
begin
  select * into v_account from public.reiki_master_payment_plan_accounts where subscription_id=p_input->>'subscription_id' for update;
  if not found then raise exception 'Registered Master payment plan required'; end if;
  if not exists(select 1 from public.reiki_master_enrollments e join public.reiki_master_cohorts c on c.id=e.cohort_id where e.id=v_account.enrollment_id and c.checkout_approved and c.payment_care_approved) then raise exception 'Master payment care approval is pending'; end if;
  if v_account.customer_id is distinct from p_input->>'customer_id' or v_account.stripe_livemode is distinct from (p_input->>'stripe_livemode')::boolean then raise exception 'Invoice identity does not match registered payment plan'; end if;
  if v_state not in ('failed','paid') or (p_input->>'event_created')::timestamptz is null or (p_input->>'event_created')::timestamptz > clock_timestamp()+interval '60 seconds' then raise exception 'Verified invoice state and event time required'; end if;
  select * into v_existing from public.reiki_master_invoice_events where event_id=p_input->>'event_id';
  if found then
    if v_existing.account_id is distinct from v_account.id or v_existing.invoice_id is distinct from p_input->>'invoice_id' or v_existing.event_type is distinct from p_input->>'event_type' then raise exception 'Invoice event identity mismatch'; end if;
    v_duplicate:=true;
  else
    insert into public.reiki_master_invoice_events(event_id,account_id,invoice_id,event_type,event_created)
      values(p_input->>'event_id',v_account.id,p_input->>'invoice_id',p_input->>'event_type',(p_input->>'event_created')::timestamptz);
  end if;
  select * into v_issue from public.reiki_master_payment_issues where invoice_id=p_input->>'invoice_id' for update;
  if found and v_issue.account_id <> v_account.id then raise exception 'Invoice belongs to another payment plan'; end if;
  if v_state='paid' then
    v_paid:=(p_input->>'paid_at')::timestamptz;
    if v_paid is null or v_paid>clock_timestamp()+interval '60 seconds' or (p_input->>'amount_remaining_cents')::integer is distinct from 0 then raise exception 'Verified paid invoice is required'; end if;
    insert into public.reiki_master_payment_issues(invoice_id,account_id,issue_status,amount_due_cents,amount_remaining_cents,notification_status,resolved_at)
      values(p_input->>'invoice_id',v_account.id,'resolved',(p_input->>'amount_due_cents')::integer,0,'not_needed',v_paid)
      on conflict(invoice_id) do update set issue_status='resolved',amount_remaining_cents=0,resolved_at=coalesce(public.reiki_master_payment_issues.resolved_at,excluded.resolved_at),
        notification_status=case when public.reiki_master_payment_issues.notification_status='sent' then 'sent' else 'not_needed' end,updated_at=clock_timestamp()
      returning * into v_issue;
  elsif v_issue.issue_status='resolved' then
    -- A stale failure event never reopens an invoice already verified paid.
    null;
  elsif not v_duplicate then
    v_failed:=(p_input->>'event_created')::timestamptz;
    if (p_input->>'amount_remaining_cents')::integer <= 0 then raise exception 'Outstanding failed invoice amount is required'; end if;
    insert into public.reiki_master_payment_issues(invoice_id,account_id,issue_status,first_failed_at,grace_through_date,amount_due_cents,amount_remaining_cents,attempt_count,notification_status)
      values(p_input->>'invoice_id',v_account.id,'open',v_failed,(v_failed at time zone 'America/New_York')::date+7,
        (p_input->>'amount_due_cents')::integer,(p_input->>'amount_remaining_cents')::integer,greatest(coalesce((p_input->>'attempt_count')::integer,0),0),case when v_account.alternative_arrangement_approved then 'not_needed' else 'pending' end)
      on conflict(invoice_id) do update set amount_remaining_cents=excluded.amount_remaining_cents,attempt_count=greatest(public.reiki_master_payment_issues.attempt_count,excluded.attempt_count),updated_at=clock_timestamp()
      returning * into v_issue;
  end if;
  return jsonb_build_object('outcome',case when v_duplicate then 'idempotent' else 'recorded' end,'invoice_id',v_issue.invoice_id,
    'issue_status',v_issue.issue_status,'first_failed_at',v_issue.first_failed_at,'grace_through_date',v_issue.grace_through_date,
    'notification_status',v_issue.notification_status,'alternative_arrangement_approved',v_account.alternative_arrangement_approved);
end $$;

create function public.set_reiki_master_payment_arrangement(p_input jsonb) returns jsonb
language plpgsql security definer set search_path = public,pg_temp as $$
declare v_account public.reiki_master_payment_plan_accounts%rowtype;
begin
  select * into v_account from public.reiki_master_payment_plan_accounts where enrollment_id=(p_input->>'enrollment_id')::uuid for update;
  if not found then raise exception 'Registered Master payment plan required'; end if;
  if not exists(select 1 from public.reiki_master_enrollments e join public.reiki_master_cohorts c on c.id=e.cohort_id where e.id=v_account.enrollment_id and c.checkout_approved and c.payment_care_approved) then raise exception 'Master payment care approval is pending'; end if;
  if nullif(trim(p_input->>'reviewed_by'),'') is null or jsonb_typeof(p_input->'approved') is distinct from 'boolean' then raise exception 'Authenticated explicit arrangement review required'; end if;
  update public.reiki_master_payment_plan_accounts set alternative_arrangement_approved=(p_input->>'approved')::boolean,
    arrangement_reviewed_by=p_input->>'reviewed_by',arrangement_reviewed_at=clock_timestamp(),arrangement_note=nullif(trim(p_input->>'note'),'') where id=v_account.id returning * into v_account;
  if v_account.alternative_arrangement_approved then update public.reiki_master_payment_issues set notification_status='not_needed',updated_at=clock_timestamp() where account_id=v_account.id and issue_status='open' and notification_status='pending'; end if;
  return to_jsonb(v_account);
end $$;

create function public.list_reiki_master_payment_review_queue(p_input jsonb) returns jsonb
language sql security definer set search_path = public,pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('invoice_id',i.invoice_id,'enrollment_id',a.enrollment_id,'student_email',e.student_email,
    'first_failed_at',i.first_failed_at,'grace_through_date',i.grace_through_date,'amount_remaining_cents',i.amount_remaining_cents,
    'notification_status',i.notification_status,'action','owner_review_required') order by i.first_failed_at),'[]'::jsonb)
  from public.reiki_master_payment_issues i join public.reiki_master_payment_plan_accounts a on a.id=i.account_id
    join public.reiki_master_enrollments e on e.id=a.enrollment_id join public.reiki_master_cohorts c on c.id=e.cohort_id
  where i.issue_status='open' and not a.alternative_arrangement_approved and c.checkout_approved and c.payment_care_approved
    and i.grace_through_date < (clock_timestamp() at time zone 'America/New_York')::date
$$;

alter table public.reiki_master_payment_plan_accounts enable row level security;
alter table public.reiki_master_payment_issues enable row level security;
alter table public.reiki_master_invoice_events enable row level security;
revoke all on public.reiki_master_payment_plan_accounts,public.reiki_master_payment_issues,public.reiki_master_invoice_events from public,anon,authenticated;
grant all on public.reiki_master_payment_plan_accounts,public.reiki_master_payment_issues,public.reiki_master_invoice_events to service_role;
revoke all on function public.register_reiki_master_payment_plan(jsonb),public.lookup_reiki_master_payment_plan(jsonb),public.record_reiki_master_invoice_event(jsonb),
  public.set_reiki_master_payment_arrangement(jsonb),public.list_reiki_master_payment_review_queue(jsonb) from public,anon,authenticated;
grant execute on function public.register_reiki_master_payment_plan(jsonb),public.lookup_reiki_master_payment_plan(jsonb),public.record_reiki_master_invoice_event(jsonb),
  public.set_reiki_master_payment_arrangement(jsonb),public.list_reiki_master_payment_review_queue(jsonb) to service_role;
commit;
