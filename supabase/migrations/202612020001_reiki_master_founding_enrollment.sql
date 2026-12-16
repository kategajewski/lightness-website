-- STAGED ONLY. Applying this migration does not open enrollment.
-- Both application code and this cohort row require explicit release approval.
begin;

create table public.reiki_master_cohorts (
  id text primary key,
  maximum_students integer not null check (maximum_students > 0),
  bonus_enrollment_limit integer not null check (bonus_enrollment_limit >= 0 and bonus_enrollment_limit <= maximum_students),
  enrollment_count integer not null default 0 check (enrollment_count >= 0 and enrollment_count <= maximum_students),
  checkout_approved boolean not null default false,
  early_bird_ends_exclusive timestamptz not null,
  enrollment_ends_exclusive timestamptz not null,
  early_full_cents integer not null,
  regular_full_cents integer not null,
  early_plan_total_cents integer not null,
  regular_plan_total_cents integer not null,
  group_bridge_cents integer not null check (group_bridge_cents > 0),
  created_at timestamptz not null default now(),
  check (early_bird_ends_exclusive < enrollment_ends_exclusive),
  check (early_full_cents > 0 and regular_full_cents > 0 and early_plan_total_cents > 0 and regular_plan_total_cents > 0)
);

insert into public.reiki_master_cohorts
  (id, maximum_students, bonus_enrollment_limit, early_bird_ends_exclusive, enrollment_ends_exclusive,
   early_full_cents, regular_full_cents, early_plan_total_cents, regular_plan_total_cents, group_bridge_cents)
values ('reiki-rising-master-2027-founding', 12, 3, '2027-01-11T05:00:00Z', '2027-01-28T05:00:00Z',
  199700, 219700, 229700, 249700, 11100);

create table public.reiki_master_enrollment_reviews (
  id uuid primary key default gen_random_uuid(),
  cohort_id text not null references public.reiki_master_cohorts(id),
  -- The reviewer assigns one stable person key, including for alias emails.
  -- This is not an application ID or a browser-provided identity assertion.
  student_key uuid,
  student_email text not null check (student_email = lower(trim(student_email)) and length(student_email) between 3 and 254),
  decision text not null default 'pending' check (decision in ('pending', 'approved', 'declined')),
  bridge_requirement text not null default 'unknown' check (bridge_requirement in ('unknown', 'needs_bridge', 'already_qualified')),
  reviewed_by text,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (cohort_id, student_email),
  unique (cohort_id, student_key),
  unique (id, student_key),
  check (decision <> 'approved' or (student_key is not null and bridge_requirement <> 'unknown' and reviewed_by is not null and reviewed_at is not null))
);

create table public.reiki_master_enrollments (
  id uuid primary key default gen_random_uuid(),
  cohort_id text not null references public.reiki_master_cohorts(id),
  eligibility_review_id uuid not null unique references public.reiki_master_enrollment_reviews(id),
  student_key uuid not null,
  student_email text not null,
  enrollment_number integer not null check (enrollment_number > 0),
  checkout_session_id text not null unique check (checkout_session_id ~ '^cs_[A-Za-z0-9_]+$'),
  stripe_livemode boolean not null,
  payment_option text not null check (payment_option in ('full', 'plan-4', 'plan-6', 'plan-8')),
  price_phase text not null check (price_phase in ('early_bird', 'regular')),
  total_tuition_cents integer not null check (total_tuition_cents > 0),
  initial_paid_cents integer not null check (initial_paid_cents > 0),
  bonus_kind text not null check (bonus_kind in ('none', 'group_bridge', 'private_30_minutes')),
  bonus_value_cents integer,
  included_personal_session_minutes integer not null default 45 check (included_personal_session_minutes = 45),
  additional_private_minutes integer not null default 0 check (additional_private_minutes in (0, 30)),
  bonus_delivery_status text not null default 'not_applicable' check (bonus_delivery_status in ('not_applicable', 'allocated_pending_delivery')),
  manual_review_required boolean not null default false,
  confirmed_at timestamptz not null default now(),
  unique (cohort_id, student_email),
  unique (cohort_id, student_key),
  unique (cohort_id, enrollment_number),
  foreign key (eligibility_review_id, student_key) references public.reiki_master_enrollment_reviews(id, student_key),
  check ((bonus_kind = 'group_bridge' and bonus_value_cents is not null and bonus_value_cents = 11100 and additional_private_minutes = 0)
    or (bonus_kind = 'private_30_minutes' and bonus_value_cents is null and additional_private_minutes = 30)
    or (bonus_kind = 'none' and bonus_value_cents is null and additional_private_minutes = 0))
);

create function public.record_reiki_master_enrollment(p_input jsonb)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  v_cohort public.reiki_master_cohorts%rowtype;
  v_review public.reiki_master_enrollment_reviews%rowtype;
  v_existing public.reiki_master_enrollments%rowtype;
  v_record public.reiki_master_enrollments%rowtype;
  v_phase text;
  v_option text := p_input->>'payment_option';
  v_email text := lower(trim(p_input->>'student_email'));
  v_total integer;
  v_first integer;
  v_count integer;
  v_number integer;
  v_bonus text;
begin
  select * into v_cohort from public.reiki_master_cohorts where id = p_input->>'cohort_id' for update;
  if not found then raise exception 'Unknown Master cohort'; end if;

  -- Idempotent retries remain readable after enrollment closes. A different
  -- student/review cannot use another student's existing Checkout reference.
  select * into v_existing from public.reiki_master_enrollments where checkout_session_id = p_input->>'checkout_session_id';
  if found then
    if v_existing.cohort_id is distinct from v_cohort.id or v_existing.student_email is distinct from v_email
      or v_existing.eligibility_review_id is distinct from (p_input->>'review_id')::uuid
      or v_existing.stripe_livemode is distinct from (p_input->>'stripe_livemode')::boolean then
      raise exception 'Checkout enrollment identity mismatch';
    end if;
    return jsonb_build_object('outcome', 'idempotent', 'enrollment', to_jsonb(v_existing));
  end if;

  select * into v_review from public.reiki_master_enrollment_reviews
    where id = (p_input->>'review_id')::uuid and cohort_id = v_cohort.id for update;
  if not found or v_review.decision <> 'approved' or v_review.student_key is null or v_review.bridge_requirement = 'unknown'
    or v_review.student_email is distinct from v_email then
    raise exception 'Approved matching eligibility review required';
  end if;

  select * into v_existing from public.reiki_master_enrollments
    where cohort_id = v_cohort.id and (student_key = v_review.student_key or student_email = v_email);
  if found then
    update public.reiki_master_enrollments set manual_review_required = true where id = v_existing.id returning * into v_existing;
    return jsonb_build_object('outcome', 'duplicate_student_review_required', 'enrollment', to_jsonb(v_existing));
  end if;
  if not v_cohort.checkout_approved then raise exception 'Master checkout approval is pending'; end if;
  if now() >= v_cohort.enrollment_ends_exclusive then raise exception 'Master enrollment deadline passed'; end if;
  if v_cohort.enrollment_count >= v_cohort.maximum_students then raise exception 'Master cohort is full'; end if;

  v_phase := case when now() < v_cohort.early_bird_ends_exclusive then 'early_bird' else 'regular' end;
  if v_option = 'full' then
    v_total := case when v_phase = 'early_bird' then v_cohort.early_full_cents else v_cohort.regular_full_cents end;
    v_first := v_total;
  elsif v_option in ('plan-4', 'plan-6', 'plan-8') then
    v_count := substring(v_option from 6)::integer;
    v_total := case when v_phase = 'early_bird' then v_cohort.early_plan_total_cents else v_cohort.regular_plan_total_cents end;
    v_first := round(v_total::numeric / v_count)::integer;
  else raise exception 'Invalid Master tuition option'; end if;
  if p_input->>'price_phase' is distinct from v_phase or (p_input->>'total_tuition_cents')::integer is distinct from v_total
    or (p_input->>'initial_paid_cents')::integer is distinct from v_first then
    raise exception 'Master tuition does not match server configuration';
  end if;

  v_number := v_cohort.enrollment_count + 1;
  v_bonus := case when v_number > v_cohort.bonus_enrollment_limit then 'none'
    when v_review.bridge_requirement = 'needs_bridge' then 'group_bridge' else 'private_30_minutes' end;
  insert into public.reiki_master_enrollments
    (cohort_id, eligibility_review_id, student_key, student_email, enrollment_number, checkout_session_id, stripe_livemode,
     payment_option, price_phase, total_tuition_cents, initial_paid_cents, bonus_kind, bonus_value_cents,
     additional_private_minutes, bonus_delivery_status)
  values (v_cohort.id, v_review.id, v_review.student_key, v_email, v_number, p_input->>'checkout_session_id', (p_input->>'stripe_livemode')::boolean,
    v_option, v_phase, v_total, v_first, v_bonus, case when v_bonus = 'group_bridge' then v_cohort.group_bridge_cents else null end,
    case when v_bonus = 'private_30_minutes' then 30 else 0 end,
    case when v_bonus = 'none' then 'not_applicable' else 'allocated_pending_delivery' end)
  returning * into v_record;
  update public.reiki_master_cohorts set enrollment_count = v_number where id = v_cohort.id;
  return jsonb_build_object('outcome', 'created', 'enrollment', to_jsonb(v_record));
end;
$$;

alter table public.reiki_master_cohorts enable row level security;
alter table public.reiki_master_enrollment_reviews enable row level security;
alter table public.reiki_master_enrollments enable row level security;
revoke all on public.reiki_master_cohorts, public.reiki_master_enrollment_reviews, public.reiki_master_enrollments from public, anon, authenticated;
grant all on public.reiki_master_cohorts, public.reiki_master_enrollment_reviews, public.reiki_master_enrollments to service_role;
revoke all on function public.record_reiki_master_enrollment(jsonb) from public, anon, authenticated;
grant execute on function public.record_reiki_master_enrollment(jsonb) to service_role;

commit;
