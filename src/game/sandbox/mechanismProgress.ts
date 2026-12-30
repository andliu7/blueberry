/**
 * What the student has done with each sandbox mechanism, on this device only
 * (design: sandbox-reaction-trainer.md, section 11.1). No table and no server:
 * syncing it to the account is a separate design.
 *
 *   done     every step drawn
 *   watched  played before it was drawn
 *
 * The best status ever reached is kept: done beats watched. An unreadable
 * record reads as empty.
 *
 * ROUNDS (28 Dec 2026, designs/reaction-rounds-and-daily.md). Beside the status
 * a reaction keeps when each round was first won:
 *
 *   helpedAt  drawn with help
 *   soloAt    drawn clean with no help: its collection card fills in
 *   aloneAt   drawn to the end with no help, wrong arrows allowed. Not a round: the Bond Villain badge counts it
 *   goldAt    drawn clean again a week or more after soloAt: the card turns gold
 *
 * A round once won is never taken back.
 */

import { dayKey, type DayKey } from "../reactions/daily";
import { browserStorage, type SettingsStorage } from "../settings/settingsStorage";

export const MECH_PROGRESS_KEY = "blueberry.sandbox.mech.v1";

export type MechStatus = "done" | "watched";

export interface MechProgress {
  readonly v: 1;
  readonly byId: Readonly<Record<string, MechRecord>>;
}

export interface MechRecord {
  readonly status: MechStatus;
  readonly at: number;
  readonly helpedAt?: number;
  readonly soloAt?: number;
  readonly aloneAt?: number;
  readonly goldAt?: number;
  /** The last time a whole drawing was finished, clean or not. The study plan's gold redraw reads it. */
  readonly drawnAt?: number;
  /** Every local day a whole drawing was finished on. The Steady State badge counts them. */
  readonly days?: readonly DayKey[];
}

/** What to draw next: with help, on your own, or again after the week's gap. "kept" is all three done. */
export type RoundName = "help" | "solo" | "keep" | "kept";

/** How long a clean drawing has to rest before it can be won again as gold. */
export const GOLD_AFTER_MS = 7 * 24 * 60 * 60 * 1000;

const EMPTY: MechProgress = { v: 1, byId: {} };
const RANK: Readonly<Record<MechStatus, number>> = { watched: 1, done: 2 };

export function readProgress(storage: SettingsStorage = browserStorage()): MechProgress {
  try {
    const raw = storage.getItem(MECH_PROGRESS_KEY);
    if (raw === null) return EMPTY;
    const parsed = JSON.parse(raw) as Partial<MechProgress>;
    if (parsed.v !== 1 || typeof parsed.byId !== "object" || parsed.byId === null) return EMPTY;
    return { v: 1, byId: parsed.byId };
  } catch {
    return EMPTY;
  }
}

/** The record with `id` raised to `status`, never lowered. Pure. */
export function withStatus(p: MechProgress, id: string, status: MechStatus, at: number): MechProgress {
  const was = p.byId[id];
  if (was !== undefined && RANK[was.status] >= RANK[status]) return p;
  return { v: 1, byId: { ...p.byId, [id]: { ...was, status, at } } };
}

export function markProgress(id: string, status: MechStatus, storage: SettingsStorage = browserStorage()): MechProgress {
  const next = withStatus(readProgress(storage), id, status, Date.now());
  storage.setItem(MECH_PROGRESS_KEY, JSON.stringify(next));
  return next;
}

/** The round a reaction is on. A record from before rounds existed ("done", no times) has had its helped round. */
export function roundFor(record: MechRecord | undefined): RoundName {
  if (record === undefined) return "help";
  if (record.goldAt !== undefined) return "kept";
  if (record.soloAt !== undefined) return "keep";
  return record.helpedAt !== undefined || record.status === "done" ? "solo" : "help";
}

/**
 * When the gold round opens: the start of the day a week on, so a card that says "Gold from 4 Jan" is true all of
 * that day. Null while there is no clean drawing to come back to (or it is already gold).
 */
export function goldOpensAt(record: MechRecord | undefined): number | null {
  if (record?.soloAt === undefined || record.goldAt !== undefined) return null;
  const day = new Date(record.soloAt + GOLD_AFTER_MS);
  return day.setHours(0, 0, 0, 0);
}

export interface FinishedDrawing {
  /** The atom or bond to start on was ringed, or a hint or the answer was shown. */
  readonly helped: boolean;
  /** Checks that came back wrong, over every step. */
  readonly misses: number;
}

/**
 * The record after a whole reaction was drawn. Pure. Any finish is "done" and at least the helped round. Clean and
 * unhelped wins the solo round, and wins gold when the solo round is a week old.
 */
export function withDrawing(p: MechProgress, id: string, drawing: FinishedDrawing, at: number): MechProgress {
  const was = p.byId[id];
  const clean = !drawing.helped && drawing.misses === 0;
  const opens = goldOpensAt(was);
  const next: MechRecord = {
    ...was,
    status: "done",
    at: was?.status === "done" ? was.at : at,
    helpedAt: was?.helpedAt ?? at,
    drawnAt: at,
    days: [...new Set([...(was?.days ?? []), dayKey(new Date(at))])],
    ...(!drawing.helped && was?.aloneAt === undefined ? { aloneAt: at } : {}),
    ...(clean && was?.soloAt === undefined ? { soloAt: at } : {}),
    ...(clean && opens !== null && at >= opens ? { goldAt: at } : {}),
  };
  return { v: 1, byId: { ...p.byId, [id]: next } };
}

export function markDrawing(id: string, drawing: FinishedDrawing, storage: SettingsStorage = browserStorage()): MechProgress {
  const next = withDrawing(readProgress(storage), id, drawing, Date.now());
  storage.setItem(MECH_PROGRESS_KEY, JSON.stringify(next));
  return next;
}
