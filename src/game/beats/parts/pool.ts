/**
 * The questions a lesson with parts can ask, read from the content the lesson
 * already owns. Nothing is written here: a pool entry is used as it is, and a
 * lesson MCQ authored outside the pools (beats/mcq/content.ts) is wrapped in
 * the pool shape so one runner plays both.
 */
import { U1_POOLS } from "../../content/u1";
import type { PoolEntry } from "../../content/u1/types";
import { PATHWAY_UNITS } from "../../demo/pathwayMap";
import { previousOnPath, primingFor } from "../priming";
import { lessonMcqBeats } from "../template";
import { partsFor } from "./plan";

const POOLS: Readonly<Record<string, readonly PoolEntry[]>> = U1_POOLS;

/** Every question the lesson owns: its authored MCQs, then its pool, in authored order. */
export function partsPool(node: string): readonly PoolEntry[] {
  const pool = POOLS[node] ?? [];
  const inPool = new Set(pool.map((entry) => entry.id));
  const authored: PoolEntry[] = lessonMcqBeats(node)
    .filter((beat) => !inPool.has(beat.id))
    .map((beat) => ({
      id: beat.id,
      item: { kind: "mcq", beat },
      explanation: beat.options.find((option) => option.id === beat.correctOptionId)?.why ?? "",
      provenance: "authored lesson question (beats/mcq/content.ts)",
      placeholder: true,
    }));
  return [...authored, ...pool];
}

/**
 * The earlier-lesson question: one multiple-choice question on the takeaway
 * idea of the lesson before this one on the path, when that lesson has parts.
 * Asked, tagged "From an earlier lesson", never counted.
 */
export function earlierQuestionFor(node: string): PoolEntry | null {
  const before = previousOnPath(node);
  if (before === null) return null;
  const parts = partsFor(before);
  if (parts === null) return null;
  const inStarter = new Set(parts.starter.steps.map((step) => step.source));
  // The lesson's pool questions first: each stands on its own. An authored lesson MCQ may lean on
  // the question before it ("that same flask"), so it is the fallback.
  const own = new Set((POOLS[before] ?? []).map((entry) => entry.id));
  const all = partsPool(before).filter((entry) => entry.item.kind === "mcq");
  const pool = [...all.filter((entry) => own.has(entry.id)), ...all.filter((entry) => !own.has(entry.id))];
  return (
    pool.find((entry) => parts.ideaOf[entry.id] === parts.takeaway.idea && !inStarter.has(entry.id)) ??
    pool.find((entry) => parts.ideaOf[entry.id] === parts.takeaway.idea) ??
    null
  );
}

export interface NextLesson {
  readonly node: string;
  readonly title: string;
  /** The question the next lesson answers (its priming row's bigIdea), or null. */
  readonly opens: string | null;
}

/** The lesson that follows this one on the path, for Wrap's "Next lesson". Null when a quiz or the unit's end comes next. */
export function nextLessonAfter(node: string): NextLesson | null {
  const unit = PATHWAY_UNITS.find((u) => u.nodes.some((n) => n.id === node));
  if (unit === undefined) return null;
  const at = unit.nodes.findIndex((n) => n.id === node);
  for (const next of unit.nodes.slice(at + 1)) {
    if (next.kind === "branch" || next.mentionOnly === true || next.playable === undefined) continue;
    // A quiz comes next: the path offers it, not this button.
    if (next.role === "quiz") return null;
    return previousOnPath(next.id) === node ? { node: next.id, title: next.title, opens: primingFor(next.id)?.bigIdea ?? null } : null;
  }
  return null;
}
