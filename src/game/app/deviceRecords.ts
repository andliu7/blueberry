/**
 * The five records a badge counts that never reach the journal: reactions
 * drawn, reactions drawn inside a lesson, Reaction of the Day, missed questions
 * and cards worked. They live on
 * this device only, so when another student signs in on it they change hands
 * the way the journal does (progressSync.ts): the last student's are put away
 * under their account, and this student's own come back, or start empty.
 *
 * The first account to sign in keeps them where they are, and takes the badge
 * ladder and badge hats made signed out (adoptDevice).
 */
import { LESSON_ROUNDS_KEY } from "../beats/lessonRounds";
import { CARD_LOG_KEY, keepCardLog } from "../cards/cardLog";
import { adoptHats, reloadHats } from "../mascot/bloomHats";
import { MISTAKE_KEY, mistakeBank } from "../mistakes/mistakeBank";
import { DAILY_KEY } from "../reactions/daily";
import { MECH_PROGRESS_KEY } from "../sandbox/mechanismProgress";
import { adoptLadder } from "../tabs/me/badgeStore";

const KEYS = [MECH_PROGRESS_KEY, LESSON_ROUNDS_KEY, DAILY_KEY, MISTAKE_KEY, CARD_LOG_KEY] as const;
const stashKey = (key: string, owner: string): string => `${key}.stash:${owner}`;

/** The first account on this device has signed in. Call once the device's owner has been written as `to`. */
export function adoptDevice(to: string, storage: Pick<Storage, "getItem" | "setItem">): void {
  try {
    adoptLadder(to, storage);
    adoptHats(to);
  } catch {
    /* Storage is full or blocked: the ladder counts itself again from the records. */
  }
}

/** Call once the device's owner has been written as `to`. */
export function swapDeviceRecords(from: string, to: string, storage: Pick<Storage, "getItem" | "setItem">): void {
  try {
    keepCardLog(storage);
  } catch {
    /* Storage is full or blocked: the loop below meets the same wall and leaves every record in place. */
  }
  for (const key of KEYS) {
    try {
      const theirs = storage.getItem(key);
      if (theirs !== null) storage.setItem(stashKey(key, from), theirs);
      // "{}" reads as an empty record in all five.
      storage.setItem(key, storage.getItem(stashKey(key, to)) ?? "{}");
    } catch {
      /* Storage is full or blocked. The record stays where it is: nobody's work is thrown away. */
    }
  }
  mistakeBank.reload();
  reloadHats();
}
