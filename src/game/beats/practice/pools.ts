/**
 * Which problems a node's in-a-row run plays: a `practice` or `quiz` node's
 * own pool, in authored order (content/u1), and the unit checkpoint's exam. A node whose lesson ends on
 * the trainer (u1-x2 keeps its sequence, owner 2026-09-29; content/u1/lessonTrainers.ts) is not a run
 * node even with a practice role. Every other node plays its seven-slot lesson, and its pool
 * MCQs join that lesson's quick questions (lessonMcqBeats in ../template.ts).
 */
import { checkpointNodeId, pathwayNode } from "../../demo/pathwayMap";
import { U1_POOLS, mergePools } from "../../content/u1";
// Unit 2 draft pools join the lookup so its nodes have something to play (CHANGED 2026-10-17).
import { U2_EXAM_NMR_IDS, U2_EXAM_SOURCES, U2_POOLS } from "../../content/u2";
import { U2T_POOLS } from "../../content/u2tools";
import { U2E_POOLS } from "../../content/u2energy";
import { STAGE_CD_EXAM_IDS } from "../../content/u1/stage-cd";
import { U3_EXAM_SOURCES, U3_POOLS } from "../../content/u3";
import { U4_EXAM_SOURCES, U4_POOLS } from "../../content/u4";
import { U5_EXAM_SOURCES, U5_POOLS } from "../../content/u5";
import { U6_EXAM_SOURCES, U6_NMR_PRODUCT_KEY, U6_NMR_PRODUCT_POOLS, U6_POOLS } from "../../content/u6";
import { U7_EXAM_SOURCES, U7_POOLS } from "../../content/u7";
import { U8_EXAM_SOURCES, U8_POOLS, U8_TEST_ONLY } from "../../content/u8";
// Unit 9 draft pools (ADDED 2026-10-17, scripts/u9_pools.py).
import { U9_EXAM_SOURCES, U9_POOLS } from "../../content/u9";
// Unit 10 draft pools (ADDED 2026-10-17, scripts/u10_pools.py).
import { U10_EXAM_SOURCES, U10_POOLS } from "../../content/u10";
// Unit 13 draft pools and its exam lists (ADDED 1 Dec 2026, scripts/u13_pools.py).
import { U12_POOLS } from "../../content/u12";
import { U13_EXAM_SOURCES, U13_POOLS } from "../../content/u13";
// Unit 0 ("Start here") draft pools and its test out quiz (ADDED 2026-10-17).
import { U0_EXAM_CHAPTERS, U0_EXAM_IDS, U0_POOLS } from "../../content/u0";
import { lessonTrainerFor } from "../../content/u1/lessonTrainers";
import { mcqCardId } from "../mcq/card";
import { mcqBeatById } from "../mcq/content";
import type { PoolEntry, UnitPools } from "../../content/u1/types";
import { coveredSideQuests } from "../../syllabus/syllabusPlan";
import { sideQuestProblems, sideQuestsFor, withSideQuests } from "../../syllabus/syllabusQuizzes";

/**
 * The unit exam, played as an in-a-row run on the unit's checkpoint. Owner
 * prompt 2026-09-29: the exam covered stages A, B and D only. Stage A and B
 * write no exam items of their own, so their stage quizzes stand in for them;
 * stage D's are the ids stage-cd.ts sets aside for the exam.
 *
 * Stage C (NBS) and the radical node are side quests, and the owner's 24 Oct
 * rule keeps them optional: they count on the exam only when the student's
 * syllabus covers them (practicePool, syllabus/syllabusQuizzes.ts). CHANGED
 * 4 Nov (checker): the 4 Nov pass put stage C and a radical item into every
 * student's exam; both are back behind the syllabus. Unit 1 review suggestion
 * 11 still holds for a student whose syllabus covers them: covered, u1-quiz-c
 * lends the exam the three problems below (EXAM_LENDS), and u1-rank-radical
 * lends its first graded ones, as every side quest does.
 */
/** Stage C (NBS) in the unit exam when the syllabus covers u1-quiz-c: the reason, the shifted end, and a product count. */
export const U1_EXAM_C_IDS: readonly string[] = Object.freeze(["u1-cd-qc-why-weak", "u1-cd-qc-butene1-shifted", "u1-cd-qc-mch-count"]);

/** Side quests whose loan to their unit's exam the owner picked, in place of their first graded problems. */
const EXAM_LENDS: Readonly<Record<string, readonly string[]>> = Object.freeze({
  "u1-quiz-c": U1_EXAM_C_IDS,
  // Unit 6 (UNIT-6-PLAN, Checkpoints, 30 Nov 2026): the two side quest items the plan names for the exam.
  "u6-ms": ["u6-ms-which-br"],
  "u6-2d": ["u6-2d-hsqc-none"],
  // Unit 2 (UNIT-2-PLAN, 30 Nov 2026): u2-nmr is a side quest now; the plan keeps its two exam items for a covered syllabus.
  "u2-nmr": U2_EXAM_NMR_IDS,
  // Unit 4 (UNIT-4-PLAN, 5 Dec 2026): the plan's two side-quest exam items, lent only when a syllabus covers them.
  "u4-isotope": ["u4-iso-c2"],
  "u4-dow": ["u4-dow-single"],
  // Unit 5 (UNIT-5-PLAN, 5 Dec 2026): the plan's three side-quest exam items, lent only when a syllabus covers them.
  "u5-pinacol": ["u5-pn-hshift"],
  "u5-swern": ["u5-sw-pair"],
  "u5-diol-cleave": ["u5-dc-keto-ald"],
  // Unit 7 (UNIT-7-PLAN, 5 Dec 2026, piece units-6-7): the plan's four side-quest exam items, lent only when a syllabus covers them.
  "u7-cannizzaro": ["u7-can-crossed"],
  "u7-cyanohydrin": ["u7-cyn-acid"],
  "u7-derivative-tests": ["u7-der-semi"],
  "u7-bv": ["u7-bv-tbu"],
  // Unit 8 (UNIT-8-PLAN, 5 Dec 2026, piece units-8-9): the plan's three side-quest exam items, lent only when a syllabus covers them.
  "u8-hvz": ["u8-hvz-amino"],
  "u8-steglich": ["u8-ste-anilide"],
  "u8-weinreb": ["u8-wei-retro"],
  // Unit 10 (UNIT-10-PLAN, 5 Dec 2026, piece units-10-13): the plan's three side-quest exam items, lent only when a syllabus covers them.
  "u10-cope": ["u10-co-styrene"],
  "u10-curtius": ["u10-cu-retro"],
  "u10-azo": ["u10-az2-blocked"],
});

const EXAM_SOURCES: Readonly<Record<string, readonly (readonly string[] | string)[]>> = Object.freeze({
  [checkpointNodeId("u1")]: ["u1-quiz-a", "u1-quiz-b", STAGE_CD_EXAM_IDS],
  // Unit 2 draft: the ids u2_pools.py sets aside for the exam, split by the lesson they come from so the run
  // interleaves topics in teaching order (Hückel, charged, annulene, heterocycle, NMR, then round again) instead of in blocks.
  // 30 Nov 2026: u2-nmr left the list when it became a side quest (it lends through EXAM_LENDS).
  // 5 Dec 2026 (orgo2-dec04): the plan's chosen 20, every section, in four lists u2_pools.py writes (Stage A, Stage B
  // twice, Stage C) so the run interleaves them and ends on Stage C's drawing.
  [checkpointNodeId("u2")]: U2_EXAM_SOURCES,
  // Unit 0's test out quiz (u0-check): the ids u0_pools.py sets aside, split by chapter so chapters 2 to 8 interleave.
  [checkpointNodeId("u0")]: U0_EXAM_CHAPTERS.map((node) =>
    U0_EXAM_IDS.filter((id) => (U0_POOLS[node] ?? []).some((entry) => entry.id === id)),
  ),
  // Unit 4 (audit 23 Oct, top-25 #15): the derived mix took u4-snar's questions alone, so the check became every
  // spine lesson's graded entries. 5 Dec 2026 (orgo2-dec04, piece units-4-5): the plan's chosen 20 (UNIT-4-PLAN
  // "Checkpoints and test-outs"), one list per stage that scripts/u4_dec04.py writes, each ending on a drawing or
  // a route question. Side quests stay off; u4-isotope and u4-dow lend through EXAM_LENDS.
  [checkpointNodeId("u4")]: U4_EXAM_SOURCES,
  // Unit 6, 30 Nov 2026 (UNIT-6-PLAN, Checkpoints; owner question 6, the plan's proposal built): the plan's 20-item mix,
  // u6-ir included, in lists scripts/u6_pools.py writes so the run interleaves the three sections and ends on a full
  // structure drawing. Mass spectrometry is a side quest now, so it lends only through EXAM_LENDS.
  [checkpointNodeId("u6")]: U6_EXAM_SOURCES,
  // Unit 13, 1 Dec 2026 (UNIT-13-PLAN u13-check): three graded items from each Stage B and C lesson, interleaved.
  [checkpointNodeId("u13")]: U13_EXAM_SOURCES,
  // Unit 3, 5 Dec 2026 (orgo2-dec04; UNIT-3-PLAN "Unit exam sources"): the plan's chosen 20, one list per stage that
  // scripts/u3_pools.py writes, ending on a route question. Side quests stay off, as on every check.
  [checkpointNodeId("u3")]: U3_EXAM_SOURCES,
  // Unit 5, 5 Dec 2026 (orgo2-dec04, piece units-4-5; UNIT-5-PLAN "Unit exam sources"): the plan's chosen 20, one list
  // per stage that scripts/u5_dec04.py writes. Side quests stay off; three lend through EXAM_LENDS.
  [checkpointNodeId("u5")]: U5_EXAM_SOURCES,
  // Unit 7, 5 Dec 2026 (orgo2-dec04, piece units-6-7; UNIT-7-PLAN "Unit exam sources"): the plan's chosen 20, one list
  // per stage that scripts/u7_dec04.py writes, ending on a route question. Side quests stay off; four lend through EXAM_LENDS.
  [checkpointNodeId("u7")]: U7_EXAM_SOURCES,
  // Units 8 and 9, 5 Dec 2026 (orgo2-dec04, piece units-8-9; UNIT-8-PLAN and UNIT-9-PLAN "Unit exam sources"): each
  // plan's chosen 20, one list per stage that scripts/u8_dec04.py and u9_dec04.py write. Unit 8 ends on a route
  // question, Unit 9 on a drawn synthesis. Side quests stay off; Unit 8's three lend through EXAM_LENDS.
  [checkpointNodeId("u8")]: U8_EXAM_SOURCES,
  [checkpointNodeId("u9")]: U9_EXAM_SOURCES,
  // Unit 10, 5 Dec 2026 (orgo2-dec04, piece units-10-13; UNIT-10-PLAN "Unit exam sources"): the plan's chosen 20, one
  // list per stage that scripts/u10_dec04.py writes, ending on a route question. Side quests stay off; three lend through EXAM_LENDS.
  [checkpointNodeId("u10")]: U10_EXAM_SOURCES,
});

/** Every unit's pools in one table. Node ids carry their unit prefix, so keys cannot collide. */
// mergePools throws on a node or entry id written twice, so a unit collision fails at import, never silently overwrites.
const ALL_POOLS: UnitPools = mergePools(U1_POOLS, U2_POOLS, U2T_POOLS, U2E_POOLS, U3_POOLS, U4_POOLS, U5_POOLS, U6_POOLS, U6_NMR_PRODUCT_POOLS, U7_POOLS, U8_POOLS, U9_POOLS, U10_POOLS, U12_POOLS, U13_POOLS, U0_POOLS);

/**
 * What a node's Challenge adds to its own pool. Radical items may reach a quiz
 * only through Challenge, never Practice (owner prompt 2026-09-29, decision 6),
 * unless the student's syllabus covers the radical node, which then lends a
 * few to the quiz (owner 24 Oct). The side-by-side radical item,
 * u1-rad-allylic-vs-tbu, lives in u1-rank-radical and reaches u1-quiz-a this
 * way (CHANGED 4 Nov, checker: it had been moved into the quiz itself).
 */
const CHALLENGE_EXTRAS: Readonly<Record<string, readonly string[]>> = Object.freeze({
  "u1-quiz-a": ["u1-rank-radical"],
  // Unit 6: the product-from-NMR questions (content/u6/nmrProduct.ts) join the unit check's Challenge, never its exam.
  [checkpointNodeId("u6")]: [U6_NMR_PRODUCT_KEY],
});

/** One from each list in turn, so the first few problems already sample every source. */
export function interleave<T>(...lists: readonly (readonly T[])[]): readonly T[] {
  const out: T[] = [];
  const longest = Math.max(0, ...lists.map((list) => list.length));
  for (let i = 0; i < longest; i += 1) for (const list of lists) if (i < list.length) out.push(list[i]!);
  return out;
}

function examPool(nodeId: string, pools: UnitPools): readonly PoolEntry[] {
  const sources = EXAM_SOURCES[nodeId];
  if (sources === undefined) return [];
  const all = Object.values(pools).flat();
  return interleave(
    ...sources.map((source) =>
      // A chosen list plays in the order written (easier first), not the order the entries sit in their pools.
      typeof source === "string" ? (pools[source] ?? []) : source.flatMap((id) => all.filter((entry) => entry.id === id)),
    ),
  );
}

function isRunNode(nodeId: string): boolean {
  const node = pathwayNode(nodeId);
  if (node === null || (node.role !== "practice" && node.role !== "quiz")) return false;
  // u1-x2's map link is a beat now, but its lesson closes on the trainer, so it stays a lesson (see lessonTrainers.ts).
  if (lessonTrainerFor(nodeId) !== undefined) return false;
  return node.playable === undefined || node.playable.kind === "beat";
}

/** The problems a covered side quest lends this quiz: the owner's pick for a unit exam (EXAM_LENDS), else its first graded ones. */
function lentBy(sideQuest: string, nodeId: string, pools: UnitPools): readonly PoolEntry[] {
  const picked = EXAM_SOURCES[nodeId] !== undefined ? EXAM_LENDS[sideQuest] : undefined;
  if (picked === undefined) return sideQuestProblems(sideQuest, pools);
  const all = Object.values(pools).flat();
  return picked.flatMap((id) => all.filter((entry) => entry.id === id));
}

/**
 * `covered` is the side quests the student's syllabus covers (owner rule,
 * STATUS C1): each lends a few problems to its unit's checkpoint and to the
 * stage quiz after it, and the run keeps its length (syllabus/syllabusQuizzes.ts).
 * Empty, the default with no syllabus, is the pool exactly as authored.
 */
export function practicePool(nodeId: string, pools: UnitPools = ALL_POOLS, covered: ReadonlySet<string> = coveredSideQuests()): readonly PoolEntry[] {
  const own = EXAM_SOURCES[nodeId] !== undefined ? examPool(nodeId, pools) : isRunNode(nodeId) ? (pools[nodeId] ?? []) : [];
  // A lent problem the quiz already asks is not lent again.
  const asked = new Set(own.map((entry) => entry.id));
  const lent = sideQuestsFor(nodeId, covered).map((id) => lentBy(id, nodeId, pools).filter((entry) => !asked.has(entry.id)));
  return withSideQuests(own, lent, interleave);
}

/**
 * Checkpoints that play as a UNIT EXAM (run.ts: the whole set, passed on the
 * share right first time) instead of the in-a-row run. Unit 2 draft only, 2026-10-17:
 * the in-a-row rule let its 14-problem exam clear after 4 answers.
 */
// Unit 0's test out quiz plays as the whole set too, so it cannot pass on three lucky answers (2026-10-17).
// Unit 1's exam joined 2026-10-23 (content audit top-25 #2, owner delegated the call): in a row, it passed
// on its first three answers, one per stage, and never reached Diels-Alder stereo or MO.
// Unit 4's joined with its EXAM_SOURCES row (top-25 #15), so it is scored as a whole set like Unit 2's. Unit 6's likewise.
const EXAM_RUNS: ReadonlySet<string> = new Set([
  checkpointNodeId("u2"),
  checkpointNodeId("u0"),
  checkpointNodeId("u1"),
  checkpointNodeId("u4"),
  checkpointNodeId("u6"),
  checkpointNodeId("u13"),
  checkpointNodeId("u3"),
  checkpointNodeId("u5"),
  // Units 8 and 9 (5 Dec 2026, piece units-8-9): their chosen 20 are scored as a whole set too.
  checkpointNodeId("u8"),
  checkpointNodeId("u9"),
  checkpointNodeId("u10"),
]);

export function isExamRun(nodeId: string): boolean {
  return EXAM_RUNS.has(nodeId);
}

/**
 * The node whose pool an entry was written for, so an exam can report per topic. Null for an unknown id.
 * An authored MCQ a side quest with no pool lends (authoredProblems, syllabus/syllabusQuizzes.ts) reports its node.
 */
export function poolHomeOf(entryId: string, pools: UnitPools = ALL_POOLS): string | null {
  for (const [node, entries] of Object.entries(pools)) if (entries.some((entry) => entry.id === entryId)) return node;
  return mcqBeatById(entryId)?.node ?? null;
}

/**
 * One question in a lesson's own pool, by its id or, for a multiple-choice
 * question, by the question's id. Null when the pool does not hold it. The
 * Mistakes page reads this to replay a miss from a practice run.
 */
export function poolEntryOf(node: string, id: string, pools: UnitPools = ALL_POOLS): PoolEntry | null {
  return (pools[node] ?? []).find((entry) => entry.id === id || (entry.item.kind === "mcq" && entry.item.beat.id === id)) ?? null;
}

/** A run node's Challenge set: its own pool, with any Challenge-only problems taken in turn. */
export function challengePool(nodeId: string, pools: UnitPools = ALL_POOLS): readonly PoolEntry[] {
  const own = practicePool(nodeId, pools);
  if (own.length === 0) return [];
  // A side quest the syllabus covers may already be in `own` (practicePool), so it is not asked twice.
  return interleave(own, ...(CHALLENGE_EXTRAS[nodeId] ?? []).map((source) => (pools[source] ?? []).filter((entry) => !own.includes(entry))));
}

/**
 * Held-out twins written for a lesson but never played in it: the same skill on
 * a new molecule, so a test-out is not a replay of lesson screens (audit 23 Oct,
 * section 6). Unit 8 only so far. Kept out of ALL_POOLS, so no lesson, run or
 * checkpoint reaches them; tabs/pathway/testOutPool.ts is the one reader.
 */
const TEST_ONLY_POOLS: UnitPools = mergePools(U8_TEST_ONLY);

export function testOnlyPool(nodeId: string, pools: UnitPools = TEST_ONLY_POOLS): readonly PoolEntry[] {
  return pools[nodeId] ?? [];
}

/** A lesson node's pool entries, played inside its seven-slot lesson. Empty for a run node. */
export function lessonPool(nodeId: string, pools: UnitPools = ALL_POOLS): readonly PoolEntry[] {
  return isRunNode(nodeId) ? [] : (pools[nodeId] ?? []);
}

/**
 * Whether a missed problem may become a flashcard. A card's back is lifted
 * verbatim from reviewed copy (cards/Recommendation.tsx: no fallback string),
 * and every pool entry is a draft until the owner signs it off, so today the
 * answer is always no. This is the one gate to change when the pool type
 * gains a signed-off state.
 */
export function mayOfferCard(entry: PoolEntry): boolean {
  return !entry.placeholder;
}

/**
 * Whether a card id names a draft pool question. McqRunner derives a missed
 * question's card id from its beat id (mcqCardId in ../mcq/card.ts), so the
 * lesson runner asks this before it offers the card. Added 2026-10-17: until
 * then mayOfferCard had no caller outside the tests, and a missed draft
 * question was offered as a flashcard on the lesson-complete screen.
 */
const DRAFT_CARD_IDS: ReadonlySet<string> = new Set(
  Object.values(ALL_POOLS)
    .flat()
    .flatMap((entry) => (entry.item.kind === "mcq" && !mayOfferCard(entry) ? [mcqCardId(entry.item.beat.id)] : [])),
);

export function isDraftCard(cardId: string): boolean {
  return DRAFT_CARD_IDS.has(cardId);
}
