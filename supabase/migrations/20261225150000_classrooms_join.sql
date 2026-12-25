-- ============================================================
-- CLASSROOMS: MAKE A CLASS, JOIN IT WITH A CODE (owner, 25 Dec 2026)
--
-- WRITTEN, NOT APPLIED. Apply with the owner's go-ahead. Until it is live the
-- app says "Classrooms are not open yet" (src/game/classes/client.ts).
--
-- Cut from Parts 0 and 1 of documentation/designs/classrooms.draft.sql, and
-- only what joining needs. Assignments, chat, role changes, handing a class
-- over and archiving are later files.
--
-- APPLY THIS FIRST (checked against the live project on 25 Dec 2026):
--   20261217120000_account_settings.sql   NOT LIVE. profiles.display_name and
--                                         avatar_url, read by three functions here
-- Already live:
--   20260815064800_grants_and_roles.sql   is_staff()
--   20261024120000_tutoring.sql           is_tutor()
--
-- THE NAME RULE (owner, 17 Dec). Classmates see display names and pictures,
-- never a real name. A teacher sees the real names of the class they teach.
-- profiles is not widened: class_roster() is the only way across, and it
-- checks who is asking.
--
-- GRANTS. A new table here starts with rights the API should not have (TRUNCATE
-- for anon on the live project, everything on a local one), and Postgres lets
-- everyone run a new function by default. So each table is revoked before its
-- columns are granted, and each function is revoked from public and anon.
-- ============================================================

-- Fail here, with a sentence, instead of the first time a student opens a class.
do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'profiles' and column_name = 'display_name') then
    raise exception 'Apply 20261217120000_account_settings.sql first: profiles.display_name is missing.';
  end if;
end $$;

-- new_join_code needs gen_random_bytes.
create extension if not exists pgcrypto with schema extensions;


-- ------------------------------------------------------------
-- 1. Who may make a class
-- ------------------------------------------------------------

-- A guest session (anonymous sign-in) also carries the authenticated role, so
-- it is refused by its claim, the same rule office_hours.sql uses.
create function public.not_guest()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select (select auth.uid()) is not null
     and coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false) = false;
$$;

-- Teachers who are not staff or tutors. The owner adds rows in the dashboard:
-- no policy and no grant, so the API can neither read nor write it.
create table public.teacher_roster (
  email     text primary key check (email = lower(trim(email)) and email like '%@%'),
  note      text,
  added_at  timestamptz not null default now()
);
alter table public.teacher_roster enable row level security;
revoke all on public.teacher_roster from anon, authenticated;

-- The email must be confirmed, or anyone could sign up with a professor's address.
create function public.can_create_class()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select public.not_guest() and (
       coalesce(public.is_staff(), false)
    or coalesce(public.is_tutor(), false)
    or exists (
         select 1 from public.teacher_roster t
         join auth.users u on lower(u.email) = t.email
         where u.id = (select auth.uid()) and u.email_confirmed_at is not null));
$$;


-- ------------------------------------------------------------
-- 2. Tables
-- ------------------------------------------------------------

create table public.classes (
  id            uuid primary key default gen_random_uuid(),
  name          text not null check (char_length(name) between 1 and 80),
  term          text not null default '' check (char_length(term) <= 40),
  owner_id      uuid not null references auth.users (id) on delete cascade,
  -- 7 characters, 31 symbols: no 0 or O, no 1, I or L.
  join_code     text not null unique check (join_code ~ '^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{7}$'),
  join_enabled  boolean not null default true,
  created_at    timestamptz not null default now(),
  -- Set by hand in the dashboard until there is an archive button. An archived
  -- class takes no one new and does not count toward the 20.
  archived_at   timestamptz
);
create index classes_owner_idx on public.classes (owner_id);

-- 'ta' is here so the member order has its slot. Nothing in this file makes
-- one, and a TA sees what a student sees until TA work is built.
create table public.class_members (
  class_id   uuid not null references public.classes (id) on delete cascade,
  user_id    uuid not null references auth.users (id) on delete cascade,
  role       text not null default 'student' check (role in ('teacher', 'ta', 'student')),
  joined_at  timestamptz not null default now(),
  primary key (class_id, user_id)
);
create index class_members_user_idx on public.class_members (user_id);

-- Every code somebody tried, for the guessing limit.
create table public.class_join_attempts (
  id       bigint generated always as identity primary key,
  user_id  uuid not null references auth.users (id) on delete cascade,
  at       timestamptz not null default now(),
  ok       boolean not null
);
create index class_join_attempts_user_at_idx on public.class_join_attempts (user_id, at);

alter table public.classes             enable row level security;
alter table public.class_members       enable row level security;
alter table public.class_join_attempts enable row level security;
revoke all on public.classes             from anon, authenticated;
revoke all on public.class_members       from anon, authenticated;
revoke all on public.class_join_attempts from anon, authenticated;


-- ------------------------------------------------------------
-- 3. Row rules
-- ------------------------------------------------------------

-- A policy on class_members that read class_members would call itself forever,
-- so the policies ask these two instead.
create function public.is_class_member(p_class uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.class_members m
    where m.class_id = p_class and m.user_id = (select auth.uid()));
$$;

create function public.is_class_teacher(p_class uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.class_members m
    where m.class_id = p_class and m.user_id = (select auth.uid()) and m.role = 'teacher');
$$;

create policy "classes_select_member_or_staff" on public.classes
  for select to authenticated
  using (public.is_class_member(id) or (select public.is_staff()));
create policy "classes_update_teacher" on public.classes
  for update to authenticated
  using (public.is_class_teacher(id))
  with check (public.is_class_teacher(id));

-- join_code is left out on purpose. Teachers read it through class_header().
-- The one thing a teacher writes directly is the joining switch.
grant select (id, name, term, owner_id, join_enabled, created_at, archived_at)
  on public.classes to authenticated;
grant update (join_enabled) on public.classes to authenticated;

-- Members see who else is in the class. Rows come and go only through
-- create_class, join_class and leave_class.
create policy "class_members_select_member" on public.class_members
  for select to authenticated
  using (public.is_class_member(class_id) or (select public.is_staff()));
grant select (class_id, user_id, role, joined_at) on public.class_members to authenticated;

-- Staff read the attempts to see how joining goes; only the functions write.
create policy "class_join_attempts_select_staff" on public.class_join_attempts
  for select to authenticated using ((select public.is_staff()));
grant select on public.class_join_attempts to authenticated;


-- ------------------------------------------------------------
-- 4. Codes
-- ------------------------------------------------------------

create function public.new_join_code()
returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  alphabet constant text := '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
  bytes bytea;
  code  text;
begin
  loop
    bytes := extensions.gen_random_bytes(7);
    code := '';
    for i in 0..6 loop
      code := code || substr(alphabet, (get_byte(bytes, i) % 31) + 1, 1);
    end loop;
    exit when not exists (select 1 from public.classes c where c.join_code = code);
  end loop;
  return code;
end;
$$;

-- Turn a typed code into a class, or into the reason it is not one. Preview and
-- join both come through here, so they share one guessing limit.
--
-- IT RETURNS A STATUS AND NEVER RAISES FOR A WRONG CODE. A raise would undo the
-- logged try with everything else, and the limit could never trip.
--
-- The limit: 10 wrong codes, or 60 codes of any kind, in an hour. The lock makes
-- one person's tries take turns, or a burst sent at once would all count zero.
create function public.class_for_code(p_code text)
returns table (status text, class_id uuid)
language plpgsql volatile security definer set search_path = ''
as $$
declare
  me    uuid := (select auth.uid());
  code  text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  c     public.classes;
  found_status text;
begin
  if not public.not_guest() then
    raise exception 'Make an account to join a class.' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('class_join:' || me::text, 0));

  if (select count(*) filter (where not a.ok) >= 10 or count(*) >= 60
      from public.class_join_attempts a
      where a.user_id = me and a.at > now() - interval '1 hour') then
    return query select 'rate_limited'::text, null::uuid;
    return;
  end if;

  select * into c from public.classes cl where cl.join_code = code and cl.archived_at is null;

  if c.id is null then
    found_status := 'no_class';
  elsif exists (select 1 from public.class_members m where m.class_id = c.id and m.user_id = me) then
    found_status := 'already_member';
  elsif not c.join_enabled then
    found_status := 'join_off';
  elsif (select count(*) from public.class_members m where m.class_id = c.id) >= 500 then
    found_status := 'full';
  else
    found_status := 'ok';
  end if;

  insert into public.class_join_attempts (user_id, ok)
  values (me, found_status not in ('no_class', 'join_off'));
  -- The id goes back only to someone who is in the class or may join it.
  return query select found_status, case when found_status in ('ok', 'already_member') then c.id end;
end;
$$;


-- ------------------------------------------------------------
-- 5. What the app calls
-- ------------------------------------------------------------

-- Two creates in the same instant can make 21 classes. That is harmless.
create function public.create_class(p_name text, p_term text default '')
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  me  uuid := (select auth.uid());
  cid uuid;
  n   int := 0;
begin
  if not public.can_create_class() then
    raise exception 'Your account cannot create classes yet.' using errcode = '42501';
  end if;
  if (select count(*) from public.classes c where c.owner_id = me and c.archived_at is null) >= 20 then
    raise exception 'class_limit' using errcode = 'P0001';
  end if;
  loop
    begin
      insert into public.classes (name, term, owner_id, join_code)
      values (trim(p_name), coalesce(trim(p_term), ''), me, public.new_join_code())
      returning id into cid;
      exit;
    exception when unique_violation then
      n := n + 1;
      if n >= 3 then raise; end if;
    end;
  end loop;
  insert into public.class_members (class_id, user_id, role) values (cid, me, 'teacher');
  return cid;
end;
$$;

-- What the join screen shows before the student says yes. The two name columns
-- are the caller's own.
create function public.class_join_preview(p_code text)
returns table (status text, class_id uuid, class_name text, class_term text,
               teacher_name text, your_full_name text, your_display_name text)
language plpgsql security definer set search_path = ''
as $$
declare
  hit record;
begin
  select * into hit from public.class_for_code(p_code);
  if hit.class_id is null then
    return query select hit.status, null::uuid, null::text, null::text, null::text, null::text, null::text;
    return;
  end if;
  return query
    select hit.status, c.id, c.name, c.term, t.display_name, y.full_name, y.display_name
    from public.classes c
    left join public.profiles t on t.id = c.owner_id
    left join public.profiles y on y.id = (select auth.uid())
    where c.id = hit.class_id;
end;
$$;

create function public.join_class(p_code text)
returns table (status text, class_id uuid)
language plpgsql security definer set search_path = ''
as $$
declare
  hit record;
begin
  select * into hit from public.class_for_code(p_code);
  if hit.status = 'ok' then
    insert into public.class_members (class_id, user_id, role)
    values (hit.class_id, (select auth.uid()), 'student') on conflict do nothing;
  end if;
  return query select hit.status, hit.class_id;
end;
$$;

-- The old code stops working the moment the new one is saved.
create function public.reset_join_code(p_class uuid)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  code text;
  n    int := 0;
begin
  if not public.is_class_teacher(p_class) then
    raise exception 'Only a teacher can change the code.' using errcode = '42501';
  end if;
  loop
    begin
      code := public.new_join_code();
      update public.classes c set join_code = code where c.id = p_class;
      return code;
    exception when unique_violation then
      n := n + 1;
      if n >= 3 then raise; end if;
    end;
  end loop;
end;
$$;

-- The owner cannot leave: a class with no owner has nobody to run it.
create function public.leave_class(p_class uuid)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
begin
  if exists (select 1 from public.classes c where c.id = p_class and c.owner_id = me) then
    return 'owner';
  end if;
  delete from public.class_members m where m.class_id = p_class and m.user_id = me;
  return case when found then 'ok' else 'not_member' end;
end;
$$;

-- The class page's top. The code only for teachers; no row for anyone outside.
create function public.class_header(p_class uuid)
returns table (class_id uuid, name text, term text, teacher_name text, join_code text,
               join_enabled boolean, i_teach boolean, i_own boolean)
language sql stable security definer set search_path = ''
as $$
  select c.id, c.name, c.term, p.display_name,
         case when public.is_class_teacher(c.id) then c.join_code end,
         c.join_enabled,
         public.is_class_teacher(c.id), c.owner_id = (select auth.uid())
  from public.classes c
  left join public.profiles p on p.id = c.owner_id
  where c.id = p_class and public.is_class_member(c.id);
$$;

-- THE PLACE THE NAME RULE LIVES. full_name is null unless the caller teaches
-- this class, and somebody outside the class gets no rows at all.
create function public.class_roster(p_class uuid)
returns table (user_id uuid, role text, is_owner boolean, full_name text,
               display_name text, avatar_url text, joined_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select m.user_id, m.role, m.user_id = c.owner_id,
         case when (select public.is_class_teacher(p_class)) then p.full_name end,
         p.display_name, p.avatar_url, m.joined_at
  from public.class_members m
  join public.classes c on c.id = m.class_id
  left join public.profiles p on p.id = m.user_id
  where m.class_id = p_class and (select public.is_class_member(p_class));
$$;

-- The caller's own classes, newest first, for the Feed.
create function public.my_classes()
returns table (class_id uuid, name text, term text, role text, teacher_name text)
language sql stable security definer set search_path = ''
as $$
  select c.id, c.name, c.term, m.role, p.display_name
  from public.class_members m
  join public.classes c on c.id = m.class_id
  left join public.profiles p on p.id = c.owner_id
  where m.user_id = (select auth.uid()) and c.archived_at is null
  order by m.joined_at desc;
$$;


-- ------------------------------------------------------------
-- 6. Who may run what
-- ------------------------------------------------------------

-- Inside help only: nobody calls these two through the API.
revoke execute on function public.new_join_code(), public.class_for_code(text)
  from public, anon, authenticated;

revoke execute on function
  public.not_guest(), public.can_create_class(),
  public.is_class_member(uuid), public.is_class_teacher(uuid),
  public.create_class(text, text), public.class_join_preview(text), public.join_class(text),
  public.reset_join_code(uuid), public.leave_class(uuid), public.class_header(uuid),
  public.class_roster(uuid), public.my_classes()
  from public, anon;
grant execute on function
  public.not_guest(), public.can_create_class(),
  public.is_class_member(uuid), public.is_class_teacher(uuid),
  public.create_class(text, text), public.class_join_preview(text), public.join_class(text),
  public.reset_join_code(uuid), public.leave_class(uuid), public.class_header(uuid),
  public.class_roster(uuid), public.my_classes()
  to authenticated;
