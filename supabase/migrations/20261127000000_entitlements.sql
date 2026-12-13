-- Guide purchases (founder, 29 Nov 2026: per-guide purchases; replaces the 27 Nov Pro unlock before this was ever applied).
-- Records verified store purchases and manual grants, so an owner keeps access on every device.
-- NOT applied anywhere yet: run it in the staging project first.
--
-- Rules enforced HERE, not in the app:
--   * Customers can read only their own purchases and grants. They can never write them.
--   * Only server functions (service role, which bypasses RLS) record purchases, apply refunds and add grants.
--   * One store purchase token = one row, so a purchase can never be owned by two accounts.

create table if not exists public.purchases (
  id               bigint generated always as identity primary key,
  -- Null once the customer deletes their account: the record is kept (accounting, fraud prevention) but no longer tied to anyone.
  user_id          uuid references auth.users (id) on delete set null,
  account_deleted_at timestamptz,
  store            text not null check (store in ('google_play', 'test')),
  purchase_token   text not null,
  store_product_id text not null,
  product_id       text not null,
  order_id         text,
  state            text not null check (state in ('pending', 'purchased', 'canceled', 'refunded', 'revoked')),
  acknowledged     boolean not null default false,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint purchases_token_unique unique (store, purchase_token)
);
create index if not exists purchases_user_idx on public.purchases (user_id);
create index if not exists purchases_unacknowledged_idx on public.purchases (state) where state = 'purchased' and not acknowledged;

create table if not exists public.grants (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references auth.users (id) on delete cascade,
  grant_key   text not null check (grant_key ~ '^(guide|map):[a-z0-9-]+$'),
  granted_by  uuid not null references auth.users (id),
  reason      text not null check (length(trim(reason)) > 0),
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);
create index if not exists grants_user_idx on public.grants (user_id) where active;

create table if not exists public.audit_log (
  id      bigint generated always as identity primary key,
  at      timestamptz not null default now(),
  actor   text not null,
  action  text not null,
  target  text not null,
  detail  text
);
create index if not exists audit_log_at_idx on public.audit_log (at desc);

alter table public.purchases enable row level security;
alter table public.grants    enable row level security;
alter table public.audit_log enable row level security;

revoke all on public.purchases, public.grants, public.audit_log from anon, authenticated;
grant select on public.purchases, public.grants to authenticated;

create policy "read own purchases" on public.purchases for select to authenticated using (auth.uid() = user_id);
create policy "read own grants"    on public.grants    for select to authenticated using (auth.uid() = user_id);
-- audit_log: no policies, so only the service role can read or write it.

-- Purchase records are kept when an account is deleted (accounting and fraud prevention; the retention period goes on the
-- Privacy page before launch). Deleting the auth user (netlify/functions/account-delete.mts) sets user_id to null through the
-- foreign key above, and this trigger stamps when that happened. Grants, progress, profile and Discord link cascade away.
create or replace function public.stamp_account_deleted() returns trigger language plpgsql as $$
begin
  if old.user_id is not null and new.user_id is null then new.account_deleted_at := now(); end if;
  return new;
end $$;
create trigger purchases_account_deleted before update of user_id on public.purchases
  for each row execute function public.stamp_account_deleted();
