/**
 * The guide review page's data and rules (dev only, #/signoff/guides).
 *
 * The owner, 25 Dec 2026: "make sure all of the guides are complete. I'd like
 * to review them in one go." The page draws every unit's guidebook, and each
 * lesson has a "Reviewed" tick and a "Change this" note. Both are kept in
 * documentation/guide-review.json, the way the Unit 1 sign-off page keeps its
 * verdicts (signoff.ts), so the next agent reads them from disk.
 *
 * This only RECORDS what he says. It never edits a guide or clears its draft
 * mark; that is a separate step he asks for by name.
 */
import { hrefForLesson, hrefForTab } from "../app/routes";
import { STORY_UNIT } from "../content/u0/story";
import { economyKindFor, PATHWAY_UNITS, type PathwayUnit, type PlayableLink } from "../demo/pathwayMap";
import type { LessonDoor } from "../guide/types";
import { unitSections } from "../tabs/pathway/testOuts";
import { roadOf } from "../tabs/pathway/unitShape";
import type { ReviewStore } from "./signoff";

export interface GuideNote {
  readonly reviewed: boolean;
  /** What to change, in the owner's words. Empty when there is nothing. */
  readonly note: string;
  /** ISO time of the last change to this row. */
  readonly at: string;
}

/** The file's whole shape: { lessonId: { reviewed, note, at } }. */
export type GuideNotes = Readonly<Record<string, GuideNote>>;

export const GUIDE_REVIEW_FILE = "documentation/guide-review.json";

/** Reads the table from untrusted JSON. A malformed row is dropped, so one bad hand edit costs one row. */
export function parseNotes(raw: unknown): GuideNotes {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return {};
  const out: Record<string, GuideNote> = {};
  for (const [id, row] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof row !== "object" || row === null) continue;
    const { reviewed, note, at } = row as Record<string, unknown>;
    out[id] = { reviewed: reviewed === true, note: typeof note === "string" ? note : "", at: typeof at === "string" ? at : "" };
  }
  return out;
}

export const GUIDE_REVIEW_STORE: ReviewStore<GuideNotes> = {
  endpoint: "/__guide-review",
  storageKey: "blueberry.guide-review",
  parse: parseNotes,
};

/** Sets one lesson's row. A row with no tick and no words is taken out, so the file holds only what he did. */
export function setNote(notes: GuideNotes, id: string, row: GuideNote): GuideNotes {
  const next = { ...notes };
  if (!row.reviewed && row.note.trim() === "") delete next[id];
  else next[id] = row;
  return next;
}

/** Every unit in course order, Unit 0 first. */
export const REVIEW_UNITS: readonly PathwayUnit[] = [STORY_UNIT, ...PATHWAY_UNITS];

function hrefFor(link: PlayableLink): string {
  if (link.kind === "beat") return hrefForLesson(link.id);
  const param = link.kind === "resonance" ? "hunt" : link.kind;
  return `${hrefForTab("trainer")}?${param}=${encodeURIComponent(link.id)}`;
}

/**
 * Every lesson's door, all open, in the shape the pathway hands a guide
 * (PathwayTab openUnitGuide): real titles, real side quest tags and the map's
 * own section numbers, so the headings read as they do for a student.
 */
export function reviewDoors(unit: PathwayUnit): ReadonlyMap<string, LessonDoor> {
  const sectionOf = new Map<string, number>();
  for (const section of unitSections(unit)) for (const id of section.lights) sectionOf.set(id, section.number);
  for (const stop of roadOf(unit)) {
    const number = sectionOf.get(stop.node.id);
    if (number !== undefined) for (const side of stop.sides) sectionOf.set(side.id, number);
  }
  const doors = new Map<string, LessonDoor>();
  for (const node of unit.nodes) {
    if (node.playable === undefined) continue;
    const section = sectionOf.get(node.id);
    doors.set(node.id, {
      title: node.title,
      state: "open",
      gate: { id: node.id, kind: economyKindFor(node.kind, node.playable), title: node.title, href: hrefFor(node.playable) },
      note: null,
      sideQuest: node.kind === "branch",
      ...(section === undefined ? {} : { section }),
    });
  }
  return doors;
}

/** The plain-text hand-off for Claude: every note with its lesson, then how far the review got. */
export function notesText(notes: GuideNotes, lessons: readonly { readonly id: string; readonly title: string }[], today: string): string {
  const asked = lessons.filter((lesson) => (notes[lesson.id]?.note.trim() ?? "") !== "");
  const done = lessons.filter((lesson) => notes[lesson.id]?.reviewed === true).length;
  return [
    `Guide review, ${today}. ${done} of ${lessons.length} lessons reviewed, ${asked.length} to change.`,
    `Notes file: ${GUIDE_REVIEW_FILE}`,
    "",
    `CHANGE THIS (${asked.length})`,
    ...(asked.length === 0 ? ["None."] : asked.map((lesson) => `- ${lesson.id} (${lesson.title}): ${notes[lesson.id]!.note.trim().replace(/\s*\n\s*/g, " / ")}`)),
  ].join("\n");
}
