/**
 * The draw surface, behind one small interface.
 *
 * The question (NameDrawQuestion.tsx) knows nothing about how a molecule gets
 * drawn. It mounts whatever component is exported here as NameDrawSurface,
 * waits for onReady, and asks the reader for an InChI when the student
 * presses Check.
 *
 * TO SWAP IN THE SKETCH SURFACE (src/game/sandbox/sketch/): write a
 * SketchSurface.tsx next to KetcherSurface.tsx that default-exports a
 * component taking DrawSurfaceProps, and change the one import() below.
 * Nothing else in this folder names Ketcher.
 */
import { lazy, type ComponentType } from "react";

export interface DrawSurfaceReader {
  /** Standard InChI of the board. "" when nothing is drawn, null when something is drawn but cannot be read. */
  readonly inchi: () => Promise<string | null>;
  /** Wipe the board for the next name and put the single-bond tool back in hand. */
  readonly clear: () => void;
  /** The board as an image URL, for "Yours" beside the answer. Optional: a surface that cannot picture itself leaves it out. */
  readonly picture?: () => Promise<string | null>;
}

export interface DrawSurfaceProps {
  /** Called once, when the board is ready to draw on and to be read. */
  readonly onReady: (reader: DrawSurfaceReader) => void;
  /** Called whenever the student changes the board, so Check knows there is something to read. */
  readonly onEdit: () => void;
  /** True once the answer is settled: the board and its keys stop taking presses. */
  readonly locked?: boolean;
  /**
   * How many px at the bottom of the board a verdict tray covers right now.
   * A surface keeps the drawing in the part above it. Optional: 0 when no tray is up.
   */
  readonly coveredBelow?: number;
}

export type DrawSurface = ComponentType<DrawSurfaceProps>;

/** Lazy on purpose: Ketcher is about 19MB and must only download when a draw question is on screen. */
export const NameDrawSurface = lazy(() => import("./KetcherSurface"));

/**
 * Start downloading the board before it is asked for, so the first question
 * is drawable sooner. Call it from a page that leads here (the Naming page
 * does). It waits for the browser to be idle, and does nothing for a student
 * who has asked the browser to save data or is on a slow connection: the
 * board is about 7MB over the wire.
 */
export function prefetchNameDrawBoard(): void {
  if (typeof window === "undefined") return;
  const link = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  if (link?.saveData === true || link?.effectiveType === "2g" || link?.effectiveType === "slow-2g") return;
  const fetchIt = () => void import("./KetcherSurface").catch(() => undefined);
  const idle = (window as Window & { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number }).requestIdleCallback;
  if (idle === undefined) window.setTimeout(fetchIt, 1500);
  else idle(fetchIt, { timeout: 4000 });
}

/** How long Check waits for a board before saying it could not read the drawing. */
export const READ_TIMEOUT_MS = 5000;

/**
 * A board's answer, or null if it has not come within the limit or the read
 * failed. Every read the question makes goes through this, so whatever a
 * surface does, Check comes back.
 */
export function readWithin<T>(reading: Promise<T | null>, ms: number): Promise<T | null> {
  return Promise.race([reading.catch(() => null), new Promise<null>((done) => globalThis.setTimeout(() => done(null), ms))]);
}
