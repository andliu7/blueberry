/**
 * Strict mode's in-app half (DESIGN.md E3). While a strict session runs, a
 * surface the student switched off in Block apps shows a calm card instead of
 * its content, with the time left and a way back to the timer. No red, no
 * guilt: Bloom is calm and the page comes back on its own when the session ends.
 *
 * Small and eager on purpose: the shell wraps every tab in it, so it must not
 * pull the Focus screen's chunk in.
 */
import type { ReactNode } from "react";
import { isLocked, isOpenEnded, useFocusSession, type InAppSurface } from "@/lib/focusSession";
import { useFocusTimer } from "@/lib/useFocusTimer";
import { hrefForTab, type TabId } from "../../app/routes";
import { BlueberryMark } from "../../mascot/BlueberryMark";

/** Which allow-list surface a tab route belongs to. Focus itself is never locked. */
export function surfaceOfTab(tab: TabId, rest: readonly string[]): InAppSurface | null {
  switch (tab) {
    case "focus":
      return null;
    case "pathway":
      return rest[0] === "shop" ? "shop" : "path";
    case "trainer":
    case "courses":
      return "path";
    case "cards":
      return "cards";
    case "feed":
      return "feed";
    case "periodic":
    case "search":
    case "spectra":
      return "tools";
    default:
      return "me";
  }
}

export function StrictGate({ surface, children }: { readonly surface: InAppSurface | null; readonly children: ReactNode }) {
  const session = useFocusSession();
  const t = useFocusTimer();
  if (surface === null || !isLocked(session, surface)) return <>{children}</>;
  const min = Math.max(1, Math.ceil(t.remainingMs / 60_000));
  return (
    <div className="focus-lock" data-focus-lock={surface}>
      <span className="focus-lock__bloom" aria-hidden>
        <BlueberryMark eyes mood="calm" className="h-full w-full" />
      </span>
      <h1 className="focus-lock__title">Back after your session</h1>
      <p className="focus-lock__body">{isOpenEnded(session.active?.plannedMs ?? 0) ? "Your stopwatch is running." : `${min} min left.`}</p>
      <a className="btn3d btn3d--secondary" href={hrefForTab("focus")}>
        Back to the timer
      </a>
    </div>
  );
}
