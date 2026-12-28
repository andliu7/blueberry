/**
 * The focus SESSION around the one clock (gauntlet 1 Dec, DESIGN.md E3).
 *
 * The clock is still lib/useFocusTimer.ts, untouched in what it does: one store,
 * time derived from Date.now(), shared by the site and the game. This file holds
 * what a session adds on top, stored separately under its own key so the site's
 * timer never has to know about it:
 *
 *  - the PLAN: which preset, strict mode, what stays open inside Blueberry, and
 *    Opal-shaped schedules ("Weekdays at 6:00 pm, 50 min");
 *  - the ACTIVE session and its LEAVES: every time the page was hidden during
 *    focus. A leave is recorded, never punished. The only place it shows is the
 *    end-of-session line, "Focused 23 of 25 minutes. You left the page twice.";
 *  - the LAST session's log, for that one summary card.
 *
 * Nothing here pays, unlocks or charges anything (owner question 2 is open).
 *
 * The pure helpers (presetOf, focusedFigure, summaryLine, scheduleState, ...)
 * take time as a parameter so the tests pin them with a fixed `now`.
 */
import { useSyncExternalStore } from "react";
import { flashTitle, onPhaseChange, readFocusTimer, subscribeFocusTimer, type TimerSettings } from "./useFocusTimer";
import { focusShield } from "./focusShield";
import type { ShieldEvent } from "./focusShield/types";

/* ---------------------------------------------------------------- presets -- */

export type FocusPresetId = "pomodoro" | "deep" | "long" | "open" | "custom";

/** The stopwatch is a session so long that only End finishes it. It was called "No limit" until 28 Dec; the saved id "open" stays. */
export const OPEN_MINUTES = 600;

export interface FocusPreset {
  readonly id: Exclude<FocusPresetId, "custom">;
  readonly label: string;
  readonly focusMinutes: number;
  readonly breakMinutes: number;
}

export const FOCUS_PRESETS: readonly FocusPreset[] = [
  { id: "pomodoro", label: "25 min", focusMinutes: 25, breakMinutes: 5 },
  { id: "deep", label: "50 min", focusMinutes: 50, breakMinutes: 10 },
  { id: "long", label: "90 min", focusMinutes: 90, breakMinutes: 15 },
  { id: "open", label: "Stopwatch", focusMinutes: OPEN_MINUTES, breakMinutes: 10 },
];

/** Which chip the clock's settings match. Derived, so the clock and the chips can never disagree. */
export function presetOf(settings: Pick<TimerSettings, "focusMinutes" | "breakMinutes">): FocusPresetId {
  // Any break length: the site's timer card can change the break without touching the preset.
  if (settings.focusMinutes >= OPEN_MINUTES) return "open";
  const hit = FOCUS_PRESETS.find((p) => p.focusMinutes === settings.focusMinutes && p.breakMinutes === settings.breakMinutes);
  return hit?.id ?? "custom";
}

export function presetById(id: FocusPresetId): FocusPreset | null {
  return FOCUS_PRESETS.find((p) => p.id === id) ?? null;
}

export function isOpenEnded(plannedMs: number): boolean {
  return plannedMs >= OPEN_MINUTES * 60_000;
}

/* ------------------------------------------------------------------- plan -- */

export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export interface FocusSchedule {
  readonly id: string;
  /** 0 = Sunday. */
  readonly days: readonly Weekday[];
  /** "18:00", local time. */
  readonly start: string;
  readonly minutes: number;
  readonly preset: FocusPresetId;
  readonly strict: boolean;
}

export type InAppSurface = "path" | "cards" | "sandbox" | "tools" | "feed" | "shop" | "me";

export const IN_APP_SURFACES: readonly { readonly id: InAppSurface; readonly label: string }[] = [
  { id: "path", label: "Path and lessons" },
  { id: "cards", label: "Cards" },
  { id: "sandbox", label: "Sandbox" },
  { id: "tools", label: "Tools" },
  { id: "me", label: "Me" },
  { id: "feed", label: "Feed" },
  { id: "shop", label: "Shop" },
];

/** Feed and Shop stay out by default: they are the two places a session leaks into. */
export const DEFAULT_ALLOW: readonly InAppSurface[] = ["path", "cards", "sandbox", "tools", "me"];

export interface FocusPlan {
  /** No pause, End needs a 2 s hold, surfaces outside the allow list show a calm lock card. */
  readonly strict: boolean;
  /** Opaque token from a native app picker; null on web. */
  readonly blockSelection: string | null;
  readonly inAppAllow: readonly InAppSurface[];
  readonly schedules: readonly FocusSchedule[];
}

export const DEFAULT_PLAN: FocusPlan = {
  strict: false,
  blockSelection: null,
  inAppAllow: DEFAULT_ALLOW,
  schedules: [],
};

/* --------------------------------------------------------------- sessions -- */

export interface FocusLeave {
  readonly at: number;
  readonly back: number | null;
}

export interface ActiveSession {
  readonly id: string;
  readonly startedAt: number;
  readonly plannedMs: number;
  readonly strict: boolean;
  readonly leaves: readonly FocusLeave[];
}

export interface FocusSessionLog {
  readonly startedAt: number;
  readonly plannedMs: number;
  readonly focusedMs: number;
  readonly leaves: readonly FocusLeave[];
  readonly endedEarly: boolean;
}

/** Total time away, with an open leave counted up to `now`. */
export function awayMs(leaves: readonly FocusLeave[], now: number): number {
  return leaves.reduce((sum, l) => sum + Math.max(0, (l.back ?? now) - l.at), 0);
}

/** The summary's "focused" figure: the clock's focused time minus time away, never below zero or above the plan. */
export function focusedFigure(clockFocusedMs: number, leaves: readonly FocusLeave[], now: number, plannedMs: number): number {
  return Math.max(0, Math.min(plannedMs, clockFocusedMs - awayMs(leaves, now)));
}

const TIMES = ["", "once", "twice"];

/** "Focused 23 of 25 minutes. You left the page twice." No guilt beat, no currency. */
export function summaryLine(log: FocusSessionLog): string {
  const focused = Math.round(log.focusedMs / 60_000);
  const planned = Math.round(log.plannedMs / 60_000);
  const first = isOpenEnded(log.plannedMs)
    ? `Focused ${focused} ${focused === 1 ? "minute" : "minutes"}.`
    : `Focused ${focused} of ${planned} minutes.`;
  return `${first} ${leavesLine(log)}`;
}

/** The leaves half of the summary: "You left the page twice." */
export function leavesLine(log: Pick<FocusSessionLog, "leaves">): string {
  const n = log.leaves.length;
  return n === 0 ? "You stayed on the page the whole time." : `You left the page ${TIMES[n] ?? `${n} times`}.`;
}

/** The end banner's numbers: "12 of 25 min" and how full its bar is, 0 to 1 (null with no limit to fill). */
export function sessionProgress(log: Pick<FocusSessionLog, "focusedMs" | "plannedMs">): { readonly figure: string; readonly share: number | null } {
  const focused = Math.round(log.focusedMs / 60_000);
  if (isOpenEnded(log.plannedMs) || log.plannedMs <= 0) return { figure: `${focused} min`, share: null };
  return { figure: `${focused} of ${Math.round(log.plannedMs / 60_000)} min`, share: Math.min(1, Math.max(0, log.focusedMs / log.plannedMs)) };
}

/** The kind line Bloom says when a student comes back mid session. */
export function welcomeBackLine(away: number): string {
  const min = Math.round(away / 60_000);
  if (min < 1) return "Welcome back. The clock kept going for you.";
  return `Welcome back. You were away ${min} min.`;
}

/* -------------------------------------------------------------- schedules -- */

const DAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function formatTime12(hhmm: string): string {
  const [h = 0, m = 0] = hhmm.split(":").map(Number);
  const suffix = h >= 12 ? "pm" : "am";
  const hour = h % 12 === 0 ? 12 : h % 12;
  return `${hour}:${String(m).padStart(2, "0")} ${suffix}`;
}

export function describeDays(days: readonly Weekday[]): string {
  const set = [...new Set(days)].sort();
  if (set.length === 7) return "Every day";
  if (set.length === 5 && set.every((d) => d >= 1 && d <= 5)) return "Weekdays";
  if (set.length === 2 && set[0] === 0 && set[1] === 6) return "Weekends";
  return set.map((d) => DAY_SHORT[d]).join(", ");
}

/** A rule as a sentence, the way Opal's rule sheets read: "Weekdays at 6:00 pm, 50 min, strict". */
export function describeRule(rule: FocusSchedule): string {
  const length = rule.preset === "open" ? "stopwatch" : `${rule.minutes} min`;
  return `${describeDays(rule.days)} at ${formatTime12(rule.start)}, ${length}${rule.strict ? ", strict" : ""}`;
}

function startOn(day: Date, hhmm: string): Date {
  const [h = 0, m = 0] = hhmm.split(":").map(Number);
  const at = new Date(day);
  at.setHours(h, m, 0, 0);
  return at;
}

export type ScheduleState =
  | { readonly kind: "now"; readonly rule: FocusSchedule; readonly startsAt: number; readonly endsAt: number }
  | { readonly kind: "next"; readonly rule: FocusSchedule; readonly startsAt: number };

/**
 * Whether a scheduled session is open right now, else the next one. Looks a week
 * ahead (and a day back, for a window that started yesterday evening). On web a
 * page cannot start anything while closed, so "now" is an offer: the Timer
 * screen shows Start for it.
 */
export function scheduleState(rules: readonly FocusSchedule[], now: number): ScheduleState | null {
  let next: ScheduleState | null = null;
  for (const rule of rules) {
    if (rule.days.length === 0) continue;
    for (let offset = -1; offset <= 7; offset++) {
      const day = new Date(now);
      day.setDate(day.getDate() + offset);
      if (!rule.days.includes(day.getDay() as Weekday)) continue;
      const startsAt = startOn(day, rule.start).getTime();
      const endsAt = startsAt + rule.minutes * 60_000;
      if (startsAt <= now && now < endsAt) return { kind: "now", rule, startsAt, endsAt };
      if (startsAt > now && (next === null || startsAt < next.startsAt)) next = { kind: "next", rule, startsAt };
    }
  }
  return next;
}

/** "Next session Tue 6:00 pm" or "Next session today 6:00 pm". */
export function describeNext(startsAt: number, now: number): string {
  const at = new Date(startsAt);
  const today = new Date(now);
  const tomorrow = new Date(now);
  tomorrow.setDate(today.getDate() + 1);
  const same = (a: Date, b: Date) => a.toDateString() === b.toDateString();
  const day = same(at, today) ? "today" : same(at, tomorrow) ? "tomorrow" : DAY_SHORT[at.getDay()];
  const hhmm = `${at.getHours()}:${String(at.getMinutes()).padStart(2, "0")}`;
  return `Next session ${day} ${formatTime12(hhmm)}`;
}

/* ------------------------------------------------------------ strict mode -- */

/** True when a strict session is running and this surface is outside its allow list. A lesson is never locked. */
export function isLocked(state: Pick<SessionState, "active" | "plan">, surface: InAppSurface): boolean {
  return state.active !== null && state.active.strict && !state.plan.inAppAllow.includes(surface);
}

/* ------------------------------------------------------------------ store -- */

export interface SessionState {
  readonly plan: FocusPlan;
  readonly active: ActiveSession | null;
  readonly last: FocusSessionLog | null;
  /** Not persisted: the last return from a leave, for the welcome-back toast. */
  readonly returned: { readonly at: number; readonly awayMs: number } | null;
}

export const FOCUS_SESSION_KEY = "blueberry_focus_session_v1";

const fresh = (): SessionState => ({ plan: DEFAULT_PLAN, active: null, last: null, returned: null });

function load(): SessionState {
  try {
    const raw = localStorage.getItem(FOCUS_SESSION_KEY);
    if (!raw) return fresh();
    const data = JSON.parse(raw) as Partial<SessionState>;
    return { ...fresh(), ...data, plan: { ...DEFAULT_PLAN, ...(data.plan ?? {}) }, returned: null };
  } catch {
    return fresh();
  }
}

function save(state: SessionState) {
  try {
    const { returned: _skip, ...kept } = state;
    void _skip;
    localStorage.setItem(FOCUS_SESSION_KEY, JSON.stringify(kept));
  } catch {
    /* private mode: the session still runs, it just will not survive a reload */
  }
}

let state: SessionState | null = null;
const listeners = new Set<() => void>();

export function getFocusSession(): SessionState {
  state ??= load();
  return state;
}

function commit(next: SessionState) {
  state = next;
  save(next);
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useFocusSession(): SessionState {
  return useSyncExternalStore(subscribe, getFocusSession, getFocusSession);
}

export function setPlan(patch: Partial<FocusPlan>) {
  const s = getFocusSession();
  commit({ ...s, plan: { ...s.plan, ...patch } });
  if (patch.schedules !== undefined) void focusShield().schedule(patch.schedules);
}

export function beginSession(now: number, plannedMs: number): ActiveSession {
  const s = getFocusSession();
  const active: ActiveSession = { id: `s${now}`, startedAt: now, plannedMs, strict: s.plan.strict, leaves: [] };
  commit({ ...s, active, last: null, returned: null });
  return active;
}

export function recordLeave(now: number) {
  const s = getFocusSession();
  if (s.active === null) return;
  const open = s.active.leaves.at(-1);
  if (open !== undefined && open.back === null) return;
  commit({ ...s, active: { ...s.active, leaves: [...s.active.leaves, { at: now, back: null }] } });
}

export function recordReturn(now: number) {
  const s = getFocusSession();
  if (s.active === null) return;
  const open = s.active.leaves.at(-1);
  if (open === undefined || open.back !== null) return;
  const leaves = [...s.active.leaves.slice(0, -1), { at: open.at, back: now }];
  commit({ ...s, active: { ...s.active, leaves }, returned: { at: now, awayMs: now - open.at } });
}

/** Close the active session into a log. `clockFocusedMs` is the one clock's focused time. */
export function finishSession(now: number, clockFocusedMs: number, endedEarly: boolean): FocusSessionLog | null {
  const s = getFocusSession();
  if (s.active === null) return null;
  const leaves = s.active.leaves.map((l) => (l.back === null ? { at: l.at, back: now } : l));
  const log: FocusSessionLog = {
    startedAt: s.active.startedAt,
    plannedMs: s.active.plannedMs,
    focusedMs: focusedFigure(clockFocusedMs, leaves, now, s.active.plannedMs),
    leaves,
    endedEarly,
  };
  commit({ ...s, active: null, last: log, returned: null });
  return log;
}

/** Drop the active session with no summary (the clock was reset from somewhere else). */
export function abandonSession() {
  const s = getFocusSession();
  if (s.active !== null) commit({ ...s, active: null, returned: null });
}

export function dismissSummary() {
  const s = getFocusSession();
  if (s.last !== null || s.returned !== null) commit({ ...s, last: null, returned: null });
}

export function dismissReturned() {
  const s = getFocusSession();
  if (s.returned !== null) commit({ ...s, returned: null });
}

/* ----------------------------------------------------------------- wiring -- */

let installed: (() => void) | null = null;

/**
 * Connect the session to the clock and the shield. Idempotent; FocusProvider
 * calls it once. Returns the uninstall (tests).
 *
 *  - the clock going idle -> focus with nothing banked starts a session and the shield;
 *  - focus running out into a break closes it as a full session;
 *  - a reset from anywhere else (the corner card) drops it quietly;
 *  - shield "left" / "returned" record leaves; in strict mode the tab title
 *    says how long is left while the page is hidden, and leaving the site asks first.
 */
export function installFocusSessionWiring(): () => void {
  if (installed !== null) return installed;
  const shield = focusShield();

  const offPhase = onPhaseChange((from, to, ranOut) => {
    const now = Date.now();
    const clock = readFocusTimer();
    if (from === "idle" && to === "focus" && getFocusSession().active === null) {
      const plannedMs = clock.settings.focusMinutes * 60_000;
      const active = beginSession(now - clock.focusedMs, plannedMs);
      void shield.begin({ id: active.id, endsAt: now + clock.remainingMs, strict: active.strict, blockSelection: getFocusSession().plan.blockSelection });
    } else if (from === "focus" && to === "break" && ranOut) {
      finishSession(now, getFocusSession().active?.plannedMs ?? 0, false);
      void shield.end("time");
    } else if (to === "idle" && from !== "break" && clock.focusedMs === 0 && getFocusSession().active !== null) {
      abandonSession();
      void shield.end("student");
    }
  });

  // A reset while paused changes no phase, so the clock's own change feed catches it.
  const offClock = subscribeFocusTimer(() => {
    const clock = readFocusTimer();
    if (clock.phase === "idle" && clock.focusedMs === 0 && getFocusSession().active !== null) {
      abandonSession();
      void shield.end("student");
    }
  });

  const offShield = shield.subscribe((event: ShieldEvent) => {
    const s = getFocusSession();
    if (s.active === null) return;
    if (event.kind === "left") {
      // Only time that would have counted as focus: a leave while paused or on a break is nobody's business.
      if (readFocusTimer().phase !== "focus") return;
      recordLeave(event.at);
      if (s.active.strict) {
        const left = Math.max(1, Math.ceil(readFocusTimer().remainingMs / 60_000));
        // A stopwatch has no end to count down to.
        flashTitle(isOpenEnded(s.active.plannedMs) ? "Stopwatch running" : `${left} min left`);
      }
    } else if (event.kind === "returned") {
      recordReturn(event.at);
    }
  });

  const onUnload = (event: BeforeUnloadEvent) => {
    const s = getFocusSession();
    if (s.active !== null && s.active.strict) {
      event.preventDefault();
      event.returnValue = "";
    }
  };
  if (typeof window !== "undefined") window.addEventListener("beforeunload", onUnload);

  // A session that survived a reload needs its shield back on.
  const s = getFocusSession();
  const clock = readFocusTimer();
  if (s.active !== null) {
    if (clock.phase === "focus" || clock.phase === "eyeRest" || clock.focusedMs > 0) {
      void shield.begin({ id: s.active.id, endsAt: Date.now() + clock.remainingMs, strict: s.active.strict, blockSelection: s.plan.blockSelection });
    } else {
      abandonSession();
    }
  }

  installed = () => {
    offPhase();
    offClock();
    offShield();
    if (typeof window !== "undefined") window.removeEventListener("beforeunload", onUnload);
    installed = null;
  };
  return installed;
}

/** The End button: close the session with what the clock has banked, then reset the clock. */
export function endSessionNow(reset: () => void): FocusSessionLog | null {
  const clock = readFocusTimer();
  const log = finishSession(Date.now(), clock.focusedMs, true);
  void focusShield().end("student");
  reset();
  return log;
}

/** Tests only. */
export function resetFocusSessionForTests() {
  installed?.();
  state = null;
}
