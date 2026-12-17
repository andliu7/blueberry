/**
 * Who may open the practice app (#/app), as a pure function so tests drive it
 * without Supabase.
 *
 * Owner, 23 Oct (G1): "Before anything". A signed-out visitor is sent to the
 * sign-in page first, and comes back to where they were headed once signed in
 * (returnTo.ts). A build without Supabase has no sign-in at all, so it lets
 * everyone through rather than locking the app behind a page that cannot work.
 *
 * Owner, 16 Dec: the sign-in page is a suggestion, not a wall. A visitor who
 * pressed "Continue as guest" on it (guest.ts) is let in on later visits too.
 */

export type AppGateState = "game" | "wait" | "signin";

/**
 * The page is being served from this machine (owner, 29 Oct: keep the sign-in for the real
 * site, drop it on localhost). Exact hostnames only; the deployed site never matches.
 */
export function isLocalHost(hostname: string): boolean {
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]";
}

export function appGateFor(a: {
  configured: boolean;
  loading: boolean;
  signedIn: boolean;
  localHost?: boolean;
  guest?: boolean;
}): AppGateState {
  if (!a.configured || a.localHost) return "game";
  // Still waiting even for a guest: a stored session may be restoring, and a
  // signed-in player should open on their account rather than as a guest.
  if (a.loading) return "wait";
  return a.signedIn || a.guest ? "game" : "signin";
}
