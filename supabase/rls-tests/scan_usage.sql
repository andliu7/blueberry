-- Attacks on the scan quota tables. NOT RUN: the migration is not applied.
-- Run after applying 20261222120000_scan_usage.sql, as a signed-in student
-- (set the JWT claims the way the other files in this folder do). Every
-- statement below must fail or change nothing.

-- 1. A student cannot raise their own balance.
update public.scan_quota set balance = 9 where user_id = auth.uid();          -- expect: permission denied
insert into public.scan_quota (user_id, balance) values (auth.uid(), 9);      -- expect: permission denied

-- 2. A student cannot erase or forge usage.
delete from public.scan_usage where user_id = auth.uid();                     -- expect: permission denied
insert into public.scan_usage (user_id, counted) values (auth.uid(), false);  -- expect: permission denied

-- 3. A student cannot call the spend or refund functions directly.
select * from public.scan_spend(auth.uid(), true);                            -- expect: permission denied for function
select public.scan_refund(auth.uid(), gen_random_uuid(), 'nothing');          -- expect: permission denied for function

-- 4. A student sees only their own rows.
select count(*) from public.scan_quota where user_id <> auth.uid();           -- expect: 0
select count(*) from public.scan_usage where user_id <> auth.uid();           -- expect: 0

-- 5. A student cannot see, set or lift a teacher's pause.
select count(*) from public.scan_pause;                                                    -- expect: 0
insert into public.scan_pause (ends_at) values (now() + interval '1 hour');                -- expect: new row violates row-level security policy
delete from public.scan_pause;                                                             -- expect: 0 rows deleted

-- 6. As the service role, after applying: a refund gives back only the scan it names, once.
--    select * from public.scan_spend('<student>', false);       -- note usage_id A, balance B
--    select * from public.scan_spend('<student>', false);       -- note usage_id C
--    select public.scan_refund('<student>', 'A', 'nothing');    -- expect: B (one scan back)
--    select public.scan_refund('<student>', 'A', 'nothing');    -- expect: B again (nothing more comes back)
--    select counted from public.scan_usage where id = 'C';      -- expect: true (the other request's scan is untouched)

-- 7. As the service role: the sixth blank picture in a day is refused.
--    spend and refund five times, then:
--    select ok, reason from public.scan_spend('<student>', false);   -- expect: false, 'misses'
