-- TEST ONLY. This is not a production migration or a schema repair script.
-- Use only a newly created, empty, separately verified hosted Supabase project.
-- Confirm the selected project's URL outside SQL before setting these values:
--   set reiki_master_test.confirmation = 'fresh-isolated-test-only';
--   set reiki_master_test.expected_project_ref = '<isolated 20-character ref>';
-- The session ref is an operator assertion, not independent project identity.
-- This script intentionally fails rather than overwrite any existing data.
-- Columns/defaults follow the read-only 2026-12-14 OpenAPI schema snapshot.
-- Production constraints, indexes, policies and triggers were not exported.

begin;

do $test_preconditions$
declare
  expected_ref text := current_setting('reiki_master_test.expected_project_ref', true);
begin
  if current_setting('reiki_master_test.confirmation', true) is distinct from 'fresh-isolated-test-only'
    or expected_ref is null or expected_ref !~ '^[a-z0-9]{20}$'
    or expected_ref = 'gsdnogcziofykbwqteli' then
    raise exception 'Explicit fresh isolated test-project confirmation is required';
  end if;
  if to_regnamespace('reiki_master_test_support') is not null
    or exists (select 1 from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE') then
    raise exception 'Test bootstrap requires an empty application schema; existing tables are never replaced';
  end if;
  if to_regclass('auth.users') is null or to_regclass('storage.buckets') is null or to_regclass('storage.objects') is null
    or to_regprocedure('auth.uid()') is null or to_regprocedure('auth.jwt()') is null
    or not exists (select 1 from pg_roles where rolname = 'anon')
    or not exists (select 1 from pg_roles where rolname = 'authenticated')
    or not exists (select 1 from pg_roles where rolname = 'service_role') then
    raise exception 'An initialized isolated Supabase Auth and Storage project is required';
  end if;
  if exists (select 1 from auth.users) or exists (select 1 from storage.buckets) or exists (select 1 from storage.objects) then
    raise exception 'Test bootstrap requires no existing users, buckets or stored objects';
  end if;
end
$test_preconditions$;

create schema reiki_master_test_support;
revoke all on schema reiki_master_test_support from public, anon, authenticated, service_role;

create table reiki_master_test_support.environment (
  singleton boolean primary key default true check (singleton),
  project_ref text not null check (project_ref ~ '^[a-z0-9]{20}$' and project_ref <> 'gsdnogcziofykbwqteli'),
  origin text not null check (origin = 'http://localhost:3047'),
  synthetic_only boolean not null default true check (synthetic_only),
  created_at timestamptz not null default now()
);
insert into reiki_master_test_support.environment (project_ref, origin)
values (current_setting('reiki_master_test.expected_project_ref'), 'http://localhost:3047');
alter table reiki_master_test_support.environment enable row level security;
alter table reiki_master_test_support.environment force row level security;
revoke all on reiki_master_test_support.environment from public, anon, authenticated, service_role;

create table public.member_access (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  offer_slug text not null,
  access_status text not null default 'active',
  stripe_customer_id text,
  stripe_subscription_id text,
  stripe_checkout_session_id text,
  created_at timestamptz not null default now()
);

create table public.contact_inquiries (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null,
  phone text,
  inquiry_type text not null default 'general',
  message text not null,
  source text not null default 'website',
  status text not null default 'new',
  created_at timestamptz not null default now()
);

alter table public.member_access enable row level security;
alter table public.member_access force row level security;
alter table public.contact_inquiries enable row level security;
alter table public.contact_inquiries force row level security;
revoke all on public.member_access, public.contact_inquiries from public, anon, authenticated;
grant usage on schema public to authenticated, service_role;
grant select on public.member_access to authenticated;
grant select, insert, update, delete on public.member_access, public.contact_inquiries to service_role;

create policy reiki_master_test_own_member_access
  on public.member_access for select to authenticated
  using (
    (select auth.uid()) is not null
    and lower(trim(email)) = lower(trim((select auth.jwt() ->> 'email')))
  );

-- No browser role can insert/update/delete access or read/write inquiries.
-- Supabase's existing service_role bypasses RLS for the trusted server only.
-- This bootstrap creates no users, messages, access grants or launch approvals.
notify pgrst, 'reload schema';
commit;
