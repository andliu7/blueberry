/**
 * The sketch pad's data shapes and every threshold it uses.
 *
 * Where you see it: Sandbox, "Draw" (#/app/sandbox/sketch).
 * Design: documentation/designs/sketch-recognition.md.
 * Stored in: nothing. Tests: src/game/test/sketch*.test.ts.
 */

/** A point on the pad, in screen pixels. `t` is milliseconds, when the device gave one. */
export interface Pt {
  readonly x: number;
  readonly y: number;
  readonly t?: number;
}

/** One pen-down to pen-up line, exactly as it was drawn. */
export interface RawStroke {
  readonly id: number;
  readonly points: readonly Pt[];
}

export type Element = "C" | "N" | "O" | "S" | "F" | "Cl" | "Br" | "I" | "H";
export const ELEMENTS: readonly Element[] = ["C", "N", "O", "S", "F", "Cl", "Br", "I", "H"];

export interface SkAtom {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly el: Element;
  readonly charge: number;
  /** Lone-pair electrons the student drew as dots on this atom. */
  readonly dots: number;
}

export type BondStereo = "none" | "wedge" | "dash";

export interface SkBond {
  readonly id: number;
  /** For a wedge or a dash, `a` is the narrow end. */
  readonly a: number;
  readonly b: number;
  readonly order: 1 | 2 | 3;
  readonly stereo: BondStereo;
}

/** What one end of a curved arrow sits on. */
export interface ArrowEnd {
  readonly kind: "atom" | "bond";
  readonly id: number;
}

/** A curved arrow: start, end and the bend point of a quadratic curve. */
export interface SkArrow {
  readonly id: number;
  readonly from: Pt;
  readonly to: Pt;
  readonly ctrl: Pt;
  /** The atom or bond the arrow starts on, when it was drawn from one. */
  readonly fromAt?: ArrowEnd;
  /** The atom or bond the arrow points at, when it reaches one. */
  readonly toAt?: ArrowEnd;
}

/** The clean drawing. */
export interface Sketch {
  readonly atoms: readonly SkAtom[];
  readonly bonds: readonly SkBond[];
  readonly arrows: readonly SkArrow[];
  readonly nextId: number;
}

export const EMPTY_SKETCH: Sketch = { atoms: [], bonds: [], arrows: [], nextId: 1 };

/** Every threshold, in units of one bond length unless it says otherwise. */
export interface Rules {
  /** One bond length, in pixels. */
  readonly bond: number;
  /** How close a stroke end must come to an atom to join it. */
  readonly snap: number;
  /** The same, for an atom that shows a letter (the letter takes room). */
  readonly snapLabel: number;
  /** Angles snap to this step, in degrees. */
  readonly angleStep: number;
  /** A stroke shorter than this is a tap or a dot. */
  readonly dot: number;
  /** A stroke whose box is no bigger than this may be part of a letter. */
  readonly small: number;
  /** The biggest letter the pad reads, written with a finger. Strokes between `small` and this are held as possible letters. */
  readonly letterMax: number;
  /** A straight stroke at least this long is a bond at once, never a letter part. */
  readonly sureBond: number;
  /** How far a point may sit off a straightened piece before it earns a corner. */
  readonly corner: number;
  /** Bow (height over chord) under this is straight. */
  readonly bowLine: number;
  /** A bow lower than this, in bond lengths, is a hand's wobble however short the stroke. */
  readonly bowFloor: number;
  /** Bow over this is an arrow. Between the two the pad asks. */
  readonly bowArrow: number;
  /** A stroke whose ends are this close, compared with its length, is closed. */
  readonly closed: number;
  /** Letter strokes drawn within this many milliseconds are read together. */
  readonly glyphPauseMs: number;
  /** A letter this close to an atom relabels it. */
  readonly glyphReach: number;
  /** A charge or a dot this close to an atom belongs to it. */
  readonly markReach: number;
}

export const RULES: Rules = {
  bond: 56,
  snap: 0.34,
  snapLabel: 0.46,
  angleStep: 30,
  dot: 0.14,
  small: 0.8,
  letterMax: 1.25,
  sureBond: 0.8,
  corner: 0.16,
  bowLine: 0.075,
  bowFloor: 0.065,
  bowArrow: 0.19,
  closed: 0.22,
  glyphPauseMs: 700,
  glyphReach: 0.6,
  markReach: 1.05,
};
