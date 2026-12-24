-- Sandbox scan: the quota and the usage log for the photo reader.
--
-- NOT APPLIED. This file is ready and has not been run on any database. The
-- owner's steps are in documentation/designs/sandbox-scan.md ("Owner's steps").
--
-- The rule (owner, 17-18 Dec): a free student starts with 3 scans, gets 3 more
-- each month, unused scans roll over, and the balance never goes above 9. Pro
-- has a high monthly cap instead of a balance. A scan that returns no molecule
-- is not counted. All of it is enforced here and in the scan-molecules Edge
-- Function; the browser can read its own numbers and can change nothing.
--
-- Three tables:
--   scan_quota   one row per student: the balance and the day it was last topped up
--   scan_usage   one row per scan: when, what came of it, whether it was counted.
--                No picture, no SMILES, nothing about what was scanned.
--   scan_pause   a teacher's exam switch: a window of time when the reader is off.
--
-- A scan that reads nothing is given back, but only 5 times in 24 hours: after
-- that the reader stops for the day, so blank pictures are not free model calls.

-- ------------------------------------------------------------
-- TABLES
-- ------------------------------------------------------------

create table public.scan_quota (
  user_id     uuid primary key references auth.users (id) on delete cascade,
  -- Free scans in hand. 3 to start, never above 9, never below 0.
  balance     integer not null default 3 check (balance between 0 and 9),
  -- The day the balance was last topped up. One month after it, 3 more arrive.
  refilled_on date not null default current_date,
  created_at  timestamptz not null default now()
);

create table public.scan_usage (
  id        uuid primary key default gen_random_uuid(),
  user_id   uuid not null references auth.users (id) on delete cascade,
  at        timestamptz not null default now(),
  -- 'read' returned molecules. 'nothing' and 'failed' were given back and are not counted.
  outcome   text not null default 'read' check (outcome in ('read', 'nothing', 'failed')),
  counted   boolean not null default true,
  -- True when the student had Pro at the time, so the scan drew on the monthly cap and not the balance.
  pro       boolean not null default false
);

create index scan_usage_user_at_idx on public.scan_usage (user_id, at desc);

-- ------------------------------------------------------------
-- ROW LEVEL SECURITY: a student reads their own rows and writes nothing
-- ------------------------------------------------------------

alter table public.scan_quota enable row level security;
alter table public.scan_usage enable row level security;

create policy "scan_quota_select_own" on public.scan_quota
  for select to authenticated using ((select auth.uid()) = user_id);

create policy "scan_usage_select_own" on public.scan_usage
  for select to authenticated using ((select auth.uid()) = user_id);

-- No insert, update or delete policy for `authenticated` on either table, and
-- no such grant below: a browser is refused twice, by the missing grant and by
-- the missing policy. The same two locks the billing tables use.

grant select on public.scan_quota to authenticated;
grant select on public.scan_usage to authenticated;

-- The Edge Function's role. `service_role` skips RLS but not GRANT.
grant select, insert, update on public.scan_quota to service_role;
grant select, insert, update on public.scan_usage to service_role;

-- ------------------------------------------------------------
-- SPENDING A SCAN
-- ------------------------------------------------------------
--
-- One function, one transaction, one row lock. Two requests arriving together
-- wait for each other on the `for update`, so the last scan cannot be spent
-- twice.
--
-- p_pro is decided by the Edge Function from the entitlements table (it holds
-- the service key). Pro does not touch the balance; it is capped by counting
-- this calendar month's counted scans.

create or replace function public.scan_spend(p_user uuid, p_pro boolean default false)
returns table (ok boolean, balance_left integer, next_refill date, usage_id uuid, reason text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  q            public.scan_quota%rowtype;
  months       integer;
  pro_cap      constant integer := 100;
  -- Scans that read nothing are given back, so without a limit a blank picture is a free model call, forever.
  -- This many uncounted scans in 24 hours and the reader stops for the day.
  miss_cap     constant integer := 5;
  used_month   integer;
  misses       integer;
  new_id       uuid;
begin
  insert into public.scan_quota (user_id) values (p_user) on conflict (user_id) do nothing;
  select * into q from public.scan_quota where user_id = p_user for update;

  -- Top up: 3 for each whole month since the last top-up, capped at 9.
  months := (extract(year from age(current_date, q.refilled_on)) * 12 + extract(month from age(current_date, q.refilled_on)))::integer;
  if months > 0 then
    q.balance := least(9, q.balance + 3 * months);
    q.refilled_on := (q.refilled_on + make_interval(months => months))::date;
    update public.scan_quota set balance = q.balance, refilled_on = q.refilled_on where user_id = p_user;
  end if;

  select count(*) into misses from public.scan_usage u
    where u.user_id = p_user and not u.counted and u.at >= now() - interval '24 hours';
  if misses >= miss_cap then
    return query select false, q.balance, (current_date + 1), null::uuid, 'misses'::text;
    return;
  end if;

  if p_pro then
    select count(*) into used_month from public.scan_usage u
      where u.user_id = p_user and u.pro and u.counted and u.at >= date_trunc('month', now());
    if used_month >= pro_cap then
      return query select false, q.balance, (date_trunc('month', now()) + interval '1 month')::date, null::uuid, 'quota'::text;
      return;
    end if;
    insert into public.scan_usage (user_id, pro) values (p_user, true) returning id into new_id;
    return query select true, q.balance, null::date, new_id, null::text;
    return;
  end if;

  if q.balance <= 0 then
    return query select false, 0, (q.refilled_on + interval '1 month')::date, null::uuid, 'quota'::text;
    return;
  end if;

  update public.scan_quota set balance = q.balance - 1 where user_id = p_user;
  insert into public.scan_usage (user_id, pro) values (p_user, false) returning id into new_id;
  return query select true, q.balance - 1, (q.refilled_on + interval '1 month')::date, new_id, null::text;
end;
$$;

-- Giving a scan back when nothing was read. It gives back THE scan it is
-- handed (the id scan_spend returned to this same request), never "the newest
-- one": with two requests in flight, the newest row can be the other request's.
-- A row that is not this student's, or was already given back, changes
-- nothing. Returns the balance after.

create or replace function public.scan_refund(p_user uuid, p_usage uuid, p_outcome text default 'nothing')
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  was_pro  boolean;
  left_now integer;
begin
  update public.scan_usage
    set counted = false, outcome = case when p_outcome in ('nothing', 'failed') then p_outcome else 'nothing' end
    where id = p_usage and user_id = p_user and counted
    returning pro into was_pro;
  if found and not was_pro then
    update public.scan_quota set balance = least(9, balance + 1) where user_id = p_user;
  end if;
  select balance into left_now from public.scan_quota where user_id = p_user;
  return coalesce(left_now, 0);
end;
$$;

-- ------------------------------------------------------------
-- THE EXAM SWITCH
-- ------------------------------------------------------------
--
-- A teacher turns the photo reader off for a window of time. Today "teacher"
-- is staff (public.is_staff(), the roster's owner and admins) and a pause
-- covers every student, because classes do not exist as tables yet. When
-- Classrooms lands, class_id narrows a pause to one class; null stays
-- "everyone". The Edge Function reads this table with the service key before
-- it spends a scan, so a student cannot skip it. Staff are never paused.

create table public.scan_pause (
  id         uuid primary key default gen_random_uuid(),
  -- Reserved for Classrooms: null means every student.
  class_id   uuid,
  starts_at  timestamptz not null default now(),
  ends_at    timestamptz not null,
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at),
  -- A pause is for an exam, not for a term: at most two days.
  check (ends_at <= starts_at + interval '48 hours')
);

alter table public.scan_pause enable row level security;

create policy "scan_pause_select_staff" on public.scan_pause
  for select to authenticated using ((select public.is_staff()));
create policy "scan_pause_insert_staff" on public.scan_pause
  for insert to authenticated with check ((select public.is_staff()) and created_by = (select auth.uid()));
create policy "scan_pause_delete_staff" on public.scan_pause
  for delete to authenticated using ((select public.is_staff()));

grant select, insert, delete on public.scan_pause to authenticated;
grant select on public.scan_pause to service_role;

-- Only the Edge Function may call these. Postgres grants EXECUTE to everyone
-- by default, so it is taken away first.
revoke all on function public.scan_spend(uuid, boolean) from public, anon, authenticated;
revoke all on function public.scan_refund(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.scan_spend(uuid, boolean) to service_role;
grant execute on function public.scan_refund(uuid, uuid, text) to service_role;
