/**
 * WHY, AFTER EVERY GRADED QUESTION (UI round 2 Dec 2026, judges' list on piece H).
 *
 * Pure: no React, no storage, no clock. The ladder's runs (plain practice,
 * "Practice more" and the revisit) show the item's OWN explanation after each
 * graded answer. Nothing here writes chemistry: every line is lifted from text
 * an author already wrote for that item or its lesson.
 *
 * BRILLIANT'S MOVE. After a miss the student is asked "Does that make sense?".
 * "Not really" opens ONE more, simpler explanation, and only when the item has
 * one. Where it comes from, in order:
 *   1. a `simpler` line on the pool entry itself, when an author adds one
 *      (the PoolEntry type does not carry it yet; read structurally, so the
 *      content run can add it without touching this file);
 *   2. the item's hand-written say-why reason (content/u1/sayWhyMixups.ts);
 *   3. the "Take this with you" card of the item's own lesson explainer
 *      (content/u1/lessonExplainers.ts, content/u23/lessonPath.ts);
 *   4. the lesson's worked-example first step (content/u1/workedFade.ts);
 *   5. for a stage quiz item, the takeaway of the quiz lesson that taught its
 *      idea (taughtIn: the main-line lessons since the previous quiz, picked
 *      by the item's own conceptIds; nothing when none shares one).
 * A candidate that only repeats the explanation is skipped. With none left,
 * the question is not asked: a "Not really" that leads nowhere is worse than none.
 */
import type { PoolEntry } from "../content/u1/types";
import { normalizeReason, reasonOf } from "../beats/sayWhy";

/** At most this many sentences, and about this many words, on the why screen (TEXT-RULES 7). */
export const WHY_MAX_SENTENCES = 3;
export const WHY_MAX_WORDS = 45;

/** Split prose into sentences, keeping the closing mark. Decimals ("1.5") stay whole. */
export function sentencesOf(text: string): readonly string[] {
  const out = text
    .trim()
    .split(/(?<=[.!?])\s+/)
    .map((one) => one.trim())
    .filter((one) => one.length > 0);
  return out.length > 0 ? out : [text.trim()];
}

function wordsIn(text: string): number {
  return text.split(/\s+/).filter((w) => w.length > 0).length;
}

/**
 * The short why: the explanation's opening sentences, at most three and about
 * 45 words. The first sentence always stays, however long, so nothing is cut
 * mid-thought.
 */
export function shortWhy(explanation: string): string {
  const all = sentencesOf(explanation);
  const kept: string[] = [];
  let words = 0;
  for (const one of all) {
    const n = wordsIn(one);
    if (kept.length > 0 && (kept.length >= WHY_MAX_SENTENCES || words + n > WHY_MAX_WORDS)) break;
    kept.push(one);
    words += n;
  }
  return kept.join(" ");
}

/** Where the simpler line may come from. Each lookup is by the item's id or its home lesson. */
export interface SimplerSources {
  /** Hand-written say-why reasons, by item id. */
  readonly reasons: Readonly<Record<string, { readonly reason?: string }>>;
  /** A lesson's plain takeaway (its explainer's "Take this with you" card), by node id. */
  readonly takeaways: Readonly<Record<string, string>>;
  /** A lesson's worked-example first step, by node id. */
  readonly firstSteps: Readonly<Record<string, string>>;
  /**
   * For a stage quiz, the lessons it checks (quizLessonsOf), so a quiz item,
   * whose own node teaches nothing, can borrow the takeaway of the lesson that
   * taught its idea. Derived from the pathway's order, never typed.
   */
  readonly quizLessons?: Readonly<Record<string, readonly string[]>>;
  /** How often each lesson's pool names each concept (conceptCountsOf), to pick among a quiz's lessons. */
  readonly conceptCounts?: Readonly<Record<string, Readonly<Record<string, number>>>>;
}

/** The concepts an item's beat names, in its author's order. MCQ, draw and sort beats carry them. */
export function conceptsOf(entry: PoolEntry): readonly string[] {
  const item = entry.item;
  if (item.kind === "mcq" || item.kind === "draw") return item.beat.conceptIds;
  if (item.kind === "sort") return item.content.beat.conceptIds;
  return [];
}

/**
 * Each stage quiz's lessons: the main-line (spine) nodes after the previous
 * quiz in the same unit, up to this quiz. Side branches stay out: a quiz only
 * lends to them as a Challenge, so their takeaway is not the quiz's lesson.
 */
export function quizLessonsOf(
  units: readonly { readonly nodes: readonly { readonly id: string; readonly kind: string; readonly role?: string }[] }[],
): Record<string, readonly string[]> {
  const out: Record<string, readonly string[]> = {};
  for (const unit of units) {
    let since: string[] = [];
    for (const node of unit.nodes) {
      if (node.role === "quiz") {
        out[node.id] = since;
        since = [];
      } else if (node.kind === "spine") since.push(node.id);
    }
  }
  return out;
}

/** Per lesson, how many of its pool's items name each concept. */
export function conceptCountsOf(pools: Readonly<Record<string, readonly PoolEntry[]>>): Record<string, Record<string, number>> {
  const out: Record<string, Record<string, number>> = {};
  for (const [node, entries] of Object.entries(pools)) {
    const counts: Record<string, number> = {};
    for (const entry of entries) for (const concept of conceptsOf(entry)) counts[concept] = (counts[concept] ?? 0) + 1;
    out[node] = counts;
  }
  return out;
}

/**
 * The quiz lesson that taught this item's idea: among the quiz's lessons that
 * have a takeaway, the one whose pool shares the most of the item's concepts.
 * None shared, none returned: a takeaway on a different idea is worse than none.
 */
export function taughtIn(entry: PoolEntry, quiz: string, sources: SimplerSources): string | null {
  const lessons = sources.quizLessons?.[quiz] ?? [];
  const concepts = conceptsOf(entry);
  let best: string | null = null;
  let bestScore = 0;
  for (const lesson of lessons) {
    if (sources.takeaways[lesson] === undefined) continue;
    const counts = sources.conceptCounts?.[lesson] ?? {};
    const score = concepts.reduce((sum, concept) => sum + (counts[concept] ?? 0), 0);
    if (score > bestScore) {
      best = lesson;
      bestScore = score;
    }
  }
  return best;
}

/** The lesson an item was written for: the beat's own node, or the caller's home lookup. */
export function homeOf(entry: PoolEntry, fallback: string): string {
  const item = entry.item;
  if (item.kind === "mcq" || item.kind === "draw") return item.beat.node;
  if (item.kind === "sort") return item.content.beat.node;
  return fallback;
}

/** True when `candidate` adds nothing the explanation does not already say. */
function repeats(candidate: string, explanation: string): boolean {
  const a = normalizeReason(candidate);
  return a.length === 0 || normalizeReason(explanation).includes(a);
}

/** The one simpler explanation this item has, or null when it has none. */
export function simplerWhy(entry: PoolEntry, home: string, sources: SimplerSources): string | null {
  const own = (entry as PoolEntry & { readonly simpler?: unknown }).simpler;
  const shown = shortWhy(entry.explanation);
  // Last resort: the takeaway of the quiz lesson that taught this item's idea (a stage quiz teaches nothing itself).
  const taught = taughtIn(entry, home, sources);
  const candidates = [
    typeof own === "string" ? own : undefined,
    sources.reasons[entry.id]?.reason,
    sources.takeaways[home],
    sources.firstSteps[home],
    taught === null ? undefined : sources.takeaways[taught],
  ];
  for (const one of candidates) {
    if (one === undefined) continue;
    const line = one.trim();
    if (line.length > 0 && !repeats(line, shown)) return line;
  }
  return null;
}

/**
 * What a run's misses were about, for the ending: each missed item's reason
 * (the explanation's opening rule), in first-miss order, repeats dropped.
 */
export function missedIdeas(missed: readonly string[], explanationOf: (id: string) => string | undefined, max = 2): readonly string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const id of missed) {
    const text = explanationOf(id);
    if (text === undefined || text.trim().length === 0) continue;
    const idea = reasonOf(text);
    const key = normalizeReason(idea);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(idea);
    if (out.length >= max) break;
  }
  return out;
}

/** The practice run's ending, said from plain facts so the suite can hold it. */
export interface RunVerdictFacts {
  /** The skill's own name (the node's title). */
  readonly skill: string;
  readonly gotIt: boolean;
  /** The rung reached, and the top this pool holds. */
  readonly rung: number;
  readonly top: number;
  /** "in about a week" style wording, or null when nothing is scheduled. */
  readonly back: string | null;
  readonly misses: number;
}

export interface RunVerdict {
  /** One short line naming where the skill stands. */
  readonly status: string;
  /** When it comes back, or what brings it back. */
  readonly when: string;
}

export function runVerdict(facts: RunVerdictFacts): RunVerdict {
  const status = facts.gotIt
    ? `Got it: ${facts.skill}.`
    : facts.rung >= facts.top
      ? `${facts.skill}: you reached the top level. Two right in a row there marks it got it.`
      : `${facts.skill}: you reached level ${facts.rung} of ${facts.top}.`;
  const when = facts.gotIt
    ? facts.back === null
      ? "No revisit is planned for this one."
      : `A short revisit comes back ${facts.back}.`
    : facts.misses > 0
      ? "Practise it again to lock in what you missed. Once you get it, a short revisit comes back about a week later."
      : "Practise it again to climb the last level. Once you get it, a short revisit comes back about a week later.";
  return { status, when };
}

/** The revisit ending's line on when a skill comes back. */
export function revisitWhen(result: "clean" | "shaky" | "missed", back: string | null): string {
  if (result === "missed") return back === null ? "Practice starts at level 2." : `Practice starts at level 2. A revisit comes back ${back}.`;
  if (back === null) return "No more revisits for this one.";
  return `Back ${back}.`;
}
