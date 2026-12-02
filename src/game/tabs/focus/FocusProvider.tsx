/**
 * The study timer in the game.
 *
 * ONE CLOCK, SHARED WITH THE SITE (3 Nov). The clock no longer lives here: it is
 * held in lib/useFocusTimer.ts's module, so the site header's button, this
 * provider's corner button and #/app/focus all read the same state and a session
 * started on the site carries on in the game. What this file still does:
 *  - mounts the timer's corner button (components/FocusTimer.tsx, placement
 *    "game") above every screen. It shows only while a session runs or its card
 *    is open, so it is also the session pill on every other tab;
 *  - keeps `useFocus()`, which #/app/focus and the Settings row read;
 *  - (1 Dec) connects the session model to the clock and the FocusShield once
 *    (lib/focusSession.ts installFocusSessionWiring), and shows Bloom's
 *    welcome-back note when a student returns to the page mid session. Leaving
 *    is recorded, never punished: Bloom is glad you are back, nothing more.
 */
import { useEffect, type ReactNode } from "react";
import { FocusTimer } from "@/components/FocusTimer";
import { formatClock, onPhaseChange, useFocusTimer } from "@/lib/useFocusTimer";
import { dismissReturned, dismissSummary, installFocusSessionWiring, useFocusSession, welcomeBackLine } from "@/lib/focusSession";
import { BlueberryMark } from "../../mascot/BlueberryMark";
import "../../app/ui/press.css";
import "./focus.css";

type Timer = ReturnType<typeof useFocusTimer>;

export type FocusApi = Timer;

/** The timer. It reads the one shared clock, so it works with or without the provider. */
export const useFocus: () => FocusApi = useFocusTimer;

/** How long Bloom's welcome-back note stays up. */
export const WELCOME_BACK_MS = 6000;

export function FocusProvider({ children }: { children: ReactNode }) {
  useEffect(() => installFocusSessionWiring(), []);
  // A break that runs out closes the end card too: otherwise the Focus tab would come
  // back to "You focused for ..." and offer the same break again.
  useEffect(() => onPhaseChange((from, to) => {
    if (from === "break" && to === "idle") dismissSummary();
  }), []);
  return (
    <>
      {children}
      <FocusTimer placement="game" />
      <WelcomeBackToast />
    </>
  );
}

function WelcomeBackToast() {
  const session = useFocusSession();
  const returned = session.returned;
  useEffect(() => {
    if (returned === null) return;
    const id = window.setTimeout(dismissReturned, WELCOME_BACK_MS);
    return () => window.clearTimeout(id);
  }, [returned]);
  if (returned === null) return null;
  return (
    <div className="focus-toast" role="status" data-focus-toast>
      <span className="focus-toast__bloom" aria-hidden>
        <BlueberryMark eyes mood="happy" className="h-full w-full" />
      </span>
      <span className="focus-toast__text">{welcomeBackLine(returned.awayMs)}</span>
      <button type="button" className="focus-toast__close" aria-label="Close" onClick={dismissReturned}>
        <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden>
          <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
        </svg>
      </button>
    </div>
  );
}

export { formatClock };
