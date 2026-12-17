-- Selected agreements are prepared privately before acceptance. This migration
-- neither opens enrollment nor changes an existing accepted financial record.
begin;

create table public.reiki_master_agreement_drafts (
 id uuid primary key default gen_random_uuid(),
 request_id uuid not null,
 cohort_id text not null references public.reiki_master_cohorts(id),
 review_id uuid not null references public.reiki_master_enrollment_reviews(id),
 invitation_token_hash text not null check(invitation_token_hash ~ '^[a-f0-9]{64}$'),
 student_email text not null,
 student_full_name text not null check(length(student_full_name) between 2 and 160),
 student_address jsonb not null check(jsonb_typeof(student_address)='object'),
 payment_option text not null check(payment_option in('full','plan-4','plan-6','plan-8')),
 price_phase text not null check(price_phase in('early_bird','regular')),
 total_tuition_cents integer not null check(total_tuition_cents>0),
 payments_cents jsonb not null check(jsonb_typeof(payments_cents)='array'),
 base_agreement_version text not null,
 base_agreement_hash text not null check(base_agreement_hash ~ '^[a-f0-9]{64}$'),
 base_agreement_document text not null check(length(base_agreement_document) between 20 and 100000),
 selected_agreement_document text not null check(length(selected_agreement_document) between 20 and 200000),
 selected_agreement_hash text not null check(selected_agreement_hash ~ '^[a-f0-9]{64}$'),
 prepared_at timestamptz not null,
 expires_at timestamptz not null check(expires_at=prepared_at+interval '15 minutes'),
 pdf_requested_at timestamptz,
 accepted_hold_id uuid unique references public.reiki_master_checkout_holds(id),
 unique(review_id,request_id)
);
create index reiki_master_draft_rate on public.reiki_master_agreement_drafts(review_id,prepared_at);
alter table public.reiki_master_checkout_holds
 add column agreement_draft_id uuid unique references public.reiki_master_agreement_drafts(id),
 add column selected_agreement_document text,
 add column selected_agreement_hash text check(selected_agreement_hash ~ '^[a-f0-9]{64}$'),
 add column electronic_delivery_consent jsonb;

create function public.guard_reiki_master_agreement_draft() returns trigger
language plpgsql set search_path=public,pg_temp as $$
begin
 if tg_op='DELETE' then raise exception 'Prepared agreement records are immutable'; end if;
 if (to_jsonb(new)-array['pdf_requested_at','accepted_hold_id']) is distinct from (to_jsonb(old)-array['pdf_requested_at','accepted_hold_id'])
  or (old.pdf_requested_at is not null and new.pdf_requested_at is distinct from old.pdf_requested_at)
  or (old.accepted_hold_id is not null and new.accepted_hold_id is distinct from old.accepted_hold_id) then
  raise exception 'Prepared agreement records are immutable';
 end if;
 return new;
end $$;
create trigger reiki_master_agreement_draft_immutable before update or delete on public.reiki_master_agreement_drafts
 for each row execute function public.guard_reiki_master_agreement_draft();

create function public.prepare_reiki_master_agreement_draft(p_input jsonb) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare
 c public.reiki_master_cohorts%rowtype; r public.reiki_master_enrollment_reviews%rowtype; d public.reiki_master_agreement_drafts%rowtype;
 n timestamptz:=clock_timestamp(); prepared timestamptz; expiry timestamptz; phase text; total integer; first integer; count_payments integer; idx integer;
 payments jsonb:='[]'; base jsonb; selected jsonb; quote jsonb; disclosure jsonb; address jsonb:=p_input->'student_address';
begin
 select * into c from public.reiki_master_cohorts where id=p_input->>'cohort_id' for update;
 if not found or not c.checkout_approved or c.agreement_version is null or c.agreement_hash is null or n>=c.enrollment_ends_exclusive then raise exception 'Master agreement preparation is unavailable'; end if;
 select * into r from public.reiki_master_enrollment_reviews where id=(p_input->>'review_id')::uuid and cohort_id=c.id for update;
 if not found or r.decision<>'approved' or r.student_key is null or r.bridge_requirement='unknown' or not public.has_reiki_master_certificate_proof(r.id)
  or not exists(select 1 from public.reiki_master_invitations where review_id=r.id and token_hash=p_input->>'invitation_token_hash' and revoked_at is null and expires_at>n)
  or exists(select 1 from public.reiki_master_enrollments where cohort_id=c.id and student_key=r.student_key) then raise exception 'Current certificate-backed enrollment invitation required'; end if;
 select * into d from public.reiki_master_agreement_drafts where review_id=r.id and request_id=(p_input->>'request_id')::uuid;
 if found then
  if d.selected_agreement_document is distinct from p_input->>'selected_agreement_document' or d.selected_agreement_hash is distinct from p_input->>'selected_agreement_hash'
   or d.invitation_token_hash is distinct from p_input->>'invitation_token_hash' or d.student_full_name is distinct from p_input->>'student_full_name'
   or d.student_address is distinct from address or d.payment_option is distinct from p_input->>'payment_option'
   or d.base_agreement_hash is distinct from p_input->>'base_agreement_hash' then raise exception 'Prepared agreement request identity mismatch'; end if;
  if d.expires_at<=n or d.accepted_hold_id is not null or d.base_agreement_version is distinct from c.agreement_version or d.base_agreement_hash is distinct from c.agreement_hash or d.price_phase is distinct from (case when n<c.early_bird_ends_exclusive then 'early_bird' else 'regular' end) then raise exception 'Prepared agreement expired or changed'; end if;
  return to_jsonb(d)||jsonb_build_object('draft_id',d.id);
 end if;
 if (select count(*) from public.reiki_master_agreement_drafts where review_id=r.id and prepared_at>n-interval '15 minutes')>=12 then raise exception 'Agreement preparation limit reached; try again later'; end if;
 prepared:=(p_input->>'prepared_at')::timestamptz; expiry:=(p_input->>'expires_at')::timestamptz;
 if prepared is null or prepared<n-interval '60 seconds' or prepared>n+interval '5 seconds' or expiry is distinct from prepared+interval '15 minutes' then raise exception 'Invalid prepared agreement lifetime'; end if;
 if jsonb_typeof(address) is distinct from 'object' or length(trim(coalesce(address->>'line1',''))) not between 2 and 180
  or length(trim(coalesce(address->>'city',''))) not between 1 and 100 or length(trim(coalesce(address->>'country',''))) not between 2 and 80
  or length(coalesce(address->>'line2',''))>120 or length(coalesce(address->>'region',''))>100 or length(coalesce(address->>'postalCode',''))>24
  or (lower(trim(address->>'country')) in('united states','united states of america','usa','us') and (nullif(trim(address->>'region'),'') is null or nullif(trim(address->>'postalCode'),'') is null))
  or length(trim(coalesce(p_input->>'student_full_name',''))) not between 2 and 160 then raise exception 'Complete student name and mailing address required'; end if;
 phase:=case when n<c.early_bird_ends_exclusive then 'early_bird' else 'regular' end;
 if p_input->>'payment_option'='full' then count_payments:=1;total:=case when phase='early_bird' then c.early_full_cents else c.regular_full_cents end;first:=total;
 elsif p_input->>'payment_option' in('plan-4','plan-6','plan-8') then count_payments:=substring(p_input->>'payment_option' from 6)::integer;total:=case when phase='early_bird' then c.early_plan_total_cents else c.regular_plan_total_cents end;first:=round(total::numeric/count_payments)::integer;
 else raise exception 'Invalid selected tuition option'; end if;
 if p_input->>'price_phase' is distinct from phase or (p_input->>'total_tuition_cents')::integer is distinct from total then raise exception 'Selected tuition changed; prepare the current agreement'; end if;
 for idx in 1..count_payments loop payments:=payments||jsonb_build_array(case when idx=count_payments then total-first*(count_payments-1) else first end); end loop;
 if p_input->>'base_agreement_version' is distinct from c.agreement_version or p_input->>'base_agreement_hash' is distinct from c.agreement_hash
  or encode(sha256(convert_to(p_input->>'base_agreement_document','UTF8')),'hex') is distinct from c.agreement_hash then raise exception 'Current approved base agreement required'; end if;
 if encode(sha256(convert_to(p_input->>'selected_agreement_document','UTF8')),'hex') is distinct from p_input->>'selected_agreement_hash' then raise exception 'Selected agreement hash mismatch'; end if;
 base:=(p_input->>'base_agreement_document')::jsonb;selected:=(p_input->>'selected_agreement_document')::jsonb;
 quote:=jsonb_build_object('phase',phase,'option',p_input->>'payment_option','currency','usd','totalCents',total,'installmentCount',count_payments,'paymentsCents',payments,'initialPaymentCents',first);
 if selected->>'selectedAgreementSchema' is distinct from '1' or selected->>'baseAgreementHash' is distinct from c.agreement_hash
  or (selected->>'preparedAt')::timestamptz is distinct from prepared or (selected->>'expiresAt')::timestamptz is distinct from expiry
  or (selected-array['selectedAgreementSchema','baseAgreementHash','preparedAt','expiresAt','selectedEnrollment']) is distinct from base
  or selected#>'{selectedEnrollment,student}' is distinct from jsonb_build_object('fullName',trim(p_input->>'student_full_name'),'email',r.student_email,'address',address)
  or selected#>'{selectedEnrollment,quote}' is distinct from quote then raise exception 'Selected agreement does not match its student, base or quote'; end if;
 disclosure:=selected#>'{selectedEnrollment,disclosure}';
 if (disclosure->>'cashPriceCents')::integer is distinct from (case when phase='early_bird' then c.early_full_cents else c.regular_full_cents end)
  or (disclosure->>'initialPaymentCents')::integer is distinct from first or (disclosure->>'totalSalePriceCents')::integer is distinct from total
  or (disclosure->>'totalFuturePaymentsCents')::integer is distinct from total-first
  or (disclosure->>'amountFinancedCents')::integer is distinct from (disclosure->>'cashPriceCents')::integer-first
  or (disclosure->>'financeChargeCents')::integer is distinct from total-(disclosure->>'cashPriceCents')::integer
  or disclosure->>'aprBasis' is distinct from 'regular_monthly_intervals'
  or (count_payments=1 and ((disclosure->'aprPercent') is distinct from 'null'::jsonb or (disclosure->'aprDisplay') is distinct from 'null'::jsonb))
  or (count_payments>1 and (jsonb_typeof(disclosure->'aprPercent') is distinct from 'number' or (disclosure->>'aprPercent')::numeric<=0 or nullif(disclosure->>'aprDisplay','') is null))
  or jsonb_array_length(selected#>'{selectedEnrollment,estimatedPayments}') is distinct from count_payments
  or nullif(selected#>>'{selectedEnrollment,electronicDelivery,version}','') is null or nullif(selected#>>'{selectedEnrollment,electronicDelivery,text}','') is null then raise exception 'Complete matching financial and electronic disclosures required'; end if;
 for idx in 0..count_payments-1 loop
  if (selected#>>array['selectedEnrollment','estimatedPayments',idx::text,'number'])::integer is distinct from idx+1
   or (selected#>>array['selectedEnrollment','estimatedPayments',idx::text,'amountCents'])::integer is distinct from (payments->>idx)::integer
   or nullif(selected#>>array['selectedEnrollment','estimatedPayments',idx::text,'estimatedAt'],'') is null
   or nullif(selected#>>array['selectedEnrollment','estimatedPayments',idx::text,'estimatedDate'],'') is null then raise exception 'Complete estimated payment schedule required'; end if;
 end loop;
 insert into public.reiki_master_agreement_drafts(request_id,cohort_id,review_id,invitation_token_hash,student_email,student_full_name,student_address,payment_option,price_phase,total_tuition_cents,payments_cents,base_agreement_version,base_agreement_hash,base_agreement_document,selected_agreement_document,selected_agreement_hash,prepared_at,expires_at)
 values((p_input->>'request_id')::uuid,c.id,r.id,p_input->>'invitation_token_hash',r.student_email,trim(p_input->>'student_full_name'),address,p_input->>'payment_option',phase,total,payments,c.agreement_version,c.agreement_hash,p_input->>'base_agreement_document',p_input->>'selected_agreement_document',p_input->>'selected_agreement_hash',prepared,expiry) returning * into d;
 return to_jsonb(d)||jsonb_build_object('draft_id',d.id);
end $$;

create function public.load_reiki_master_agreement_draft(p_input jsonb) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare d public.reiki_master_agreement_drafts%rowtype; c public.reiki_master_cohorts%rowtype;
begin
 select * into d from public.reiki_master_agreement_drafts where review_id=(p_input->>'review_id')::uuid
  and ((p_input ? 'agreement_draft_id' and id=(p_input->>'agreement_draft_id')::uuid) or (not(p_input ? 'agreement_draft_id') and request_id=(p_input->>'request_id')::uuid));
 if not found or d.invitation_token_hash is distinct from p_input->>'invitation_token_hash' then return null; end if;
 if (p_input ? 'agreement_draft_id' or p_input ? 'selected_agreement_hash') and d.selected_agreement_hash is distinct from p_input->>'selected_agreement_hash' then return null; end if;
 select * into c from public.reiki_master_cohorts where id=d.cohort_id;
 if not c.checkout_approved or clock_timestamp()>=c.enrollment_ends_exclusive or d.expires_at<=clock_timestamp() or d.accepted_hold_id is not null
  or d.base_agreement_version is distinct from c.agreement_version or d.base_agreement_hash is distinct from c.agreement_hash
  or d.price_phase is distinct from (case when clock_timestamp()<c.early_bird_ends_exclusive then 'early_bird' else 'regular' end)
  or d.total_tuition_cents is distinct from (case when d.payment_option='full' then case when d.price_phase='early_bird' then c.early_full_cents else c.regular_full_cents end else case when d.price_phase='early_bird' then c.early_plan_total_cents else c.regular_plan_total_cents end end)
  or not public.has_reiki_master_certificate_proof(d.review_id)
  or not exists(select 1 from public.reiki_master_enrollment_reviews where id=d.review_id and decision='approved' and student_email=d.student_email)
  or not exists(select 1 from public.reiki_master_invitations where review_id=d.review_id and token_hash=d.invitation_token_hash and revoked_at is null and expires_at>clock_timestamp()) then raise exception 'Prepared agreement expired or changed; prepare it again'; end if;
 return to_jsonb(d)||jsonb_build_object('draft_id',d.id);
end $$;

create function public.mark_reiki_master_agreement_pdf_requested(p_input jsonb) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare loaded jsonb; d public.reiki_master_agreement_drafts%rowtype;
begin
 if not(p_input ? 'agreement_draft_id') or not(p_input ? 'selected_agreement_hash') then raise exception 'Matching prepared PDF required'; end if;
 loaded:=public.load_reiki_master_agreement_draft(p_input);
 if loaded is null then raise exception 'Matching prepared PDF required'; end if;
 update public.reiki_master_agreement_drafts set pdf_requested_at=coalesce(pdf_requested_at,clock_timestamp()) where id=(loaded->>'id')::uuid returning * into d;
 return to_jsonb(d)||jsonb_build_object('draft_id',d.id);
end $$;

alter function public.create_reiki_master_checkout_hold(jsonb) rename to create_reiki_master_checkout_hold_legacy_008;
revoke all on function public.create_reiki_master_checkout_hold_legacy_008(jsonb) from public,anon,authenticated,service_role;
create function public.create_reiki_master_checkout_hold(p_input jsonb) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare d public.reiki_master_agreement_drafts%rowtype; h public.reiki_master_checkout_holds%rowtype; result jsonb; receipt jsonb;
begin
 perform 1 from public.reiki_master_cohorts where id=p_input->>'cohort_id' for update;
 select * into d from public.reiki_master_agreement_drafts where id=(p_input->>'agreement_draft_id')::uuid for update;
 if not found or d.review_id is distinct from (p_input->>'review_id')::uuid or d.cohort_id is distinct from p_input->>'cohort_id'
  or d.invitation_token_hash is distinct from p_input->>'invitation_token_hash' or d.selected_agreement_hash is distinct from p_input->>'selected_agreement_hash'
  or d.base_agreement_document is distinct from p_input->>'agreement_document' or d.base_agreement_hash is distinct from p_input->>'agreement_hash'
  or d.base_agreement_version is distinct from p_input->>'agreement_version' or d.student_full_name is distinct from trim(p_input->>'agreement_full_name')
  or d.student_address is distinct from p_input->'agreement_address' or d.payment_option is distinct from p_input->>'payment_option'
  or d.pdf_requested_at is null or p_input->'electronic_delivery_consent' is distinct from 'true'::jsonb or p_input->'agreement_pdf_access_confirmed' is distinct from 'true'::jsonb
  or encode(sha256(convert_to(d.selected_agreement_document,'UTF8')),'hex') is distinct from d.selected_agreement_hash then raise exception 'Matching prepared agreement, PDF access and explicit consent required'; end if;
 select * into h from public.reiki_master_checkout_holds where request_id=(p_input->>'request_id')::uuid;
 if found then
  if h.agreement_draft_id is distinct from d.id or h.selected_agreement_hash is distinct from d.selected_agreement_hash or d.accepted_hold_id is distinct from h.id
   or h.electronic_delivery_consent is null then raise exception 'Accepted agreement retry identity mismatch'; end if;
 else
  -- A fresh reservation must match today's server quote. An exact retry above
  -- instead preserves the accepted hold's quote through its finite expiry; the
  -- 008 helper checks the original acknowledged phase and total on that path.
  if d.price_phase is distinct from p_input->>'price_phase' or d.total_tuition_cents is distinct from (p_input->>'total_tuition_cents')::integer then raise exception 'Selected tuition changed; prepare the current agreement'; end if;
  if d.accepted_hold_id is not null or d.expires_at<=clock_timestamp() then raise exception 'Prepared agreement expired or already accepted'; end if;
  if public.load_reiki_master_agreement_draft(jsonb_build_object('agreement_draft_id',d.id,'review_id',d.review_id,'invitation_token_hash',d.invitation_token_hash,'selected_agreement_hash',d.selected_agreement_hash)) is null then raise exception 'Matching current prepared agreement required'; end if;
 end if;
 if exists(select 1 from unnest(array['tuition','payment_schedule','refunds','missed_payments','attendance_certification','bridge_requirements']) k where p_input->'acknowledgments'->k is distinct from 'true'::jsonb) then raise exception 'Every enrollment acknowledgment is required'; end if;
 result:=public.create_reiki_master_checkout_hold_legacy_008(p_input);
 select * into h from public.reiki_master_checkout_holds where id=(result->>'hold_id')::uuid;
 if h.agreement_draft_id is null then
  receipt:=jsonb_build_object('version',(d.selected_agreement_document::jsonb)#>>'{selectedEnrollment,electronicDelivery,version}','consentedAt',h.accepted_at,'consented',true,'pdfAccessConfirmed',true,'selectedAgreementHash',d.selected_agreement_hash,'acceptedAt',h.accepted_at,'pdfRequestedAt',d.pdf_requested_at,'electronicDelivery',(d.selected_agreement_document::jsonb)#>'{selectedEnrollment,electronicDelivery}');
  update public.reiki_master_checkout_holds set agreement_draft_id=d.id,selected_agreement_document=d.selected_agreement_document,selected_agreement_hash=d.selected_agreement_hash,electronic_delivery_consent=receipt where id=h.id returning * into h;
  update public.reiki_master_agreement_drafts set accepted_hold_id=h.id where id=d.id;
 end if;
 return to_jsonb(h)||jsonb_build_object('hold_id',h.id);
end $$;

create function public.guard_reiki_master_selected_hold() returns trigger
language plpgsql set search_path=public,pg_temp as $$
begin
 if old.agreement_draft_id is not null and (new.agreement_draft_id is distinct from old.agreement_draft_id or new.selected_agreement_document is distinct from old.selected_agreement_document
  or new.selected_agreement_hash is distinct from old.selected_agreement_hash or new.electronic_delivery_consent is distinct from old.electronic_delivery_consent
  or new.agreement_document is distinct from old.agreement_document or new.agreement_hash is distinct from old.agreement_hash or new.agreement_version is distinct from old.agreement_version
  or new.cohort_id is distinct from old.cohort_id or new.review_id is distinct from old.review_id or new.invitation_id is distinct from old.invitation_id or new.student_key is distinct from old.student_key or new.student_email is distinct from old.student_email or new.payment_option is distinct from old.payment_option or new.price_phase is distinct from old.price_phase or new.initial_paid_cents is distinct from old.initial_paid_cents
  or new.agreement_full_name is distinct from old.agreement_full_name or new.payments_cents is distinct from old.payments_cents or new.total_tuition_cents is distinct from old.total_tuition_cents or new.accepted_at is distinct from old.accepted_at) then raise exception 'Accepted selected agreement is immutable'; end if;
 return new;
end $$;
create trigger reiki_master_selected_hold_immutable before update on public.reiki_master_checkout_holds for each row execute function public.guard_reiki_master_selected_hold();

alter function public.finalize_reiki_master_checkout_hold(jsonb) rename to finalize_reiki_master_checkout_hold_legacy_002;
revoke all on function public.finalize_reiki_master_checkout_hold_legacy_002(jsonb) from public,anon,authenticated,service_role;
create function public.finalize_reiki_master_checkout_hold(p_input jsonb) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare h public.reiki_master_checkout_holds%rowtype;
begin
 perform 1 from public.reiki_master_cohorts c join public.reiki_master_checkout_holds x on x.cohort_id=c.id where x.id=(p_input->>'hold_id')::uuid for update of c;
 select * into h from public.reiki_master_checkout_holds where id=(p_input->>'hold_id')::uuid for update;
 if h.agreement_draft_id is not null and (h.selected_agreement_hash is distinct from p_input->>'selected_agreement_hash' or h.electronic_delivery_consent is null) then raise exception 'Verified payment does not match selected agreement'; end if;
 return public.finalize_reiki_master_checkout_hold_legacy_002(p_input);
end $$;

alter function public.claim_reiki_master_fulfillment(jsonb) rename to claim_reiki_master_fulfillment_legacy_008;
revoke all on function public.claim_reiki_master_fulfillment_legacy_008(jsonb) from public,anon,authenticated,service_role;
create function public.claim_reiki_master_fulfillment(p_input jsonb) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare h public.reiki_master_checkout_holds%rowtype; result jsonb;
begin
 select * into h from public.reiki_master_checkout_holds where enrollment_id=(p_input->>'enrollment_id')::uuid and status='confirmed';
 if found and p_input ? 'checkout_session_id' and h.checkout_session_id is distinct from p_input->>'checkout_session_id' then raise exception 'Confirmed reservation identity mismatch'; end if;
 result:=public.claim_reiki_master_fulfillment_legacy_008(p_input);
 if result->'claimed'='true'::jsonb then return result||jsonb_build_object('selected_agreement_document',h.selected_agreement_document,'selected_agreement_hash',h.selected_agreement_hash,'payments_cents',h.payments_cents,'total_tuition_cents',h.total_tuition_cents,'electronic_delivery_consent',h.electronic_delivery_consent); end if;
 return result;
end $$;

create table public.reiki_master_billing_schedule_evidence (
 enrollment_id uuid primary key references public.reiki_master_enrollments(id),
 checkout_session_id text not null unique,
 customer_id text not null check(customer_id ~ '^cus_[A-Za-z0-9_]+$'),
 subscription_id text not null unique check(subscription_id ~ '^sub_[A-Za-z0-9_]+$'),
 schedule_id text not null unique check(schedule_id ~ '^sub_sched_[A-Za-z0-9_]+$'),
 stripe_livemode boolean not null,
 initial_paid_at timestamptz not null,
 anchor_at timestamptz not null,
 schedule_document text not null check(length(schedule_document) between 20 and 100000),
 schedule_hash text not null check(schedule_hash ~ '^[a-f0-9]{64}$'),
 recorded_at timestamptz not null default clock_timestamp()
);
create function public.guard_reiki_master_billing_evidence() returns trigger language plpgsql as $$
begin raise exception 'Confirmed billing schedule evidence is immutable'; end $$;
create trigger reiki_master_billing_evidence_immutable before update or delete on public.reiki_master_billing_schedule_evidence for each row execute function public.guard_reiki_master_billing_evidence();

create function public.record_reiki_master_billing_schedule(p_input jsonb) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare e public.reiki_master_enrollments%rowtype; h public.reiki_master_checkout_holds%rowtype; a public.reiki_master_payment_plan_accounts%rowtype; evidence public.reiki_master_billing_schedule_evidence%rowtype;
 doc jsonb; entry jsonb; idx integer; count_payments integer; total integer:=0; phase_count integer:=0; phase_total integer:=0; previous_at timestamptz; last_end timestamptz; start_at timestamptz; end_at timestamptz; paid timestamptz; anchor timestamptz;
begin
 select * into e from public.reiki_master_enrollments where id=(p_input->>'enrollment_id')::uuid for update;
 if not found or e.payment_option='full' or e.checkout_session_id is distinct from p_input->>'checkout_session_id' or e.stripe_livemode is distinct from (p_input->>'stripe_livemode')::boolean then raise exception 'Confirmed matching installment enrollment required'; end if;
 select * into h from public.reiki_master_checkout_holds where enrollment_id=e.id and status='confirmed';
 select * into a from public.reiki_master_payment_plan_accounts where enrollment_id=e.id;
 if not found or a.customer_id is distinct from p_input->>'customer_id' or a.subscription_id is distinct from p_input->>'subscription_id' or a.stripe_livemode is distinct from e.stripe_livemode then raise exception 'Registered matching billing account required'; end if;
 if h.id is null then raise exception 'Confirmed retained payment schedule required'; end if;
 if encode(sha256(convert_to(p_input->>'schedule_document','UTF8')),'hex') is distinct from p_input->>'schedule_hash' then raise exception 'Billing schedule hash mismatch'; end if;
 doc:=(p_input->>'schedule_document')::jsonb;paid:=(p_input->>'initial_paid_at')::timestamptz;anchor:=(p_input->>'anchor_at')::timestamptz;count_payments:=jsonb_array_length(h.payments_cents);
 if doc->>'schemaVersion' is distinct from '1' or doc->>'checkoutSessionId' is distinct from e.checkout_session_id or doc->>'customerId' is distinct from a.customer_id
  or doc->>'subscriptionId' is distinct from a.subscription_id or doc->>'scheduleId' is distinct from p_input->>'schedule_id' or doc->'stripeLivemode' is distinct from to_jsonb(e.stripe_livemode)
  or (doc->>'initialPaidAt')::timestamptz is distinct from paid or (doc->>'anchorAt')::timestamptz is distinct from anchor or doc->>'timezone' is distinct from 'UTC'
  or paid is null or anchor is null or abs(extract(epoch from paid-e.confirmed_at))>60 or anchor>clock_timestamp()+interval '60 seconds'
  or (doc->>'totalTuitionCents')::integer is distinct from h.total_tuition_cents or doc->>'endBehavior' is distinct from 'cancel'
  or jsonb_array_length(doc->'scheduledPayments') is distinct from count_payments or coalesce(jsonb_array_length(doc->'phases'),0) not between 1 and 8 then raise exception 'Billing schedule identity or amounts mismatch'; end if;
 for idx in 0..count_payments-1 loop
  entry:=doc->'scheduledPayments'->idx;start_at:=(entry->>'scheduledAt')::timestamptz;
  if (entry->>'number')::integer is distinct from idx+1 or (entry->>'amountCents')::integer is distinct from (h.payments_cents->>idx)::integer or start_at is null
   or (idx=0 and start_at is distinct from anchor) or (idx>0 and start_at<=previous_at) then raise exception 'Billing payments do not match retained tuition'; end if;
  previous_at:=start_at;total:=total+(entry->>'amountCents')::integer;
 end loop;
 if total<>h.total_tuition_cents then raise exception 'Billing total does not match retained tuition'; end if;
 for entry in select value from jsonb_array_elements(doc->'phases') loop
  start_at:=(entry->>'startAt')::timestamptz;end_at:=(entry->>'endAt')::timestamptz;
  if start_at is null or end_at is null or end_at<=start_at or (phase_count=0 and start_at is distinct from anchor) or (phase_count>0 and start_at is distinct from last_end)
   or (entry->>'installmentCount')::integer not between 1 and count_payments or (entry->>'amountCents')::integer<=0 then raise exception 'Verified billing phases required'; end if;
  for idx in phase_count..phase_count+(entry->>'installmentCount')::integer-1 loop
   if (h.payments_cents->>idx)::integer is distinct from (entry->>'amountCents')::integer
    or (doc#>>array['scheduledPayments',idx::text,'scheduledAt'])::timestamptz<start_at
    or (doc#>>array['scheduledPayments',idx::text,'scheduledAt'])::timestamptz>=end_at then raise exception 'Billing phases do not match retained payments'; end if;
  end loop;
  phase_count:=phase_count+(entry->>'installmentCount')::integer;phase_total:=phase_total+(entry->>'installmentCount')::integer*(entry->>'amountCents')::integer;last_end:=end_at;
 end loop;
 if phase_count<>count_payments or phase_total<>total or (doc->>'endAt')::timestamptz is distinct from last_end or last_end<=previous_at then raise exception 'Billing end and phases do not match retained tuition'; end if;
 select * into evidence from public.reiki_master_billing_schedule_evidence where enrollment_id=e.id;
 if found then
  if evidence.checkout_session_id is distinct from e.checkout_session_id or evidence.customer_id is distinct from a.customer_id or evidence.subscription_id is distinct from a.subscription_id or evidence.schedule_id is distinct from p_input->>'schedule_id' or evidence.stripe_livemode is distinct from e.stripe_livemode then raise exception 'Billing evidence retry identity mismatch'; end if;
  return to_jsonb(evidence);
 end if;
 insert into public.reiki_master_billing_schedule_evidence(enrollment_id,checkout_session_id,customer_id,subscription_id,schedule_id,stripe_livemode,initial_paid_at,anchor_at,schedule_document,schedule_hash)
 values(e.id,e.checkout_session_id,a.customer_id,a.subscription_id,p_input->>'schedule_id',e.stripe_livemode,paid,anchor,p_input->>'schedule_document',p_input->>'schedule_hash') returning * into evidence;
 return to_jsonb(evidence);
end $$;
create function public.load_reiki_master_billing_schedule(p_input jsonb) returns jsonb
language sql security definer set search_path=public,pg_temp as $$
 select to_jsonb(s) from public.reiki_master_billing_schedule_evidence s join public.reiki_master_enrollments e on e.id=s.enrollment_id
 where e.id=(p_input->>'enrollment_id')::uuid and e.student_email=lower(trim(p_input->>'student_email'))
$$;

alter table public.reiki_master_agreement_drafts enable row level security;
alter table public.reiki_master_billing_schedule_evidence enable row level security;
revoke all on public.reiki_master_agreement_drafts,public.reiki_master_billing_schedule_evidence from public,anon,authenticated,service_role;
grant select on public.reiki_master_agreement_drafts,public.reiki_master_billing_schedule_evidence to service_role;
revoke all on function public.guard_reiki_master_agreement_draft(),public.guard_reiki_master_selected_hold(),public.guard_reiki_master_billing_evidence(),
 public.prepare_reiki_master_agreement_draft(jsonb),public.load_reiki_master_agreement_draft(jsonb),public.mark_reiki_master_agreement_pdf_requested(jsonb),public.create_reiki_master_checkout_hold(jsonb),public.finalize_reiki_master_checkout_hold(jsonb),public.claim_reiki_master_fulfillment(jsonb),public.record_reiki_master_billing_schedule(jsonb),public.load_reiki_master_billing_schedule(jsonb) from public,anon,authenticated;
grant execute on function public.prepare_reiki_master_agreement_draft(jsonb),public.load_reiki_master_agreement_draft(jsonb),public.mark_reiki_master_agreement_pdf_requested(jsonb),public.create_reiki_master_checkout_hold(jsonb),public.finalize_reiki_master_checkout_hold(jsonb),public.claim_reiki_master_fulfillment(jsonb),public.record_reiki_master_billing_schedule(jsonb),public.load_reiki_master_billing_schedule(jsonb) to service_role;
commit;
