/**
 * What a unit's guidebook owes the path: which lessons it must have, and which
 * it is missing. One rule, read by the coverage test (test/guideCoverage.test.ts)
 * and by the owner's review page (signoff/GuideReviewPage.tsx), so the count on
 * the page is the count the test holds. Pure data, no React.
 */
import type { PathwayNode, PathwayUnit } from "../demo/pathwayMap";
import { splitSections } from "../tabs/pathway/pathwaySections";
import { roadOf } from "../tabs/pathway/unitShape";
import type { GuideStage, LessonDoor, UnitGuide } from "./types";

/**
 * The lessons a guide must have a section for: everything a student can play
 * that is not a checkpoint. Unit 0's scenes are left out, because each chapter
 * is a scene and a lesson about the same thing, and the guide writes one
 * section for the pair.
 */
export function guideLessonsOwed(unit: PathwayUnit): readonly PathwayNode[] {
  return unit.nodes.filter(
    (node) => node.playable !== undefined && node.role !== "quiz" && !node.mentionOnly && !(unit.id === "u0" && node.role === "video"),
  );
}

/** Lessons with no section and checkpoints no stage links, by id. Everything owed, when there is no guide. */
export function missingFromGuide(unit: PathwayUnit, guide: UnitGuide | null): readonly string[] {
  const has = new Set((guide?.stages ?? []).flatMap((stage) => [...stage.lessons.map((lesson) => lesson.node), ...(stage.checkpoint === null ? [] : [stage.checkpoint])]));
  const quizzes = unit.nodes.filter((node) => node.role === "quiz" && node.playable !== undefined);
  return [...guideLessonsOwed(unit), ...quizzes].map((node) => node.id).filter((id) => !has.has(id));
}

/** Every node in the order the path draws it: each main-line stop, then the side quests beside it. */
export function roadOrder(unit: PathwayUnit): readonly string[] {
  return roadOf(unit).flatMap((stop) => [stop.node.id, ...stop.sides.map((side) => side.id)]);
}

/** Lessons the map shows that nobody can play yet, so the guide's page can say so instead of looking short by mistake. */
export function stillToWrite(unit: PathwayUnit): readonly PathwayNode[] {
  return unit.nodes.filter((node) => node.playable === undefined && !node.mentionOnly);
}

/** The most words an intro and a key idea may have (documentation/GUIDEBOOK-STYLE.md). Short, or the review sheet stops fitting a screen. */
export const INTRO_WORDS = 45;
export const KEY_IDEA_WORDS = 30;

const words = (text: string) => text.split(/\s+/).filter((word) => word !== "").length;
/** Sentence ends: a full stop, ! or ? before a space or the end. */
const sentences = (text: string) => text.match(/[.!?](?=\s|$)/g)?.length ?? 0;

/**
 * Everything that stops a guide being complete, in plain words, or an empty
 * list. The one rule behind the coverage test and the review page. What a
 * guide says is checked elsewhere (test/guideSuite.ts holds every line to a
 * question's own words, and every drawing to RDKit).
 */
export function guideProblems(unit: PathwayUnit, guide: UnitGuide | null): readonly string[] {
  if (guide === null) return ["no guide page at all"];
  const out: string[] = missingFromGuide(unit, guide).map((id) => `${id}: no section`);
  if (sentences(guide.intro) !== 2) out.push(`intro: ${sentences(guide.intro)} sentences, not 2`);
  if (words(guide.intro) > INTRO_WORDS) out.push(`intro: ${words(guide.intro)} words, over ${INTRO_WORDS}`);
  if (guide.stages.length === 0 && !guide.intro.includes("being written")) out.push("intro: no stages, and it does not say the unit is being written");
  for (const stage of guide.stages) {
    if (stage.mistakes.length < 3) out.push(`stage ${stage.id}: ${stage.mistakes.length} common mistakes, fewer than 3`);
    for (const item of stage.mistakes) if (item.fix.trim() === "") out.push(`stage ${stage.id}: no fix for "${item.mistake}"`);
    for (const lesson of stage.lessons) {
      const key = lesson.ideas[0];
      if (lesson.ideas.length < 2) out.push(`${lesson.node}: fewer than 2 ideas`);
      if (key === undefined || key.mark === undefined || !key.text.includes(key.mark)) out.push(`${lesson.node}: the key idea has no words marked to remember`);
      if (key !== undefined && words(key.text) > KEY_IDEA_WORDS) out.push(`${lesson.node}: key idea is ${words(key.text)} words, over ${KEY_IDEA_WORDS}`);
      if ((guide.examples[lesson.node]?.panels.length ?? 0) === 0) out.push(`${lesson.node}: no drawing`);
    }
  }
  return out;
}

/**
 * The flashcard decks that cover a stage, as cards/sections/sectionRoute.ts
 * keys: the map section of each main-line lesson, or "side" for a stage of
 * side quests. Empty when the path gave no section numbers.
 *
 * Unit 0 is not a pathway unit: its decks are its lessons cut into parts
 * (cards/sections/sectionDecks.ts), so the same cut is made here.
 */
export function deckKeysFor(guide: UnitGuide, stage: GuideStage, doors: ReadonlyMap<string, LessonDoor>): readonly string[] {
  if (guide.unitId === "u0") {
    const stops = guide.stages.flatMap((entry) => entry.lessons).map(({ node }) => ({ id: node, title: node, checkpoint: false, item: node }));
    const mine = new Set(stage.lessons.map((lesson) => lesson.node));
    return splitSections(stops).filter((part) => part.stops.some((stop) => mine.has(stop.id))).map((part) => String(part.number));
  }
  if (stage.optional) return ["side"];
  const numbers = stage.lessons.flatMap((lesson) => {
    const door = doors.get(lesson.node);
    return door === undefined || door.sideQuest || door.section === undefined ? [] : [door.section];
  });
  return [...new Set(numbers)].sort((a, b) => a - b).map(String);
}
