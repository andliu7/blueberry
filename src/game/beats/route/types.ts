/**
 * A route question (owner default Q12, 5 Dec 2026): an ordered list of steps, each
 * step one pick from one long vertical list of reagents, graded step by step, and
 * any route that reaches the target accepted.
 *
 * THE CLIENT DECIDES NOTHING CHEMICAL. A generator (scripts/u3_pools.py, route())
 * runs every reagent on every ring a student can reach through its RDKit model and
 * writes the whole lookup table here: what each reagent makes from each ring
 * (`moves`), how many steps each ring is from the target (`toGoal`), and every
 * accepted route (`solutions`). grade.ts only walks that table.
 */
import type { Figure } from "../../onboarding/figures";
import type { BeatId, ConceptId, MasteryLevel, NodeId } from "../types";

export interface RouteReagent {
  readonly id: string;
  /** Display text, the way the exam writes it (subscripts in the string). */
  readonly text: string;
  /** "ring" puts a new group on the ring; "change" changes a group already there. Drives the "By job" order. */
  readonly group: "ring" | "change";
}

export interface RouteState {
  readonly smiles: string;
  readonly figure: Figure;
  /** Set on the start and the target only. */
  readonly name?: string;
}

export interface RouteMove {
  /** The ring states this reagent makes. Several when a group sends the next one to more than one place (ortho and para). Empty: nothing useful happens. */
  readonly to: readonly string[];
  /** Why nothing useful happens, when `to` is empty or the step is a dead end the generator explains. */
  readonly note?: string;
  /** When the step works but no ring it makes can reach the target: the rule the next taught step breaks on that ring (or the group the target lacks), written by the generator from its own model. */
  readonly ahead?: string;
}

export interface RouteSpec {
  readonly kind: "route";
  readonly id: BeatId;
  readonly node: NodeId;
  readonly conceptIds: readonly ConceptId[];
  readonly levels: readonly MasteryLevel[];
  readonly prompt: string;
  readonly brief: string;
  /** State keys into `states`. */
  readonly start: string;
  readonly goal: string;
  /** How many steps the route takes. The student fills exactly this many, or with `open` at most this many. */
  readonly steps: number;
  /**
   * Open length (Unit 7, round 3, 10 Dec 2026): no step count is shown. The student adds steps one at a
   * time, up to `steps`, and any route in `solutions` (each `steps` long or shorter) passes.
   */
  readonly open?: boolean;
  readonly reagents: readonly RouteReagent[];
  readonly states: Readonly<Record<string, RouteState>>;
  /** Only for the rings a correct route passes through: grading stops at the first wrong step. */
  readonly moves: Readonly<Record<string, Readonly<Record<string, RouteMove>>>>;
  /** Steps from each state to the target, for every stored state that can still reach it. */
  readonly toGoal: Readonly<Record<string, number>>;
  /** Every accepted route, as reagent ids. */
  readonly solutions: readonly (readonly string[])[];
  /** The route the lesson teaches, shown on the reveal. One of `solutions`. */
  readonly intended: readonly string[];
  /** What a state is called on screen. Absent: "ring" (Unit 3). Unit 7 writes "molecule". */
  readonly noun?: string;
  /** Headings for the two reagent groups in the "By job" order. Absent: Unit 3's ring wording. */
  readonly groupLabels?: { readonly ring: string; readonly change: string };
}
