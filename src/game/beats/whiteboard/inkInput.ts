/**
 * Turns pointer events into the points of a pen line: the pen's own pressure
 * (or the hand's speed standing in for it), every position a fast pen reports
 * between two frames, and nothing for a hand that barely moved.
 *
 * Where you see it: every line drawn on the lesson whiteboard, or straight over
 * a lesson question with the pen panel.
 * Points to: ../../cards/drill/sketch.ts (pressure).
 * Used by: Whiteboard.tsx, InkLayer.tsx.
 * Stored in: nothing.
 */
import { inkPressure, type InkPoint } from "../../cards/drill/sketch";
import type { BoardPoint } from "./board";

/** The line being drawn: its points so far, and the last reading, which the next pressure is worked out from. */
export interface InkHold {
  readonly points: InkPoint[];
  last: { readonly x: number; readonly y: number; readonly t: number; readonly p: number } | null;
}

/** Turns a pointer event into the drawing's own units. */
export type Place = (event: { readonly clientX: number; readonly clientY: number }) => BoardPoint;

function read(hold: InkHold, event: PointerEvent, place: Place): InkPoint {
  const { x, y } = place(event);
  const p = inkPressure(event.pointerType, event.pressure, hold.last, x, y, event.timeStamp);
  hold.last = { x, y, t: event.timeStamp, p };
  return { x, y, p };
}

/** Pen down: the line's first point. */
export function startInk(hold: InkHold, event: PointerEvent, place: Place): void {
  hold.points.push(read(hold, event, place));
}

/** Pen moved: add what it covered. `minGap` is how far it must go, in the drawing's units, to count. */
export function followInk(hold: InkHold, event: PointerEvent, place: Place, minGap: number): void {
  // A fast pen reports several positions per frame. Using all of them is what keeps a quick curve round.
  const samples = event.getCoalescedEvents?.() ?? [];
  for (const sample of samples.length > 0 ? samples : [event]) {
    const previous = hold.points[hold.points.length - 1];
    const before = hold.last;
    const point = read(hold, sample, place);
    if (previous !== undefined && Math.hypot(point.x - previous.x, point.y - previous.y) < minGap) {
      hold.last = before; // barely moved: jitter, not shape
      continue;
    }
    hold.points.push(point);
  }
}
