/**
 * The whiteboard: a full-screen page to draw on, with the question's molecule
 * kept in view (owner, 13 Dec 2026: "it jumps up to fill the top third of your
 * screen and the bottom half is like a whiteboard you can draw on with your
 * finger or pen or mouse, straight up like Notability ... you can turn your
 * phone sideways for full screen, and the reactant shows up as a small
 * screenshot in the corner that you can move around, with a little arrow to
 * push it to the side so it hides itself").
 *
 * TWO LAYOUTS, ONE PAGE. Upright on a phone the molecule sits across the top
 * third and the board takes the rest. Sideways, or on any wide screen, the
 * board takes everything and the molecule becomes a small floating copy that
 * can be dragged anywhere and stays where it is dropped, made bigger by its
 * corner, or tucked against the nearer side with its arrow. Upright, the bar
 * under the molecule drags up and down to give it more or less of the height.
 *
 * THE TOOLS. Pen, Eraser (rubs out only what is under it, cutting a line in
 * two), Erase line (takes whole lines), Select (tap a line or loop around
 * several, then drag to move or press Delete), Undo, Redo, Clear.
 * Ctrl or Cmd with Z undoes, with Shift it redoes, Escape closes. Save keeps
 * the drawing for this question; Close leaves the saved drawing as it was.
 *
 * The drawing itself is plain data in board.ts. This file only turns pointer
 * events into calls on it and draws the result as SVG.
 *
 * This file is loaded on demand (WhiteboardEntry.tsx asks for it the first
 * time a card is opened), so nothing here costs a lesson that never draws.
 *
 * Where you see it: tap the molecule on a lesson question, for example at
 * #/app/lesson/u13-hemiacetal.
 * Points to: board.ts (the drawing and its tools), ../../cards/drill/sketch.ts
 * (turns pen points into ink shapes), ../../app/hooks.ts (reduced motion).
 * Its look is in whiteboard.css.
 * Used by: WhiteboardEntry.tsx.
 * Stored in: nothing. Save hands the lines back to the caller.
 */
import { memo, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";

import { useReducedMotion } from "../../app/hooks";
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
  inkOf,
  moveSelected,
  PLAIN_VIEW,
  redo,
  rubAt,
  selectAt,
  selectLasso,
  selectNone,
  toBoard,
  undo,
  type Board,
  type BoardPoint,
  type BoardView,
} from "./board";
import "./whiteboard.css";

/** "rub" is the point eraser, "eraser" the one that takes whole lines. */
type Tool = "pen" | "rub" | "eraser" | "select";
type GestureKind = "pen" | "rub" | "eraser" | "loop" | "move";

/** The pen's width, the eraser's reach and the reach of a selecting tap, all in CSS px. */
const NIB = 4;
const ERASER_REACH = 12;
const RUB_REACH = 10;
const TAP_REACH = 14;
/** A Select drag shorter than this is a tap. */
const TAP_SLOP = 6;
/** How far the floating molecule keeps from the edges, and how much of it stays out when tucked. */
const EDGE = 12;
const TUCK_HANDLE = 44;
/** The floating molecule is never narrower than this, in CSS px. */
const SMALLEST = 160;
/** Upright: the least and most of the screen's height the molecule's part may take, and where it starts. */
const SHARE_MIN = 0.2;
const SHARE_MAX = 0.62;
const SHARE_START = 0.33;

// Sideways phone, tablet or desktop: the board goes full screen and the molecule floats.
const WIDE = "(orientation: landscape), (min-width: 768px)";
const watchWide = (listener: () => void) => {
  const query = window.matchMedia(WIDE);
  query.addEventListener("change", listener);
  return () => query.removeEventListener("change", listener);
};
const readWide = () => window.matchMedia(WIDE).matches;

/* The toolbar's pictures. Each is one 24 by 24 line drawing in the button's own ink. */
const ICONS = {
  pen: "M4 20l1-4L16.5 4.5a2.1 2.1 0 013 3L8 19l-4 1zM14 7l3 3",
  rub: "M8.5 19H19M5 15.5l8.6-8.6a2 2 0 012.8 0l2.2 2.2a2 2 0 010 2.8L12.5 18H8l-3-2.5z",
  eraser: "M3 17c3-4 5 3 8-1s5 3 9-1M5 6l14 5M19 6L5 11",
  grow: "M14 20h6v-6M20 20l-8-8",
  select: "M5 4l5.5 15 2.3-6.2L19 10.5 5 4z",
  undo: "M9 14L4 9l5-5M4 9h10.5a5.5 5.5 0 010 11H11",
  redo: "M15 14l5-5-5-5M20 9H9.5a5.5 5.5 0 000 11H13",
  clear: "M4 7h16M9 7V4.5h6V7M6.5 7l1 12.5h9l1-12.5",
  remove: "M6 6l12 12M18 6L6 18",
  close: "M6 6l12 12M18 6L6 18",
  tuck: "M9 5l7 7-7 7",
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

/**
 * The page. `figure` is the question's molecule, `from` is where its card was on
 * screen (the molecule flies up from there), `saved` the lines saved earlier.
 */
export default function Whiteboard({
  figure,
  from,
  saved,
  onSave,
  onClose,
}: {
  readonly figure: ReactNode;
  readonly from: DOMRect | null;
  readonly saved: readonly InkStroke[];
  readonly onSave: (strokes: readonly InkStroke[]) => void;
  readonly onClose: () => void;
}) {
  const reduced = useReducedMotion();
  const wide = useSyncExternalStore(watchWide, readWide, () => false);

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
  // The gesture in progress. `pointer` is the finger, pen or mouse that owns it; a second finger is ignored.
  const gesture = useRef<{
    pointer: number;
    kind: GestureKind;
    start: BoardPoint;
    /** Where the pointer last was, so an eraser moved fast still covers the ground in between. */
    at: BoardPoint;
    points: InkPoint[];
    erased: boolean;
    last: { x: number; y: number; t: number; p: number } | null;
  } | null>(null);
  // Once a real pen has touched the board, a resting palm (which arrives as a touch) stops drawing.
  const penSeen = useRef(false);

  // The board's size on screen, and how the drawing is placed in it (see fitView in board.ts).
  const svg = useRef<SVGSVGElement | null>(null);
  const [view, setView] = useState<BoardView>(PLAIN_VIEW);
  const viewRef = useRef(view);
  useLayoutEffect(() => {
    const element = svg.current;
    if (element === null) return;
    const measure = () => {
      const next = fitView(boardRef.current.strokes, element.clientWidth, element.clientHeight);
      viewRef.current = next;
      setView(next);
    };
    measure();
    const watcher = new ResizeObserver(measure);
    watcher.observe(element);
    return () => watcher.disconnect();
  }, []);

  /* ---------------------------------------------------------------- */
  /* The molecule: flies up from its card, then floats on a wide screen */
  /* ---------------------------------------------------------------- */

  const page = useRef<HTMLDivElement | null>(null);
  const molecule = useRef<HTMLDivElement | null>(null);
  // Where the floating copy sits (wide screens only), measured from the page's top left corner,
  // and how wide it is. Both are null until it has been placed in its starting corner.
  const [spot, setSpot] = useState<BoardPoint | null>(null);
  const [width, setWidth] = useState<number | null>(null);
  const [tucked, setTucked] = useState(false);
  const [carrying, setCarrying] = useState(false);
  const carry = useRef<{ pointer: number; dx: number; dy: number } | null>(null);
  const grow = useRef<{ pointer: number; x: number; width: number; most: number } | null>(null);
  // Upright only: how much of the screen's height the molecule's part takes.
  const [share, setShare] = useState(SHARE_START);
  const sharing = useRef<number | null>(null);

  /**
   * Keep a spot inside the board's own area, clear of the toolbar, so the whole picture is on
   * screen. It reads the board's laid-out place and not its place on screen, because the board
   * is still sliding up when this first runs.
   */
  const kept = (x: number, y: number): BoardPoint => {
    const stage = svg.current?.parentElement;
    const card = molecule.current;
    if (stage === null || stage === undefined || card === null) return { x, y };
    const left = stage.offsetLeft + EDGE;
    const top = stage.offsetTop + EDGE;
    return {
      x: Math.max(left, Math.min(x, left + stage.offsetWidth - EDGE * 2 - card.offsetWidth)),
      y: Math.max(top, Math.min(y, top + stage.offsetHeight - EDGE * 2 - card.offsetHeight)),
    };
  };

  // Entering the wide layout: a good size for this screen (bigger on a desktop than on a sideways
  // phone, and never more than half the board's height), in the top right corner, the way a phone
  // shows a screenshot. Turning the phone or resizing the window only nudges it back on screen.
  useLayoutEffect(() => {
    if (!wide) return;
    const stage = svg.current?.parentElement;
    if (stage !== null && stage !== undefined) setWidth((old) => old ?? Math.round(Math.max(SMALLEST, Math.min(440, stage.offsetWidth * 0.26, (stage.offsetHeight * 0.5) / 0.8))));
    const place = () => setSpot((old) => (old === null ? null : kept(old.x, old.y)));
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [wide]);
  // Once the size is on the page (and after every change of size), put the picture in its corner
  // the first time, and otherwise make sure all of it is still on screen.
  useLayoutEffect(() => {
    if (!wide || width === null) return;
    setSpot((old) => (old === null ? kept(Infinity, 0) : kept(old.x, old.y)));
  }, [wide, width]);

  // The move from the card to its place. A transform, not a fade, so the eye follows one object.
  // Under reduced motion it is simply there.
  useLayoutEffect(() => {
    const card = molecule.current;
    if (card === null || from === null || reduced || typeof card.animate !== "function") return;
    const to = card.getBoundingClientRect();
    if (to.width === 0) return;
    const scale = from.width / to.width;
    const dx = from.left - to.left;
    const dy = from.top - to.top + (from.height - to.height * scale) / 2;
    card.animate([{ transform: `translate(${dx}px, ${dy}px) scale(${scale})` }, { transform: "none" }], {
      duration: 320,
      // The site's reveal curve (the design system's ease-out token), written out because this API takes no CSS variable.
      easing: "cubic-bezier(.19, 1, .22, 1)",
    });
    // Once, as the page opens. Turning the phone afterwards must not replay it.
  }, []);

  // Which side the arrow would tuck the floating copy against: the nearer one. Dropping the copy
  // never moves it there. Only the arrow does.
  const side = (): "left" | "right" => {
    const frame = page.current;
    const card = molecule.current;
    if (frame === null || card === null || spot === null) return "right";
    return spot.x + card.offsetWidth / 2 < frame.clientWidth / 2 ? "left" : "right";
  };
  const tuckSide = wide ? side() : "right";
  // Tucked, the copy slides off its side until only the arrow is left on screen. This is where its
  // left edge ends up; the slide itself is a transform, so the browser can animate it cheaply.
  const tuckedLeft = (): number => {
    const frame = page.current;
    const card = molecule.current;
    if (frame === null || card === null) return 0;
    return tuckSide === "left" ? TUCK_HANDLE - card.offsetWidth : frame.clientWidth - TUCK_HANDLE;
  };

  // Dragging the floating copy. It starts on pointer down because it is a drag, not a choice,
  // and it ends wherever the pointer lets go.
  const carryStart = (event: PointerEvent<HTMLDivElement>) => {
    if (!wide || tucked || spot === null || event.button !== 0) return;
    event.preventDefault(); // or the drag also selects the lesson's text underneath
    event.currentTarget.setPointerCapture?.(event.pointerId);
    carry.current = { pointer: event.pointerId, dx: event.clientX - spot.x, dy: event.clientY - spot.y };
    setCarrying(true);
  };
  const carryMove = (event: PointerEvent<HTMLDivElement>) => {
    const held = carry.current;
    if (held === null || held.pointer !== event.pointerId) return;
    setSpot(kept(event.clientX - held.dx, event.clientY - held.dy));
  };
  const carryEnd = () => {
    carry.current = null;
    setCarrying(false);
  };

  // Dragging the corner makes the floating copy bigger or smaller. Only the width is set; the
  // height follows from the drawing's own shape, so the picture is never stretched.
  const growStart = (event: PointerEvent<HTMLButtonElement>) => {
    const stage = svg.current?.parentElement;
    const card = molecule.current;
    if (stage === null || stage === undefined || card === null || event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    // The most it may grow: as wide as the board, or as wide as makes it as tall as the board.
    const most = Math.min(stage.offsetWidth - EDGE * 2, ((stage.offsetHeight - EDGE * 2) * card.offsetWidth) / Math.max(1, card.offsetHeight));
    grow.current = { pointer: event.pointerId, x: event.clientX, width: card.offsetWidth, most };
    setCarrying(true);
  };
  const growMove = (event: PointerEvent<HTMLButtonElement>) => {
    const held = grow.current;
    if (held === null || held.pointer !== event.pointerId) return;
    setWidth(Math.round(Math.max(SMALLEST, Math.min(held.most, held.width + event.clientX - held.x))));
  };
  const growEnd = () => {
    grow.current = null;
    setCarrying(false);
  };

  // Upright: dragging the bar under the molecule gives it more or less of the screen.
  const shareTo = (clientY: number) => {
    const frame = page.current?.getBoundingClientRect();
    if (frame === undefined || frame.height === 0) return;
    setShare(Math.max(SHARE_MIN, Math.min(SHARE_MAX, (clientY - frame.top) / frame.height)));
  };
  const shareStart = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    sharing.current = event.pointerId;
  };
  const shareKeys = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    event.preventDefault();
    setShare((old) => Math.max(SHARE_MIN, Math.min(SHARE_MAX, old + (event.key === "ArrowDown" ? 0.04 : -0.04))));
  };

  /* ---------------------------------------------------------------- */
  /* Drawing                                                            */
  /* ---------------------------------------------------------------- */

  /** A pointer event's place on the board, in the drawing's own units. */
  const place = (event: { readonly clientX: number; readonly clientY: number }): BoardPoint => {
    const box = svg.current?.getBoundingClientRect();
    return toBoard(viewRef.current, event.clientX - (box?.left ?? 0), event.clientY - (box?.top ?? 0));
  };
  /** The same, with a pressure: the pen's own, or the hand's speed standing in for it. */
  const inkPoint = (event: globalThis.PointerEvent): InkPoint => {
    const held = gesture.current!;
    const { x, y } = place(event);
    const p = inkPressure(event.pointerType, event.pressure, held.last, x, y, event.timeStamp);
    held.last = { x, y, t: event.timeStamp, p };
    return { x, y, p };
  };
  // Reaches are in CSS px, so they are divided by the zoom to mean the same on a shrunken drawing.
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

  const down = (event: PointerEvent<SVGSVGElement>) => {
    if (event.button !== 0 || gesture.current !== null) return;
    if (event.pointerType === "pen") penSeen.current = true;
    else if (event.pointerType === "touch" && penSeen.current) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    const at = place(event);
    const held = { pointer: event.pointerId, kind: "pen" as GestureKind, start: at, at, points: [] as InkPoint[], erased: false, last: null };
    gesture.current = held;
    if (tool === "pen") {
      held.points.push(inkPoint(event.nativeEvent));
      setLive([...held.points]);
      if (boardRef.current.selected.length > 0) apply(selectNone(boardRef.current));
    } else if (tool === "eraser" || tool === "rub") {
      held.kind = tool;
      erase(at);
    } else {
      // Select. A press inside the dashed box picks the selection up; anywhere else starts a loop.
      const now = boardRef.current;
      const box = boxOf(now.strokes.filter((stroke) => now.selected.includes(stroke.id)));
      const pad = reach(TAP_REACH);
      const inside = box !== null && at.x >= box.x - pad && at.x <= box.x + box.w + pad && at.y >= box.y - pad && at.y <= box.y + box.h + pad;
      held.kind = inside ? "move" : "loop";
      if (!inside) setLoop([at]);
    }
  };

  const move = (event: PointerEvent<SVGSVGElement>) => {
    const held = gesture.current;
    if (held === null || held.pointer !== event.pointerId) return;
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
    const held = gesture.current;
    if (held === null || held.pointer !== event.pointerId) return;
    gesture.current = null;
    setLive(null);
    setLoop(null);
    setDrag(null);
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

  return createPortal(
    <div ref={page} className="wb" role="dialog" aria-modal="true" aria-label="Whiteboard" tabIndex={-1} data-wide={wide ? "" : undefined} data-tool={tool} style={{ "--wb-mol": `${(share * 100).toFixed(1)}dvh` } as CSSProperties} onKeyDown={keys}>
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

      {/* Undo and Redo sit apart from the tools: upright they go between Close and Save, where a phone has room. */}
      <div className="wb-history" role="group" aria-label="Undo and redo">
        <Key icon="undo" label="Undo" hint="Undo (Ctrl or Cmd + Z)" disabled={!canUndo(board)} onPress={() => apply(undo(boardRef.current))} />
        <Key icon="redo" label="Redo" hint="Redo (Shift + Ctrl or Cmd + Z)" disabled={!canRedo(board)} onPress={() => apply(redo(boardRef.current))} />
      </div>

      <button type="button" className="wb-save" onClick={() => onSave(inkOf(boardRef.current))}>
        Save
      </button>

      <div className="wb-stage">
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
          </p>
        ) : null}
      </div>

      {/* The molecule. Upright it is the top third; on a wide screen it floats over the board. */}
      <div
        ref={molecule}
        className="wb-mol"
        data-side={tuckSide}
        data-tucked={wide && tucked ? "" : undefined}
        data-carrying={carrying ? "" : undefined}
        style={
          wide && spot !== null && width !== null
            ? { left: spot.x, top: spot.y, width, transform: tucked ? `translateX(${tuckedLeft() - spot.x}px)` : undefined }
            : wide && width !== null
              ? { width }
              : undefined
        }
      >
        <div className="wb-mol__paper" onPointerDown={carryStart} onPointerMove={carryMove} onPointerUp={carryEnd} onPointerCancel={carryEnd}>
          {figure}
        </div>
        {wide ? (
          <button
            type="button"
            className="wb-mol__tuck"
            aria-label={tucked ? "Bring the molecule back" : "Tuck the molecule to the side"}
            title={tucked ? "Bring the molecule back" : "Tuck the molecule to the side"}
            aria-expanded={!tucked}
            onClick={() => setTucked(!tucked)}
          >
            <Icon name="tuck" size={18} />
          </button>
        ) : null}
        {wide && !tucked ? (
          <button
            type="button"
            className="wb-mol__grow"
            aria-label="Drag to make the molecule bigger or smaller"
            title="Drag to resize"
            onPointerDown={growStart}
            onPointerMove={growMove}
            onPointerUp={growEnd}
            onPointerCancel={growEnd}
          >
            <Icon name="grow" size={16} />
          </button>
        ) : null}
      </div>

      {/* Upright only: the bar between the molecule and the tools. Drag it, or use the up and down arrow keys. */}
      {wide ? null : (
        <div
          className="wb-divider"
          role="separator"
          aria-orientation="horizontal"
          aria-label="Drag to give the molecule more or less room"
          aria-valuemin={Math.round(SHARE_MIN * 100)}
          aria-valuemax={Math.round(SHARE_MAX * 100)}
          aria-valuenow={Math.round(share * 100)}
          tabIndex={0}
          title="Drag to resize"
          onPointerDown={shareStart}
          onPointerMove={(event) => (sharing.current === event.pointerId ? shareTo(event.clientY) : undefined)}
          onPointerUp={() => (sharing.current = null)}
          onPointerCancel={() => (sharing.current = null)}
          onKeyDown={shareKeys}
        />
      )}
    </div>,
    document.body,
  );
}
