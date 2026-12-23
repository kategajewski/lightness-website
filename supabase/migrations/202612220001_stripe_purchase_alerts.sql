-- Only successful owner mail deliveries are retained. No buyer or card details.
begin;
create table public.stripe_purchase_alerts (
  charge_id text primary key check (charge_id ~ '^(ch|py)_[A-Za-z0-9_]+$'),
  accepted_at timestamptz not null default now()
);
alter table public.stripe_purchase_alerts enable row level security;
revoke all on public.stripe_purchase_alerts from public, anon, authenticated, service_role;
grant select, insert on public.stripe_purchase_alerts to service_role;
commit;
