/**
 * A tap is an answer; a drag or a scroll that ends on an answer is not.
 *
 * Since 25 Dec 2026 one tap grades a question (no Check press), so a finger
 * that only meant to move the page must never count. Browsers already drop the
 * tap when a touch scrolls, but a mouse drag, or a page that moves under a
 * still finger, can still end in a click. This remembers where the pointer
 * went down and swallows the click when it, or the card under it, has moved.
 *
 * Usage: spread the result on the element around the answers.
 *   <div role="group" {...useTapGuard()}>
 *
 * A key press has no pointer down before it, so Enter and Space always pass.
 */
import { useRef, type MouseEvent, type PointerEvent } from "react";

/** How far, in pixels, a finger may wander and still be a tap. */
export const TAP_SLOP_PX = 10;

export interface TapPoint {
  readonly x: number;
  readonly y: number;
  /** Where the pressed card's top edge was, which moves when the page scrolls. */
  readonly top: number;
}

/** Whether a press that went down at one point and came up at another was a drag or a scroll. */
export function wasDragged(down: TapPoint, up: TapPoint): boolean {
  return Math.hypot(up.x - down.x, up.y - down.y) > TAP_SLOP_PX || Math.abs(up.top - down.top) > TAP_SLOP_PX;
}

const cardTop = (target: EventTarget): number =>
  target instanceof Element ? (target.closest("button") ?? target).getBoundingClientRect().top : 0;

export function useTapGuard() {
  // A ref, not state: remembering the press must not redraw the question.
  const down = useRef<TapPoint | null>(null);
  return {
    onPointerDownCapture: (event: PointerEvent) => {
      down.current = { x: event.clientX, y: event.clientY, top: cardTop(event.target) };
    },
    onClickCapture: (event: MouseEvent) => {
      const from = down.current;
      down.current = null;
      // detail is 0 for a key press or a click made by code: never a drag.
      if (from === null || event.detail === 0) return;
      if (!wasDragged(from, { x: event.clientX, y: event.clientY, top: cardTop(event.target) })) return;
      event.preventDefault();
      event.stopPropagation();
    },
  };
}
