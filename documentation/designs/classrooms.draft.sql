-- ============================================================
-- CLASSROOMS (DRAFT, documentation/designs/classrooms.md section 5)
--
-- A DESIGN DRAFT. NOT a migration, NOT applied, NOT in supabase/migrations.
-- Round 2 (17 Dec 2026): revised for the Goldfish review, findings R1-R30 in
-- classrooms.review.md, answers in classrooms.md section 15.
--
-- ONE PART PER MIGRATION (design 5.8). Each part is copied, alone, into its
-- phase's file and proved with that phase's supabase/rls-tests file on a local
-- database first. No part reads a table created by a later part, so each file
-- applies on its own:
--
--   Part 0 + Part 1  Phase 0   <date>_classrooms_p0_spine.sql
--   Part 2           Phase 1   <date>_classrooms_p1_assign.sql
--   Part 3           Phase 1b  <date>_classrooms_p1b_recommend.sql
--   Part 4           Phase 2   <date>_classrooms_p2_quizzes.sql
--   Part 5           Phase 3   <date>_classrooms_p3_chemistry.sql
--   Part 6           Phase 4   <date>_classrooms_p4_chat.sql
--
-- Parts 4 to 6 get a second Goldfish pass before they are used.
--
-- PREREQUISITES, each confirmed live with `supabase migration list` first:
--   20260815064800_grants_and_roles.sql   is_staff()
--   20261024120000_tutoring.sql           is_tutor()
--   20261217120000_account_settings.sql   profiles.display_name, full_name,
--                                         display_name_blocked_terms, fold_display_name
--   20261023120000_progress_events.sql    (Part 2 on)
--   20261023130000_user_pka_settings.sql  (Part 4 on)
--
-- The privacy rule (owner, 17 Dec): classmates see display names and pictures,
-- never the real name. A teacher sees the real name only of students in a class
-- they teach, and only the class owner can make someone a teacher. profiles is
-- NOT widened; class_roster() is the only path.
--
-- FUNCTION GRANTS. Postgres lets PUBLIC execute every new function. Revoking
-- from anon alone leaves that inherited grant, so every function below is
-- revoked from public and anon, and granted to authenticated only where a
-- signed-in caller needs it (the tutoring.sql pattern).
-- ============================================================


-- ------------------------------------------------------------
-- Part 0. Shared helpers (Phase 0)
-- ------------------------------------------------------------

-- new_join_code needs gen_random_bytes. Supabase ships pgcrypto in the
-- extensions schema; this line makes the dependency explicit.
create extension if not exists pgcrypto with schema extensions;

-- A guest (anonymous sign-in) also carries the authenticated role, so it is
-- refused by its claim, the same rule office_hours.sql uses.
create function public.not_guest()
returns boolean
language sql stable set search_path = ''
as $$ select coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false) = false; $$;
revoke execute on function public.not_guest() from public, anon;
grant execute on function public.not_guest() to authenticated;


-- ------------------------------------------------------------
-- Part 1. Roster, classes, members, joining (Phase 0)
-- ------------------------------------------------------------

-- Same shape as staff_roster: the owner adds rows in the dashboard, the API
-- cannot read or write it.
create table public.teacher_roster (
  email     text primary key check (email = lower(trim(email))),
  note      text,
  added_at  timestamptz not null default now()
);
alter table public.teacher_roster enable row level security;
-- No policies and no grants: only security definer functions read it.

create function public.can_create_class()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select public.not_guest() and (
       public.is_staff()
    or public.is_tutor()
    or exists (
         select 1 from public.teacher_roster t
         join auth.users u on lower(u.email) = t.email
         where u.id = (select auth.uid())));
$$;
revoke execute on function public.can_create_class() from public, anon;
grant execute on function public.can_create_class() to authenticated;

create table public.classes (
  id            uuid primary key default gen_random_uuid(),
  name          text not null check (char_length(name) between 1 and 80),
  section       text not null default '' check (char_length(section) <= 40),
  owner_id      uuid not null references auth.users (id) on delete cascade,
  -- 7 characters from an alphabet with no 0/O, 1/I/L: 31 symbols.
  join_code     text not null unique check (join_code ~ '^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{7}$'),
  join_enabled  boolean not null default true,
  chat_mode     text not null default 'on' check (chat_mode in ('on', 'teachers_only', 'off')),
  created_at    timestamptz not null default now(),
  archived_at   timestamptz
);
create index classes_owner_idx on public.classes (owner_id);

create table public.class_members (
  class_id     uuid not null references public.classes (id) on delete cascade,
  user_id      uuid not null references auth.users (id) on delete cascade,
  role         text not null default 'student' check (role in ('teacher', 'student')),
  joined_at    timestamptz not null default now(),
  muted_until  timestamptz,
  primary key (class_id, user_id)
);
create index class_members_user_idx on public.class_members (user_id);

-- Who made whom a teacher, and when. Written only by a trigger.
create table public.class_role_changes (
  id        bigint generated always as identity primary key,
  class_id  uuid not null references public.classes (id) on delete cascade,
  user_id   uuid not null references auth.users (id) on delete cascade,
  old_role  text not null,
  new_role  text not null,
  by_user   uuid references auth.users (id) on delete set null,
  at        timestamptz not null default now()
);

create table public.class_join_attempts (
  id       bigint generated always as identity primary key,
  user_id  uuid not null references auth.users (id) on delete cascade,
  at       timestamptz not null default now(),
  ok       boolean not null
);
create index class_join_attempts_user_at_idx on public.class_join_attempts (user_id, at);

alter table public.classes             enable row level security;
alter table public.class_members       enable row level security;
alter table public.class_role_changes  enable row level security;
alter table public.class_join_attempts enable row level security;


-- Helpers. A policy on class_members that read class_members would recurse, so
-- every policy asks these instead. They run as the owner and see past RLS.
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

create function public.is_class_owner(p_class uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.classes c
    where c.id = p_class and c.owner_id = (select auth.uid()));
$$;

revoke execute on function public.is_class_member(uuid), public.is_class_teacher(uuid),
  public.is_class_owner(uuid) from public, anon;
grant execute on function public.is_class_member(uuid), public.is_class_teacher(uuid),
  public.is_class_owner(uuid) to authenticated;


-- classes: members read; teachers update a few columns; nobody inserts or
-- deletes through the API (create_class inserts, archive replaces delete).
create policy "classes_select_member_or_staff" on public.classes
  for select to authenticated
  using (public.is_class_member(id) or public.is_staff());
create policy "classes_update_teacher" on public.classes
  for update to authenticated
  using (public.is_class_teacher(id))
  with check (public.is_class_teacher(id));

-- join_code is left out on purpose: students must not be able to read it.
-- Teachers read it through class_header(). owner_id moves only through
-- transfer_class_ownership().
grant select (id, name, section, owner_id, join_enabled, chat_mode, created_at, archived_at)
  on public.classes to authenticated;
grant update (name, section, join_enabled, chat_mode, archived_at)
  on public.classes to authenticated;

-- Co-teachers may rename, change chat and turn joining off. Only the owner
-- archives or unarchives, and unarchiving counts against the 20-class cap
-- the same way creating does.
create function public.classes_guard()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.archived_at is distinct from old.archived_at then
    if old.owner_id is distinct from (select auth.uid()) then
      raise exception 'Only the class owner can archive or restore a class.' using errcode = '42501';
    end if;
    if new.archived_at is null and (
         select count(*) from public.classes c
         where c.owner_id = old.owner_id and c.archived_at is null and c.id <> old.id) >= 20 then
      raise exception 'You have 20 active classes. Archive one first.' using errcode = 'P0001';
    end if;
  end if;
  return new;
end;
$$;
create trigger classes_guard before update on public.classes
  for each row execute function public.classes_guard();


-- class_members: classmates see who is in the class and their role, nothing
-- else. Teachers update (mute; the owner also changes roles). Teachers remove
-- students; anyone may leave.
create policy "class_members_select_member" on public.class_members
  for select to authenticated
  using (public.is_class_member(class_id) or public.is_staff());
create policy "class_members_update_teacher" on public.class_members
  for update to authenticated
  using (public.is_class_teacher(class_id))
  with check (public.is_class_teacher(class_id));
create policy "class_members_delete_teacher_or_self" on public.class_members
  for delete to authenticated
  using (public.is_class_teacher(class_id) or user_id = (select auth.uid()));

grant select (class_id, user_id, role, joined_at) on public.class_members to authenticated;
grant update (role, muted_until)                  on public.class_members to authenticated;
grant delete                                      on public.class_members to authenticated;

-- A role decides who sees real names, so only the owner changes one, the owner
-- always stays a teacher, and every change is written down.
create function public.class_members_guard()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.role is distinct from old.role then
    if not public.is_class_owner(old.class_id) then
      raise exception 'Only the class owner can change who teaches.' using errcode = '42501';
    end if;
    if old.user_id = (select c.owner_id from public.classes c where c.id = old.class_id) then
      raise exception 'The class owner is always a teacher.' using errcode = '42501';
    end if;
    insert into public.class_role_changes (class_id, user_id, old_role, new_role, by_user)
    values (old.class_id, old.user_id, old.role, new.role, (select auth.uid()));
  end if;
  return new;
end;
$$;
create trigger class_members_guard before update on public.class_members
  for each row execute function public.class_members_guard();

-- The owner cannot leave or be removed while their account exists: a class
-- with no owner has nobody to archive it. Inside an account deletion the
-- auth.users row is already gone in this transaction, so the cascade passes
-- whichever order Postgres runs the two foreign-key cascades in (R12).
create function public.class_members_delete_guard()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if exists (select 1 from public.classes c where c.id = old.class_id and c.owner_id = old.user_id)
     and exists (select 1 from auth.users u where u.id = old.user_id) then
    raise exception 'The class owner cannot leave. Transfer or archive the class instead.' using errcode = '42501';
  end if;
  return old;
end;
$$;
create trigger class_members_delete_guard before delete on public.class_members
  for each row execute function public.class_members_delete_guard();

create policy "class_role_changes_select_owner" on public.class_role_changes
  for select to authenticated using (public.is_class_owner(class_id) or public.is_staff());
grant select on public.class_role_changes to authenticated;

-- class_join_attempts: staff read for the measure; only the join functions write.
create policy "class_join_attempts_select_staff" on public.class_join_attempts
  for select to authenticated using (public.is_staff());
grant select on public.class_join_attempts to authenticated;


-- A fresh code. Byte mod 31 has a slight bias, which does not matter for a
-- code that is rate limited and resettable. The loop makes a clash unlikely;
-- the callers still retry on unique_violation for two writers at once.
create function public.new_join_code()
returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  alphabet constant text := '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
  bytes bytea;
  code  text;
  i     int;
begin
  loop
    bytes := extensions.gen_random_bytes(7);
    code := '';
    for i in 0..6 loop
      code := code || substr(alphabet, (get_byte(bytes, i) % 31) + 1, 1);
    end loop;
    exit when not exists (select 1 from public.classes where join_code = code);
  end loop;
  return code;
end;
$$;

-- Two creates at the same instant can both pass the 20-class count and make
-- 21. That is harmless and accepted (review R27); it is not worth a lock.
create function public.create_class(p_name text, p_section text default '')
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  me  uuid := (select auth.uid());
  cid uuid;
  n   int := 0;
begin
  if me is null or not public.can_create_class() then
    raise exception 'Your account cannot create classes yet.' using errcode = '42501';
  end if;
  if (select count(*) from public.classes where owner_id = me and archived_at is null) >= 20 then
    raise exception 'You have 20 active classes. Archive one first.' using errcode = 'P0001';
  end if;
  loop
    begin
      insert into public.classes (name, section, owner_id, join_code)
      values (trim(p_name), coalesce(trim(p_section), ''), me, public.new_join_code())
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

-- Normalise what a student typed: case and spaces do not matter.
create function public.normalise_join_code(p_code text)
returns text
language sql immutable set search_path = ''
as $$ select upper(regexp_replace(coalesce(p_code, ''), '\s', '', 'g')); $$;

-- 10 failed tries in the last hour and the door shuts for a while.
create function public.join_rate_limited(p_user uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select count(*) >= 10 from public.class_join_attempts a
  where a.user_id = p_user and not a.ok and a.at > now() - interval '1 hour';
$$;

-- What the join screen shows before the student commits (design 6.3).
-- NEVER raises for a wrong code: a raise would roll back the logged try and the
-- rate limit could never trip (review R1). It returns a status instead.
-- A disabled or archived class reads as 'no_class' so a code's existence does
-- not leak.
create function public.class_join_preview(p_code text)
returns table (status text, class_id uuid, class_name text, class_section text,
               teacher_display text, your_full_name text, your_display_name text)
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  c  public.classes;
begin
  if me is null or not public.not_guest() then
    raise exception 'Make an account to join a class.' using errcode = '42501';
  end if;
  if public.join_rate_limited(me) then
    return query select 'rate_limited'::text, null::uuid, null::text, null::text, null::text, null::text, null::text;
    return;
  end if;
  select * into c from public.classes cl
  where cl.join_code = public.normalise_join_code(p_code) and cl.join_enabled and cl.archived_at is null;
  insert into public.class_join_attempts (user_id, ok) values (me, c.id is not null);
  if c.id is null then
    return query select 'no_class'::text, null::uuid, null::text, null::text, null::text, null::text, null::text;
    return;
  end if;
  return query
    select 'ok'::text, c.id, c.name, c.section,
           (select coalesce(p.display_name, 'your teacher') from public.profiles p where p.id = c.owner_id),
           (select p.full_name from public.profiles p where p.id = me),
           (select p.display_name from public.profiles p where p.id = me);
end;
$$;

create function public.join_class(p_code text)
returns table (status text, class_id uuid)
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  c  public.classes;
begin
  if me is null or not public.not_guest() then
    raise exception 'Make an account to join a class.' using errcode = '42501';
  end if;
  if public.join_rate_limited(me) then
    return query select 'rate_limited'::text, null::uuid;
    return;
  end if;
  select * into c from public.classes cl
  where cl.join_code = public.normalise_join_code(p_code) and cl.join_enabled and cl.archived_at is null;
  insert into public.class_join_attempts (user_id, ok) values (me, c.id is not null);
  if c.id is null then
    return query select 'no_class'::text, null::uuid;
    return;
  end if;
  if exists (select 1 from public.class_members m where m.class_id = c.id and m.user_id = me) then
    return query select 'already_member'::text, c.id;
    return;
  end if;
  if (select count(*) from public.class_members m where m.class_id = c.id) >= 500 then
    return query select 'full'::text, c.id;
    return;
  end if;
  insert into public.class_members (class_id, user_id, role) values (c.id, me, 'student');
  return query select 'ok'::text, c.id;
end;
$$;

create function public.reset_join_code(p_class uuid)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  code text;
  n    int := 0;
begin
  if not public.is_class_teacher(p_class) then
    raise exception 'Only a teacher can reset the code.' using errcode = '42501';
  end if;
  loop
    begin
      code := public.new_join_code();
      update public.classes set join_code = code where id = p_class;
      exit;
    exception when unique_violation then
      n := n + 1;
      if n >= 3 then raise; end if;
    end;
  end loop;
  return code;
end;
$$;

-- The header: the code only for teachers.
create function public.class_header(p_class uuid)
returns table (id uuid, name text, section text, owner_id uuid, join_code text,
               join_enabled boolean, chat_mode text, archived_at timestamptz,
               i_teach boolean, i_own boolean)
language sql stable security definer set search_path = ''
as $$
  select c.id, c.name, c.section, c.owner_id,
         case when public.is_class_teacher(c.id) then c.join_code end,
         c.join_enabled, c.chat_mode, c.archived_at,
         public.is_class_teacher(c.id), c.owner_id = (select auth.uid())
  from public.classes c
  where c.id = p_class and public.is_class_member(c.id);
$$;

-- THE place the privacy rule lives. Teachers of p_class get full_name and
-- muted_until; anyone else in the class gets null in those columns.
-- Non-members get no rows.
create function public.class_roster(p_class uuid)
returns table (user_id uuid, role text, full_name text, display_name text,
               avatar_url text, joined_at timestamptz, muted_until timestamptz)
language sql stable security definer set search_path = ''
as $$
  select m.user_id, m.role,
         case when public.is_class_teacher(p_class) then p.full_name end,
         p.display_name, p.avatar_url, m.joined_at,
         case when public.is_class_teacher(p_class) then m.muted_until end
  from public.class_members m
  join public.profiles p on p.id = m.user_id
  where m.class_id = p_class and public.is_class_member(p_class)
  order by m.role desc, coalesce(p.display_name, '');
$$;

-- The caller's own memberships, including the column classmates cannot see.
create function public.my_class_memberships()
returns table (class_id uuid, role text, joined_at timestamptz, muted_until timestamptz)
language sql stable security definer set search_path = ''
as $$
  select m.class_id, m.role, m.joined_at, m.muted_until
  from public.class_members m where m.user_id = (select auth.uid());
$$;

-- Hand the class to a co-teacher. The old owner stays a teacher.
create function public.transfer_class_ownership(p_class uuid, p_new_owner uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_class_owner(p_class) then
    raise exception 'Only the class owner can hand the class over.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.class_members m
                 where m.class_id = p_class and m.user_id = p_new_owner and m.role = 'teacher') then
    raise exception 'Make them a co-teacher first.' using errcode = 'P0001';
  end if;
  update public.classes set owner_id = p_new_owner where id = p_class;
  insert into public.class_role_changes (class_id, user_id, old_role, new_role, by_user)
  values (p_class, p_new_owner, 'teacher', 'owner', (select auth.uid()));
end;
$$;

revoke execute on function public.new_join_code(), public.join_rate_limited(uuid),
  public.normalise_join_code(text), public.classes_guard(), public.class_members_guard(),
  public.class_members_delete_guard() from public, anon, authenticated;
revoke execute on function public.create_class(text, text), public.class_join_preview(text),
  public.join_class(text), public.reset_join_code(uuid), public.class_header(uuid),
  public.class_roster(uuid), public.my_class_memberships(),
  public.transfer_class_ownership(uuid, uuid) from public, anon;
grant execute on function public.create_class(text, text), public.class_join_preview(text),
  public.join_class(text), public.reset_join_code(uuid), public.class_header(uuid),
  public.class_roster(uuid), public.my_class_memberships(),
  public.transfer_class_ownership(uuid, uuid) to authenticated;


-- ------------------------------------------------------------
-- Part 2. Catalog, assignments, gradebook (Phase 1)
-- ------------------------------------------------------------

-- What a teacher can assign. Generated from PATHWAY_UNITS (lessons with a
-- playable link, and their units) and the sandbox mechanism index by
-- scripts/gen_class_catalog.ts; src/test/classCatalog.test.ts fails if the rows
-- below drift from those sources. unit_id is set on lesson rows only.
create table public.class_catalog (
  kind     text not null check (kind in ('lesson', 'unit', 'reaction')),
  ref_id   text not null check (ref_id ~ '^[a-z0-9-]{1,80}$'),
  unit_id  text,
  title    text not null,
  primary key (kind, ref_id),
  check ((kind = 'lesson') = (unit_id is not null))
);
create index class_catalog_unit_idx on public.class_catalog (unit_id) where kind = 'lesson';
alter table public.class_catalog enable row level security;
create policy "class_catalog_select_signed_in" on public.class_catalog
  for select to authenticated using (public.not_guest());
grant select on public.class_catalog to authenticated;
-- insert into public.class_catalog (kind, ref_id, unit_id, title) values
--   ... generated rows go here ...;

create table public.class_assignments (
  id               uuid primary key default gen_random_uuid(),
  class_id         uuid not null references public.classes (id) on delete cascade,
  kind             text not null,
  ref_id           text not null check (ref_id ~ '^[A-Za-z0-9-]{1,80}$'),
  title            text not null check (char_length(title) between 1 and 120),
  instructions     text not null default '' check (char_length(instructions) <= 2000),
  available_at     timestamptz not null default now(),
  due_at           timestamptz,
  close_after_due  boolean not null default false,
  created_by       uuid references auth.users (id) on delete set null,
  created_at       timestamptz not null default now(),
  constraint class_assignments_kind_check check (kind in ('lesson', 'unit', 'reaction')),
  check (due_at is null or due_at > available_at)
);
create index class_assignments_class_idx on public.class_assignments (class_id, due_at);
alter table public.class_assignments enable row level security;

-- Every assignment points at something real, and says who made it.
-- Phase 2 replaces this to also accept a quiz of the same class.
create function public.class_assignments_guard()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.created_by := (select auth.uid());
  end if;
  if not exists (select 1 from public.class_catalog k where k.kind = new.kind and k.ref_id = new.ref_id) then
    raise exception 'That item cannot be assigned.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
create trigger class_assignments_guard before insert or update on public.class_assignments
  for each row execute function public.class_assignments_guard();

-- Looks up an assignment's class for a member of that class; null for anyone
-- else, so it cannot map ids from outside (R9).
create function public.assignment_class(p_assignment uuid)
returns uuid
language sql stable security definer set search_path = ''
as $$
  select a.class_id from public.class_assignments a
  where a.id = p_assignment and public.is_class_member(a.class_id);
$$;

-- Students see an assignment once it opens; teachers see scheduled ones too.
create policy "class_assignments_select" on public.class_assignments
  for select to authenticated
  using (public.is_class_teacher(class_id)
         or (public.is_class_member(class_id) and available_at <= now()));
create policy "class_assignments_insert_teacher" on public.class_assignments
  for insert to authenticated with check (public.is_class_teacher(class_id));
create policy "class_assignments_update_teacher" on public.class_assignments
  for update to authenticated using (public.is_class_teacher(class_id)) with check (public.is_class_teacher(class_id));
create policy "class_assignments_delete_teacher" on public.class_assignments
  for delete to authenticated using (public.is_class_teacher(class_id));
grant select, delete on public.class_assignments to authenticated;
grant insert (class_id, kind, ref_id, title, instructions, available_at, due_at, close_after_due)
  on public.class_assignments to authenticated;
grant update (title, instructions, available_at, due_at, close_after_due)
  on public.class_assignments to authenticated;

-- The completion events the gradebook reads, found without scanning a
-- student's whole journal (R6).
create index progress_events_class_completion_idx
  on public.progress_events (user_id, kind, received_at)
  where kind in ('node_cleared', 'tested_out', 'reaction_pushed');

-- One status rule for every reader.
create function public.class_cell_status(p_done timestamptz, p_due timestamptz, p_joined timestamptz)
returns text
language sql stable set search_path = ''
as $$
  select case
    when p_done is not null and (p_due is null or p_done <= p_due) then 'done'
    when p_done is not null then 'late'
    when p_due is not null and p_joined > p_due then 'joined_late'
    when p_due is not null and p_due < now() then 'missing'
    else 'not_started' end;
$$;

-- Every (student, assignment) cell of one class, or of one student in it, in
-- one set-based pass (R6). An event counts only when BOTH its device time and
-- its server time are on or after `since` (joined and opened), and its time for
-- lateness is the earlier of the two (R5). A unit is done when every catalog
-- lesson under it is done, at the time of the last one (R2).
-- Phase 2 replaces this with extensions and quiz rows.
create function public.class_cells(p_class uuid, p_user uuid default null)
returns table (user_id uuid, assignment_id uuid, joined_at timestamptz,
               due timestamptz, done timestamptz)
language sql stable security definer set search_path = ''
as $$
  with mem as (
    select m.user_id, m.joined_at from public.class_members m
    where m.class_id = p_class and m.role = 'student' and (p_user is null or m.user_id = p_user)),
  cells as (
    select m.user_id, m.joined_at, a.id as aid, a.kind, a.ref_id, a.due_at as due,
           greatest(a.available_at, m.joined_at) as since
    from mem m cross join public.class_assignments a
    where a.class_id = p_class),
  ev as (
    select e.user_id, e.kind, e.event, e.at, e.received_at, least(e.at, e.received_at) as t
    from public.progress_events e
    where e.user_id in (select user_id from mem)
      and e.kind in ('node_cleared', 'tested_out', 'reaction_pushed')
      and e.received_at >= (select min(joined_at) from mem)),
  lesson_ev as (
    select user_id, event ->> 'nodeId' as node, at, received_at, t from ev where kind = 'node_cleared'
    union all
    select ev.user_id, n.node, ev.at, ev.received_at, ev.t
    from ev cross join lateral jsonb_array_elements_text(ev.event -> 'nodeIds') as n(node)
    where ev.kind = 'tested_out'),
  done_lesson as (
    select c.user_id, c.aid, min(l.t) as done
    from cells c join lesson_ev l
      on l.user_id = c.user_id and l.node = c.ref_id and l.at >= c.since and l.received_at >= c.since
    where c.kind = 'lesson' group by c.user_id, c.aid),
  done_reaction as (
    select c.user_id, c.aid, min(ev.t) as done
    from cells c join ev
      on ev.user_id = c.user_id and ev.kind = 'reaction_pushed' and ev.event ->> 'reactionId' = c.ref_id
     and ev.at >= c.since and ev.received_at >= c.since
    where c.kind = 'reaction' group by c.user_id, c.aid),
  done_unit as (
    select c.user_id, c.aid, max(per.first_done) as done
    from cells c
    join public.class_catalog k on k.kind = 'lesson' and k.unit_id = c.ref_id
    left join lateral (
      select min(l.t) as first_done from lesson_ev l
      where l.user_id = c.user_id and l.node = k.ref_id and l.at >= c.since and l.received_at >= c.since
    ) per on true
    where c.kind = 'unit'
    group by c.user_id, c.aid
    having count(*) = count(per.first_done)),
  done as (
    select * from done_lesson union all select * from done_reaction union all select * from done_unit)
  select c.user_id, c.aid, c.joined_at, c.due, d.done
  from cells c left join done d on d.user_id = c.user_id and d.aid = c.aid;
$$;

-- Teacher only. score and max_score are null until Phase 2 adds quizzes.
create function public.class_gradebook(p_class uuid)
returns table (user_id uuid, assignment_id uuid, status text, completed_at timestamptz,
               score int, max_score int)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_class_teacher(p_class) then
    raise exception 'Only a teacher can see grades.' using errcode = '42501';
  end if;
  return query
    select c.user_id, c.assignment_id, public.class_cell_status(c.done, c.due, c.joined_at),
           c.done, null::int, null::int
    from public.class_cells(p_class) c;
end;
$$;

-- The Work tab's three counts, the cheap call a teacher's open page polls.
create function public.class_work_counts(p_class uuid)
returns table (assignment_id uuid, done int, late int, missing int, assigned int)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_class_teacher(p_class) then
    raise exception 'Only a teacher can see grades.' using errcode = '42501';
  end if;
  return query
    select s.assignment_id,
           count(*) filter (where s.st = 'done')::int,
           count(*) filter (where s.st = 'late')::int,
           count(*) filter (where s.st = 'missing')::int,
           count(*)::int
    from (select c.assignment_id, public.class_cell_status(c.done, c.due, c.joined_at) as st
          from public.class_cells(p_class) c) s
    group by s.assignment_id;
end;
$$;

-- The caller's own open work across their classes.
create function public.my_class_todo()
returns table (class_id uuid, class_name text, assignment_id uuid, title text, kind text,
               ref_id text, due_at timestamptz, status text)
language sql stable security definer set search_path = ''
as $$
  select c.id, c.name, a.id, a.title, a.kind, a.ref_id, cell.due,
         public.class_cell_status(cell.done, cell.due, cell.joined_at)
  from public.class_members m
  join public.classes c on c.id = m.class_id and c.archived_at is null
  cross join lateral public.class_cells(m.class_id, m.user_id) cell
  join public.class_assignments a on a.id = cell.assignment_id and a.available_at <= now()
  where m.user_id = (select auth.uid()) and m.role = 'student'
  order by (cell.done is not null), cell.due nulls last;
$$;

revoke execute on function public.class_assignments_guard(), public.class_cell_status(timestamptz, timestamptz, timestamptz),
  public.class_cells(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.assignment_class(uuid), public.class_gradebook(uuid),
  public.class_work_counts(uuid), public.my_class_todo() from public, anon;
grant execute on function public.assignment_class(uuid), public.class_gradebook(uuid),
  public.class_work_counts(uuid), public.my_class_todo() to authenticated;


-- ------------------------------------------------------------
-- Part 3. Recommendations (Phase 1b)
-- ------------------------------------------------------------

-- Id sources per kind are in design 7.7. Modes are a closed list here; guide
-- and deck ids are checked by the picker only, since a suggestion carries no
-- grade and a stale one renders as "no longer available".
create table public.class_recommendations (
  id         uuid primary key default gen_random_uuid(),
  class_id   uuid not null references public.classes (id) on delete cascade,
  kind       text not null check (kind in ('guide', 'deck', 'mode', 'lesson', 'reaction')),
  ref_id     text not null check (ref_id ~ '^[A-Za-z0-9_-]{1,80}$'),
  note       text not null default '' check (char_length(note) <= 280),
  position   int not null default 0,
  created_at timestamptz not null default now(),
  check (kind <> 'mode' or ref_id in ('challenge', 'wheel', 'mistakes', 'sandbox-mechanism', 'focus'))
);
alter table public.class_recommendations enable row level security;
create policy "class_recs_select_member" on public.class_recommendations
  for select to authenticated using (public.is_class_member(class_id));
create policy "class_recs_write_teacher" on public.class_recommendations
  for all to authenticated
  using (public.is_class_teacher(class_id)) with check (public.is_class_teacher(class_id));
grant select, insert, update, delete on public.class_recommendations to authenticated;


-- ------------------------------------------------------------
-- Part 4. Extensions, class pKa values, quizzes (Phase 2)
-- ------------------------------------------------------------

create table public.class_assignment_extensions (
  assignment_id    uuid not null references public.class_assignments (id) on delete cascade,
  user_id          uuid not null references auth.users (id) on delete cascade,
  due_at           timestamptz,
  time_multiplier  numeric(3, 2) not null default 1.0 check (time_multiplier between 1.0 and 3.0),
  primary key (assignment_id, user_id)
);
alter table public.class_assignment_extensions enable row level security;

create policy "class_extensions_select" on public.class_assignment_extensions
  for select to authenticated
  using (user_id = (select auth.uid()) or public.is_class_teacher(public.assignment_class(assignment_id)));
-- A teacher, and only for a student of that same class.
create policy "class_extensions_write_teacher" on public.class_assignment_extensions
  for all to authenticated
  using (public.is_class_teacher(public.assignment_class(assignment_id)))
  with check (public.is_class_teacher(public.assignment_class(assignment_id))
              and exists (select 1 from public.class_members m
                          where m.class_id = public.assignment_class(assignment_id)
                            and m.user_id = class_assignment_extensions.user_id
                            and m.role = 'student'));
grant select, insert, update, delete on public.class_assignment_extensions to authenticated;

-- Same shape and caps as user_pka_settings, so the same sanitiser reads both.
-- Students copy these values into their own row (design 7.2); nothing resolves
-- a class live.
create table public.class_pka_tables (
  class_id      uuid primary key references public.classes (id) on delete cascade,
  overrides     jsonb not null default '{}'::jsonb check (jsonb_typeof(overrides) = 'object' and pg_column_size(overrides) < 4096),
  sheet_values  jsonb not null default '{}'::jsonb check (jsonb_typeof(sheet_values) = 'object' and pg_column_size(sheet_values) < 4096),
  updated_at    timestamptz not null default now()
);
alter table public.class_pka_tables enable row level security;
create policy "class_pka_select_member" on public.class_pka_tables
  for select to authenticated using (public.is_class_member(class_id));
create policy "class_pka_write_teacher" on public.class_pka_tables
  for all to authenticated
  using (public.is_class_teacher(class_id)) with check (public.is_class_teacher(class_id));
grant select, insert, update, delete on public.class_pka_tables to authenticated;

create table public.class_quizzes (
  id                  uuid primary key default gen_random_uuid(),
  class_id            uuid not null references public.classes (id) on delete cascade,
  title               text not null check (char_length(title) between 1 and 120),
  time_limit_minutes  int check (time_limit_minutes is null or time_limit_minutes between 1 and 240),
  allowed_aids        text[] not null default '{}'
                        check (allowed_aids <@ array['periodic', 'spectra', 'pka_table']::text[]),
  results             text not null default 'on_release' check (results in ('immediate', 'on_release')),
  -- Set by the class-quiz function's `close` action (design 8.1). Final.
  closed_at           timestamptz,
  released_at         timestamptz,
  shuffle             boolean not null default false,
  created_by          uuid default auth.uid() references auth.users (id) on delete set null,
  created_at          timestamptz not null default now()
);

-- One answer per question, ever (owner rule for mechanism and synthesis, and
-- the default for every kind until Q4 says otherwise). There is no try counter.
create table public.class_quiz_questions (
  id        uuid primary key default gen_random_uuid(),
  quiz_id   uuid not null references public.class_quizzes (id) on delete cascade,
  position  int not null,
  kind      text not null,
  prompt    jsonb not null check (jsonb_typeof(prompt) = 'object' and pg_column_size(prompt) < 8192),
  points    int not null default 1 check (points between 1 and 100),
  constraint class_quiz_questions_kind_check check (kind in ('mcq', 'number', 'structure', 'pka')),
  unique (quiz_id, position)
);

-- The answer key. Its own table so no student policy can ever reach it, and
-- written only by the class-quiz Edge Function after validateKey (R22).
create table public.class_quiz_keys (
  question_id  uuid primary key references public.class_quiz_questions (id) on delete cascade,
  key          jsonb not null check (jsonb_typeof(key) = 'object' and pg_column_size(key) < 8192)
);

create table public.class_quiz_attempts (
  id            uuid primary key default gen_random_uuid(),
  quiz_id       uuid not null references public.class_quizzes (id) on delete cascade,
  user_id       uuid not null references auth.users (id) on delete cascade,
  started_at    timestamptz not null default now(),
  deadline_at   timestamptz,
  order_seed    int not null,
  submitted_at  timestamptz,
  unique (quiz_id, user_id)
);

create table public.class_quiz_responses (
  attempt_id       uuid not null references public.class_quiz_attempts (id) on delete cascade,
  question_id      uuid not null references public.class_quiz_questions (id) on delete cascade,
  response         jsonb not null check (pg_column_size(response) < 8192),
  correct          boolean not null,
  points_awarded   int not null,
  override_points  int,
  override_note    text check (char_length(override_note) <= 500),
  regrade_request  text check (char_length(regrade_request) <= 500),
  answered_at      timestamptz not null default now(),
  primary key (attempt_id, question_id)
);

alter table public.class_quizzes        enable row level security;
alter table public.class_quiz_questions enable row level security;
alter table public.class_quiz_keys      enable row level security;
alter table public.class_quiz_attempts  enable row level security;
alter table public.class_quiz_responses enable row level security;

-- Parent-class lookups for members only (R9).
create function public.quiz_class(p_quiz uuid)
returns uuid
language sql stable security definer set search_path = ''
as $$
  select q.class_id from public.class_quizzes q
  where q.id = p_quiz and public.is_class_member(q.class_id);
$$;

create function public.question_class(p_question uuid)
returns uuid
language sql stable security definer set search_path = ''
as $$
  select q.class_id from public.class_quiz_questions qq
  join public.class_quizzes q on q.id = qq.quiz_id
  where qq.id = p_question and public.is_class_member(q.class_id);
$$;

-- True once anyone has started the quiz: questions and keys freeze then.
create function public.quiz_started(p_quiz uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.class_quiz_attempts a where a.quiz_id = p_quiz); $$;

-- Closed for the whole class (design 7.5, R31): the teacher closed it, or its
-- due date closes it and that date and every student's extension have passed.
-- Either way no attempt may still be inside its own timed deadline. Until this
-- is true no student sees a key or a per-question right or wrong, so nobody
-- who finished early can pass answers to someone still taking it.
create function public.quiz_closed(p_quiz uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.class_quizzes q
    where q.id = p_quiz
      and (q.closed_at is not null
           or exists (
             select 1 from public.class_assignments a
             where a.class_id = q.class_id and a.kind = 'quiz' and a.ref_id = q.id::text
               and a.close_after_due and a.due_at is not null
               and now() > a.due_at
               and not exists (select 1 from public.class_assignment_extensions e
                               where e.assignment_id = a.id and e.due_at is not null and e.due_at >= now())))
      and not exists (
        select 1 from public.class_quiz_attempts t
        where t.quiz_id = q.id and t.submitted_at is null
          and q.closed_at is null and t.deadline_at is not null and t.deadline_at > now()));
$$;

-- Any quiz of the class open right now: assigned, available, not closed. Chat
-- pauses for students while this is true (design 9.1, Part 6 guard).
create function public.class_quiz_open(p_class uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.class_quizzes q
    join public.class_assignments a
      on a.class_id = q.class_id and a.kind = 'quiz' and a.ref_id = q.id::text
    where q.class_id = p_class and a.available_at <= now() and not public.quiz_closed(q.id));
$$;

-- May the caller see their own responses (and ask for a regrade) yet? Only once
-- the quiz is closed for everyone, and then right away or after release.
create function public.attempt_results_visible(p_attempt uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.class_quiz_attempts a
    join public.class_quizzes q on q.id = a.quiz_id
    where a.id = p_attempt and a.user_id = (select auth.uid())
      and public.quiz_closed(q.id)
      and (q.results = 'immediate' or q.released_at is not null));
$$;

-- Release only after close: releasing earlier would show the key to a student
-- who is still answering. closed_at is written by the Edge Function only.
create function public.class_quizzes_guard()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.released_at is not null and old.released_at is null and not public.quiz_closed(new.id) then
    raise exception 'Close the quiz first, so nobody still taking it sees the answers.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
create trigger class_quizzes_guard before update on public.class_quizzes
  for each row execute function public.class_quizzes_guard();

-- Quizzes: teachers always; students only when the quiz is assigned and open.
create policy "class_quizzes_select" on public.class_quizzes
  for select to authenticated
  using (public.is_class_teacher(class_id)
         or (public.is_class_member(class_id) and exists (
               select 1 from public.class_assignments a
               where a.class_id = class_quizzes.class_id and a.kind = 'quiz'
                 and a.ref_id = class_quizzes.id::text and a.available_at <= now())));
create policy "class_quizzes_insert_teacher" on public.class_quizzes
  for insert to authenticated with check (public.is_class_teacher(class_id));
create policy "class_quizzes_update_teacher" on public.class_quizzes
  for update to authenticated using (public.is_class_teacher(class_id)) with check (public.is_class_teacher(class_id));
create policy "class_quizzes_delete_teacher_unstarted" on public.class_quizzes
  for delete to authenticated using (public.is_class_teacher(class_id) and not public.quiz_started(id));
grant select, delete on public.class_quizzes to authenticated;
grant insert (class_id, title, time_limit_minutes, allowed_aids, results, shuffle) on public.class_quizzes to authenticated;
grant update (title, time_limit_minutes, allowed_aids, results, released_at, shuffle) on public.class_quizzes to authenticated;

-- Questions and keys: teachers read; nobody writes through the API. The Edge
-- Function writes them with the service role after validation.
create policy "class_questions_teacher_select" on public.class_quiz_questions
  for select to authenticated using (public.is_class_teacher(public.quiz_class(quiz_id)));
grant select on public.class_quiz_questions to authenticated;

create policy "class_keys_teacher_select" on public.class_quiz_keys
  for select to authenticated using (public.is_class_teacher(public.question_class(question_id)));
grant select on public.class_quiz_keys to authenticated;

-- Attempts: own row or teacher. The Edge Function writes.
create policy "class_attempts_select" on public.class_quiz_attempts
  for select to authenticated
  using (user_id = (select auth.uid()) or public.is_class_teacher(public.quiz_class(quiz_id)));
grant select on public.class_quiz_attempts to authenticated;

-- Responses: own once results are visible; teacher always.
create policy "class_responses_select" on public.class_quiz_responses
  for select to authenticated
  using (public.attempt_results_visible(attempt_id)
         or public.is_class_teacher(public.question_class(question_id)));
create policy "class_responses_update" on public.class_quiz_responses
  for update to authenticated
  using (public.attempt_results_visible(attempt_id)
         or public.is_class_teacher(public.question_class(question_id)))
  with check (public.attempt_results_visible(attempt_id)
         or public.is_class_teacher(public.question_class(question_id)));
grant select on public.class_quiz_responses to authenticated;
grant update (override_points, override_note, regrade_request) on public.class_quiz_responses to authenticated;

-- Column grants are per role, not per person, so this trigger keeps each side
-- to its own columns: students write only regrade_request, teachers only the
-- override pair.
create function public.class_responses_guard()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if public.is_class_teacher(public.question_class(old.question_id)) then
    if new.regrade_request is distinct from old.regrade_request then
      raise exception 'Only the student writes a regrade request.' using errcode = '42501';
    end if;
  else
    if new.override_points is distinct from old.override_points
       or new.override_note is distinct from old.override_note then
      raise exception 'Only a teacher can change points.' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;
create trigger class_responses_guard before update on public.class_quiz_responses
  for each row execute function public.class_responses_guard();

-- Quizzes become assignable.
alter table public.class_assignments drop constraint class_assignments_kind_check;
alter table public.class_assignments add constraint class_assignments_kind_check
  check (kind in ('lesson', 'unit', 'reaction', 'quiz'));

create or replace function public.class_assignments_guard()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.created_by := (select auth.uid());
  end if;
  if new.kind = 'quiz' then
    -- A quiz must belong to this same class.
    if not exists (select 1 from public.class_quizzes q
                   where q.id::text = new.ref_id and q.class_id = new.class_id) then
      raise exception 'That quiz is not in this class.' using errcode = 'P0001';
    end if;
  elsif not exists (select 1 from public.class_catalog k where k.kind = new.kind and k.ref_id = new.ref_id) then
    raise exception 'That item cannot be assigned.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

-- Score of one attempt: an override wins over the graded points.
create function public.attempt_score(p_attempt uuid)
returns table (score int, max_score int)
language sql stable security definer set search_path = ''
as $$
  select coalesce(sum(coalesce(r.override_points, r.points_awarded, 0)), 0)::int,
         coalesce(sum(qq.points), 0)::int
  from public.class_quiz_attempts a
  join public.class_quiz_questions qq on qq.quiz_id = a.quiz_id
  left join public.class_quiz_responses r on r.attempt_id = a.id and r.question_id = qq.id
  where a.id = p_attempt;
$$;

-- class_cells again, now with extensions (their due date first) and quiz rows
-- (submitted, or a timed attempt past its deadline). Everything else is the
-- Part 2 body unchanged.
create or replace function public.class_cells(p_class uuid, p_user uuid default null)
returns table (user_id uuid, assignment_id uuid, joined_at timestamptz,
               due timestamptz, done timestamptz)
language sql stable security definer set search_path = ''
as $$
  with mem as (
    select m.user_id, m.joined_at from public.class_members m
    where m.class_id = p_class and m.role = 'student' and (p_user is null or m.user_id = p_user)),
  cells as (
    select m.user_id, m.joined_at, a.id as aid, a.kind, a.ref_id,
           coalesce(x.due_at, a.due_at) as due,
           greatest(a.available_at, m.joined_at) as since
    from mem m cross join public.class_assignments a
    left join public.class_assignment_extensions x on x.assignment_id = a.id and x.user_id = m.user_id
    where a.class_id = p_class),
  ev as (
    select e.user_id, e.kind, e.event, e.at, e.received_at, least(e.at, e.received_at) as t
    from public.progress_events e
    where e.user_id in (select user_id from mem)
      and e.kind in ('node_cleared', 'tested_out', 'reaction_pushed')
      and e.received_at >= (select min(joined_at) from mem)),
  lesson_ev as (
    select user_id, event ->> 'nodeId' as node, at, received_at, t from ev where kind = 'node_cleared'
    union all
    select ev.user_id, n.node, ev.at, ev.received_at, ev.t
    from ev cross join lateral jsonb_array_elements_text(ev.event -> 'nodeIds') as n(node)
    where ev.kind = 'tested_out'),
  done_lesson as (
    select c.user_id, c.aid, min(l.t) as done
    from cells c join lesson_ev l
      on l.user_id = c.user_id and l.node = c.ref_id and l.at >= c.since and l.received_at >= c.since
    where c.kind = 'lesson' group by c.user_id, c.aid),
  done_reaction as (
    select c.user_id, c.aid, min(ev.t) as done
    from cells c join ev
      on ev.user_id = c.user_id and ev.kind = 'reaction_pushed' and ev.event ->> 'reactionId' = c.ref_id
     and ev.at >= c.since and ev.received_at >= c.since
    where c.kind = 'reaction' group by c.user_id, c.aid),
  done_unit as (
    select c.user_id, c.aid, max(per.first_done) as done
    from cells c
    join public.class_catalog k on k.kind = 'lesson' and k.unit_id = c.ref_id
    left join lateral (
      select min(l.t) as first_done from lesson_ev l
      where l.user_id = c.user_id and l.node = k.ref_id and l.at >= c.since and l.received_at >= c.since
    ) per on true
    where c.kind = 'unit'
    group by c.user_id, c.aid
    having count(*) = count(per.first_done)),
  done_quiz as (
    select c.user_id, c.aid,
           coalesce(t.submitted_at, case when t.deadline_at < now() then t.deadline_at end) as done
    from cells c join public.class_quiz_attempts t
      on t.quiz_id::text = c.ref_id and t.user_id = c.user_id
    where c.kind = 'quiz'),
  done as (
    select * from done_lesson union all select * from done_reaction
    union all select * from done_unit union all select * from done_quiz)
  select c.user_id, c.aid, c.joined_at, c.due, d.done
  from cells c left join done d on d.user_id = c.user_id and d.aid = c.aid;
$$;

create or replace function public.class_gradebook(p_class uuid)
returns table (user_id uuid, assignment_id uuid, status text, completed_at timestamptz,
               score int, max_score int)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_class_teacher(p_class) then
    raise exception 'Only a teacher can see grades.' using errcode = '42501';
  end if;
  return query
    select c.user_id, c.assignment_id, public.class_cell_status(c.done, c.due, c.joined_at),
           c.done, s.score, s.max_score
    from public.class_cells(p_class) c
    join public.class_assignments a on a.id = c.assignment_id
    left join public.class_quiz_attempts t
      on a.kind = 'quiz' and t.quiz_id::text = a.ref_id and t.user_id = c.user_id
    left join lateral public.attempt_score(t.id) s on t.id is not null;
end;
$$;

-- Per question: how many answered, how many right, the three commonest wrong
-- responses (no names).
create function public.quiz_question_stats(p_quiz uuid)
returns table (question_id uuid, answered int, correct int, top_wrong jsonb)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_class_teacher(public.quiz_class(p_quiz)) then
    raise exception 'Only a teacher can see quiz statistics.' using errcode = '42501';
  end if;
  return query
    select qq.id,
           (select count(*)::int from public.class_quiz_responses r where r.question_id = qq.id),
           (select count(*)::int from public.class_quiz_responses r where r.question_id = qq.id and r.correct),
           coalesce((select jsonb_agg(jsonb_build_object('response', w.response, 'count', w.n) order by w.n desc)
                     from (select r.response, count(*)::int as n from public.class_quiz_responses r
                           where r.question_id = qq.id and not r.correct
                           group by r.response order by count(*) desc limit 3) w), '[]'::jsonb)
    from public.class_quiz_questions qq
    where qq.quiz_id = p_quiz
    order by qq.position;
end;
$$;

revoke execute on function public.quiz_started(uuid), public.attempt_score(uuid),
  public.class_responses_guard(), public.class_quizzes_guard() from public, anon, authenticated;
revoke execute on function public.quiz_class(uuid), public.question_class(uuid),
  public.attempt_results_visible(uuid), public.quiz_question_stats(uuid),
  public.quiz_closed(uuid), public.class_quiz_open(uuid) from public, anon;
grant execute on function public.quiz_class(uuid), public.question_class(uuid),
  public.attempt_results_visible(uuid), public.quiz_question_stats(uuid),
  public.quiz_closed(uuid), public.class_quiz_open(uuid) to authenticated;
-- quiz_started is called inside a policy, so the policy's caller needs it.
grant execute on function public.quiz_started(uuid) to authenticated;


-- ------------------------------------------------------------
-- Part 5. Chemistry questions (Phase 3)
-- ------------------------------------------------------------

alter table public.class_quiz_questions drop constraint class_quiz_questions_kind_check;
alter table public.class_quiz_questions add constraint class_quiz_questions_kind_check
  check (kind in ('mcq', 'number', 'structure', 'pka', 'route', 'mechanism'));

-- Every key change after a quiz started, written by the Edge Function's
-- regrade action.
create table public.class_quiz_regrades (
  id           bigint generated always as identity primary key,
  question_id  uuid not null references public.class_quiz_questions (id) on delete cascade,
  by_user      uuid references auth.users (id) on delete set null,
  at           timestamptz not null default now(),
  old_key      jsonb not null,
  new_key      jsonb not null
);
alter table public.class_quiz_regrades enable row level security;
create policy "class_regrades_teacher_select" on public.class_quiz_regrades
  for select to authenticated using (public.is_class_teacher(public.question_class(question_id)));
grant select on public.class_quiz_regrades to authenticated;


-- ------------------------------------------------------------
-- Part 6. Chat and moderation (Phase 4, after owner question Q6)
-- ------------------------------------------------------------

create table public.class_messages (
  id             bigint generated always as identity primary key,
  class_id       uuid not null references public.classes (id) on delete cascade,
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  body           text not null check (char_length(body) between 1 and 1000),
  created_at     timestamptz not null default now(),
  hidden_at      timestamptz,
  hidden_by      uuid references auth.users (id) on delete set null,
  hidden_reason  text check (hidden_reason in ('teacher', 'reports', 'staff'))
);
create index class_messages_class_idx on public.class_messages (class_id, id desc);
create index class_messages_rate_idx  on public.class_messages (user_id, class_id, created_at desc);

create table public.class_message_reports (
  message_id   bigint not null references public.class_messages (id) on delete cascade,
  reporter_id  uuid not null default auth.uid() references auth.users (id) on delete cascade,
  reason       text not null check (reason in ('rude', 'spam', 'cheating', 'other')),
  at           timestamptz not null default now(),
  primary key (message_id, reporter_id)
);

alter table public.class_messages        enable row level security;
alter table public.class_message_reports enable row level security;

create function public.message_class(p_message bigint)
returns uuid
language sql stable security definer set search_path = ''
as $$
  select m.class_id from public.class_messages m
  where m.id = p_message and public.is_class_member(m.class_id);
$$;

create policy "class_messages_select" on public.class_messages
  for select to authenticated
  using ((public.is_class_member(class_id) and hidden_at is null)
         or public.is_class_teacher(class_id) or public.is_staff());
create policy "class_messages_insert_member" on public.class_messages
  for insert to authenticated
  with check (user_id = (select auth.uid()) and public.not_guest() and public.is_class_member(class_id));
create policy "class_messages_hide_teacher" on public.class_messages
  for update to authenticated
  using (public.is_class_teacher(class_id) or public.is_staff())
  with check (public.is_class_teacher(class_id) or public.is_staff());
grant select on public.class_messages to authenticated;
grant insert (class_id, body) on public.class_messages to authenticated;
grant update (hidden_at, hidden_by, hidden_reason) on public.class_messages to authenticated;

create policy "class_reports_select" on public.class_message_reports
  for select to authenticated
  using (reporter_id = (select auth.uid())
         or public.is_class_teacher(public.message_class(message_id)) or public.is_staff());
create policy "class_reports_insert" on public.class_message_reports
  for insert to authenticated
  with check (reporter_id = (select auth.uid())
              and public.is_class_member(public.message_class(message_id))
              and (select m.user_id from public.class_messages m where m.id = message_id) <> (select auth.uid()));
grant select on public.class_message_reports to authenticated;
grant insert (message_id, reason) on public.class_message_reports to authenticated;

-- Every check a message must pass, in the order the design lists (9.2).
create function public.class_messages_guard()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  mem   public.class_members;
  mode  text;
  prev  text;
begin
  select * into mem from public.class_members where class_id = new.class_id and user_id = new.user_id;
  select c.chat_mode into mode from public.classes c where c.id = new.class_id and c.archived_at is null;
  if mem.user_id is null or not public.not_guest() or mode is null or mode = 'off'
     or (mode = 'teachers_only' and mem.role <> 'teacher') then
    raise exception 'Chat is off in this class.' using errcode = 'P0001';
  end if;
  -- Every quiz is closed book (design 7.4): students cannot post while one is
  -- open in this class. Teachers still can, for announcements (R31).
  if mem.role <> 'teacher' and public.class_quiz_open(new.class_id) then
    raise exception 'Chat is paused while a quiz is open.' using errcode = 'P0001';
  end if;
  if mem.muted_until is not null and mem.muted_until > now() then
    raise exception 'You are muted until %.', to_char(mem.muted_until, 'Mon DD HH24:MI') using errcode = 'P0001';
  end if;

  if (select count(*) from public.class_messages m
      where m.user_id = new.user_id and m.class_id = new.class_id and m.created_at > now() - interval '10 seconds') >= 5
     or (select count(*) from public.class_messages m
      where m.user_id = new.user_id and m.class_id = new.class_id and m.created_at > now() - interval '1 day') >= 300 then
    raise exception 'Slow down a little.' using errcode = 'P0001';
  end if;

  -- Word by word (R23). fold_display_name strips every non-letter, spaces
  -- included, so folding the whole body would glue words together ("is
  -- lutidine"). Split first, keeping the symbols the fold reads as letters,
  -- then fold each word. A whole-word term must equal a folded word; a
  -- substring term must sit inside one folded word, never across a gap.
  if exists (
    select 1
    from regexp_split_to_table(new.body, '[^[:alnum:]@$!]+') as w(word)
    join public.display_name_blocked_terms t on t.reason = 'blocked'
    where w.word <> ''
      and ((t.whole_word and public.fold_display_name(w.word) = t.term)
        or (not t.whole_word and position(t.term in public.fold_display_name(w.word)) > 0))) then
    raise exception 'That message has a word Blueberry does not allow.' using errcode = 'P0001';
  end if;

  select m.body into prev from public.class_messages m
  where m.user_id = new.user_id and m.class_id = new.class_id and m.created_at > now() - interval '60 seconds'
  order by m.id desc limit 1;
  if prev is not null and prev = trim(new.body) then
    raise exception 'You just sent that.' using errcode = 'P0001';
  end if;

  new.body := trim(new.body);
  new.created_at := now();
  new.hidden_at := null;
  new.hidden_by := null;
  new.hidden_reason := null;
  return new;
end;
$$;
create trigger class_messages_guard before insert on public.class_messages
  for each row execute function public.class_messages_guard();

-- Three different people reporting one message hides it until a teacher looks.
create function public.class_reports_autohide()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if (select count(*) from public.class_message_reports r where r.message_id = new.message_id) >= 3 then
    update public.class_messages
    set hidden_at = now(), hidden_reason = 'reports'
    where id = new.message_id and hidden_at is null;
  end if;
  return new;
end;
$$;
create trigger class_reports_autohide after insert on public.class_message_reports
  for each row execute function public.class_reports_autohide();

-- Realtime delivers inserts to subscribers who pass the select policy.
alter publication supabase_realtime add table public.class_messages;

-- Realtime will NOT send students the update that hides a message (the row
-- then fails their policy), so open screens would keep showing it (R24). A
-- hide sends a small event on the class's private channel instead; clients
-- drop that message id when it arrives.
create function public.class_messages_hidden_broadcast()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if old.hidden_at is null and new.hidden_at is not null then
    perform realtime.send(jsonb_build_object('id', new.id), 'hidden',
                          'class-chat:' || new.class_id::text, true);
  end if;
  return new;
end;
$$;
create trigger class_messages_hidden_broadcast after update of hidden_at on public.class_messages
  for each row execute function public.class_messages_hidden_broadcast();

-- Only members of a class may listen on its private channel.
create policy "class_chat_members_receive" on realtime.messages
  for select to authenticated
  using (case when realtime.topic() ~ '^class-chat:[0-9a-f-]{36}$'
              then public.is_class_member(substring(realtime.topic() from 12)::uuid)
              else false end);

revoke execute on function public.class_messages_guard(), public.class_reports_autohide(),
  public.class_messages_hidden_broadcast() from public, anon, authenticated;
revoke execute on function public.message_class(bigint) from public, anon;
grant execute on function public.message_class(bigint) to authenticated;

-- Retention (design 9.3, owner question Q9). Needs pg_cron; scheduled when the
-- owner answers Q9:
--   select cron.schedule('class-chat-retention', '0 4 1 * *', $$
--     delete from public.class_messages m
--     using public.classes c
--     where c.id = m.class_id
--       and (m.created_at < now() - interval '365 days'
--         or (c.archived_at is not null and c.archived_at < now() - interval '90 days'));
--   $$);
