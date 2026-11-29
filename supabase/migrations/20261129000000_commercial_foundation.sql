-- Commercial foundation (founder, 29 Nov 2026). NOT applied anywhere yet: staging project first (Milestone 3).
-- Guide content stays in Git; the database holds people, money and records of what was published.
-- Rules enforced here: customers read only their own rows; roles, purchases and grants are written only by server
-- functions (service role); store prices are never stored (the store shows the local price).

-- Customer profile. Email lives in Supabase Auth only. Role changes only through the service role.
create table if not exists public.profiles (
  user_id      uuid primary key references auth.users (id) on delete cascade,
  display_name text check (display_name is null or length(display_name) <= 60),
  role         text not null default 'customer' check (role in ('customer', 'moderator', 'admin')),
  created_at   timestamptz not null default now()
);

-- Catalog mirror of content/games/<id>/game.json, written at deploy. Release status is separate from ownership.
create table if not exists public.guides (
  id               text primary key check (id ~ '^[a-z0-9-]+$'),
  title            text not null,
  release_status   text not null check (release_status in ('coming-soon', 'preview', 'available', 'archived')),
  content_revision text not null,
  updated_at       timestamptz not null default now()
);

-- Mirror of content/products.json. Permanent ids (guide_unlock_NNN); reserved ids have no guide and can't be sold.
create table if not exists public.guide_products (
  product_id       text primary key check (product_id ~ '^guide_unlock_[0-9]{3}$'),
  guide_id         text references public.guides (id),
  grant_key        text check (grant_key ~ '^(guide|map):[a-z0-9-]+$'),
  status           text not null check (status in ('active', 'reserved', 'retired')),
  google_play_id   text unique,
  check (status <> 'active' or (guide_id is not null and grant_key is not null))
);

-- What was published when (content stays in Git; rollback = redeploy the recorded commit).
create table if not exists public.content_revisions (
  id           bigint generated always as identity primary key,
  guide_id     text not null references public.guides (id),
  revision     text not null,
  git_commit   text not null check (git_commit ~ '^[0-9a-f]{7,40}$'),
  published_at timestamptz not null default now(),
  notes        text
);
create index if not exists content_revisions_guide_idx on public.content_revisions (guide_id, published_at desc);

-- Optional Discord link (docs/DISCORD_INTEGRATION.md). Not used until the founder approves the integration.
create table if not exists public.discord_links (
  user_id     uuid primary key references auth.users (id) on delete cascade,
  discord_id  text not null unique check (discord_id ~ '^[0-9]{17,20}$'),
  username    text not null,
  linked_at   timestamptz not null default now(),
  last_synced timestamptz
);

-- Ownership per customer and grant, derived from verified purchases and active grants (the server's question).
create or replace view public.entitlements with (security_invoker = true) as
  select g.user_id, g.grant_key, 'owned'::text as status, 'grant'::text as via
    from public.grants g where g.active
  union all
  select p.user_id, gp.grant_key,
         case when p.state = 'purchased' then 'owned' when p.state = 'pending' then 'pending'
              when p.state in ('refunded', 'revoked') then 'revoked' else 'none' end,
         'purchase'
    from public.purchases p join public.guide_products gp on gp.product_id = p.product_id;

-- Aggregated analytics (founder brief §16): counts per day, no personal data, no device ids.
create table if not exists public.events_daily (
  day      date not null,
  name     text not null check (name ~ '^[a-z][a-z0-9_.]{2,40}$'),
  guide_id text,
  count    integer not null default 0 check (count >= 0),
  primary key (day, name, guide_id)
);

alter table public.profiles          enable row level security;
alter table public.guides            enable row level security;
alter table public.guide_products    enable row level security;
alter table public.content_revisions enable row level security;
alter table public.discord_links     enable row level security;
alter table public.events_daily      enable row level security;

revoke all on public.profiles, public.guides, public.guide_products, public.content_revisions, public.discord_links, public.events_daily from anon, authenticated;
grant select on public.guides, public.guide_products to anon, authenticated;
grant select on public.profiles, public.discord_links to authenticated;
grant update (display_name) on public.profiles to authenticated;
grant select on public.entitlements to authenticated;

create policy "catalog is public"        on public.guides         for select using (true);
create policy "products are public"      on public.guide_products for select using (true);
create policy "read own profile"         on public.profiles       for select to authenticated using (auth.uid() = user_id);
create policy "rename own profile"       on public.profiles       for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "read own discord link"    on public.discord_links  for select to authenticated using (auth.uid() = user_id);
-- content_revisions and events_daily: no customer policies; server functions and admin tools only.
