/**
 * The shape of the sandbox reaction trainer's data (design:
 * documentation/designs/sandbox-reaction-trainer.md, section 8.4).
 *
 * Every value in mechanisms/*.generated.ts comes from
 * scripts/gen_mechanisms.py with RDKit: species, lone pairs and charges from
 * sanitized structures, arrows from diffing each step's bonds and lone pairs,
 * equivalent atoms from canonical ranks, partial charges from the Pauling
 * table. Nothing chemical is typed here. Types only, so the generated file
 * imports nothing else.
 *
 * One step shape serves both screens: the player reads it as a WheelStep, and
 * mechanismQuestion.ts turns the same step into the trainer's chem-core step,
 * so the drawing and the replay can never disagree.
 */

import type { CauseId, MechanismRoute } from "@blueberry/chem-core";
import type { WheelMechanism, WheelStep } from "../cards/wheel/types";
import type { Family } from "./reactionTypes";

/** A polar bond: delta plus sits on `pos`, delta minus on `neg`. chem-core atom ids. */
export interface PolarMark {
  readonly bond: string;
  readonly pos: string;
  readonly neg: string;
}

export interface SandboxStep extends WheelStep {
  /** The one question above the canvas while this step is drawn. Absent on a fork step: the fork asks. */
  readonly prompt?: string;
  /** What the answer sheet says when this step is won and it is not the last. */
  readonly wonLine?: string;
  /** Atom id to its symmetry class on this step's start: atoms in one class grade as the same answer. */
  readonly symmetry: Readonly<Record<string, number>>;
  /** Polar bonds near the reaction on this step's start. */
  readonly polar: readonly PolarMark[];
  /** The cation's two ways out (Sn1 against E1). The step itself is the favored route. */
  readonly fork?: SandboxFork;
  /** Known wrong moves on this step (gen_mechanisms.py Mistake): the bond each would make, and the sheet's words. */
  readonly mistakes?: readonly StepMistake[];
}

/** A wrong move students are known to make, matched on the bond the arrow would make, whatever it starts from. */
export interface StepMistake {
  readonly between: readonly [string, string];
  readonly headline: string;
  readonly what: string;
  readonly why: string;
  readonly lookAt: string;
  /** On a ring that already holds a group: which place was attacked ("ortho"), so "Why this position?" opens on it. */
  readonly place?: string;
}

export interface SandboxFork {
  readonly prompt: string;
  readonly conditions: string;
  readonly routes: readonly SandboxRoute[];
}

export interface SandboxRoute {
  readonly id: string;
  readonly label: string;
  readonly route: MechanismRoute;
  readonly favored: boolean;
  readonly cause?: CauseId;
  readonly why: string;
  /** The route's first step, from the same intermediate as the fork step. */
  readonly step: SandboxStep;
}

/** The product as a 3-D model (RDKit ETKDGv3 then MMFF, centred, every H included), for a reaction outside the reaction table. */
export interface Product3D {
  readonly smiles: string;
  readonly atoms: readonly { readonly el: string; readonly x: number; readonly y: number; readonly z: number }[];
  readonly bonds: readonly { readonly a: number; readonly b: number; readonly order: 1 | 1.5 | 2 | 3 }[];
}

export interface SandboxMechanism {
  /** The route segment: #/app/sandbox/mechanism/<id>. */
  readonly id: string;
  /** The name chip: "Sₙ1". */
  readonly name: string;
  readonly longName: string;
  /** The four free families of unit 0 group the list; later units carry the reaction's own family word. */
  readonly family: string;
  /** The course unit the reaction belongs to (0 is Orgo I carried over). The list groups by it. */
  readonly unit: number;
  readonly title: string;
  readonly brief: string;
  /** How a chemist writes the reagent, over the arrow: "NaOH". */
  readonly reagentLabel: string;
  /** Conditions under the arrow, or "" when there are none to state. */
  readonly conditions: string;
  readonly successLine: string;
  /** The row in the sandbox reaction table that the 3-D product comes from. Absent for a reaction outside that table. */
  readonly productRef?: { readonly pair: string; readonly family: Family };
  /** Outside the reaction table: the reaction catalogue row the product was checked against, and the product's 3-D model. */
  readonly catalogue?: string;
  readonly product3d?: Product3D;
  readonly pathwayNodes: readonly string[];
  readonly sourceRef: string;
  readonly review: "standard" | "chemist_checked";
  /** The favored path, in order. */
  readonly steps: readonly SandboxStep[];
  /** Resonance forms of the starting molecule, shown before step 1, and their one line (cards/wheel/types.ts). */
  readonly startForms?: WheelMechanism["startForms"];
  readonly startCaption?: string;
}
