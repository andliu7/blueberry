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
 * It also keeps the ink written straight over a question with the pen
 * panel. That is a separate board (its places are the question's, not the
 * whiteboard's), kept whole so its colours and Undo steps come back too.
 *
 * Used by: WhiteboardEntry.tsx, PenPanel.tsx, src/game/test/whiteboardBoard.test.ts
 * and src/game/test/penPanel.test.ts.
 * Stored in: nothing that outlives the page. A reload starts clean.
 */
import type { InkStroke } from "../../cards/drill/sketch";
import { emptyBoard, type Board } from "./board";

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

const inkBoards = new Map<DrawingKey, Board>();
const NO_INK = emptyBoard();

/** The ink written over a question with the pen panel. An untouched question has an empty board. */
export function inkOver(key: DrawingKey): Board {
  return inkBoards.get(key) ?? NO_INK;
}

/** Keep the ink written over a question. */
export function keepInkOver(key: DrawingKey, board: Board): void {
  inkBoards.set(key, board);
  for (const listener of listeners) listener();
}

/** Tell a card when any drawing changes. Returns the function that stops the telling. */
export function watchDrawings(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
