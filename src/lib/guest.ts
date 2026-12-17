/**
 * "Continue as guest" (owner, 16 Dec: "should not force users to sign in first
 * when practicing but it can suggest the sign in page").
 *
 * The sign-in page is still where a signed-out visitor lands on the way into
 * the game, but a grey button there lets them in without an account. The
 * choice is kept on this device, so the next visit goes straight to the game
 * instead of asking again. A guest's progress is the same local journal every
 * signed-out player already has; the first account to sign in on this device
 * adopts it (app/progressSync.ts), so nothing is lost by signing in later.
 *
 * This only decides what the browser draws. Anything that costs money or
 * belongs to an account is still checked on the server (RLS and the Edge
 * Functions), which a guest has no token for.
 *
 * localStorage, not sessionStorage: the point is to not ask again next week.
 */

const KEY = "blueberry.guest.v1";

/** True when this device chose to play as a guest. Blocked storage reads as no. */
export function isGuest(): boolean {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

/** Remember the guest choice on this device. */
export function chooseGuest(): void {
  try {
    localStorage.setItem(KEY, "1");
  } catch {
    /* storage blocked: they get in this time and are asked again next visit */
  }
}

/** Forget the guest choice, so the next visit suggests signing in again. */
export function forgetGuest(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* storage blocked: nothing was remembered */
  }
}
