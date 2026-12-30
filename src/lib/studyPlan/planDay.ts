/**
 * The schedule gift: everything on today's plan is done (owner, 29 Dec 2026:
 * "actually getting things done to the schedule"). The economy pays it once a
 * local day, and only on a day with study in the journal, so asking twice, or
 * ticking boxes without studying, earns nothing.
 */
import type { ProgressSource } from "@/game/app/progress";
import { isoOf, type StudyPlan } from "./plan";
import { studyPlanStore } from "./store";

/** Something was set for today, all of it is done, and some of it was done today. */
export function planDayDone(plan: StudyPlan | null, today: string): boolean {
  const items = plan?.items.filter((item) => item.date === today) ?? [];
  return items.length > 0 && items.every((item) => item.doneAt !== null) && items.some((item) => isoOf(new Date(item.doneAt!)) === today);
}

/** Pay today's gift if it is due. Returns whether it did. */
export function settlePlanDay(source: ProgressSource, now: Date = new Date()): boolean {
  return planDayDone(studyPlanStore.getSnapshot(), isoOf(now)) && source.earnPlanDayGift() !== null;
}

/** The Path and the Schedule page save the plan as work is finished (today.ts), so watching the plan is enough. */
export function watchPlanDay(source: ProgressSource): () => void {
  const settle = () => void settlePlanDay(source);
  settle();
  return studyPlanStore.subscribe(settle);
}
