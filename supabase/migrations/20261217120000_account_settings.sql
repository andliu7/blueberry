-- ============================================================
-- ACCOUNT SETTINGS (owner, 17 Dec 2026)
--
-- WRITTEN, NOT APPLIED. Apply with the owner's go-ahead; the site degrades
-- gracefully until it is live (src/lib/accountSettings.ts falls back to the
-- columns that already exist and keeps the picture on the device).
--
-- What it adds:
--   1. profiles: display_name, avatar_url, pre_health_track, major
--   2. the display-name rule, checked by the server on every write:
--        2 to 24 characters, letters/numbers/space . ' _ - only,
--        no vulgar words or slurs (a table the owner extends without a deploy),
--        no reserved names (Blueberry, admin, staff ...),
--        no copy of a staff member's name (impersonation),
--        at most 3 changes in any 30 days.
--      src/lib/displayNameRules.ts mirrors the first three for instant feedback;
--      this file is the rule.
--   3. an `avatars` storage bucket: public read, each user writes only their own
--      folder, 1 MB, images only
--   4. `public_profiles`: the only face of a student that other students see.
--
-- PRIVACY RULE (owner): classmates see display names and pictures, never the
-- real full name. Teachers see the real full name only of students in their own
-- class. There is no classes table yet; profiles_select_own already hides
-- full_name from everyone but its owner (and staff through existing staff
-- reads). The classrooms design (documentation/designs/classrooms.md, section 5,
-- Alternative C) never widens profiles, not even with a teacher policy: a
-- teacher reads a student's real name only through the class_roster() function,
-- which checks that the caller teaches a class the student is in and returns
-- that class's roster alone.
-- ============================================================


-- ------------------------------------------------------------
-- 1. Columns
-- ------------------------------------------------------------

alter table public.profiles
  add column if not exists display_name      text,
  add column if not exists avatar_url        text,
  add column if not exists pre_health_track  text,
  add column if not exists major             text;

-- A track is one of a short list, or nothing.
alter table public.profiles drop constraint if exists profiles_pre_health_track_check;
alter table public.profiles add constraint profiles_pre_health_track_check
  check (pre_health_track is null or pre_health_track in (
    'pre-med', 'pre-dental', 'pre-pharmacy', 'pre-pa', 'pre-vet',
    'pre-nursing', 'pre-optometry', 'other', 'none'
  ));

alter table public.profiles drop constraint if exists profiles_major_length;
alter table public.profiles add constraint profiles_major_length
  check (major is null or char_length(major) <= 80);

-- The picture must live in our own bucket, under the owner's own folder. Stops a
-- student pointing their avatar at an arbitrary tracking URL.
alter table public.profiles drop constraint if exists profiles_avatar_url_ours;
alter table public.profiles add constraint profiles_avatar_url_ours
  check (avatar_url is null or avatar_url ~ ('/storage/v1/object/public/avatars/' || id::text || '/'));

-- The columns a student may write. role stays out (20260815181500_role_hardening).
grant update (full_name, institution, display_name, avatar_url, pre_health_track, major)
  on public.profiles to authenticated;


-- ------------------------------------------------------------
-- 2. The display-name rule
-- ------------------------------------------------------------

-- Words a display name may not contain. `whole_word` true matches only a whole
-- word, for words that sit inside ordinary names (Hancock, Essex, Nazir).
-- The owner adds slurs and anything else here; RLS on with no policies, so only
-- the table owner and the trigger (security definer) read it.
create table if not exists public.display_name_blocked_terms (
  term        text primary key check (term ~ '^[a-z]+$'),
  whole_word  boolean not null default false,
  reason      text not null default 'blocked' check (reason in ('blocked', 'reserved'))
);
alter table public.display_name_blocked_terms enable row level security;

insert into public.display_name_blocked_terms (term, whole_word, reason) values
  -- reserved: reads as Blueberry or as authority
  ('blueberry', false, 'reserved'), ('admin', false, 'reserved'), ('moderator', false, 'reserved'),
  ('official', false, 'reserved'), ('helpdesk', false, 'reserved'),
  ('bloom', true, 'reserved'), ('staff', true, 'reserved'), ('owner', true, 'reserved'),
  ('system', true, 'reserved'), ('support', true, 'reserved'), ('mod', true, 'reserved'),
  ('mods', true, 'reserved'), ('instructor', true, 'reserved'), ('professor', true, 'reserved'),
  ('teacher', true, 'reserved'), ('ta', true, 'reserved'),
  -- vulgar: a starter list matching src/lib/displayNameRules.ts
  ('fuck', false, 'blocked'), ('bitch', false, 'blocked'), ('whore', false, 'blocked'),
  ('slut', false, 'blocked'), ('porn', false, 'blocked'), ('hitler', false, 'blocked'),
  ('asshole', false, 'blocked'), ('pussy', false, 'blocked'),
  ('shit', true, 'blocked'), ('cunt', true, 'blocked'), ('dick', true, 'blocked'),
  ('cock', true, 'blocked'), ('sex', true, 'blocked'), ('penis', true, 'blocked'),
  ('vagina', true, 'blocked'), ('bastard', true, 'blocked'), ('nazi', true, 'blocked'),
  -- slurs: matched anywhere. OWNER: extend this list with a maintained source
  -- (for example LDNOOBW) by inserting rows; no deploy needed.
  ('nigger', false, 'blocked'), ('nigga', false, 'blocked'), ('faggot', false, 'blocked'),
  ('retard', false, 'blocked'), ('tranny', false, 'blocked'), ('chink', false, 'blocked'),
  ('spic', true, 'blocked'), ('kike', true, 'blocked'), ('dyke', true, 'blocked')
on conflict (term) do nothing;

-- unaccent lives in `extensions` on Supabase. Harmless if already there.
create extension if not exists unaccent with schema extensions;

-- The folded form: lower case, accents off, digit and symbol swaps undone,
-- letters only. Same steps as foldName() in src/lib/displayNameRules.ts.
create or replace function public.fold_display_name(raw text)
returns text
language sql
immutable
set search_path = ''
as $$
  select regexp_replace(
    translate(lower(extensions.unaccent(coalesce(raw, ''))), '013457@$!', 'oieastasi'),
    '[^a-z]', '', 'g'
  );
$$;

-- Who changed their display name when. One row per change, kept 60 days.
create table if not exists public.display_name_changes (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references auth.users (id) on delete cascade,
  changed_at  timestamptz not null default now()
);
create index if not exists display_name_changes_user_time
  on public.display_name_changes (user_id, changed_at desc);
alter table public.display_name_changes enable row level security;

-- A student may read their own history, so the page can say "2 of 3 left".
drop policy if exists "display_name_changes_select_own" on public.display_name_changes;
create policy "display_name_changes_select_own"
  on public.display_name_changes for select
  to authenticated
  using ((select auth.uid()) = user_id);
grant select on public.display_name_changes to authenticated;

-- The check. Raises with a message starting "display_name:" that the client maps
-- to a sentence (displayNameServerError in src/lib/displayNameRules.ts).
create or replace function public.enforce_display_name()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  cleaned text;
  folded  text;
  folded_l text;
  words   text[];
  hit     record;
  recent  int;
begin
  if new.display_name is not distinct from old.display_name then
    return new;
  end if;

  -- Clearing the name is always allowed and does not count as a change.
  if new.display_name is null or btrim(new.display_name) = '' then
    new.display_name := null;
    return new;
  end if;

  cleaned := btrim(regexp_replace(new.display_name, '\s+', ' ', 'g'));
  new.display_name := cleaned;

  if char_length(cleaned) < 2 or char_length(cleaned) > 24
     or cleaned !~ '^[[:alnum:] .''_-]+$'
     or cleaned !~ '[[:alpha:]]' then
    raise exception 'display_name: format' using errcode = 'check_violation';
  end if;

  -- A "1" stands in for i and for l about equally, so fold both ways.
  folded := public.fold_display_name(cleaned);
  folded_l := public.fold_display_name(replace(cleaned, '1', 'l'));
  words := array(
    select public.fold_display_name(w)
    from regexp_split_to_table(cleaned, '[\s._''-]+') as w
    where w <> ''
    union all
    select public.fold_display_name(replace(w, '1', 'l'))
    from regexp_split_to_table(cleaned, '[\s._''-]+') as w
    where w <> ''
  );

  for hit in
    select t.term, t.reason from public.display_name_blocked_terms t
    where (not t.whole_word and (position(t.term in folded) > 0 or position(t.term in folded_l) > 0))
       or (t.whole_word and t.term = any (words))
    order by t.reason desc  -- 'reserved' before 'blocked'
    limit 1
  loop
    raise exception 'display_name: %', hit.reason using errcode = 'check_violation';
  end loop;

  -- Impersonation: the same folded name as any staff member's real or display
  -- name. Staff themselves may use their own.
  if exists (
    select 1 from public.profiles s
    where s.id <> new.id
      and s.role in ('admin', 'owner')
      and (public.fold_display_name(s.full_name) = folded
           or public.fold_display_name(s.display_name) = folded)
  ) then
    raise exception 'display_name: impersonation' using errcode = 'check_violation';
  end if;

  -- Three changes in any 30 days. Setting a first name (old was null) counts too,
  -- so a new account has two more after it.
  select count(*) into recent
  from public.display_name_changes c
  where c.user_id = new.id and c.changed_at > now() - interval '30 days';
  if recent >= 3 then
    raise exception 'display_name: limit' using errcode = 'check_violation';
  end if;

  insert into public.display_name_changes (user_id) values (new.id);
  delete from public.display_name_changes
  where user_id = new.id and changed_at < now() - interval '60 days';

  return new;
end;
$$;

drop trigger if exists profiles_enforce_display_name on public.profiles;
create trigger profiles_enforce_display_name
  before update of display_name on public.profiles
  for each row execute function public.enforce_display_name();


-- ------------------------------------------------------------
-- 3. Profile pictures
-- ------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'avatars',
  'avatars',
  -- Public read: a classmate's picture shows on shared surfaces without a
  -- signed URL round trip. The path is a random user id, not a name.
  true,
  -- 1 MB. The page downscales to 256 px WebP first, which is a few KB.
  1048576,
  array['image/webp', 'image/png', 'image/jpeg']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "avatars_read_all" on storage.objects;
create policy "avatars_read_all"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'avatars');

-- Each user writes only inside the folder named by their own id.
drop policy if exists "avatars_insert_own" on storage.objects;
create policy "avatars_insert_own"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "avatars_update_own" on storage.objects;
create policy "avatars_update_own"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "avatars_delete_own" on storage.objects;
create policy "avatars_delete_own"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);


-- ------------------------------------------------------------
-- 4. What other students see
-- ------------------------------------------------------------
--
-- A view that owns its rows (security definer semantics, the default for a view)
-- and exposes only the display name and picture. Never full_name, email or
-- institution. Anything that shows one student to another reads this.

create or replace view public.public_profiles as
  select p.id, p.display_name, p.avatar_url
  from public.profiles p;

revoke all on public.public_profiles from anon, authenticated;
grant select on public.public_profiles to authenticated;
