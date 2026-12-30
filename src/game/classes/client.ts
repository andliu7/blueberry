/**
 * Every classroom call the app makes, in one place.
 *
 * The database side is supabase/migrations/20261225150000_classrooms_join.sql.
 * (and 20261229120000_class_most_missed.sql for the Most missed report).
 * They are written and NOT applied, so today every live call comes back as
 * "not_ready" and the screens say classrooms are not open yet. Nothing here has
 * to change when it goes live.
 *
 * No call throws. Each one resolves to a value or to a `Why`, and model.ts
 * turns a `Why` into words. A raw database message never reaches a screen.
 *
 * The server decides everything that matters: who may make a class, whether a
 * code works, and whose real name comes back. This file only asks.
 */

import { getSupabase } from "@/lib/supabase";

export type Why = "not_ready" | "offline" | "signed_out" | "not_allowed" | "class_limit" | "failed";
export type Result<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly why: Why };

export type MemberRole = "teacher" | "ta" | "student";

export interface MyClass {
  readonly id: string;
  readonly name: string;
  readonly term: string;
  readonly role: MemberRole;
  /** The teacher's display name, or null when they have not picked one. */
  readonly teacher: string | null;
}

export interface MyClasses {
  readonly classes: readonly MyClass[];
  /** Whether this account may make a class. The server checks again when it does. */
  readonly canCreate: boolean;
}

/** What a code turned out to be. The class comes with the first two only. */
export type JoinStatus = "ok" | "already_member" | "no_class" | "join_off" | "full" | "rate_limited";

export interface JoinPreview {
  readonly status: JoinStatus;
  readonly classId: string | null;
  readonly name: string;
  readonly term: string;
  readonly teacher: string | null;
  readonly yourFullName: string | null;
  readonly yourDisplayName: string | null;
}

export interface JoinResult {
  readonly status: JoinStatus;
  readonly classId: string | null;
}

export interface Member {
  readonly userId: string;
  readonly role: MemberRole;
  readonly isOwner: boolean;
  /** The real name. The server sends it only to a teacher of this class. */
  readonly fullName: string | null;
  readonly displayName: string | null;
  readonly avatarUrl: string | null;
}

export interface ClassPageData {
  readonly id: string;
  readonly name: string;
  readonly term: string;
  readonly teacher: string | null;
  /** Null for students. The server never sends it to them. */
  readonly code: string | null;
  readonly joinOn: boolean;
  readonly iTeach: boolean;
  readonly iOwn: boolean;
  readonly members: readonly Member[];
}

/** One question or one step's arrow the class gets wrong. The server sends counts only: no names, and nothing under 5 students. */
export interface MissedItem {
  readonly kind: "question" | "arrow";
  /** A multiple-choice question's id, or "<reaction id>#<step, from 0>". missedWords.ts turns it into words. */
  readonly itemId: string;
  /** Students who have tried it, each counted on their first try. */
  readonly tried: number;
  readonly missed: number;
  /** The wrong choices made most, most common first, at most three. Only choices two or more students made, so it can be empty. */
  readonly wrong: readonly MissedChoice[];
}
export interface MissedChoice {
  /** An option id, or an arrow's key. */
  readonly choice: string;
  readonly count: number;
}

export interface ClassroomsClient {
  myClasses(): Promise<Result<MyClasses>>;
  preview(code: string): Promise<Result<JoinPreview>>;
  join(code: string): Promise<Result<JoinResult>>;
  /** Null when there is no such class, or you are not in it. */
  classPage(id: string): Promise<Result<ClassPageData | null>>;
  createClass(name: string, term: string): Promise<Result<string>>;
  newCode(id: string): Promise<Result<string>>;
  setJoining(id: string, on: boolean): Promise<Result<null>>;
  leave(id: string): Promise<Result<null>>;
  /** What the class gets wrong most, worst first. Teachers only. */
  mostMissed(id: string): Promise<Result<readonly MissedItem[]>>;
}

/* -------------------------------------------------------- reading rows --- */

type Row = Record<string, unknown>;

const text = (value: unknown): string => (typeof value === "string" ? value : "");
const name = (value: unknown): string | null => {
  const clean = text(value).trim();
  return clean === "" ? null : clean;
};
/** An unknown role reads as a student, the one with the fewest rights. */
const role = (value: unknown): MemberRole => (value === "teacher" || value === "ta" ? value : "student");

const STATUSES: ReadonlySet<string> = new Set<JoinStatus>(["ok", "already_member", "no_class", "join_off", "full", "rate_limited"]);
/** A status this build has never heard of must not read as "you are in". */
const status = (value: unknown): JoinStatus => (typeof value === "string" && STATUSES.has(value) ? (value as JoinStatus) : "no_class");

export function readMyClass(row: Row): MyClass {
  return { id: text(row.class_id), name: text(row.name), term: text(row.term), role: role(row.role), teacher: name(row.teacher_name) };
}

export function readPreview(row: Row | undefined): JoinPreview {
  return {
    status: status(row?.status),
    classId: name(row?.class_id),
    name: text(row?.class_name),
    term: text(row?.class_term),
    teacher: name(row?.teacher_name),
    yourFullName: name(row?.your_full_name),
    yourDisplayName: name(row?.your_display_name),
  };
}

export function readClassPage(header: Row, roster: readonly Row[]): ClassPageData {
  return {
    id: text(header.class_id),
    name: text(header.name),
    term: text(header.term),
    teacher: name(header.teacher_name),
    code: name(header.join_code),
    joinOn: header.join_enabled === true,
    iTeach: header.i_teach === true,
    iOwn: header.i_own === true,
    members: roster.map((row) => ({
      userId: text(row.user_id),
      role: role(row.role),
      isOwner: row.is_owner === true,
      fullName: name(row.full_name),
      displayName: name(row.display_name),
      avatarUrl: name(row.avatar_url),
    })),
  };
}

/** Fewer students than this and an item is never shown, so a count can never point at a person. The migration has the same number. */
export const MISSED_MIN_STUDENTS = 5;

const count = (value: unknown): number => (typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0);

/** The server applies the five-student rule. This applies it again, so a mistake there still shows a teacher nothing. */
export function readMissed(sent: readonly Row[]): readonly MissedItem[] {
  return sent.flatMap((row) => {
    const tried = count(row.tried);
    const missed = Math.min(tried, count(row.missed));
    let left = missed;
    const wrong = rows(row.wrong).slice(0, 3).flatMap((w) => {
      const choice = name(w.choice);
      const n = Math.min(left, count(w.count));
      if (choice === null || n < 2) return [];
      left -= n;
      return [{ choice, count: n }];
    });
    if ((row.item_kind !== "question" && row.item_kind !== "arrow") || tried < MISSED_MIN_STUDENTS || missed < 2) return [];
    return [{ kind: row.item_kind, itemId: text(row.item_id), tried, missed, wrong }];
  });
}

/* -------------------------------------------------------------- errors --- */

/** The codes Postgres and its API use for "that table, column or function does not exist". */
const MISSING = new Set(["PGRST202", "PGRST204", "PGRST205", "42883", "42P01", "42703"]);
/** The API refused the sign-in token itself. */
const BAD_TOKEN = new Set(["PGRST301", "PGRST302", "PGRST303"]);

export function whyFrom(error: { readonly code?: string; readonly message?: string } | null | undefined, online = true): Why {
  const code = error?.code ?? "";
  const message = error?.message ?? "";
  if (!online || /failed to fetch|networkerror|load failed|fetch failed/i.test(message)) return "offline";
  if (MISSING.has(code) || /schema cache/i.test(message)) return "not_ready";
  if (BAD_TOKEN.has(code) || /jwt/i.test(message)) return "signed_out";
  if (code === "42501") return "not_allowed";
  if (message.includes("class_limit")) return "class_limit";
  return "failed";
}

const online = (): boolean => typeof navigator === "undefined" || navigator.onLine !== false;

/* ------------------------------------------------------- the live calls -- */

type Reply = { readonly data: unknown; readonly error: { readonly code?: string; readonly message?: string } | null };

/** Run one database call and hand its data to `read`, or say why there is none. */
async function ask<T>(
  call: (db: NonNullable<Awaited<ReturnType<typeof getSupabase>>>) => PromiseLike<Reply>,
  read: (data: unknown) => T,
): Promise<Result<T>> {
  try {
    const db = await getSupabase();
    if (db === null) return { ok: false, why: "not_ready" };
    const { data, error } = await call(db);
    return error === null ? { ok: true, value: read(data) } : { ok: false, why: whyFrom(error, online()) };
  } catch (error) {
    // The Supabase chunk itself did not load, which is nearly always the network.
    return { ok: false, why: whyFrom({ message: error instanceof Error ? error.message : "" }, online()) };
  }
}

const rows = (data: unknown): readonly Row[] => (Array.isArray(data) ? (data as Row[]) : []);

export const liveClient: ClassroomsClient = {
  async myClasses() {
    const [classes, canCreate] = await Promise.all([
      ask((db) => db.rpc("my_classes"), (data) => rows(data).map(readMyClass)),
      ask((db) => db.rpc("can_create_class"), (data) => data === true),
    ]);
    if (!classes.ok) return classes;
    return { ok: true, value: { classes: classes.value, canCreate: canCreate.ok && canCreate.value } };
  },
  preview: (code) => ask((db) => db.rpc("class_join_preview", { p_code: code }), (data) => readPreview(rows(data)[0])),
  join: (code) =>
    ask((db) => db.rpc("join_class", { p_code: code }), (data) => ({ status: status(rows(data)[0]?.status), classId: name(rows(data)[0]?.class_id) })),
  async classPage(id) {
    const [header, roster] = await Promise.all([
      ask((db) => db.rpc("class_header", { p_class: id }), (data) => rows(data)[0] ?? null),
      ask((db) => db.rpc("class_roster", { p_class: id }), rows),
    ]);
    if (!header.ok) return header;
    if (!roster.ok) return roster;
    return { ok: true, value: header.value === null ? null : readClassPage(header.value, roster.value) };
  },
  createClass: (className, term) => ask((db) => db.rpc("create_class", { p_name: className, p_term: term }), text),
  newCode: (id) => ask((db) => db.rpc("reset_join_code", { p_class: id }), text),
  async setJoining(id, on) {
    const done = await ask((db) => db.from("classes").update({ join_enabled: on }).eq("id", id).select("id"), rows);
    if (!done.ok) return done;
    // The row rules hide a class you do not teach, so nothing changed means not allowed.
    return done.value.length === 0 ? { ok: false, why: "not_allowed" } : { ok: true, value: null };
  },
  async leave(id) {
    const done = await ask((db) => db.rpc("leave_class", { p_class: id }), text);
    if (!done.ok) return done;
    return done.value === "owner" ? { ok: false, why: "not_allowed" } : { ok: true, value: null };
  },
  mostMissed: (id) => ask((db) => db.rpc("class_most_missed", { p_class: id }), (data) => readMissed(rows(data))),
};

/* ------------------------------------------------------ the dev switch --- */

/**
 * "?classes=student" on a dev server on this machine opens every state with
 * made-up classes, so the screens can be checked with no database. The names
 * are in devFake.ts. `import.meta.env.DEV` is false in a build, so the bundler
 * drops the import and the file never ships (classesClient.test.ts and
 * scripts/check-paywall-preview-absent.mjs both check).
 */
export function devScene(): string | null {
  if (!import.meta.env.DEV || typeof window === "undefined") return null;
  if (window.location.hostname !== "localhost" && window.location.hostname !== "127.0.0.1") return null;
  return new URLSearchParams(window.location.search).get("classes");
}

let chosen: Promise<ClassroomsClient> | null = null;

export function classroomsClient(): Promise<ClassroomsClient> {
  const scene = devScene();
  if (import.meta.env.DEV && scene !== null) {
    chosen ??= import("./devFake").then((fake) => fake.fakeClient(scene));
    return chosen;
  }
  return Promise.resolve(liveClient);
}
