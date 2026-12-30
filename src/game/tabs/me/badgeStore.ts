/**
 * The highest each badge has ever reached, kept on this device so nothing on
 * the ladder moves down. Kept per account, because two students can share a
 * browser. A record made before signing in is handed to the first account that
 * signs in, at that moment (adoptLadder, called by app/deviceRecords.ts). No
 * other account can ever read it.
 *
 * This is a memory of what was already counted, never proof of anything: a
 * badge pays nothing and opens nothing but a hat.
 */
import type { EconomyEvent } from "@blueberry/economy";
import { drawnWithoutHelp } from "../../beats/lessonRounds";
import { readCardLog } from "../../cards/cardLog";
import { lessonTrainerFor } from "../../content/u1/lessonTrainers";
import { PATHWAY_UNITS } from "../../demo/pathwayMap";
import { DEVICE_OWNER_KEY, noteBadgeHats } from "../../mascot/bloomHats";
import { mistakeBank } from "../../mistakes/mistakeBank";
import { WATCH_INDEX } from "../../pathway-sheet/watchIndex.generated";
import { dayKey, readDaily } from "../../reactions/daily";
import { readProgress } from "../../sandbox/mechanismProgress";
import { browserStorage, type SettingsStorage } from "../../settings/settingsStorage";
import { NOTHING_YET, badgesFrom, countAll, hatsEarned, raise, type Best, type DeviceCounts } from "./badgeLadder";

export const BADGE_KEY = "blueberry.badges.v1";

export interface SavedLadder {
  readonly best: Best;
  /** The steps the student has already looked at. Null when the ladder was never opened. */
  readonly seen: Best["steps"] | null;
  /** Study days and fixed questions once seen in the device records, which drop old rows. */
  readonly days?: readonly string[];
  readonly fixed?: readonly string[];
}

type ByOwner = Readonly<Record<string, SavedLadder>>;

function readAll(storage: SettingsStorage): ByOwner {
  try {
    const parsed = JSON.parse(storage.getItem(BADGE_KEY) ?? "{}") as { v?: number; by?: ByOwner } | null;
    return parsed?.v === 1 && typeof parsed.by === "object" && parsed.by !== null ? parsed.by : {};
  } catch {
    return {};
  }
}

/** The account this device's progress belongs to, or "" before the first sign-in. */
export const ownerOf = (storage: SettingsStorage = browserStorage()): string => storage.getItem(DEVICE_OWNER_KEY) ?? "";

export function readLadder(storage: SettingsStorage = browserStorage()): SavedLadder {
  const row = readAll(storage)[ownerOf(storage)];
  return { best: { counts: row?.best?.counts ?? NOTHING_YET.counts, steps: row?.best?.steps ?? NOTHING_YET.steps }, seen: row?.seen ?? null, days: row?.days ?? [], fixed: row?.fixed ?? [] };
}

export function saveLadder(next: SavedLadder, storage: SettingsStorage = browserStorage()): void {
  storage.setItem(BADGE_KEY, JSON.stringify({ v: 1, by: { ...readAll(storage), [ownerOf(storage)]: next } }));
}

/** The first account to sign in takes the ladder made signed out, and nothing is left for a second one to find. */
export function adoptLadder(to: string, storage: SettingsStorage = browserStorage()): void {
  const { [""]: signedOut, ...accounts } = readAll(storage);
  if (signedOut !== undefined) storage.setItem(BADGE_KEY, JSON.stringify({ v: 1, by: { [to]: signedOut, ...accounts } }));
}

const union = (a: readonly string[] = [], b: readonly string[]): readonly string[] => [...new Set([...a, ...b])];

/** The Sandbox's name for a reaction a lesson draws in its own trainer, so drawing it in both places counts once. */
const SANDBOX_NAME: ReadonlyMap<string, string> = new Map(
  PATHWAY_UNITS.flatMap((unit) => unit.nodes)
    .flatMap((node): (readonly [string, string])[] => {
      const link = lessonTrainerFor(node.id) ?? node.playable;
      const mech = WATCH_INDEX[node.id]?.push;
      return link === undefined || link.kind === "beat" || mech === undefined ? [] : [[link.id, mech]];
    })
    // Two lessons can share one drawing. The first lesson's name for it stands.
    .reverse(),
);

/** Every reaction drawn to the end with no help, in the Sandbox, as the Reaction of the Day or in a lesson. A wrong arrow on the way is fine. */
function drawnUnaided(storage: SettingsStorage): number {
  const sandbox = Object.entries(readProgress(storage).byId).filter(([, record]) => record.aloneAt !== undefined || record.soloAt !== undefined);
  return new Set([...sandbox.map(([id]) => id), ...drawnWithoutHelp(storage).map((id) => SANDBOX_NAME.get(id) ?? id)]).size;
}

/** Every local day these four device records show work on. A reaction only watched is not work. */
function daysWorked(storage: SettingsStorage): readonly string[] {
  const times: number[] = [];
  const days = [...Object.keys(readDaily(storage)), ...Object.keys(readCardLog(storage).days)];
  for (const record of Object.values(readProgress(storage).byId)) {
    days.push(...(record.days ?? []));
    for (const at of [record.helpedAt, record.soloAt, record.goldAt, record.drawnAt, record.status === "done" ? record.at : undefined]) if (at !== undefined) times.push(at);
  }
  for (const entry of mistakeBank.getSnapshot().entries) if (typeof entry.fixedAt === "string") times.push(Date.parse(entry.fixedAt));
  return [...days, ...times.filter(Number.isFinite).map((at) => dayKey(new Date(at)))];
}

/** Fixed questions: the ones already remembered, and every one the mistake bank still holds. */
const fixedNow = (saved: SavedLadder): readonly string[] =>
  union(
    saved.fixed,
    mistakeBank
      .getSnapshot()
      .entries.filter((entry) => typeof entry.fixedAt === "string" || entry.fixedBefore === true)
      .map((entry) => entry.key),
  );

/** Call when a missed question is got right. The bank drops its oldest rows, so the ladder must learn the fix and its day now. */
export function noteFix(storage: SettingsStorage = browserStorage()): void {
  const saved = readLadder(storage);
  saveLadder({ ...saved, days: union(saved.days, daysWorked(storage)), fixed: fixedNow(saved) }, storage);
}

/** `saved` raised by everything on record now. Nothing is written. */
export function countLadder(saved: SavedLadder, journal: readonly EconomyEvent[], xp: number, storage: SettingsStorage = browserStorage()): SavedLadder & { readonly days: readonly string[] } {
  const days = union(saved.days, daysWorked(storage));
  const fixed = fixedNow(saved);
  const device: DeviceCounts = {
    soloReactions: drawnUnaided(storage),
    fixedMistakes: fixed.length,
    dailyReactions: Object.keys(readDaily(storage)).length,
    cardLog: readCardLog(storage),
    days,
  };
  return { best: raise(saved.best, countAll(journal, xp, device)), seen: saved.seen, days, fixed };
}

/** Saves the ladder, and puts the hats it has earned on Bloom's shelf. */
export function keepLadder(next: SavedLadder, storage: SettingsStorage = browserStorage()): void {
  saveLadder(next, storage);
  noteBadgeHats(hatsEarned(badgesFrom(next.best)));
}

/** Counts and saves in one go, for a screen that shows the hats but not the ladder. */
export function noteLadder(journal: readonly EconomyEvent[], xp: number): void {
  keepLadder(countLadder(readLadder(), journal, xp));
}
