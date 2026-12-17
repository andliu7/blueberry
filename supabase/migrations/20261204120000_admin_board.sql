-- ============================================================
-- THE SHARED ADMIN TASK BOARD (4 Dec 2026)
--
-- The board at #/app/admin/tasks (src/game/admin/TaskBoard.tsx) lived in one
-- browser's localStorage. Andrew and Ryan now share it. Design:
-- documentation/designs/shared-admin-board.md. Client sync:
-- src/game/admin/boardSync.ts.
--
-- STAFF ONLY. Every policy goes through public.is_staff() (role admin or
-- owner, read from profiles, filled from staff_roster; see
-- 20260815064800_grants_and_roles.sql). A student reads zero rows and every
-- write is refused.
--
-- NO DELETE. Removing a card sets deleted = true, so a deleted card stays
-- deleted for everyone and a seed card is never added back. The trigger
-- refuses to set deleted back to false, so an edit from an old copy can never
-- bring a deleted card back.
--
-- FIELD-LEVEL WRITES. The client inserts new cards (on conflict do nothing)
-- and changes existing ones with an update that names only the columns that
-- changed, so two people editing different fields of one card both keep
-- their edit. No client write is a whole-row upsert.
--
-- CONDITIONAL WRITES. Each update also names the value every changed column
-- had when the edit was made (update ... where id = X and title = 'old'), so
-- a change sent twice, or sent late after someone else changed that field,
-- matches no row and overwrites nothing.
--
-- NUMBERS. The trigger gives every new card the next BB-number under an
-- advisory lock, and num is unique, so two people adding a card at once get
-- different numbers. num is not in the update grant.
--
-- REALTIME. The cards table joins the supabase_realtime publication, so a
-- change reaches the other person at once (RLS still applies: staff only).
--
-- updated_at and updated_by are stamped by a trigger and are not in any
-- column grant, so a client cannot forge who changed a card.
--
-- NOT APPLIED by the agent that wrote it. Run it in the SQL editor. Until
-- then the board keeps working on each device, as before.
-- ============================================================


-- ------------------------------------------------------------
-- 1. Cards
-- ------------------------------------------------------------

create table public.admin_board_cards (
  id         text primary key check (id ~ '^[A-Za-z0-9_-]{1,64}$'),
  num        integer not null unique check (num > 0),
  title      text not null check (char_length(title) between 1 and 200),
  label      text not null check (char_length(label) between 1 and 40),
  col        text not null check (col in ('todo', 'doing', 'done')),
  position   double precision not null,
  due        date,
  owner      text check (owner in ('Andrew', 'Ryan', 'Claude')),
  priority   smallint check (priority between 1 and 4),
  deleted    boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null default auth.uid()
);

create function public.admin_board_stamp()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- Deleted wins: an update from an old copy cannot undelete a card.
  if tg_op = 'UPDATE' and old.deleted then
    new.deleted := true;
  end if;
  -- The next BB-number, one writer at a time, whatever number the client sent.
  if tg_op = 'INSERT' then
    perform pg_advisory_xact_lock(hashtext('public.admin_board_cards.num'));
    new.num := coalesce((select max(c.num) from public.admin_board_cards c), 0) + 1;
  end if;
  new.updated_at := now();
  new.updated_by := (select auth.uid());
  return new;
end;
$$;

create trigger admin_board_cards_stamp
  before insert or update on public.admin_board_cards
  for each row execute function public.admin_board_stamp();


-- ------------------------------------------------------------
-- 2. Seed moves already applied (SEED_MOVES in TaskBoard.tsx)
-- ------------------------------------------------------------
--
-- One row per move key. The client inserts with on conflict do nothing and
-- applies only the moves its own insert created, so each lands once.

create table public.admin_board_moves (
  key        text primary key check (key ~ '^[A-Za-z0-9_-]{1,64}$'),
  applied_at timestamptz not null default now(),
  applied_by uuid references auth.users (id) on delete set null default auth.uid()
);


-- ------------------------------------------------------------
-- 3. Row level security
-- ------------------------------------------------------------

alter table public.admin_board_cards enable row level security;
alter table public.admin_board_moves enable row level security;

create policy "admin_board_cards_select_staff" on public.admin_board_cards
  for select to authenticated using ((select public.is_staff()));
create policy "admin_board_cards_insert_staff" on public.admin_board_cards
  for insert to authenticated with check ((select public.is_staff()));
create policy "admin_board_cards_update_staff" on public.admin_board_cards
  for update to authenticated using ((select public.is_staff()))
  with check ((select public.is_staff()));

create policy "admin_board_moves_select_staff" on public.admin_board_moves
  for select to authenticated using ((select public.is_staff()));
create policy "admin_board_moves_insert_staff" on public.admin_board_moves
  for insert to authenticated with check ((select public.is_staff()));


-- ------------------------------------------------------------
-- 4. Grants
-- ------------------------------------------------------------
--
-- anon gets nothing. Writes name their columns, so updated_at, updated_by,
-- applied_at and applied_by come from the trigger and the defaults only.

revoke all on public.admin_board_cards from anon, authenticated;
revoke all on public.admin_board_moves from anon, authenticated;

grant select on public.admin_board_cards to authenticated;
grant insert (id, num, title, label, col, position, due, owner, priority, deleted)
  on public.admin_board_cards to authenticated;
-- id and num are not updatable: the client updates by id and never upserts a
-- whole row, and only the trigger numbers a card.
grant update (title, label, col, position, due, owner, priority, deleted)
  on public.admin_board_cards to authenticated;

grant select on public.admin_board_moves to authenticated;
grant insert (key) on public.admin_board_moves to authenticated;


-- ------------------------------------------------------------
-- 5. Realtime
-- ------------------------------------------------------------
--
-- Only on a Supabase project (the publication exists there). The client
-- falls back to reading every few seconds when Realtime is not on.

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.admin_board_cards;
  end if;
end
$$;
