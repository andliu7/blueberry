/**
 * One "Draw it from the name" question: the name, a board, and Check.
 *
 * HOW A MISS PLAYS, the same three steps as the lesson's "Draw it"
 * (beats/draw/DrawBeatView.tsx), so the two feel like one product:
 *
 *   1. The first Check on a real drawing is the graded answer (onResult fires
 *      once). A miss says what differs: the chain length, where the group
 *      sits, which substituent (grade.ts). The answer is not shown.
 *   2. Try again leaves the drawing on the board to fix. Show me skips ahead.
 *   3. A second miss, or Show me, shows the answer with its carbons numbered,
 *      and reads the name part by part.
 *
 * An empty board, a board that cannot be read, and the same drawing checked
 * twice are never a try. A read that takes longer than five seconds counts as
 * "cannot be read", so Check always comes back.
 *
 * The first miss leaves the board live. The first edit after it takes the
 * tray away, the same as pressing Try again, so a verdict never sits over a
 * drawing it is no longer about (round 2 critic).
 *
 * The screen holds one instruction, the prompt. The verdict tray lies over
 * the bottom of the board (nameDraw.css) so nothing moves when it arrives.
 *
 * The board is whatever surface.ts exports. This file never names Ketcher.
 */
import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import { AnswerTray } from "../../beats/AnswerTray";
import { ChipPress } from "../../beats/ChipPress";
import { StructureFigure } from "../../onboarding/StructureFigure";
import { playCorrect } from "../../sound/gameSound";
import { readNameParts } from "./diff";
import { flatInchi, gradeNameDraw, indexKnown } from "./grade";
import { KNOWN_STRUCTURES } from "./nameDraw.generated";
import { KeypadSkeleton } from "./Keypad";
import { NameDrawSurface, READ_TIMEOUT_MS, readWithin, type DrawSurfaceReader } from "./surface";
import { afterEdit, freshTurn, type TurnState } from "./turn";
import type { NameDrawItem } from "./types";
import "../../beats/draw/draw.css";
import "./nameDraw.css";

export interface NameDrawQuestionProps {
  readonly item: NameDrawItem;
  /** Changes for every turn of the set, even when the same name is asked twice. */
  readonly turn: string;
  /** True when this name was missed earlier in the set and is being asked again. */
  readonly again?: boolean;
  /** Called once, on the first Check of a real drawing. */
  readonly onResult: (right: boolean) => void;
  readonly onContinue: () => void;
}

export function NameDrawQuestion({ item, turn, again = false, onResult, onContinue }: NameDrawQuestionProps) {
  // useMemo builds the lookup once, not on every render.
  const known = useMemo(() => indexKnown(KNOWN_STRUCTURES), []);
  // A ref holds the board's reader between renders without causing one.
  const reader = useRef<DrawSurfaceReader | null>(null);
  const lastMiss = useRef<string | null>(null);
  const [state, setState] = useState<TurnState>(() => freshTurn(turn, "loading"));
  // True once the board has reported in. It stays true for the whole set.
  const [ready, setReady] = useState(false);
  const set = (patch: Partial<TurnState>) => setState((now) => ({ ...now, ...patch }));

  // WHY THE BOARD IS NOT REMOUNTED FOR EACH NAME. Loading a board takes
  // seconds; wiping one is instant. So one board lives as long as the page
  // does and is wiped between names. This is React's own "reset state when a
  // prop changes" pattern: compare during render, then wipe the board in an effect.
  if (state.turn !== turn) setState(freshTurn(turn, ready ? "ready" : "loading"));
  // A keyboard student who pressed Continue had focus on a key that is now
  // gone, so focus fell to the page (round 3 critic). It goes to the new name.
  const heading = useRef<HTMLHeadingElement | null>(null);
  const firstTurn = useRef(true);
  useEffect(() => {
    lastMiss.current = null;
    reader.current?.clear();
    if (firstTurn.current) firstTurn.current = false;
    else if (document.activeElement === null || document.activeElement === document.body) heading.current?.focus();
  }, [turn]);

  const { phase, edited, note, tries, miss, mine } = state;

  // HOW MUCH OF THE BOARD A TRAY HIDES. The verdict tray lies over the bottom
  // of the board; the board is told how many px, and keeps the drawing above
  // them (round 3 critic: on a short phone the verdict covered the ring it
  // was about). Measured from the tray's own height, not its position, so the
  // tray's slide-in does not throw the number off.
  const section = useRef<HTMLElement | null>(null);
  const [covered, setCovered] = useState(0);
  const trayUp = phase === "right" || phase === "retry" || phase === "reveal";
  useLayoutEffect(() => {
    const root = section.current;
    const tray = root?.querySelector<HTMLElement>(":scope > .answer-tray") ?? null;
    const board = root?.querySelector<HTMLElement>(".draw-beat__canvas") ?? null;
    if (!trayUp || tray === null || board === null) {
      setCovered(0);
      return undefined;
    }
    const measure = () => {
      const page = (tray.offsetParent ?? document.documentElement).getBoundingClientRect();
      const trayTop = page.bottom - tray.offsetHeight;
      setCovered(Math.max(0, Math.round(board.getBoundingClientRect().bottom - trayTop)));
    };
    measure();
    const sized = new ResizeObserver(measure);
    sized.observe(tray);
    sized.observe(board);
    return () => sized.disconnect();
  }, [trayUp, phase]);

  const reveal = async () => {
    const picture = await readWithin(reader.current?.picture?.() ?? Promise.resolve(null), READ_TIMEOUT_MS);
    set({ mine: picture, phase: "reveal" });
  };

  const check = async () => {
    if (reader.current === null) return;
    set({ phase: "checking" });
    const drawn = await readWithin(reader.current.inchi(), READ_TIMEOUT_MS);
    if (drawn === null) return set({ note: "Could not read that drawing. Check again, or redraw any loose bond.", phase: "ready" });
    const verdict = gradeNameDraw(drawn, item, known);
    if (verdict.kind === "empty") return set({ note: "The board is empty. Draw the molecule first.", phase: "ready" });
    if (verdict.kind === "wrong" && flatInchi(drawn) === lastMiss.current) {
      return set({ note: "That is the same drawing as before. Change something, then check.", phase: "ready" });
    }
    const attempt = tries + 1;
    if (attempt === 1) onResult(verdict.kind === "right");
    if (verdict.kind === "right") {
      playCorrect();
      return set({ note: "", tries: attempt, phase: "right" });
    }
    lastMiss.current = flatInchi(drawn);
    if (attempt === 1) return set({ note: "", tries: attempt, miss: verdict, phase: "retry" });
    set({ note: "", tries: attempt, miss: verdict });
    await reveal();
  };

  // The name read part by part, one short line each. All of it shows: the
  // lines about where the group and the substituents go are the lesson.
  const reading = (
    <ul className="name-draw__reading">
      {readNameParts(item.spec).map((part) => (
        <li key={part}>{part}</li>
      ))}
    </ul>
  );

  const missTitle = miss === null || miss.drew === null ? "Not this one yet" : `That is ${miss.drew.name}`;

  return (
    <section className="draw-beat name-draw" data-name-draw={item.id} data-draw-phase={phase} ref={section}>
      <h1 className="draw-beat__prompt" ref={heading} tabIndex={-1}>
        Draw {item.name}
      </h1>
      <div className="draw-beat__canvas" aria-label="Drawing board">
        {/* In a corner of the board, so a name asked again is laid out like every other (round 3 critic). */}
        {again ? <p className="name-draw__again">Asked again</p> : null}
        <Suspense fallback={<KeypadSkeleton />}>
          <NameDrawSurface
            locked={phase === "right" || phase === "reveal"}
            coveredBelow={covered}
            // Drawing on under a first miss is the student trying again: the tray goes (turn.ts).
            onEdit={() => setState(afterEdit)}
            onReady={(next) => {
              reader.current = next;
              setReady(true);
              setState((now) => (now.phase === "loading" ? { ...now, phase: "ready" } : now));
            }}
          />
        </Suspense>
      </div>

      {phase === "right" ? (
        <AnswerTray tone="right" title={tries === 1 ? "Correct" : "Fixed it"} actionLabel="Continue" onAction={onContinue}>
          {reading}
        </AnswerTray>
      ) : null}

      {phase === "retry" && miss !== null ? (
        <AnswerTray
          tone="wrong"
          title={missTitle}
          actionLabel="Try again"
          onAction={() => set({ phase: "ready" })}
          secondary={
            <button type="button" className="draw-beat__showme press" onClick={() => void reveal()}>
              Show me
            </button>
          }
        >
          <p className="draw-beat__look">{miss.says}</p>
        </AnswerTray>
      ) : null}

      {phase === "reveal" ? (
        <AnswerTray tone="wrong" title={miss !== null && miss.drew !== null && tries >= 2 ? missTitle : "Compare the two"} actionLabel="Continue" onAction={onContinue}>
          <div className={`draw-beat__compare${mine === null ? " name-draw__compare--one" : ""}`}>
            {mine === null ? null : (
              <figure className="draw-beat__card">
                <img src={mine} alt="Your drawing" className="draw-beat__mine" />
                <figcaption>Yours</figcaption>
              </figure>
            )}
            <figure className="draw-beat__card draw-beat__card--answer">
              <StructureFigure figure={item.figure} className="draw-beat__answer-figure" />
              <figcaption>{item.name}</figcaption>
            </figure>
          </div>
          {miss === null ? null : <p className="draw-beat__look">{miss.says}</p>}
          {reading}
        </AnswerTray>
      ) : null}

      {/* The Check dock stays in the layout under a verdict tray, so the board above it never changes size. */}
      <div className="draw-beat__actions name-draw__dock" inert={phase === "right" || phase === "retry" || phase === "reveal"}>
        {note === "" ? null : (
          <p className="draw-beat__empty" role="status">
            {note}
          </p>
        )}
        <ChipPress onClick={() => void check()} disabled={phase !== "ready" || !edited}>
          {phase === "loading" ? "Loading" : phase === "checking" ? "Checking" : "Check"}
        </ChipPress>
      </div>
    </section>
  );
}
