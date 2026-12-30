/**
 * The molecule a "pick the carbons" question is answered on: a marker on every
 * numbered carbon, tapped on and off (carbonPick.ts has the rules). It wears
 * the same card, glass markers and graded looks as the one-atom question
 * (AtomPickCard.tsx, atomPick.css), so the two read as one kind of question.
 */
import { useRef, type CSSProperties, type KeyboardEvent } from "react";

import { inkBox, type Figure } from "../../onboarding/figures";
import { StructureFigure } from "../../onboarding/StructureFigure";
import { useTapGuard } from "../tapGuard";
import { DrawableCard } from "../whiteboard/WhiteboardEntry";
import { atomFocusAfter } from "./atomPick";
import type { CarbonPick } from "./carbonPick";
import { OptionMark } from "./OptionMark";
import "../../lesson/scheme.css";
import "./atomPick.css";

/** Air round the drawing's ink, in drawing units, so a marker at the edge stays inside the card. */
const STAGE_PAD = 7;

/**
 * asking   taps turn carbons on and off
 * missed   a wrong try with another to come: wrong carbons are crossed, and
 *          the ones left out are not given away
 * graded   the answer is in: every right carbon is ticked
 */
export type CarbonPhase = "asking" | "missed" | "graded";

export interface CarbonPickCardProps {
  readonly figure: Figure;
  readonly name: string | undefined;
  readonly pick: CarbonPick;
  readonly tapped: readonly number[];
  readonly phase: CarbonPhase;
  readonly onTap: (carbon: number) => void;
  readonly drawKey: string;
  readonly reducedMotion: boolean;
  /** What a screen reader calls the group. */
  readonly label?: string;
}

const SPOKEN: Readonly<Record<string, string>> = { answer: ", correct", chosen: ", not this one" };

/** Which of the marker's looks a carbon wears. */
export function carbonState(phase: CarbonPhase, isAnswer: boolean, isTapped: boolean): string {
  if (phase === "asking") return isTapped ? "picked" : "rest";
  if (phase === "graded" && isAnswer) return "answer";
  if (isTapped) return isAnswer ? "picked" : "chosen";
  return "other";
}

export function CarbonPickCard({ figure, name, pick, tapped, phase, onTap, drawKey, reducedMotion, label = "Answer options" }: CarbonPickCardProps) {
  const box = inkBox(figure, STAGE_PAD);
  const ratio = { "--atom-ratio": `${box.w} / ${box.h}` } as CSSProperties;
  // A handle on the rendered group, used only to move keyboard focus between markers.
  const group = useRef<HTMLDivElement | null>(null);
  const tapGuard = useTapGuard();
  const locked = phase !== "asking";

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const markers = [...(group.current?.querySelectorAll<HTMLButtonElement>("button") ?? [])];
    const next = atomFocusAfter(event.key, markers.indexOf(event.target as HTMLButtonElement), markers.length);
    if (next === null) return;
    event.preventDefault();
    markers[next]?.focus();
  };

  const caption = name === undefined ? null : (
    <span className="scheme__caption" aria-hidden>
      {name}
    </span>
  );
  // The same card with no markers, pinned at the top of the drawing page.
  const plain = (
    <div className="scheme atom-card" aria-hidden>
      <div className="scheme__species">
        <div className="atom-stage" style={ratio}>
          <StructureFigure figure={figure} className="atom-stage__figure" box={box} />
        </div>
        {caption}
      </div>
    </div>
  );

  return (
    <DrawableCard className="scheme atom-card" drawKey={drawKey} draw figure={plain} ownButtons>
      <div className="scheme__species">
        <div className="atom-stage" style={ratio}>
          <StructureFigure figure={figure} className="atom-stage__figure" box={box} />
          <div
            ref={group}
            role="group"
            aria-label={label}
            className="atom-stage__markers"
            data-still={reducedMotion ? "true" : undefined}
            data-held={locked ? "true" : undefined}
            style={{ "--atom-unit": `calc(100cqw / ${box.w})` } as CSSProperties}
            onKeyDown={onKeyDown}
            {...tapGuard}
          >
            {pick.spots.map((spot, index) => {
              const state = carbonState(phase, pick.answer.includes(spot.carbon), tapped.includes(spot.carbon));
              return (
                <button
                  key={spot.carbon}
                  type="button"
                  className="atom-marker atom-marker--set"
                  style={
                    {
                      left: `${((spot.x - box.x) / box.w) * 100}%`,
                      top: `${((spot.y - box.y) / box.h) * 100}%`,
                      "--atom-beat": index,
                    } as CSSProperties
                  }
                  aria-label={`Carbon ${spot.carbon}${SPOKEN[state] ?? ""}`}
                  aria-pressed={tapped.includes(spot.carbon)}
                  aria-disabled={locked || undefined}
                  data-state={state}
                  data-element="C"
                  onClick={(event) => {
                    // A tap on a marker is never a tap on the card underneath.
                    event.stopPropagation();
                    if (!locked) onTap(spot.carbon);
                  }}
                >
                  <span className="atom-marker__glass" aria-hidden />
                  <OptionMark state={state} />
                </button>
              );
            })}
          </div>
        </div>
        {caption}
      </div>
    </DrawableCard>
  );
}
