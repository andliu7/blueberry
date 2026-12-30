/**
 * DRAW THE LESSON'S REACTION, once with help and once without (owner, 28 Dec
 * 2026). It comes after the last question, once the lesson is already banked,
 * so "Not now" and the X both simply go on to the ending.
 *
 * With help, the next place to start is ringed. Without, nothing is. The
 * drawing and its grading are the sandbox's own (sandbox/MechanismDrawing.tsx)
 * and the rounds are kept where the sandbox keeps them, so a reaction drawn
 * here fills the same collection card.
 */
import { Suspense, lazy, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Press } from "../app/ui/Press";
import { ExitMark } from "../beats/chromeIcons";
import { Berry } from "../mascot/Berry";
import { costumeForSurface } from "../mascot/berryCostume";
import type { StepMark } from "../sandbox/MechanismDrawing";
import { markDrawing } from "../sandbox/mechanismProgress";
import type { SandboxMechanism } from "../sandbox/mechanismTypes";
import { passesFor } from "./lessonPasses";
import { noteReactionOpen } from "./reactionOpen";
import "./lesson-reaction.css";
import { PieceWait } from "@/game/app/ui/Skeleton";

const MechanismDrawing = lazy(() => import("../sandbox/MechanismDrawing"));

export interface LessonReactionProps {
  /** The lesson it belongs to, so a reload comes back here (reactionOpen.ts). */
  readonly node: string;
  readonly mechId: string;
  /** A reload that interrupted the drawing: skip the screen in front of it. */
  readonly openDrawing?: boolean;
  readonly reducedMotion: boolean;
  /** The student drew it, or chose not to. Either way the lesson goes on. */
  readonly onDone: () => void;
}

export default function LessonReaction({ node, mechId, openDrawing = false, reducedMotion, onDone }: LessonReactionProps) {
  // Read once: finishing the first pass changes the record this list is made from.
  const [passes] = useState(() => passesFor(mechId));
  const [at, setAt] = useState(0);
  const [drawing, setDrawing] = useState(openDrawing);
  // Noted while it is up and forgotten on the way out. A reload runs no cleanup, which is what keeps the note then.
  useEffect(() => {
    noteReactionOpen({ node, drawing });
    return () => noteReactionOpen(null);
  }, [node, drawing]);
  const [mech, setMech] = useState<SandboxMechanism | null>(null);
  const pass = passes[at];

  // The mechanisms are a large table, so they are fetched while the student reads the first screen.
  useEffect(() => {
    let live = true;
    import("../sandbox/mechanismQuestion").then(
      ({ findMechanism }) => {
        const found = findMechanism(mechId);
        if (!live) return;
        if (found === null) onDone();
        else setMech(found);
      },
      () => live && onDone(),
    );
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mechId]);

  if (pass === undefined) return null;

  if (drawing && mech !== null) {
    const finished = (marks: readonly StepMark[]) => {
      markDrawing(mechId, { helped: pass === "help" || marks.some((m) => m.helped), misses: marks.reduce((sum, m) => sum + m.misses, 0) });
      setDrawing(false);
      if (at + 1 < passes.length) setAt(at + 1);
      else onDone();
    };
    return createPortal(
      <div className="lesson-reaction bb-ground" role="dialog" aria-modal="true" aria-label={pass === "help" ? "Draw the reaction, with help" : "Draw the reaction on your own"}>
        <Suspense fallback={<PieceWait>Getting the reaction ready.</PieceWait>}>
          <MechanismDrawing key={pass} mech={mech} assist={pass === "help" ? "ring" : "none"} showGoal={false} reducedMotion={reducedMotion} onExit={onDone} onFinished={finished} />
        </Suspense>
      </div>,
      document.body,
    );
  }

  const second = at > 0;
  return (
    <Door
      key={pass}
      title={second ? "Now without help." : "Now draw the reaction."}
      line={pass === "help" ? "We ring the place to start. You draw the arrows." : "You pick where to start and where the electrons go."}
      action={pass === "help" ? "Draw it" : "Draw it on my own"}
      ready={mech !== null}
      reducedMotion={reducedMotion}
      onStart={() => setDrawing(true)}
      onSkip={onDone}
    />
  );
}

function Door({ title, line, action, ready, reducedMotion, onStart, onSkip }: { readonly title: string; readonly line: string; readonly action: string; readonly ready: boolean; readonly reducedMotion: boolean; readonly onStart: () => void; readonly onSkip: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);
  return (
    <div className="lesson-reaction lesson-reaction--door" data-lesson-reaction>
      <div className="mx-auto flex min-h-full w-full max-w-xl flex-col gap-3 p-4 pb-5">
        <header className="flex items-center">
          <button type="button" className="lesson-exit" aria-label="Skip the reaction" title="Skip the reaction" onClick={onSkip}>
            <ExitMark />
          </button>
        </header>
        <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
          <Berry mood="happy" costume={costumeForSurface("trainer")} reducedMotion={reducedMotion} sizePx={112} />
          <h2 ref={heading} tabIndex={-1} className="bb-title-face text-scale-2xl font-bold text-bb-foreground outline-none">
            {title}
          </h2>
          <p className="text-scale-lg font-medium text-bb-foreground">{line}</p>
        </div>
        <Press block size="lg" disabled={!ready} onClick={onStart}>
          {action}
        </Press>
        <Press block variant="ghost" onClick={onSkip}>
          Not now
        </Press>
      </div>
    </div>
  );
}
