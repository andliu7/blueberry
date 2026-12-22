/**
 * The whiteboard: a full-screen sheet of dotted paper to draw on, with the
 * question's molecule pinned at the top in the very place it sits on the
 * question screen (owner, 13 Dec 2026: "a whiteboard you can draw on with your
 * finger or pen or mouse, straight up like Notability"; 17 Dec 2026: "make the
 * background the dotted so people can just zoom in and out on the background
 * and use the same functions with the molecule at the top - same location ...
 * on computer, you should be able to just draw on the screen kinda in the same
 * way still I think. ipad too").
 *
 * THE PAPER ZOOMS, THE MOLECULE STAYS. The dots and the ink move together:
 * pinch with two fingers, pinch on a trackpad, turn the mouse wheel, or press
 * the + and − buttons, and the drawing grows or shrinks about that spot. Two
 * fingers sliding (or a trackpad scroll) move the paper. The molecule does not
 * move or zoom; it is a fixed picture at the top, and the ink is drawn over it,
 * so an arrow can be drawn straight onto the molecule.
 *
 * THREE LAYOUTS. An upright phone has Close, Undo, Redo and Save across the
 * top and the tools along the bottom, under the thumb. A sideways phone or a
 * desktop puts everything in one bar across the top. An iPad, either way up,
 * gets that one bar with bigger keys, sized for a finger.
 *
 * PEN AND PALM. Once an Apple Pencil (or any real pen) has touched the board,
 * only the pen draws. A finger or a resting palm then moves and zooms the
 * paper instead. Before a pen is seen, one finger draws and two fingers zoom.
 * The pen's pressure flows through inkPressure in ../../cards/drill/sketch.ts.
 *
 * THE TOOLS. Pen, Eraser (rubs out only what is under it, cutting a line in
 * two), Erase line (takes whole lines), Select (tap a line or loop around
 * several, then drag to move or press Delete), Undo, Redo, Clear.
 * Ctrl or Cmd with Z undoes, with Shift it redoes; with + or − it zooms, with
 * 0 it fits the drawing on screen; Escape closes. Save keeps the drawing for
 * this question; Close leaves the saved drawing as it was.
 *
 * The drawing and the zoom maths are plain data in board.ts. This file only
 * turns pointer and wheel events into calls on it and draws the result as SVG.
 *
 * This file is loaded on demand (WhiteboardEntry.tsx asks for it the first
 * time the draw button is pressed or hovered), so nothing here costs a lesson
 * that never draws.
 *
 * Where you see it: the "Tap to draw" (or "Click to draw") button on a lesson
 * question's molecule, for example at #/app/lesson/u13-hemiacetal.
 * Points to: board.ts (the drawing, its tools and the zoom), media.ts (which
 * layout), ../../cards/drill/sketch.ts (turns pen points into ink shapes).
 * Its look is in whiteboard.css.
 * Used by: WhiteboardEntry.tsx.
 * Stored in: nothing. Save hands the lines back to the caller.
 */
import { memo, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";

import { inkPath, inkPressure, type InkPoint, type InkStroke } from "../../cards/drill/sketch";
import {
  addStroke,
  boxOf,
  canRedo,
  canUndo,
  clearBoard,
  deleteSelected,
  emptyBoard,
  eraseAt,
  fitView,
  gridFor,
  inkOf,
  moveSelected,
  panBy,
  pinchView,
  PLAIN_VIEW,
  redo,
  rubAt,
  selectAt,
  selectLasso,
  selectNone,
  toBoard,
  undo,
  wheelIntent,
  zoomAt,
  ZOOM_MAX,
  ZOOM_MIN,
  ZOOM_STEP,
  type Board,
  type BoardPoint,
  type BoardView,
} from "./board";
import { COARSE, TABLET, useMedia, WIDE } from "./media";
import "./whiteboard.css";

/** "rub" is the point eraser, "eraser" the one that takes whole lines. */
type Tool = "pen" | "rub" | "eraser" | "select";
type GestureKind = "pen" | "rub" | "eraser" | "loop" | "move";

/** The pen's width, the eraser's reach and the reach of a selecting tap, all in CSS px at 100%. */
const NIB = 4;
const ERASER_REACH = 12;
const RUB_REACH = 10;
const TAP_REACH = 14;
/** A Select drag shorter than this is a tap. */
const TAP_SLOP = 6;
/** One finger has to move this far, in CSS px, before it slides the paper. A resting palm moves less. */
const NAV_SLOP = 10;
/** How far the pinned molecule keeps from the paper's edges. */
const EDGE = 8;
/** The pinned molecule never takes more than this share of the paper's height; a taller one is shrunk to fit. */
const MOLECULE_SHARE = 0.5;

/* The toolbar's pictures. Each is one 24 by 24 line drawing in the button's own ink. */
const ICONS = {
  pen: "M4 20l1-4L16.5 4.5a2.1 2.1 0 013 3L8 19l-4 1zM14 7l3 3",
  rub: "M8.5 19H19M5 15.5l8.6-8.6a2 2 0 012.8 0l2.2 2.2a2 2 0 010 2.8L12.5 18H8l-3-2.5z",
  eraser: "M3 17c3-4 5 3 8-1s5 3 9-1M5 6l14 5M19 6L5 11",
  select: "M5 4l5.5 15 2.3-6.2L19 10.5 5 4z",
  undo: "M9 14L4 9l5-5M4 9h10.5a5.5 5.5 0 010 11H11",
  redo: "M15 14l5-5-5-5M20 9H9.5a5.5 5.5 0 000 11H13",
  clear: "M4 7h16M9 7V4.5h6V7M6.5 7l1 12.5h9l1-12.5",
  remove: "M6 6l12 12M18 6L6 18",
  close: "M6 6l12 12M18 6L6 18",
  plus: "M12 5v14M5 12h14",
  minus: "M5 12h14",
} as const;

function Icon({ name, size = 20 }: { readonly name: keyof typeof ICONS; readonly size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <path d={ICONS[name]} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** One toolbar key: a picture over a short word, so no tool is a guess. */
function Key({
  icon,
  label,
  hint,
  pressed,
  disabled,
  onPress,
}: {
  readonly icon: keyof typeof ICONS;
  readonly label: string;
  readonly hint: string;
  readonly pressed?: boolean | undefined;
  readonly disabled?: boolean | undefined;
  readonly onPress: () => void;
}) {
  return (
    <button type="button" className="wb-key" title={hint} aria-pressed={pressed} disabled={disabled} onClick={onPress}>
      <Icon name={icon} />
      <span>{label}</span>
    </button>
  );
}

/** One finished pen line. Remembered, so drawing a new line does not redo the maths of the old ones. */
const Ink = memo(function Ink({ points, selected }: { readonly points: InkStroke; readonly selected: boolean }) {
  return <path d={inkPath(points, NIB)} data-selected={selected ? "" : undefined} />;
});

/** Where the pinned molecule sits on screen, and how much it is shrunk to fit a short screen. */
interface Spot {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly scale: number;
}

/**
 * The page. `figure` is the question's molecule. `locate` says where the
 * question's own molecule card is on screen right now; the pinned copy is put
 * in that same place, and moves with it when the phone turns. `saved` is the
 * lines saved earlier.
 */
export default function Whiteboard({
  figure,
  locate,
  saved,
  onSave,
  onClose,
}: {
  readonly figure: ReactNode;
  readonly locate: () => DOMRect | null;
  readonly saved: readonly InkStroke[];
  readonly onSave: (strokes: readonly InkStroke[]) => void;
  readonly onClose: () => void;
}) {
  const wide = useMedia(WIDE);
  const tablet = useMedia(TABLET);
  const coarse = useMedia(COARSE);

  // The drawing. Kept twice: in state so the screen redraws, and in a ref so a pointer event
  // can read the newest board without waiting for that redraw.
  const [board, setBoard] = useState<Board>(() => emptyBoard(saved));
  const boardRef = useRef(board);
  const apply = (next: Board) => {
    boardRef.current = next;
    setBoard(next);
  };
  const [tool, setTool] = useState<Tool>("pen");

  // The line being drawn, the loop being drawn with Select, and how far a selection has been dragged.
  const [live, setLive] = useState<InkStroke | null>(null);
  const [loop, setLoop] = useState<readonly BoardPoint[] | null>(null);
  const [drag, setDrag] = useState<BoardPoint | null>(null);
  // The drawing gesture in progress. `pointer` is the finger, pen or mouse that owns it.
  const gesture = useRef<{
    pointer: number;
    type: string;
    kind: GestureKind;
    start: BoardPoint;
    /** Where the pointer last was, so an eraser moved fast still covers the ground in between. */
    at: BoardPoint;
    /** The same, in screen px on the board, so a second finger can turn this into a pinch. */
    screen: BoardPoint;
    points: InkPoint[];
    erased: boolean;
    last: { x: number; y: number; t: number; p: number } | null;
  } | null>(null);
  // Once a real pen has touched the board, a finger or a resting palm (which arrives as a touch)
  // stops drawing and moves the paper instead.
  const penSeen = useRef(false);
  // Fingers (or a middle mouse button) moving the paper, by pointer, in screen px on the board.
  const nav = useRef(new Map<number, BoardPoint>());
  // The view and finger places when the current pan or pinch began. Started again whenever a finger lands or lifts.
  // `going` turns true once one lone finger has moved past NAV_SLOP; until then it moves nothing.
  const navStart = useRef<{ view: BoardView; points: BoardPoint[]; going: boolean } | null>(null);

  // The board's size on screen, and how the drawing is placed in it: the zoom and the slide.
  const svg = useRef<SVGSVGElement | null>(null);
  const [view, setView] = useState<BoardView>(PLAIN_VIEW);
  const viewRef = useRef(view);
  const look = (next: BoardView) => {
    if (next === viewRef.current) return;
    viewRef.current = next;
    setView(next);
  };
  // On opening, a saved drawing that does not fit this screen is shrunk and centred (fitView in board.ts).
  // After that the zoom is the student's own; turning the phone does not reset it.
  useLayoutEffect(() => {
    const element = svg.current;
    if (element === null) return;
    look(fitView(boardRef.current.strokes, element.clientWidth, element.clientHeight));
  }, []);

  /* ---------------------------------------------------------------- */
  /* The molecule: pinned where the question shows it                   */
  /* ---------------------------------------------------------------- */

  const page = useRef<HTMLDivElement | null>(null);
  const stage = useRef<HTMLDivElement | null>(null);
  const locateRef = useRef(locate);
  locateRef.current = locate;
  const [spot, setSpot] = useState<Spot | null>(null);
  useLayoutEffect(() => {
    const place = () => {
      const paper = stage.current?.getBoundingClientRect();
      if (paper === undefined || paper.width === 0) return;
      const card = locateRef.current();
      // No card to copy (it scrolled away or was never measured): a sensible card width, at the top.
      const width = card === null || card.width === 0 ? Math.min(560, paper.width - EDGE * 2) : card.width;
      const height = card === null || card.height === 0 ? 0 : card.height;
      const scale = Math.min(1, (paper.width - EDGE * 2) / Math.max(1, width), height === 0 ? 1 : (paper.height * MOLECULE_SHARE) / height);
      const wantLeft = card === null || card.width === 0 ? paper.left + (paper.width - width) / 2 : card.left;
      const wantTop = card === null ? paper.top + EDGE : card.top;
      setSpot({
        left: Math.max(paper.left + EDGE, Math.min(wantLeft, paper.right - EDGE - width * scale)),
        top: Math.max(paper.top + EDGE, Math.min(wantTop, paper.bottom - EDGE - height * scale)),
        width,
        scale,
      });
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [wide, tablet]);

  /* ---------------------------------------------------------------- */
  /* Zoom and pan                                                        */
  /* ---------------------------------------------------------------- */

  /** A screen point, in px from the board's top left corner. */
  const local = (event: { readonly clientX: number; readonly clientY: number }): BoardPoint => {
    const box = svg.current?.getBoundingClientRect();
    return { x: event.clientX - (box?.left ?? 0), y: event.clientY - (box?.top ?? 0) };
  };
  /** The middle of the board, where the + and − buttons zoom about. */
  const middle = (): BoardPoint => ({ x: (svg.current?.clientWidth ?? 0) / 2, y: (svg.current?.clientHeight ?? 0) / 2 });
  const zoomBy = (factor: number) => {
    const at = middle();
    look(zoomAt(viewRef.current, factor, at.x, at.y));
  };
  const fit = () => {
    const element = svg.current;
    look(element === null ? PLAIN_VIEW : fitView(boardRef.current.strokes, element.clientWidth, element.clientHeight));
  };

  // The wheel: a trackpad pinch or a mouse wheel zooms, a trackpad scroll pans (wheelIntent in board.ts).
  // Added by hand because React's own wheel listener cannot stop the page from zooming.
  useEffect(() => {
    const element = svg.current;
    if (element === null) return;
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      const intent = wheelIntent(event);
      if (intent.kind === "pan") look(panBy(viewRef.current, intent.dx, intent.dy));
      else {
        const at = local(event);
        look(zoomAt(viewRef.current, intent.factor, at.x, at.y));
      }
    };
    element.addEventListener("wheel", wheel, { passive: false });
    return () => element.removeEventListener("wheel", wheel);
  }, []);

  /** Begin the pan or pinch again from where the fingers are now. Called whenever one lands or lifts. */
  const restartNav = () => {
    const points = [...nav.current.values()];
    navStart.current = points.length === 0 ? null : { view: viewRef.current, points, going: points.length > 1 };
  };
  const navMove = (id: number, at: BoardPoint) => {
    nav.current.set(id, at);
    const start = navStart.current;
    // While the pen is drawing, a palm resting beside it must not slide the paper under the line.
    if (start === null || gesture.current?.type === "pen") return;
    const now = [...nav.current.values()];
    const [a0, b0] = start.points;
    const [a1, b1] = now;
    if (a0 === undefined || a1 === undefined) return;
    if (b0 !== undefined && b1 !== undefined) look(pinchView(start.view, a0, b0, a1, b1));
    else {
      // One finger: a palm settling on the glass drifts a little; a finger meant to move the paper goes further.
      if (!start.going && Math.hypot(a1.x - a0.x, a1.y - a0.y) < NAV_SLOP) return;
      start.going = true;
      look(panBy(start.view, a1.x - a0.x, a1.y - a0.y));
    }
  };

  /* ---------------------------------------------------------------- */
  /* Drawing                                                            */
  /* ---------------------------------------------------------------- */

  /** A pointer event's place on the board, in the drawing's own units. */
  const place = (event: { readonly clientX: number; readonly clientY: number }): BoardPoint => {
    const at = local(event);
    return toBoard(viewRef.current, at.x, at.y);
  };
  /** The same, with a pressure: the pen's own, or the hand's speed standing in for it. */
  const inkPoint = (event: globalThis.PointerEvent): InkPoint => {
    const held = gesture.current!;
    const { x, y } = place(event);
    const p = inkPressure(event.pointerType, event.pressure, held.last, x, y, event.timeStamp);
    held.last = { x, y, t: event.timeStamp, p };
    return { x, y, p };
  };
  // Reaches are in CSS px, so they are divided by the zoom to mean the same on screen at any zoom.
  const reach = (px: number) => px / viewRef.current.scale;

  /**
   * Either eraser, from where the pointer last was to where it is now. The ground in between is
   * covered in short steps, so a fast swipe cannot jump over a line. The first change of a gesture
   * is an Undo step; the rest of the gesture joins it.
   */
  const erase = (to: BoardPoint) => {
    const held = gesture.current;
    if (held === null) return;
    const radius = reach(held.kind === "rub" ? RUB_REACH : ERASER_REACH);
    const steps = Math.max(1, Math.ceil(Math.hypot(to.x - held.at.x, to.y - held.at.y) / (radius / 2)));
    let next = boardRef.current;
    for (let k = 1; k <= steps; k++) {
      const at = { x: held.at.x + ((to.x - held.at.x) * k) / steps, y: held.at.y + ((to.y - held.at.y) * k) / steps };
      const after = held.kind === "rub" ? rubAt(next, at, radius, held.erased) : eraseAt(next, at, radius, held.erased);
      if (after !== next) held.erased = true;
      next = after;
    }
    held.at = to;
    if (next !== boardRef.current) apply(next);
  };

  /** Drop the drawing gesture without keeping its line or loop (it turned out to be a palm, or the start of a pinch). */
  const dropGesture = () => {
    gesture.current = null;
    setLive(null);
    setLoop(null);
    setDrag(null);
  };

  const down = (event: PointerEvent<SVGSVGElement>) => {
    const touch = event.pointerType === "touch";
    const held = gesture.current;
    // The middle mouse button, or a finger once a pen is in use, moves the paper.
    const moves = event.button === 1 || (touch && penSeen.current);
    // A second finger while one finger is drawing: that first finger was the start of a pinch.
    const secondFinger = touch && held !== null && held.type === "touch";
    if (moves || secondFinger || (touch && nav.current.size > 0)) {
      event.preventDefault();
      event.currentTarget.setPointerCapture?.(event.pointerId);
      if (secondFinger) {
        nav.current.set(held.pointer, held.screen);
        dropGesture();
      }
      nav.current.set(event.pointerId, local(event));
      restartNav();
      return;
    }
    if (event.button !== 0) return;
    if (event.pointerType === "pen") {
      penSeen.current = true;
      // A palm that landed just before the pen was drawing. The pen wins and the palm's line is dropped.
      if (held !== null && held.type === "touch") dropGesture();
    }
    if (gesture.current !== null) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    const at = place(event);
    const next = { pointer: event.pointerId, type: event.pointerType, kind: "pen" as GestureKind, start: at, at, screen: local(event), points: [] as InkPoint[], erased: false, last: null };
    gesture.current = next;
    if (tool === "pen") {
      next.points.push(inkPoint(event.nativeEvent));
      setLive([...next.points]);
      if (boardRef.current.selected.length > 0) apply(selectNone(boardRef.current));
    } else if (tool === "eraser" || tool === "rub") {
      next.kind = tool;
      erase(at);
    } else {
      // Select. A press inside the dashed box picks the selection up; anywhere else starts a loop.
      const now = boardRef.current;
      const box = boxOf(now.strokes.filter((stroke) => now.selected.includes(stroke.id)));
      const pad = reach(TAP_REACH);
      const inside = box !== null && at.x >= box.x - pad && at.x <= box.x + box.w + pad && at.y >= box.y - pad && at.y <= box.y + box.h + pad;
      next.kind = inside ? "move" : "loop";
      if (!inside) setLoop([at]);
    }
  };

  const move = (event: PointerEvent<SVGSVGElement>) => {
    if (nav.current.has(event.pointerId)) {
      navMove(event.pointerId, local(event));
      return;
    }
    const held = gesture.current;
    if (held === null || held.pointer !== event.pointerId) return;
    held.screen = local(event);
    if (held.kind === "pen") {
      // A fast pen reports several positions per frame. Using all of them is what keeps a quick curve round.
      const samples = event.nativeEvent.getCoalescedEvents?.() ?? [];
      for (const sample of samples.length > 0 ? samples : [event.nativeEvent]) {
        const previous = held.points[held.points.length - 1]!;
        const before = held.last;
        const point = inkPoint(sample);
        if (Math.hypot(point.x - previous.x, point.y - previous.y) < reach(1.2)) {
          held.last = before; // barely moved: jitter, not shape
          continue;
        }
        held.points.push(point);
      }
      setLive([...held.points]);
      return;
    }
    const at = place(event);
    if (held.kind === "eraser" || held.kind === "rub") {
      erase(at);
    } else if (held.kind === "loop") {
      held.points.push({ ...at, p: 0 });
      setLoop([held.start, ...held.points]);
    } else {
      setDrag({ x: at.x - held.start.x, y: at.y - held.start.y });
    }
  };

  const up = (event: PointerEvent<SVGSVGElement>) => {
    if (nav.current.delete(event.pointerId)) {
      restartNav();
      return;
    }
    const held = gesture.current;
    if (held === null || held.pointer !== event.pointerId) return;
    gesture.current = null;
    const at = place(event);
    const travelled = Math.hypot(at.x - held.start.x, at.y - held.start.y);
    if (held.kind === "pen") {
      setLive(null);
      apply(addStroke(boardRef.current, held.points));
    } else if (held.kind === "loop") {
      setLoop(null);
      const isTap = held.points.length < 3 || (travelled < reach(TAP_SLOP) && held.points.length < 8);
      apply(isTap ? selectAt(boardRef.current, at, reach(TAP_REACH)) : selectLasso(boardRef.current, [held.start, ...held.points]));
    } else if (held.kind === "move") {
      setDrag(null);
      // A press on the selection that goes nowhere is a tap: it picks whatever is under it, or lets go.
      if (travelled < reach(TAP_SLOP)) apply(selectAt(boardRef.current, at, reach(TAP_REACH)));
      else apply(moveSelected(boardRef.current, at.x - held.start.x, at.y - held.start.y));
    }
  };

  // The gesture was taken away (a phone call, a system swipe). Keep the ink that was drawn, drop the rest.
  const cancel = (event: PointerEvent<SVGSVGElement>) => {
    if (nav.current.delete(event.pointerId)) {
      restartNav();
      return;
    }
    const held = gesture.current;
    if (held === null || held.pointer !== event.pointerId) return;
    dropGesture();
    if (held.kind === "pen") apply(addStroke(boardRef.current, held.points));
  };

  /* ---------------------------------------------------------------- */
  /* Keys, focus and closing                                            */
  /* ---------------------------------------------------------------- */

  // Opening moves keyboard focus onto the page, so Escape and the shortcuts work at once.
  useEffect(() => {
    page.current?.focus();
  }, []);

  const keys = (event: KeyboardEvent<HTMLDivElement>) => {
    const command = event.ctrlKey || event.metaKey;
    const key = event.key.toLowerCase();
    if (event.key === "Escape") {
      event.preventDefault();
      onClose();
    } else if (command && key === "z") {
      event.preventDefault();
      apply(event.shiftKey ? redo(boardRef.current) : undo(boardRef.current));
    } else if (command && key === "y") {
      event.preventDefault();
      apply(redo(boardRef.current));
    } else if (command && (key === "=" || key === "+")) {
      event.preventDefault();
      zoomBy(ZOOM_STEP);
    } else if (command && key === "-") {
      event.preventDefault();
      zoomBy(1 / ZOOM_STEP);
    } else if (command && key === "0") {
      event.preventDefault();
      fit();
    } else if ((event.key === "Delete" || event.key === "Backspace") && boardRef.current.selected.length > 0) {
      event.preventDefault();
      apply(deleteSelected(boardRef.current));
    } else if (event.key === "Tab") {
      // Keep Tab inside the page: the lesson underneath is covered and should not take focus.
      const stops = [...(page.current?.querySelectorAll<HTMLElement>('button:not(:disabled), [tabindex="0"]') ?? [])];
      const first = stops[0];
      const last = stops[stops.length - 1];
      if (first === undefined || last === undefined) return;
      if (event.shiftKey && (document.activeElement === first || document.activeElement === page.current)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  };

  const pick = (next: Tool) => {
    setTool(next);
    if (next !== "select") apply(selectNone(boardRef.current));
  };

  const chosen = board.strokes.filter((stroke) => board.selected.includes(stroke.id));
  const chosenBox = boxOf(chosen);
  const empty = board.strokes.length === 0 && live === null;
  const shift = drag === null ? undefined : `translate(${drag.x} ${drag.y})`;
  const pad = 8 / view.scale;
  const grid = gridFor(view);
  const percent = Math.round(view.scale * 100);

  return createPortal(
    <div
      ref={page}
      className="wb"
      role="dialog"
      aria-modal="true"
      aria-label="Whiteboard"
      tabIndex={-1}
      data-wide={wide ? "" : undefined}
      data-tablet={tablet ? "" : undefined}
      data-tool={tool}
      onKeyDown={keys}
    >
      <button type="button" className="wb-close" aria-label="Close without saving" title="Close without saving (Esc)" onClick={onClose}>
        <Icon name="close" />
      </button>

      <div className="wb-tools" role="toolbar" aria-label="Drawing tools">
        <Key icon="pen" label="Pen" hint="Pen: draw" pressed={tool === "pen"} onPress={() => pick("pen")} />
        <Key icon="rub" label="Eraser" hint="Eraser: rub out only what is under it" pressed={tool === "rub"} onPress={() => pick("rub")} />
        <Key icon="eraser" label="Erase line" hint="Erase line: take away a whole line at a touch" pressed={tool === "eraser"} onPress={() => pick("eraser")} />
        <Key icon="select" label="Select" hint="Select: tap a line or loop around several, then drag to move" pressed={tool === "select"} onPress={() => pick("select")} />
        {/* With lines selected, this key removes just those. Otherwise it wipes the page. Undo reverses either. */}
        {chosen.length > 0 ? (
          <Key icon="remove" label="Delete" hint="Delete the selected lines (Delete key)" onPress={() => apply(deleteSelected(boardRef.current))} />
        ) : (
          <Key icon="clear" label="Clear" hint="Clear the board (Undo brings it back)" disabled={board.strokes.length === 0} onPress={() => apply(clearBoard(boardRef.current))} />
        )}
      </div>

      {/* Undo and Redo sit apart from the tools: upright on a phone they go between Close and Save. */}
      <div className="wb-history" role="group" aria-label="Undo and redo">
        <Key icon="undo" label="Undo" hint="Undo (Ctrl or Cmd + Z)" disabled={!canUndo(board)} onPress={() => apply(undo(boardRef.current))} />
        <Key icon="redo" label="Redo" hint="Redo (Shift + Ctrl or Cmd + Z)" disabled={!canRedo(board)} onPress={() => apply(redo(boardRef.current))} />
      </div>

      <button type="button" className="wb-save" onClick={() => onSave(inkOf(boardRef.current))}>
        Save
      </button>

      {/* The paper. Its dots are spaced and slid to match the zoom, so they move with the ink. */}
      <div
        ref={stage}
        className="wb-stage"
        style={{ "--wb-grid": `${grid.size.toFixed(2)}px`, "--wb-grid-x": `${(grid.x - grid.size / 2).toFixed(2)}px`, "--wb-grid-y": `${(grid.y - grid.size / 2).toFixed(2)}px` } as CSSProperties}
      >
        {/* The molecule, pinned where the question shows it. It neither pans nor zooms, and a pen
            passes straight through it to the board, so ink can be drawn on top of it. */}
        <div
          className="wb-mol"
          aria-hidden="true"
          style={spot === null ? { visibility: "hidden" } : { left: spot.left, top: spot.top, width: spot.width, transform: spot.scale < 1 ? `scale(${spot.scale})` : undefined }}
        >
          {figure}
        </div>

        <svg
          ref={svg}
          className="wb-board"
          role="img"
          aria-label={empty ? "Whiteboard. Draw with a pen, finger or mouse." : "Your drawing"}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={cancel}
        >
          <g transform={`translate(${view.tx} ${view.ty}) scale(${view.scale})`}>
            {board.strokes.map((stroke) =>
              board.selected.includes(stroke.id) ? null : <Ink key={stroke.id} points={stroke.points} selected={false} />,
            )}
            {/* The selected lines are drawn last and together, so a drag slides them as one. */}
            <g transform={shift}>
              {chosen.map((stroke) => (
                <Ink key={stroke.id} points={stroke.points} selected />
              ))}
              {chosenBox === null ? null : (
                <rect className="wb-board__box" x={chosenBox.x - pad} y={chosenBox.y - pad} width={chosenBox.w + pad * 2} height={chosenBox.h + pad * 2} rx={6 / view.scale} />
              )}
            </g>
            {live === null ? null : <path d={inkPath(live, NIB)} />}
            {loop === null || loop.length < 2 ? null : <polyline className="wb-board__loop" points={loop.map((point) => `${point.x},${point.y}`).join(" ")} />}
          </g>
        </svg>

        {empty ? (
          <p className="wb-hint" aria-hidden="true">
            Draw it out here. Push the arrows before you pick.
            <br />
            {coarse ? "Two fingers move and zoom the paper." : "Scroll to zoom. Pinch on a trackpad works too."}
          </p>
        ) : null}

        {/* Zoom out, the zoom level (press it to fit the drawing on screen), zoom in. */}
        <div className="wb-zoom" role="group" aria-label="Zoom">
          <button type="button" className="wb-zoom__key" aria-label="Zoom out" title="Zoom out (Ctrl or Cmd + −)" disabled={view.scale <= ZOOM_MIN + 1e-6} onClick={() => zoomBy(1 / ZOOM_STEP)}>
            <Icon name="minus" size={18} />
          </button>
          <button type="button" className="wb-zoom__fit" aria-label={`Zoom ${percent}%. Fit the drawing on screen`} title="Fit the drawing on screen (Ctrl or Cmd + 0)" onClick={fit}>
            {percent}%
          </button>
          <button type="button" className="wb-zoom__key" aria-label="Zoom in" title="Zoom in (Ctrl or Cmd + +)" disabled={view.scale >= ZOOM_MAX - 1e-6} onClick={() => zoomBy(ZOOM_STEP)}>
            <Icon name="plus" size={18} />
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
