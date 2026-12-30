/**
 * What the study plan asks for today. The Path uses it to ring today's
 * lessons, so it answers without the Schedule page having been opened.
 */
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { progress } from "@/game/app/progress";
import { decks } from "@/game/cards/store";
import { mistakeBank } from "@/game/mistakes/mistakeBank";
import { readLessonTimes } from "./measured";
import { isoOf, type StudyPlan } from "./plan";
import { studyPlanStore } from "./store";
import { gameFacts, settle } from "./work";

/** Today's local date, kept right when the page is left open past midnight. */
export function useToday(): string {
  const [today, setToday] = useState(() => isoOf(new Date()));
  useEffect(() => {
    const look = () => setToday(isoOf(new Date()));
    const timer = window.setInterval(look, 60_000);
    document.addEventListener("visibilitychange", look);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", look);
    };
  }, []);
  return today;
}

/** Lesson ids (map nodes) a settled plan sets for today and has not seen finished. */
export function todaysLessons(plan: StudyPlan | null, today: string): ReadonlySet<string> {
  return new Set((plan?.items ?? []).flatMap((item) => (item.kind === "lesson" && item.date === today && item.doneAt === null && item.ref?.node !== undefined ? [item.ref.node] : [])));
}

/** The lessons to ring on the Path: today's, until each is finished. Empty with no plan. */
export function useTodaysLessons(): ReadonlySet<string> {
  const saved = useSyncExternalStore(studyPlanStore.subscribe, studyPlanStore.getSnapshot, () => null);
  const journal = useSyncExternalStore(progress.subscribe, progress.storedJournal);
  const mistakes = useSyncExternalStore(mistakeBank.subscribe, mistakeBank.getSnapshot);
  const deckState = useSyncExternalStore(decks.subscribe, decks.getSnapshot);
  const today = useToday();
  const plan = useMemo(
    () => (saved === null ? null : settle(saved, gameFacts(journal, mistakes.entries, deckState, readLessonTimes()), today, new Date()).plan),
    [saved, journal, mistakes, deckState, today],
  );
  // Saved, so missed work keeps the day it was given: worked out again after each finish, today would never end.
  useEffect(() => {
    if (plan !== saved) studyPlanStore.replace(plan);
  }, [plan, saved]);
  return useMemo(() => todaysLessons(plan, today), [plan, today]);
}
