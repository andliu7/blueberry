/**
 * Bloom's hats: which level earns each one, which one is on, and where a hat
 * may be worn. Names and drawings live in hats/ and load only when needed,
 * because this file is on the #/app first paint.
 *
 * THE HAT RULE (documentation/designs/bloom-growth.md).
 *  1. A level or a finished badge earns a hat, and an earned hat is kept for
 *     good. Nothing sells, hides or takes back a hat.
 *  2. Until the student picks, Bloom wears the newest one a level earned. A
 *     badge's hat goes on when the student presses Wear on Me. After that
 *     their pick stands, "no hat" included. The one exception is the moment a
 *     new hat is won: Bloom keeps it on, unless the pick was "no hat".
 *  3. A costume is a sign and a hat is decoration, so the sign wins. Bloom is
 *     bareheaded as the referee (a graded quiz stays neutral), in the trench
 *     coat (the loupe sits at his temple) and in the nightcap (already a hat).
 *     He is also bareheaded in the chemistry states, where his own shape is
 *     the lesson, and on the loading screen.
 *
 * WHAT IS SAVED. One key on this device: the pick, the level last seen, and
 * the badge hats earned with the account they belong to.
 * They are kept so a lesson opened from a cold link knows what is earned
 * before the header has drawn. It is a cosmetic check, never an entitlement.
 */
import { useSyncExternalStore } from "react";
import type { BerryCostume } from "./berryCostume";
import type { BerryState } from "./berryState";

/** A hat from a level. */
export type LevelHat = "tophat" | "bell" | "flask" | "alchemist" | "ring";

/** A hat from finishing all three steps of a badge on Me (tabs/me/badgeLadder.ts). */
export const BADGE_HATS = ["straw", "bowler", "laurel", "gradcap", "hardhat", "bow", "sweatband", "beanie", "explorer", "chef"] as const;
export type BadgeHat = (typeof BADGE_HATS)[number];

export type BloomHat = LevelHat | BadgeHat;

/** The level that earns each hat, lowest first. */
export const HAT_LEVELS: readonly (readonly [LevelHat, number])[] = Object.freeze([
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

export const isHatEarned = (hat: BloomHat, level: number, badges: readonly BadgeHat[] = []): boolean =>
  HAT_LEVELS.some(([id, at]) => id === hat && level >= at) || badges.some((id) => id === hat);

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
  /** Hats earned from badges. Absent when there are none. */
  readonly badges?: readonly BadgeHat[];
}

/** What Bloom has on. A pick this level has not earned (another account's) waits, unworn and not deleted. */
export function wornHat({ pick, level, badges }: HatRecord): BloomHat | null {
  if (pick === "none") return null;
  return pick !== null && isHatEarned(pick, level, badges) ? pick : hatWonBetween(0, level);
}

const KEY = "blueberry.bloom.hat.v1";
/** Which account this device's progress belongs to: OWNER_KEY in app/progressSync.ts, which is too big to import here. */
export const DEVICE_OWNER_KEY = "blueberry.progress.owner.v1";
const FRESH: HatRecord = { pick: null, level: 1 };

function read(): HatRecord {
  try {
    const raw = JSON.parse(window.localStorage.getItem(KEY) ?? "{}") as { pick?: unknown; level?: unknown; badges?: unknown; owner?: unknown } | null;
    const pick = raw?.pick === "none" ? "none" : (HAT_LEVELS.find(([id]) => id === raw?.pick)?.[0] ?? BADGE_HATS.find((id) => id === raw?.pick) ?? null);
    const level = typeof raw?.level === "number" ? raw.level : 1;
    // Another account's badge hats stay in their box. A record made signed out has no owner until adoptHats names one.
    const mine = (raw?.owner ?? null) === window.localStorage.getItem(DEVICE_OWNER_KEY);
    const saved = raw?.badges;
    const badges = mine && Array.isArray(saved) ? BADGE_HATS.filter((id) => saved.includes(id)) : [];
    return badges.length > 0 ? { pick, level, badges } : { pick, level };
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
  if (now.pick === next.pick && now.level === next.level && now.badges === next.badges) return;
  record = next;
  try {
    const owner = next.badges === undefined ? null : window.localStorage.getItem(DEVICE_OWNER_KEY);
    window.localStorage.setItem(KEY, JSON.stringify(owner === null ? next : { ...next, owner }));
  } catch {
    /* blocked storage: the choice lasts this visit */
  }
  listeners.forEach((tell) => tell());
}

/** The student chose a hat, or none. */
export const pickHat = (pick: BloomHat | "none"): void => change({ ...getRecord(), pick });

/** Me says which badge hats this account has earned. */
export function noteBadgeHats(earned: readonly BadgeHat[]): void {
  const { badges, ...rest } = getRecord();
  if ((badges ?? []).join() === earned.join()) return;
  change(earned.length > 0 ? { ...rest, badges: earned } : rest);
}

/** The first account to sign in takes the badge hats earned signed out. */
export function adoptHats(to: string): void {
  const raw = JSON.parse(window.localStorage.getItem(KEY) ?? "null") as { badges?: unknown; owner?: unknown } | null;
  if (raw?.badges !== undefined && raw.owner === undefined) window.localStorage.setItem(KEY, JSON.stringify({ ...raw, owner: to }));
  reloadHats();
}

/** Another account has taken this device: read the saved record again, so the last student's badge hats come off. */
export function reloadHats(): void {
  record = null;
  listeners.forEach((tell) => tell());
}

/** The header says which level this account is on. */
export const noteLevel = (level: number): void => change({ ...getRecord(), level });

/** A level up was just shown: Bloom keeps the hat it brought (rule 2). */
export function keepNewHat(from: number, to: number): void {
  const won = hatWonBetween(from, to);
  const now = getRecord();
  change({ ...now, pick: won !== null && now.pick !== "none" ? won : now.pick, level: to });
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
export const useBadgeHats = (): readonly BadgeHat[] | undefined => useSyncExternalStore(subscribe, () => getRecord().badges, () => undefined);
export const useWornHat = (): BloomHat | null => useSyncExternalStore(subscribe, () => wornHat(getRecord()), () => null);
