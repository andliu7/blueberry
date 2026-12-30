/** The welcome sheet's own file, fetched only once the page is idle: the sheet, and the facts it is built from. */
import { gameFacts, settle } from "@/lib/studyPlan/work";
import { readLessonTimes } from "@/lib/studyPlan/measured";
import { isoOf, type StudyPlan } from "@/lib/studyPlan/plan";
import { studyPlanStore } from "@/lib/studyPlan/store";
import { progress } from "../app/progress";
import { decks } from "../cards/store";
import { adoptCardGifts } from "../chest/cardGifts";
import { mistakeBank } from "../mistakes/mistakeBank";
import { welcomeModel, type WelcomeModel } from "./welcomeModel";

export { default as WelcomeSheet } from "./WelcomeSheet";

/** The plan as it stands now, with finished work ticked, the same way the Path reads it. */
function settledPlan(now: Date): StudyPlan | null {
  const plan = studyPlanStore.getSnapshot();
  return plan === null ? null : settle(plan, gameFacts(progress.storedJournal(), mistakeBank.getSnapshot().entries, decks.getSnapshot(), readLessonTimes()), isoOf(now), now).plan;
}

/** What the sheet says now, for a sheet that opened at `openedAt`. Null is no sheet. */
export function readWelcome(openedAt: string, seenAt: string | null): WelcomeModel | null {
  const now = new Date();
  return welcomeModel({ journal: progress.storedJournal(), plan: settledPlan(now), seenAt, openedAt, now: now.toISOString() });
}

/** Cards from gifts opened on another device, or in a tab closed too soon, join the deck here. */
export function catchUpCards(): void {
  void adoptCardGifts(progress.storedJournal());
}
