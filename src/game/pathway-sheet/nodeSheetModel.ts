/**
 * The node sheet's model: everything the sheet SAYS, derived once, with no DOM.
 *
 * WHY A MODEL FILE. The house rule (vitest.config.ts) is that React components
 * are judged by the human gate and the blind critic, while the decisions that
 * can be wrong in a testable way live in pure functions. Which card is
 * pressable, what the disabled copy says, and how many pips are filled are all
 * decisions of that kind, so they are derived here and the component only
 * draws the result. The correspondence is chargeGateModel.ts one door earlier:
 * that sheet prices the entry, this one describes the room.
 *
 * WHAT THIS SHEET IS (owner, 28 Dec 2026). An open lesson that is not
 * finished has no sheet: one tap goes in (opensAtOnce below). The sheet is for
 * the three stops with something to say first: a FINISHED lesson offers
 * Review, its Challenge and its reaction; a LOCKED one says what opens it; the
 * unit CHECKPOINT states what passing it does. Nothing on it counts steps or
 * minutes, and the Challenge is not mentioned anywhere until the lesson is
 * finished.
 *
 * PROGRESS IS SERVER STATE. The caller hands in a state already derived by
 * pathwayState.ts from the journal; this file never decides whether a node is
 * unlocked, it only words what the given state means. Same discipline as the
 * rest of the client: render the unlock, never rule on it.
 */

import { plural } from "@/lib/helpers";
import { WATCH_INDEX } from "./watchIndex.generated";

/** The same vocabulary the pathway derives; see MapNodeState in pathwayState.ts. */
export type SheetNodeState = "done" | "current" | "open" | "review" | "locked";

/** The same kinds the map data carries; see NodeKind in demo/pathwayMap.ts. */
export type SheetNodeKind = "spine" | "branch" | "gate" | "boss";

/**
 * The node the sheet is standing on. The integrator builds one of these from
 * a PathwayNode plus its derived MapNodeStatus; the sheet depends on neither
 * type so it can also be opened from the generic course track.
 */
export interface SheetNode {
  /** The id the journal will carry when the student starts or clears it. */
  readonly id: string;
  readonly kind: SheetNodeKind;
  readonly state: SheetNodeState;
  readonly title: string;
  /** The authored one-liner from the map. Read aloud and shown small. */
  readonly blurb: string;
  /**
   * Where Practice goes, or null for a node still in the authoring queue.
   * Null is an authoring statement, never a progress one, exactly as
   * pathwayState.ts's `queued` flag insists.
   */
  readonly practiceHref: string | null;
  /**
   * Why a LOCKED node is shut, when the reason is not the unit gate. Absent
   * means the default, "Opens when the unit before it is done", which is the
   * reason for every lesson. A unit's checkpoint is the one node locked inside
   * an open unit (it waits for that unit's own lessons, pathwayState.ts), and
   * telling a student to finish the unit before it would send them backwards.
   */
  readonly lockedNote?: string;
  /**
   * True when this node has NO Challenge run: its lesson has a step that
   * cannot report a miss (a mechanism on the trainer engine), or it is not a
   * map lesson at all. Absent means it has one; see challengeable() in
   * beats/template.ts for the rule and PathwayTab's sheetNodeFor for where
   * the map's nodes get it.
   */
  readonly noChallenge?: boolean;
  /**
   * True once the lesson is gold, false while it can still turn gold, absent
   * on a stop that never does (tabs/pathway/gold.ts decides).
   */
  readonly gold?: boolean;
  /**
   * True on a side quest the student's syllabus covers (STATUS C1), set by
   * PathwayTab from the plan. Absent everywhere else, and always absent with
   * no syllabus, so this file never imports the syllabus store.
   */
  readonly onSyllabus?: boolean;
  /**
   * Present on a unit CHECKPOINT only: what passing it does, derived by the
   * caller from the map (unitOpenedAfter in tabs/pathway/pathwayState.ts)
   * and the measured count (CHECKPOINT_QUESTIONS). `opens` is the unit it
   * opens, null past the last unit with content; `skipped` names the empty
   * units the track walks through on the way; `questions` is null when
   * nothing is authored.
   */
  readonly checkpoint?: {
    readonly opens: string | null;
    readonly skipped: readonly string[];
    readonly questions: number | null;
  };
}

/**
 * Draft-copy marker for the guidebook surface. docs/DESIGN-GOALS.md: copy is
 * PLACEHOLDER marked for the human gate; layout and components are the
 * deliverable. The mark is a constant so the page, the tests and the human
 * gate reviewer all point at one string. No em dash, per CLAUDE.md.
 */
export const HUMAN_GATE_MARK = "Draft copy, headed to the human gate";

export interface CardReadout {
  readonly enabled: boolean;
  /** Why it cannot be started, as a plain sentence, or an empty string when it can. */
  readonly note: string;
}

export interface NodeSheetModel {
  readonly node: SheetNode;
  /**
   * The first card's heading. "Practice" for a lesson; a checkpoint states
   * its stakes instead, "Pass to open Unit 3", because passing it is what
   * opens the next unit (owner, 2026-10-01) and "Practice" said none of that
   * (g11 critic).
   */
  readonly practiceTitle: string;
  /** One line under that heading, or null: a checkpoint's count and route, or a side quest's "Optional". */
  readonly practiceDetail: string | null;
  /** "Reaction lesson", "Side quest", ... The small line under the title. */
  readonly kindLabel: string;
  /** True on done and review: the student has cleared this node before. */
  readonly cleared: boolean;
  readonly practice: CardReadout;
  /** The Challenge key is drawn only on a finished lesson that has a Challenge run. */
  readonly offersChallenge: boolean;
  /** One line on a finished lesson: how it turns gold, or that it is gold. Null where gold is not on offer. */
  readonly goldLine: string | null;
  /**
   * The finished lesson's reaction, or null when it has none or is not finished: before that the reaction is met
   * inside the lesson. `push` is the sandbox mechanism whose arrows the student can draw again, or null when the
   * sandbox does not have it.
   */
  readonly watch: { readonly push: string | null } | null;
  /** The dialog's accessible name. */
  readonly label: string;
}

const KIND_LABEL: Record<SheetNodeKind, string> = {
  spine: "Reaction lesson",
  // "Optional" in the words, not only in the lane: the sheet is where a side
  // quest is opened, and it never said so (g11 critic).
  branch: "Optional side quest",
  gate: "Checkpoint",
  boss: "Boss challenge",
};

/**
 * ONE TAP INTO A LESSON. True when a press on the node goes straight in: it is
 * written, it is open, and it is not finished. The unit checkpoint is the one
 * open stop that still shows its sheet, because passing it is what opens the
 * next unit and the student should know that before starting.
 */
export function opensAtOnce(node: SheetNode): boolean {
  if (node.practiceHref === null || (node.state !== "current" && node.state !== "open")) return false;
  return !(node.kind === "gate" && node.checkpoint !== undefined);
}

export function nodeSheetModel(node: SheetNode): NodeSheetModel {
  const queued = node.practiceHref === null;
  const locked = node.state === "locked";
  const cleared = node.state === "done" || node.state === "review";

  const practiceEnabled = !queued && !locked;
  // Order matters: a locked node that is ALSO unauthored is described as
  // queued, because "clear the unit before it" would promise content that
  // does not exist yet. pathwayState.ts records the same distinction.
  const practiceNote = practiceEnabled
    ? ""
    : queued
      ? "Not written yet."
      : (node.lockedNote ?? "Opens when the unit before it is done.");

  const reaction = WATCH_INDEX[node.id];
  const offersChallenge = practiceEnabled && cleared && node.noChallenge !== true;
  const stakes = node.checkpoint === undefined ? null : checkpointStakes(node.checkpoint);

  return {
    node,
    practiceTitle: stakes === null ? "Practice" : stakes.title,
    // A side quest says it is optional ON the sheet, not only in its
    // accessible name (g11 critic). "Not on the checkpoint" is checkpointPlan's
    // own rule (beats/template.ts skips branches), so it is a true statement.
    // A side quest the student's syllabus covers is on the checkpoint, its
    // section test and its unit exam (STATUS C1), and says exactly that: the
    // stage quizzes and the review concept check are hand-set and do not take it.
    practiceDetail:
      stakes !== null
        ? stakes.detail
        : node.kind === "branch"
          ? node.onSyllabus === true
            ? "On your syllabus, so it counts on the unit checkpoint, its section test and the unit exam."
            : "Optional side quest. It is not on the unit checkpoint."
          : null,
    kindLabel: KIND_LABEL[node.kind],
    cleared,
    practice: { enabled: practiceEnabled, note: practiceNote },
    offersChallenge,
    goldLine: goldLine(node, cleared, offersChallenge),
    watch: reaction === undefined || !cleared ? null : { push: reaction.push ?? null },
    label: `${node.title}. ${KIND_LABEL[node.kind]}.`,
  };
}

/** How a finished lesson turns gold. The two ways are the owner's (28 Dec 2026); gold.ts reads them off the journal. */
function goldLine(node: SheetNode, cleared: boolean, challenge: boolean): string | null {
  if (!cleared || node.gold === undefined) return null;
  if (node.gold) return "This lesson is gold.";
  return challenge ? "Win the Challenge to turn this lesson gold. One miss ends it." : "Review it with no mistakes and no hints to turn it gold.";
}

/**
 * A checkpoint's stakes in words. Every number and name arrives from the
 * caller's data; this only says it. The route sentence is there because the
 * unit a pass opens is not always the next one by number: Unit 2 has nothing
 * written, so Unit 1's checkpoint opens Unit 3.
 */
function checkpointStakes(checkpoint: NonNullable<SheetNode["checkpoint"]>): { readonly title: string; readonly detail: string | null } {
  const title = checkpoint.opens === null ? "Pass to finish the course" : `Pass to open ${checkpoint.opens}`;
  const parts: string[] = [];
  if (checkpoint.questions !== null) {
    parts.push(`${plural(checkpoint.questions, "question", "questions")} from this unit's lessons.`);
  }
  if (checkpoint.opens !== null && checkpoint.skipped.length > 0) {
    const names = checkpoint.skipped.length === 1 ? checkpoint.skipped[0]! : `${checkpoint.skipped.slice(0, -1).join(", ")} and ${checkpoint.skipped[checkpoint.skipped.length - 1]!}`;
    parts.push(`${names} ${checkpoint.skipped.length === 1 ? "has" : "have"} nothing written yet, so this opens ${checkpoint.opens}.`);
  }
  return { title, detail: parts.length === 0 ? null : parts.join(" ") };
}
