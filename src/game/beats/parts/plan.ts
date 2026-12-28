/**
 * The plan of a lesson with parts, as pure functions (design:
 * documentation/designs/lesson-parts.md). No React, no storage, no clock, so
 * the suite can hold every rule:
 *
 *   partsFor     the generated row for a node, or null (the lesson then plays as before)
 *   clearAtFor   counted answers that clear Practice: simple 2, hard 3
 *   capFor       questions asked before a try ends uncleared: simple 6, hard 8
 *   fixedSteps   what a clear reports as stepsInOneSitting: starter steps + clearAt
 *   mixQueue     the Practice order, built once before the run starts
 *   isCleared    the clear rule itself (practice/run.ts lessonCleared)
 *
 * THE MIX. No idea and no question type more than 3 in a row. The first two
 * of the lesson's own questions test two different ideas, so a clear at 2
 * always covers 2 ideas. The first of them tests the TAKEAWAY's idea, so no
 * student clears a lesson without using the rule it names (critics, 30 Nov:
 * the cation lesson taught "resonance is worth one carbon" and then asked
 * only about alkyl groups). The earlier-lesson question, when there is one, is
 * asked second: inside the first 4, and early enough that a clear at 2 cannot
 * skip it. A hard drawing lesson has its drawing among the first 3 of its own
 * questions. The queue never runs past the cap, and it stops early rather
 * than break a rule.
 */
import { U1_LESSON_PARTS } from "../../content/u1/lessonParts";
import { lessonCleared, type LessonRule, type PracticeRunState } from "../practice/run";
import type { LessonParts } from "./types";

/** Every unit's rows in one table. A unit adds its generated rows here. */
const ALL_PARTS: Readonly<Record<string, LessonParts>> = { ...U1_LESSON_PARTS };

const CLEAR_AT = { simple: 2, hard: 3 } as const;
const CAP = { simple: 6, hard: 8 } as const;
const MAX_IN_A_ROW = 3;

export function partsFor(node: string, table: Readonly<Record<string, LessonParts>> = ALL_PARTS): LessonParts | null {
  return table[node] ?? null;
}

export function clearAtFor(parts: LessonParts): number {
  return parts.clearAt ?? CLEAR_AT[parts.difficulty];
}

export function capFor(parts: LessonParts): number {
  return CAP[parts.difficulty];
}

/** What a clear reports as stepsInOneSitting. Fixed per lesson, so missing more never pays more. */
export function fixedSteps(parts: LessonParts): number {
  return parts.starter.steps.length + clearAtFor(parts);
}

/** The whole-lesson bar: the Starter's steps and Practice's clear together, 0 to 1. */
export function lessonFraction(parts: LessonParts, starterDone: number, counted: number): number {
  const done = Math.min(starterDone, parts.starter.steps.length) + Math.min(counted, clearAtFor(parts));
  return done / fixedSteps(parts);
}

/** What mixQueue needs to know about a question. */
export interface MixItem {
  readonly id: string;
  /** The item kind: "mcq", "sort", "draw", "match" and so on. */
  readonly kind: string;
}

export interface MixOptions {
  /** "Try again": the queue opens on a question of this idea. */
  readonly openOnIdea?: number | null;
  /** 0 is the authored order (easiest first). Any other value reshuffles, the same way every time for that value. */
  readonly seed?: number;
}

/** A small seeded shuffle (mulberry32), so "Try again" gets a new order and the suite can replay it. */
function shuffled<T>(items: readonly T[], seed: number): T[] {
  const out = [...items];
  if (seed === 0) return out;
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(next() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** How many of the last entries share `value`, counting back from the end. */
function trailing<T>(list: readonly T[], value: T): number {
  let n = 0;
  for (let i = list.length - 1; i >= 0 && list[i] === value; i -= 1) n += 1;
  return n;
}

/**
 * The Practice queue for one try. `pool` is the lesson's questions in authored
 * order; the Starter's questions and any without an idea tag are left out.
 * `earlier` is the earlier-lesson question, or null.
 */
export function mixQueue(pool: readonly MixItem[], parts: LessonParts, earlier: MixItem | null, options: MixOptions = {}): readonly string[] {
  const inStarter = new Set(parts.starter.steps.map((step) => step.source));
  const own = shuffled(
    pool.filter((item) => !inStarter.has(item.id) && parts.ideaOf[item.id] !== undefined),
    options.seed ?? 0,
  );
  const cap = capFor(parts);
  const isMaking = (item: MixItem) => item.kind === "draw";
  const owesMaking = parts.making === true && own.some(isMaking);

  const ids: string[] = [];
  const ideas: number[] = [];
  const kinds: string[] = [];
  let ownAsked = 0;
  let madeOne = false;
  const left = [...own];
  const fits = (item: MixItem) => trailing(ideas, parts.ideaOf[item.id]!) < MAX_IN_A_ROW && trailing(kinds, item.kind) < MAX_IN_A_ROW;
  const take = (item: MixItem) => {
    left.splice(left.indexOf(item), 1);
    ids.push(item.id);
    ideas.push(parts.ideaOf[item.id]!);
    kinds.push(item.kind);
    ownAsked += 1;
    if (isMaking(item)) madeOne = true;
  };

  while (ids.length < cap && left.length > 0) {
    // The earlier-lesson question goes second. It is its own idea (-1), so it breaks an idea streak.
    if (earlier !== null && ids.length === 1 && !ids.includes(earlier.id)) {
      ids.push(earlier.id);
      ideas.push(-1);
      kinds.push(earlier.kind);
      continue;
    }
    // The last idea of the lesson's OWN questions: the earlier-lesson question (-1) in between does not make two of one idea a mix.
    const ownIdeas = ideas.filter((idea) => idea !== -1);
    const lastIdea = ownIdeas.length === 0 ? null : ownIdeas[ownIdeas.length - 1]!;
    const ok = left.filter(fits);
    let pick: MixItem | undefined;
    if (ownAsked === 0 && options.openOnIdea !== null && options.openOnIdea !== undefined) {
      pick = left.find((item) => parts.ideaOf[item.id] === options.openOnIdea && !isMaking(item)) ?? left.find((item) => parts.ideaOf[item.id] === options.openOnIdea);
    }
    // The opening question uses the takeaway: a quick one on the takeaway's idea, when Practice holds one.
    if (pick === undefined && ownAsked === 0) pick = ok.find((item) => !isMaking(item) && parts.ideaOf[item.id] === parts.takeaway.idea);
    // The drawing a hard lesson owes: third of its own questions at the latest.
    if (pick === undefined && owesMaking && !madeOne && ownAsked === 2) pick = ok.find(isMaking) ?? left.find(isMaking);
    // The two opening questions stay quick ones, on two ideas.
    if (pick === undefined && ownAsked < 2) pick = ok.find((item) => !isMaking(item) && parts.ideaOf[item.id] !== lastIdea);
    // After that: a different idea from the last question when there is one.
    if (pick === undefined) pick = ok.find((item) => parts.ideaOf[item.id] !== lastIdea) ?? ok[0];
    // Nothing fits the rules: the queue ends here rather than break one.
    if (pick === undefined) break;
    take(pick);
  }
  return ids;
}

/** The clear rule a lesson's Practice run plays under (practice/run.ts). */
export function lessonRule(parts: LessonParts, queue: readonly string[], pool: readonly MixItem[], earlier: MixItem | null): LessonRule {
  const draws = pool.filter((item) => item.kind === "draw" && queue.includes(item.id)).map((item) => item.id);
  return {
    clearAt: clearAtFor(parts),
    cap: capFor(parts),
    ideaOf: parts.ideaOf,
    uncounted: earlier === null ? [] : [earlier.id],
    making: parts.making === true && draws.length > 0 ? draws : null,
  };
}

/** Whether a lesson's Practice is cleared. The rule lives with the run (practice/run.ts). */
export function isCleared(state: PracticeRunState): boolean {
  return lessonCleared(state);
}

/* ------------------------------------------------------------------ */
/* Where a lesson opens                                                */
/* ------------------------------------------------------------------ */

export type LessonStage = "starter" | "learn" | "practice";

/**
 * Where a visit opens, from what the bookmark says. The bookmark is the
 * student's own localStorage, so it is read as a claim: it can skip the parts
 * that pay nothing (Starter done, Learn seen) and nothing else. A bookmark
 * that says Wrap, or holds anything this does not know, opens at Practice
 * (Starter if the Starter is not done) and banks nothing: only the live
 * Practice clear writes node_cleared.
 */
export function openingStage(parts: LessonParts, mark: { readonly part?: unknown; readonly starterDone?: unknown } | null): LessonStage {
  const first: LessonStage = parts.order === "learn-first" ? "learn" : "starter";
  if (mark === null) return first;
  const starterDone = mark.starterDone === true;
  if (mark.part === "learn") return parts.order === "learn-first" || starterDone ? "learn" : "starter";
  // "starter", "practice", "wrap", an unknown value or a malformed one.
  return starterDone ? "practice" : "starter";
}

/* ------------------------------------------------------------------ */
/* Skipping Learn and the Starter (owner, 25 Dec 2026)                  */
/* ------------------------------------------------------------------ */

/**
 * The two parts a student may leave out. Practice is never skipped: it is what
 * clears the lesson. The choice sits on the intro screen (LessonPreview.tsx)
 * and only for a student who has earned it (skipOffer).
 *
 * Learn's own cards are open to everyone (owner, 28 Dec 2026): each carries
 * "Skip to the questions" (LearnPart.tsx), the first time included. That needs
 * no flag here, because Learn is in no count below. The Starter keeps the
 * earned rule: it is work, and a clear pays for it.
 */
export interface PartSkips {
  readonly learn: boolean;
  readonly starter: boolean;
}
export const NO_SKIPS: PartSkips = { learn: false, starter: false };

/**
 * Whether this visit may choose its parts, and what the switches start at.
 *   finished   the lesson was cleared before: it opens on Practice, and Learn and the Starter can be added back
 *   earned     the unit's last two lessons went without a miss (pace +1): everything is on, and the student may turn parts off
 * Null for everyone else, and for a lesson left half way, which picks up where it was.
 */
export type SkipOffer = "finished" | "earned";
export function skipOffer(visit: { readonly clearedBefore: boolean; readonly pace: number; readonly resuming: boolean }): SkipOffer | null {
  if (visit.resuming) return null;
  if (visit.clearedBefore) return "finished";
  return visit.pace >= 1 ? "earned" : null;
}
export function startingSkips(offer: SkipOffer | null): PartSkips {
  return offer === "finished" ? { learn: true, starter: true } : NO_SKIPS;
}

/** The first part this visit plays, with the skipped ones left out. */
export function firstStage(parts: LessonParts, skips: PartSkips): LessonStage {
  const first: LessonStage = parts.order === "learn-first" ? "learn" : "starter";
  return skips[first] ? nextStage(parts, first, skips) : first;
}

/** The part after this one that is not skipped. Practice at the latest. */
export function nextStage(parts: LessonParts, stage: LessonStage, skips: PartSkips): LessonStage {
  const after = stageAfter(parts, stage) ?? "practice";
  return after !== "practice" && skips[after] ? nextStage(parts, after, skips) : after;
}

/** Steps a clear reports. A skipped Starter is not work done, so it is not paid. */
export function stepsPlayed(parts: LessonParts, starterSkipped: boolean): number {
  return starterSkipped ? clearAtFor(parts) : fixedSteps(parts);
}

/** A student who skipped the Starter and got the first two questions wrong is offered it, once. */
export function offersStarter(run: { readonly starterSkipped: boolean; readonly offered: boolean; readonly asked: number; readonly right: number }): boolean {
  return run.starterSkipped && !run.offered && run.asked === 2 && run.right === 0;
}

/** The stage after this one, in the row's order. Null after Practice: Wrap is earned, never stepped to. */
export function stageAfter(parts: LessonParts, stage: LessonStage): LessonStage | null {
  if (stage === "practice") return null;
  if (parts.order === "learn-first") return stage === "learn" ? "starter" : "practice";
  return stage === "starter" ? "learn" : "practice";
}
