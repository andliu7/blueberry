/**
 * The way into the whiteboard from a question's molecule card, and the way the
 * saved drawing comes back onto that card (owner, 13 Dec 2026: "the reactant, I
 * want to be able to click into that ... when you go back to the main page you
 * can swipe out the top card to show your drawing and pick the closest
 * answer"; 17 Dec 2026: "click or tap if phone to draw and idk if i want it to
 * be the entire image. I want it to be like a separate button").
 *
 * It wraps the card's own drawing and adds three things on top of it:
 *   1. a labelled button in the card's top corner: "Tap to draw" where a
 *      finger drives the page, "Click to draw" where a mouse does (media.ts
 *      asks the browser which). Only this button opens the whiteboard. A tap
 *      anywhere else on the card opens nothing, so a student reading the
 *      molecule never lands on the board by accident.
 *   2. after Save, a small "Your drawing" tab. Tapping it, or swiping the card
 *      sideways, slides the drawing over the molecule and back.
 *   3. the whiteboard itself, loaded only when it is first opened.
 *
 * PHONES ONLY (25 Dec 2026). On an iPad or a computer the student draws straight
 * on the question's page with the pen panel (PenPanel.tsx), so this button is
 * not shown there. A drawing saved while the window was small keeps its tab.
 *
 * WHICH CARDS GET IT. The same card is also drawn in help sheets, worked
 * examples and the admin viewer, where drawing makes no sense. So unless the
 * caller says so with `draw`, the card switches this on only when it sits
 * directly above a question's answer options. That check reads the page once,
 * after the card is placed. It is a stand-in: the question screen can pass
 * `draw` and `drawKey` itself and the check is then skipped.
 *
 * A TAP-THE-ATOM QUESTION (14 Dec 2026). There the drawing itself carries the
 * answer buttons, one on each atom (../mcq/AtomPickCard.tsx). That card passes
 * `ownButtons`, so the drawing is not hidden from a screen reader as a whole,
 * because the buttons inside it have to be reachable. Its draw button works
 * as on every other card.
 *
 * Where you see it: any lesson question with a molecule above the options, for
 * example #/app/lesson/u13-hemiacetal.
 * Points to: Whiteboard.tsx (the board, loaded on demand), drawings.ts (what
 * Save keeps), media.ts (finger or mouse), ../../cards/drill/sketch.ts (turns
 * pen points into ink shapes). Its look is in entry.css.
 * Used by: ../mcq/McqVisualCard.tsx, ../mcq/AtomPickCard.tsx.
 * Stored in: memory only, through drawings.ts.
 */
import { lazy, Suspense, useLayoutEffect, useRef, useState, useSyncExternalStore, type PointerEvent, type ReactNode } from "react";

import { inkBox, inkPath, type InkStroke } from "../../cards/drill/sketch";
import { drawingFor, saveDrawing, watchDrawings, type DrawingKey } from "./drawings";
import { COARSE, ROOMY, useMedia } from "./media";
import "./entry.css";

// The board is its own download, fetched the first time the draw button is pressed (or hovered or focused, see below).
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
 * `ownButtons` says the drawing has buttons of its own (see the header): the
 * caller hides its own picture from a screen reader instead of this card
 * hiding everything.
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
    const label = root.current?.nextElementSibling?.getAttribute("aria-label");
    // "Your guess" is a Starter step or a warm-up guess, such as "Pick the carbons that share the charge".
    setFound(label === "Answer options" || label === "Your guess");
  }, [draw]);
  const on = draw ?? found;
  // A finger reads "Tap", a mouse "Click".
  const coarse = useMedia(COARSE);
  // Room to draw on the page itself: the pen panel takes this button's place.
  const roomy = useMedia(ROOMY);

  // The saved drawing for this question. The card redraws whenever Save writes a new one.
  const saved = useSyncExternalStore(
    watchDrawings,
    () => drawingFor(drawKey),
    () => null,
  );
  // Whether the whiteboard is open.
  const [open, setOpen] = useState(false);
  // Whether the drawing is slid over the molecule.
  const [shown, setShown] = useState(false);
  const drawButton = useRef<HTMLButtonElement | null>(null);
  // A swipe in progress: where it started.
  const swipe = useRef<{ x: number; y: number } | null>(null);

  if (!on) {
    return (
      <div ref={root} className={className} aria-hidden>
        <div className="wb-figure">{children}</div>
      </div>
    );
  }

  const close = () => {
    setOpen(false);
    drawButton.current?.focus();
  };

  // Swiping the card: left pulls the drawing over the molecule, right pushes it back. Nothing is
  // chosen on the way down; the finger only starts being followed, which is why this file is on
  // the pointer-down list in test/pressOnRelease.test.ts.
  const swipeStart = (event: PointerEvent<HTMLDivElement>) => {
    swipe.current = saved === null ? null : { x: event.clientX, y: event.clientY };
  };
  const swipeEnd = (event: PointerEvent<HTMLDivElement>) => {
    const start = swipe.current;
    swipe.current = null;
    if (start === null) return;
    const dx = event.clientX - start.x;
    if (Math.abs(dx) < SWIPE || Math.abs(dx) < Math.abs(event.clientY - start.y)) return;
    setShown(dx < 0);
  };

  const drawingShown = shown && saved !== null;
  return (
    <>
    <div
      ref={root}
      className={`${className} wb-card`}
      data-drawing={drawingShown ? "shown" : undefined}
      data-roomy={roomy ? "true" : undefined}
      data-own-buttons={ownButtons ? "true" : undefined}
      onPointerDown={swipeStart}
      onPointerUp={swipeEnd}
      onPointerCancel={() => (swipe.current = null)}
      // A mouse can pick the drawing up as if to drag it out of the page, which cancels the swipe. Not here.
      onDragStart={(event) => event.preventDefault()}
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

      {/* The one way onto the board: a labelled button, not the whole card. */}
      {roomy ? null : <button
        ref={drawButton}
        type="button"
        className="wb-draw"
        aria-haspopup="dialog"
        onPointerEnter={() => void loadWhiteboard()}
        onFocus={() => void loadWhiteboard()}
        onClick={(event) => {
          event.stopPropagation();
          setOpen(true);
        }}
      >
        {/* A pencil: draw here. */}
        <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
          <path d="M4 20l1-4L16.5 4.5a2.1 2.1 0 013 3L8 19l-4 1zM14 7l3 3" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        {coarse ? "Tap to draw" : "Click to draw"}
      </button>}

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
      {/* Beside the card and not inside it: a swipe on the board must not count as a swipe on the card. */}
      {!open ? null : (
        <Suspense fallback={null}>
          <Whiteboard
            figure={figure}
            locate={() => root.current?.getBoundingClientRect() ?? null}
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
