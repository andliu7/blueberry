/**
 * The shared admin board: one board for Andrew, Ryan and Claude, saved in Supabase
 * (public.admin_board_cards, migration 20261204120000_admin_board.sql). Design:
 * documentation/designs/shared-admin-board.md.
 *
 * Pure functions first (positions, change detection, merge, seeding, import), then one store
 * that the board and the admin home's summary card share. The store never throws: with no
 * Supabase build, no session, no staff role, a missing table or any read error it stays on the
 * device board (localStorage), exactly as before.
 *
 * No React here, and the Supabase client is injected, so nothing imports supabase-js at runtime.
 *
 * Where you see it: #/app/admin/tasks and the Tasks card on #/app/admin/home. This file has
 * no screen; it is what keeps those two in step with the server.
 * Points to: TaskBoard.tsx (only for the shape of a card). The Supabase client is handed in.
 * Used by: TaskBoard.tsx (makes the one store) and src/game/test/sharedBoard.test.ts.
 * Stored in:
 *   Supabase table "admin_board_cards"   the shared cards, one row each
 *   Supabase table "admin_board_moves"   which one-time seed moves and title updates have been applied
 *   localStorage "blueberry.admin.tasks.shared.v1"    last copy of the shared board, shown while connecting
 *   localStorage "blueberry.admin.tasks.pending.v2"   changes not yet sent
 *   localStorage "blueberry.admin.tasks.imported.v1"  accounts that answered "Bring my cards"
 * The device-only board ("blueberry.admin.tasks.v2") is read and written by TaskBoard.tsx.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Column, Priority, Task } from "./TaskBoard";

/** The two Supabase table names, and the three people a card can belong to. */
export const CARDS_TABLE = "admin_board_cards";
export const MOVES_TABLE = "admin_board_moves";
export const BOARD_OWNERS = ["Andrew", "Ryan", "Claude"] as const;
export type BoardOwner = (typeof BOARD_OWNERS)[number];

// GAP is the space left between two cards' positions, so a card can be dropped between them
// without renumbering the rest. POLL_MS is how often the board reads the server again.
// DEBOUNCE_MS is the short wait after an edit before sending, so quick edits go as one.
const GAP = 1024;
const POLL_MS = 8000;
const DEBOUNCE_MS = 400;
// The localStorage key names (the header says what each holds).
const CACHE_KEY = "blueberry.admin.tasks.shared.v1";
const IMPORTED_KEY = "blueberry.admin.tasks.imported.v1";
const PENDING_KEY = "blueberry.admin.tasks.pending.v2";
/** With Realtime on, a safety read every this many poll ticks (8 s x 8, about a minute). */
const LIVE_POLL_EVERY = 8;
const COLS: readonly Column[] = ["todo", "doing", "done"];

/** One row of admin_board_cards as the client writes it (updated_at and updated_by come from the trigger). */
export interface CardRow {
  id: string;
  num: number;
  title: string;
  label: string;
  col: Column;
  position: number;
  due: string | null;
  owner: string | null;
  priority: Priority | null;
  deleted: boolean;
}
/** A one-time move of a seed card to a column. `key` names the move so it is applied only once. */
export interface SeedMove {
  key: string;
  id: string;
  column: Column;
}
/**
 * A one-time title update for a seed card: it takes its current seed title, but only while its
 * title still reads `from`. `key` names the update so it is applied only once.
 */
export interface SeedRename {
  key: string;
  id: string;
  from: string;
}

// ---------------------------------------------------------------- pure functions

/** "Andrew", "Ryan" or "Claude" for the signed-in account, by first name, else by email. */
export function ownerFor(profileName: string | null | undefined, email: string | null | undefined): BoardOwner | null {
  const first = (profileName ?? "").trim().split(/\s+/)[0]?.toLowerCase() ?? "";
  const byName = BOARD_OWNERS.find((o) => o.toLowerCase() === first);
  if (byName) return byName;
  const local = (email ?? "").toLowerCase().split("@")[0] ?? "";
  return BOARD_OWNERS.find((o) => local.startsWith(o.toLowerCase())) ?? null;
}

// Keep an owner only if it is one of the three known names.
const asOwner = (o: string | null | undefined): string | null => (o && (BOARD_OWNERS as readonly string[]).includes(o) ? o : null);

/** A board card as a database row. `position` is its sort number within its column. */
export function taskToRow(t: Task, position: number): CardRow {
  return { id: t.id, num: t.num ?? 1, title: t.title, label: t.label, col: t.column, position, due: t.due, owner: asOwner(t.owner), priority: t.pri ?? null, deleted: false };
}
/** A database row as a board card. */
export function rowToTask(r: CardRow): Task {
  const t: Task = { id: r.id, num: r.num, title: r.title, label: r.label, column: r.col, due: r.due };
  if (r.owner) t.owner = r.owner;
  if (r.priority) t.pri = r.priority;
  return t;
}

/** The board a set of rows draws: no tombstones, each column in position order. */
export function rowsToTasks(rows: Iterable<CardRow>): Task[] {
  const live = [...rows].filter((r) => !r.deleted && COLS.includes(r.col));
  return COLS.flatMap((c) =>
    live
      .filter((r) => r.col === c)
      .sort((a, b) => a.position - b.position || a.id.localeCompare(b.id))
      .map(rowToTask),
  );
}

/** Indices of a longest strictly increasing run in `xs` (undefined entries never count). */
function longestRun(xs: readonly (number | undefined)[]): Set<number> {
  const tails: number[] = []; // index into xs of the smallest tail of each length
  const prev = new Array<number>(xs.length).fill(-1);
  xs.forEach((x, i) => {
    if (x === undefined) return;
    let lo = 0;
    let hi = tails.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (xs[tails[mid]!]! < x) lo = mid + 1;
      else hi = mid;
    }
    if (lo > 0) prev[i] = tails[lo - 1]!;
    tails[lo] = i;
  });
  const keep = new Set<number>();
  let at = tails.length ? tails[tails.length - 1]! : -1;
  while (at >= 0) {
    keep.add(at);
    at = prev[at]!;
  }
  return keep;
}

/**
 * A position for every card. A card keeps its old position wherever the new order allows it, so a
 * drag rewrites only the card that moved; the moved ones take a value between their neighbours.
 */
export function assignPositions(tasks: readonly Task[], old: ReadonlyMap<string, Pick<CardRow, "col" | "position">>): Map<string, number> {
  const out = new Map<string, number>();
  for (const c of COLS) {
    const ids = tasks.filter((t) => t.column === c).map((t) => t.id);
    const was = ids.map((id) => {
      const o = old.get(id);
      return o && o.col === c ? o.position : undefined;
    });
    const keep = longestRun(was);
    let i = 0;
    let before: number | null = null;
    while (i < ids.length) {
      if (keep.has(i)) {
        before = was[i]!;
        out.set(ids[i]!, before);
        i++;
        continue;
      }
      let j = i;
      while (j < ids.length && !keep.has(j)) j++;
      const after = j < ids.length ? was[j]! : null;
      const k = j - i;
      for (let n = 1; n <= k; n++) {
        const v: number =
          before !== null && after !== null ? before + ((after - before) * n) / (k + 1) : before !== null ? before + GAP * n : after !== null ? after - GAP * (k - n + 1) : GAP * n;
        out.set(ids[i + n - 1]!, v);
      }
      i = j;
    }
  }
  return out;
}

// True when two rows hold the same value in every column.
const sameRow = (a: CardRow, b: CardRow): boolean =>
  a.num === b.num && a.title === b.title && a.label === b.label && a.col === b.col && a.position === b.position && a.due === b.due && a.owner === b.owner && a.priority === b.priority && a.deleted === b.deleted;

type Fields = Omit<CardRow, "id">;
/** The columns an edit can change. Not num: the server numbers a card once, on insert. */
const FIELDS = ["title", "label", "col", "position", "due", "owner", "priority", "deleted"] as const satisfies readonly (keyof Fields)[];

/**
 * One card's unsent change. A new card carries `insert` (sent as insert, on conflict do nothing);
 * edits are `set`, only the columns that changed, and `base`, the value each of those columns had
 * when the edit was made. An edit is sent as `update ... where id = X and <col> = <base>`, so
 * sending it twice, or late after someone else changed that column, overwrites nothing. Two people
 * editing different fields of one card both keep their edit, the way Linear merges per field.
 */
export interface CardChange {
  id: string;
  insert?: CardRow;
  set: Partial<Fields>;
  base?: Partial<Fields>;
}

/** A row with a change laid over it. Deleted wins: a change never brings a deleted card back. */
export function applyChange(row: CardRow, ch: CardChange): CardRow {
  const out = { ...row, ...ch.set };
  out.deleted = row.deleted || !!ch.set.deleted;
  return out;
}

/** The columns where `next` differs from `was`, with `was`'s values as the base. Never `deleted: false`: only a deletion is sent. */
function diffFields(was: CardRow, next: CardRow): { set: Partial<Fields>; base: Partial<Fields> } {
  const set: Record<string, unknown> = {};
  const base: Record<string, unknown> = {};
  for (const k of FIELDS)
    if (was[k] !== next[k] && (k !== "deleted" || next.deleted)) {
      set[k] = next[k];
      base[k] = was[k];
    }
  return { set: set as Partial<Fields>, base: base as Partial<Fields> };
}
// Wrap a set of changed columns as a change, or give null when nothing changed.
const edit = (id: string, d: { set: Partial<Fields>; base: Partial<Fields> }): CardChange | null => (Object.keys(d.set).length > 0 ? { id, set: d.set, base: d.base } : null);

/** The changes that make the server match `next`: new cards, changed columns of the others, and a deletion for each card that went away. */
export function changedFields(base: ReadonlyMap<string, CardRow>, next: readonly Task[]): CardChange[] {
  const pos = assignPositions(next, base);
  const out: CardChange[] = [];
  const seen = new Set<string>();
  for (const t of next) {
    seen.add(t.id);
    const row = taskToRow(t, pos.get(t.id)!);
    const was = base.get(t.id);
    if (!was) {
      out.push({ id: t.id, insert: row, set: {} });
      continue;
    }
    if (was.deleted) continue; // deleted on the server: an old copy cannot bring it back
    const ch = edit(t.id, diffFields(was, { ...row, num: was.num }));
    if (ch) out.push(ch);
  }
  for (const [id, r] of base) if (!seen.has(id) && !r.deleted) out.push({ id, set: { deleted: true }, base: { deleted: false } });
  return out;
}

/** changedFields as whole rows, for reading what the board will look like (never what is sent). */
export function changedRows(base: ReadonlyMap<string, CardRow>, next: readonly Task[]): CardRow[] {
  return changedFields(base, next).map((ch) => (ch.insert ? applyChange(ch.insert, ch) : applyChange(base.get(ch.id)!, ch)));
}

/**
 * Two unsent changes to one card as one: later values win, the earlier base wins (it is what the
 * server had). An insert is never rewritten: edits made after it ride in `set`, based on the
 * inserted values, so an insert that already landed once is never resent with newer values.
 */
export function foldChange(a: CardChange | undefined, b: CardChange): CardChange {
  if (!a) return b;
  const insert = a.insert ?? b.insert;
  const out: CardChange = { id: a.id, set: { ...a.set, ...b.set }, base: { ...(b.base ?? {}), ...(a.base ?? {}) } };
  if (insert) out.insert = insert;
  return out;
}

/**
 * What is still unsent once `sent` landed and `now` is the change waiting for this card: the
 * columns that changed again since, based on what the server now holds (`server`), or nothing.
 */
export function remainingAfter(sent: CardChange, now: CardChange, server?: CardRow | null): CardChange | null {
  if (now === sent) return null;
  const set: Record<string, unknown> = {};
  const base: Record<string, unknown> = {};
  for (const k of Object.keys(now.set) as (keyof Fields)[]) {
    const wasSent = k in sent.set;
    if (wasSent && now.set[k] === sent.set[k]) continue;
    set[k] = now.set[k];
    const b = wasSent ? (server ? server[k] : sent.set[k]) : now.base?.[k];
    if (b !== undefined) base[k] = b;
  }
  return Object.keys(set).length > 0 ? { id: now.id, set: set as Partial<Fields>, base: base as Partial<Fields> } : null;
}

/** Whole rows (seeding, a seed move, an import) as changes against `base`: an insert for a new card, else only the columns that differ. */
export function rowsToChanges(base: ReadonlyMap<string, CardRow>, rows: readonly CardRow[]): CardChange[] {
  const out: CardChange[] = [];
  for (const r of rows) {
    const was = base.get(r.id);
    if (!was) out.push({ id: r.id, insert: r, set: {} });
    else if (!was.deleted) {
      const ch = edit(r.id, diffFields(was, r));
      if (ch) out.push(ch);
    }
  }
  return out;
}

/**
 * Unsent changes saved by every tab of every account on this device, by account then by tab.
 * Each tab writes only its own slot, so one tab never erases another's unsent edits.
 */
export type PendingStore = Record<string, Record<string, CardChange[]>>;

/**
 * Read the saved unsent changes from their localStorage text. Anything malformed is dropped
 * rather than trusted.
 */
export function parsePending(raw: string | null): PendingStore {
  try {
    const v = JSON.parse(raw ?? "null") as unknown;
    if (!v || typeof v !== "object" || Array.isArray(v)) return {};
    const out: PendingStore = {};
    for (const [who, tabs] of Object.entries(v as Record<string, unknown>)) {
      if (!tabs || typeof tabs !== "object") continue;
      for (const [tab, list] of Object.entries(tabs as Record<string, unknown>)) {
        if (!Array.isArray(list)) continue;
        const ok = list.filter((c): c is CardChange => !!c && typeof c === "object" && typeof (c as CardChange).id === "string" && !!(c as CardChange).set && typeof (c as CardChange).set === "object");
        if (ok.length > 0) (out[who] ??= {})[tab] = ok;
      }
    }
    return out;
  } catch {
    return {};
  }
}

/** `all` with this tab's slot set to `changes` (removed when empty). Other tabs and accounts are kept. */
export function withSlot(all: PendingStore, who: string, tab: string, changes: readonly CardChange[]): PendingStore {
  const out: PendingStore = { ...all, [who]: { ...(all[who] ?? {}) } };
  if (changes.length > 0) out[who]![tab] = [...changes];
  else delete out[who]![tab];
  if (Object.keys(out[who]!).length === 0) delete out[who];
  return out;
}

/** Every slot of one account folded into one change per card, and the store without them. */
export function takeAccount(all: PendingStore, who: string): { changes: CardChange[]; rest: PendingStore } {
  const merged = new Map<string, CardChange>();
  for (const list of Object.values(all[who] ?? {})) for (const ch of list) merged.set(ch.id, foldChange(merged.get(ch.id), ch));
  const rest = { ...all };
  delete rest[who];
  return { changes: [...merged.values()], rest };
}

/** The server's board, with this browser's unsent changes laid over it until they land. */
export function mergeRemote(remote: Iterable<CardRow>, pending: ReadonlyMap<string, CardChange>): Map<string, CardRow> {
  const out = new Map<string, CardRow>();
  for (const r of remote) out.set(r.id, r);
  for (const [id, ch] of pending) {
    const base = out.get(id) ?? ch.insert;
    if (base) out.set(id, applyChange(base, ch));
  }
  return out;
}

/**
 * Edits made to `base` (what was on screen) that ended up as `edited`, replayed onto `current`
 * (the board as it really is). Cards only `current` has stay as they are; a card removed in the
 * edit is removed; changed fields carry over; new cards, and cards moved or reordered, land after
 * the card that came before them in the edit.
 */
export function replayEdits(base: readonly Task[], edited: readonly Task[], current: readonly Task[]): Task[] {
  const b = new Map(base.map((t) => [t.id, t]));
  const e = new Map(edited.map((t) => [t.id, t]));
  const prevIn = (list: readonly Task[], t: Task): string | null => {
    const col = list.filter((x) => x.column === t.column);
    const i = col.findIndex((x) => x.id === t.id);
    return i > 0 ? col[i - 1]!.id : null;
  };
  const keys = ["title", "label", "due", "owner", "pri", "column"] as const;
  const moved = new Set<string>();
  const cols = new Map<Column, Task[]>(COLS.map((c) => [c, []]));
  for (const t of current) {
    const was = b.get(t.id);
    const now = e.get(t.id);
    if (was && !now) continue;
    let out = t;
    if (was && now) {
      const patch: Partial<Task> = {};
      for (const k of keys) if (was[k] !== now[k]) (patch as Record<string, unknown>)[k] = now[k];
      out = { ...t, ...patch };
      if (was.column !== now.column || prevIn(base, was) !== prevIn(edited, now)) moved.add(t.id);
    }
    if (!moved.has(t.id)) cols.get(out.column)?.push(out);
    else e.set(t.id, out);
  }
  const have = new Set(current.map((t) => t.id));
  for (const t of edited) {
    if (!moved.has(t.id) && (b.has(t.id) || have.has(t.id))) continue;
    const card = e.get(t.id)!;
    const list = cols.get(card.column);
    if (!list) continue;
    const prev = prevIn(edited, t);
    const at = prev === null ? 0 : list.findIndex((x) => x.id === prev) + 1 || list.length;
    list.splice(at, 0, card);
  }
  return COLS.flatMap((c) => cols.get(c)!);
}

// The largest position in a column, so a new card can go after it.
const colEnd = (rows: Iterable<CardRow>, c: Column): number => {
  let m = 0;
  for (const r of rows) if (r.col === c && !r.deleted) m = Math.max(m, r.position);
  return m;
};
// The highest card number in use, so a new card gets the next one.
const maxNum = (rows: Iterable<CardRow>): number => {
  let m = 0;
  for (const r of rows) m = Math.max(m, r.num);
  return m;
};

/** Seed cards the shared board has never had (a tombstone counts as had), numbered after the highest number. */
export function seedRowsToAdd(rows: readonly CardRow[], seeds: readonly Task[], retired: ReadonlySet<string>): CardRow[] {
  const have = new Set(rows.map((r) => r.id));
  let n = maxNum(rows);
  const ends = new Map(COLS.map((c) => [c, colEnd(rows, c)] as const));
  return seeds
    .filter((s) => !have.has(s.id) && !retired.has(s.id))
    .map((s) => {
      const p = ends.get(s.column)! + GAP;
      ends.set(s.column, p);
      return taskToRow({ ...s, num: ++n }, p);
    });
}

/** The column a seed card has once every SEED_MOVES entry for it is applied. */
function seededColumn(seed: Task, moves: readonly SeedMove[]): Column {
  let c = seed.column;
  for (const m of moves) if (m.id === seed.id) c = m.column;
  return c;
}

/** True when nobody has changed this card on the shared board since it was seeded. */
export function untouchedSeed(row: CardRow, seeds: readonly Task[], moves: readonly SeedMove[]): boolean {
  const s = seeds.find((x) => x.id === row.id);
  if (!s || row.deleted) return false;
  return row.title === s.title && row.label === s.label && row.owner === asOwner(s.owner) && row.priority === (s.pri ?? null) && row.due === null && row.col === seededColumn(s, moves);
}

/**
 * "Bring my cards": the rows that put this device's board into the shared one. Cards the shared
 * board never had are added at the end of their column. A seed card nobody touched on the shared
 * board takes this device's column, priority, date, owner and title. A card someone changed or
 * deleted there keeps the shared version. Never deletes anything.
 */
export function importRows(local: readonly Task[], rows: readonly CardRow[], seeds: readonly Task[], moves: readonly SeedMove[]): CardRow[] {
  const byId = new Map(rows.map((r) => [r.id, r]));
  let n = maxNum(rows);
  const ends = new Map(COLS.map((c) => [c, colEnd(rows, c)] as const));
  const out: CardRow[] = [];
  for (const t of local) {
    const r = byId.get(t.id);
    if (!r) {
      const p = ends.get(t.column)! + GAP;
      ends.set(t.column, p);
      out.push(taskToRow({ ...t, num: ++n }, p));
      continue;
    }
    if (!untouchedSeed(r, seeds, moves)) continue;
    const moved = r.col !== t.column;
    let position = r.position;
    if (moved) {
      position = ends.get(t.column)! + GAP;
      ends.set(t.column, position);
    }
    const next: CardRow = { ...r, title: t.title, label: t.label, col: t.column, position, due: t.due, owner: asOwner(t.owner), priority: t.pri ?? null };
    if (!sameRow(r, next)) out.push(next);
  }
  return out;
}

// ---------------------------------------------------------------- the store

/** device: this browser only. connecting: first read. shared: the team board. */
export type BoardMode = "device" | "connecting" | "shared";
/** What the screen is given to draw. */
export interface BoardSnapshot {
  tasks: Task[];
  mode: BoardMode;
  /** Shared, but the last read or write failed: changes wait here and retry. */
  offline: boolean;
  /** How many of this device's cards "Bring my cards" would add or update; 0 hides the button. */
  importable: number;
}

// The two storage calls the store needs. Tests pass a fake one.
type Store = Pick<Storage, "getItem" | "setItem">;
/**
 * What the store is handed when it is made (by TaskBoard.tsx): how to read and save the
 * device board, the seed cards and moves, and how to get the Supabase client.
 */
export interface BoardStoreConfig {
  loadLocal: () => Task[];
  saveLocal: (tasks: Task[]) => void;
  seeds: readonly Task[];
  moves: readonly SeedMove[];
  /** Title updates for seed cards. Their keys share the moves table. None when left out. */
  renames?: readonly SeedRename[];
  retired: ReadonlySet<string>;
  getClient: () => Promise<SupabaseClient | null>;
  storage?: Store;
  pollMs?: number;
  debounceMs?: number;
  /** This tab's slot in the saved unsent changes. Random by default. */
  tabId?: string;
}
/** What the store offers back to the screen. */
export interface BoardStore {
  getSnapshot(): BoardSnapshot;
  subscribe(fn: () => void): () => void;
  setTasks(update: Task[] | ((all: Task[]) => Task[])): void;
  /** Start sync for a signed-in account, or go back to the device board with null. Returns when the first read settles. */
  connect(userId: string | null): Promise<void>;
  importLocal(): Promise<number>;
  dismissImport(): void;
  /** Send unsent changes now; resolves true when nothing is left waiting. */
  flush(): Promise<boolean>;
  /** Read the shared board now. */
  pull(): Promise<void>;
  /** True while Supabase Realtime is delivering changes (the poll then only runs as a safety net). */
  isLive(): boolean;
}

// The columns read from the cards table.
const SELECT = "id,num,title,label,col,position,due,owner,priority,deleted";
// A Supabase call worked when it came back with no error.
const ok = (e: unknown): boolean => e === null || e === undefined;
// Read and write storage without ever throwing (a private window can block it).
function safeGet(s: Store | undefined, k: string): string | null {
  try {
    return s?.getItem(k) ?? null;
  } catch {
    return null;
  }
}
function safeSet(s: Store | undefined, k: string, v: string): void {
  try {
    s?.setItem(k, v);
  } catch {
    /* storage blocked: still works for this visit */
  }
}
function defaultStorage(): Store | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}
// Check that something from the server or from Realtime really has the shape of a card row.
function validRow(r: unknown): r is CardRow {
  return !!r && typeof r === "object" && typeof (r as CardRow).id === "string" && typeof (r as CardRow).title === "string" && COLS.includes((r as CardRow).col) && typeof (r as CardRow).position === "number";
}
function validRows(data: unknown): CardRow[] {
  return Array.isArray(data) ? data.filter(validRow) : [];
}

/** One change after a send: did it settle, and the server's row for the card if one came back. */
interface Outcome {
  ch: CardChange;
  ok: boolean;
  row?: CardRow;
}
type Channel = ReturnType<SupabaseClient["channel"]>;

/**
 * Make the board store. TaskBoard.tsx makes one per page load and keeps it. It starts on the
 * device board and moves to the shared one when connect() succeeds.
 */
export function createBoardStore(cfg: BoardStoreConfig): BoardStore {
  const storage = cfg.storage ?? defaultStorage();
  const pollMs = cfg.pollMs ?? POLL_MS;
  const debounceMs = cfg.debounceMs ?? DEBOUNCE_MS;
  const tab = cfg.tabId ?? `tab${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  let snap: BoardSnapshot = { tasks: cfg.loadLocal(), mode: "device", offline: false, importable: 0 };
  const listeners = new Set<() => void>();
  // `user` is the signed-in account id. `gen` goes up by one on every connect, so a slow reply
  // that belongs to an older connect can be told apart and ignored.
  let user: string | null = null;
  let gen = 0;
  let client: SupabaseClient | null = null;
  /** The server's rows as last read, plus every write that landed since. */
  let known = new Map<string, CardRow>();
  /** Changes made here and not yet confirmed, one per card. Kept in storage too, so a reload or a closed tab loses nothing. */
  const pending = new Map<string, CardChange>();
  /** While connecting with the shared copy on screen: that copy, and the board after any edits to it. */
  let shownBase: Task[] | null = null;
  let shownEdited: Task[] | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let poll: ReturnType<typeof setInterval> | null = null;
  let channel: Channel | null = null;
  let live = false;
  let ticks = 0;
  let flushing: Promise<boolean> | null = null;

  // Change what the screen sees and tell every listener to redraw.
  const emit = (patch: Partial<BoardSnapshot>) => {
    snap = { ...snap, ...patch };
    for (const l of listeners) l();
  };
  // The board as it should look: the server's rows with the unsent changes on top.
  const effective = () => mergeRemote(known.values(), pending);
  /** Write this tab's slot, re-reading the stored value first so other tabs' and accounts' slots stay. */
  const savePending = () => {
    if (!user) return;
    safeSet(storage, PENDING_KEY, JSON.stringify(withSlot(parsePending(safeGet(storage, PENDING_KEY)), user, tab, [...pending.values()])));
  };
  /** Take every slot this account left on the device (closed tabs, other tabs) into this tab. */
  const adoptPending = (who: string): CardChange[] => {
    const { changes, rest } = takeAccount(parsePending(safeGet(storage, PENDING_KEY)), who);
    if (changes.length > 0) safeSet(storage, PENDING_KEY, JSON.stringify(rest));
    return changes;
  };
  // Add changes to the waiting list, merging with any already waiting for the same card.
  const queue = (changes: readonly CardChange[]) => {
    for (const ch of changes) pending.set(ch.id, foldChange(pending.get(ch.id), ch));
    if (changes.length > 0) savePending();
  };
  // The accounts that already answered the "Bring my cards" offer on this device.
  const importedBy = (): string[] => {
    try {
      const v = JSON.parse(safeGet(storage, IMPORTED_KEY) ?? "[]") as unknown;
      return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
    } catch {
      return [];
    }
  };
  // How many cards the offer would bring. 0 once this account has answered.
  const countImportable = (): number => (user && !importedBy().includes(user) ? importRows(cfg.loadLocal(), [...effective().values()], cfg.seeds, cfg.moves).length : 0);
  // Draw the shared board and keep a copy for the next visit.
  const showShared = (patch: Partial<BoardSnapshot> = {}) => {
    const tasks = rowsToTasks(effective().values());
    safeSet(storage, CACHE_KEY, JSON.stringify({ user, tasks }));
    emit({ tasks, mode: "shared", ...patch });
  };
  // Stop everything that runs in the background: the send timer, the poll and the Realtime channel.
  const stopTimers = () => {
    if (timer !== null) clearTimeout(timer);
    if (poll !== null) clearInterval(poll);
    timer = null;
    poll = null;
    if (channel && client) {
      try {
        void client.removeChannel(channel);
      } catch {
        /* already gone */
      }
    }
    channel = null;
    live = false;
  };
  // Go back to the device board. Used when signed out, or when anything about the shared board fails.
  const toDevice = () => {
    stopTimers();
    client = null;
    known = new Map();
    pending.clear();
    let tasks = cfg.loadLocal();
    // Edits made to the shared copy while connecting go onto this device's own board, never over it.
    if (shownBase && shownEdited) {
      tasks = replayEdits(shownBase, shownEdited, tasks);
      cfg.saveLocal(tasks);
    }
    shownBase = shownEdited = null;
    emit({ tasks, mode: "device", offline: false, importable: 0 });
  };

  // Read every card row. Null means the read failed.
  const read = async (c: SupabaseClient): Promise<CardRow[] | null> => {
    try {
      const { data, error } = await c.from(CARDS_TABLE).select(SELECT);
      return ok(error) ? validRows(data) : null;
    } catch {
      return null;
    }
  };
  // Read only the cards with these ids.
  const readIds = async (c: SupabaseClient, ids: string[]): Promise<CardRow[] | null> => {
    if (ids.length === 0) return [];
    try {
      const { data, error } = await c.from(CARDS_TABLE).select(SELECT).in("id", ids);
      return ok(error) ? validRows(data) : null;
    } catch {
      return null;
    }
  };
  /** New cards: insert, on conflict do nothing, so a card is never written over. Returns the rows the server holds for them, or null. */
  const insert = async (c: SupabaseClient, rows: CardRow[]): Promise<CardRow[] | null> => {
    if (rows.length === 0) return [];
    try {
      const { data, error } = await c.from(CARDS_TABLE).upsert(rows, { onConflict: "id", ignoreDuplicates: true }).select(SELECT);
      if (!ok(error)) return null;
      const got = validRows(data);
      // A card already there (an earlier send landed, or a seed another browser added) returns nothing: read it.
      const missing = rows.map((r) => r.id).filter((id) => !got.some((g) => g.id === id));
      const rest = await readIds(c, missing);
      return rest === null ? null : [...got, ...rest];
    } catch {
      return null;
    }
  };
  /**
   * One card's changed columns, only where each still holds its base value. When no row matches,
   * read the card: a column already at the new value has landed, one someone else changed since is
   * theirs (their newer edit wins), and the rest is sent again on the same terms. A card that cannot
   * be read (no staff role any more, or gone) is a failure, so the change waits instead of vanishing.
   */
  const update = async (c: SupabaseClient, id: string, set0: Partial<Fields>, base0: Partial<Fields>): Promise<{ ok: boolean; row?: CardRow }> => {
    let set: Record<string, unknown> = { ...set0 };
    let base: Record<string, unknown> = { ...base0 };
    try {
      for (let attempt = 0; attempt < 3; attempt++) {
        let q = c.from(CARDS_TABLE).update(set).eq("id", id);
        if (!("deleted" in set)) q = q.eq("deleted", false);
        for (const k of Object.keys(set)) {
          const v = base[k];
          if (v === undefined) continue;
          q = v === null ? q.is(k, null) : q.eq(k, v);
        }
        const { data, error } = await q.select(SELECT);
        if (!ok(error)) return { ok: false };
        const hit = validRows(data)[0];
        if (hit) return { ok: true, row: hit };
        const cur = (await readIds(c, [id]))?.[0];
        if (!cur) return { ok: false };
        if (cur.deleted) return { ok: true, row: cur };
        const nextSet: Record<string, unknown> = {};
        const nextBase: Record<string, unknown> = {};
        for (const k of Object.keys(set)) {
          const now = (cur as unknown as Record<string, unknown>)[k];
          if (now === set[k]) continue;
          if (base[k] !== undefined && now !== base[k]) continue;
          nextSet[k] = set[k];
          if (base[k] !== undefined) nextBase[k] = base[k];
        }
        if (Object.keys(nextSet).length === 0) return { ok: true, row: cur };
        set = nextSet;
        base = nextBase;
      }
    } catch {
      return { ok: false };
    }
    return { ok: false };
  };
  /** Send changes: new cards first, then each card's edits. */
  const send = async (c: SupabaseClient, changes: readonly CardChange[]): Promise<Outcome[]> => {
    const inserts = changes.filter((ch) => ch.insert);
    const placed = inserts.length > 0 ? await insert(c, inserts.map((ch) => ch.insert!)) : [];
    const rowOf = new Map((placed ?? []).map((r) => [r.id, r]));
    return Promise.all(
      changes.map(async (ch): Promise<Outcome> => {
        const row = rowOf.get(ch.id);
        if (ch.insert && !row) return { ch, ok: false };
        if (Object.keys(ch.set).length === 0) return { ch, ok: true, row };
        const r = await update(c, ch.id, ch.set, ch.base ?? {});
        return { ch, ok: r.ok, row: r.row ?? row };
      }),
    );
  };

  // Send everything that is waiting, now. If a send is already running, wait for it and go
  // again. Afterwards keep only what still has not landed.
  const flush = (): Promise<boolean> => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
    if (flushing) return flushing.then(() => flush());
    const c = client;
    if (!c || pending.size === 0) return Promise.resolve(pending.size === 0);
    const my = gen;
    const sent = [...pending.values()];
    flushing = send(c, sent).then((outcomes) => {
      flushing = null;
      if (my !== gen) return false;
      let fresh = false;
      for (const o of outcomes) {
        if (o.row) {
          known.set(o.row.id, o.row);
          fresh = true;
        }
        const now = pending.get(o.ch.id);
        if (!o.ok) {
          // The card is on the server now, only its edits wait: drop the insert so it is never resent.
          if (o.row && now?.insert) {
            const rest: CardChange = { id: now.id, set: now.set, base: now.base ?? {} };
            if (Object.keys(rest.set).length > 0) pending.set(now.id, rest);
            else pending.delete(now.id);
          }
          continue;
        }
        const rest = now ? remainingAfter(o.ch, now, known.get(o.ch.id)) : null;
        if (rest) pending.set(o.ch.id, rest);
        else pending.delete(o.ch.id);
      }
      savePending();
      const done = outcomes.every((o) => o.ok);
      if (fresh) showShared({ offline: !done });
      else if (snap.offline === done) emit({ offline: !done });
      return done && pending.size === 0;
    });
    return flushing;
  };
  // Send soon. Each new edit restarts the short wait.
  const schedule = () => {
    if (timer !== null) clearTimeout(timer);
    timer = setTimeout(() => void flush(), debounceMs);
  };

  // Read the whole shared board again and redraw. Unsent changes are sent first, so they are
  // not lost under the fresh copy.
  const pull = async (): Promise<void> => {
    const c = client;
    if (!c) return;
    const my = gen;
    if (pending.size > 0) await flush();
    const rows = await read(c);
    if (my !== gen) return;
    if (rows === null) {
      if (!snap.offline) emit({ offline: true });
      return;
    }
    known = new Map(rows.map((r) => [r.id, r]));
    showShared({ offline: snap.offline && pending.size > 0, importable: countImportable() });
  };

  /** A row Realtime delivered: the other person's change, or the echo of one of ours. */
  const onRemote = (row: unknown, my: number) => {
    if (my !== gen || !validRow(row)) return;
    known.set(row.id, row);
    showShared({ importable: countImportable() });
  };
  // Open the Realtime channel, so another person's change shows up without waiting for the poll.
  const listen = (c: SupabaseClient, my: number) => {
    if (typeof (c as Partial<SupabaseClient>).channel !== "function") return;
    try {
      channel = c
        .channel(`admin-board-${tab}`)
        .on("postgres_changes", { event: "*", schema: "public", table: CARDS_TABLE }, (p: { new?: unknown }) => onRemote(p.new, my))
        .subscribe((status: string) => {
          if (my !== gen) return;
          const was = live;
          live = status === "SUBSCRIBED";
          // Catch up on anything missed before the channel opened or while it was down.
          if (live && !was) void pull();
        });
    } catch {
      channel = null;
      live = false;
    }
  };

  // Apply the one-time seed moves and title updates the shared board has not had yet. Gives
  // back the rows that changed, or null when a read or write failed.
  const applyMoves = async (c: SupabaseClient, rows: CardRow[]): Promise<CardRow[] | null> => {
    let keys: string[] = [];
    try {
      const { data, error } = await c.from(MOVES_TABLE).select("key");
      if (!ok(error)) return null;
      keys = Array.isArray(data) ? data.map((r) => (r as { key: string }).key) : [];
    } catch {
      return null;
    }
    const todo = cfg.moves.filter((m) => !keys.includes(m.key));
    const titles = (cfg.renames ?? []).filter((r) => !keys.includes(r.key));
    if (todo.length === 0 && titles.length === 0) return [];
    let won: string[] = [];
    try {
      // Only the browser whose insert created a key applies that move, so it lands once.
      const { data, error } = await c.from(MOVES_TABLE).upsert([...todo, ...titles].map((m) => ({ key: m.key })), { onConflict: "key", ignoreDuplicates: true }).select("key");
      if (!ok(error)) return null;
      won = Array.isArray(data) ? data.map((r) => (r as { key: string }).key) : [];
    } catch {
      return null;
    }
    const byId = new Map(rows.map((r) => [r.id, r]));
    const out = new Map<string, CardRow>();
    for (const m of todo) {
      if (!won.includes(m.key)) continue;
      const r = out.get(m.id) ?? byId.get(m.id);
      if (!r || r.deleted || r.col === m.column) continue;
      out.set(m.id, { ...r, col: m.column, position: colEnd([...byId.values(), ...out.values()], m.column) + GAP });
    }
    // A title update lands only while the card still has the old seed title, so a title someone
    // typed is kept. It goes out as an edit based on that old title, so a rename made meanwhile wins too.
    for (const t of titles) {
      if (!won.includes(t.key)) continue;
      const r = out.get(t.id) ?? byId.get(t.id);
      const to = cfg.seeds.find((s) => s.id === t.id)?.title;
      if (!r || r.deleted || !to || r.title !== t.from || r.title === to) continue;
      out.set(t.id, { ...r, title: to });
    }
    return [...out.values()];
  };

  // The sign-in changed. With an account: read the shared board, add missing seed cards, apply
  // seed moves, send anything left unsent, then start listening and polling. Any failure on
  // the way lands back on the device board. With null: go to the device board.
  const connect = async (userId: string | null): Promise<void> => {
    if (userId === user && (snap.mode !== "device" || userId === null)) return;
    gen++;
    const my = gen;
    stopTimers();
    user = userId;
    shownBase = shownEdited = null;
    if (userId === null) return toDevice();
    // Show this account's last copy of the shared board at once, if this device has one.
    let cached: Task[] | null = null;
    try {
      const v = JSON.parse(safeGet(storage, CACHE_KEY) ?? "null") as { user?: string; tasks?: Task[] } | null;
      if (v && v.user === userId && Array.isArray(v.tasks)) cached = v.tasks;
    } catch {
      cached = null;
    }
    if (cached) shownBase = cached;
    emit({ mode: "connecting", ...(cached ? { tasks: cached } : {}) });
    let c: SupabaseClient | null;
    try {
      c = await cfg.getClient();
    } catch {
      c = null;
    }
    if (my !== gen) return;
    if (c === null) return toDevice();
    // A missing table (migration not applied), no staff role (RLS refuses) or any error: device board.
    let rows = await read(c);
    if (my !== gen) return;
    if (rows === null) return toDevice();
    const seeds = seedRowsToAdd(rows, cfg.seeds, cfg.retired);
    if ((await insert(c, seeds)) === null) return my === gen ? toDevice() : undefined;
    if (seeds.length > 0) rows = await read(c);
    if (my !== gen) return;
    if (rows === null) return toDevice();
    const moved = await applyMoves(c, rows);
    if (my !== gen) return;
    if (moved === null) return toDevice();
    client = c;
    known = new Map(rows.map((r) => [r.id, r]));
    pending.clear();
    // Changes this account left unsent in any tab, then the seed moves this browser claimed (saved
    // before sending, so a claimed move whose write fails is retried, never lost), then edits made
    // to the cached copy while connecting.
    queue(adoptPending(userId));
    queue(rowsToChanges(known, moved));
    if (shownBase && shownEdited) queue(changedFields(effective(), replayEdits(shownBase, shownEdited, rowsToTasks(effective().values()))));
    shownBase = shownEdited = null;
    savePending();
    showShared({ offline: false, importable: countImportable() });
    if (pending.size > 0) await flush();
    if (my !== gen) return;
    listen(c, my);
    ticks = 0;
    poll = setInterval(() => {
      if (listeners.size === 0) return;
      if (typeof document !== "undefined" && document.hidden) return;
      // With Realtime on, read now and then only as a safety net; otherwise every tick.
      if (live && ++ticks % LIVE_POLL_EVERY !== 0 && pending.size === 0) return;
      void pull();
    }, pollMs);
  };

  return {
    getSnapshot: () => snap,
    subscribe(fn) {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    // An edit from the screen. Where it goes depends on the mode: held back while connecting,
    // saved to this device on the device board, or queued for the server on the shared board.
    setTasks(update) {
      const next = typeof update === "function" ? update(snap.tasks) : update;
      if (snap.mode === "connecting" && shownBase) {
        // The shared copy is on screen: hold the edit for the shared board, never save it as this device's board.
        shownEdited = next;
        emit({ tasks: next });
        return;
      }
      if (snap.mode !== "shared") {
        cfg.saveLocal(next);
        emit({ tasks: next });
        return;
      }
      queue(changedFields(effective(), next));
      emit({ tasks: next });
      safeSet(storage, CACHE_KEY, JSON.stringify({ user, tasks: next }));
      schedule();
    },
    connect,
    // "Bring my cards": queue this device's cards for the shared board and mark the offer as answered.
    async importLocal() {
      if (snap.mode !== "shared" || !user) return 0;
      const eff = effective();
      const rows = importRows(cfg.loadLocal(), [...eff.values()], cfg.seeds, cfg.moves);
      queue(rowsToChanges(eff, rows));
      safeSet(storage, IMPORTED_KEY, JSON.stringify([...importedBy(), user]));
      showShared({ importable: 0 });
      await flush();
      return rows.length;
    },
    // "No thanks": mark the offer as answered without bringing anything.
    dismissImport() {
      if (!user) return;
      safeSet(storage, IMPORTED_KEY, JSON.stringify([...importedBy(), user]));
      emit({ importable: 0 });
    },
    flush,
    pull,
    isLive: () => live,
  };
}

/** A new card's id: unique across browsers without asking the server. */
export const newCardId = (): string => `t${Date.now()}${Math.floor(Math.random() * 1000)}`;
