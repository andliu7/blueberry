/**
 * Reading and writing times for the Focus page. Plain functions with no browser
 * in them, so src/game/test/focusTime.test.ts can check every case.
 */

/** The shortest and longest length a student can type, in minutes. */
export const TYPED_MIN = 1;
export const TYPED_MAX = 240;

export type TypedTime =
  /** Nothing was typed: keep the length as it was and say nothing. */
  | { readonly kind: "empty" }
  /** Not a time at all: keep the length and say what a time looks like. */
  | { readonly kind: "unreadable"; readonly message: string }
  /** A length to save. `message` is set only when it had to be changed to fit. */
  | { readonly kind: "minutes"; readonly minutes: number; readonly message: string | null };

/**
 * What the student typed, as minutes. "45" is minutes and "1:30" is hours and
 * minutes. "25:00" would be 25 hours, which is never a study session, so when
 * the first number is over 4 it is read the way the clock itself is written,
 * minutes and seconds.
 */
export function readTypedTime(text: string): TypedTime {
  const typed = text.trim().toLowerCase().replace(/\s*(m|min|mins|minutes)\.?$/, "");
  if (typed === "") return { kind: "empty" };
  const plain = /^\d+(\.\d+)?$/.exec(typed);
  const pair = /^(\d+):([0-5]?\d)$/.exec(typed);
  let minutes: number;
  if (plain !== null) minutes = Number(typed);
  else if (pair !== null) {
    const first = Number(pair[1]);
    const second = Number(pair[2]);
    minutes = first * 60 > TYPED_MAX ? first + second / 60 : first * 60 + second;
  } else return { kind: "unreadable", message: "That is not a time. Type minutes, like 45, or 1:30 for an hour and a half." };
  if (minutes > TYPED_MAX) return { kind: "minutes", minutes: TYPED_MAX, message: "The longest is 4 hours, so it is set to 240 minutes." };
  if (minutes < TYPED_MIN) return { kind: "minutes", minutes: TYPED_MIN, message: "The shortest is 1 minute, so it is set to 1 minute." };
  return { kind: "minutes", minutes: Math.round(minutes), message: null };
}

/** Time gone by, for the stopwatch: "0:00", "2:05", "1:02:05". Whole seconds passed, never rounded up. */
export function formatElapsed(ms: number): string {
  const total = Math.floor(Math.max(0, ms) / 1000);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = String(total % 60).padStart(2, "0");
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, "0")}:${seconds}` : `${minutes}:${seconds}`;
}
