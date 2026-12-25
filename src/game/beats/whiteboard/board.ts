/**
 * The whiteboard's drawing, as plain data and pure functions, so a test can pin
 * every tool without a screen (owner, 13 Dec 2026: "a whiteboard you can draw on
 * with your finger or pen ... clear undo, redo, clear, eraser, and select").
 *
 * A board is the strokes on the page now, the pages before it (for Undo), the
 * pages undone (for Redo), and which strokes are selected. Every tool is a
 * function from one board to the next; nothing here is changed in place.
 *
 * Where you see it: the whiteboard that opens from a question's molecule card.
 * Points to: ../../cards/drill/sketch.ts, for the shape of a pen point only.
 * Used by: Whiteboard.tsx (the screen), InkLayer.tsx and PenPanel.tsx (the pen
 * panel, straight over a question), drawings.ts (what is kept) and
 * src/game/test/whiteboardBoard.test.ts.
 * Stored in: nothing.
 */
import type { InkPoint, InkStroke } from "../../cards/drill/sketch";

/** The pen panel's four colours, by name. Each name has a light and a dark value in pen.css. */
export const INK_COLORS = ["ink", "blue", "red", "green"] as const;
export type InkColor = (typeof INK_COLORS)[number];

/** One pen line with a number of its own, so it can be selected, moved and erased. */
export interface BoardStroke {
  readonly id: number;
  readonly points: InkStroke;
  /** Absent means the page's own ink, which is all the whiteboard draws with. */
  readonly color?: InkColor;
}

/** The whole whiteboard at one moment. */
export interface Board {
  /** The strokes on the page now, oldest first (a later stroke is drawn on top). */
  readonly strokes: readonly BoardStroke[];
  /** Earlier pages, oldest first. Undo takes the last one. */
  readonly past: readonly (readonly BoardStroke[])[];
  /** Pages that were undone, nearest first. Redo takes the first one. */
  readonly future: readonly (readonly BoardStroke[])[];
  /** The ids of the selected strokes. */
  readonly selected: readonly number[];
  /** The number the next new stroke gets. */
  readonly nextId: number;
}

/** A point on the board, without pressure. */
export interface BoardPoint {
  readonly x: number;
  readonly y: number;
}

/** The most pages Undo remembers. A long sketch should not grow without end. */
export const HISTORY_LIMIT = 200;

/** A board with nothing on it, or one opened on strokes that were saved earlier. */
export function emptyBoard(saved: readonly InkStroke[] = []): Board {
  const strokes = saved.filter((points) => points.length > 0).map((points, index) => ({ id: index + 1, points }));
  return { strokes, past: [], future: [], selected: [], nextId: strokes.length + 1 };
}

/** Just the pen lines, for saving and for drawing a small copy. */
export function inkOf(board: Board): readonly InkStroke[] {
  return board.strokes.map((stroke) => stroke.points);
}

/** Put a new page on the board and remember the old one for Undo. Redo is emptied, as in any editor. */
function commit(board: Board, strokes: readonly BoardStroke[], selected: readonly number[], nextId = board.nextId): Board {
  return { strokes, past: [...board.past, board.strokes].slice(-HISTORY_LIMIT), future: [], selected, nextId };
}

/**
 * Replace the page without adding an Undo step. Used while one gesture keeps
 * changing the page (an eraser dragged over five lines), so that the whole
 * gesture is one Undo.
 */
function amend(board: Board, strokes: readonly BoardStroke[], selected: readonly number[]): Board {
  return { ...board, strokes, selected };
}

/** Pen up: add the finished line. An empty line changes nothing. */
export function addStroke(board: Board, points: InkStroke, color?: InkColor): Board {
  if (points.length === 0) return board;
  const stroke: BoardStroke = color === undefined ? { id: board.nextId, points } : { id: board.nextId, points, color };
  return commit(board, [...board.strokes, stroke], [], board.nextId + 1);
}

/** How far a point is from the straight piece between two others. */
function distanceToSegment(p: BoardPoint, a: BoardPoint, b: BoardPoint): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSquared = dx * dx + dy * dy;
  const t = lengthSquared === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lengthSquared));
  return Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t));
}

/** True when the point is within `radius` of the line anywhere along it. */
export function strokeNear(points: InkStroke, at: BoardPoint, radius: number): boolean {
  if (points.length === 1) return Math.hypot(points[0]!.x - at.x, points[0]!.y - at.y) <= radius;
  for (let i = 1; i < points.length; i++) if (distanceToSegment(at, points[i - 1]!, points[i]!) <= radius) return true;
  return false;
}

/** The ids of every stroke that passes within `radius` of the point, top stroke first. */
export function strokesAt(board: Board, at: BoardPoint, radius: number): readonly number[] {
  const hit: number[] = [];
  for (let i = board.strokes.length - 1; i >= 0; i--) if (strokeNear(board.strokes[i]!.points, at, radius)) hit.push(board.strokes[i]!.id);
  return hit;
}

/**
 * The line eraser: take every stroke under the point off the page. `sameGesture`
 * is true from the second removal of one drag onward, so the drag is one Undo.
 * Nothing under the point returns the same board, untouched.
 */
export function eraseAt(board: Board, at: BoardPoint, radius: number, sameGesture = false): Board {
  const hit = strokesAt(board, at, radius);
  if (hit.length === 0) return board;
  const strokes = board.strokes.filter((stroke) => !hit.includes(stroke.id));
  const selected = board.selected.filter((id) => !hit.includes(id));
  return sameGesture ? amend(board, strokes, selected) : commit(board, strokes, selected);
}

/** Add points along a line so that no two neighbours are further apart than `gap`. The shape does not change. */
function filledIn(points: InkStroke, gap: number): InkPoint[] {
  const out: InkPoint[] = [];
  for (let i = 0; i < points.length; i++) {
    const b = points[i]!;
    const a = points[i - 1];
    if (a !== undefined) {
      const steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / gap);
      for (let k = 1; k < steps; k++) {
        const t = k / steps;
        out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, p: a.p + (b.p - a.p) * t });
      }
    }
    out.push(b);
  }
  return out;
}

/**
 * What is left of one line after the rubber passes over `at`: the pieces on
 * either side of the hole, in order. A line the rubber misses comes back as it
 * was (the very same list), so the caller can tell nothing happened.
 */
export function rubStroke(points: InkStroke, at: BoardPoint, radius: number): readonly InkStroke[] {
  if (!strokeNear(points, at, radius)) return [points];
  // A straight mouse line can have points far apart. Fill it in first, or the hole would be as
  // wide as the gap between two points and not as wide as the rubber.
  const dense = filledIn(points, Math.max(0.5, radius / 2));
  const pieces: InkPoint[][] = [];
  let piece: InkPoint[] = [];
  for (const point of dense) {
    if (Math.hypot(point.x - at.x, point.y - at.y) <= radius) {
      if (piece.length > 0) pieces.push(piece);
      piece = [];
    } else piece.push(point);
  }
  if (piece.length > 0) pieces.push(piece);
  // A single leftover point would draw as a stray dot beside the hole. Only a dot that was drawn as a dot stays one.
  return pieces.filter((part) => part.length > 1);
}

/**
 * The point eraser: rub out only the part of each line under the point. A line
 * cut in the middle becomes two lines, each with a new number. `sameGesture`
 * is as in eraseAt: one rub back and forth is one Undo.
 */
export function rubAt(board: Board, at: BoardPoint, radius: number, sameGesture = false): Board {
  let nextId = board.nextId;
  let changed = false;
  const gone: number[] = [];
  const strokes = board.strokes.flatMap((stroke) => {
    const pieces = rubStroke(stroke.points, at, radius);
    if (pieces.length === 1 && pieces[0] === stroke.points) return [stroke];
    changed = true;
    gone.push(stroke.id);
    return pieces.map((points) => ({ ...stroke, id: nextId++, points }));
  });
  if (!changed) return board;
  const selected = board.selected.filter((id) => !gone.includes(id));
  return sameGesture ? { ...amend(board, strokes, selected), nextId } : commit(board, strokes, selected, nextId);
}

/**
 * Drag an eraser from one place to another. The ground in between is covered in
 * short steps, so a fast swipe cannot jump over a line. `rub` is eraseAt or
 * rubAt; `sameGesture` is as there. The same board back means nothing was hit.
 */
export function sweep(board: Board, from: BoardPoint, to: BoardPoint, radius: number, rub: typeof eraseAt, sameGesture: boolean): Board {
  const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / (radius / 2)));
  let next = board;
  for (let k = 1; k <= steps; k++) {
    const at = { x: from.x + ((to.x - from.x) * k) / steps, y: from.y + ((to.y - from.y) * k) / steps };
    next = rub(next, at, radius, sameGesture || next !== board);
  }
  return next;
}

/** Select: a tap picks the top stroke under the finger, a tap on empty board lets go of the selection. */
export function selectAt(board: Board, at: BoardPoint, radius: number): Board {
  const top = strokesAt(board, at, radius)[0];
  return { ...board, selected: top === undefined ? [] : [top] };
}

/** True when the point is inside the closed loop (even-odd rule). */
export function insideLoop(point: BoardPoint, loop: readonly BoardPoint[]): boolean {
  let inside = false;
  for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
    const a = loop[i]!;
    const b = loop[j]!;
    if (a.y > point.y !== b.y > point.y && point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** Select: a lasso picks every stroke with more than half of its points inside the loop. */
export function selectLasso(board: Board, loop: readonly BoardPoint[]): Board {
  if (loop.length < 3) return { ...board, selected: [] };
  const selected = board.strokes
    .filter((stroke) => stroke.points.filter((point) => insideLoop(point, loop)).length * 2 > stroke.points.length)
    .map((stroke) => stroke.id);
  return { ...board, selected };
}

/** Let go of the selection. */
export function selectNone(board: Board): Board {
  return board.selected.length === 0 ? board : { ...board, selected: [] };
}

/** Slide the selected strokes. They stay selected, so they can be nudged again. */
export function moveSelected(board: Board, dx: number, dy: number): Board {
  if (board.selected.length === 0 || (dx === 0 && dy === 0)) return board;
  const shift = (point: InkPoint): InkPoint => ({ x: point.x + dx, y: point.y + dy, p: point.p });
  const strokes = board.strokes.map((stroke) => (board.selected.includes(stroke.id) ? { ...stroke, points: stroke.points.map(shift) } : stroke));
  return commit(board, strokes, board.selected);
}

/** Take the selected strokes off the page. */
export function deleteSelected(board: Board): Board {
  if (board.selected.length === 0) return board;
  return commit(
    board,
    board.strokes.filter((stroke) => !board.selected.includes(stroke.id)),
    [],
  );
}

/** Wipe the page. It is an ordinary step, so Undo brings everything back. */
export function clearBoard(board: Board): Board {
  if (board.strokes.length === 0) return board;
  return commit(board, [], []);
}

export const canUndo = (board: Board): boolean => board.past.length > 0;
export const canRedo = (board: Board): boolean => board.future.length > 0;

/** Step back one page. The selection is dropped: a selected stroke may not exist on the older page. */
export function undo(board: Board): Board {
  const previous = board.past[board.past.length - 1];
  if (previous === undefined) return board;
  return { ...board, strokes: previous, past: board.past.slice(0, -1), future: [board.strokes, ...board.future], selected: [] };
}

/** Step forward again after an Undo. */
export function redo(board: Board): Board {
  const next = board.future[0];
  if (next === undefined) return board;
  return { ...board, strokes: next, past: [...board.past, board.strokes], future: board.future.slice(1), selected: [] };
}

/** The box around some strokes, or null when there are none. */
export function boxOf(strokes: readonly BoardStroke[]): { readonly x: number; readonly y: number; readonly w: number; readonly h: number } | null {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const stroke of strokes)
    for (const point of stroke.points) {
      x0 = Math.min(x0, point.x);
      y0 = Math.min(y0, point.y);
      x1 = Math.max(x1, point.x);
      y1 = Math.max(y1, point.y);
    }
  if (!Number.isFinite(x0)) return null;
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** How the drawing is placed on the screen: drawn at `scale`, then slid by `tx`, `ty`. */
export interface BoardView {
  readonly scale: number;
  readonly tx: number;
  readonly ty: number;
}

export const PLAIN_VIEW: BoardView = { scale: 1, tx: 0, ty: 0 };

/**
 * Keep a drawing on screen when the board changes shape (the phone is turned,
 * or a saved drawing is opened on a smaller board). A drawing that already
 * fits is left exactly where it is. One that does not is shrunk if it must be,
 * never enlarged, and centred.
 */
export function fitView(strokes: readonly BoardStroke[], width: number, height: number, margin = 16): BoardView {
  const box = boxOf(strokes);
  if (box === null || width <= 0 || height <= 0) return PLAIN_VIEW;
  if (box.x >= 0 && box.y >= 0 && box.x + box.w <= width && box.y + box.h <= height) return PLAIN_VIEW;
  const scale = Math.min(1, (width - margin * 2) / Math.max(1, box.w), (height - margin * 2) / Math.max(1, box.h));
  return { scale, tx: (width - box.w * scale) / 2 - box.x * scale, ty: (height - box.h * scale) / 2 - box.y * scale };
}

/** A point on the screen, turned back into the drawing's own units. */
export function toBoard(view: BoardView, x: number, y: number): BoardPoint {
  return { x: (x - view.tx) / view.scale, y: (y - view.ty) / view.scale };
}

/* ------------------------------------------------------------------ */
/* Zoom and pan (owner, 17 Dec 2026: "make the background the dotted   */
/* so people can just zoom in and out on the background")             */
/* ------------------------------------------------------------------ */

/** The furthest out and the furthest in the board zooms. */
export const ZOOM_MIN = 0.25;
export const ZOOM_MAX = 4;
/** One press of the + or − button zooms by this much. */
export const ZOOM_STEP = 1.25;

const clampScale = (scale: number) => Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, scale));

/**
 * Zoom by `factor` about one screen point, the way a map does: the bit of the
 * drawing under that point stays under it. The zoom stops at ZOOM_MIN and
 * ZOOM_MAX; at a limit the board is left exactly as it was.
 */
export function zoomAt(view: BoardView, factor: number, x: number, y: number): BoardView {
  const scale = clampScale(view.scale * factor);
  if (scale === view.scale) return view;
  const k = scale / view.scale;
  return { scale, tx: x - (x - view.tx) * k, ty: y - (y - view.ty) * k };
}

/** Slide the whole drawing by a number of screen px. */
export function panBy(view: BoardView, dx: number, dy: number): BoardView {
  if (dx === 0 && dy === 0) return view;
  return { scale: view.scale, tx: view.tx + dx, ty: view.ty + dy };
}

/**
 * Two fingers: `start` is the view when both were down, `a0` and `b0` where
 * they were then, `a1` and `b1` where they are now. Spreading them zooms by
 * how much further apart they are, and the point of the drawing that was
 * between them follows the point between them now, so a pinch also pans.
 */
export function pinchView(start: BoardView, a0: BoardPoint, b0: BoardPoint, a1: BoardPoint, b1: BoardPoint): BoardView {
  const before = Math.max(1, Math.hypot(b0.x - a0.x, b0.y - a0.y));
  const after = Math.max(1, Math.hypot(b1.x - a1.x, b1.y - a1.y));
  const scale = clampScale(start.scale * (after / before));
  const anchor = toBoard(start, (a0.x + b0.x) / 2, (a0.y + b0.y) / 2);
  return { scale, tx: (a1.x + b1.x) / 2 - anchor.x * scale, ty: (a1.y + b1.y) / 2 - anchor.y * scale };
}

/**
 * The dotted paper under the drawing, matched to the view: how far apart the
 * dots are on screen and where the first one sits. The dots move and spread
 * with the ink. Zoomed far out they would crowd into a grey wash, and far in
 * they would be lost, so the gap is doubled or halved to stay between
 * GRID_FEWEST and GRID_MOST px. Every dot still sits on the same lattice, so
 * nothing jumps sideways when the gap changes.
 */
export const GRID = 20;
const GRID_FEWEST = 12;
const GRID_MOST = 48;
export function gridFor(view: BoardView): { readonly size: number; readonly x: number; readonly y: number } {
  let size = GRID * view.scale;
  while (size < GRID_FEWEST) size *= 2;
  while (size > GRID_MOST) size /= 2;
  const wrap = (offset: number) => ((offset % size) + size) % size;
  return { size, x: wrap(view.tx), y: wrap(view.ty) };
}

/** The parts of a wheel event that say what the hand meant. */
export interface WheelInput {
  readonly deltaX: number;
  readonly deltaY: number;
  /** 0 for pixels, 1 for lines, 2 for pages, as the browser reports it. */
  readonly deltaMode: number;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly shiftKey: boolean;
}

/**
 * What one wheel event does on the board. A pinch on a trackpad arrives as a
 * wheel event with Ctrl held, and so does Ctrl with the mouse wheel: both
 * zoom. A mouse wheel on its own also zooms, as it does on a map. Two fingers
 * sliding on a trackpad scroll in small, uneven steps and pan the board
 * instead. A mouse wheel moves in whole notches (lines, or a round 100 or 120
 * px straight up or down), which is how the two are told apart. Shift with the
 * wheel pans sideways. `factor` is how much to zoom; `dx` and `dy` how far to
 * slide, in screen px.
 */
export function wheelIntent(input: WheelInput): { readonly kind: "zoom"; readonly factor: number } | { readonly kind: "pan"; readonly dx: number; readonly dy: number } {
  const unit = input.deltaMode === 1 ? 16 : input.deltaMode === 2 ? 400 : 1;
  const dx = input.deltaX * unit;
  const dy = input.deltaY * unit;
  if (input.shiftKey && !input.ctrlKey && !input.metaKey) return { kind: "pan", dx: -(dx === 0 ? dy : dx), dy: 0 };
  const pinch = input.ctrlKey || input.metaKey;
  const notch = input.deltaMode !== 0 || (input.deltaX === 0 && Math.abs(input.deltaY) >= 50 && Number.isInteger(input.deltaY));
  if (!pinch && !notch) return { kind: "pan", dx: -dx, dy: -dy };
  // A pinch reports small steps and a notch a big one; both are turned into a gentle, even zoom.
  const factor = Math.exp(-Math.max(-60, Math.min(60, dy)) * (pinch && !notch ? 0.01 : 0.002));
  return { kind: "zoom", factor };
}
