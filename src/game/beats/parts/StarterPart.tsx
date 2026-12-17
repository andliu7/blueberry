/**
 * STARTER: one guided question in 2 or 3 small steps, each a real question
 * the lesson already owns, asked exactly as written. It counts: every step
 * fills the bar, and a wrong pick or a hint loses the flawless bonus. There is
 * no free guess and no Skip.
 *
 * A WRONG PICK never shows the answer. It shows hint 1 (where to look), then
 * hint 2 (the rule), and the student picks again. A step finished on a second
 * or later pick is followed by its say-why step, so getting there by crossing
 * options off is not enough. After the last step the takeaway appears by name.
 *
 * Nothing here is sent anywhere: no analytics event carries a Starter try or a
 * hint (design, "What is trusted").
 */
import { Suspense, lazy, useState, type ReactNode } from "react";

import { U1_POOLS, U1_SHOWN } from "../../content/u1";
import type { PoolEntry } from "../../content/u1/types";
import { AnswerTray, firstSentence } from "../AnswerTray";
import { ChipPress } from "../ChipPress";
import { McqVisualCard } from "../mcq/McqVisualCard";
import { GuessOptions, halogenSubscripts } from "../primerParts";
import { sayWhyBeatFor } from "../sayWhy";
import type { McqBeat } from "../types";
import { PartsFrame, Takeaway } from "./PartsFrame";
import { missedFromPoolEntry, recordNewMisses } from "../../mistakes/saveLessonMistakes";
import type { LessonParts } from "./types";

const McqRunner = lazy(() => import("../mcq/McqRunner").then((m) => ({ default: m.McqRunner })));

export interface StarterPartProps {
  readonly node: string;
  readonly parts: LessonParts;
  /** The lesson's questions (parts/pool.ts partsPool). */
  readonly pool: readonly PoolEntry[];
  /** The lesson bar, given the steps finished so far. */
  readonly bar: (stepsDone: number) => ReactNode;
  readonly reducedMotion: boolean;
  /** A step was answered right. `firstPick` is false after a wrong pick or a hint. */
  readonly onStep: (firstPick: boolean) => void;
  /** A wrong pick or a hint: the flawless bonus is gone for this lesson. */
  readonly onLost: (why: "miss" | "hint") => void;
  readonly onDone: () => void;
  readonly onExit: () => void;
}

type Phase = "ask" | "wrong" | "right" | "why" | "takeaway";

export function StarterPart({ node, parts, pool, bar, reducedMotion, onStep, onLost, onDone, onExit }: StarterPartProps) {
  const steps = parts.starter.steps;
  const [at, setAt] = useState(0);
  const [phase, setPhase] = useState<Phase>("ask");
  const [picked, setPicked] = useState<string | null>(null);
  /** Wrong options already tried in this step. */
  const [tried, setTried] = useState<readonly string[]>([]);
  const [hintsShown, setHintsShown] = useState(0);
  const [hintPressed, setHintPressed] = useState(false);

  const step = steps[at];
  const entry = step === undefined ? undefined : pool.find((one) => one.id === step.source);
  const beat: McqBeat | null = entry !== undefined && entry.item.kind === "mcq" ? entry.item.beat : null;
  const last = at === steps.length - 1;

  // A step whose question went missing (a content edit): nothing to ask, so the Starter is over.
  if (step === undefined || entry === undefined || beat === null) {
    return (
      <PartsFrame node={node} part="starter" bar={bar(at)} reducedMotion={reducedMotion} onExit={onExit} foot={<ChipPress className="w-full" onClick={onDone}>Continue</ChipPress>}>
        <p className="parts-brief">This step is still being written.</p>
      </PartsFrame>
    );
  }

  const hints = step.hints.filter((hint): hint is string => typeof hint === "string");
  const next = () => {
    if (last) {
      onDone();
      return;
    }
    setAt(at + 1);
    setPhase("ask");
    setPicked(null);
    setTried([]);
    setHintsShown(0);
    setHintPressed(false);
  };
  // The say-why step this question owes after a second or later pick, or null when none can be asked.
  const sayWhy = tried.length > 0 ? sayWhyBeatFor(entry, U1_POOLS[node] ?? pool, Object.values(U1_POOLS).flat()) : null;
  const afterRight = () => {
    if (sayWhy !== null) setPhase("why");
    else if (last && tried.length > 0) setPhase("takeaway");
    else next();
  };
  const check = () => {
    if (picked === null) return;
    if (picked === beat.correctOptionId) {
      onStep(tried.length === 0 && !hintPressed);
      setPhase("right");
      return;
    }
    onLost("miss");
    // A wrong pick in the Starter is a real miss, so it is saved to Mistakes
    // now, once per step (15 Dec: Unit 1 lessons saved none at all).
    if (entry !== undefined && tried.length === 0) recordNewMisses([missedFromPoolEntry(entry, node)], new Set());
    setTried([...tried, picked]);
    setHintsShown(Math.min(hints.length, Math.max(hintsShown, tried.length + 1)));
    setPhase("wrong");
  };
  const showHint = () => {
    if (hintsShown >= hints.length) return;
    onLost("hint");
    setHintPressed(true);
    setHintsShown(hintsShown + 1);
  };

  if (phase === "why" && sayWhy !== null) {
    return (
      <div className="beat-runner" data-parts={node} data-part="starter">
        <div className="beat-runner__stage">
          <Suspense fallback={<p role="status">Loading the next step.</p>}>
            <McqRunner
              key={`starter-why:${entry.id}`}
              node={node}
              level={0}
              beats={[sayWhy]}
              onExit={onExit}
              reducedMotion={reducedMotion}
              progressSlot={bar(at + 1)}
              onDone={() => (last ? setPhase("takeaway") : next())}
            />
          </Suspense>
        </div>
      </div>
    );
  }

  if (phase === "takeaway") {
    return (
      <PartsFrame node={node} part="starter" bar={bar(steps.length)} reducedMotion={reducedMotion} onExit={onExit} foot={<ChipPress className="w-full" onClick={onDone}>Continue</ChipPress>}>
        <p className="parts-step">Starter done</p>
        <Takeaway text={parts.takeaway.text} />
      </PartsFrame>
    );
  }

  const pickedText = beat.options.find((option) => option.id === tried[tried.length - 1])?.text ?? "";
  const why = firstSentence(entry.explanation).first;
  // What the right answer looks like when it happens (generated, content/u1 U1_SHOWN), when the question has one.
  const shown = U1_SHOWN[entry.id] ?? null;
  const done = phase === "right" ? at + 1 : at;
  const tray =
    phase === "wrong" ? (
      <AnswerTray
        tone="wrong"
        title="Not yet"
        actionLabel="Try again"
        onAction={() => {
          setPicked(null);
          setPhase("ask");
        }}
      >
        <p>
          You picked "{pickedText}". {hints[Math.min(tried.length, hints.length) - 1] ?? ""}
        </p>
      </AnswerTray>
    ) : phase === "right" ? (
      <AnswerTray tone="right" title="Yes" actionLabel="Continue" onAction={afterRight}>
        <p>{why}</p>
        {shown !== null ? (
          <div className="parts-shown">
            <McqVisualCard visual={shown} />
          </div>
        ) : null}
        {last && tried.length === 0 ? <Takeaway text={parts.takeaway.text} small /> : null}
      </AnswerTray>
    ) : null;
  return (
      <PartsFrame
        node={node}
        part="starter"
        bar={bar(done)}
        reducedMotion={reducedMotion}
        onExit={onExit}
        tray={tray}
        {...(phase === "ask"
          ? {
              foot: (
                <div className="flex gap-3">
                  <ChipPress
                    variant="quiet"
                    block={false}
                    className="mcq-hint__key"
                    aria-label={hintsShown >= hints.length ? "No more hints" : "Hint. Using one loses the flawless bonus"}
                    aria-disabled={hintsShown >= hints.length || undefined}
                    data-used={hintsShown >= hints.length ? "true" : undefined}
                    onClick={showHint}
                  >
                    Hint
                  </ChipPress>
                  <ChipPress className="flex-1" disabled={picked === null} onClick={check}>
                    Check
                  </ChipPress>
                </div>
              ),
            }
          : {})}
      >
        <p className="parts-step">
          Starter, step {at + 1} of {steps.length}
        </p>
        <h2 className="primer-guess__q">{halogenSubscripts(beat.prompt)}</h2>
        {beat.brief !== undefined ? <p className="parts-brief">{beat.brief}</p> : null}
        {hintsShown > 0 ? (
          <ul className="parts-hints" aria-label="Hints" aria-live="polite">
            {hints.slice(0, hintsShown).map((hint) => (
              <li key={hint}>
                <span className="parts-hints__tag">Hint</span>
                <span>{hint}</span>
              </li>
            ))}
          </ul>
        ) : null}
        <GuessOptions
          questionId={beat.id}
          options={beat.options}
          correctOptionId={beat.correctOptionId}
          picked={picked}
          locked={phase !== "ask"}
          checked={phase === "right"}
          showVisual
          onPick={(id) => {
            if (!tried.includes(id)) setPicked(id);
          }}
        />
      </PartsFrame>
  );
}
