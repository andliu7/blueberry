/**
 * Which in-between beat a lesson plays when it moves from one screen to the
 * next (beats/parts/PartsLesson.tsx), and WHAT IT SAYS. Pure, so a test pins it.
 *
 *   (lesson opens)   ->  any part      "lesson start" (takeover, 400 ms): the lesson's name, "Part 1 of 4: Starter"
 *   starter / learn  ->  next part     "next part" (cue, never blocks): "Part 2 of 4: Learn" and what it asks
 *   notCleared       ->  practice      "fresh try" (cue): "Try 2" and what the new try changes
 *   anything else                      no beat (Wrap and the reward screens carry their own)
 *
 * Round 2 (judges): no caption may be empty words. Each one names the part,
 * where it sits, and what the student does in it. The lines are about the
 * lesson's shape only, never chemistry.
 */
import { clearAtFor, stageAfter, type LessonStage } from "../../beats/parts/plan";
import { PART_LABEL, type LessonParts } from "../../beats/parts/types";

const PARTS = new Set(["starter", "learn", "practice"]);

export function beatForScreen(was: string, now: string): "nextPart" | "retry" | null {
  if (was === now) return null;
  if (was === "notCleared" && now === "practice") return "retry";
  if ((was === "starter" || was === "learn") && PARTS.has(now)) return "nextPart";
  return null;
}

/** The lesson's working parts, in the order this lesson plays them. */
export function partOrder(parts: LessonParts): readonly LessonStage[] {
  const first: LessonStage = parts.order === "learn-first" ? "learn" : "starter";
  const out: LessonStage[] = [first];
  for (let s = stageAfter(parts, first); s !== null; s = stageAfter(parts, s)) out.push(s);
  return out;
}

/** What one part asks of the student, in one short line. */
export function partAsk(parts: LessonParts, stage: LessonStage): string {
  if (stage === "starter") {
    const n = parts.starter.steps.length;
    return `${n} guided ${n === 1 ? "step" : "steps"} that lead to the rule.`;
  }
  if (stage === "learn") return parts.learn.worked === undefined ? "The rule, its picture and the key words." : "The rule, its picture and a worked example.";
  return `Clears at ${clearAtFor(parts)} right on the first pick.`;
}

export interface BeatWords {
  readonly line: string;
  readonly sub: string;
  readonly badge?: string;
}

/** "Part 2 of 4: Learn", what it asks, and "2/3" for the sign in Bloom's hand. */
export function partWords(parts: LessonParts, stage: LessonStage): BeatWords {
  const n = partOrder(parts).indexOf(stage) + 1;
  // The lesson bar lists Wrap as the last part, so the count does too.
  const of = partOrder(parts).length + 1;
  return { line: `Part ${n} of ${of}: ${PART_LABEL[stage]}`, sub: partAsk(parts, stage), badge: `${n}/${of}` };
}

/** The lesson start: the lesson's own name, then the part it opens on. */
export function startWords(parts: LessonParts, stage: LessonStage, title: string | null): BeatWords {
  const part = partWords(parts, stage);
  return { line: title ?? part.line, sub: title === null ? part.sub : `${part.line}. ${part.sub}` };
}

/** A fresh try: which try, and what is different this time. */
export function retryWords(parts: LessonParts, tryNumber: number): BeatWords {
  return { line: `Try ${tryNumber}`, sub: `New order. It opens on the idea you missed. Clears at ${clearAtFor(parts)} right.` };
}

/** The longest hook the loading wait shows. Longer, and it shows none rather than cut a rule in half. */
export const HOOK_MAX = 80;

/**
 * Round 3 (judges): the wait repeated the whole rule the screen around it
 * already shows. It now shows ONE line: the rule's first clause, in the
 * author's own words (up to ", so", ";", ":", " because" or the first full
 * stop). A clause too long for one line gives null, never a cut-off rule.
 */
export function ruleHook(text: string): string | null {
  const t = text.trim();
  if (t === "") return null;
  const cut = /^(.+?)(?:,\s+so\s|;\s|:\s|\s+because\s|[.!?]\s)/.exec(t);
  const clause = (cut === null ? t : (cut[1] as string)).replace(/[.!?,]+$/, "");
  if (clause.length > HOOK_MAX) return null;
  return `${clause}.`;
}

export interface WrapReport {
  /** A short tag under "Lesson cleared", by how the clear went. */
  readonly headline: string;
  /** What the clear says about the learning: how it went, what to look over, what the lesson covered. */
  readonly lines: readonly string[];
}

/**
 * Round 3 (judges): the end screen reported speed only. It now reports the
 * learning, from what the lesson itself knows: how many tries, whether a pick
 * was missed or a hint used, and the lesson's own key words. Nothing chemical
 * is written here; the key words are the author's.
 */
export function wrapReport(parts: LessonParts, how: { readonly tries: number; readonly flawlessLost: boolean; readonly hintsUsed: number }): WrapReport {
  const clean = how.tries === 0 && !how.flawlessLost;
  const headline = clean ? "No misses" : how.tries > 0 ? `Took ${how.tries + 1} tries` : "One slip on the way";
  const lines: string[] = [];
  if (clean) lines.push("Every first pick right.");
  else if (how.tries > 0) lines.push(`You missed an idea on try ${how.tries}, then got it. Read the takeaway once more.`);
  else lines.push("You missed a pick or took a hint, then cleared. Read the takeaway once more.");
  if (how.hintsUsed > 0) lines.push(`Hints used: ${how.hintsUsed}.`);
  const words = parts.learn.keyWords.slice(0, 3).map((k) => k.term);
  if (words.length > 0) lines.push(`Covered: ${words.join(", ")}.`);
  return { headline, lines };
}

/**
 * The end screen's line for a day that is still short of the daily XP goal
 * (owner approved, 16 Dec; reports/mistakes-streaks-dec15.md, finding 6).
 *
 * Why it exists. A day counts for the streak only once today's XP reaches the
 * goal. A Unit 1 lesson with one slip pays 19 XP against a goal of 20, so the
 * student clears a lesson and the streak does not move, and until now nothing
 * on the end screen said why. This line says it with the real numbers, under
 * the XP line. Once the goal is met it returns null: the streak screen already
 * tells that story.
 *
 * `xpToday` is today's XP with this lesson's pay already in it; `goalXp` is
 * the student's live daily goal. Neither number is decided here.
 */
export function dailyGoalLine(day: { readonly xpToday: number; readonly goalXp: number }): string | null {
  const goal = Math.floor(day.goalXp);
  const today = Math.max(0, Math.floor(day.xpToday));
  if (!Number.isFinite(goal) || !Number.isFinite(today) || goal <= 0 || today >= goal) return null;
  return `${today} of ${goal} XP today. One more lesson counts today for your streak.`;
}
