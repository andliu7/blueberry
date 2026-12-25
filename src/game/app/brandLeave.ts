/**
 * Where the logo goes, and when it asks first (owner, 24 Dec). In a browser
 * with a mouse it goes to the website's home page, which is what its hover
 * says. In the app there is no hover, so a tap goes to the Path.
 */
import { isNativeShell } from "../../native/startPath";
import { hrefForTab } from "./routes";

export type BrandTarget = "site" | "path";
export type LeaveReason = "cards" | "focus";

/** The phone app, the site saved to a home screen, or a touch screen with no hover: all count as the app. */
export function brandTarget(): BrandTarget {
  if (isNativeShell()) return "path";
  const matches = (query: string) => typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia(query).matches;
  return matches("(display-mode: standalone)") || matches("(hover: none)") ? "path" : "site";
}

export function brandHref(target: BrandTarget): string {
  return target === "path" ? hrefForTab("pathway") : "#/";
}

/**
 * What the student is in the middle of, or null to go straight there. Lessons
 * are not here because they are full screen pages without the logo; their own
 * close button is the way out. An unfinished card round is lost, so it comes
 * before a focus session, which only carries on in the background.
 */
export function leaveReason(now: { readonly inCards: boolean; readonly inFocus: boolean; readonly alreadyThere: boolean }): LeaveReason | null {
  if (now.inCards) return "cards";
  if (now.inFocus && !now.alreadyThere) return "focus";
  return null;
}
