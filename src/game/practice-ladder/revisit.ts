/**
 * "GOT IT" AND THE REVISIT SCHEDULE (gauntlet 1 Dec 2026, piece H; DESIGN H3).
 *
 * Once a skill is "got it", it comes back for a short revisit at about 1, 3
 * and 6 weeks: successive relearning, which the owner asked for in his own
 * words ("once you get it you get it but you may want to revisit after a few
 * weeks"). Pure: time is a parameter (test/skillRevisit.test.ts).
 *
 * THE RULES
 *   - got it:  step 0, due in REVISIT_DAYS[0] (7 days)
 *   - a revisit is 2 questions at the skill's top rung
 *     clean  (2 of 2 right first try): step + 1; the next gap is
 *            REVISIT_DAYS[step] stretched by CLEAN_STRETCH (1.25), capped at
 *            MAX_GAP_DAYS. After the third clean pass there are no more revisits.
 *     shaky  (1 of 2): same step, the same gap again
 *     missed (0 of 2): step back one (floor 0), "got it" is cleared and the
 *            skill is marked slipped, due again in SLIP_DAYS (2); its next
 *            practice run starts at rung 2
 *   - a skill that slipped gets "got it" back by a clean revisit or by a
 *     practice run that reaches it again; either way it keeps the step it is
 *     on and is next due REVISIT_DAYS[step] later, unstretched
 *
 * THE RECORDS ARE DERIVED FROM EVENTS (the f(journal) rule): skillJournal.ts
 * keeps two append-only event kinds that pay nothing and unlock nothing, and
 * deriveSkillMemory replays them. No second copy to drift.
 */

export const DAY_MS = 86_400_000;
export const REVISIT_DAYS = [7, 21, 42] as const;
export const CLEAN_STRETCH = 1.25;
export const MAX_GAP_DAYS = 60;
export const SLIP_DAYS = 2;
/** Questions in one skill's revisit. */
export const REVISIT_ITEMS = 2;
/** Skills mixed into one revisit session. */
export const REVISIT_SKILLS = 4;

export type RevisitResult = "clean" | "shaky" | "missed";
export type SkillStep = 0 | 1 | 2 | 3;

export interface SkillMemory {
  readonly skill: string;
  /** Epoch ms of the session that set "got it" (latest), or null when it slipped. */
  readonly gotItAt: number | null;
  /** Revisits passed clean. 3 means done: no more revisits. */
  readonly step: SkillStep;
  /** Epoch ms the next revisit is due, or null when none is planned. */
  readonly dueAt: number | null;
  /** The gap in days that led to dueAt, so a shaky pass can repeat it. */
  readonly gapDays: number;
  /** A revisit was missed and "got it" has not come back yet. */
  readonly slipped: boolean;
  /** Revisits taken, any result: rotates which questions a revisit picks. */
  readonly revisits: number;
  /** The questions this skill last showed, so a revisit never opens on them. */
  readonly lastItems: readonly string[];
}

function stepOf(n: number): SkillStep {
  return n <= 0 ? 0 : n >= 3 ? 3 : (n as SkillStep);
}

function due(now: number, days: number): number {
  return now + Math.round(days * DAY_MS);
}

/** The gap after a clean pass that leaves the skill at `step` (1 or 2). */
export function cleanGapDays(step: SkillStep): number {
  const base = REVISIT_DAYS[Math.min(step, REVISIT_DAYS.length - 1)]!;
  return Math.min(MAX_GAP_DAYS, base * CLEAN_STRETCH);
}

/** A fresh "got it". */
export function afterGotIt(skill: string, now: number, prior: SkillMemory | null = null): SkillMemory {
  // Already held: a second got-it changes nothing (the schedule is not reset by practising more).
  if (prior !== null && prior.gotItAt !== null) return prior;
  // Back from a slip: keep the step, the gap is that step's own, unstretched.
  if (prior !== null && prior.slipped) {
    const gapDays = REVISIT_DAYS[Math.min(prior.step, 2)]!;
    return { ...prior, gotItAt: now, slipped: false, gapDays, dueAt: due(now, gapDays) };
  }
  return { skill, gotItAt: now, step: 0, dueAt: due(now, REVISIT_DAYS[0]), gapDays: REVISIT_DAYS[0], slipped: false, revisits: prior?.revisits ?? 0, lastItems: prior?.lastItems ?? [] };
}

export function afterRevisit(memory: SkillMemory, result: RevisitResult, now: number, items: readonly string[] = memory.lastItems): SkillMemory {
  const base = { ...memory, revisits: memory.revisits + 1, lastItems: items };
  if (result === "missed") {
    return { ...base, step: stepOf(memory.step - 1), gotItAt: null, slipped: true, gapDays: SLIP_DAYS, dueAt: due(now, SLIP_DAYS) };
  }
  if (result === "shaky") return { ...base, dueAt: due(now, memory.gapDays) };
  // Clean after a slip: "got it" comes back at the same step.
  if (memory.slipped) {
    const gapDays = REVISIT_DAYS[Math.min(memory.step, 2)]!;
    return { ...base, gotItAt: now, slipped: false, gapDays, dueAt: due(now, gapDays) };
  }
  const step = stepOf(memory.step + 1);
  if (step >= 3) return { ...base, step, dueAt: null };
  const gapDays = cleanGapDays(step);
  return { ...base, step, gapDays, dueAt: due(now, gapDays) };
}

/** Right first try out of REVISIT_ITEMS, as a result. */
export function resultOf(right: number, asked: number = REVISIT_ITEMS): RevisitResult {
  if (asked <= 0 || right <= 0) return "missed";
  return right >= asked ? "clean" : "shaky";
}

/**
 * The skills due now: heavier skills first (the node's weight, NODE_MOVES in
 * nodeDifficulty.ts), then the longest overdue, then by id so the order is stable.
 */
export function dueSkills(memories: readonly SkillMemory[], now: number, weight: (skill: string) => number = () => 0): readonly SkillMemory[] {
  return memories
    .filter((memory) => memory.dueAt !== null && memory.dueAt <= now)
    .sort((a, b) => weight(b.skill) - weight(a.skill) || a.dueAt! - b.dueAt! || (a.skill < b.skill ? -1 : 1));
}

/* ------------------------------------------------------------------ */
/* Events and the derivation                                            */
/* ------------------------------------------------------------------ */

export type SkillEvent =
  | { readonly kind: "skill_got_it"; readonly at: string; readonly skill: string; readonly items?: readonly string[] }
  | { readonly kind: "skill_revisited"; readonly at: string; readonly skill: string; readonly result: RevisitResult; readonly items?: readonly string[] };

export function isSkillEvent(value: unknown): value is SkillEvent {
  if (typeof value !== "object" || value === null) return false;
  const event = value as Record<string, unknown>;
  if (typeof event.at !== "string" || typeof event.skill !== "string" || Number.isNaN(Date.parse(event.at))) return false;
  if (event.kind === "skill_got_it") return true;
  return event.kind === "skill_revisited" && (event.result === "clean" || event.result === "shaky" || event.result === "missed");
}

/** Every skill's record, rebuilt from the events in time order (journal order on a tie). */
export function deriveSkillMemory(events: readonly SkillEvent[]): ReadonlyMap<string, SkillMemory> {
  const ordered = events.map((event, i) => ({ event, i, ms: Date.parse(event.at) })).sort((a, b) => a.ms - b.ms || a.i - b.i);
  const out = new Map<string, SkillMemory>();
  for (const { event, ms } of ordered) {
    const prior = out.get(event.skill) ?? null;
    if (event.kind === "skill_got_it") {
      const next = afterGotIt(event.skill, ms, prior);
      out.set(event.skill, event.items !== undefined ? { ...next, lastItems: event.items } : next);
    } else if (prior !== null) {
      // A revisit of a skill never got is ignored: there is nothing to revisit.
      out.set(event.skill, afterRevisit(prior, event.result, ms, event.items ?? prior.lastItems));
    }
  }
  return out;
}

/** What a node's sheet says about the skill: nothing, "Got it", or "Revisit due". */
export type SkillMark = "none" | "gotIt" | "due";

export function skillMark(memory: SkillMemory | undefined, now: number): SkillMark {
  if (memory === undefined) return "none";
  if (memory.dueAt !== null && memory.dueAt <= now) return "due";
  return memory.gotItAt !== null ? "gotIt" : "none";
}

/** "in about a week" style wording for when a skill next comes back, from whole days. */
export function backInWords(memory: SkillMemory, now: number): string | null {
  if (memory.dueAt === null) return null;
  const days = Math.max(0, Math.round((memory.dueAt - now) / DAY_MS));
  if (days <= 0) return "today";
  if (days === 1) return "tomorrow";
  if (days < 6) return `in ${days} days`;
  if (days <= 9) return "in about a week";
  const weeks = Math.round(days / 7);
  return `in about ${weeks} weeks`;
}
