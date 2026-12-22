-- ============================================================
-- ADMIN LEARNER NAMES (owner, 18 Dec 2026: privacy)
--
-- WRITTEN, NOT APPLIED. Apply with the owner's go-ahead. Until it is live the
-- Activity page (src/game/admin/AdminActivity.tsx) falls back to its old direct
-- read of profiles, so nothing breaks in the meantime.
--
-- Why: the Activity page used to select full_name and email for every account.
-- Any admin's browser therefore received every learner's real name and email,
-- even though the page only ever shows "Andrew L.". This function decides on the
-- server what each kind of staff member is sent:
--
--   owner         the real full name, the email and the display name
--   admin (TA)    "First L." (first name, last initial) and the display name.
--                 No email, no full surname.
--   anyone else   nothing (an empty list)
--
-- The role is read on the server from profiles.role (current_user_role(), the
-- same function every staff policy uses), never from anything the browser sends.
--
-- The column names match the old select (id, full_name, email, display_name) so
-- the page code does not change shape: for an admin, full_name already holds the
-- shortened form and email is null.
--
-- Open, for the owner: the older policy "profiles_select_staff" in
-- 20260815064800_grants_and_roles.sql still lets any staff account read whole
-- profiles rows directly. Removing that read needs the office-hours and stats
-- pages moved onto functions like this one first, so it is left as it is here.
-- ============================================================

-- "Andrew Liu" -> "Andrew L.", "Andrew" -> "Andrew". With no name, the part of
-- the email before the @ is read the same way, so the address is never sent.
-- Same steps as shortName() in src/game/admin/adminNames.ts.
create or replace function public.short_learner_name(full_name text, email text)
returns text
language sql
immutable
set search_path = ''
as $$
  with words as (
    select array(
      select w
      from regexp_split_to_table(
        case
          when btrim(coalesce(full_name, '')) <> '' then btrim(full_name)
          else btrim(split_part(coalesce(email, ''), '@', 1))
        end,
        case when btrim(coalesce(full_name, '')) <> '' then '\s+' else '[._+\s-]+' end
      ) with ordinality as t(w, n)
      where w ~ '[[:alpha:]]'
      order by n
    ) as a
  )
  select case
    when cardinality(a) = 0 then null
    when cardinality(a) = 1 then upper(left(a[1], 1)) || substr(a[1], 2)
    else upper(left(a[1], 1)) || substr(a[1], 2) || ' ' || upper(left(a[cardinality(a)], 1)) || '.'
  end
  from words;
$$;

create or replace function public.admin_learner_names()
returns table (id uuid, full_name text, email text, display_name text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  who text := public.current_user_role();
begin
  if who = 'owner' then
    return query
      select p.id, p.full_name, p.email, p.display_name
      from public.profiles p
      order by p.full_name nulls last;
  elsif who = 'admin' then
    return query
      select p.id, public.short_learner_name(p.full_name, p.email), null::text, p.display_name
      from public.profiles p
      order by 2 nulls last;
  end if;
  -- Students and signed-out callers get an empty list.
  return;
end;
$$;

revoke all on function public.admin_learner_names() from public, anon;
grant execute on function public.admin_learner_names() to authenticated;
