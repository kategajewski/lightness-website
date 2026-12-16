-- STAGED ONLY. No messages, portal sessions or payment changes are performed.
begin;
alter table public.reiki_master_cohorts add column payment_portal_approved boolean not null default false;
alter table public.reiki_master_payment_issues drop constraint reiki_master_payment_issues_notification_status_check;
alter table public.reiki_master_payment_issues add constraint reiki_master_payment_issues_notification_status_check
  check(notification_status in ('not_needed','pending','processing','sent','manual_review'));
alter table public.reiki_master_payment_issues
  add column notification_lease_token uuid,
  add column notification_lease_until timestamptz,
  add column notification_sent_at timestamptz,
  add column notification_attempts integer not null default 0,
  add column notification_error_code text;

create table public.reiki_master_payment_method_updates (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.reiki_master_payment_plan_accounts(id),
  baseline_payment_method_id text,
  applied_payment_method_id text,
  portal_session_id text unique,
  expires_at timestamptz not null default now()+interval '1 hour',
  completed_at timestamptz,
  created_at timestamptz not null default now()
);

create function public.claim_reiki_master_payment_notification(p_input jsonb) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare v_issue public.reiki_master_payment_issues%rowtype; v_account public.reiki_master_payment_plan_accounts%rowtype; v_email text; v_name text; v_lease uuid;
begin
  select a.* into v_account from public.reiki_master_payment_plan_accounts a join public.reiki_master_payment_issues i on i.account_id=a.id where i.invoice_id=p_input->>'invoice_id' for update of a;
  if not found then raise exception 'Recorded Master invoice required'; end if;
  if not exists(select 1 from public.reiki_master_enrollments e join public.reiki_master_cohorts c on c.id=e.cohort_id where e.id=v_account.enrollment_id and c.checkout_approved and c.payment_care_approved) then raise exception 'Master payment care approval is pending'; end if;
  select * into v_issue from public.reiki_master_payment_issues where invoice_id=p_input->>'invoice_id' for update;
  if v_issue.issue_status <> 'open' or v_account.alternative_arrangement_approved or v_issue.notification_status in ('sent','not_needed','manual_review') then return jsonb_build_object('claimed',false,'status',v_issue.notification_status); end if;
  if v_issue.notification_status='processing' then
    if v_issue.notification_lease_until <= clock_timestamp() then
      update public.reiki_master_payment_issues set notification_status='manual_review',notification_error_code='expired_delivery_lease',updated_at=clock_timestamp() where invoice_id=v_issue.invoice_id;
      return jsonb_build_object('claimed',false,'status','manual_review');
    end if;
    return jsonb_build_object('claimed',false,'status','processing');
  end if;
  v_lease:=gen_random_uuid();
  update public.reiki_master_payment_issues set notification_status='processing',notification_lease_token=v_lease,notification_lease_until=clock_timestamp()+interval '5 minutes',notification_attempts=notification_attempts+1,updated_at=clock_timestamp() where invoice_id=v_issue.invoice_id;
  select e.student_email,r.student_name into v_email,v_name from public.reiki_master_enrollments e join public.reiki_master_enrollment_reviews r on r.id=e.eligibility_review_id where e.id=v_account.enrollment_id;
  return jsonb_build_object('claimed',true,'invoice_id',v_issue.invoice_id,'student_email',v_email,'student_name',v_name,'lease_token',v_lease);
end $$;

create function public.finish_reiki_master_payment_notification(p_input jsonb) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare v_issue public.reiki_master_payment_issues%rowtype;
begin
  select * into v_issue from public.reiki_master_payment_issues where invoice_id=p_input->>'invoice_id' for update;
  if not found or v_issue.notification_status <> 'processing' or v_issue.notification_lease_token is distinct from (p_input->>'lease_token')::uuid then raise exception 'Current notification lease required'; end if;
  if p_input->>'outcome' not in ('sent','manual_review') then raise exception 'Invalid notification delivery outcome'; end if;
  update public.reiki_master_payment_issues set notification_status=p_input->>'outcome',notification_lease_token=null,notification_lease_until=null,
    notification_sent_at=case when p_input->>'outcome'='sent' then clock_timestamp() else null end,notification_error_code=nullif(p_input->>'error_code',''),updated_at=clock_timestamp()
    where invoice_id=v_issue.invoice_id returning * into v_issue;
  return jsonb_build_object('status',v_issue.notification_status);
end $$;

create function public.lookup_reiki_master_student_payment_account(p_input jsonb) returns jsonb
language sql security definer set search_path=public,pg_temp as $$
  select jsonb_build_object('id',a.id,'enrollment_id',e.id,'student_email',e.student_email,'subscription_id',a.subscription_id,'customer_id',a.customer_id,'stripe_livemode',a.stripe_livemode)
  from public.reiki_master_payment_plan_accounts a join public.reiki_master_enrollments e on e.id=a.enrollment_id join public.reiki_master_cohorts c on c.id=e.cohort_id
  where e.student_email=lower(trim(p_input->>'student_email')) and e.cohort_id='reiki-rising-master-2027-founding' and c.checkout_approved and c.payment_care_approved and c.payment_portal_approved limit 1
$$;

create function public.create_reiki_master_payment_update(p_input jsonb) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare v_account jsonb; v_update public.reiki_master_payment_method_updates%rowtype;
begin
  v_account:=public.lookup_reiki_master_student_payment_account(p_input);
  if v_account is null or v_account->>'id' is distinct from p_input->>'account_id' then raise exception 'Authenticated matching Master payment plan required'; end if;
  if p_input->>'baseline_payment_method_id' is not null and p_input->>'baseline_payment_method_id' !~ '^pm_[A-Za-z0-9_]+$' then raise exception 'Verified payment method reference required'; end if;
  insert into public.reiki_master_payment_method_updates(account_id,baseline_payment_method_id) values((v_account->>'id')::uuid,p_input->>'baseline_payment_method_id') returning * into v_update;
  return to_jsonb(v_update);
end $$;

create function public.attach_reiki_master_payment_update(p_input jsonb) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare v_account jsonb; v_update public.reiki_master_payment_method_updates%rowtype;
begin
  v_account:=public.lookup_reiki_master_student_payment_account(p_input);
  select * into v_update from public.reiki_master_payment_method_updates where id=(p_input->>'update_id')::uuid for update;
  if v_account is null or v_update.account_id is distinct from (v_account->>'id')::uuid or v_update.expires_at<=clock_timestamp() then raise exception 'Current authenticated payment update required'; end if;
  if p_input->>'portal_session_id' is null or p_input->>'portal_session_id' !~ '^bps_[A-Za-z0-9_]+$' then raise exception 'Verified billing portal session required'; end if;
  if v_update.portal_session_id is not null and v_update.portal_session_id is distinct from p_input->>'portal_session_id' then raise exception 'Payment update session identity cannot change'; end if;
  update public.reiki_master_payment_method_updates set portal_session_id=p_input->>'portal_session_id' where id=v_update.id returning * into v_update;
  return to_jsonb(v_update);
end $$;

create function public.lookup_reiki_master_payment_update(p_input jsonb) returns jsonb
language sql security definer set search_path=public,pg_temp as $$
  select to_jsonb(u)||jsonb_build_object('account',public.lookup_reiki_master_student_payment_account(p_input)) from public.reiki_master_payment_method_updates u
  where u.id=(p_input->>'update_id')::uuid and u.account_id=(public.lookup_reiki_master_student_payment_account(p_input)->>'id')::uuid
    and u.portal_session_id is not null and u.expires_at>clock_timestamp() limit 1
$$;

create function public.finish_reiki_master_payment_update(p_input jsonb) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare v_account jsonb; v_update public.reiki_master_payment_method_updates%rowtype;
begin
  v_account:=public.lookup_reiki_master_student_payment_account(p_input);
  select * into v_update from public.reiki_master_payment_method_updates where id=(p_input->>'update_id')::uuid for update;
  if v_account is null or v_update.account_id is distinct from (v_account->>'id')::uuid or v_update.portal_session_id is null or v_update.expires_at<=clock_timestamp() then raise exception 'Current authenticated payment update required'; end if;
  if p_input->>'payment_method_id' is null or p_input->>'payment_method_id' !~ '^pm_[A-Za-z0-9_]+$' then raise exception 'Verified payment method reference required'; end if;
  if v_update.completed_at is not null and v_update.applied_payment_method_id is distinct from p_input->>'payment_method_id' then raise exception 'Completed payment update cannot change identity'; end if;
  update public.reiki_master_payment_method_updates set applied_payment_method_id=p_input->>'payment_method_id',completed_at=coalesce(completed_at,clock_timestamp()) where id=v_update.id returning * into v_update;
  return to_jsonb(v_update);
end $$;

create or replace function public.list_reiki_master_payment_review_queue(p_input jsonb) returns jsonb
language sql security definer set search_path=public,pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('invoice_id',i.invoice_id,'enrollment_id',a.enrollment_id,'student_email',e.student_email,
    'first_failed_at',i.first_failed_at,'grace_through_date',i.grace_through_date,'amount_remaining_cents',i.amount_remaining_cents,
    'notification_status',i.notification_status,'action',case when i.notification_status='manual_review' or (i.notification_status='processing' and i.notification_lease_until<=clock_timestamp()) then 'notification_delivery_needs_review' else 'owner_review_required' end) order by i.first_failed_at),'[]'::jsonb)
  from public.reiki_master_payment_issues i join public.reiki_master_payment_plan_accounts a on a.id=i.account_id join public.reiki_master_enrollments e on e.id=a.enrollment_id join public.reiki_master_cohorts c on c.id=e.cohort_id
  where i.issue_status='open' and not a.alternative_arrangement_approved and c.checkout_approved and c.payment_care_approved
    and (i.notification_status='manual_review' or (i.notification_status='processing' and i.notification_lease_until<=clock_timestamp()) or i.grace_through_date<(clock_timestamp() at time zone 'America/New_York')::date)
$$;

alter table public.reiki_master_payment_method_updates enable row level security;
revoke all on public.reiki_master_payment_method_updates from public,anon,authenticated;
grant all on public.reiki_master_payment_method_updates to service_role;
revoke all on function public.claim_reiki_master_payment_notification(jsonb),public.finish_reiki_master_payment_notification(jsonb),public.lookup_reiki_master_student_payment_account(jsonb),
  public.create_reiki_master_payment_update(jsonb),public.attach_reiki_master_payment_update(jsonb),public.lookup_reiki_master_payment_update(jsonb),public.finish_reiki_master_payment_update(jsonb) from public,anon,authenticated;
grant execute on function public.claim_reiki_master_payment_notification(jsonb),public.finish_reiki_master_payment_notification(jsonb),public.lookup_reiki_master_student_payment_account(jsonb),
  public.create_reiki_master_payment_update(jsonb),public.attach_reiki_master_payment_update(jsonb),public.lookup_reiki_master_payment_update(jsonb),public.finish_reiki_master_payment_update(jsonb) to service_role;
commit;
