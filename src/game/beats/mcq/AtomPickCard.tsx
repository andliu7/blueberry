/**
 * The drawing of a tap-the-atom question: the molecule, standing still, with a
 * small glass marker floating on every atom the student may choose (owner,
 * 14 Dec 2026: "a liquid glass thing on each oxygen, maybe they're floating
 * around a bit, but you can click or tap on the oxygen and then confirm").
 *
 * WHAT MOVES AND WHAT DOES NOT. The molecule never moves, because a moving
 * target is hard to tap on a phone. Only the markers drift, by a few pixels,
 * and each on its own beat so they do not sway together. With reduced motion
 * they stand still.
 *
 * THE MARKERS ARE THE ANSWER OPTIONS. Each one is a real button, 44px across
 * whatever the size of the atom under it, named for its atom ("OH on carbon
 * 4"). They sit in a group labelled as the answer options, in reading order
 * (atomPick.ts), so Tab walks them and the arrow keys move between them. A tap
 * only selects; Check, on the bar below, commits (session.ts has the reason).
 *
 * THE FOUR LOOKS are the ones the word options and the picture tiles already
 * use, by the same state names: resting, picked, then after Check the right
 * atom green with a tick, a wrong pick red with a cross, the rest quiet.
 *
 * HOW A MARKER FINDS ITS ATOM. The atom positions are in the drawing's own
 * units. The stage below is given exactly the shape of the part of the drawing
 * it shows, so "40% across, 60% down" of the stage is the same spot as in the
 * drawing at every screen size, with no measuring in JavaScript.
 *
 * THE WHITEBOARD opens from this card's "Tap to draw" button, as on every
 * question card: a tap on a marker selects it and opens nothing
 * (../whiteboard/WhiteboardEntry.tsx, `ownButtons`).
 *
 * Where you see it: #/app/lesson/u13-hemiacetal, "Which OH would close a
 * five-membered ring onto C1?".
 * Points to: atomPick.ts (which atoms, their names, the arrow-key rule),
 * mcqFigures.ts (AtomTarget), atomPick.css (the glass look).
 * Used by: McqBeatView.tsx.
 */

import { useRef, type CSSProperties, type KeyboardEvent } from "react";

import { inkBox, type Figure } from "../../onboarding/figures";
import { StructureFigure } from "../../onboarding/StructureFigure";
import { DrawableCard } from "../whiteboard/WhiteboardEntry";
import { atomFocusAfter, atomName, type AtomChoice } from "./atomPick";
import { OptionMark } from "./OptionMark";
import { useTapGuard } from "../tapGuard";
import "../../lesson/scheme.css";
import "./atomPick.css";

/**
 * Air kept round the drawing's ink, in drawing units, so a marker on an atom
 * at the very edge of the molecule still has room inside the card.
 */
const STAGE_PAD = 7;

export interface AtomPickCardProps {
  readonly figure: Figure;
  /** The small caption under the drawing, as on every other question card. */
  readonly name: string | undefined;
  /** One line on how the carbons are numbered, under the caption. */
  readonly numbering: string | undefined;
  /** The markers, in reading order (atomPick.ts atomChoices). */
  readonly choices: readonly AtomChoice[];
  readonly selectedId: string | null;
  /** True once Check has been pressed and the answer is on screen. */
  readonly answered: boolean;
  readonly correctId: string;
  /** The option Hint ruled out, or null. */
  readonly ruledOutId: string | null;
  readonly onSelect: (optionId: string) => void;
  /** Names the question a whiteboard drawing made from this card belongs to. */
  readonly drawKey: string;
  readonly reducedMotion: boolean;
}

/** Which of the four looks a marker wears. The same names McqBeatView.tsx uses for its option rows. */
function markerState(answered: boolean, isAnswer: boolean, isSelected: boolean): string {
  if (!answered) return isSelected ? "picked" : "rest";
  if (isAnswer) return "answer";
  return isSelected ? "chosen" : "other";
}

/** What a screen reader hears after a marker's name once it is graded or ruled out. */
const SPOKEN_STATE: Readonly<Record<string, string>> = {
  answer: ", correct answer",
  chosen: ", your answer, not this one",
  out: ", ruled out by the hint",
};

export function AtomPickCard({
  figure,
  name,
  numbering,
  choices,
  selectedId,
  answered,
  correctId,
  ruledOutId,
  onSelect,
  drawKey,
  reducedMotion,
}: AtomPickCardProps) {
  const box = inkBox(figure, STAGE_PAD);
  // A ref is a handle on the rendered group, used only to move keyboard focus from one marker to the next.
  const group = useRef<HTMLDivElement | null>(null);

  const tapGuard = useTapGuard();

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const markers = [...(group.current?.querySelectorAll<HTMLButtonElement>("button") ?? [])];
    const next = atomFocusAfter(event.key, markers.indexOf(event.target as HTMLButtonElement), markers.length);
    if (next === null) return;
    // An arrow key would otherwise scroll the page under the drawing.
    event.preventDefault();
    markers[next]?.focus();
  };

  // The same card with no markers, for the top of the whiteboard. It keeps the card's own shape
  // and size, because the whiteboard pins it exactly where this card sits on the question.
  const plain = (
    <div className="scheme atom-card" aria-hidden>
      <div className="scheme__species">
        <div className="atom-stage" style={{ "--atom-ratio": `${box.w} / ${box.h}` } as CSSProperties}>
          <StructureFigure figure={figure} className="atom-stage__figure" box={box} />
        </div>
        {name === undefined ? null : <span className="scheme__caption">{name}</span>}
        {numbering === undefined ? null : <span className="atom-card__numbering">{numbering}</span>}
      </div>
    </div>
  );

  return (
    <DrawableCard className="scheme atom-card" drawKey={drawKey} draw figure={plain} ownButtons>
      <div className="scheme__species">
        {/* The stage takes the drawing's own shape (the --atom-ratio custom property), so the
            markers' percentages land on their atoms at any size. */}
        <div className="atom-stage" style={{ "--atom-ratio": `${box.w} / ${box.h}` } as CSSProperties}>
          <StructureFigure figure={figure} className="atom-stage__figure" box={box} />
          <div
            ref={group}
            role="group"
            aria-label="Answer options"
            className="atom-stage__markers"
            data-picked={selectedId !== null && !answered ? "true" : undefined}
            data-still={reducedMotion ? "true" : undefined}
            data-held={answered ? "true" : undefined}
            // One drawing unit, in pixels: the stage's width shared out over the units it shows.
            // The glass on each marker is sized from it (atomPick.css).
            style={{ "--atom-unit": `calc(100cqw / ${box.w})` } as CSSProperties}
            onKeyDown={onKeyDown}
            {...tapGuard}
          >
            {choices.map(({ optionId, target }, index) => {
              const state = markerState(answered, optionId === correctId, selectedId === optionId);
              const out = !answered && optionId === ruledOutId;
              return (
                <button
                  key={optionId}
                  type="button"
                  className="atom-marker"
                  // Where the atom is, as a share of the stage, and which beat of the drift this marker is on.
                  style={
                    {
                      left: `${((target.x - box.x) / box.w) * 100}%`,
                      top: `${((target.y - box.y) / box.h) * 100}%`,
                      "--atom-beat": index,
                    } as CSSProperties
                  }
                  // The whole spoken name, state included: a button's label replaces any words inside it,
                  // so the tick's own hidden words would never be read.
                  aria-label={`${atomName(target)}${SPOKEN_STATE[out ? "out" : state] ?? ""}`}
                  aria-pressed={selectedId === optionId}
                  // Not `disabled`: a disabled button leaves the tab order, and the markers stay
                  // readable after the answer (the same choice McqBeatView.tsx makes for its rows).
                  aria-disabled={answered || out || undefined}
                  data-state={state}
                  data-element={target.element}
                  data-out={out ? "true" : undefined}
                  onClick={(event) => {
                    // A tap on a marker is never a tap on the card underneath.
                    event.stopPropagation();
                    if (answered || out) return;
                    onSelect(optionId);
                  }}
                >
                  {/* The glass itself. A separate piece so it can drift while the button's 44px target stays put. */}
                  <span className="atom-marker__glass" aria-hidden />
                  <OptionMark state={state} />
                </button>
              );
            })}
          </div>
        </div>
        {name === undefined ? null : (
          <span className="scheme__caption" aria-hidden>
            {name}
          </span>
        )}
        {numbering === undefined ? null : <span className="atom-card__numbering">{numbering}</span>}
      </div>
    </DrawableCard>
  );
}
