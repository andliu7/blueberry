/**
 * The lesson whiteboard's drawing model (owner, 13 Dec 2026: "clear undo, redo,
 * clear, eraser, and select"). The board is plain data, so every tool is held
 * here without a screen:
 *   1. the pen adds a line, and an empty line adds nothing;
 *   2. the line eraser takes whole lines, the point eraser only the part under
 *      it (cutting a line in two), and one drag of either is one Undo;
 *   3. Select picks by a tap or a loop, moves and deletes;
 *   4. Undo, Redo and Clear, with Clear undoable and a new line emptying Redo;
 *   5. a drawing stays on screen when the board changes shape;
 *   6. Save keeps a drawing per question, and an empty one leaves nothing;
 *   7. the zoom (17 Dec 2026): zooming keeps the spot under the finger or
 *      cursor still, stops at its limits, a pinch zooms and pans at once, the
 *      dotted paper moves with the ink, and a wheel event is read as a zoom
 *      or a pan the way the hand meant it.
 *
 * It lives in this folder, not beside the code in beats/whiteboard, because
 * vitest.config.ts only runs tests from src/game/test.
 */
import { describe, expect, it } from "vitest";

import type { InkStroke } from "../cards/drill/sketch";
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
  GRID,
  gridFor,
  HISTORY_LIMIT,
  inkOf,
  insideLoop,
  moveSelected,
  panBy,
  pinchView,
  PLAIN_VIEW,
  redo,
  rubAt,
  rubStroke,
  selectAt,
  selectLasso,
  selectNone,
  strokesAt,
  toBoard,
  undo,
  wheelIntent,
  zoomAt,
  ZOOM_MAX,
  ZOOM_MIN,
  type BoardView,
} from "../beats/whiteboard/board";
import { drawingFor, saveDrawing, watchDrawings } from "../beats/whiteboard/drawings";

/** A straight line of points from one place to another. */
function line(x0: number, y0: number, x1: number, y1: number, steps = 10): InkStroke {
  return Array.from({ length: steps + 1 }, (_, i) => ({ x: x0 + ((x1 - x0) * i) / steps, y: y0 + ((y1 - y0) * i) / steps, p: 0.5 }));
}

const A = line(0, 0, 100, 0); // along the top
const B = line(0, 50, 100, 50); // across the middle
const C = line(200, 0, 200, 100); // off to the right, upright

const three = () => addStroke(addStroke(addStroke(emptyBoard(), A), B), C);

describe("the pen", () => {
  it("adds a line with a number of its own, on top of the earlier ones", () => {
    const board = three();
    expect(board.strokes.map((stroke) => stroke.id)).toEqual([1, 2, 3]);
    expect(inkOf(board)).toEqual([A, B, C]);
  });

  it("adds nothing for an empty line, and leaves Undo alone", () => {
    const board = emptyBoard();
    expect(addStroke(board, [])).toBe(board);
    expect(canUndo(board)).toBe(false);
  });

  it("opens on saved lines with nothing to undo", () => {
    const board = emptyBoard([A, [], B]);
    expect(inkOf(board)).toEqual([A, B]);
    expect(canUndo(board)).toBe(false);
    // A new line must not reuse a saved line's number.
    expect(addStroke(board, C).strokes.map((stroke) => stroke.id)).toEqual([1, 2, 3]);
  });
});

describe("the line eraser", () => {
  it("takes the whole line under the point and leaves the rest", () => {
    const board = eraseAt(three(), { x: 50, y: 52 }, 5);
    expect(inkOf(board)).toEqual([A, C]);
  });

  it("finds a line between its points, not only on them", () => {
    const sparse = addStroke(emptyBoard(), [
      { x: 0, y: 0, p: 0.5 },
      { x: 100, y: 0, p: 0.5 },
    ]);
    expect(strokesAt(sparse, { x: 50, y: 3 }, 5)).toEqual([1]);
    expect(strokesAt(sparse, { x: 50, y: 9 }, 5)).toEqual([]);
  });

  it("finds a single dot", () => {
    const dot = addStroke(emptyBoard(), [{ x: 10, y: 10, p: 0.5 }]);
    expect(strokesAt(dot, { x: 12, y: 10 }, 5)).toEqual([1]);
  });

  it("returns the very same board when nothing is under the point", () => {
    const board = three();
    expect(eraseAt(board, { x: 500, y: 500 }, 5)).toBe(board);
  });

  it("makes one drag over several lines a single Undo", () => {
    const start = three();
    const first = eraseAt(start, { x: 50, y: 0 }, 5);
    const second = eraseAt(first, { x: 50, y: 50 }, 5, true);
    expect(inkOf(second)).toEqual([C]);
    expect(inkOf(undo(second))).toEqual([A, B, C]);
  });

  it("drops an erased line from the selection", () => {
    const board = eraseAt(selectAt(three(), { x: 50, y: 0 }, 5), { x: 50, y: 0 }, 5);
    expect(board.selected).toEqual([]);
  });
});

describe("the point eraser", () => {
  it("cuts a hole in the middle of a line and leaves both sides as lines of their own", () => {
    const board = rubAt(addStroke(emptyBoard(), A), { x: 50, y: 0 }, 10);
    expect(board.strokes.length).toBe(2);
    const [left, right] = board.strokes;
    // Nothing is left inside the rubber's reach, and the far ends are untouched.
    for (const stroke of board.strokes) for (const point of stroke.points) expect(Math.abs(point.x - 50)).toBeGreaterThan(10);
    expect(left!.points[0]).toEqual({ x: 0, y: 0, p: 0.5 });
    expect(right!.points[right!.points.length - 1]).toEqual({ x: 100, y: 0, p: 0.5 });
    // The hole is about as wide as the rubber, not as wide as the gap between two drawn points.
    expect(left!.points[left!.points.length - 1]!.x).toBeGreaterThan(30);
    expect(right!.points[0]!.x).toBeLessThan(70);
    // The two halves get numbers no line has had.
    expect(board.strokes.map((stroke) => stroke.id)).toEqual([2, 3]);
  });

  it("cuts a line drawn with only two far apart points", () => {
    const sparse: InkStroke = [
      { x: 0, y: 0, p: 0.2 },
      { x: 100, y: 0, p: 0.8 },
    ];
    const pieces = rubStroke(sparse, { x: 50, y: 0 }, 5);
    expect(pieces.length).toBe(2);
    expect(pieces[0]![pieces[0]!.length - 1]!.x).toBeLessThan(45);
    expect(pieces[0]![pieces[0]!.length - 1]!.x).toBeGreaterThan(40);
    // Pressure is carried across the filled-in points.
    expect(pieces[1]![0]!.p).toBeGreaterThan(0.5);
  });

  it("shortens a line rubbed at its end, without making a second line", () => {
    const board = rubAt(addStroke(emptyBoard(), A), { x: 100, y: 0 }, 10);
    expect(board.strokes.length).toBe(1);
    expect(Math.max(...board.strokes[0]!.points.map((point) => point.x))).toBeLessThan(90);
  });

  it("removes a dot, or a line that is wholly under the rubber", () => {
    const dot = addStroke(emptyBoard(), [{ x: 10, y: 10, p: 0.5 }]);
    expect(rubAt(dot, { x: 11, y: 10 }, 5).strokes).toEqual([]);
    const short = addStroke(emptyBoard(), line(0, 0, 4, 0, 4));
    expect(rubAt(short, { x: 2, y: 0 }, 10).strokes).toEqual([]);
  });

  it("leaves the other lines exactly as they were", () => {
    const board = rubAt(three(), { x: 50, y: 0 }, 10);
    expect(board.strokes.find((stroke) => stroke.id === 2)!.points).toBe(B);
    expect(board.strokes.find((stroke) => stroke.id === 3)!.points).toBe(C);
  });

  it("returns the very same board when it touches nothing", () => {
    const board = three();
    expect(rubAt(board, { x: 500, y: 500 }, 10)).toBe(board);
    expect(rubStroke(A, { x: 500, y: 500 }, 10)[0]).toBe(A);
  });

  it("makes one rub across two lines a single Undo, and Redo repeats it", () => {
    const start = three();
    const first = rubAt(start, { x: 50, y: 0 }, 10);
    const second = rubAt(first, { x: 50, y: 50 }, 10, true);
    expect(second.strokes.length).toBe(5);
    expect(second.past.length).toBe(start.past.length + 1);
    const back = undo(second);
    expect(inkOf(back)).toEqual([A, B, C]);
    expect(redo(back).strokes.length).toBe(5);
    // A line drawn after the rub must not share a number with a piece.
    const ids = addStroke(second, line(0, 90, 90, 90)).strokes.map((stroke) => stroke.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("lets go of a selected line that was cut", () => {
    const board = rubAt(selectAt(three(), { x: 50, y: 0 }, 5), { x: 50, y: 0 }, 10);
    expect(board.selected).toEqual([]);
  });
});

describe("select", () => {
  it("picks the top line under a tap, and lets go on empty board", () => {
    const crossing = addStroke(three(), line(50, -20, 50, 20)); // drawn last, over A
    expect(selectAt(crossing, { x: 50, y: 0 }, 5).selected).toEqual([4]);
    expect(selectAt(crossing, { x: 400, y: 400 }, 5).selected).toEqual([]);
  });

  it("knows inside a loop from outside it", () => {
    const square = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
      { x: 0, y: 10 },
    ];
    expect(insideLoop({ x: 5, y: 5 }, square)).toBe(true);
    expect(insideLoop({ x: 15, y: 5 }, square)).toBe(false);
  });

  it("picks every line that is mostly inside the loop", () => {
    const loop = [
      { x: -10, y: -10 },
      { x: 110, y: -10 },
      { x: 110, y: 60 },
      { x: -10, y: 60 },
    ];
    expect(selectLasso(three(), loop).selected).toEqual([1, 2]);
    // A loop that only clips the end of a line does not take it.
    const clip = [
      { x: 80, y: -10 },
      { x: 110, y: -10 },
      { x: 110, y: 10 },
      { x: 80, y: 10 },
    ];
    expect(selectLasso(three(), clip).selected).toEqual([]);
  });

  it("moves only the selected lines, keeps them selected, and Undo puts them back", () => {
    const picked = selectAt(three(), { x: 50, y: 50 }, 5);
    const moved = moveSelected(picked, 10, -5);
    expect(moved.selected).toEqual([2]);
    expect(moved.strokes[1]!.points[0]).toEqual({ x: 10, y: 45, p: 0.5 });
    expect(moved.strokes[0]!.points).toBe(A);
    expect(inkOf(undo(moved))).toEqual([A, B, C]);
  });

  it("does nothing when asked to move with nothing selected, or by nothing", () => {
    const board = three();
    expect(moveSelected(board, 10, 10)).toBe(board);
    const picked = selectAt(board, { x: 50, y: 50 }, 5);
    expect(moveSelected(picked, 0, 0)).toBe(picked);
  });

  it("deletes the selection as one undoable step", () => {
    const gone = deleteSelected(selectAt(three(), { x: 50, y: 50 }, 5));
    expect(inkOf(gone)).toEqual([A, C]);
    expect(gone.selected).toEqual([]);
    expect(inkOf(undo(gone))).toEqual([A, B, C]);
  });

  it("selecting is not a step: Undo skips over it", () => {
    const picked = selectNone(selectAt(three(), { x: 50, y: 50 }, 5));
    expect(inkOf(undo(picked))).toEqual([A, B]);
  });
});

describe("undo, redo and clear", () => {
  it("walks back and forward through the lines", () => {
    const board = three();
    const back = undo(undo(board));
    expect(inkOf(back)).toEqual([A]);
    expect(canRedo(back)).toBe(true);
    expect(inkOf(redo(back))).toEqual([A, B]);
    expect(inkOf(redo(redo(back)))).toEqual([A, B, C]);
    expect(canRedo(redo(redo(back)))).toBe(false);
  });

  it("does nothing at either end", () => {
    const blank = emptyBoard();
    expect(undo(blank)).toBe(blank);
    const full = three();
    expect(redo(full)).toBe(full);
  });

  it("empties Redo when a new line is drawn after an Undo", () => {
    const board = addStroke(undo(three()), line(0, 90, 90, 90));
    expect(canRedo(board)).toBe(false);
    expect(board.strokes.length).toBe(3);
  });

  it("clears in one step that Undo reverses and Redo repeats", () => {
    const cleared = clearBoard(three());
    expect(cleared.strokes).toEqual([]);
    expect(inkOf(undo(cleared))).toEqual([A, B, C]);
    expect(redo(undo(cleared)).strokes).toEqual([]);
  });

  it("does not add a step for clearing an empty board", () => {
    const blank = emptyBoard();
    expect(clearBoard(blank)).toBe(blank);
  });

  it("remembers a bounded number of steps", () => {
    let board = emptyBoard();
    for (let i = 0; i < HISTORY_LIMIT + 20; i++) board = addStroke(board, line(0, i, 10, i, 2));
    expect(board.past.length).toBe(HISTORY_LIMIT);
  });
});

describe("keeping the drawing on screen", () => {
  it("leaves a drawing that fits exactly where it is", () => {
    expect(fitView(three().strokes, 400, 300)).toBe(PLAIN_VIEW);
    expect(fitView([], 400, 300)).toBe(PLAIN_VIEW);
  });

  it("shrinks and centres one that does not fit, and never enlarges", () => {
    const board = three(); // 200 wide, 100 tall
    const view = fitView(board.strokes, 132, 300, 16);
    expect(view.scale).toBeCloseTo(0.5);
    const box = boxOf(board.strokes)!;
    // The drawing's box lands inside the smaller board, centred.
    expect(box.x * view.scale + view.tx).toBeCloseTo(16);
    expect((box.y + box.h / 2) * view.scale + view.ty).toBeCloseTo(150);
    // Slid off screen but small enough: moved back, at full size.
    const off = addStroke(emptyBoard(), line(500, 500, 550, 550));
    expect(fitView(off.strokes, 400, 300).scale).toBe(1);
  });

  it("turns a screen point back into the drawing's own units", () => {
    const view = { scale: 0.5, tx: 16, ty: 100 };
    expect(toBoard(view, 16, 100)).toEqual({ x: 0, y: 0 });
    expect(toBoard(view, 66, 150)).toEqual({ x: 100, y: 100 });
  });
});

describe("saving a drawing for a question", () => {
  it("keeps one drawing per question and tells the card", () => {
    const question = {};
    let told = 0;
    const stop = watchDrawings(() => told++);
    expect(drawingFor(question)).toBeNull();
    saveDrawing(question, [A]);
    saveDrawing("beat-1", [B]);
    expect(drawingFor(question)).toEqual([A]);
    expect(drawingFor("beat-1")).toEqual([B]);
    expect(drawingFor({})).toBeNull();
    expect(told).toBe(2);
    stop();
    saveDrawing("beat-1", [C]);
    expect(told).toBe(2);
  });

  it("forgets the drawing when an empty board is saved, so no tab is left", () => {
    saveDrawing("beat-2", [A]);
    saveDrawing("beat-2", []);
    expect(drawingFor("beat-2")).toBeNull();
  });

  it("hands back the same list until the next save, so a card does not redraw for nothing", () => {
    saveDrawing("beat-3", [A]);
    expect(drawingFor("beat-3")).toBe(drawingFor("beat-3"));
  });
});

describe("zooming and panning the paper", () => {
  /** Where a point of the drawing lands on screen under a view. */
  const onScreen = (view: BoardView, x: number, y: number) => ({ x: x * view.scale + view.tx, y: y * view.scale + view.ty });

  it("keeps the spot under the cursor still while zooming in and out", () => {
    const start: BoardView = { scale: 1.5, tx: 30, ty: -20 };
    const under = toBoard(start, 120, 200);
    for (const factor of [2, 0.5, 1.25]) {
      const next = zoomAt(start, factor, 120, 200);
      expect(next.scale).toBeCloseTo(start.scale * factor);
      const back = onScreen(next, under.x, under.y);
      expect(back.x).toBeCloseTo(120);
      expect(back.y).toBeCloseTo(200);
    }
  });

  it("stops at the limits, and at a limit leaves the view untouched", () => {
    expect(zoomAt(PLAIN_VIEW, 100, 0, 0).scale).toBe(ZOOM_MAX);
    expect(zoomAt(PLAIN_VIEW, 0.001, 0, 0).scale).toBe(ZOOM_MIN);
    const most: BoardView = { scale: ZOOM_MAX, tx: 5, ty: 5 };
    expect(zoomAt(most, 2, 50, 50)).toBe(most);
  });

  it("pans by screen px at any zoom, and a pan by nothing is no change", () => {
    expect(panBy({ scale: 2, tx: 10, ty: 10 }, 5, -7)).toEqual({ scale: 2, tx: 15, ty: 3 });
    expect(panBy(PLAIN_VIEW, 0, 0)).toBe(PLAIN_VIEW);
  });

  it("zooms a pinch by how far the fingers spread, and keeps the point between them between them", () => {
    const start: BoardView = { scale: 1, tx: 0, ty: 0 };
    // Fingers 100 px apart around (150, 100), spread to 200 px apart around (180, 140).
    const next = pinchView(start, { x: 100, y: 100 }, { x: 200, y: 100 }, { x: 80, y: 140 }, { x: 280, y: 140 });
    expect(next.scale).toBeCloseTo(2);
    const middle = onScreen(next, 150, 100);
    expect(middle.x).toBeCloseTo(180);
    expect(middle.y).toBeCloseTo(140);
    // Two fingers sliding together without spreading: a pure pan.
    const slide = pinchView(start, { x: 0, y: 0 }, { x: 100, y: 0 }, { x: 10, y: 20 }, { x: 110, y: 20 });
    expect(slide).toEqual({ scale: 1, tx: 10, ty: 20 });
  });

  it("clamps a pinch at the zoom limits", () => {
    expect(pinchView(PLAIN_VIEW, { x: 0, y: 0 }, { x: 10, y: 0 }, { x: 0, y: 0 }, { x: 1000, y: 0 }).scale).toBe(ZOOM_MAX);
    expect(pinchView(PLAIN_VIEW, { x: 0, y: 0 }, { x: 1000, y: 0 }, { x: 0, y: 0 }, { x: 10, y: 0 }).scale).toBe(ZOOM_MIN);
  });

  it("moves the dots with the ink, and keeps them neither crowded nor sparse", () => {
    expect(gridFor(PLAIN_VIEW)).toEqual({ size: GRID, x: 0, y: 0 });
    // Slid by 25 px: the dots slide too, wrapped to within one gap.
    expect(gridFor({ scale: 1, tx: 25, ty: -5 })).toEqual({ size: GRID, x: 5, y: 15 });
    for (const scale of [ZOOM_MIN, 0.4, 0.7, 1, 1.6, 2.5, ZOOM_MAX]) {
      const { size } = gridFor({ scale, tx: 0, ty: 0 });
      expect(size).toBeGreaterThanOrEqual(12);
      expect(size).toBeLessThanOrEqual(48);
      // Every gap is the base gap at this zoom, doubled or halved a whole number of times, so the dots stay on one lattice.
      expect(Math.log2(size / (GRID * scale)) % 1).toBeCloseTo(0);
    }
  });

  it("reads a trackpad pinch and a mouse wheel as zoom, a trackpad scroll as a pan", () => {
    const plain = { deltaX: 0, deltaY: 0, deltaMode: 0, ctrlKey: false, metaKey: false, shiftKey: false };
    // A trackpad pinch arrives with Ctrl held. Spreading the fingers (negative delta) zooms in.
    const pinchOut = wheelIntent({ ...plain, deltaY: -8, ctrlKey: true });
    expect(pinchOut.kind).toBe("zoom");
    if (pinchOut.kind === "zoom") expect(pinchOut.factor).toBeGreaterThan(1);
    // A mouse wheel notch toward the user zooms out.
    const notch = wheelIntent({ ...plain, deltaY: 100 });
    expect(notch.kind).toBe("zoom");
    if (notch.kind === "zoom") expect(notch.factor).toBeLessThan(1);
    expect(wheelIntent({ ...plain, deltaY: 3, deltaMode: 1 }).kind).toBe("zoom");
    // Two fingers sliding on a trackpad: small, uneven steps, so the paper pans the other way.
    expect(wheelIntent({ ...plain, deltaX: 4.5, deltaY: -12.25 })).toEqual({ kind: "pan", dx: -4.5, dy: 12.25 });
    // Shift and the wheel: sideways.
    expect(wheelIntent({ ...plain, deltaY: 100, shiftKey: true })).toEqual({ kind: "pan", dx: -100, dy: 0 });
  });
});
