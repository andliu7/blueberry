/**
 * The seven-slot lesson template, and the run machine that plays it.
 *
 * THE TEMPLATE. A lesson is not a bag of beats; it is a RECIPE with a fixed
 * ordering of slots, and the ordering is a teaching decision the committed
 * spec (docs/reference/design-goals/blueberry_spec-question-badges_*.png)
 * surfaces to the student up front as the recipe strip:
 *
 *   hook       a video or motivating open. No video is authored yet; what fills
 *              it today is the MEET step, the node's L0 "Meet it" questions,
 *              which cannot fail and show the answer forming (2026-10-16)
 *   recognise  the gentle entry: quick questions (the MCQ beats)
 *   connect    pairing ideas to each other (the match boards)
 *   order      ranking and sequence (the sort ladders)
 *   produce    building the thing (the synthesis gap beats)
 *   recycle    the misses come back, Duolingo's own closing move
 *   reward     the lesson says what it paid
 *
 * The first five are CONTENT slots: they fill only when a node has that kind
 * of beat authored, because this file does not invent content (the coverage
 * number in CLAUDE.md is only worth having if it counts real beats). Recycle
 * and reward are RUN slots: recycle exists only once a miss has earned it,
 * and reward always closes the lesson.
 *
 * WHY THIS IS A SEPARATE PURE MODULE. The web suite runs in a node
 * environment with no DOM, so any ordering rule that lives in JSX is a rule
 * nothing can test. Everything here is data in, data out; BeatRunner.tsx owns
 * the useState and nothing else.
 *
 * WHAT RECYCLE COVERS TODAY, recorded so nobody discovers it as a surprise:
 * only MCQ misses at a failable rung. The other three surfaces cannot end
 * un-cleared in their current shapes (a match board completes when every pair
 * lands, a sort ladder's Continue appears only once the ladder is right), and
 * a synthesis miss has just shown the student its full worked answer, so an
 * immediate replay would grade memory of the previous screen rather than
 * chemistry. One recycle pass, then the reward: the pass never loops, per the
 * loop discipline, and a miss that survives the recycle is reported honestly
 * on the reward card rather than chased.
 */

import { canFail, clearsBeat, declaredLevel, type BeatResult, type MasteryLevel } from "./types";
import type { Pace } from "./pace";
import { mcqBeatsForNode } from "./mcq";
import { MATCH_BOARDS } from "./match";
import { sortContentById } from "./sort";
import { synthesisGapsForNode } from "./synthesis";
import { checkpointUnitFor, isSectionFinal, pathwayNode, type PathwayUnit } from "../demo/pathwayMap";
import { interleave, lessonPool, practicePool } from "./practice/pools";
import { lessonTrainerFor } from "../content/u1/lessonTrainers";
import { coveredSideQuests } from "../syllabus/syllabusPlan";
import type { McqBeat } from "./types";
import type { TrainerRef } from "./types";
import type { PoolEntry } from "../content/u1/types";
import { STEREO_WALK_POOLS } from "../content/stereo/pool";
import type { StereoPoolEntry } from "../sandbox/stereoWalkSpec";

/* ------------------------------------------------------------------ */
/* The slots                                                            */
/* ------------------------------------------------------------------ */

export const LESSON_SLOTS = Object.freeze([
  "hook",
  "recognise",
  "connect",
  "order",
  "produce",
  "recycle",
  "reward",
] as const);

export type LessonSlot = (typeof LESSON_SLOTS)[number];

/** The slots a node's authored content can fill. Recycle and reward cannot be authored. */
export type ContentSlot = "hook" | "recognise" | "connect" | "order" | "produce";

/* ------------------------------------------------------------------ */
/* The node-to-ladder table, moved here from BeatRunner so the plan and */
/* the runner read one table. BeatRunner re-exports it unchanged.       */
/* ------------------------------------------------------------------ */

/**
 * Pathway nodes whose lesson includes a ladder, and the ladder each borrows.
 *
 * The ladders are keyed on curriculum topic ids rather than node ids because
 * a ladder is a property of the chemistry, not of one slot on the map. Every
 * id on the right is a real SORT_LADDERS entry and a test proves it.
 */
export const LADDER_FOR_NODE: Readonly<Record<string, string>> = Object.freeze({
  "u5-oxidation": "sort-oxidation-ladder",
  "u8-ladder": "sort-acyl-reactivity",
  // u10-basicity left this table on 2026-10-24 (audit 23 Oct, top-25 #4): its
  // lesson now plays the amine sort from its own pool (u10-bas-ladder), not the
  // HS-/OH-/F-/water nucleophilicity ladder, which has no nitrogen in it.
});

/*
 * A ROW THIS ROUND DELIBERATELY DID NOT ADD, recorded so the next one does
 * not rediscover it. `sort-pka-hierarchy` ranks a carboxylic acid, a phenol,
 * a beta-dicarbonyl alpha C-H and a ketone alpha C-H, which is exactly what
 * the node "u9-pka, alpha-proton pKa hierarchy" teaches, and the node now
 * carries MCQ and match beats too, so mapping it here would give the product
 * its first four-content-step lesson.
 *
 * IT IS BLOCKED BY A CHECK, NOT BY THE CHEMISTRY. test/beatRunner.test.ts,
 * "the ladder table > resolves each of those nodes to its ladder", asserts
 * that resolveBeat() returns the SORT beat for every node in this table.
 * resolveBeat returns the plan's FIRST step, and the template's own ordering
 * puts recognise before order, so that assertion holds only while a ladder
 * node has nothing else authored on it. As written it forbids any node in
 * this table from ever gaining a second content kind, which is the opposite
 * of what the seven-slot template exists to allow, and the very next test in
 * that file ("prefers the gentler surface when a node has more than one")
 * asserts the opposite behaviour for the same case while filtering on the
 * property it asserts, so it can never fail either way.
 *
 * Loosening an assertion in the same round that reports the number it
 * produces is the failure mode CLAUDE.md's non-negotiable names, so this
 * round reports it instead of editing it. The fix is one line in that test:
 * assert that planLesson(node) CONTAINS the sort step rather than that it
 * opens with it, which is strictly stronger, because it keeps checking the
 * ladder is reachable once other content exists.
 *
 * RESOLVED, owner 2026-10-20, exactly that way: u5-oxidation gained u5 pool
 * MCQs and now opens on its warm-up, and the test asserts planLesson(node)
 * contains the step for that node's own ladder. The u9-pka row is no longer
 * blocked by the check; adding it is a separate content decision.
 */

/* ------------------------------------------------------------------ */
/* Resolution and the plan                                              */
/* ------------------------------------------------------------------ */

export type ResolvedBeat =
  /** The node's first-meeting (L0) questions, played at level 0 before anything is graded. */
  | { readonly kind: "meet"; readonly node: string }
  /** The graded quick questions, each at its own rung. `pace` is set only when it is not 0 (lessonRecogniseBeats). */
  /**
   * `lend` is set only on a unit checkpoint's mix, and only when the student's
   * syllabus covers side quests of the unit (checkpointPlan): one graded
   * question from each joins the step (stepRecogniseBeats).
   */
  | { readonly kind: "mcq"; readonly node: string; readonly pace?: Pace; readonly lend?: readonly string[] }
  | { readonly kind: "match"; readonly node: string }
  | { readonly kind: "sort"; readonly ladderId: string }
  | { readonly kind: "synthesis"; readonly node: string }
  /** The node's pool ladders (content/u1 and later units), played one after another. */
  | { readonly kind: "poolSort"; readonly node: string }
  /** The node's pool match boards, played one after another. */
  | { readonly kind: "poolMatch"; readonly node: string }
  /** The node's "Draw it" items (beats/draw), played one after another. */
  | { readonly kind: "draw"; readonly node: string }
  /** The node's typed pKa-to-Keq items (energy/KeqTypedQuestion), worked on the student's own calculator. */
  | { readonly kind: "poolKeq"; readonly node: string }
  /** The node's stereocenter walks (sandbox/StereoWalkQuestion, content/stereo/pool.ts): find it, rank by stepping out, R or S. */
  | { readonly kind: "poolStereo"; readonly node: string }
  /**
   * The trainer engine inside a lesson: the node's own mechanism, the same full screen.
   * `draws` names the node whose "Draw it" items play first, inside the same
   * produce step, so a trainer lesson still has one step per slot (U1-P3).
   */
  | { readonly kind: "mechanism"; readonly play: TrainerRef; readonly draws?: string }
  | { readonly kind: "resonance"; readonly resonanceId: string; readonly draws?: string }
  /** The in-a-row run over a practice node's pool (practice/run.ts). Always a plan's only step. */
  | { readonly kind: "practice"; readonly node: string };

export const SLOT_FOR_KIND: Readonly<Record<ResolvedBeat["kind"], ContentSlot>> = Object.freeze({
  meet: "hook",
  mcq: "recognise",
  match: "connect",
  sort: "order",
  poolSort: "order",
  poolMatch: "connect",
  draw: "produce",
  poolKeq: "produce",
  poolStereo: "produce",
  synthesis: "produce",
  mechanism: "produce",
  resonance: "produce",
  practice: "recognise",
});

export interface PlanStep {
  readonly slot: ContentSlot;
  readonly beat: ResolvedBeat;
}

export interface LessonPlan {
  readonly node: string;
  /** Content steps in template order. Never empty: an empty plan is null. */
  readonly steps: readonly PlanStep[];
}

/**
 * A lesson's quick questions: the authored MCQs for the node, then any MCQs
 * its Unit 1 pool carries (a video node's "two or three recognise MCQs so it
 * stands without video", owner 2026-09-29). Pool MCQs are drafts, and the
 * runner marks a step that plays one (lessonHasDraft).
 */
export function lessonMcqBeats(node: string): readonly McqBeat[] {
  const pooled = lessonPool(node).flatMap((entry) => (entry.item.kind === "mcq" ? [entry.item.beat] : []));
  return pooled.length === 0 ? mcqBeatsForNode(node) : [...mcqBeatsForNode(node), ...pooled];
}

/**
 * THE MEET STEP'S QUESTIONS: the ones authored for a first meeting only (L0
 * and not rung 1). They play at level 0, where canFail is false, so nothing
 * rides on them and the how-to shows the answer forming. This is the encoding
 * layer before retrieval (Sung, scratchpad/justin-sung.md mechanic 2).
 *
 * A question authored at L0 AND rung 1 is left to the rung-1 step on purpose:
 * playing it twice in a row would grade memory of the screen just seen, the
 * same reason the recycle pass never replays a synthesis.
 */
export function lessonMeetBeats(node: string): readonly McqBeat[] {
  return lessonMcqBeats(node).filter((beat) => beat.levels.includes(0) && !beat.levels.includes(1));
}

/**
 * Whether the recognise step has anything above the first meeting. A node
 * whose questions are all L0 gets no recognise step, rather than one that
 * dead-ends on "Nothing here yet" at rung 1 (u1-allylic, u1-12v14 before
 * 2026-10-16). A node with only L2 or L3 questions keeps its step, as before.
 */
function hasGradedMcqs(node: string): boolean {
  return lessonMcqBeats(node).some((beat) => beat.levels.some((level) => level > 0));
}

/**
 * THE RECOGNISE STEP'S QUESTIONS, in play order (audit 23 Oct, top-25 #1 and
 * section 4). Every graded question plays at its OWN declared rung
 * (declaredLevel; the runner starts its session "declared"), so the L2
 * questions authored for a node are played in its lesson instead of first
 * appearing in a section test.
 *
 *   pace 0   L1, then L2 (then L3), authored order within a rung
 *   pace +1  L2 and up first, then at most two L1
 *   pace -1  L1 only
 *
 * NEVER EMPTY when the node has graded questions: +1 needs at least two
 * questions above L1 (hasHardRecognise) or it plays as 0, and -1 on a node
 * with nothing at L1 plays as 0.
 */
export function lessonRecogniseBeats(node: string, pace: Pace = 0): readonly McqBeat[] {
  const graded = lessonMcqBeats(node).filter((beat) => beat.levels.some((level) => level > 0));
  // Array.prototype.sort is stable, so authored order holds within a rung.
  const ordered = [...graded].sort((a, b) => declaredLevel(a.levels) - declaredLevel(b.levels));
  const easy = ordered.filter((beat) => declaredLevel(beat.levels) <= 1);
  const hard = ordered.filter((beat) => declaredLevel(beat.levels) >= 2);
  if (pace === 1 && hard.length >= 2) return [...hard, ...easy.slice(0, 2)];
  if (pace === -1 && easy.length > 0) return easy;
  return ordered;
}

/**
 * WHAT AN MCQ STEP ASKS: its node's recognise questions, plus, on a unit
 * checkpoint whose syllabus covers side quests (`lend`, checkpointPlan), the
 * first graded question of each, taken in turn with the node's own. The step
 * keeps its length while there are fewer side quests than questions: the
 * side quests' questions replace the tail of the node's own list. With more
 * covered side quests than that, it keeps one question of its own and grows
 * by the rest, so no covered side quest is ever left off.
 */
export function stepRecogniseBeats(beat: { readonly node: string; readonly pace?: Pace; readonly lend?: readonly string[] }): readonly McqBeat[] {
  const own = lessonRecogniseBeats(beat.node, beat.pace);
  const lent = (beat.lend ?? []).flatMap((id) => lessonRecogniseBeats(id).slice(0, 1));
  if (lent.length === 0) return own;
  return interleave(own.slice(0, Math.max(own.length - lent.length, 1)), lent);
}

/** Whether an MCQ step plays any draft pool question (its node's, or one a side quest lends), for the human-gate mark. */
export function stepHasDraft(beat: { readonly node: string; readonly lend?: readonly string[] }): boolean {
  return [beat.node, ...(beat.lend ?? [])].some(lessonHasDraft);
}

/** Whether the node has the two questions above L1 that pace +1 needs (section 4's fallback rule). */
export function hasHardRecognise(node: string): boolean {
  return lessonRecogniseBeats(node).filter((beat) => declaredLevel(beat.levels) >= 2).length >= 2;
}

/** Whether a node's lesson plays any draft pool question, so the runner shows the human-gate mark. */
export function lessonHasDraft(node: string): boolean {
  return lessonPool(node).some((entry) => entry.item.kind === "mcq" && entry.placeholder);
}

function matchBoardsForNode(node: string) {
  return MATCH_BOARDS.filter((board) => board.node === node);
}

/**
 * A lesson node's pool entries of one kind, in authored order. The MCQs join
 * the quick questions above; the ladders, boards and drawings each get their
 * own step (U1-P3, 2026-10-17: before this only pool MCQs reached a lesson).
 */
export function lessonPoolItems(node: string, kind: "sort" | "match" | "draw" | "keqTyped"): readonly PoolEntry[] {
  // 5 Dec 2026 (owner default Q12): a route question is produce work like a drawing, so it plays in the
  // drawing step, in authored order beside the drawings, rather than adding a slot the template does not have.
  return lessonPool(node).filter((entry) => entry.item.kind === kind || (kind === "draw" && entry.item.kind === "route"));
}

/**
 * A lesson node's stereocenter walks (content/stereo/pool.ts), in authored
 * order. Kept beside the unit pools rather than in the PoolItem union: see
 * sandbox/stereoWalkSpec.ts for why. The pool file holds only molecule ids,
 * so this import is small; the stereo data loads with the lazy question.
 */
export function lessonStereoItems(node: string): readonly StereoPoolEntry[] {
  return STEREO_WALK_POOLS[node] ?? [];
}

/**
 * The pool entries the recycle pass replays: the missed drawings, looked up on
 * every node the plan's steps play pool items from (a trainer step's `draws`
 * names its node), in plan order.
 */
export function recyclePoolEntriesFor(plan: LessonPlan, missedIds: readonly string[]): readonly PoolEntry[] {
  const sources = new Set<string>([plan.node]);
  for (const step of plan.steps) {
    const beat = step.beat as { readonly node?: string; readonly draws?: string };
    if (beat.node !== undefined) sources.add(beat.node);
    if (beat.draws !== undefined) sources.add(beat.draws);
  }
  return [...sources].flatMap((source) => lessonPool(source)).filter((entry) => missedIds.includes(entry.id));
}

/**
 * Everything this node has authored, ordered by the template.
 *
 * The order is not availability order and not authoring order: it is the
 * seven-slot ordering, which is why the array below is written in slot order
 * rather than assembled from a loop over content sources. The MCQ-first rule
 * the old resolver carried ("the easy rung comes first") is now a consequence
 * of the template rather than a special case: recognise precedes produce.
 */
/**
 * THE UNIT CHECKPOINT'S MIXED SET, played on this same runner.
 *
 * A unit's checkpoint is a synthetic node (see unitCheckpointNode in
 * demo/pathwayMap.ts), so it has no authored content of its own. What it has is
 * the unit: it borrows ONE step from each SLOT the unit's own lessons fill, each
 * from a different lesson, walking the unit in teaching order.
 *
 * ONE STEP PER SLOT, and that is a rule rather than a cap on length. Four MCQs
 * in a row would all land in `recognise`, and the recipe strip draws one segment
 * per step: a student would see the same badge four times and the strip would
 * stop describing the work. Deduplicating by slot makes the mix a mix of KINDS
 * of question, which is what "mixed" is worth on a checkpoint, and it keeps the
 * template's one-step-per-slot invariant that lessonTemplate.test.ts pins for
 * every other plan.
 *
 * It is short by construction: there are five content slots, so a checkpoint is
 * at most five questions and in practice two or three.
 *
 * A unit with nothing authored gets null, which is the same honest answer any
 * unauthored node gets: the chip renders queued and declines.
 */
/**
 * SIDE QUESTS THE SYLLABUS COVERS (owner rule, STATUS C1) never take a slot:
 * the main line fills the slots first, so a side quest walked after it never
 * got one, and one walked before it would push a main-line kind of question
 * off the check. Each covered side quest LENDS one graded quick question to
 * the mix's recognise step instead (`lend` on the mcq beat, played by
 * stepRecogniseBeats below), so every covered side quest is asked, however
 * many the syllabus covers. With nothing covered no beat carries `lend` and
 * the plan is exactly the main-line mix.
 */
// Exported for test/syllabusCheckpoint.test.ts, which runs it on the real map with side quests covered.
export function checkpointPlan(unit: PathwayUnit, node: string, covered: ReadonlySet<string> = coveredSideQuests()): LessonPlan | null {
  const steps: PlanStep[] = [];
  const taken = new Set<ContentSlot>();
  for (const entry of unit.nodes) {
    // Enrichment stays off the check, for the same reason it stays off the
    // exam-weighted spine: a checkpoint that asked an optional side quest would
    // be grading a student on work the track told them they could skip.
    // A covered side quest is asked through `lend` below.
    if (entry.kind === "branch") continue;
    for (const step of planLesson(entry.id)?.steps ?? []) {
      // A whole in-a-row run is a lesson of its own, not one question of a mix.
      if (step.beat.kind === "practice") continue;
      // A first meeting cannot fail, so it has no place on a check.
      if (step.beat.kind === "meet") continue;
      if (taken.has(step.slot)) continue;
      taken.add(step.slot);
      steps.push(step);
    }
  }
  const lend = unit.nodes
    .filter((entry) => entry.kind === "branch" && entry.playable !== undefined && entry.mentionOnly !== true && covered.has(entry.id))
    .filter((entry) => lessonRecogniseBeats(entry.id).length > 0)
    .map((entry) => entry.id);
  const recognise = steps.findIndex((step) => step.beat.kind === "mcq");
  if (lend.length > 0 && recognise !== -1) steps[recognise] = { ...steps[recognise]!, beat: { ...(steps[recognise]!.beat as { kind: "mcq"; node: string }), lend } };
  if (steps.length === 0) return null;
  // Template order, not the order the units happened to yield them in.
  return { node, steps: [...steps].sort((a, b) => LESSON_SLOTS.indexOf(a.slot) - LESSON_SLOTS.indexOf(b.slot)) };
}

export interface PlanOptions {
  /** The unit's pace (beats/pace.ts). Absent is 0, the authored lesson. */
  readonly pace?: Pace;
}

export function planLesson(node: string, options: PlanOptions = {}): LessonPlan | null {
  // A RUN MODE, not a second lesson system (owner, 2026-09-29): a practice or
  // stage-quiz node with problems in its pool plays the in-a-row run as its one
  // step, and BeatRunner hands that step to PracticeRunner. A unit whose exam
  // has a pool (Unit 1, practice/pools.ts) plays it the same way on its checkpoint.
  if (practicePool(node).length > 0) return { node, steps: [{ slot: "recognise", beat: { kind: "practice", node } }] };

  // A checkpoint id is not a map node, so the lookups below would all miss it.
  // It resolves against the UNIT instead. No recursion: a real node's id is
  // never a checkpoint id, so the call back into this function terminates.
  const checkpointUnit = checkpointUnitFor(node);
  if (checkpointUnit !== null) return checkpointPlan(checkpointUnit, node);

  const steps: PlanStep[] = [];
  // +1 on a node without two harder questions falls back to the authored
  // lesson whole, meet step included: skipping the meet only to replay the
  // same L1 questions would take the teaching away and add nothing harder.
  const pace: Pace = options.pace === 1 && !hasHardRecognise(node) ? 0 : (options.pace ?? 0);

  // hook: an authored video open. No node carries one yet, and the free tier
  // rule in CLAUDE.md is that lessons must stand without video, so no video is
  // faked here. What opens the lesson instead is the meet step: the node's
  // first-meeting questions, at level 0, before anything is graded.
  // At pace +1 the meet step is skipped: the student said, or showed, that
  // they already know it.
  if (pace !== 1 && lessonMeetBeats(node).length > 0) {
    steps.push({ slot: "hook", beat: { kind: "meet", node } });
  }

  if (hasGradedMcqs(node)) {
    steps.push({ slot: "recognise", beat: pace === 0 ? { kind: "mcq", node } : { kind: "mcq", node, pace } });
  }
  // One step per slot (lessonTemplate.test.ts): an authored board or ladder
  // keeps its slot, and the pool's own only fill a slot nothing else has.
  if (matchBoardsForNode(node).length > 0) {
    steps.push({ slot: "connect", beat: { kind: "match", node } });
  } else if (lessonPoolItems(node, "match").length > 0) {
    steps.push({ slot: "connect", beat: { kind: "poolMatch", node } });
  }
  const ladderId = LADDER_FOR_NODE[node];
  if (ladderId !== undefined && sortContentById(ladderId) !== undefined) {
    steps.push({ slot: "order", beat: { kind: "sort", ladderId } });
  } else if (lessonPoolItems(node, "sort").length > 0) {
    steps.push({ slot: "order", beat: { kind: "poolSort", node } });
  }
  const hasSynthesis = synthesisGapsForNode(node).length > 0;
  if (hasSynthesis) {
    steps.push({ slot: "produce", beat: { kind: "synthesis", node } });
  }
  // produce, the mechanism itself: a node the map plays in the trainer
  // embeds that same question here, on the same engine screen. The link is
  // the map's own, so the lesson and the Train tab can never disagree about
  // which mechanism a node is. A node whose map link opens this lesson but
  // still ends on the trainer names it in content/u1/lessonTrainers.ts.
  // The node's drawings share produce with the trainer: drawn first, then the
  // engine, inside one step. A synthesis node keeps its gap as produce.
  const link = lessonTrainerFor(node) ?? pathwayNode(node)?.playable;
  const draws = !hasSynthesis && lessonPoolItems(node, "draw").length > 0 ? { draws: node } : {};
  if (link?.kind === "reaction" || link?.kind === "sequence") {
    steps.push({ slot: "produce", beat: { kind: "mechanism", play: link, ...draws } });
  } else if (link?.kind === "resonance") {
    steps.push({ slot: "produce", beat: { kind: "resonance", resonanceId: link.id, ...draws } });
  } else if ("draws" in draws) {
    steps.push({ slot: "produce", beat: { kind: "draw", node } });
  } else if (lessonPoolItems(node, "keqTyped").length > 0) {
    // Typed pKa-to-Keq work: the produce slot of an energy node, which has no trainer or drawing.
    steps.push({ slot: "produce", beat: { kind: "poolKeq", node } });
  } else if (lessonStereoItems(node).length > 0) {
    // The stereocenter walk (30 Nov 2026): the produce slot of a node with no trainer, drawing or Keq work.
    steps.push({ slot: "produce", beat: { kind: "poolStereo", node } });
  }

  return steps.length === 0 ? null : { node, steps };
}

/**
 * What this node opens with, or null when nothing is authored for it.
 *
 * The signature keeps the level parameter its callers already pass: a beat
 * authored only at levels 2 and 3 still means the node is a real lesson, and
 * filtering by level here would make the pathway show it as queued forever.
 * Choosing which rung to play stays the runner's job.
 */
export function resolveBeat(node: string, _level: MasteryLevel): ResolvedBeat | null {
  return planLesson(node)?.steps[0]?.beat ?? null;
}

/** Whether the pathway should render this node as playable. */
export function nodeHasBeat(node: string): boolean {
  return planLesson(node) !== null;
}

/* ------------------------------------------------------------------ */
/* The run machine                                                      */
/* ------------------------------------------------------------------ */

export type RunPhase = "content" | "recycle" | "reward";

/**
 * PRACTICE OR CHALLENGE. Owner, 2026-09-30: Challenge is a harder run of a
 * node already cleared, and it pays on a pass.
 *
 * WHAT MAKES IT HARDER, and why this and not something else. Practice
 * forgives: a missed quick question comes back in the recycle pass, and the
 * run always reaches the reward. A Challenge plays the SAME questions with
 * that safety net removed: no recycle pass, the first step with a miss ends
 * the run, and a pass means every question right on the first try. That is
 * retrieval with no second look, which is the part of learning a replay
 * does not test and the exam does. Nothing new is asked: the content is the
 * node's own plan, so no chemistry enters here that Practice did not show.
 *
 * WHY NOT A HIGHER RUNG OR A TIMER. The rungs are authored per question
 * (`levels`), a first-meeting question may not be graded at all (canFail),
 * and many nodes have nothing above rung 1, so "play it at rung 2" would be
 * an empty run on most of the map. A timer would grade reading speed as
 * much as chemistry, which is not the claim a pass should make.
 *
 * THE MISS ENDS THE RUN AT THE END OF ITS STEP, not mid-step: a step reports
 * once, when its surface finishes (the MCQ step after its last question), so
 * that is the first moment the runner knows about a miss.
 */
export type RunMode = "practice" | "challenge";

export interface LessonRun {
  readonly plan: LessonPlan;
  readonly mode: RunMode;
  readonly phase: RunPhase;
  /** The content step on screen. Equal to steps.length once content is done. */
  readonly index: number;
  /** Individual beats cleared and played, for the reward card's honest count. */
  readonly clearedBeats: number;
  readonly totalBeats: number;
  /** MCQ beat ids missed at a failable rung, waiting for the recycle pass. */
  readonly missedMcqIds: readonly string[];
  /**
   * Pool entry ids (a "Draw it" item) missed on the first try, waiting for the
   * recycle pass too (U1-P3 round 2). Optional because a save written before
   * this field existed (resume/lessonSave.ts) has none; read it with missedPoolIdsOf.
   */
  readonly missedPoolIds?: readonly string[];
  /** How the recycle pass went. Zeros until it plays. */
  readonly recycleCleared: number;
  readonly recycleTotal: number;
  readonly recycled: boolean;
  /**
   * Answers that cleared after a Hint (beats/mcq/hint.ts). Counted apart from
   * clearedBeats, which is first-try right only. Optional: a save written
   * before Hint existed has none.
   */
  readonly hintedBeats?: number;
}

/** A Challenge leaves the first-meeting questions out: they cannot be missed, so they would be asked and never counted. */
export function startRun(lesson: LessonPlan, mode: RunMode = "practice"): LessonRun {
  const plan = mode === "challenge" ? { ...lesson, steps: lesson.steps.filter((step) => step.beat.kind !== "meet") } : lesson;
  return {
    plan,
    mode,
    phase: "content",
    index: 0,
    clearedBeats: 0,
    totalBeats: 0,
    missedMcqIds: [],
    recycleCleared: 0,
    recycleTotal: 0,
    recycled: false,
  };
}

/** The content step on screen, or null outside the content phase. */
export function currentStep(run: LessonRun): PlanStep | null {
  if (run.phase !== "content") return null;
  return run.plan.steps[run.index] ?? null;
}

export interface StepReport {
  /** Beats cleared inside the step. A match board or ladder is one beat. */
  readonly cleared: number;
  /** Beats played inside the step. */
  readonly total: number;
  /** MCQ beat ids the recycle pass should bring back. */
  readonly missedMcqIds?: readonly string[];
  /** Pool entry ids (drawings) the recycle pass should bring back. */
  readonly missedPoolIds?: readonly string[];
  /** Beats that cleared after a Hint. Not in `cleared`, which is first-try right. */
  readonly hinted?: number;
}

/** The run's missed pool entry ids, empty for a run saved before the field existed. */
export function missedPoolIdsOf(run: LessonRun): readonly string[] {
  return run.missedPoolIds ?? [];
}

/** Whether anything is waiting for the recycle pass. */
function hasRecycle(run: LessonRun): boolean {
  return run.missedMcqIds.length > 0 || missedPoolIdsOf(run).length > 0;
}

/** The run's hinted count after a step, as a spread: nothing at all until a Hint is used. */
function hintedAfter(run: LessonRun, report: StepReport): { readonly hintedBeats?: number } {
  const hinted = (run.hintedBeats ?? 0) + (report.hinted ?? 0);
  return hinted > 0 ? { hintedBeats: hinted } : {};
}

/**
 * A FLAWLESS LESSON: nothing went to the recycle pass and every beat was right
 * on the first try. A beat cleared after a Hint is not in clearedBeats, so a
 * hinted lesson is never flawless (owner, 25 Oct, Q9). Read by BeatRunner when
 * it banks the clear; the flawless XP, the pace and the quests all read that.
 */
export function runFlawless(run: LessonRun): boolean {
  return !run.recycled && run.clearedBeats === run.totalBeats;
}

/**
 * WHETHER A LESSON OFFERS HINT (owner, 25 Oct, Q9: "add hint"). A Practice
 * lesson does. A graded final does not: a unit checkpoint, a section's
 * closing quiz, and a Challenge, whose pass means every question right on
 * the first try. Test-outs, unit exams and review stops play on other
 * runners that never pass `hints`, so they have none either.
 */
export function hintsAllowed(node: string, mode: RunMode): boolean {
  if (mode === "challenge") return false;
  if (checkpointUnitFor(node) !== null) return false;
  const row = pathwayNode(node);
  return row === null || !isSectionFinal(row);
}

/**
 * One content step finished. Advances to the next step, or out of the
 * content phase: to recycle when any miss earned it, otherwise straight to
 * the reward. Reported outside the content phase it returns the run
 * unchanged, because a stale callback firing twice must not double-count.
 */
export function reportStep(run: LessonRun, report: StepReport): LessonRun {
  if (run.phase !== "content" || currentStep(run) === null) return run;
  const missed = [...run.missedMcqIds];
  for (const id of report.missedMcqIds ?? []) {
    if (!missed.includes(id)) missed.push(id);
  }
  const missedPool = [...missedPoolIdsOf(run)];
  for (const id of report.missedPoolIds ?? []) {
    if (!missedPool.includes(id)) missedPool.push(id);
  }
  const index = run.index + 1;
  const contentDone = index >= run.plan.steps.length;
  // A Challenge has no second pass: a miss ends the run here, and nothing is
  // queued for a recycle that will never play. See RunMode.
  if (run.mode === "challenge") {
    const missedHere = report.cleared < report.total;
    return {
      ...run,
      index,
      clearedBeats: run.clearedBeats + report.cleared,
      totalBeats: run.totalBeats + report.total,
      ...hintedAfter(run, report),
      phase: missedHere || contentDone ? "reward" : "content",
    };
  }
  return {
    ...run,
    index,
    clearedBeats: run.clearedBeats + report.cleared,
    totalBeats: run.totalBeats + report.total,
    ...hintedAfter(run, report),
    missedMcqIds: missed,
    missedPoolIds: missedPool,
    phase: contentDone ? (missed.length > 0 || missedPool.length > 0 ? "recycle" : "reward") : "content",
  };
}

/**
 * How a Challenge run ended: null while it is still playing, and always null
 * for a Practice run. Passed means every step was played AND every beat in
 * it cleared, so a run the miss ended early can never read as a pass.
 */
export function challengeOutcome(run: LessonRun): "passed" | "failed" | null {
  if (run.mode !== "challenge" || run.phase !== "reward") return null;
  const everyStep = run.index >= run.plan.steps.length;
  return everyStep && run.totalBeats > 0 && run.clearedBeats === run.totalBeats ? "passed" : "failed";
}

/**
 * Whether a node can be played as a Challenge at all: it has a lesson plan,
 * and every step in it REPORTS A MISS. The mechanism and resonance steps play
 * on the trainer engine, which reports a solve and never a wrong arrow
 * (TrainerTab.tsx says so where it banks), so a Challenge over one of them
 * could not tell a clean run from a fourth attempt and would pay for both.
 * Until the engine reports misses, those nodes have no Challenge, and the
 * sheet says so rather than offering a door that cannot grade.
 *
 * A UNIT CHECKPOINT HAS NONE EITHER, whatever it borrows: it is already the
 * unit's own check, a mix of its lessons, and a Challenge is a harder run of
 * one LESSON. Two assessments stacked on one node would be two prices for
 * one piece of work.
 */
export function challengeable(node: string): boolean {
  if (checkpointUnitFor(node) !== null) return false;
  const plan = planLesson(node);
  if (plan === null) return false;
  // An in-a-row run reports every miss, so it has a Challenge (practice/run.ts says what it is).
  // A meet step reports 0 of 0 (it cannot fail), so a Challenge needs some other step to grade.
  return (
    plan.steps.some((step) => step.beat.kind !== "meet") &&
    plan.steps.every((step) => step.beat.kind !== "mechanism" && step.beat.kind !== "resonance")
  );
}

/** The recycle pass finished. One pass only; the run moves to the reward. */
export function reportRecycle(run: LessonRun, cleared: number, total: number): LessonRun {
  if (run.phase !== "recycle") return run;
  return { ...run, phase: "reward", recycled: true, recycleCleared: cleared, recycleTotal: total };
}

/**
 * Which committed MCQ results the recycle pass should bring back.
 *
 * Only failable rungs count: at L0 a beat cannot fail by design (canFail),
 * so a first-meeting miss is the guided rung doing its job, not a debt.
 * Deduplicated in first-miss order.
 */
export function missedMcqIdsFrom(results: readonly BeatResult[]): readonly string[] {
  const missed: string[] = [];
  for (const result of results) {
    if (clearsBeat(result)) continue;
    if (!canFail(result.level)) continue;
    if (!missed.includes(result.beatId)) missed.push(result.beatId);
  }
  return missed;
}

/**
 * The beats the recycle pass replays: the missed ones, looked up on the node
 * each MCQ STEP came from rather than on the lesson's own id.
 *
 * WHY, found walking Unit 1 on 2026-09-29. BeatRunner used to look the missed
 * ids up with mcqBeatsForNode(lessonNode). That is the same thing for every
 * ordinary lesson, whose MCQ step is its own node, and it is nothing at all
 * for a unit checkpoint, whose MCQ step borrows another lesson's questions
 * (checkpointPlan above): "u1-check" has no beats of its own. So one wrong
 * answer in a checkpoint's quick questions dropped the student on "Nothing
 * here yet" after the last step, with no way to finish the check.
 */
export function recycleBeatsFor(plan: LessonPlan, missedIds: readonly string[]) {
  // A side quest a checkpoint's step lends from (`lend`) is a source too.
  const sources = [...new Set(plan.steps.flatMap((step) => (step.beat.kind === "mcq" ? [step.beat.node, ...(step.beat.lend ?? [])] : step.beat.kind === "meet" ? [step.beat.node] : [])))];
  return sources.flatMap((source) => lessonMcqBeats(source)).filter((beat) => missedIds.includes(beat.id));
}

/* ------------------------------------------------------------------ */
/* The recipe strip's segments                                          */
/* ------------------------------------------------------------------ */

export type BadgeKind =
  | ResolvedBeat["kind"]
  | "recycle"
  | "reward"
  | "reagents"
  | "product"
  | "numeric"
  | "structure";

/**
 * The badge for a curriculum answer kind, so the lesson player's strip and
 * this runner's strip speak the one badge vocabulary the committed spec
 * draws. Typed as string in so the curriculum union can grow a kind without
 * breaking this module; an unknown kind falls back to the quick-question
 * badge rather than throwing mid-lesson.
 */
export function problemBadge(answerKind: string): BadgeKind {
  switch (answerKind) {
    case "matching":
      return "match";
    case "ordering":
      return "sort";
    case "reagents":
      return "reagents";
    case "major_product":
      return "product";
    case "numeric":
      return "numeric";
    case "structure":
      return "structure";
    default:
      return "mcq";
  }
}

export interface RecipeSegment {
  readonly slot: LessonSlot;
  readonly badge: BadgeKind;
  readonly state: "done" | "current" | "todo";
  /** Read to screen readers and shown as the segment's title. Coach voice. */
  readonly label: string;
}

export const BADGE_LABEL: Readonly<Record<BadgeKind, string>> = Object.freeze({
  meet: "Meet it first",
  mcq: "Quick questions",
  match: "Match the pairs",
  sort: "Put them in order",
  poolSort: "Put them in order",
  poolMatch: "Match the pairs",
  draw: "Draw it",
  poolKeq: "Work the number",
  poolStereo: "Walk the stereocenter",
  synthesis: "Build the synthesis",
  mechanism: "Push the electrons",
  resonance: "Find the resonance form",
  practice: "Answer in a row",
  recycle: "Missed questions",
  reward: "Collect the lesson",
  reagents: "Supply the reagents",
  product: "Predict the product",
  numeric: "Work the number",
  structure: "Draw the structure",
});

/**
 * Which of the seven slots a badge belongs to.
 *
 * The beat runner gets its slot from the plan, because the plan is what put
 * the step in a slot. A curriculum lesson has no plan: it is a list of
 * authored problems, and the strip still has to say which slot each one is
 * standing in, or the two strips are two vocabularies wearing the same
 * shape. So the mapping is written down once, here, where a test holds it.
 *
 * Everything that asks the student to BUILD something lands in produce,
 * which is the slot's own definition. That is why reagents, product, numeric
 * and structure share it: they differ in answer shape, not in teaching move.
 */
export const SLOT_FOR_BADGE: Readonly<Record<BadgeKind, LessonSlot>> = Object.freeze({
  meet: "hook",
  mcq: "recognise",
  match: "connect",
  sort: "order",
  poolSort: "order",
  poolMatch: "connect",
  draw: "produce",
  poolKeq: "produce",
  poolStereo: "produce",
  synthesis: "produce",
  mechanism: "produce",
  resonance: "produce",
  practice: "recognise",
  reagents: "produce",
  product: "produce",
  numeric: "produce",
  structure: "produce",
  recycle: "recycle",
  reward: "reward",
});

/**
 * The strip, computed from the run: one segment per content step in template
 * order, then recycle once a miss has earned it, then the reward.
 *
 * "Done" means behind you, not flawless: the strip is a position instrument
 * and the honest score lives on the reward card. The recycle segment appears
 * the moment a miss is recorded rather than being promised up front, because
 * a strip that always shows a recycle slot tells every student to expect to
 * fail, which is not this product's voice.
 */
export function recipeSegments(run: LessonRun): readonly RecipeSegment[] {
  const segments: RecipeSegment[] = run.plan.steps.map((step, i) => ({
    slot: step.slot,
    badge: step.beat.kind,
    state: run.phase !== "content" || i < run.index ? "done" : i === run.index ? "current" : "todo",
    label: BADGE_LABEL[step.beat.kind],
  }));
  if (hasRecycle(run)) {
    segments.push({
      slot: "recycle",
      badge: "recycle",
      state: run.phase === "recycle" ? "current" : run.recycled ? "done" : "todo",
      label: BADGE_LABEL.recycle,
    });
  }
  segments.push({
    slot: "reward",
    badge: "reward",
    state: run.phase === "reward" ? "current" : "todo",
    label: BADGE_LABEL.reward,
  });
  return segments;
}

/**
 * How many questions a lesson asks on its first pass, counted the way the
 * resume screen's "2 of 9" counts what is done (BeatRunner's saved count).
 *
 * Each step counts what the runner plays for it: the first-meeting questions,
 * the graded quick questions, every pool item (ladder, board, drawing, typed
 * number, stereocenter walk), one for a single board or synthesis, and one for
 * a trainer plus the drawings that come before it. The recycle pass is left
 * out on purpose: it only exists after a miss, so it is not part of the plan.
 * A practice run has its own counter and returns 0 here.
 */
export function lessonQuestionTotal(plan: LessonPlan): number {
  let total = 0;
  for (const { beat } of plan.steps) {
    switch (beat.kind) {
      case "meet":
        total += lessonMeetBeats(beat.node).length;
        break;
      case "mcq":
        total += stepRecogniseBeats(beat).length;
        break;
      case "poolSort":
        total += lessonPoolItems(beat.node, "sort").length;
        break;
      case "poolMatch":
        total += lessonPoolItems(beat.node, "match").length;
        break;
      case "draw":
        total += lessonPoolItems(beat.node, "draw").length;
        break;
      case "poolKeq":
        total += lessonPoolItems(beat.node, "keqTyped").length;
        break;
      case "poolStereo":
        total += lessonStereoItems(beat.node).length;
        break;
      case "match":
      case "sort":
      case "synthesis":
        total += 1;
        break;
      case "mechanism":
      case "resonance":
        total += 1 + (beat.draws === undefined ? 0 : lessonPoolItems(beat.draws, "draw").length);
        break;
      case "practice":
        break;
    }
  }
  return total;
}

/**
 * The same strip for a CURRICULUM lesson, whose beats are authored problems
 * rather than a planned run.
 *
 * lesson/LessonPlayer.tsx used to draw a bare percentage bar here, which told
 * the student how far they were and nothing at all about what was coming.
 * The committed spec's whole point is that a lesson SHOWS ITS COMPOSITION UP
 * FRONT, so a problem list gets the same instrument the beat runner has: one
 * badge per problem in the order they will be played, then the reward slot.
 *
 * Pure, and taking answer kinds rather than Problems, so the web suite (node,
 * no DOM) can hold the rule and the player only draws. `index` is the problem
 * on screen; passing `kinds.length` is the finished lesson, where every
 * question is behind the student and the reward is current.
 *
 * NO RECYCLE SEGMENT HERE, deliberately: the curriculum player has no recycle
 * pass, and a slot the run cannot reach would be a promise the screen does
 * not keep.
 */
export function problemRecipeSegments(kinds: readonly string[], index: number): readonly RecipeSegment[] {
  const segments: RecipeSegment[] = kinds.map((kind, i) => {
    const badge = problemBadge(kind);
    return {
      slot: SLOT_FOR_BADGE[badge],
      badge,
      state: i < index ? "done" : i === index ? "current" : "todo",
      label: BADGE_LABEL[badge],
    };
  });
  segments.push({
    slot: "reward",
    badge: "reward",
    state: index >= kinds.length ? "current" : "todo",
    label: BADGE_LABEL.reward,
  });
  return segments;
}

/* ------------------------------------------------------------------ */
/* The green capsule                                                    */
/* ------------------------------------------------------------------ */

/**
 * How far the strip's green fill has travelled, 0 to 1.
 *
 * WHY THIS IS A FUNCTION AND NOT A TERNARY IN THE STRIP. Both committed
 * lesson frames (blueberry_r9-lesson-mechanism, blueberry_r9-lesson-reaction)
 * draw ONE long green capsule between the exit and the currency counter,
 * filling left to right. The committed badge sheet
 * (blueberry_spec-question-badges) draws the same slot as a segmented strip
 * of beat badges. They are the same instrument at two zoom levels, so the
 * strip is drawn as a capsule whose green runs continuously across every
 * segment behind the student: the frames' bar and the sheet's badges, one
 * object. This function is the length of that run, and it lives here because
 * the web suite has no DOM and a rule inside JSX is a rule nothing can test.
 *
 * `withinCurrent` is how far through the CURRENT segment's own beats the
 * student has got, and it must be a CLEARED fraction rather than an answered
 * one. A miss that pushed the green forward would paint a wrong answer as
 * progress, which contradicts DESIGN-GOALS' "green says you moved" and is
 * exactly what the previous build did: the current segment showed a full
 * green fill while the panel under it said "Not yet".
 */
export function recipeProgress(segments: readonly RecipeSegment[], withinCurrent = 0): number {
  if (segments.length === 0) return 0;
  // The reward is the end of the lesson, so arriving there is a full bar, not one segment short.
  if (segments.some((segment) => segment.slot === "reward" && segment.state === "current")) return 1;
  const done = segments.filter((segment) => segment.state === "done").length;
  const hasCurrent = segments.some((segment) => segment.state === "current");
  const partial = hasCurrent ? Math.min(1, Math.max(0, withinCurrent)) : 0;
  return Math.min(1, (done + partial) / segments.length);
}
