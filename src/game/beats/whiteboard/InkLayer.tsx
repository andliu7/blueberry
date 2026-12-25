/**
 * The clear sheet a student writes on, laid over a lesson question.
 *
 * It covers the full width of the screen between the lesson's top bar and its
 * bottom bar, so there is room to write beside the question, and Hint, Check
 * and Continue are never under it. With a tool on, every press lands on this
 * sheet and none reaches an answer. With no tool, presses go straight through.
 *
 * PINNED TO THE QUESTION. A line's places are measured from the top left of the
 * question's own column (or its picture). So the ink scrolls with the question
 * and stays on the molecule when the iPad is turned.
 *
 * PEN AND PALM. As on the whiteboard: once a real pen has touched the sheet,
 * fingers and palms scroll instead of drawing. Before that one finger draws and
 * two fingers scroll.
 *
 * Where you see it: a lesson question on an iPad or a computer, once the pen panel is open.
 * Points to: board.ts (the drawing), inkInput.ts (reads the pen),
 * ../../cards/drill/sketch.ts (ink shapes). Its look is in pen.css.
 * Used by: PenPanel.tsx.
 * Stored in: nothing here; `onChange` hands every change back.
 */
import { memo, useRef, useState, type PointerEvent, type RefObject } from "react";

import { inkPath, type InkPoint, type InkStroke } from "../../cards/drill/sketch";
import { addStroke, rubAt, sweep, toBoard, type Board, type BoardPoint, type InkColor } from "./board";
import { followInk, startInk, type InkHold } from "./inkInput";

/** What a press does. "answer" means the pen is down on the desk: tap and scroll as usual. */
export type PenTool = "answer" | "pen" | "eraser";

/** Where things are on screen, in px. */
export interface Column {
  /** The part of the screen the sheet covers: from the lesson's top bar to its bottom bar. */
  readonly top: number;
  readonly height: number;
  /** The spot every line is measured from. It moves as the question scrolls. */
  readonly x: number;
  readonly y: number;
}

/** The pen's width and the eraser's reach, in CSS px. */
const NIB = 3.5;
const RUB_REACH = 12;
/** A press that moves less than this is a tap. */
const TAP_SLOP = 8;

const Ink = memo(function Ink({ points, color }: { readonly points: InkStroke; readonly color: InkColor | undefined }) {
  return <path d={inkPath(points, NIB)} data-ink={color ?? "ink"} />;
});

/** An answer that can still be picked, under this point of the screen. */
function answerUnder(x: number, y: number): boolean {
  return (document.elementsFromPoint?.(x, y) ?? []).some((element) => element.closest(':is([aria-label="Answer options"], [aria-label="Your guess"]) button:not([aria-disabled="true"])') !== null);
}

export function InkLayer({
  board,
  tool,
  color,
  column,
  scroller,
  penSeen,
  onChange,
  onTapAnswer,
}: {
  readonly board: Board;
  readonly tool: PenTool;
  readonly color: InkColor;
  readonly column: Column;
  readonly scroller: RefObject<HTMLElement | null>;
  /** Whether a real pen has been used. Held by the panel, so the next question remembers it. */
  readonly penSeen: RefObject<boolean>;
  readonly onChange: (board: Board) => void;
  /** The student tapped an answer while a tool was on. */
  readonly onTapAnswer: () => void;
}) {
  const [live, setLive] = useState<InkStroke | null>(null);
  // The gesture in progress and the pointer that owns it. A ref, so a pointer event never waits for a redraw.
  const held = useRef<(InkHold & { readonly pointer: number; readonly type: string; at: BoardPoint; erased: boolean; readonly x: number; readonly y: number }) | null>(null);
  // Fingers scrolling the question, by pointer: where each last was, up and down.
  const scrolling = useRef(new Map<number, number>());
  // The newest drawing. An eraser moving fast sends several changes before the screen redraws.
  const newest = useRef(board);
  newest.current = board;
  const change = (next: Board) => {
    if (next === newest.current) return;
    newest.current = next;
    onChange(next);
  };

  const place = (event: { readonly clientX: number; readonly clientY: number }): BoardPoint =>
    toBoard({ scale: 1, tx: column.x, ty: column.y }, event.clientX, event.clientY);

  const erase = (to: BoardPoint) => {
    const now = held.current;
    if (now === null) return;
    const next = sweep(newest.current, now.at, to, RUB_REACH, rubAt, now.erased);
    now.at = to;
    if (next !== newest.current) now.erased = true;
    change(next);
  };

  const drop = () => {
    held.current = null;
    setLive(null);
  };

  const down = (event: PointerEvent<SVGSVGElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    const touch = event.pointerType === "touch";
    if (event.pointerType === "pen") {
      penSeen.current = true;
      // A palm that landed just before the pen was drawing. The pen wins and the palm's line is dropped.
      if (held.current?.type === "touch") drop();
    }
    // While the pen is writing, a palm settling beside it does nothing at all.
    if (touch && held.current !== null && held.current.type !== "touch") return;
    // A second finger: the first one was the start of a scroll, not a line.
    const second = touch && held.current !== null;
    if (touch && (penSeen.current || second || scrolling.current.size > 0)) {
      if (second) {
        scrolling.current.set(held.current!.pointer, event.clientY);
        drop();
      }
      scrolling.current.set(event.pointerId, event.clientY);
      return;
    }
    if (held.current !== null) return;
    const at = place(event);
    held.current = { pointer: event.pointerId, type: event.pointerType, points: [] as InkPoint[], last: null, at, erased: false, x: event.clientX, y: event.clientY };
    if (tool === "eraser") erase(at);
    else {
      startInk(held.current, event.nativeEvent, place);
      setLive([...held.current.points]);
    }
  };

  const move = (event: PointerEvent<SVGSVGElement>) => {
    const was = scrolling.current.get(event.pointerId);
    if (was !== undefined) {
      scrolling.current.set(event.pointerId, event.clientY);
      // Two fingers each report the same slide, so each carries its share.
      scroller.current?.scrollBy(0, (was - event.clientY) / scrolling.current.size);
      return;
    }
    const now = held.current;
    if (now === null || now.pointer !== event.pointerId) return;
    if (tool === "eraser") {
      erase(place(event));
      return;
    }
    followInk(now, event.nativeEvent, place, 1.2);
    setLive([...now.points]);
  };

  const up = (event: PointerEvent<SVGSVGElement>) => {
    if (scrolling.current.delete(event.pointerId)) return;
    const now = held.current;
    if (now === null || now.pointer !== event.pointerId) return;
    drop();
    if (tool !== "eraser") change(addStroke(newest.current, now.points, color));
    // A tap on an answer still leaves its dot (it may be a lone pair), and the panel says why nothing was picked.
    const tapped = event.type === "pointerup" && Math.hypot(event.clientX - now.x, event.clientY - now.y) < TAP_SLOP;
    if (tapped && answerUnder(event.clientX, event.clientY)) onTapAnswer();
  };

  return (
    <svg
      className="pen-layer"
      data-tool={tool}
      style={{ top: column.top, height: column.height }}
      aria-hidden="true"
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onWheel={(event) => scroller.current?.scrollBy(0, event.deltaY)}
    >
      <g transform={`translate(${column.x} ${column.y - column.top})`}>
        {board.strokes.map((stroke) => (
          <Ink key={stroke.id} points={stroke.points} color={stroke.color} />
        ))}
        {live === null ? null : <path d={inkPath(live, NIB)} data-ink={color} />}
      </g>
    </svg>
  );
}
