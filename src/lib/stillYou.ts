/**
 * "Still you?" (owner, 17 Dec 2026).
 *
 * Once someone has signed in, Blueberry does not ask again while they keep using
 * it. But a device that has sat unused for a month may be in someone else's hands
 * now, so on opening after that long the sign-in card asks the account holder to
 * confirm before the page carries on.
 *
 * This file is the rule and the clock, kept pure so a test can pin both. The hook
 * that watches the session is `useStillYou.ts`.
 *
 * Presentation only, like every other gate in the browser: the Supabase session
 * stays valid underneath. It is a polite check against the wrong person picking
 * up the device, not a server-side lock.
 */

/** Thirty days, in milliseconds. */
export const STILL_YOU_AFTER_MS = 30 * 24 * 60 * 60 * 1000;

const KEY = "blueberry.lastActive.v1";

/**
 * Whether to ask "Still you?" when the page opens.
 *
 * - `lastActive`: when this device last saw the account in use, or null if it
 *   has never recorded one (a first visit, or a device from before this check).
 *   Null never asks: there is nothing to say the device sat idle.
 * - `lastSignIn`: when the account last actually signed in, from Supabase. A
 *   fresh sign-in counts as activity, which is what lets a Google round trip
 *   land without being asked a second time.
 * - A time in the future (a clock that was wrong) counts as now.
 */
export function stillYouDue(args: {
  lastActive: number | null;
  lastSignIn: number | null;
  now: number;
}): boolean {
  const { lastActive, lastSignIn, now } = args;
  if (lastActive === null || !Number.isFinite(lastActive)) return false;
  const latest = Math.max(lastActive, lastSignIn !== null && Number.isFinite(lastSignIn) ? lastSignIn : 0);
  return now - latest > STILL_YOU_AFTER_MS;
}

/** The stored last-active time, or null when there is none or storage is blocked. */
export function readLastActive(): number | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw === null) return null;
    const value = Number(raw);
    return Number.isFinite(value) ? value : null;
  } catch {
    return null;
  }
}

/** Remember that the account was in use at `now`. */
export function recordActive(now: number = Date.now()): void {
  try {
    localStorage.setItem(KEY, String(now));
  } catch {
    /* storage blocked: the device is never asked, which is the safe failure for a polite check */
  }
}

/** Supabase's `last_sign_in_at` as a number, or null when missing or unreadable. */
export function parseSignInTime(value: string | null | undefined): number | null {
  if (!value) return null;
  const at = Date.parse(value);
  return Number.isFinite(at) ? at : null;
}
