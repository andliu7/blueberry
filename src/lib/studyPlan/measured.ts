/**
 * How long lessons really take this student (plan, 29 Dec: "record how long
 * lessons really take on the student's device, leaving out time away from the
 * screen"). Kept on this device only and sent nowhere.
 *
 * A lesson page calls startLessonTimer when it opens and the returned function
 * when it closes. Time counts only while the tab is showing and the student
 * did something in the last minute. A lesson left half done and opened again
 * adds up, and it teaches the pace only once it has been finished.
 */
import { lessonMinutes } from "./lessonTimes";

export const LESSON_TIMES_KEY = "blueberry.lessonTimes.v1";
/** No input for this long and the clock stops until the next one. */
export const IDLE_MS = 60_000;
/** Lessons finished before the student's own pace replaces the usual one. */
export const LESSONS_FOR_PACE = 3;
/** A sitting is written down this often while it runs, so a closed tab loses little. */
const SAVE_EVERY_MS = 10_000;
/** Less than this for a whole lesson was clicking through, not a pace. */
const SHORTEST_LESSON_SECONDS = 30;
/** Sittings kept for one lesson. */
const KEEP_SITTINGS = 12;

/** One stay on a lesson: when it opened (ms) and the active seconds in it. */
export interface Sitting {
  readonly from: number;
  readonly seconds: number;
}
export type LessonTimes = Readonly<Record<string, readonly Sitting[]>>;

const isSitting = (v: unknown): v is Sitting => {
  const s = v as Sitting | null;
  return typeof s === "object" && s !== null && Number.isFinite(s.from) && Number.isFinite(s.seconds) && s.seconds > 0;
};

export function parseLessonTimes(raw: string | null): LessonTimes {
  try {
    const parsed = JSON.parse(raw ?? "null") as { v?: unknown; byLesson?: unknown } | null;
    if (parsed?.v !== 1 || typeof parsed.byLesson !== "object" || parsed.byLesson === null) return {};
    return Object.fromEntries(
      Object.entries(parsed.byLesson as Record<string, unknown>).map(([id, sittings]) => [id, Array.isArray(sittings) ? sittings.filter(isSitting) : []]),
    );
  } catch {
    return {};
  }
}

export function readLessonTimes(): LessonTimes {
  try {
    return parseLessonTimes(localStorage.getItem(LESSON_TIMES_KEY));
  } catch {
    return {};
  }
}

/** Write one sitting, replacing its own earlier save (the same start) and leaving every other lesson alone. */
function saveSitting(lessonId: string, sitting: Sitting): void {
  try {
    const all = readLessonTimes();
    const others = (all[lessonId] ?? []).filter((s) => s.from !== sitting.from);
    localStorage.setItem(LESSON_TIMES_KEY, JSON.stringify({ v: 1, byLesson: { ...all, [lessonId]: [...others, sitting].slice(-KEEP_SITTINGS) } }));
  } catch {
    // Storage is blocked or full: the estimates stay the usual ones.
  }
}

const INPUTS = ["pointerdown", "pointermove", "keydown", "wheel", "touchstart", "scroll"] as const;

/**
 * Start counting active time on a lesson. Returns the function that stops it;
 * calling that more than once is safe.
 */
export function startLessonTimer(lessonId: string): () => void {
  if (typeof window === "undefined" || typeof document === "undefined") return () => {};
  const from = Date.now();
  let counted = 0;
  let mark = from;
  let lastInput = from;
  let savedAt = from;
  let stopped = false;

  /** Add the time since the last look, up to one idle minute after the last input. */
  const count = (now: number) => {
    counted += Math.max(0, Math.min(now, lastInput + IDLE_MS) - mark);
    mark = now;
  };
  const save = (now: number) => {
    savedAt = now;
    const seconds = Math.round(counted / 1000);
    if (seconds > 0) saveSitting(lessonId, { from, seconds });
  };
  const onInput = () => {
    if (document.hidden) return;
    const now = Date.now();
    count(now);
    lastInput = now;
    if (now - savedAt >= SAVE_EVERY_MS) save(now);
  };
  const pause = () => {
    count(Date.now());
    // Nothing more counts until the student is back.
    lastInput = -Infinity;
    save(Date.now());
  };
  const onVisibility = () => {
    if (document.hidden) return pause();
    mark = lastInput = Date.now();
  };

  if (document.hidden) lastInput = -Infinity;
  for (const name of INPUTS) window.addEventListener(name, onInput, { passive: true, capture: true });
  document.addEventListener("visibilitychange", onVisibility);
  window.addEventListener("pagehide", pause);
  return () => {
    if (stopped) return;
    stopped = true;
    pause();
    for (const name of INPUTS) window.removeEventListener(name, onInput, { capture: true });
    document.removeEventListener("visibilitychange", onVisibility);
    window.removeEventListener("pagehide", pause);
  };
}

/**
 * The student's pace: 1 is our usual estimate, 1.5 is half as long again.
 * Null until three lessons are finished. Each finished lesson is compared with
 * its OWN estimate, because lessons differ in length, and the middle one is
 * used so one slow evening does not move the plan. Only the sittings up to the
 * first finish count: a repeat is quicker and says nothing about a new lesson.
 *
 * `firstFinish` gives the time (ms) a lesson was first finished, or null.
 */
export function paceFrom(times: LessonTimes, firstFinish: (lessonId: string) => number | null): number | null {
  const ratios: number[] = [];
  for (const [id, sittings] of Object.entries(times)) {
    const finished = firstFinish(id);
    const usual = lessonMinutes(id);
    if (finished === null || usual === null) continue;
    const seconds = sittings.filter((s) => s.from <= finished).reduce((sum, s) => sum + s.seconds, 0);
    if (seconds >= SHORTEST_LESSON_SECONDS) ratios.push(seconds / 60 / usual);
  }
  if (ratios.length < LESSONS_FOR_PACE) return null;
  ratios.sort((a, b) => a - b);
  const half = ratios.length / 2;
  return (ratios[Math.ceil(half) - 1]! + ratios[Math.floor(half)]!) / 2;
}
