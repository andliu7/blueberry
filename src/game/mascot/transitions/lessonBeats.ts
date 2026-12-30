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
  return `Get ${clearAtFor(parts)} right to clear it.`;
}

export interface BeatWords {
  readonly line: string;
  readonly sub: string;
  readonly badge?: string;
}

/** "Part 2 of 4: Learn", what it asks, and "2/3" for the sign in Bloom's hand. */
/** `withStarter` is false on a visit that left the Starter out, which the lesson bar does not list then either. */
export function partWords(parts: LessonParts, stage: LessonStage, withStarter = true): BeatWords {
  const order = partOrder(parts).filter((part) => withStarter || part !== "starter" || stage === "starter");
  const n = order.indexOf(stage) + 1;
  // The lesson bar lists Wrap as the last part, so the count does too.
  const of = order.length + 1;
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

/** What the student's FIRST answer to a question was. A hinted right answer is its own thing. */
export type FirstAnswer = "right" | "wrong" | "hint";

export interface EndScore {
  readonly right: number;
  readonly asked: number;
}

/** One small tag under "Lesson cleared!", with its own icon and colour. */
export interface EndTag {
  readonly kind: "perfect" | "try" | "wrong" | "hint";
  readonly text: string;
}

export interface WrapReport {
  readonly perfect: boolean;
  readonly tags: readonly EndTag[];
  /** One line under the tiles, or null when there is nothing true and useful to add. */
  readonly line: string | null;
}

/**
 * How the lesson went, in plain English (owner, 25 Dec 2026: "one slip on the
 * way feels like a very unconventional way of saying I got one wrong"). Every
 * number is counted, never guessed: `wrong` is null when it is not known (a
 * bookmark from before this was counted), and then nothing is said about it.
 *
 * `coinsOpen` is what a perfect clear of this lesson would still add
 * (packages/economy flawlessBonusOpen), 0 when it is already earned. The line
 * about coming back is only said while it is true.
 */
export function wrapReport(how: {
  readonly perfect: boolean;
  readonly tries: number;
  readonly wrong: number | null;
  readonly hints: number;
  readonly score: EndScore | null;
  readonly coinsOpen: number;
}): WrapReport {
  if (how.perfect) {
    const asked = how.score?.asked ?? 0;
    return { perfect: true, tags: [{ kind: "perfect", text: "Perfect score" }], line: asked > 1 ? `All ${asked} right the first time.` : null };
  }
  const tags: EndTag[] = [];
  if (how.tries > 0) tags.push({ kind: "try", text: `Cleared on try ${how.tries + 1}` });
  const hints = `${how.hints} ${how.hints === 1 ? "hint" : "hints"}`;
  const wrong = how.wrong ?? 0;
  // Two tags fit one line of a phone. With a second try, a wrong answer and a hint, the last two share a tag.
  if (how.tries > 0 && wrong > 0 && how.hints > 0) {
    tags.push({ kind: "wrong", text: `${wrong} wrong, ${hints}` });
  } else {
    if (wrong > 0) tags.push({ kind: "wrong", text: `You got ${wrong} wrong` });
    if (how.hints > 0) tags.push({ kind: "hint", text: `You used ${hints}` });
  }
  return { perfect: false, tags, line: how.coinsOpen > 0 ? `Get a perfect score next time for ${how.coinsOpen} more coins.` : null };
}

/** The first answers of a lesson, counted: how many were asked, right first time, and wrong. */
export function scoreOf(firsts: Readonly<Record<string, FirstAnswer>>): EndScore & { readonly wrong: number } {
  const all = Object.values(firsts);
  return { asked: all.length, right: all.filter((a) => a === "right").length, wrong: all.filter((a) => a === "wrong").length };
}

/**
 * The end screen's line for a day that is still short of the daily XP goal
 * (owner approved, 16 Dec; reports/mistakes-streaks-dec15.md, finding 6).
 *
 * Why it exists. A day counts for the streak only once today's XP reaches the
 * goal. A Unit 1 lesson with one wrong answer pays 19 XP against a goal of 20, so the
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
