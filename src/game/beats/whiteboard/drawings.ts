/**
 * Where a saved whiteboard drawing is kept: in memory, one per question, for as
 * long as the page stays open. Save on the whiteboard writes here; the molecule
 * card reads here to show its "Your drawing" tab.
 *
 * The key is whatever the card is given to tell questions apart. Today that is
 * the question's own picture (the lesson hands every question one fixed picture
 * object), or a beat id when the caller passes one.
 *
 * Where you see it: the tab on a question's molecule card after Save.
 * Points to: ../../cards/drill/sketch.ts, for the shape of a pen line only.
 * Used by: WhiteboardEntry.tsx and src/game/test/whiteboardBoard.test.ts.
 * Stored in: nothing that outlives the page. A reload starts clean.
 */
import type { InkStroke } from "../../cards/drill/sketch";

/** What tells one question's drawing from another's. */
export type DrawingKey = string | object;

const drawings = new Map<DrawingKey, readonly InkStroke[]>();
const listeners = new Set<() => void>();

/** The saved drawing for a question, or null when there is none. */
export function drawingFor(key: DrawingKey): readonly InkStroke[] | null {
  return drawings.get(key) ?? null;
}

/** Keep a drawing. Saving an empty board forgets the drawing, so no tab is left behind. */
export function saveDrawing(key: DrawingKey, strokes: readonly InkStroke[]): void {
  if (strokes.length === 0) drawings.delete(key);
  else drawings.set(key, strokes);
  for (const listener of listeners) listener();
}

/** Tell a card when any drawing changes. Returns the function that stops the telling. */
export function watchDrawings(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
