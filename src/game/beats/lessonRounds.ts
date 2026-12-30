/**
 * Which lesson reactions the student has already drawn clean with no help, on this device
 * (design: documentation/designs/reaction-rounds-and-daily.md, section 2).
 *
 * A lesson's reaction plays twice: with the ring, then without. Once the second pass has been clean, only that pass
 * plays on later visits. Keyed by the trainer question's id. An unreadable record reads as empty.
 *
 * `alone` keeps the second drawings finished with no help but with a wrong arrow on the way. They change nothing in the
 * lesson. The Bond Villain badge counts them (tabs/me/badgeStore.ts).
 */

import { browserStorage, type SettingsStorage } from "../settings/settingsStorage";

export const LESSON_ROUNDS_KEY = "blueberry.lesson.mech.v1";

/** One step's cost, as the trainer reports it. */
export interface StepTallied {
  readonly misses: number;
  readonly helped: boolean;
}

type Dates = Readonly<Record<string, number>>;

function readAll(storage: SettingsStorage): { readonly byId: Dates; readonly alone?: Dates } {
  try {
    const parsed = JSON.parse(storage.getItem(LESSON_ROUNDS_KEY) ?? "null") as { v?: number; byId?: Dates; alone?: Dates } | null;
    if (parsed?.v !== 1 || typeof parsed.byId !== "object" || parsed.byId === null) return { byId: {} };
    return typeof parsed.alone === "object" && parsed.alone !== null ? { byId: parsed.byId, alone: parsed.alone } : { byId: parsed.byId };
  } catch {
    return { byId: {} };
  }
}

export function drawnAlone(questionId: string, storage: SettingsStorage = browserStorage()): boolean {
  return readAll(storage).byId[questionId] !== undefined;
}

/** Keeps the first clean date; a later miss never takes it back. */
export function markDrawnAlone(questionId: string, storage: SettingsStorage = browserStorage(), at: number = Date.now()): void {
  const all = readAll(storage);
  if (all.byId[questionId] !== undefined) return;
  storage.setItem(LESSON_ROUNDS_KEY, JSON.stringify({ v: 1, ...all, byId: { ...all.byId, [questionId]: at } }));
}

/** Records a finished second drawing: clean, or only without help. */
export function noteSecondDrawing(questionId: string, steps: readonly StepTallied[], storage: SettingsStorage = browserStorage(), at: number = Date.now()): void {
  if (cleanAlone(steps)) return markDrawnAlone(questionId, storage, at);
  if (steps.length === 0 || steps.some((s) => s.helped)) return;
  const all = readAll(storage);
  if (all.alone?.[questionId] !== undefined) return;
  storage.setItem(LESSON_ROUNDS_KEY, JSON.stringify({ v: 1, ...all, alone: { ...all.alone, [questionId]: at } }));
}

/** Every question drawn to the end with no help, clean or not. */
export function drawnWithoutHelp(storage: SettingsStorage = browserStorage()): readonly string[] {
  const { byId, alone } = readAll(storage);
  return Object.keys({ ...byId, ...alone });
}

/** Every step right on the first check, with nothing shown. Pure. */
export function cleanAlone(steps: readonly StepTallied[]): boolean {
  return steps.length > 0 && steps.every((s) => s.misses === 0 && !s.helped);
}
