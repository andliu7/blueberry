-- ============================================================
-- RLS TEST: making a class and joining it
-- (migration 20261225150000_classrooms_join.sql, accounts from supabase/seed.sql)
-- ============================================================
--
-- Proves, on the database itself: a student cannot write any class table or
-- read a join code; classmates never get a real name and a teacher gets only
-- their own class's; guests and signed-out callers are refused; the guessing
-- limit counts the failures; and turning joining off, a new code, and leaving
-- all take effect at once.
--
-- Same harness as tutoring.sql: plain SQL, one transaction rolled back, every
-- check raises on failure. Needs the seed, so run it right after a reset on the
-- LOCAL stack (never against the live project):
--
--   npx supabase db reset
--   docker exec -i supabase_db_grignard-app-source psql -U postgres -v ON_ERROR_STOP=1 < supabase/rls-tests/classrooms_join.sql
--
-- It ends with the notice "classrooms join RLS: all checks passed".
--
-- Seed ids are md5(email)::uuid. A caller is switched in with `set local role`
-- plus `request.jwt.claims`, as PostgREST does; values pass between callers in
-- `test.*` settings.

begin;

-- Callers, built once. student02 teaches because the owner put their address on
-- the list; student04 and student05 are students; student06 is the outsider.
do $$
declare
  who record;
begin
  for who in select * from (values
    ('admin', 'admin@test.local'), ('teacher', 'student02@test.local'), ('b_teacher', 'tutor.new@test.local'),
    ('s4', 'student04@test.local'), ('s5', 'student05@test.local'), ('out', 'student06@test.local')) v(k, email)
  loop
    perform set_config('test.' || who.k, jsonb_build_object(
      'sub', md5(who.email)::uuid::text, 'email', who.email, 'role', 'authenticated')::text, true);
  end loop;
  -- A guest session: a real user id, marked anonymous.
  perform set_config('test.guest', jsonb_build_object(
    'sub', md5('student01@test.local')::uuid::text, 'role', 'authenticated', 'is_anonymous', true)::text, true);
  insert into public.teacher_roster (email, note) values ('student02@test.local', 'test teacher');
  update public.profiles set display_name = 'Dr Lee', full_name = 'Dana Lee' where id = md5('student02@test.local')::uuid;
  update public.profiles set display_name = 'berry_four', full_name = 'Fay Four' where id = md5('student04@test.local')::uuid;
end $$;


-- ------------------------------------------------------------
-- 1. Who may make a class
-- ------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', current_setting('test.s4'), true);
do $$
begin
  if public.can_create_class() then raise exception 'FAIL 1: a student may create a class'; end if;
  begin
    perform public.create_class('Sneaky', '');
    raise exception 'FAIL 1: a student created a class';
  exception when insufficient_privilege then null;
  end;
end $$;

select set_config('request.jwt.claims', current_setting('test.teacher'), true);
do $$
declare
  cid uuid := public.create_class('  Orgo II  ', 'Spring 2027');
  h record;
begin
  select * into h from public.class_header(cid);
  if h.name <> 'Orgo II' or not h.i_own or not h.i_teach or not h.join_enabled or h.teacher_name <> 'Dr Lee' then
    raise exception 'FAIL 1: the new class reads wrong: %', h;
  end if;
  if h.join_code !~ '^[2-9A-HJ-KM-NP-Z]{7}$' then raise exception 'FAIL 1: a look-alike in the code %', h.join_code; end if;
  perform set_config('test.class_a', cid::text, true);
  perform set_config('test.code_a', h.join_code, true);
end $$;

-- A tutor may create without being on the list.
select set_config('request.jwt.claims', current_setting('test.b_teacher'), true);
do $$
declare
  cid uuid := public.create_class('Class B');
begin
  perform set_config('test.class_b', cid::text, true);
  perform set_config('test.code_b', (select join_code from public.class_header(cid)), true);
  raise notice 'ok 1: only staff, tutors and listed teachers make a class, and the code has no look-alikes';
end $$;


-- ------------------------------------------------------------
-- 2. Joining, and what the preview says
-- ------------------------------------------------------------
select set_config('request.jwt.claims', current_setting('test.s4'), true);
do $$
declare
  p record;
  typed text := lower(substr(current_setting('test.code_a'), 1, 3) || ' - ' || substr(current_setting('test.code_a'), 4));
begin
  select * into p from public.class_join_preview(typed);
  if p.status <> 'ok' or p.class_name <> 'Orgo II' or p.teacher_name <> 'Dr Lee'
     or p.your_full_name <> 'Fay Four' or p.your_display_name <> 'berry_four' then
    raise exception 'FAIL 2: the preview reads wrong: %', p;
  end if;
  if exists (select 1 from public.my_classes()) then raise exception 'FAIL 2: looking joined the class'; end if;
  if (select status from public.join_class(typed)) <> 'ok' then raise exception 'FAIL 2: the join did not work'; end if;
  if (select status from public.join_class(typed)) <> 'already_member' then raise exception 'FAIL 2: joined twice'; end if;
  if (select status from public.class_join_preview(typed)) <> 'already_member' then raise exception 'FAIL 2: the preview missed the membership'; end if;
  if (select count(*) from public.my_classes()) <> 1 then raise exception 'FAIL 2: my_classes is wrong'; end if;
end $$;
select set_config('request.jwt.claims', current_setting('test.s5'), true);
do $$
begin
  perform public.join_class(current_setting('test.code_a'));
  raise notice 'ok 2: a code typed with spaces, a dash and small letters joins once, and only when asked to';
end $$;


-- ------------------------------------------------------------
-- 3. Names
-- ------------------------------------------------------------
do $$
begin
  if exists (select 1 from public.class_roster(current_setting('test.class_a')::uuid) r where r.full_name is not null) then
    raise exception 'FAIL 3: a student read a real name';
  end if;
  if (select count(*) from public.class_roster(current_setting('test.class_a')::uuid)) <> 3 then
    raise exception 'FAIL 3: the student does not see the class';
  end if;
  if (select join_code from public.class_header(current_setting('test.class_a')::uuid)) is not null then
    raise exception 'FAIL 3: a student read the code from the header';
  end if;
  begin
    perform join_code from public.classes;
    raise exception 'FAIL 3: a student read join_code from the table';
  exception when insufficient_privilege then null;
  end;
end $$;
select set_config('request.jwt.claims', current_setting('test.teacher'), true);
do $$
begin
  if (select full_name from public.class_roster(current_setting('test.class_a')::uuid)
      where user_id = md5('student04@test.local')::uuid) <> 'Fay Four' then
    raise exception 'FAIL 3: the teacher does not get the real name';
  end if;
  if exists (select 1 from public.class_roster(current_setting('test.class_b')::uuid)) then
    raise exception 'FAIL 3: a teacher read another class';
  end if;
  raise notice 'ok 3: real names reach only the teacher of that class';
end $$;


-- ------------------------------------------------------------
-- 4. Outsiders and direct writes
-- ------------------------------------------------------------
select set_config('request.jwt.claims', current_setting('test.out'), true);
do $$
declare
  a uuid := current_setting('test.class_a')::uuid;
  stmt text;
begin
  if exists (select 1 from public.class_header(a)) or exists (select 1 from public.class_roster(a))
     or exists (select id from public.classes) or exists (select user_id from public.class_members) then
    raise exception 'FAIL 4: an outsider saw a class';
  end if;
  if exists (select 1 from public.class_join_attempts) then raise exception 'FAIL 4: a student read the attempts'; end if;
  foreach stmt in array array[
    format('insert into public.class_members (class_id, user_id) values (%L, auth.uid())', a),
    format('insert into public.classes (name, owner_id, join_code) values (%L, auth.uid(), %L)', 'x', '2222222'),
    'delete from public.class_members',
    'delete from public.classes',
    'update public.class_members set role = ''teacher''',
    'update public.classes set name = ''x''',
    'delete from public.class_join_attempts',
    'select * from public.teacher_roster',
    'select public.new_join_code()',
    'select * from public.class_for_code(''2222222'')',
    'truncate public.classes cascade'
  ] loop
    begin
      execute stmt;
      raise exception 'FAIL 4: allowed: %', stmt;
    exception when insufficient_privilege then null;
    end;
  end loop;
end $$;
-- A student in the class cannot turn joining off or change the code.
select set_config('request.jwt.claims', current_setting('test.s4'), true);
do $$
begin
  update public.classes set join_enabled = false where id = current_setting('test.class_a')::uuid;
  if found then raise exception 'FAIL 4: a student turned joining off'; end if;
  begin
    perform public.reset_join_code(current_setting('test.class_a')::uuid);
    raise exception 'FAIL 4: a student changed the code';
  exception when insufficient_privilege then null;
  end;
  raise notice 'ok 4: no direct writes, and nothing leaks to somebody outside the class';
end $$;


-- ------------------------------------------------------------
-- 5. Joining off, a new code, leaving
-- ------------------------------------------------------------
select set_config('request.jwt.claims', current_setting('test.teacher'), true);
update public.classes set join_enabled = false where id = current_setting('test.class_a')::uuid;
select set_config('request.jwt.claims', current_setting('test.out'), true);
do $$
declare
  p record;
begin
  select * into p from public.class_join_preview(current_setting('test.code_a'));
  if p.status <> 'join_off' or p.class_id is not null or p.class_name is not null then
    raise exception 'FAIL 5: a code that is off says too much: %', p;
  end if;
  if (select status from public.join_class(current_setting('test.code_a'))) <> 'join_off' then raise exception 'FAIL 5: joined while off'; end if;
end $$;
select set_config('request.jwt.claims', current_setting('test.teacher'), true);
do $$
declare
  a uuid := current_setting('test.class_a')::uuid;
begin
  update public.classes set join_enabled = true where id = a;
  perform set_config('test.code_new', public.reset_join_code(a), true);
  if public.leave_class(a) <> 'owner' then raise exception 'FAIL 5: the owner left'; end if;
end $$;
select set_config('request.jwt.claims', current_setting('test.out'), true);
do $$
begin
  if (select status from public.class_join_preview(current_setting('test.code_a'))) <> 'no_class' then raise exception 'FAIL 5: the old code still works'; end if;
  if (select status from public.class_join_preview(current_setting('test.code_new'))) <> 'ok' then raise exception 'FAIL 5: the new code does not work'; end if;
end $$;
select set_config('request.jwt.claims', current_setting('test.s5'), true);
do $$
declare
  a uuid := current_setting('test.class_a')::uuid;
begin
  if public.leave_class(a) <> 'ok' or public.leave_class(a) <> 'not_member' then raise exception 'FAIL 5: leaving is wrong'; end if;
  if exists (select 1 from public.class_roster(a)) or exists (select id from public.classes where id = a) then
    raise exception 'FAIL 5: someone who left still sees the class';
  end if;
  raise notice 'ok 5: off, a new code and leaving take effect at once';
end $$;


-- ------------------------------------------------------------
-- 6. The guessing limit (the outsider has 3 wrong tries from check 5)
-- ------------------------------------------------------------
select set_config('request.jwt.claims', current_setting('test.out'), true);
do $$
declare
  s text;
begin
  for i in 1..7 loop
    select status into s from public.class_join_preview('ZZZZZZ' || (i + 1));
    if s <> 'no_class' then raise exception 'FAIL 6: wrong try % said %', i, s; end if;
  end loop;
  if (select status from public.class_join_preview('ZZZZZZZ')) <> 'rate_limited' then raise exception 'FAIL 6: the 11th try got through'; end if;
  if (select status from public.join_class(current_setting('test.code_new'))) <> 'rate_limited' then
    raise exception 'FAIL 6: a right code got past the limit';
  end if;
end $$;
reset role;
do $$
begin
  if (select count(*) from public.class_join_attempts where user_id = md5('student06@test.local')::uuid and not ok) <> 10 then
    raise exception 'FAIL 6: the wrong tries were not all kept';
  end if;
  raise notice 'ok 6: ten wrong codes shut the door for an hour, for preview and join alike';
end $$;


-- ------------------------------------------------------------
-- 7. Guests and signed-out callers
-- ------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', current_setting('test.guest'), true);
do $$
begin
  if public.can_create_class() then raise exception 'FAIL 7: a guest may create'; end if;
  begin
    perform public.class_join_preview(current_setting('test.code_new'));
    raise exception 'FAIL 7: a guest previewed';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.join_class(current_setting('test.code_new'));
    raise exception 'FAIL 7: a guest joined';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
do $$
declare
  f record;
begin
  for f in select p.oid, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname in ('not_guest', 'can_create_class', 'is_class_member',
             'is_class_teacher', 'new_join_code', 'class_for_code', 'create_class', 'class_join_preview',
             'join_class', 'reset_join_code', 'leave_class', 'class_header', 'class_roster', 'my_classes')
  loop
    if has_function_privilege('anon', f.oid, 'execute') then raise exception 'FAIL 7: anon can run %', f.proname; end if;
  end loop;
  raise notice 'ok 7: guests and signed-out callers are refused everywhere';
end $$;


-- ------------------------------------------------------------
-- 8. Deleting an account
-- ------------------------------------------------------------
do $$
begin
  delete from auth.users where id = md5('student04@test.local')::uuid;
  if exists (select 1 from public.class_members where user_id = md5('student04@test.local')::uuid) then
    raise exception 'FAIL 8: a deleted student is still in the class';
  end if;
  delete from auth.users where id = md5('student02@test.local')::uuid;
  if exists (select 1 from public.classes where id = current_setting('test.class_a')::uuid) then
    raise exception 'FAIL 8: a deleted teacher left a class with nobody to run it';
  end if;
  raise notice 'ok 8: deleting an account works for a student and for a teacher';
  raise notice 'classrooms join RLS: all checks passed';
end $$;

rollback;
