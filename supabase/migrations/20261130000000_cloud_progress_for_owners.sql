-- Cloud-saved progress is part of the paid guide (founder, 29 Nov 2026). Enforced HERE, not in the browser:
-- a signed-in customer can save progress to their account only while they own at least one guide (a verified purchase or an
-- active grant). They can always read and delete their own saved progress, including after a refund (their data, their right).
-- Run after 20261124000000_progress.sql, 20261127000000_entitlements.sql and 20261129000000_commercial_foundation.sql.
-- NOT applied anywhere yet: staging project first.

create or replace function public.owns_any_guide() returns boolean
  language sql stable security invoker set search_path = public as $$
  select exists (select 1 from public.entitlements e where e.user_id = auth.uid() and e.status = 'owned' and e.grant_key like 'guide:%');
$$;

drop policy if exists "insert own progress" on public.progress;
drop policy if exists "update own progress" on public.progress;

create policy "insert own progress (owners)" on public.progress for insert to authenticated
  with check (auth.uid() = user_id and public.owns_any_guide());
create policy "update own progress (owners)" on public.progress for update to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id and public.owns_any_guide());
-- "read own progress" and "delete own progress" from the first migration stay as they are.

-- Every new account gets a profile row (role customer). Roles change only through the service role (admin tools).
create or replace function public.create_profile() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (user_id) values (new.id) on conflict do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.create_profile();
