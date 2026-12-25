/**
 * The pen panel, on an iPad or a computer (owner, 25 Dec 2026: "on an ipad maybe you can click a pen
 * on the side and it opens up like the admin side panel thing almost but more
 * like a apps row or notability panel. and one of the settings lets you to turn
 * on the grid"; later the same day: "draw directly onto the page, undo, redo,
 * delete, etc. esp for ipads and computers").
 *
 * A pen button on the left edge opens a slim column of keys: Close, Answer,
 * Pen, Eraser, four colours, Undo, Redo, Clear, Grid. The student writes over the
 * question or in the margins beside it (InkLayer.tsx). Closing keeps the ink.
 *
 * WHY AN ANSWER KEY. One tap grades a question, so while a tool is on nothing
 * under the pen can be tapped. Answer (or Close) puts the pen away. A tap on an
 * answer with the pen on makes that key flash.
 *
 * THE GRID is squared paper behind the question, drawn as the lesson's own
 * background, so it never runs through words or a molecule. It shows while the
 * panel is open, and the choice is remembered on this device.
 *
 * The design and its open choices: documentation/designs/pen-panel.md. The
 * column's shape follows 21st.dev's vertical HeroUI Toolbar.
 *
 * Where you see it: a lesson question on an iPad or a computer, for example
 * #/app/lesson/u13-hemiacetal.
 * Points to: InkLayer.tsx (the sheet), board.ts, drawings.ts. Look: pen.css.
 * Used by: PenEntry.tsx.
 * Stored in: the ink in memory, through drawings.ts. The grid choice in
 * localStorage, "blueberry.penGrid".
 */
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { Eraser, Grid3x3, PenLine, Pointer, Redo2, Trash2, Undo2, X } from "lucide-react";

import { canRedo, canUndo, clearBoard, GRID, INK_COLORS, redo, undo, type Board, type InkColor } from "./board";
import { inkOver, keepInkOver, watchDrawings, type DrawingKey } from "./drawings";
import { InkLayer, type Column, type PenTool } from "./InkLayer";
import "./pen.css";

const GRID_KEY = "blueberry.penGrid";
/** How long the Answer key flashes, in ms. */
const FLASH_MS = 1600;

const COLOR_NAMES: Readonly<Record<InkColor, string>> = { ink: "Dark ink", blue: "Blue", red: "Red", green: "Green" };

function savedGrid(): boolean {
  try {
    return localStorage.getItem(GRID_KEY) === "on";
  } catch {
    return false; // Private mode: start without the grid.
  }
}

/** Where the question is, kept current as it scrolls, resizes or the iPad turns. Lines are measured from `pin`, or from the column when there is none. */
function useColumn(scroller: RefObject<HTMLElement | null>, pin: HTMLElement | null): Column | null {
  const [column, setColumn] = useState<Column | null>(null);
  useLayoutEffect(() => {
    const element = scroller.current;
    if (element === null) return;
    const measure = () => {
      const box = element.getBoundingClientRect();
      const spot = pin?.getBoundingClientRect() ?? { left: box.left, top: box.top - element.scrollTop };
      setColumn({ top: box.top, height: box.height, x: spot.left, y: spot.top });
    };
    measure();
    const watcher = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    watcher?.observe(element);
    // A hint that appears above the pinned picture pushes it down without resizing either box, so new content is watched for too.
    const added = pin?.parentElement == null ? null : new MutationObserver(measure);
    if (pin?.parentElement != null) added?.observe(pin.parentElement, { childList: true, subtree: true });
    element.addEventListener("scroll", measure, { passive: true });
    window.addEventListener("resize", measure);
    return () => {
      watcher?.disconnect();
      added?.disconnect();
      element.removeEventListener("scroll", measure);
      window.removeEventListener("resize", measure);
    };
  }, [scroller, pin]);
  return column;
}

/** One key: a picture over a short word. `off` greys it but keeps keyboard focus on it. */
function Key({ label, name, pressed, off = false, flash = false, onPress, children }: {
  readonly label: string;
  /** What a screen reader says. It starts with the word on the key. */
  readonly name: string;
  readonly pressed?: boolean;
  readonly off?: boolean;
  readonly flash?: boolean;
  readonly onPress: () => void;
  readonly children: ReactNode;
}) {
  return (
    <button
      type="button"
      className="pen-key"
      aria-label={name}
      aria-pressed={pressed}
      aria-disabled={off || undefined}
      data-flash={flash ? "true" : undefined}
      onClick={off ? undefined : onPress}
    >
      {children}
      <span aria-hidden>{label}</span>
    </button>
  );
}

export default function PenPanel({ inkKey, scroller, pin = null }: { readonly inkKey: DrawingKey; readonly scroller: RefObject<HTMLElement | null>; readonly pin?: HTMLElement | null }) {
  const [open, setOpen] = useState(false);
  const [tool, setTool] = useState<PenTool>("pen");
  const [color, setColor] = useState<InkColor>("ink");
  const [grid, setGrid] = useState(savedGrid);
  // Counts taps on an answer with the pen on. Not zero means the Answer key is flashing.
  const [flash, setFlash] = useState(0);
  const penSeen = useRef(false);
  const column = useColumn(scroller, pin);
  const opener = useRef<HTMLButtonElement | null>(null);
  const panel = useRef<HTMLDivElement | null>(null);

  // The drawing lives in drawings.ts, not here, so a new question shows its own ink at once.
  const board = useSyncExternalStore(watchDrawings, () => inkOver(inkKey));
  const change = (next: Board) => {
    if (next !== inkOver(inkKey)) keepInkOver(inkKey, next);
  };

  // The button and the panel swap places, so keyboard focus is handed from one to the other.
  const wasOpen = useRef(false);
  useEffect(() => {
    if (open === wasOpen.current) return;
    wasOpen.current = open;
    if (open) panel.current?.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus({ preventScroll: true });
    else opener.current?.focus({ preventScroll: true });
  }, [open]);

  useEffect(() => {
    if (flash === 0) return;
    const timer = window.setTimeout(() => setFlash(0), FLASH_MS);
    return () => window.clearTimeout(timer);
  }, [flash]);

  // Ctrl or Cmd with Z, for a computer or an iPad with a keyboard; with Shift it redoes. Listened for on the whole page, because the ink sheet never holds focus.
  useEffect(() => {
    if (!open) return;
    const keys = (event: globalThis.KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "z") return;
      if (event.target instanceof Element && event.target.closest("input, textarea, [role=dialog]") !== null) return;
      event.preventDefault();
      const now = inkOver(inkKey);
      keepInkOver(inkKey, event.shiftKey ? redo(now) : undo(now));
    };
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  }, [open, inkKey]);

  // The squared paper is the lesson's own background. Its lines slide with the question and line up with its column.
  const paper = open && grid && column !== null;
  const gridX = column?.x ?? 0;
  const gridY = column?.y ?? 0;
  useLayoutEffect(() => {
    const page = scroller.current?.closest<HTMLElement>(".beat-runner") ?? scroller.current?.parentElement;
    if (!paper || page == null) return;
    page.setAttribute("data-pen-grid", "");
    page.style.setProperty("--pen-grid", `${GRID}px`);
    page.style.setProperty("--pen-grid-at", `${gridX}px ${gridY}px`);
    return () => {
      page.removeAttribute("data-pen-grid");
      page.style.removeProperty("--pen-grid");
      page.style.removeProperty("--pen-grid-at");
    };
  }, [paper, gridX, gridY, scroller]);

  if (column === null) return null;

  const pickTool = (next: PenTool) => {
    setTool(next);
    setFlash(0);
  };
  const toggleGrid = () => {
    try {
      localStorage.setItem(GRID_KEY, grid ? "off" : "on");
    } catch {
      /* Private mode: the grid still changes, and is not remembered. */
    }
    setGrid(!grid);
  };
  const escape = (event: KeyboardEvent) => {
    if (event.key !== "Escape") return;
    event.stopPropagation();
    setOpen(false);
  };
  const bottom = column.top + column.height;

  return createPortal(
    <>
      <InkLayer
        // A new question starts a new sheet, so a line half drawn on the last one cannot land on this one.
        key={typeof inkKey === "string" ? inkKey : undefined}
        board={board}
        tool={open ? tool : "answer"}
        color={color}
        column={column}
        scroller={scroller}
        penSeen={penSeen}
        onChange={change}
        onTapAnswer={() => setFlash((count) => count + 1)}
      />
      {open ? (
        <div
          ref={panel}
          className="pen-panel"
          role="group"
          aria-label="Pen tools"
          style={{ "--pen-top": `${column.top + 8}px`, "--pen-bottom": `${bottom - 8}px` } as CSSProperties}
          onKeyDown={escape}
        >
          <button type="button" className="pen-key pen-key--close" aria-label="Close pen tools. Your ink stays." onClick={() => setOpen(false)}>
            <X size={20} aria-hidden />
          </button>
          <div className="pen-panel__group">
            <Key label="Answer" name="Answer: pen off, tap and scroll" pressed={tool === "answer"} flash={flash > 0} onPress={() => pickTool("answer")}>
              <Pointer size={20} aria-hidden />
            </Key>
            <Key label="Pen" name="Pen" pressed={tool === "pen"} onPress={() => pickTool("pen")}>
              <PenLine size={20} aria-hidden />
            </Key>
            <Key label="Eraser" name="Eraser" pressed={tool === "eraser"} onPress={() => pickTool("eraser")}>
              <Eraser size={20} aria-hidden />
            </Key>
          </div>
          <div className="pen-panel__group" role="group" aria-label="Pen color">
            {INK_COLORS.map((name) => (
              <button
                key={name}
                type="button"
                className="pen-color"
                aria-label={COLOR_NAMES[name]}
                aria-pressed={color === name}
                onClick={() => {
                  setColor(name);
                  pickTool("pen");
                }}
              >
                <span data-ink={name} aria-hidden />
              </button>
            ))}
          </div>
          <div className="pen-panel__group">
            <Key label="Undo" name="Undo" off={!canUndo(board)} onPress={() => change(undo(board))}>
              <Undo2 size={20} aria-hidden />
            </Key>
            <Key label="Redo" name="Redo" off={!canRedo(board)} onPress={() => change(redo(board))}>
              <Redo2 size={20} aria-hidden />
            </Key>
            <Key label="Clear" name="Clear all ink. Undo brings it back" off={board.strokes.length === 0} onPress={() => change(clearBoard(board))}>
              <Trash2 size={20} aria-hidden />
            </Key>
            <Key label="Grid" name="Grid" pressed={grid} onPress={toggleGrid}>
              <Grid3x3 size={20} aria-hidden />
            </Key>
          </div>
        </div>
      ) : (
        <button
          ref={opener}
          type="button"
          className="pen-dock"
          aria-label="Draw: open pen tools"
          style={{ "--pen-bottom": `${bottom - 8}px` } as CSSProperties}
          onClick={() => {
            setTool("pen");
            setOpen(true);
          }}
        >
          <PenLine size={22} aria-hidden />
          <span aria-hidden>Draw</span>
        </button>
      )}
      {/* Said aloud when an answer is tapped with the pen on. The flashing key says it to the eye. */}
      <p className="pen-said" role="status">
        {flash > 0 ? "The pen is on, so nothing was picked. Press Answer first." : ""}
      </p>
    </>,
    document.body,
  );
}
