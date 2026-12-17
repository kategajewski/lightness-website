-- Approved future installment totals for the unopened founding cohort only.
-- This does not activate checkout, approve an agreement or rewrite any accepted
-- reservation, enrollment, invoice or other historical financial snapshot.
begin;

-- Serialize against both the normal cohort-row reservation lock and direct
-- financial writes while checking that no student has accepted a prior quote.
lock table public.reiki_master_cohorts,
  public.reiki_master_checkout_holds,
  public.reiki_master_enrollments in share row exclusive mode;

do $$
declare
  v_cohort public.reiki_master_cohorts%rowtype;
begin
  select * into v_cohort from public.reiki_master_cohorts
    where id = 'reiki-rising-master-2027-founding' for update;
  if not found then raise exception 'Expected unopened Master founding cohort is missing'; end if;

  if v_cohort.checkout_approved or v_cohort.certificate_enrollment_approved
    or v_cohort.payment_care_approved or v_cohort.payment_portal_approved
    or v_cohort.enrollment_count <> 0
    or v_cohort.agreement_version is not null or v_cohort.agreement_hash is not null then
    raise exception 'Master installment price update requires a closed, unlaunched cohort with no approved agreement';
  end if;
  if exists (select 1 from public.reiki_master_checkout_holds where cohort_id = v_cohort.id)
    or exists (select 1 from public.reiki_master_enrollments where cohort_id = v_cohort.id) then
    raise exception 'Master installment price update cannot change a cohort with accepted financial snapshots';
  end if;
  if v_cohort.early_full_cents <> 199700 or v_cohort.regular_full_cents <> 219700
    or not ((v_cohort.early_plan_total_cents = 229700 and v_cohort.regular_plan_total_cents = 249700)
      or (v_cohort.early_plan_total_cents = 219700 and v_cohort.regular_plan_total_cents = 239700)) then
    raise exception 'Master installment price update found unexpected tuition configuration';
  end if;

  update public.reiki_master_cohorts
    set early_plan_total_cents = 219700, regular_plan_total_cents = 239700
    where id = v_cohort.id;
end $$;

commit;
