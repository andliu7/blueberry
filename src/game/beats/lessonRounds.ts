/**
 * Which lesson reactions the student has already drawn clean with no help, on this device
 * (design: documentation/designs/reaction-rounds-and-daily.md, section 2).
 *
 * A lesson's reaction plays twice: with the ring, then without. Once the second pass has been clean, only that pass
 * plays on later visits. Keyed by the trainer question's id. An unreadable record reads as empty.
 */

import { browserStorage, type SettingsStorage } from "../settings/settingsStorage";

export const LESSON_ROUNDS_KEY = "blueberry.lesson.mech.v1";

/** One step's cost, as the trainer reports it. */
export interface StepTallied {
  readonly misses: number;
  readonly helped: boolean;
}

function readAll(storage: SettingsStorage): Readonly<Record<string, number>> {
  try {
    const parsed = JSON.parse(storage.getItem(LESSON_ROUNDS_KEY) ?? "null") as { v?: number; byId?: Record<string, number> } | null;
    return parsed?.v === 1 && typeof parsed.byId === "object" && parsed.byId !== null ? parsed.byId : {};
  } catch {
    return {};
  }
}

export function drawnAlone(questionId: string, storage: SettingsStorage = browserStorage()): boolean {
  return readAll(storage)[questionId] !== undefined;
}

/** Keeps the first clean date; a later miss never takes it back. */
export function markDrawnAlone(questionId: string, storage: SettingsStorage = browserStorage(), at: number = Date.now()): void {
  const byId = readAll(storage);
  if (byId[questionId] !== undefined) return;
  storage.setItem(LESSON_ROUNDS_KEY, JSON.stringify({ v: 1, byId: { ...byId, [questionId]: at } }));
}

/** Every step right on the first check, with nothing shown. Pure. */
export function cleanAlone(steps: readonly StepTallied[]): boolean {
  return steps.length > 0 && steps.every((s) => s.misses === 0 && !s.helped);
}
