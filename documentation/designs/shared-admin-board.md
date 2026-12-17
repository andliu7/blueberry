# Shared admin board (design, 4 Dec 2026)

Status: built to this note in round 1 of the orgo2-dec04 run. Migration written, NOT applied.
Andrew applies `supabase/migrations/20261204120000_admin_board.sql` in the SQL editor.

## Why

The task board at `#/app/admin/tasks` (`src/game/admin/TaskBoard.tsx`) and its summary card on the
admin home live in one browser's localStorage. Andrew and Ryan now split the work (Ryan: sound,
widgets, social feed; Andrew: curriculum; Claude: the rest of Orgo II), so the board has to be one
board both of them see and change, with Claude still adding and moving cards through `SEED_TASKS`
and `SEED_MOVES` in code.

## What it is

- One table of cards, readable and writable by staff only. One small table of applied seed moves.
- The client keeps the board in memory, mirrors it to localStorage, and syncs card by card.
- No realtime channel: a poll every 8 seconds while the page is visible, plus a read on focus.
  Two people on a 100-card board do not need sockets, and a poll has no publication to configure.
- When anything is missing (no Supabase build, signed out, not staff, table not applied, offline,
  any error) the board is the old device board, unchanged, and the footer says
  "Saved on this device only." When shared it says "Shared with the team."

## Data (security section)

Table `public.admin_board_cards`:

| column | type | notes |
|---|---|---|
| id | text primary key | card id: seed ids (`t4`, `kan-76`, `d38`) or client ids (`t<time><rand>`); check `^[A-Za-z0-9_-]{1,64}$` |
| num | integer not null | the BB-n number shown on the card |
| title | text not null | 1 to 200 characters |
| label | text not null | up to 40 characters |
| col | text not null | `todo`, `doing` or `done` (`column` is a reserved word in SQL) |
| position | double precision not null | order inside the column, fractional so one move writes one row |
| due | date null | |
| owner | text null | `Andrew`, `Ryan` or `Claude` |
| priority | smallint null | 1 to 4 |
| deleted | boolean not null default false | tombstone: a deleted card stays deleted for everyone and is never re-seeded |
| updated_at | timestamptz | set by trigger, never by the client |
| updated_by | uuid | `auth.uid()`, set by trigger, never by the client |

Table `public.admin_board_moves`: `key text primary key`, `applied_at`, `applied_by` (defaults:
`now()`, `auth.uid()`). A row means that `SEED_MOVES` entry has been applied to the shared board.

RLS, both tables, through the existing roster-driven helper `public.is_staff()` (role `admin` or
`owner`, from `20260815064800_grants_and_roles.sql`; the roster already makes Ryan admin):

- cards: `select`, `insert`, `update` for `authenticated` when `(select public.is_staff())`. No
  delete policy: removing a card is an update to `deleted = true`.
- moves: `select`, `insert` for staff. No update, no delete.

Grants: `revoke all` from `anon, authenticated`, then `grant select` on both tables; column grants
`insert (id, num, title, label, col, position, due, owner, priority, deleted)` and
`update (num, title, label, col, position, due, owner, priority, deleted)` on cards (no id: the client never upserts a whole row);
`insert (key)` on moves. A `before insert or update` trigger stamps `updated_at = now()` and
`updated_by = auth.uid()` so neither can be forged, and keeps `deleted = true` once set (deleted
wins: no update can bring a card back). `anon` gets nothing.

No money and no student data hang on this table. A student who flips the client's staff check
still reads and writes nothing: RLS answers zero rows and refuses the write.

## Sync rules (pure functions in `src/game/admin/boardSync.ts`, tested)

- `rowsToTasks(rows)`: drop tombstones, order by column then position.
- `assignPositions(tasks, old)`: keep every card's old position where the order still allows it
  (longest increasing run per column) and give the moved cards a midpoint. One drag writes one row.
- `changedFields(prev, next)`: field-level changes (round 2, after the critic proved whole-row
  upserts lost edits). A new card is an insert with `on conflict do nothing`; any other change is
  an update by id naming only the columns that changed (`and deleted = false` unless it is the
  deletion). Andrew renaming and Ryan moving the same card both keep their edit. Never sends
  `deleted: false`, never edits a card already deleted on the server.
- `mergeRemote(remote, pending)`: the server's board with this browser's unsent field changes laid
  over it. Deleted wins here too. `foldChange` / `remainingAfter` merge edits made while a write
  is in flight, so only what changed again is sent next.
- Conditional writes (round 3, after the critic proved a resend overwrote a newer edit). Each
  edit carries `base`, the value every changed column had when the edit was made, and is sent as
  `update ... where id = X and <col> = <base>` (`is null` for a null base). When no row matches,
  the client reads the card: a column already at the new value has landed, one someone else changed
  since keeps their value, the rest is sent again on the same terms. A card that cannot be read
  (staff role removed) counts as a failure, so the edit waits and the board shows offline. An
  insert is never rewritten; edits made after it ride on top, based on the inserted values.
- Unsent changes are kept in localStorage (`blueberry.admin.tasks.pending.v2`) by account, then by
  tab. Each tab writes only its own slot, re-reading the key first; on connect a tab takes every
  slot of its account. Resends are safe because writes are conditional. The board also flushes on
  `pagehide` and when the tab hides.
- Numbers: the trigger gives each new card the next number under an advisory lock (`num` unique,
  not updatable); the client's number is a placeholder until the insert returns.
- Live: Supabase Realtime (`postgres_changes` on the cards table, RLS applies). While subscribed
  the 8 s poll only reads about once a minute as a safety net; without Realtime it polls every 8 s.
- A seed move this browser claimed is queued as a saved unsent change, so a failed write retries.
- While connecting, the board can show this account's cached shared copy. Edits there are held
  (never saved as the device board), then replayed onto the real shared board (`replayEdits`), or
  onto the device board, keeping its own cards, if the connection fails.
- `seedRowsToAdd(rows, seeds, retired)`: seed cards whose id has never been on the shared board,
  tombstones included, numbered after the highest number. Inserted with `on conflict do nothing`,
  so two browsers seeding at once cannot duplicate a card.
- `SEED_MOVES`: the client inserts the move keys with `on conflict do nothing` and `returning`;
  only the browser whose insert created the key applies that move. So each move lands once.
- `importLocal(local, rows, seeds)`: "Bring my cards". Cards the shared board has never had are
  added at the end of their column. A shared card nobody has touched since it was seeded takes the
  local column, priority, due date, owner and title. A card someone changed, or deleted, on the
  shared board keeps the shared version. The button shows only when there is something to bring,
  and once done or dismissed it does not come back for that account on that device.

## Who is "You"

`ownerFor(profileName, email)` maps the signed-in account to `Andrew`, `Ryan` or `Claude` by first
name. The "You" tag and new cards' owner use it. Signed out or unmatched: no "You" tag, new cards
have no owner.

## Budgets

No new dependency. supabase-js is already loaded lazily through `getSupabase()`; the board is in
the admin chunk only. One Realtime channel while the board is open, plus one select of about 100
rows a minute (every 8 seconds without Realtime) while the tab is visible; writes are debounced 400 ms: new cards in one insert, then one small update per changed card.

## Tests

`src/game/test/sharedBoard.test.ts`: migration policy text (RLS on, is_staff on every policy, no
delete policy, no anon grant, column grants, trigger), positions, change detection, merge with
pending edits, seeding without duplicates, the import rules, `ownerFor`, and the offline fallback
(no client, signed out, missing table all stay on the device board).

## Not done here

- Applying the migration (Andrew). Until then every browser runs the device board as today.
- Checking shared mode against the live project: needs the migration applied first.
