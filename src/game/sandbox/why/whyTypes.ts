/**
 * The shape of the "Why this position?" data (scripts/mech_eas_sub.py writes
 * it with RDKit; nothing chemical is typed here). One entry per reaction of a
 * ring that already holds a group.
 */
import type { GenSpecies, WheelStep } from "../../cards/wheel/types";

export type WhySite = "ortho" | "para" | "meta";

/** One way of drawing the ring's ion after an attack. */
export interface WhyForm {
  readonly species: GenSpecies;
  /** The atom that carries the plus. */
  readonly plus: string;
  /** Every C and O has eight electrons. */
  readonly octets: boolean;
  /** The form that decides: for C=O the one with its plus beside the C=O, for OCH3 the one with every octet full. */
  readonly decides: boolean;
}

export interface WhySiteRow {
  readonly id: WhySite;
  /** The attack, then the plus moving through its forms. */
  readonly steps: readonly WheelStep[];
  readonly forms: readonly WhyForm[];
  /** What this attack's forms add up to, in one or two lines. */
  readonly line: string;
}

/** A product drawn to scale on its ring's plane, 1 unit = 1.39 angstroms, with the room its group and halogen take. */
export interface WhyCrowd {
  readonly site: WhySite;
  readonly species: GenSpecies;
  readonly space: readonly { readonly atom: string; readonly r: number }[];
  /** The halogen and the nearest atom of the group, in angstroms: how far apart, and how far apart they would just touch. */
  readonly gap: { readonly a: string; readonly b: string; readonly near: string; readonly apart: number; readonly touch: number };
}

export interface WhyReaction {
  /** The sandbox mechanism's id. */
  readonly id: string;
  /** The step (from 0) where the ring is attacked. */
  readonly attack: number;
  readonly group: string;
  readonly halogen: string;
  /** The group is a C=O, which pulls electrons out of the ring. Otherwise its O gives them. */
  readonly acyl: boolean;
  /** The ring carbon that holds the group: the one to watch. */
  readonly watch: string;
  /** The C=O's partial charges. */
  readonly delta?: { readonly pos: string; readonly neg: string };
  /** Ring atom id to its place from the group. */
  readonly places: Readonly<Record<string, string>>;
  readonly ground: { readonly steps: readonly WheelStep[]; readonly line: string };
  readonly sites: readonly WhySiteRow[];
  readonly rule: string;
  readonly crowd: readonly WhyCrowd[];
  readonly crowdLine: string;
}
