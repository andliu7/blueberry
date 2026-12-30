-- ============================================================
-- MOST MISSED: WHAT A CLASS GETS WRONG, WITH NO NAMES (plan part 6, 29 Dec 2026)
--
-- WRITTEN, NOT APPLIED. Apply with the owner's go-ahead, after
-- 20261225150000_classrooms_join.sql (is_class_teacher, not_guest, class_members).
--
-- Applying it is not enough to fill the report. Nothing writes to first_tries
-- yet: progress_events keeps right or wrong but not WHICH wrong answer, so the
-- lesson and the drawing screen each need one insert when a first answer is
-- checked. Until that is built the report says "Nothing yet".
--
-- THE PRIVACY RULE, and where it lives. A teacher never reads first_tries. The
-- only way to it is class_most_missed(), which returns counts, never a user id,
-- and leaves out every item fewer than 5 of the class have tried. The wrong
-- choices come back (three at most) only when 2 or more students made them.
-- WHAT IT CANNOT PROMISE. If everyone who tried an item missed it, the counts
-- say so. And a teacher who looks before and after one known student answers can
-- work out that answer. Counts are not anonymity; the join screen says what a
-- teacher sees.
--
-- IDS, NEVER TEXT. A student's browser writes these rows, and a teacher reads
-- what comes of them. So both columns take short ids in a fixed alphabet, and
-- the app looks the words up in its own content (src/game/classes/missedWords.ts).
-- "correct" is the browser's word too. This is a teaching report, not a grade.
-- ============================================================

create table public.first_tries (
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  item_kind  text not null check (item_kind in ('question', 'arrow')),
  -- A question's id, or "<reaction id>#<step, from 0>".
  item_id    text not null check (item_id ~ '^[A-Za-z0-9_.#-]{1,120}$'),
  -- One of three, written by the app (src/game/classes/firstChoice.ts):
  --   a question            the option picked: "meta"
  --   a wrong arrow         the first one's key: "2e lp:a11 -> between:a11+a4"
  --   an arrow left out     every arrow drawn is right and one is missing: "left out 2e bond:b1-2 -> atom:a2"
  -- A drawing that is right stores its first arrow's key; the report never reads the choice of a right try.
  choice     text not null check (choice ~ '^[A-Za-z0-9_.:+> -]{1,160}$'),
  correct    boolean not null,
  at         timestamptz not null default now(),
  -- One row per student per item: the first try is the only try kept.
  primary key (user_id, item_kind, item_id)
);

alter table public.first_tries enable row level security;
revoke all on public.first_tries from anon, authenticated;

-- A student reads and adds their own. No update and no delete, by policy or by
-- grant, so a first try stays the first try. Deleting the account deletes them.
create policy "first_tries_select_own" on public.first_tries
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "first_tries_insert_own" on public.first_tries
  for insert to authenticated with check ((select auth.uid()) = user_id and (select public.not_guest()));
grant select on public.first_tries to authenticated;
-- user_id and at come from their defaults and cannot be sent.
grant insert (item_kind, item_id, choice, correct) on public.first_tries to authenticated;


-- The report. Runs as its owner because no teacher may read the table.
-- Students only, and only what they tried after joining: a class does not get
-- to see what someone did before it.
create function public.class_most_missed(p_class uuid)
returns table (item_kind text, item_id text, tried int, missed int, wrong jsonb)
language sql stable security definer set search_path = ''
as $$
  with tries as (
    select t.item_kind, t.item_id, t.choice, t.correct
    from public.class_members m
    join public.first_tries t on t.user_id = m.user_id and t.at >= m.joined_at
    where m.class_id = p_class and m.role = 'student' and (select public.is_class_teacher(p_class))
  ),
  items as (
    select t.item_kind, t.item_id, count(*)::int as tried, count(*) filter (where not t.correct)::int as missed
    from tries t
    group by t.item_kind, t.item_id
    having count(*) >= 5 and count(*) filter (where not t.correct) >= 2
    order by count(*) filter (where not t.correct)::numeric / count(*) desc, count(*) desc, t.item_id
    limit 5
  )
  -- wrong: [{"choice": "meta", "count": 3}, ...], most common first, [] when no two students agreed.
  select i.item_kind, i.item_id, i.tried, i.missed, coalesce(w.list, '[]'::jsonb)
  from items i
  left join lateral (
    select jsonb_agg(jsonb_build_object('choice', c.choice, 'count', c.n) order by c.n desc, c.choice) as list
    from (
      select t.choice, count(*)::int as n
      from tries t
      where t.item_kind = i.item_kind and t.item_id = i.item_id and not t.correct
      group by t.choice
      having count(*) >= 2
      order by count(*) desc, t.choice
      limit 3
    ) c
  ) w on true
  order by i.missed::numeric / i.tried desc, i.tried desc, i.item_id;
$$;

revoke execute on function public.class_most_missed(uuid) from public, anon;
grant execute on function public.class_most_missed(uuid) to authenticated;
