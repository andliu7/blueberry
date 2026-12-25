/**
 * Where the study plan is kept: one versioned localStorage key, read with
 * useSyncExternalStore. On this device only. Every write replaces the plan
 * and stamps updatedAt, so a later account sync can compare the two copies.
 */
import { isIso, OWN_COLORS, type StudyItem, type StudyPlan } from "./plan";

export const STUDY_PLAN_KEY = "blueberry.studyPlan.v1";

const KINDS = ["lesson", "practice", "cards", "exam", "own"];

function itemOf(value: unknown): StudyItem | null {
  const v = value as StudyItem | null;
  if (v === null || typeof v !== "object") return null;
  if (typeof v.id !== "string" || typeof v.title !== "string" || !KINDS.includes(v.kind) || !isIso(v.date)) return null;
  if (typeof v.minutes !== "number" || !(v.minutes > 0)) return null;
  return {
    ...v,
    doneAt: typeof v.doneAt === "string" ? v.doneAt : null,
    doneBy: v.doneBy === "game" || v.doneBy === "you" ? v.doneBy : null,
    why: typeof v.why === "string" ? v.why : null,
    note: typeof v.note === "string" ? v.note : "",
    color: v.color !== undefined && OWN_COLORS.includes(v.color) ? v.color : undefined,
  };
}

/** The saved plan, or null when the value is not one. A damaged item is dropped, not the plan. */
export function parsePlan(raw: string | null): StudyPlan | null {
  if (raw === null) return null;
  try {
    const p = JSON.parse(raw) as StudyPlan | null;
    if (p === null || typeof p !== "object" || p.version !== 1 || !Array.isArray(p.items)) return null;
    if (!isIso(p.start) || !isIso(p.exam?.date) || typeof p.exam.title !== "string" || !Array.isArray(p.unitIds)) return null;
    const off = p.daysOff;
    if (!off || !Array.isArray(off.weekdays) || !Array.isArray(off.dates) || !Array.isArray(off.except)) return null;
    if (typeof p.dailyLimit !== "number" || typeof p.createdAt !== "string") return null;
    return { ...p, items: p.items.map(itemOf).filter((item): item is StudyItem => item !== null) };
  } catch {
    return null;
  }
}

type Storage = Pick<globalThis.Storage, "getItem" | "setItem" | "removeItem">;

export function createStudyPlanStore(storage: () => Storage | undefined) {
  const listeners = new Set<() => void>();
  let cache: { raw: string | null; plan: StudyPlan | null } = { raw: null, plan: null };
  // Set when storage refuses a write, so the plan still works until the page closes.
  let memory: StudyPlan | null = null;
  const read = () => {
    try {
      return storage()?.getItem(STUDY_PLAN_KEY) ?? null;
    } catch {
      return null;
    }
  };
  const getSnapshot = (): StudyPlan | null => {
    if (memory !== null) return memory;
    const raw = read();
    if (raw !== cache.raw) cache = { raw, plan: parsePlan(raw) };
    return cache.plan;
  };
  return {
    getSnapshot,
    subscribe(listener: () => void) {
      listeners.add(listener);
      // Another tab changed the plan.
      const onStorage = (e: StorageEvent) => {
        if (e.key === STUDY_PLAN_KEY) listener();
      };
      if (typeof window !== "undefined") window.addEventListener("storage", onStorage);
      return () => {
        listeners.delete(listener);
        if (typeof window !== "undefined") window.removeEventListener("storage", onStorage);
      };
    },
    replace(plan: StudyPlan | null) {
      const next = plan === null ? null : { ...plan, updatedAt: Date.now() };
      memory = null;
      try {
        const store = storage();
        if (store === undefined) memory = next;
        else if (next === null) store.removeItem(STUDY_PLAN_KEY);
        else store.setItem(STUDY_PLAN_KEY, JSON.stringify(next));
      } catch {
        memory = next;
      }
      for (const listener of listeners) listener();
    },
  };
}

export const studyPlanStore = createStudyPlanStore(() => {
  try {
    return typeof localStorage === "undefined" ? undefined : localStorage;
  } catch {
    return undefined;
  }
});
