/**
 * After a lesson: evaluate what it missed and put it in the bank.
 *
 * The run keeps first-try misses already (template.ts reportStep): quick
 * question ids in `missedMcqIds`, drawings in `missedPoolIds`. Each id is
 * looked up on the node its step came from (recycleBeatsFor and
 * recyclePoolEntriesFor), so a checkpoint's borrowed questions are saved
 * against the lesson that owns them and can be played back later.
 */

import { recycleBeatsFor, recyclePoolEntriesFor, missedPoolIdsOf, missedMcqIdsFrom, lessonPoolItems, type LessonRun } from "../beats/template";
import { poolHomeOf } from "../beats/practice/pools";
import type { BeatResult } from "../beats/types";
import type { PoolEntry } from "../content/u1/types";
import { isOpen, keyFor, mistakeBank, type MissedQuestion, type MistakeBank } from "./mistakeBank";

export function missedFromRun(run: LessonRun, node: string): readonly MissedQuestion[] {
  const out: MissedQuestion[] = [];
  const beats = recycleBeatsFor(run.plan, run.missedMcqIds);
  for (const id of run.missedMcqIds) {
    const beat = beats.find((one) => one.id === id);
    if (beat !== undefined) out.push({ id, kind: "mcq", node: beat.node });
  }
  const entries = recyclePoolEntriesFor(run.plan, missedPoolIdsOf(run));
  for (const id of missedPoolIdsOf(run)) {
    if (entries.some((entry) => entry.id === id)) {
      const owner = [node, ...run.plan.steps.flatMap((s) => {
        const beat = s.beat as { node?: string; draws?: string };
        return [beat.node, beat.draws].filter((n): n is string => n !== undefined);
      })].find((n) =>
        lessonPoolItems(n, "draw").some((entry) => entry.id === id),
      );
      out.push({ id, kind: "draw", node: owner ?? node });
    }
  }
  return out;
}

export function saveLessonMistakes(run: LessonRun, node: string, bank: MistakeBank = mistakeBank): void {
  bank.record(missedFromRun(run, node));
}

/**
 * A missed question from a practice run or a lesson with parts, as a bank row.
 *
 * Saved against the lesson that owns the question (poolHomeOf), so a miss in
 * a checkpoint or a unit exam, which borrow other lessons' questions, still
 * names a lesson the Mistakes page can find it in. A multiple-choice question
 * is saved by its question id, so it is the same row a seven-slot lesson
 * would save for it.
 */
export function missedFromPoolEntry(entry: PoolEntry, node: string): MissedQuestion {
  const home = poolHomeOf(entry.id) ?? node;
  if (entry.item.kind === "mcq") return { id: entry.item.beat.id, kind: "mcq", node: home };
  return { id: entry.id, kind: entry.item.kind === "draw" ? "draw" : "pool", node: home };
}

/**
 * SAVE A MISS AS SOON AS IT HAPPENS, once per visit to a lesson.
 *
 * Until 15 Dec the seven-slot lesson saved its misses only on the reward
 * screen, and practice runs and lessons with parts never saved them at all,
 * so a student who quit half way, or played a Unit 1 lesson, found Mistakes
 * empty. Now each runner calls this as answers are judged. `recorded` holds
 * the rows this visit already saved, so judging the same miss again (the
 * save written after every answer, the recycle pass, the reward screen)
 * does not count it twice.
 */
export function recordNewMisses(missed: readonly MissedQuestion[], recorded: Set<string>, bank: MistakeBank = mistakeBank): void {
  const fresh = missed.filter((question) => !recorded.has(keyFor(question.kind, question.id)));
  for (const question of fresh) recorded.add(keyFor(question.kind, question.id));
  bank.record(fresh);
}

/**
 * On CONTINUE after a reload: the misses the saved run already holds were
 * saved on the earlier visit, if the bank still has them open. Mark those as
 * recorded so this visit does not count them a second time. One the bank
 * does not hold (a run saved before this fix) is left out, so it is still
 * saved once.
 */
export function markAlreadySaved(missed: readonly MissedQuestion[], recorded: Set<string>, bank: MistakeBank = mistakeBank): void {
  const snapshot = bank.getSnapshot();
  for (const question of missed) {
    const key = keyFor(question.kind, question.id);
    if (isOpen(snapshot, key)) recorded.add(key);
  }
}

/**
 * Every miss a seven-slot run holds so far, including the open step's answers
 * the run has not been told about yet (a quick-questions step reports its
 * misses only when its last question is done) and the drawings missed inside
 * the open step.
 */
export function missedSoFar(run: LessonRun, node: string, openResults: readonly BeatResult[], openPoolMisses: readonly string[]): readonly MissedQuestion[] {
  const mcq = [...run.missedMcqIds];
  for (const id of missedMcqIdsFrom(openResults)) if (!mcq.includes(id)) mcq.push(id);
  const pool = [...missedPoolIdsOf(run)];
  for (const id of openPoolMisses) if (!pool.includes(id)) pool.push(id);
  return missedFromRun({ ...run, missedMcqIds: mcq, missedPoolIds: pool }, node);
}
