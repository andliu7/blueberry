-- Staff roles come only from the address a person really signed in with.
--
-- Applied to the live project 29 Dec 2026, after the owner's yes.
--
-- The hole this closes: both functions fell back to the `email` a user typed in
-- their own account details when the account had no address. Anyone can edit
-- those details. In a cancelled test on 28 Dec 2026, a made-up account with no
-- email claimed a staff address and was made owner. It cannot be reached while
-- only Google and email sign-in are on, because both always supply an address.
-- Turning on guest (anonymous) or phone sign-in would open it.

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  addr     text := lower(trim(coalesce(new.email, '')));
  assigned text;
begin
  select r.role into assigned
  from public.staff_roster r
  where addr <> '' and lower(r.email) = addr;

  insert into public.profiles (id, email, full_name, institution, role)
  values (
    new.id,
    nullif(addr, ''),
    new.raw_user_meta_data ->> 'full_name',
    new.raw_user_meta_data ->> 'institution',
    coalesce(assigned, 'student')
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

create or replace function public.ensure_profile()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid   uuid := (select auth.uid());
  addr  text;
  meta  jsonb;
  found text;
begin
  if uid is null then
    return 'student';
  end if;

  select lower(trim(coalesce(u.email, ''))), u.raw_user_meta_data
    into addr, meta
  from auth.users u
  where u.id = uid;

  select r.role into found
  from public.staff_roster r
  where addr <> '' and lower(r.email) = addr;

  insert into public.profiles (id, email, full_name, institution, role)
  values (
    uid,
    nullif(addr, ''),
    coalesce(meta ->> 'full_name', meta ->> 'name'),
    meta ->> 'institution',
    coalesce(found, 'student')
  )
  on conflict (id) do update
    set role = coalesce(found, public.profiles.role),
        email = coalesce(public.profiles.email, excluded.email),
        updated_at = now();

  return coalesce(found, (select role from public.profiles where id = uid));
end;
$$;

-- Only staff may read the staff list. The site never reads this table itself;
-- the functions above read it as their owner, so sign-in is unaffected.
drop policy if exists staff_roster_select on public.staff_roster;
create policy staff_roster_select_staff on public.staff_roster
  for select to authenticated
  using ((select public.is_staff()));

-- Trigger functions are never called by hand, so nobody needs the right to.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.sync_roster_to_profiles() from public, anon, authenticated;
revoke execute on function public.ensure_profile() from public, anon;

-- Emptying a table ignores row rules. The site's own API cannot send it, but no visitor should hold the right.
revoke truncate on public.billing_customers, public.course_dates, public.course_overrides, public.entitlements,
  public.mechanism_attempts, public.profiles, public.staff_roster, public.user_cards, public.user_decks
  from anon, authenticated;
