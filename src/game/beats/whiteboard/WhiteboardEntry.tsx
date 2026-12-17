/**
 * The way into the whiteboard from a question's molecule card, and the way the
 * saved drawing comes back onto that card (owner, 13 Dec 2026: "the reactant, I
 * want to be able to click into that; there should be a light grey sign ...
 * when you go back to the main page you can swipe out the top card to show your
 * drawing and pick the closest answer").
 *
 * It wraps the card's own drawing and adds three things on top of it:
 *   1. a small grey expand mark in the top corner. One tap on it, or anywhere
 *      on the card, opens the whiteboard. One tap and not two: a double tap is
 *      hard to find and would hold up every single tap while it waits.
 *   2. after Save, a small "Your drawing" tab. Tapping it, or swiping the card
 *      sideways, slides the drawing over the molecule and back.
 *   3. the whiteboard itself, loaded only when it is first opened.
 *
 * WHICH CARDS GET IT. The same card is also drawn in help sheets, worked
 * examples and the admin viewer, where drawing makes no sense. So unless the
 * caller says so with `draw`, the card switches this on only when it sits
 * directly above a question's answer options. That check reads the page once,
 * after the card is placed. It is a stand-in: the question screen can pass
 * `draw` and `drawKey` itself and the check is then skipped.
 *
 * A TAP-THE-ATOM QUESTION IS THE ONE EXCEPTION (14 Dec 2026). There the
 * drawing itself carries the answer buttons, one on each atom
 * (../mcq/AtomPickCard.tsx), so a tap on the card must not open the board or
 * every answer would. That card passes `ownButtons`: only the expand mark
 * opens the board, and the drawing is no longer hidden from a screen reader as
 * a whole, because the buttons inside it have to be reachable.
 *
 * Where you see it: any lesson question with a molecule above the options, for
 * example #/app/lesson/u13-hemiacetal.
 * Points to: Whiteboard.tsx (the board, loaded on demand), drawings.ts (what
 * Save keeps), ../../cards/drill/sketch.ts (turns pen points into ink shapes).
 * Its look is in entry.css.
 * Used by: ../mcq/McqVisualCard.tsx, ../mcq/AtomPickCard.tsx.
 * Stored in: memory only, through drawings.ts.
 */
import { lazy, Suspense, useLayoutEffect, useRef, useState, useSyncExternalStore, type PointerEvent, type ReactNode } from "react";

import { inkBox, inkPath, type InkStroke } from "../../cards/drill/sketch";
import { drawingFor, saveDrawing, watchDrawings, type DrawingKey } from "./drawings";
import "./entry.css";

// The board is its own download, fetched the first time a card is opened (or hovered, see below).
const loadWhiteboard = () => import("./Whiteboard");
const Whiteboard = lazy(loadWhiteboard);

/** A sideways drag longer than this, in CSS px, counts as a swipe and not a tap. */
const SWIPE = 28;

/** The saved drawing, cropped to its ink, for the sheet that slides over the molecule. */
function InkView({ strokes }: { readonly strokes: readonly InkStroke[] }) {
  const box = inkBox(strokes, 10);
  if (box === null) return null;
  // The sheet is small, so a tall drawing is drawn with a thicker nib or its lines would thin to nothing.
  const nib = Math.max(4, box.w / 110, box.h / 45);
  return (
    <svg className="wb-sheet__ink" viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`} preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      {strokes.map((stroke, index) => (
        <path key={index} d={inkPath(stroke, nib)} />
      ))}
    </svg>
  );
}

/**
 * The molecule card, with the whiteboard entry on it when it is a question's card.
 * `className` is the card's own class list and `children` its drawing, both exactly
 * as before; `figure` is the same drawing again, for the top of the whiteboard.
 * `ownButtons` says the drawing has buttons of its own (see the header): a tap
 * on the card then opens nothing, and the caller hides its own picture from a
 * screen reader instead of this card hiding everything.
 */
export function DrawableCard({
  className,
  drawKey,
  draw,
  figure,
  ownButtons = false,
  children,
}: {
  readonly className: string;
  readonly drawKey: DrawingKey;
  readonly draw: boolean | undefined;
  readonly figure: ReactNode;
  readonly ownButtons?: boolean;
  readonly children: ReactNode;
}) {
  const root = useRef<HTMLDivElement | null>(null);
  // Whether this card offers the whiteboard. Told by the caller, or found by looking at what follows the card.
  const [found, setFound] = useState(false);
  useLayoutEffect(() => {
    if (draw !== undefined) return;
    setFound(root.current?.nextElementSibling?.getAttribute("aria-label") === "Answer options");
  }, [draw]);
  const on = draw ?? found;

  // The saved drawing for this question. The card redraws whenever Save writes a new one.
  const saved = useSyncExternalStore(
    watchDrawings,
    () => drawingFor(drawKey),
    () => null,
  );
  // Where the card was on screen when it was opened (the molecule flies up from there), or null when closed.
  const [from, setFrom] = useState<DOMRect | null>(null);
  // Whether the drawing is slid over the molecule.
  const [shown, setShown] = useState(false);
  const openMark = useRef<HTMLButtonElement | null>(null);
  // A swipe in progress: where it started, and whether it already counted (so the tap that ends it opens nothing).
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const swiped = useRef(false);

  if (!on) {
    return (
      <div ref={root} className={className} aria-hidden>
        <div className="wb-figure">{children}</div>
      </div>
    );
  }

  const open = () => {
    if (swiped.current) {
      swiped.current = false;
      return;
    }
    setFrom(root.current?.getBoundingClientRect() ?? null);
  };
  const close = () => {
    setFrom(null);
    openMark.current?.focus();
  };

  // Swiping the card: left pulls the drawing over the molecule, right pushes it back. Nothing is
  // chosen on the way down; the finger only starts being followed, which is why this file is on
  // the pointer-down list in test/pressOnRelease.test.ts.
  const swipeStart = (event: PointerEvent<HTMLDivElement>) => {
    swiped.current = false;
    swipe.current = saved === null ? null : { x: event.clientX, y: event.clientY };
  };
  const swipeEnd = (event: PointerEvent<HTMLDivElement>) => {
    const start = swipe.current;
    swipe.current = null;
    if (start === null) return;
    const dx = event.clientX - start.x;
    if (Math.abs(dx) < SWIPE || Math.abs(dx) < Math.abs(event.clientY - start.y)) return;
    swiped.current = true;
    setShown(dx < 0);
  };

  const drawingShown = shown && saved !== null;
  return (
    <>
    <div
      ref={root}
      className={`${className} wb-card`}
      data-drawing={drawingShown ? "shown" : undefined}
      data-own-buttons={ownButtons ? "true" : undefined}
      onClick={ownButtons ? undefined : open}
      onPointerDown={swipeStart}
      onPointerUp={swipeEnd}
      onPointerCancel={() => (swipe.current = null)}
      // A mouse can pick the drawing up as if to drag it out of the page, which cancels the swipe. Not here.
      onDragStart={(event) => event.preventDefault()}
      onPointerEnter={() => void loadWhiteboard()}
    >
      {/* The molecule. Hidden from a screen reader as before: the question's words already say it. */}
      <div className="wb-figure" aria-hidden={ownButtons ? undefined : true} inert={ownButtons && drawingShown ? true : undefined}>
        {children}
      </div>

      {/* The saved drawing on a sheet of the same paper. It waits off the card's right edge and slides in. */}
      {saved === null ? null : (
        <div className="wb-clip" aria-hidden>
          <div className="wb-sheet">
            <InkView strokes={saved} />
          </div>
        </div>
      )}

      <button
        ref={openMark}
        type="button"
        className="wb-open"
        aria-label={saved === null ? "Open to draw" : "Open your drawing"}
        title="Open to draw"
        onFocus={() => void loadWhiteboard()}
        onClick={(event) => {
          event.stopPropagation();
          swiped.current = false;
          open();
        }}
      >
        {/* Two arrows pulling apart to opposite corners: the usual "make this bigger" sign. */}
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {saved === null ? null : (
        <button
          type="button"
          className="wb-tab"
          aria-pressed={drawingShown}
          onClick={(event) => {
            event.stopPropagation();
            setShown(!drawingShown);
          }}
        >
          <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
            <path d={drawingShown ? "M9 5l7 7-7 7" : "M15 5l-7 7 7 7"} fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          {drawingShown ? "Molecule" : "Your drawing"}
        </button>
      )}

    </div>
      {/* Beside the card and not inside it: a tap on the board must not count as a tap on the card. */}
      {from === null ? null : (
        <Suspense fallback={null}>
          <Whiteboard
            figure={figure}
            from={from}
            saved={saved ?? []}
            onSave={(strokes) => {
              saveDrawing(drawKey, strokes);
              setShown(false);
              close();
            }}
            onClose={close}
          />
        </Suspense>
      )}
    </>
  );
}
