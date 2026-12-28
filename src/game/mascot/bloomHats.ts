/**
 * Bloom's hats: which level earns each one, which one is on, and where a hat
 * may be worn. Names and drawings live in hats/ and load only when needed,
 * because this file is on the #/app first paint.
 *
 * THE HAT RULE (documentation/designs/bloom-growth.md).
 *  1. A level earns a hat, and an earned hat is kept for good. Nothing sells,
 *     hides or takes back a hat.
 *  2. Until the student picks, Bloom wears the newest one earned. After that
 *     their pick stands, "no hat" included. The one exception is the moment a
 *     new hat is won: Bloom keeps it on, unless the pick was "no hat".
 *  3. A costume is a sign and a hat is decoration, so the sign wins. Bloom is
 *     bareheaded as the referee (a graded quiz stays neutral), in the trench
 *     coat (the loupe sits at his temple) and in the nightcap (already a hat).
 *     He is also bareheaded in the chemistry states, where his own shape is
 *     the lesson, and on the loading screen.
 *
 * WHAT IS SAVED. One key on this device: the pick, and the level last seen.
 * The level is kept so a lesson opened from a cold link knows what is earned
 * before the header has drawn. It is a cosmetic check, never an entitlement.
 */
import { useSyncExternalStore } from "react";
import type { BerryCostume } from "./berryCostume";
import type { BerryState } from "./berryState";

export type BloomHat = "tophat" | "bell" | "flask" | "alchemist" | "ring";

/** The level that earns each hat, lowest first. */
export const HAT_LEVELS: readonly (readonly [BloomHat, number])[] = Object.freeze([
  ["tophat", 2],
  ["bell", 3],
  ["flask", 5],
  ["alchemist", 7],
  ["ring", 10],
] as const);

/** The hat won somewhere between two levels, the newest if there were several. Null when there was none. */
export function hatWonBetween(from: number, to: number): BloomHat | null {
  return HAT_LEVELS.findLast(([, level]) => level > from && level <= to)?.[0] ?? null;
}

export const isHatEarned = (hat: BloomHat, level: number): boolean => HAT_LEVELS.some(([id, at]) => id === hat && level >= at);

const BARE_COSTUMES: ReadonlySet<BerryCostume> = new Set(["referee", "trench", "nightcap"]);
const HAT_STATES: ReadonlySet<BerryState> = new Set(["neutral", "charged", "charred"]);

/** Rule 3, above. */
export function hatFits(costume: BerryCostume | undefined, state: BerryState): boolean {
  return HAT_STATES.has(state) && (costume === undefined || !BARE_COSTUMES.has(costume));
}

/** What the student picked: a hat, "none", or null when they never have. */
export type HatPick = BloomHat | "none" | null;

export interface HatRecord {
  readonly pick: HatPick;
  /** The level last seen on this device. */
  readonly level: number;
}

/** What Bloom has on. A pick this level has not earned (another account's) waits, unworn and not deleted. */
export function wornHat({ pick, level }: HatRecord): BloomHat | null {
  if (pick === "none") return null;
  return pick !== null && isHatEarned(pick, level) ? pick : hatWonBetween(0, level);
}

const KEY = "blueberry.bloom.hat.v1";
const FRESH: HatRecord = { pick: null, level: 1 };

function read(): HatRecord {
  try {
    const raw = JSON.parse(window.localStorage.getItem(KEY) ?? "{}") as { pick?: unknown; level?: unknown } | null;
    const pick = raw?.pick === "none" ? "none" : (HAT_LEVELS.find(([id]) => id === raw?.pick)?.[0] ?? null);
    return { pick, level: typeof raw?.level === "number" ? raw.level : 1 };
  } catch {
    return FRESH;
  }
}

let record: HatRecord | null = null;
const listeners = new Set<() => void>();

function getRecord(): HatRecord {
  record ??= typeof window === "undefined" ? FRESH : read();
  return record;
}

function change(next: HatRecord): void {
  const now = getRecord();
  if (now.pick === next.pick && now.level === next.level) return;
  record = next;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* blocked storage: the choice lasts this visit */
  }
  listeners.forEach((tell) => tell());
}

/** The student chose a hat, or none. */
export const pickHat = (pick: BloomHat | "none"): void => change({ ...getRecord(), pick });

/** The header says which level this account is on. */
export const noteLevel = (level: number): void => change({ ...getRecord(), level });

/** A level up was just shown: Bloom keeps the hat it brought (rule 2). */
export function keepNewHat(from: number, to: number): void {
  const won = hatWonBetween(from, to);
  const now = getRecord();
  change({ pick: won !== null && now.pick !== "none" ? won : now.pick, level: to });
}

function subscribe(tell: () => void): () => void {
  // Another tab changed the hat: read it again.
  const onStorage = (event: StorageEvent) => {
    if (event.key !== KEY) return;
    record = null;
    tell();
  };
  listeners.add(tell);
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(tell);
    window.removeEventListener("storage", onStorage);
  };
}

// useSyncExternalStore: re-renders a component when a value kept outside React changes.
export const useWornHat = (): BloomHat | null => useSyncExternalStore(subscribe, () => wornHat(getRecord()), () => null);
