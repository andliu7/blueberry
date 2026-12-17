import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  assignPositions,
  changedFields,
  changedRows,
  foldChange,
  remainingAfter,
  replayEdits,
  createBoardStore,
  importRows,
  mergeRemote,
  parsePending,
  takeAccount,
  withSlot,
  ownerFor,
  rowsToTasks,
  seedRowsToAdd,
  taskToRow,
  untouchedSeed,
  type CardChange,
  type CardRow,
  type SeedMove,
} from "../admin/boardSync";
import { placeTask, RETIRED_SEEDS, SEED_MOVES, SEED_RENAMES, SEED_TASKS, type Task } from "../admin/TaskBoard";

const sql = readFileSync(path.resolve(__dirname, "../../../supabase/migrations/20261204120000_admin_board.sql"), "utf8");
const code = sql.replace(/--.*$/gm, "");

describe("admin board migration", () => {
  it("turns RLS on for both tables", () => {
    expect(code).toMatch(/alter table public\.admin_board_cards enable row level security;/);
    expect(code).toMatch(/alter table public\.admin_board_moves enable row level security;/);
  });
  it("gates every policy on is_staff(), for authenticated only", () => {
    const policies = code.match(/create policy[\s\S]*?;/g) ?? [];
    expect(policies).toHaveLength(5);
    for (const p of policies) {
      expect(p).toMatch(/to authenticated/);
      expect(p).toMatch(/\(select public\.is_staff\(\)\)/);
      expect(p).not.toMatch(/\btrue\b/);
    }
    expect(code).toMatch(/"admin_board_cards_update_staff"[\s\S]*using \(\(select public\.is_staff\(\)\)\)\s+with check \(\(select public\.is_staff\(\)\)\);/);
  });
  it("has no delete policy and grants no delete, and gives anon nothing", () => {
    expect(code).not.toMatch(/for delete/);
    expect(code).not.toMatch(/grant[^;]*\bdelete\b/);
    expect(code).toMatch(/revoke all on public\.admin_board_cards from anon, authenticated;/);
    expect(code).toMatch(/revoke all on public\.admin_board_moves from anon, authenticated;/);
    expect(code).not.toMatch(/grant[^;]*to anon/);
  });
  it("names the writable columns, never updated_at or updated_by", () => {
    const grants = code.match(/grant (insert|update) \(([^)]*)\)/g) ?? [];
    expect(grants).toHaveLength(3);
    for (const g of grants) expect(g).not.toMatch(/updated_|applied_/);
    expect(code).toMatch(/grant insert \(key\) on public\.admin_board_moves to authenticated;/);
  });
  it("lets deleted win in the trigger and keeps id out of the update grant", () => {
    expect(code).toMatch(/if tg_op = 'UPDATE' and old\.deleted then\s+new\.deleted := true;/);
    expect(code).toMatch(/grant update \(title, label, col, position, due, owner, priority, deleted\)\s+on public\.admin_board_cards to authenticated;/);
    expect(code).not.toMatch(/grant update \([^)]*\bid\b/);
    expect(code).not.toMatch(/grant update \([^)]*\bnum\b/);
  });
  it("stamps updated_at and updated_by in a trigger", () => {
    expect(code).toMatch(/new\.updated_at := now\(\);/);
    expect(code).toMatch(/new\.updated_by := \(select auth\.uid\(\)\);/);
    expect(code).toMatch(/before insert or update on public\.admin_board_cards/);
  });
  it("numbers every new card in the trigger, one at a time, and keeps numbers unique", () => {
    expect(code).toMatch(/num\s+integer not null unique check \(num > 0\)/);
    expect(code).toMatch(/if tg_op = 'INSERT' then\s+perform pg_advisory_xact_lock\(hashtext\('public\.admin_board_cards\.num'\)\);\s+new\.num := coalesce\(\(select max\(c\.num\) from public\.admin_board_cards c\), 0\) \+ 1;/);
  });
  it("puts the cards table on Realtime only where the publication exists", () => {
    expect(code).toMatch(/if exists \(select 1 from pg_publication where pubname = 'supabase_realtime'\) then\s+alter publication supabase_realtime add table public\.admin_board_cards;/);
    expect(code).not.toMatch(/admin_board_moves[^;]*supabase_realtime|supabase_realtime add table public\.admin_board_moves/);
  });
  it("limits owner, column and priority to the board's own values", () => {
    expect(code).toMatch(/owner\s+text check \(owner in \('Andrew', 'Ryan', 'Claude'\)\)/);
    expect(code).toMatch(/col\s+text not null check \(col in \('todo', 'doing', 'done'\)\)/);
    expect(code).toMatch(/priority\s+smallint check \(priority between 1 and 4\)/);
  });
});

const T = (id: string, column: Task["column"], extra: Partial<Task> = {}): Task => ({ id, num: 1, title: id, label: "Admin", column, due: null, ...extra });
const rowsOf = (tasks: Task[]): Map<string, CardRow> => {
  const pos = assignPositions(tasks, new Map());
  return new Map(tasks.map((t) => [t.id, taskToRow(t, pos.get(t.id)!)]));
};

describe("positions and changes", () => {
  const board = [T("a", "todo"), T("b", "todo"), T("c", "todo"), T("d", "doing")];
  it("round-trips a board through rows in the same order", () => {
    expect(rowsToTasks(rowsOf(board).values()).map((t) => t.id)).toEqual(["a", "b", "c", "d"]);
  });
  it("writes one row when one card moves", () => {
    const base = rowsOf(board);
    const moved = placeTask(board, "c", "todo", "a");
    const out = changedFields(base, moved);
    expect(out.map((r) => r.id)).toEqual(["c"]);
    expect(Object.keys(out[0]!.set)).toEqual(["position"]);
    const after = mergeRemote(base.values(), new Map(out.map((r) => [r.id, r])));
    expect(rowsToTasks(after.values()).map((t) => t.id)).toEqual(["c", "a", "b", "d"]);
  });
  it("writes one row for a move to another column and one for a rename", () => {
    const base = rowsOf(board);
    expect(changedRows(base, placeTask(board, "a", "doing", null)).map((r) => r.id)).toEqual(["a"]);
    expect(changedRows(base, board.map((t) => (t.id === "b" ? { ...t, title: "B2" } : t))).map((r) => r.id)).toEqual(["b"]);
  });
  it("writes a tombstone for a removed card", () => {
    const out = changedRows(rowsOf(board), board.filter((t) => t.id !== "b"));
    expect(out).toEqual([expect.objectContaining({ id: "b", deleted: true })]);
    expect(rowsToTasks(out).length).toBe(0);
  });
  it("keeps unsent local edits over the server copy", () => {
    const base = rowsOf(board);
    const remote = [...base.values()].map((r) => (r.id === "a" ? { ...r, title: "Ryan's title" } : r));
    const mine: CardChange = { id: "b", set: { title: "Mine" } };
    const merged = rowsToTasks(mergeRemote(remote, new Map([["b", mine]])).values());
    expect(merged.find((t) => t.id === "a")!.title).toBe("Ryan's title");
    expect(merged.find((t) => t.id === "b")!.title).toBe("Mine");
  });
});

describe("field-level changes", () => {
  const board = [T("a", "todo"), T("b", "todo"), T("c", "doing")];
  it("sends only the columns that changed, and a new card as an insert", () => {
    const base = rowsOf(board);
    const next = [...board.map((t) => (t.id === "a" ? { ...t, title: "A2", pri: 2 as const } : t)), T("n", "done")];
    const out = changedFields(base, next);
    expect(out.find((c) => c.id === "a")).toEqual({ id: "a", set: { title: "A2", priority: 2 }, base: { title: "a", priority: null } });
    expect(out.find((c) => c.id === "n")!.insert).toMatchObject({ id: "n", col: "done" });
  });
  it("never sends deleted: false, and never edits a card deleted on the server", () => {
    const base = rowsOf(board);
    base.set("b", { ...base.get("b")!, deleted: true });
    const out = changedFields(base, board.map((t) => ({ ...t, title: t.title + "!" })));
    expect(out.map((c) => c.id).sort()).toEqual(["a", "c"]);
    for (const c of out) expect(c.set).not.toHaveProperty("deleted");
  });
  it("lets deleted win when a change is laid over a tombstone", () => {
    const base = rowsOf(board);
    const remote = [...base.values()].map((r) => (r.id === "a" ? { ...r, deleted: true } : r));
    const merged = mergeRemote(remote, new Map([["a", { id: "a", set: { priority: 3 as const } }]]));
    expect(merged.get("a")!.deleted).toBe(true);
  });
  it("folds a second edit into the first and keeps only what changed again after a send", () => {
    const first: CardChange = { id: "a", set: { title: "A2" }, base: { title: "a" } };
    const both = foldChange(first, { id: "a", set: { col: "done", position: 9, title: "A3" }, base: { col: "todo", position: 1, title: "A2" } });
    expect(both.set).toEqual({ title: "A3", col: "done", position: 9 });
    expect(both.base).toEqual({ title: "a", col: "todo", position: 1 }); // the earlier base wins: it is what the server had
    // "first" landed; the title changed again, so it waits, based on what the server holds now.
    expect(remainingAfter(first, both, { ...taskToRow(T("a", "todo"), 1), title: "A2" })).toEqual({ id: "a", set: { col: "done", position: 9, title: "A3" }, base: { col: "todo", position: 1, title: "A2" } });
    expect(remainingAfter(first, first)).toBeNull();
  });
  it("never rewrites an insert: later edits ride on top, based on the inserted values", () => {
    const ins: CardChange = { id: "n", insert: taskToRow(T("n", "todo"), 1024), set: {} };
    const base = new Map([["n", ins.insert!]]);
    const edited = foldChange(ins, changedFields(base, [T("n", "todo", { title: "N2" })])[0]!);
    expect(edited.insert!.title).toBe("n");
    expect(edited).toMatchObject({ set: { title: "N2" }, base: { title: "n" } });
    expect(remainingAfter(ins, edited)).toEqual({ id: "n", set: { title: "N2" }, base: { title: "n" } });
  });
  it("replays edits made to an old copy onto the real board", () => {
    const base = [T("a", "todo"), T("b", "todo"), T("c", "doing")];
    const edited = [T("b", "todo", { title: "B2" }), T("new", "todo"), T("a", "done")];
    const current = [T("a", "todo"), T("b", "todo"), T("only-here", "todo"), T("c", "doing")];
    const out = replayEdits(base, edited, current);
    expect(out.map((t) => t.id)).toEqual(["b", "new", "only-here", "a"]);
    expect(out.find((t) => t.id === "b")!.title).toBe("B2");
    expect(out.find((t) => t.id === "a")!.column).toBe("done");
  });
});

describe("seeds and moves on the shared board", () => {
  it("adds every live seed to an empty board, numbered, never a retired one", () => {
    const out = seedRowsToAdd([], SEED_TASKS, RETIRED_SEEDS);
    expect(out.length).toBe(SEED_TASKS.length - RETIRED_SEEDS.size);
    expect(out.some((r) => RETIRED_SEEDS.has(r.id))).toBe(false);
    expect(new Set(out.map((r) => r.num)).size).toBe(out.length);
  });
  it("never adds a seed twice, and a deleted seed stays deleted", () => {
    const first = seedRowsToAdd([], SEED_TASKS, RETIRED_SEEDS);
    const withTomb = first.map((r) => (r.id === "d34" ? { ...r, deleted: true } : r));
    expect(seedRowsToAdd(withTomb, SEED_TASKS, RETIRED_SEEDS)).toEqual([]);
    const extra: Task = T("zz-new", "todo");
    const more = seedRowsToAdd(withTomb, [...SEED_TASKS, extra], RETIRED_SEEDS);
    expect(more.map((r) => r.id)).toEqual(["zz-new"]);
    expect(more[0]!.num).toBe(Math.max(...first.map((r) => r.num)) + 1);
  });
});

describe("bring my cards", () => {
  const seeds = [T("s1", "todo", { owner: "Claude", pri: 2 }), T("s2", "todo"), T("s3", "doing")];
  const moves: SeedMove[] = [{ key: "m1", id: "s3", column: "done" }];
  const shared = (): CardRow[] => {
    const rows = seedRowsToAdd([], seeds, new Set());
    return rows.map((r) => (r.id === "s3" ? { ...r, col: "done" as const } : r));
  };
  it("knows an untouched seed from one someone changed", () => {
    const rows = shared();
    expect(rows.every((r) => untouchedSeed(r, seeds, moves))).toBe(true);
    expect(untouchedSeed({ ...rows[1]!, col: "doing" }, seeds, moves)).toBe(false);
    expect(untouchedSeed({ ...rows[0]!, deleted: true }, seeds, moves)).toBe(false);
  });
  it("adds this device's own cards and takes its column for untouched seeds", () => {
    const local = [T("s1", "doing", { owner: "Claude", pri: 2 }), T("s2", "todo"), T("mine", "todo", { owner: "Andrew" })];
    const out = importRows(local, shared(), seeds, moves);
    expect(out.map((r) => r.id).sort()).toEqual(["mine", "s1"]);
    expect(out.find((r) => r.id === "s1")!.col).toBe("doing");
    expect(out.find((r) => r.id === "mine")!.owner).toBe("Andrew");
  });
  it("keeps a card someone changed or deleted on the shared board", () => {
    const rows = shared().map((r) => (r.id === "s1" ? { ...r, title: "Ryan renamed" } : r.id === "s2" ? { ...r, deleted: true } : r));
    const local = [T("s1", "done", { owner: "Claude", pri: 2 }), T("s2", "doing")];
    expect(importRows(local, rows, seeds, moves)).toEqual([]);
  });
  it("brings nothing twice", () => {
    const local = [T("mine", "todo")];
    const once = importRows(local, shared(), seeds, moves);
    expect(importRows(local, [...shared(), ...once], seeds, moves)).toEqual([]);
  });
});

describe("who is You", () => {
  it("matches the account by first name, then by email", () => {
    expect(ownerFor("Andrew Liu", null)).toBe("Andrew");
    expect(ownerFor("ryan rathbun", null)).toBe("Ryan");
    expect(ownerFor(null, "ryan.r@example.com")).toBe("Ryan");
    expect(ownerFor("Kai Walsh", "kai@example.com")).toBeNull();
    expect(ownerFor(null, null)).toBeNull();
  });
});

// ---------------------------------------------------------------- the store, against a fake Supabase

type Table = Map<string, Record<string, unknown>>;
type Row = Record<string, unknown>;
/**
 * A fake PostgREST for the two tables. Like the real migration: an update names its columns and
 * filters (eq and is), the trigger keeps a deleted card deleted and numbers each new card, and the
 * cards table refuses a whole-row upsert (no update grant on id), so a client that sends one fails
 * here. `state.lostReply` applies a write but answers with a network error, as when a tab closes
 * before the reply comes back. `state.noStaff` reads zero rows and matches zero rows (RLS).
 * `opts.realtime` adds a channel that delivers every card write.
 */
function fakeClient(opts: { missing?: boolean; realtime?: boolean } = {}) {
  const tables: Record<string, Table> = { admin_board_cards: new Map(), admin_board_moves: new Map() };
  const missing = { data: null, error: { code: "PGRST205", message: "Could not find the table" } };
  const state = { down: false, lostReply: false, noStaff: false, failUpdates: false, updates: [] as Row[], filters: [] as [string, unknown][][] };
  const net = { data: null, error: { message: "Failed to fetch" } };
  const fail = () => (opts.missing ? missing : state.down ? net : null);
  const subs: ((p: { new: Row }) => void)[] = [];
  const notify = (name: string, r: Row) => {
    if (name === "admin_board_cards") for (const cb of subs) cb({ new: { ...r } });
  };
  const match = (r: Row, f: [string, unknown, "eq" | "is" | "in"][]) =>
    f.every(([c, v, op]) => (op === "in" ? (v as unknown[]).includes(r[c]) : op === "is" ? r[c] === null || r[c] === undefined : r[c] === v));
  const client = {
    from(name: string) {
      const t = tables[name]!;
      const pk = name === "admin_board_moves" ? "key" : "id";
      const builder = (run: (f: [string, unknown, "eq" | "is" | "in"][]) => { data: unknown; error: unknown }) => {
        const f: [string, unknown, "eq" | "is" | "in"][] = [];
        const q = {
          eq(c: string, v: unknown) {
            f.push([c, v, "eq"]);
            return q;
          },
          is(c: string, v: unknown) {
            f.push([c, v, "is"]);
            return q;
          },
          in(c: string, v: unknown[]) {
            f.push([c, v, "in"]);
            return q;
          },
          select: () => q,
          then(res: (v: unknown) => unknown, rej?: (e: unknown) => unknown) {
            return Promise.resolve(run(f)).then(res, rej);
          },
        };
        return q;
      };
      return {
        select: () => builder((f) => fail() ?? { data: state.noStaff ? [] : [...t.values()].filter((r) => match(r, f)).map((r) => ({ ...r })), error: null }),
        upsert(rows: Row[], o: { ignoreDuplicates?: boolean }) {
          return builder(() => {
            const f = fail() ?? (name === "admin_board_cards" && !o.ignoreDuplicates ? { data: null, error: { code: "42501", message: "permission denied for column id" } } : null);
            if (f) return f;
            const inserted: Row[] = [];
            for (const r of rows) {
              const k = r[pk] as string;
              if (t.has(k)) continue;
              const row: Row = { deleted: false, ...r };
              if (name === "admin_board_cards") row.num = Math.max(0, ...[...t.values()].map((x) => x.num as number)) + 1; // the trigger numbers it
              t.set(k, row);
              inserted.push({ ...row });
              notify(name, row);
            }
            return state.lostReply ? net : { data: inserted, error: null };
          });
        },
        update(set: Row) {
          return builder((f) => {
            const e = fail() ?? (state.failUpdates ? net : null);
            if (e) return e;
            state.updates.push(set);
            state.filters.push(f.map(([c, v]) => [c, v]));
            const hit: Row[] = [];
            if (!state.noStaff)
              for (const r of t.values()) {
                if (!match(r, f)) continue;
                const wasDeleted = r.deleted === true;
                Object.assign(r, set);
                if (wasDeleted) r.deleted = true;
                hit.push({ ...r });
                notify(name, r);
              }
            return state.lostReply ? net : { data: hit, error: null };
          });
        },
      };
    },
    ...(opts.realtime
      ? {
          channel() {
            const ch = {
              on(_e: string, _f: unknown, cb: (p: { new: Row }) => void) {
                subs.push(cb);
                return ch;
              },
              subscribe(cb: (s: string) => void) {
                cb("SUBSCRIBED");
                return ch;
              },
            };
            return ch;
          },
          removeChannel: async () => "ok",
        }
      : {}),
  };
  return { client: client as unknown as SupabaseClient, tables, state };
}
function memStorage() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
}
const localBoard = [SEED_TASKS.find((t) => t.id === "t4")!, T("mine", "doing", { owner: "Andrew" })];
const makeStore = (getClient: () => Promise<SupabaseClient | null>, saved: Task[][] = [], storage = memStorage()) =>
  createBoardStore({
    loadLocal: () => saved.at(-1) ?? localBoard,
    saveLocal: (t) => saved.push(t),
    seeds: SEED_TASKS,
    moves: SEED_MOVES,
    retired: RETIRED_SEEDS,
    getClient,
    storage,
    pollMs: 60_000,
    debounceMs: 0,
  });
const rename = (id: string, title: string) => (all: Task[]) => all.map((t) => (t.id === id ? { ...t, title } : t));
const moveTo = (id: string, column: Task["column"]) => (all: Task[]) => all.map((t) => (t.id === id ? { ...t, column } : t));

describe("offline fallback", () => {
  it("stays on the device board with no Supabase build", async () => {
    const saved: Task[][] = [];
    const s = makeStore(async () => null, saved);
    await s.connect("user-1");
    expect(s.getSnapshot().mode).toBe("device");
    s.setTasks((all) => all.filter((t) => t.id !== "t4"));
    expect(saved.at(-1)!.map((t) => t.id)).toEqual(["mine"]);
  });
  it("stays on the device board when the table is not there yet", async () => {
    const { client } = fakeClient({ missing: true });
    const s = makeStore(async () => client);
    await s.connect("user-1");
    expect(s.getSnapshot()).toMatchObject({ mode: "device", tasks: localBoard });
  });
  it("stays on the device board signed out, and goes back to it on sign-out", async () => {
    const { client } = fakeClient();
    const s = makeStore(async () => client);
    await s.connect(null);
    expect(s.getSnapshot().mode).toBe("device");
    await s.connect("user-1");
    expect(s.getSnapshot().mode).toBe("shared");
    await s.connect(null);
    expect(s.getSnapshot()).toMatchObject({ mode: "device", tasks: localBoard });
  });
  it("stays on the device board when the client throws", async () => {
    const s = makeStore(async () => {
      throw new Error("chunk failed");
    });
    await s.connect("user-1");
    expect(s.getSnapshot().mode).toBe("device");
  });
});

describe("the shared store", () => {
  it("seeds an empty board once and applies each seed move once, across two browsers", async () => {
    const { client, tables } = fakeClient();
    const a = makeStore(async () => client);
    await a.connect("andrew");
    const n = tables.admin_board_cards.size;
    expect(n).toBe(SEED_TASKS.length - RETIRED_SEEDS.size);
    expect(tables.admin_board_moves.size).toBe(new Set(SEED_MOVES.map((m) => m.key)).size);
    // A card moved more than once ends in the column of its last move.
    const lastMove = new Map(SEED_MOVES.map((m) => [m.id, m.column]));
    for (const [id, col] of lastMove) expect(tables.admin_board_cards.get(id)!.col).toBe(col);
    // Ryan drags a moved card back; Andrew's second browser must not move it again.
    const m = SEED_MOVES[0]!;
    tables.admin_board_cards.get(m.id)!.col = "todo";
    const b = makeStore(async () => client);
    await b.connect("ryan");
    expect(tables.admin_board_cards.size).toBe(n);
    expect(tables.admin_board_cards.get(m.id)!.col).toBe("todo");
  });
  it("sends a change to the server and the other person sees it on the next read", async () => {
    const { client, tables } = fakeClient();
    const a = makeStore(async () => client);
    const b = makeStore(async () => client);
    await a.connect("andrew");
    await b.connect("ryan");
    a.setTasks((all) => all.map((t) => (t.id === "d37" ? { ...t, column: "done" as const } : t)));
    expect(await a.flush()).toBe(true);
    expect(tables.admin_board_cards.get("d37")!.col).toBe("done");
    await b.pull();
    expect(b.getSnapshot().tasks.find((t) => t.id === "d37")!.column).toBe("done");
    a.setTasks((all) => all.filter((t) => t.id !== "d37"));
    await a.flush();
    await b.pull();
    expect(b.getSnapshot().tasks.some((t) => t.id === "d37")).toBe(false);
    expect(tables.admin_board_cards.get("d37")!.deleted).toBe(true);
  });
  it("offers this device's cards once, and brings them", async () => {
    const { client, tables } = fakeClient();
    const s = makeStore(async () => client);
    await s.connect("andrew");
    expect(s.getSnapshot().importable).toBe(1); // "mine"; t4 is an untouched seed in the same column
    expect(await s.importLocal()).toBe(1);
    expect(tables.admin_board_cards.get("mine")!.owner).toBe("Andrew");
    expect(s.getSnapshot().importable).toBe(0);
  });
  it("two browsers: Andrew renames d37 and Ryan moves it from his older copy, and both edits stay", async () => {
    const { client, tables } = fakeClient();
    const a = makeStore(async () => client);
    const b = makeStore(async () => client);
    await a.connect("andrew");
    await b.connect("ryan");
    const wasTitle = tables.admin_board_cards.get("d37")!.title;
    a.setTasks(rename("d37", "Curriculum review, units 11 to 13"));
    expect(await a.flush()).toBe(true);
    // Ryan has not read since: his copy still has the old title.
    expect(b.getSnapshot().tasks.find((t) => t.id === "d37")!.title).toBe(wasTitle);
    b.setTasks(moveTo("d37", "done"));
    expect(await b.flush()).toBe(true);
    const row = tables.admin_board_cards.get("d37")!;
    expect(row).toMatchObject({ title: "Curriculum review, units 11 to 13", col: "done" });
    await a.pull();
    await b.pull();
    for (const s of [a, b]) expect(s.getSnapshot().tasks.find((t) => t.id === "d37")).toMatchObject({ title: "Curriculum review, units 11 to 13", column: "done" });
  });
  it("two browsers: Andrew deletes a card and Ryan's edit from an older copy does not bring it back", async () => {
    const { client, tables } = fakeClient();
    const a = makeStore(async () => client);
    const b = makeStore(async () => client);
    await a.connect("andrew");
    await b.connect("ryan");
    a.setTasks((all) => all.filter((t) => t.id !== "d37"));
    expect(await a.flush()).toBe(true);
    b.setTasks((all) => all.map((t) => (t.id === "d37" ? { ...t, pri: 1 as const } : t)));
    await b.flush();
    expect(tables.admin_board_cards.get("d37")!.deleted).toBe(true);
    await b.pull();
    expect(b.getSnapshot().tasks.some((t) => t.id === "d37")).toBe(false);
  });
  it("never sends a whole row for an existing card", async () => {
    const { client, state } = fakeClient();
    const a = makeStore(async () => client);
    await a.connect("andrew");
    state.updates.length = 0;
    a.setTasks(rename("d37", "New title"));
    await a.flush();
    expect(state.updates).toEqual([{ title: "New title" }]);
  });
  it("keeps unsent changes through a reload and sends them on the next visit", async () => {
    const { client, tables, state } = fakeClient();
    const storage = memStorage();
    const a = makeStore(async () => client, [], storage);
    await a.connect("andrew");
    state.down = true;
    a.setTasks(rename("d37", "Written offline"));
    expect(await a.flush()).toBe(false);
    expect(a.getSnapshot().offline).toBe(true);
    expect(tables.admin_board_cards.get("d37")!.title).not.toBe("Written offline");
    // The tab closes. Next visit, same device, back online.
    state.down = false;
    const again = makeStore(async () => client, [], storage);
    await again.connect("andrew");
    expect(again.getSnapshot().tasks.find((t) => t.id === "d37")!.title).toBe("Written offline");
    expect(await again.flush()).toBe(true);
    expect(tables.admin_board_cards.get("d37")!.title).toBe("Written offline");
  });
});

describe("editing while connecting", () => {
  it("never saves the cached shared copy over this device's board, and sends the edit once connected", async () => {
    const { client, tables } = fakeClient();
    const storage = memStorage();
    const first = makeStore(async () => client, [], storage);
    await first.connect("andrew"); // leaves this account's shared copy cached on the device
    const saved: Task[][] = [];
    let release: (c: SupabaseClient) => void = () => {};
    const slow = new Promise<SupabaseClient>((r) => (release = r));
    const s = makeStore(() => slow, saved, storage);
    const done = s.connect("andrew");
    expect(s.getSnapshot().mode).toBe("connecting");
    s.setTasks(rename("d37", "Edited while connecting"));
    expect(saved).toEqual([]); // the device board, with its own card "mine", is untouched
    release(client);
    await done;
    expect(s.getSnapshot().mode).toBe("shared");
    await s.flush();
    expect(tables.admin_board_cards.get("d37")!.title).toBe("Edited while connecting");
    expect(s.getSnapshot().importable).toBe(1); // "mine" is still there to bring
  });
  it("puts the edit on the device board, keeping its own cards, when the connection fails", async () => {
    const { client } = fakeClient();
    const storage = memStorage();
    await makeStore(async () => client, [], storage).connect("andrew");
    const saved: Task[][] = [];
    let release: (c: SupabaseClient | null) => void = () => {};
    const slow = new Promise<SupabaseClient | null>((r) => (release = r));
    const s = makeStore(() => slow, saved, storage);
    const done = s.connect("andrew");
    s.setTasks(moveTo("t4", "done"));
    release(null);
    await done;
    expect(s.getSnapshot().mode).toBe("device");
    const ids = s.getSnapshot().tasks.map((t) => t.id);
    expect(ids).toContain("mine");
    expect(s.getSnapshot().tasks.find((t) => t.id === "t4")!.column).toBe("done");
    expect(saved.at(-1)).toEqual(s.getSnapshot().tasks);
  });
});

describe("sending unsent changes again", () => {
  it("a change whose reply was lost is not sent over Ryan's newer edit on the next visit", async () => {
    const { client, tables, state } = fakeClient();
    const storage = memStorage();
    const a = makeStore(async () => client, [], storage);
    const b = makeStore(async () => client);
    await a.connect("andrew");
    await b.connect("ryan");
    // Andrew renames; the write lands but the tab closes before the reply comes back.
    state.lostReply = true;
    a.setTasks(rename("d37", "Andrew old"));
    expect(await a.flush()).toBe(false);
    state.lostReply = false;
    expect(tables.admin_board_cards.get("d37")!.title).toBe("Andrew old");
    // Ryan renames it after that.
    await b.pull();
    b.setTasks(rename("d37", "Ryan newer"));
    expect(await b.flush()).toBe(true);
    // Andrew's next visit finds the unsent change and sends it, on the condition the title is still the old one.
    const again = makeStore(async () => client, [], storage);
    await again.connect("andrew");
    expect(await again.flush()).toBe(true);
    expect(tables.admin_board_cards.get("d37")!.title).toBe("Ryan newer");
    expect(again.getSnapshot().tasks.find((t) => t.id === "d37")!.title).toBe("Ryan newer");
    expect(state.filters.at(-1)).toEqual(expect.arrayContaining([["id", "d37"], ["title", expect.any(String)]]));
  });
  it("a change sent twice with nobody else editing settles without a second write", async () => {
    const { client, tables, state } = fakeClient();
    const storage = memStorage();
    const a = makeStore(async () => client, [], storage);
    await a.connect("andrew");
    state.lostReply = true;
    a.setTasks(moveTo("d37", "done"));
    await a.flush();
    state.lostReply = false;
    const again = makeStore(async () => client, [], storage);
    await again.connect("andrew");
    expect(await again.flush()).toBe(true);
    expect(tables.admin_board_cards.get("d37")!.col).toBe("done");
    expect(again.getSnapshot()).toMatchObject({ offline: false });
  });
  it("a new card whose reply was lost is inserted once, and a later edit on top still lands", async () => {
    const { client, tables, state } = fakeClient();
    const storage = memStorage();
    const a = makeStore(async () => client, [], storage);
    await a.connect("andrew");
    const n = tables.admin_board_cards.size;
    state.lostReply = true;
    a.setTasks((all) => [...all, T("fresh", "todo", { title: "First" })]);
    await a.flush();
    state.lostReply = false;
    state.down = true;
    a.setTasks(rename("fresh", "Second"));
    await a.flush();
    state.down = false;
    const again = makeStore(async () => client, [], storage);
    await again.connect("andrew");
    expect(await again.flush()).toBe(true);
    expect(tables.admin_board_cards.size).toBe(n + 1);
    expect(tables.admin_board_cards.get("fresh")!.title).toBe("Second");
  });
  it("an edit to a field someone else changed since keeps their edit, and keeps the other fields of mine", async () => {
    const { client, tables, state } = fakeClient();
    const storage = memStorage();
    const a = makeStore(async () => client, [], storage);
    await a.connect("andrew");
    state.down = true;
    a.setTasks((all) => all.map((t) => (t.id === "d37" ? { ...t, title: "Mine offline", pri: 1 as const } : t)));
    await a.flush();
    state.down = false;
    tables.admin_board_cards.get("d37")!.title = "Ryan meanwhile";
    const again = makeStore(async () => client, [], storage);
    await again.connect("andrew");
    expect(await again.flush()).toBe(true);
    expect(tables.admin_board_cards.get("d37")).toMatchObject({ title: "Ryan meanwhile", priority: 1 });
  });
  it("keeps the change waiting, and shows offline, when the server matches no row and the card cannot be read (staff role removed)", async () => {
    const { client, tables, state } = fakeClient();
    const a = makeStore(async () => client);
    await a.connect("andrew");
    state.noStaff = true;
    a.setTasks(rename("d37", "Edited after losing staff"));
    expect(await a.flush()).toBe(false);
    expect(a.getSnapshot().offline).toBe(true);
    state.noStaff = false;
    expect(await a.flush()).toBe(true);
    expect(tables.admin_board_cards.get("d37")!.title).toBe("Edited after losing staff");
  });
  it("a seed move this browser claimed but could not write is applied on the next visit", async () => {
    const { client, tables, state } = fakeClient();
    const storage = memStorage();
    const card = SEED_TASKS.find((t) => !RETIRED_SEEDS.has(t.id) && t.column === "todo" && !SEED_MOVES.some((m) => m.id === t.id))!;
    const moves: SeedMove[] = [...SEED_MOVES, { key: "test-move", id: card.id, column: "done" }];
    const make = () => createBoardStore({ loadLocal: () => localBoard, saveLocal: () => {}, seeds: SEED_TASKS, moves, retired: RETIRED_SEEDS, getClient: async () => client, storage, pollMs: 60_000, debounceMs: 0 });
    state.failUpdates = true; // the key is claimed, then the card write fails
    await make().connect("andrew");
    expect(tables.admin_board_moves.has("test-move")).toBe(true);
    expect(tables.admin_board_cards.get(card.id)!.col).toBe("todo");
    state.failUpdates = false;
    const again = make();
    await again.connect("andrew");
    expect(await again.flush()).toBe(true);
    expect(tables.admin_board_cards.get(card.id)!.col).toBe("done");
  });
});

describe("unsent changes across tabs and accounts", () => {
  it("two tabs: tab two's save does not erase tab one's unsent offline edit", async () => {
    const { client, tables, state } = fakeClient();
    const storage = memStorage();
    const one = createBoardStore({ loadLocal: () => localBoard, saveLocal: () => {}, seeds: SEED_TASKS, moves: SEED_MOVES, retired: RETIRED_SEEDS, getClient: async () => client, storage, pollMs: 60_000, debounceMs: 0, tabId: "one" });
    const two = createBoardStore({ loadLocal: () => localBoard, saveLocal: () => {}, seeds: SEED_TASKS, moves: SEED_MOVES, retired: RETIRED_SEEDS, getClient: async () => client, storage, pollMs: 60_000, debounceMs: 0, tabId: "two" });
    await one.connect("andrew");
    await two.connect("andrew");
    state.down = true;
    one.setTasks(rename("d37", "Tab one offline"));
    await one.flush(); // tab one closes with this unsent
    two.setTasks(rename("t4", "Tab two offline"));
    await two.flush();
    const saved = parsePending(storage.getItem("blueberry.admin.tasks.pending.v2"));
    expect(Object.keys(saved.andrew!).sort()).toEqual(["one", "two"]);
    state.down = false;
    const next = makeStore(async () => client, [], storage);
    await next.connect("andrew");
    expect(await next.flush()).toBe(true);
    expect(tables.admin_board_cards.get("d37")!.title).toBe("Tab one offline");
    expect(tables.admin_board_cards.get("t4")!.title).toBe("Tab two offline");
  });
  it("a second account on the same device never touches the first account's unsent changes", async () => {
    const { client, tables, state } = fakeClient();
    const storage = memStorage();
    const a = makeStore(async () => client, [], storage);
    await a.connect("andrew");
    state.down = true;
    a.setTasks(rename("d37", "Andrew offline"));
    await a.flush();
    state.down = false;
    const r = makeStore(async () => client, [], storage);
    await r.connect("ryan");
    r.setTasks(rename("t4", "Ryan here"));
    await r.flush();
    expect(tables.admin_board_cards.get("d37")!.title).not.toBe("Andrew offline");
    expect(parsePending(storage.getItem("blueberry.admin.tasks.pending.v2")).andrew).toBeDefined();
    const back = makeStore(async () => client, [], storage);
    await back.connect("andrew");
    await back.flush();
    expect(tables.admin_board_cards.get("d37")!.title).toBe("Andrew offline");
  });
  it("keeps every slot when one is written, and folds an account's slots into one change per card", () => {
    const x: CardChange = { id: "a", set: { title: "X" }, base: { title: "a" } };
    const y: CardChange = { id: "a", set: { col: "done" }, base: { col: "todo" } };
    let all = withSlot({}, "andrew", "one", [x]);
    all = withSlot(all, "andrew", "two", [y]);
    all = withSlot(all, "ryan", "one", [x]);
    expect(Object.keys(all.andrew!)).toEqual(["one", "two"]);
    const { changes, rest } = takeAccount(all, "andrew");
    expect(changes).toEqual([{ id: "a", set: { title: "X", col: "done" }, base: { title: "a", col: "todo" } }]);
    expect(Object.keys(rest)).toEqual(["ryan"]);
    expect(withSlot(all, "ryan", "one", []).ryan).toBeUndefined();
    expect(parsePending("not json")).toEqual({});
    expect(parsePending(JSON.stringify({ andrew: { one: [{ nope: 1 }] } }))).toEqual({});
  });
});

describe("numbers and live changes", () => {
  it("two people adding a card at the same time get different BB-numbers from the server", async () => {
    const { client, tables } = fakeClient();
    const a = makeStore(async () => client);
    const b = makeStore(async () => client);
    await a.connect("andrew");
    await b.connect("ryan");
    const next = Math.max(...a.getSnapshot().tasks.map((t) => t.num ?? 0)) + 1;
    a.setTasks((all) => [...all, T("ca", "todo", { num: next })]);
    b.setTasks((all) => [...all, T("cb", "todo", { num: next })]);
    await Promise.all([a.flush(), b.flush()]);
    const na = tables.admin_board_cards.get("ca")!.num;
    const nb = tables.admin_board_cards.get("cb")!.num;
    expect(na).not.toBe(nb);
    expect(a.getSnapshot().tasks.find((t) => t.id === "ca")!.num).toBe(na);
  });
  it("with Realtime on, Ryan's change shows for Andrew without a read", async () => {
    const { client } = fakeClient({ realtime: true });
    const a = makeStore(async () => client);
    const b = makeStore(async () => client);
    await a.connect("andrew");
    await b.connect("ryan");
    expect(a.isLive()).toBe(true);
    b.setTasks(moveTo("d37", "done"));
    await b.flush();
    expect(a.getSnapshot().tasks.find((t) => t.id === "d37")!.column).toBe("done");
  });
  it("without Realtime it stays on the poll", async () => {
    const { client } = fakeClient();
    const a = makeStore(async () => client);
    await a.connect("andrew");
    expect(a.isLive()).toBe(false);
  });
});

describe("title updates on the shared board", () => {
  const withTitles = (getClient: () => Promise<SupabaseClient | null>) =>
    createBoardStore({ loadLocal: () => localBoard, saveLocal: () => {}, seeds: SEED_TASKS, moves: SEED_MOVES, renames: SEED_RENAMES, retired: RETIRED_SEEDS, getClient, storage: memStorage(), pollMs: 60_000, debounceMs: 0 });
  const seedOf = (id: string) => SEED_TASKS.find((t) => t.id === id)!;
  const old = (id: string) => SEED_RENAMES.find((r) => r.id === id)!.from;

  it("updates a card still on an old seed title once, keeps one someone typed, and records the keys with the moves", async () => {
    const { client, tables } = fakeClient();
    // A board seeded before 16 Dec: t1 still has its old title, Andrew retitled t2 himself.
    tables.admin_board_cards.set("t1", { ...taskToRow({ ...seedOf("t1"), title: old("t1") }, 1024) } as unknown as Record<string, unknown>);
    tables.admin_board_cards.set("t2", { ...taskToRow({ ...seedOf("t2"), title: "Andrew's wording" }, 2048) } as unknown as Record<string, unknown>);
    const a = withTitles(async () => client);
    await a.connect("andrew");
    expect(tables.admin_board_cards.get("t1")!.title).toBe(seedOf("t1").title);
    expect(tables.admin_board_cards.get("t2")!.title).toBe("Andrew's wording");
    expect(a.getSnapshot().tasks.find((t) => t.id === "t1")!.title).toBe(seedOf("t1").title);
    for (const r of SEED_RENAMES) expect(tables.admin_board_moves.has(r.key)).toBe(true);
    // Ryan puts the old wording back; his second browser must not update it again.
    tables.admin_board_cards.get("t1")!.title = old("t1");
    const b = withTitles(async () => client);
    await b.connect("ryan");
    expect(tables.admin_board_cards.get("t1")!.title).toBe(old("t1"));
  });
  it("seeds a new shared board with the current titles", async () => {
    const { client, tables } = fakeClient();
    await withTitles(async () => client).connect("andrew");
    expect(tables.admin_board_cards.get("kan-76")!.title).toBe(seedOf("kan-76").title);
  });
});
