-- ============================================================
-- RLS TEST: the "Most missed" report
-- (migration 20261229120000_class_most_missed.sql, after 20261225150000_classrooms_join.sql)
-- ============================================================
--
-- Proves, on the database itself: nothing shows under 5 students; only a
-- teacher of that class gets rows; the rows carry no user id; a wrong choice
-- needs 2 students; tries from before joining do not count; a student cannot
-- change a first try, write one for someone else, or read anyone else's.
--
-- Plain SQL, one transaction rolled back, every check raises on failure. It
-- makes its own accounts. LOCAL stack only, never the live project:
--
--   docker exec -i supabase_db_grignard-app-source psql -U postgres -v ON_ERROR_STOP=1 < supabase/rls-tests/class_most_missed.sql
--
-- It ends with the notice "most missed RLS: all checks passed".

begin;

do $$
declare
  c uuid;
begin
  for i in 0..7 loop
    insert into auth.users (id, email) values (md5('mm' || i)::uuid, 'mm' || i || '@test.local');
  end loop;
  -- mm0 teaches class A. mm1 to mm5 are its students, mm6 is its TA, mm7 teaches class B.
  insert into public.classes (name, owner_id, join_code) values ('A', md5('mm0')::uuid, 'AAAAAA2') returning id into c;
  perform set_config('test.a', c::text, true);
  insert into public.class_members (class_id, user_id, role, joined_at)
    select c, md5('mm' || i)::uuid, case i when 0 then 'teacher' when 6 then 'ta' else 'student' end, now() - interval '1 day' from generate_series(0, 6) i;
  insert into public.classes (name, owner_id, join_code) values ('B', md5('mm7')::uuid, 'BBBBBB2') returning id into c;
  insert into public.class_members (class_id, user_id, role) values (c, md5('mm7')::uuid, 'teacher');

  -- q-five: five students, four wrong, three of them the same way. The TA's try must not count.
  insert into public.first_tries (user_id, item_kind, item_id, choice, correct)
    select md5('mm' || i)::uuid, 'question', 'q-five', case when i <= 3 then 'meta' when i = 4 then 'ortho' when i = 5 then 'para' else 'meta' end, i = 5 from generate_series(1, 6) i;
  -- q-four: four students, all wrong. Must never show.
  insert into public.first_tries (user_id, item_kind, item_id, choice, correct)
    select md5('mm' || i)::uuid, 'question', 'q-four', 'x', false from generate_series(1, 4) i;
  -- q-early: five students, but one answered before joining.
  insert into public.first_tries (user_id, item_kind, item_id, choice, correct, at)
    select md5('mm' || i)::uuid, 'question', 'q-early', 'x', false, case when i = 1 then now() - interval '2 days' else now() end from generate_series(1, 5) i;
  -- An arrow every student drew wrong in a different way: it shows, with no wrong choice named.
  insert into public.first_tries (user_id, item_kind, item_id, choice, correct)
    select md5('mm' || i)::uuid, 'arrow', 'sn2-x#0', '2e lp:a1 -> between:a1+a' || (i + 1), false from generate_series(1, 5) i;
end $$;

set local role authenticated;

select set_config('request.jwt.claims', jsonb_build_object('sub', md5('mm0')::uuid, 'role', 'authenticated')::text, true);
do $$
declare
  got text;
begin
  select string_agg(concat_ws('|', item_kind, item_id, tried, missed, wrong), ' ; ') into got
    from public.class_most_missed(current_setting('test.a')::uuid);
  if got is distinct from 'arrow|sn2-x#0|5|5|[] ; question|q-five|5|4|[{"count": 3, "choice": "meta"}]' then raise exception 'FAIL 1: the report reads %', got; end if;
  if exists (select 1 from public.first_tries) then raise exception 'FAIL 1: a teacher read the tries themselves'; end if;
end $$;

-- A teacher of another class, the TA and a student all get nothing.
do $$
begin
  for i in 1..7 loop
    if i not in (1, 6, 7) then continue; end if;
    perform set_config('request.jwt.claims', jsonb_build_object('sub', md5('mm' || i)::uuid, 'role', 'authenticated')::text, true);
    if exists (select 1 from public.class_most_missed(current_setting('test.a')::uuid)) then raise exception 'FAIL 2: mm% read the report', i; end if;
  end loop;
end $$;

-- A student: own rows only, first try only, own name only.
select set_config('request.jwt.claims', jsonb_build_object('sub', md5('mm1')::uuid, 'role', 'authenticated')::text, true);
do $$
begin
  if exists (select 1 from public.first_tries where user_id <> md5('mm1')::uuid) then raise exception 'FAIL 3: read a classmate'; end if;
  insert into public.first_tries (item_kind, item_id, choice, correct) values ('question', 'q-new', 'a', true);
  insert into public.first_tries (item_kind, item_id, choice, correct) values ('question', 'q-new', 'b', false) on conflict do nothing;
  -- The left-out arrow value fits the column's alphabet.
  insert into public.first_tries (item_kind, item_id, choice, correct) values ('arrow', 'sn2-y#0', 'left out 2e bond:b1-2 -> atom:a2', false);
  if (select choice from public.first_tries where item_id = 'q-new') <> 'a' then raise exception 'FAIL 3: a second try replaced the first'; end if;
  begin
    update public.first_tries set correct = true;
    raise exception 'FAIL 3: changed a first try';
  exception when insufficient_privilege then null; end;
  begin
    delete from public.first_tries;
    raise exception 'FAIL 3: deleted a first try';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.first_tries (user_id, item_kind, item_id, choice, correct) values (md5('mm2')::uuid, 'question', 'q-z', 'a', true);
    raise exception 'FAIL 3: wrote for someone else';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.first_tries (item_kind, item_id, choice, correct) values ('question', 'q-z', 'call me <b>', false);
    raise exception 'FAIL 3: free text got in';
  exception when check_violation then null; end;
end $$;

-- A guest session writes nothing.
select set_config('request.jwt.claims', jsonb_build_object('sub', md5('mm2')::uuid, 'role', 'authenticated', 'is_anonymous', true)::text, true);
do $$
begin
  insert into public.first_tries (item_kind, item_id, choice, correct) values ('question', 'q-guest', 'a', true);
  raise exception 'FAIL 4: a guest wrote a try';
exception when insufficient_privilege then null;
end $$;

reset role;
set local role anon;
do $$
begin
  perform public.class_most_missed(current_setting('test.a')::uuid);
  raise exception 'FAIL 5: signed out, and the report ran';
exception when insufficient_privilege then null;
end $$;
reset role;

do $$ begin raise notice 'most missed RLS: all checks passed'; end $$;
rollback;
