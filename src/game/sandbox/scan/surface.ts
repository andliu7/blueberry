/**
 * The board a molecule is built or fixed on, behind one small interface.
 *
 * ScanMode knows nothing about how a molecule gets drawn. It mounts
 * ScanSurface, waits for onReady, and asks the reader for SMILES when the
 * student presses "Use this molecule".
 *
 * Today the surface is the lesson's own drawing board (Ketcher, through
 * beats/draw/DrawEditor). TO SWAP IN THE SKETCH PAD (sandbox/sketch/): write
 * a SketchSurface.tsx beside BoardSurface.tsx that default-exports a component
 * taking MoleculeSurfaceProps (its toSmiles() is the reader), and change the
 * one import() below. Nothing else in this folder names a board.
 */
import { lazy, type ComponentType } from "react";

export interface MoleculeReader {
  /** The board as SMILES. "" when nothing is drawn, null when something is drawn but cannot be read. */
  readonly smiles: () => Promise<string | null>;
}

export interface MoleculeSurfaceProps {
  /** A molecule to put on the board first (the one being fixed), as SMILES. */
  readonly start?: string;
  /** Called once, when the board can be drawn on and read. */
  readonly onReady: (reader: MoleculeReader) => void;
}

export type MoleculeSurface = ComponentType<MoleculeSurfaceProps>;

/** Lazy on purpose: the board is Ketcher, about 7MB over the wire, and loads only when a molecule is added or fixed. */
export const ScanSurface = lazy(() => import("./BoardSurface"));

/** How long "Use this molecule" waits for a board before saying it could not read the drawing. */
export const READ_TIMEOUT_MS = 6000;

/** A board's answer, or null if it has not come within the limit or the read failed. */
export function readWithin<T>(reading: Promise<T | null>, ms: number): Promise<T | null> {
  return Promise.race([reading.catch(() => null), new Promise<null>((done) => globalThis.setTimeout(() => done(null), ms))]);
}
