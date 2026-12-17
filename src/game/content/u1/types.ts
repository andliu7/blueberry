/**
 * The shape of a Unit 1 problem pool. Pools are data only: each item is an
 * existing beat type, unchanged, so the lesson runner and the practice run
 * engine render them with the views that already exist.
 *
 * Every item is a draft until the owner signs it off, which is why
 * `placeholder` is a literal `true` and not a boolean: nothing in this folder
 * can claim to be authored copy by flipping a flag in a pool file.
 */
import type { McqBeat } from "../../beats/types";
import type { SortContent } from "../../beats/sort/ladders";
import type { MatchBoardSpec } from "../../beats/match/spec";
import type { DrawBeat } from "../../beats/draw/types";
import type { KeqTypedSpec } from "../../energy/keqTypedSpec";
import type { NmrProductQuestion } from "../../tabs/spectra/spectraTypes";
import type { RouteSpec } from "../../beats/route/types";

export type PoolItem =
  | { readonly kind: "mcq"; readonly beat: McqBeat }
  | { readonly kind: "sort"; readonly content: SortContent }
  | { readonly kind: "match"; readonly board: MatchBoardSpec }
  /** Draw the structure in the editor (beats/draw). Added 2026-10-17, U1-P3. */
  | { readonly kind: "draw"; readonly beat: DrawBeat }
  /**
   * Reaction given, product picked from its derived 1H NMR (tabs/spectra/NmrProductQuestion).
   * Added 2026-10-29 (nmr-ir-toolbar round 2). Never shown with the NMR tool open.
   */
  | { readonly kind: "nmrProduct"; readonly question: NmrProductQuestion }
  /**
   * A typed pKa-to-Keq step (energy/KeqTypedQuestion). The student works the arithmetic on their OWN
   * calculator and types the exponent, then Keq as a number times a power of ten. No option tiles.
   * Added 2026-10-29 (energy-keq round 4).
   */
  | { readonly kind: "keqTyped"; readonly question: KeqTypedSpec }
  /**
   * A route question (beats/route): an ordered list of steps, each picked from one long vertical list of
   * reagents, graded step by step against a generator-written table, any accepted route passing.
   * Added 5 Dec 2026 (owner default Q12, orgo2-dec04 units-2-3).
   */
  | { readonly kind: "route"; readonly spec: RouteSpec };

export interface PoolEntry {
  /** Stable id, unique across the unit. Stored progress and requeues key on it. */
  readonly id: string;
  readonly item: PoolItem;
  /** Shown after a miss and used to offer a flashcard. No entry ships without one. */
  readonly explanation: string;
  /** The conditions the answer depends on (temperature, solvent, equivalents), stated, never implied. */
  readonly conditions?: string;
  /** How the chemistry was checked: the RDKit script and the OpenStax/LibreTexts page read to verify it. */
  readonly provenance: string;
  readonly placeholder: true;
}

/** Pools keyed by pathway node id (u1-rank-cation, u1-da-predict, ...). */
export type UnitPools = Readonly<Record<string, readonly PoolEntry[]>>;
