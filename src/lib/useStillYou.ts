import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/lib/AuthContext";
import { parseSignInTime, readLastActive, recordActive, stillYouDue } from "@/lib/stillYou";

/** How often an open, visible page refreshes the last-active time. */
const HEARTBEAT_MS = 5 * 60 * 1000;

/**
 * Decides once per signed-in account, when the page opens, whether to ask
 * "Still you?". While the account is in use it keeps the last-active time fresh,
 * so someone using Blueberry every week is never asked.
 *
 * Returns the email to prefill and `confirm`, which the card calls once the
 * person has signed in again.
 *
 * The decision is stored with the account id it was made for, so the profile
 * arriving a moment later cannot ask a second time, and a different account
 * signing in on the same page gets its own decision.
 */
export function useStillYou(): { due: boolean; email: string | null; confirm: () => void } {
  const { user, loading } = useAuth();
  const userId = user?.id ?? null;
  const [decision, setDecision] = useState<{ userId: string; due: boolean } | null>(null);

  // The one decision, on the first frame that knows who is signed in.
  useEffect(() => {
    if (loading || !user || decision?.userId === user.id) return;
    setDecision({
      userId: user.id,
      due: stillYouDue({
        lastActive: readLastActive(),
        lastSignIn: parseSignInTime(user.last_sign_in_at),
        now: Date.now(),
      }),
    });
  }, [loading, user, decision]);

  const current = decision && decision.userId === userId ? decision : null;
  const due = current?.due ?? false;
  const inUse = current !== null && !current.due;

  // In use: record now, then keep it fresh while the page is visible. Not while
  // the question is showing, so a card left waiting does not count as use.
  useEffect(() => {
    if (!inUse) return;
    const beat = () => {
      if (document.visibilityState === "visible") recordActive();
    };
    beat();
    const timer = window.setInterval(beat, HEARTBEAT_MS);
    document.addEventListener("visibilitychange", beat);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", beat);
    };
  }, [inUse]);

  const confirm = useCallback(() => {
    recordActive();
    setDecision((d) => (d ? { ...d, due: false } : d));
  }, []);

  return { due, email: user?.email ?? null, confirm };
}
