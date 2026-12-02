/**
 * What onboarding still asks AFTER the first cleared lesson (design 12.3).
 *
 * Two asks moved out of the flow so a real question comes sooner: the daily
 * goal, which now sits on the first streak screen, and "How did you hear about
 * us?", which is one card on the path, shown once. Plus one quiet share
 * button. This file is the rules, pure, so a test can drive them.
 */
import type { EconomyEvent } from "@blueberry/economy";

/** True once the student has picked a goal anywhere (the streak screen or the Me tab). */
export function goalChosen(journal: readonly EconomyEvent[]): boolean {
  return journal.some((event) => event.kind === "settings" && event.dailyGoal !== undefined);
}

export function clearedLessons(journal: readonly EconomyEvent[]): number {
  return journal.filter((event) => event.kind === "node_cleared").length;
}

/** Per device, like the Pro ask's own state. Holds "1" once the card was answered or closed. */
export const HEAR_STORAGE_KEY = "blueberry.hearAsked";

/**
 * The card is for a new student. It needs one cleared lesson, and it stops
 * being offered after the third, so a student from before 19 Nov is not asked
 * months in.
 */
export const HEAR_LAST_CLEAR = 3;

export function hearCardDue(input: { readonly cleared: number; readonly asked: boolean; readonly onPath: boolean }): boolean {
  return input.onPath && !input.asked && input.cleared >= 1 && input.cleared <= HEAR_LAST_CLEAR;
}

export function hearAsked(storage: Pick<Storage, "getItem"> | null): boolean {
  try {
    return storage?.getItem(HEAR_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

export function markHearAsked(storage: Pick<Storage, "setItem"> | null): void {
  try {
    storage?.setItem(HEAR_STORAGE_KEY, "1");
  } catch {
    /* A full or blocked store: the card may show once more, which is harmless. */
  }
}

/** The address a friend is sent: the site's front door, never the student's own place in the game. */
export function shareUrl(location: Pick<Location, "origin" | "pathname">): string {
  return `${location.origin}${location.pathname}`;
}
