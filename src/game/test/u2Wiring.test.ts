/**
 * Unit 2's draft pools, wired into the game (2026-10-17, Unit 2 draft lane).
 *
 * Mirrors "the real pools, wired" in u1Pools.test.ts and u1LessonReach.test.ts
 * for Unit 2: every node plans a lesson, the nomenclature problem set plays the
 * in-a-row run with a Challenge, the five lessons open on the meet step, play
 * every authored item exactly once and never replay a question, the checkpoint plays exactly the exam ids interleaved,
 * and nothing drafted becomes a flashcard. The pools themselves (chemistry,
 * drawings, provenance) are pinned by u2Pools.test.ts.
 */
import { describe, expect, it } from "vitest";

import { PATHWAY_UNITS, checkpointNodeId, hasChallengeRun } from "../demo/pathwayMap";
import { U2_EXAM_IDS, U2_POOLS } from "../content/u2";
import { challengePool, isDraftCard, isExamRun, lessonPool, mayOfferCard, poolHomeOf, practicePool } from "../beats/practice/pools";
import { answerProblem, cleared, endSaid, examPassMark, examPassed, firstTimeRight, startPracticeRun, stopRun, type PracticeRunState } from "../beats/practice/run";
import { mcqCardId } from "../beats/mcq/card";
import { isCheckpointUnit } from "../tabs/pathway/unitShape";
import { challengeable, hasHardRecognise, lessonHasDraft, lessonMeetBeats, lessonPoolItems, lessonRecogniseBeats, planLesson } from "../beats/template";
import { levelNow, startMcqSession } from "../beats/mcq/session";
import { figuresOf, mcqOptionTiles, mcqVisualFor } from "../beats/mcq/mcqFigures";

const u2 = PATHWAY_UNITS.find((unit) => unit.id === "u2")!;
// CHANGED 2026-10-17 (round 2): Charged comes before Annulenes on the map (the cation ladder and azulene lean on it).
// CHANGED 2026-10-17 (round 4): Charged, Annulenes and Heterocycles are seven-slot lessons now (owner rule: every
// lesson node plays the seven-slot lesson), so the in-a-row run is the nomenclature problem set alone.
const RUN_NODES = ["u2-nomen"];
const LESSON_NODES = ["u2-huckel", "u2-charged", "u2-annulene", "u2-hetero", "u2-nmr"];
const kinds = (node: string) => planLesson(node)?.steps.map((step) => step.beat.kind) ?? [];
const allEntries = Object.values(U2_POOLS).flat();

describe("every Unit 2 node is playable", () => {
  // CHANGED 2026-10-17 (round 3): round 2 made the five rows spine, which moved the owner's inventory pin.
  // The brief keeps them gates; an all-gate unit is a checkpoint unit whose playable gates run before the check.
  // Spine vs gate is listed for the owner.
  // CHANGED 2026-11-30 (UNIT-2-PLAN, the plan's proposals built): Unit 2 is a lesson unit. Every gate is a main-line
  // lesson, u2-nmr is a side quest after u2-annulene, and the NEW u2-phenol sits before u2-ewg-edg.
  it("plays as a lesson unit: main-line lessons in teaching order, the ring-current side quest after annulenes", () => {
    expect(isCheckpointUnit(u2)).toBe(false);
    // CHANGED 2026-11-30 (UNIT-2-PLAN, stage quizzes): u2-quiz-a, -b and -c close the three sections on the main line.
    expect(u2.nodes.map((node) => node.kind)).toEqual(["spine", "spine", "spine", "spine", "spine", "spine", "spine", "spine", "branch", "spine", "spine", "spine", "spine", "spine", "spine", "spine"]);
    expect(u2.nodes.find((node) => node.id === "u2-nmr")?.after).toEqual(["u2-annulene"]);
    // CHANGED 2026-10-29 (round 4): the two naming quests are main-line gates, so the priority and locant material cannot be skipped.
    // CHANGED 2026-10-29 (units-2-3 piece): three tools gates in front (induction, pKa, resonance), the donor/withdrawer gate
    // after the heterocycles, and the naming-priority side quest after the first naming quest.
    // CHANGED 2026-10-17 (round 4): was video, practice, practice, practice, video, practice.
    expect(u2.nodes.map((node) => node.role)).toEqual(["video", "video", "video", "quiz", "video", "video", "video", "video", "video", "video", "quiz", "video", "video", "practice", "practice", "quiz"]);
  });

  it("links every row to their own beat, and each plans a lesson", () => {
    expect(u2.nodes.map((node) => node.id)).toEqual([
      "u2-induction", "u2-keq-pka", "u2-energy", "u2-quiz-a", "u2-resonance", "u2-huckel", "u2-charged", "u2-annulene", "u2-nmr", "u2-hetero", "u2-quiz-b",
      "u2-phenol", "u2-ewg-edg", "u2-nomen", "u2-nomen-priority", "u2-quiz-c",
    ]);
    for (const node of u2.nodes) {
      expect(node.playable, node.id).toEqual({ kind: "beat", id: node.id });
      expect(planLesson(node.id), node.id).not.toBeNull();
    }
  });

  it("plays the nomenclature side quest as one practice run, with a Challenge", () => {
    for (const id of RUN_NODES) {
      const node = u2.nodes.find((one) => one.id === id)!;
      expect(planLesson(id)?.steps, id).toEqual([{ slot: "recognise", beat: { kind: "practice", node: id } }]);
      expect(practicePool(id), id).toEqual(U2_POOLS[id]);
      expect(challengePool(id).length, id).toBeGreaterThanOrEqual(practicePool(id).length);
      expect(challengeable(id), id).toBe(true);
      expect(hasChallengeRun(node), id).toBe(true);
    }
  });

  // CHANGED 2026-10-17 (round 2): the lessons were meet + mcq only. Hückel now connects (a match board) and
  // produces (a drawing); NMR connects.
  // CHANGED 2026-10-17 (round 4): five lessons, was two. The three former runs open on their new worked examples.
  // CHANGED 2026-10-24 (audit top-25 #1, section 6): the recognise step is read the way the runner plays it,
  // lessonRecogniseBeats in a "declared" session, not a rung 1 filter, now that level 2 items are rung 2 only.
  it("opens every lesson on the meet step, then the graded questions, and never plays a question twice", () => {
    expect(kinds("u2-huckel")).toEqual(["meet", "mcq", "poolMatch", "draw"]);
    expect(kinds("u2-charged")).toEqual(["meet", "mcq", "poolSort", "draw"]);
    expect(kinds("u2-annulene")).toEqual(["meet", "mcq", "poolMatch", "poolSort"]);
    expect(kinds("u2-hetero")).toEqual(["meet", "mcq", "poolMatch", "draw"]);
    expect(kinds("u2-nmr")).toEqual(["meet", "mcq", "poolMatch"]);
    for (const id of LESSON_NODES) {
      expect(practicePool(id), id).toEqual([]);
      const meet = lessonMeetBeats(id).map((beat) => beat.id);
      const graded = startMcqSession(lessonRecogniseBeats(id), "declared").beats.map((beat) => beat.id);
      expect(meet.length, id).toBeGreaterThan(0);
      expect(graded.length, id).toBeGreaterThan(0);
      for (const beat of meet) expect(graded, `${id} replays ${beat}`).not.toContain(beat);
      // Every pool MCQ of the lesson reaches the student in one of the two steps.
      for (const entry of lessonPool(id)) {
        if (entry.item.kind === "mcq") expect([...meet, ...graded], entry.id).toContain(entry.id);
      }
    }
  });

  it("marks every lesson as a draft", () => {
    for (const id of LESSON_NODES) expect(lessonHasDraft(id), id).toBe(true);
  });

  // Added 2026-10-17 (round 4): the critic found 11 authored items (all three Frost circles among them) that a
  // clean in-a-row run never reached. A lesson plays its whole pool: every entry lands in exactly one step.
  it("plays every authored item of every lesson exactly once", () => {
    for (const id of LESSON_NODES) {
      const mcqIds = [...lessonMeetBeats(id), ...startMcqSession(lessonRecogniseBeats(id), "declared").beats].map((beat) => beat.id);
      const others = (["sort", "match", "draw"] as const).flatMap((kind) => lessonPoolItems(id, kind).map((entry) => entry.id));
      const played = [...mcqIds.filter((one) => (U2_POOLS[id] ?? []).some((entry) => entry.id === one)), ...others];
      expect([...played].sort(), id).toEqual((U2_POOLS[id] ?? []).map((entry) => entry.id).sort());
      expect(new Set(played).size, id).toBe(played.length);
      expect(challengeable(id), id).toBe(true);
    }
  });

  // Added 2026-10-24 (audit section 6, top-25 #1): a level 2 item tagged (1, 2) played at rung 1, so no U2 lesson
  // had a level 2 question at runtime. Each lesson now grades two or more at rung 2, last in the step, and pace
  // +1 has them to lead with while pace -1 leaves them out.
  it("grades two or more questions per lesson at rung 2, after the rung 1 ones", () => {
    for (const id of LESSON_NODES) {
      const session = startMcqSession(lessonRecogniseBeats(id), "declared");
      const rungs = session.beats.map((_, index) => levelNow({ ...session, index }));
      expect(rungs.filter((rung) => rung === 2).length, id).toBeGreaterThanOrEqual(2);
      expect([...rungs].sort(), id).toEqual(rungs);
      expect(hasHardRecognise(id), id).toBe(true);
      expect(lessonRecogniseBeats(id, -1).every((beat) => !beat.levels.includes(2)), id).toBe(true);
      expect(lessonRecogniseBeats(id, 1)[0]?.levels, id).toEqual([2]);
    }
  });
});

describe("the Unit 2 checkpoint", () => {
  const check = checkpointNodeId("u2");
  const ids = practicePool(check).map((entry) => entry.id);

  it("plays one practice step over exactly the exam ids, each once", () => {
    expect(planLesson(check)?.steps).toEqual([{ slot: "recognise", beat: { kind: "practice", node: check } }]);
    expect(ids.length).toBe(U2_EXAM_IDS.length);
    expect(new Set(ids).size).toBe(ids.length);
    expect([...ids].sort()).toEqual([...U2_EXAM_IDS].sort());
    expect(challengeable(check)).toBe(false);
  });

  // CHANGED 2026-11-30: four ring lessons feed the exam now (u2-nmr is a side quest), so the first four interleave.
  // CHANGED 2026-12-05 (orgo2-dec04): the exam draws from every stage (UNIT-2-PLAN's chosen 20), so the home is
  // read with poolHomeOf, which knows the tools pools as well as U2_POOLS.
  it("interleaves the topics: the first four problems come from four different lessons", () => {
    expect(new Set(ids.slice(0, 4).map((id) => poolHomeOf(id))).size).toBe(4);
  });

  // CHANGED 2026-12-05 (orgo2-dec04): u2-nomen is a main-line practice lesson in Stage C since 30 Nov, not a side
  // quest, and UNIT-2-PLAN's chosen exam names u2-nom-chlorotoluene. What still holds: no side quest item is in the base
  // list (u2-nmr lends only through EXAM_LENDS).
  it("never draws from a side quest", () => {
    const side = new Set(u2.nodes.filter((node) => node.kind === "branch").flatMap((node) => (U2_POOLS[node.id] ?? []).map((entry) => entry.id)));
    for (const id of U2_EXAM_IDS) expect(side.has(id), id).toBe(false);
  });
});

// Added 2026-10-17 (round 3): the critic cleared the 14-question exam after 4 answers by pressing STOP HERE,
// because the checkpoint played the in-a-row rule. It plays as a whole exam now (run.ts exam mode).
describe("the Unit 2 checkpoint is a whole exam", () => {
  const check = checkpointNodeId("u2");
  const ids = practicePool(check).map((entry) => entry.id);
  const play = (answers: (id: string, seen: number) => boolean): PracticeRunState => {
    let state = startPracticeRun(ids, false, isExamRun(check));
    const seen = new Map<string, number>();
    for (let guard = 0; !state.finished && guard < 100; guard += 1) {
      const id = state.queue[0]!;
      seen.set(id, (seen.get(id) ?? 0) + 1);
      state = answerProblem(state, answers(id, seen.get(id)!));
    }
    return state;
  };

  // CHANGED 2026-10-23 (content audit top-25 #2, owner delegated): Unit 1's checkpoint is a whole exam now too.
  it("is an exam run, as Unit 1's checkpoint is; every lesson node is not", () => {
    expect(isExamRun(check)).toBe(true);
    expect(isExamRun(checkpointNodeId("u1"))).toBe(true);
    for (const node of u2.nodes) expect(isExamRun(node.id), node.id).toBe(false);
  });

  it("cannot be cleared early: four right and a stop banks nothing", () => {
    let state = startPracticeRun(ids, false, true);
    for (let i = 0; i < 4; i += 1) state = answerProblem(state, true);
    expect(cleared(state)).toBe(false);
    state = stopRun(state);
    expect(cleared(state)).toBe(false);
    expect(examPassed(state)).toBe(false);
  });

  it("does not stop at ten in a row: a flawless run plays every exam id once and passes", () => {
    const state = play(() => true);
    expect(state.answered).toBe(U2_EXAM_IDS.length);
    expect(firstTimeRight(state)).toBe(U2_EXAM_IDS.length);
    expect(cleared(state)).toBe(true);
    expect(endSaid(state)).toContain("checkpoint passed");
  });

  it("brings a miss back once and judges on first-try answers", () => {
    const mark = examPassMark(ids.length);
    const missCount = ids.length - mark;
    // Exactly at the mark: misses fixed on the second try still pass.
    const missed = new Set(ids.slice(0, missCount));
    const atMark = play((id, seen) => !missed.has(id) || seen > 1);
    expect(atMark.answered).toBe(ids.length + missCount);
    expect(firstTimeRight(atMark)).toBe(mark);
    expect(cleared(atMark)).toBe(true);
    // One more first-try miss fails, even though every miss is fixed on the replay.
    const oneMore = new Set(ids.slice(0, missCount + 1));
    const below = play((id, seen) => !oneMore.has(id) || seen > 1);
    expect(firstTimeRight(below)).toBe(mark - 1);
    expect(cleared(below)).toBe(false);
    expect(endSaid(below)).toContain(`${mark} passes.`);
  });

  it("can report every exam problem by the lesson it came from", () => {
    // CHANGED 2026-12-05 (orgo2-dec04): every stage feeds the exam now, so every home is a Unit 2 node.
    const nodes = u2.nodes.map((node) => node.id);
    for (const id of ids) expect(nodes, id).toContain(poolHomeOf(id));
  });
});

describe("drafts stay drafts", () => {
  it("keeps every Unit 2 entry a placeholder that never becomes a flashcard", () => {
    expect(allEntries.length).toBeGreaterThan(0);
    for (const entry of allEntries) {
      expect(entry.placeholder, entry.id).toBe(true);
      expect(mayOfferCard(entry), entry.id).toBe(false);
    }
  });

  // Added 2026-10-17 (round 2): mayOfferCard had no caller in the app, so a missed draft MCQ was offered as a
  // flashcard on the lesson-complete screen. BeatRunner now asks isDraftCard before it offers one.
  it("refuses the card BeatRunner would offer for every missed Unit 2 MCQ", () => {
    const mcqEntries = allEntries.filter((entry) => entry.item.kind === "mcq");
    expect(mcqEntries.length).toBeGreaterThan(0);
    for (const entry of mcqEntries) {
      if (entry.item.kind === "mcq") expect(isDraftCard(mcqCardId(entry.item.beat.id)), entry.id).toBe(true);
    }
    expect(isDraftCard(mcqCardId("not-a-pool-beat"))).toBe(false);
  });

  it("draws every Unit 2 MCQ, and every option of a tiled one", () => {
    for (const entry of allEntries) {
      if (entry.item.kind !== "mcq") continue;
      const beat = entry.item.beat;
      const visual = mcqVisualFor(beat.id);
      expect(visual, `${beat.id} would reach a student as prose`).not.toBeNull();
      expect(figuresOf(visual!).length, beat.id).toBeGreaterThan(0);
      const tiles = mcqOptionTiles(beat.id, beat.options.map((option) => option.id));
      if (tiles === null) continue;
      for (const option of beat.options) expect(tiles[option.id]?.name, `${beat.id}::${option.id}`).toBeDefined();
    }
  });
});

/**
 * The three stage quizzes, 30 Nov 2026 (UNIT-2-PLAN, "Checkpoints and test-outs"): drafts in Unit 1's quiz shape,
 * each a main-line map node with role "quiz" whose own pool plays as one in-a-row run. u2-quiz-a is assembled in
 * content/u2energy (two energy-diagram items beside four from u2_tools_pools.py), u2-quiz-b is written by u2_pools.py,
 * u2-quiz-c by u2_tools_pools.py. Not built: u2-qa-calc (owner ASK with no proposal), u2-qb-space-keq,
 * u2-qb-space-ind and u2-qc-space-pyrrole (no cited source).
 */
describe("the Unit 2 stage quizzes", () => {
  // CHANGED 2026-11-30 (review): u2-quiz-b 7 -> 6, u2-qb-space-ind held until a cited pKa table backs its order.
  // CHANGED 2026-12-05 (orgo2-dec04): u2-quiz-b 6 -> 8 (u2-qb-space-ind unheld, u2-qb-space-keq built), u2-quiz-c 7 -> 8 (u2-qc-space-pyr).
  const QUIZ_SIZES: Readonly<Record<string, number>> = { "u2-quiz-a": 6, "u2-quiz-b": 8, "u2-quiz-c": 8 };
  const QUIZ_SPACED: Readonly<Record<string, readonly string[]>> = {
    "u2-quiz-a": ["u2-qa-space-u1-anion", "u2-qa-space-u1-kvt"],
    "u2-quiz-b": [],
    "u2-quiz-c": ["u2-qc-space-aromatic"],
  };
  const order = Object.keys(QUIZ_SIZES);

  it("close each section on the main line, after the lessons they test", () => {
    const line = u2.nodes.filter((node) => node.kind === "spine").map((node) => node.id);
    expect(line.indexOf("u2-quiz-a")).toBe(line.indexOf("u2-energy") + 1);
    expect(line.indexOf("u2-quiz-b")).toBe(line.indexOf("u2-hetero") + 1);
    expect(line.at(-1)).toBe("u2-quiz-c");
    for (const id of order) {
      const node = u2.nodes.find((one) => one.id === id)!;
      expect(node.role, id).toBe("quiz");
      expect(node.playable, id).toEqual({ kind: "beat", id });
    }
  });

  it("play their own pool as one run, at the authored sizes, every item at level 2 or 3, with the spaced items", () => {
    for (const id of order) {
      const run = practicePool(id);
      expect(run.length, id).toBe(QUIZ_SIZES[id]);
      expect(planLesson(id)?.steps.map((step) => step.beat.kind), id).toEqual(["practice"]);
      for (const spaced of QUIZ_SPACED[id] ?? []) expect(run.map((entry) => entry.id), id).toContain(spaced);
      for (const entry of run) {
        expect(entry.placeholder, entry.id).toBe(true);
        const item = entry.item;
        const levels = item.kind === "mcq" || item.kind === "draw" ? item.beat.levels : item.kind === "sort" ? item.content.beat.levels : [2];
        expect(Math.min(...levels), entry.id).toBeGreaterThanOrEqual(2);
        if (item.kind === "mcq") expect(item.beat.node, entry.id).toBe(id);
      }
    }
    // Production plays last where a quiz has a drawing.
    for (const id of ["u2-quiz-b", "u2-quiz-c"]) expect(practicePool(id).at(-1)?.item.kind, id).toBe("draw");
  });

  it("never reuse a lesson item, and keep the exam ids out", () => {
    const lessonIds = new Set(u2.nodes.filter((node) => node.role !== "quiz").flatMap((node) => lessonPool(node.id).map((entry) => entry.id)));
    for (const id of order) {
      for (const entry of practicePool(id)) {
        expect(lessonIds.has(entry.id), entry.id).toBe(false);
        // CHANGED 2026-12-05 (orgo2-dec04): UNIT-2-PLAN's exam names one spaced quiz item, u2-qa-space-u1-anion.
        if (entry.id !== "u2-qa-space-u1-anion") expect(U2_EXAM_IDS.includes(entry.id), entry.id).toBe(false);
      }
    }
  });
});
