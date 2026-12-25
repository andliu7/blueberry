/**
 * The priming preview a Unit 1 lesson opens on (U1-P2, Justin Sung's
 * "priming"). Round 4:
 *
 *   1. GUESS. Bloom asks the lesson's question in one line, then one real
 *      question from this lesson, with its drawing. The student picks, presses
 *      Check, and the tray says right or wrong with the lesson's own explanation, then
 *      CONTINUE (owner, 25 Dec 2026: "no more lock in choices. it should give
 *      you feedback when you guess at first"). It used to lock the guess in
 *      and keep the verdict for the end of the lesson. It still does not
 *      count, and LessonRecap.tsx still brings the guess back at the end.
 *   2. INTRO (owner, 4 Dec 2026, replacing the concept-map "how the lesson
 *      will go" screen): the lesson's name, one skeletal scheme of its
 *      reaction (IntroScheme.tsx, r3), "Today you'll learn" with two or three items, one or
 *      two lines on how it works, and a "Keep in mind" row of the background
 *      ideas the lesson leans on (resonance, electronegativity, sterics...).
 *      Each of those is a chip: a tap shows its one-line refresher under the
 *      row. One screen, no scroll, on a 390 by 844 phone.
 *
 * Every Orgo II lesson has an intro (beats/priming.ts introFor, rows generated
 * by scripts/gen_lesson_intro.py). Only lessons with a priming row (Units 1
 * to 3) have the guess before it; the rest open straight on the intro.
 * Skippable at every point: SKIP passes the guess, START is always live.
 * The guess content and its no-new-chemistry rule live in content/u1/priming.ts.
 *
 * It reuses the lesson chrome: the same X, the lesson bar (at zero), the
 * question screen's option cards and tiles, and the docked footer with the
 * same keys as the question screen.
 */
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";

import { Berry } from "../mascot/Berry";
import { LOOK_AHEAD } from "../mascot/berryMood";
import { pathwayNode } from "../demo/pathwayMap";
import { bounceIn } from "../tabs/pathway/pathFollow";
import { ChipPress } from "./ChipPress";
import { ExitMark } from "./chromeIcons";
import { AnswerTray, TrayWhy } from "./AnswerTray";
import { GuessOptions, focusWhenLive, halogenSubscripts } from "./primerParts";
import { IntroScheme } from "./IntroScheme";
import { guessFor, guessPayoff, type LessonIntro, type LessonPriming } from "./priming";
import "./beat-chrome.css";
import "./preview.css";

export interface LessonPreviewProps {
  readonly node: string;
  /** The guess's lesson question; null for a lesson with no priming row (no guess). */
  readonly priming: LessonPriming | null;
  /** The intro screen's content. */
  readonly intro: LessonIntro;
  /** The lesson bar, at zero. */
  readonly strip: ReactNode;
  readonly reducedMotion: boolean;
  /** START. `guess` is the option the student tapped, or null if they skipped. */
  readonly onStart: (guess: string | null) => void;
  readonly onExit: () => void;
  /** Switches that leave Learn or the Starter out, for a student who may choose (parts/plan.ts skipOffer). */
  readonly choose?: ReactNode;
  /** The start key's words. "Start lesson" unless the choice above changes what starts. */
  readonly startLabel?: string;
}

/** How far above his spot he starts, and how far to the right: he leapt off the Start card, which is up there. */
const DROP = { x: 70, y: -170 } as const;

type Phase = "guess" | "answered" | "intro";

export function LessonPreview({ node, priming, intro, strip, reducedMotion, onStart, onExit, choose, startLabel = "Start lesson" }: LessonPreviewProps) {
  const title = pathwayNode(node)?.title ?? "";
  const guess = priming === null ? null : guessFor(node);

  const [phase, setPhase] = useState<Phase>(guess === null ? "intro" : "guess");
  // The "Keep in mind" chip whose refresher is open, or null.
  const [openKeep, setOpenKeep] = useState<string | null>(null);
  // The guess, or null until one is tapped (a skip leaves it null at START).
  const [picked, setPicked] = useState<string | null>(null);
  const payoff = phase === "answered" && picked !== null ? guessPayoff(node, picked) : null;
  // Whether more of the preview sits below the fold: draws the fade and the cue.
  const [moreBelow, setMoreBelow] = useState(false);

  const stageRef = useRef<HTMLDivElement>(null);
  const startRef = useRef<HTMLButtonElement>(null);
  const bloomRef = useRef<HTMLSpanElement>(null);

  // He drops in and bounces to his place, and his bubble opens as he lands
  // (preview.css). He used to blink into an empty page, tiny, for a moment
  // before anything else was there. Once, when the screen opens.
  useLayoutEffect(() => {
    const el = bloomRef.current;
    if (reducedMotion || el === null || typeof el.animate !== "function") return undefined;
    const frames = bounceIn(DROP, { x: 0, y: 0 });
    const total = frames.at(-1)!.ms;
    const run = el.animate(
      frames.map((f) => ({ offset: f.ms / total, transform: `translate(${f.x}px, ${f.y}px) scale(${f.sx}, ${f.sy})` })),
      { duration: total, easing: "linear" },
    );
    return () => run.cancel();
  }, []);

  // The "more below" cue: re-measured on scroll, on resize and on each phase.
  // Only for a real amount: a cue over the last 30px reads as clutter.
  useEffect(() => {
    const stage = stageRef.current;
    if (stage === null) return;
    const measure = () => setMoreBelow(stage.scrollHeight - stage.scrollTop - stage.clientHeight > 64);
    measure();
    stage.addEventListener("scroll", measure, { passive: true });
    window.addEventListener("resize", measure);
    return () => {
      stage.removeEventListener("scroll", measure);
      window.removeEventListener("resize", measure);
    };
  }, [phase]);

  // Each phase starts at the top of the scroller: it is a new screen, not more of the old one.
  useEffect(() => {
    stageRef.current?.scrollTo({ top: 0 });
  }, [phase]);

  // On the intro, START is the main thing to do: put the keyboard on it.
  useEffect(() => {
    if (phase !== "intro") return;
    return focusWhenLive(startRef.current);
  }, [phase]);

  return (
    <div
      className="beat-runner lesson-preview"
      data-preview={node}
      data-phase={phase}
      data-motion={reducedMotion ? "reduced" : "full"}
    >
      <div className="mx-auto flex w-full max-w-xl shrink-0 items-center gap-3 px-4 pt-3 pb-1 md:px-6">
        {/* onClick, not onPointerDown, so Enter and Space work on it too. */}
        <button type="button" onClick={onExit} aria-label="Leave this lesson" title="Leave this lesson" className="lesson-exit">
          <ExitMark />
        </button>
        <div className="min-w-0 flex-1">{strip}</div>
      </div>

      <div
        ref={stageRef}
        className="beat-runner__stage beat-runner__stage--gutter lesson-preview__stage"
        data-more={moreBelow ? "true" : undefined}
      >
        <section className="lesson-preview__body" aria-labelledby="lesson-preview-idea">
          <div className="lesson-preview__coach">
            {/* While he is talking he looks at the student and stays there; he still blinks (owner, 17 Dec). */}
            <span ref={bloomRef} className="lesson-preview__bloom">
            <Berry mood={payoff?.right === true ? "cheer" : "curious"} behaviour="idle" lookAt={LOOK_AHEAD} vivid={phase === "answered" ? "nod" : undefined} sizePx={phase === "intro" ? 44 : 56} reducedMotion={reducedMotion} />
            </span>
            <div className="lesson-preview__bubble">
              {/* r3 (critic r2): on the intro the lesson's name is the heading, not small grey text. */}
              {phase === "intro" ? (
                <h2 id="lesson-preview-idea" className="bb-title-face lesson-preview__idea">
                  {title}
                </h2>
              ) : (
                <>
                  <p className="lesson-preview__lesson">{title}</p>
                  <h2 id="lesson-preview-idea" className="bb-title-face lesson-preview__idea">
                    {priming === null ? title : priming.bigIdea}
                  </h2>
                </>
              )}
            </div>
          </div>

          {guess !== null && phase !== "intro" ? (
            <section className="primer-guess" aria-labelledby="primer-guess-q">
              <p className="lesson-preview__label">Guess first. This one won't count.</p>
              <h3 id="primer-guess-q" className="primer-guess__q">
                {halogenSubscripts(guess.prompt)}
              </h3>
              <GuessOptions
                questionId={guess.id}
                options={guess.options}
                correctOptionId={guess.correctOptionId}
                picked={picked}
                locked={phase === "answered"}
                checked={phase === "answered"}
                showVisual
                onPick={setPicked}
              />
            </section>
          ) : null}

          {phase === "intro" ? (
            <section className="lesson-intro" aria-label="About this lesson">
              {choose}
              {intro.pic === undefined ? null : <IntroScheme node={node} pic={intro.pic} />}
              <div className="lesson-intro__part">
                <h3 id="lesson-intro-learn" className="lesson-preview__label">
                  Today you'll learn
                </h3>
                <ul className="lesson-intro__learn" aria-labelledby="lesson-intro-learn">
                  {intro.learn.map((item) => (
                    <li key={item}>{halogenSubscripts(item)}</li>
                  ))}
                </ul>
              </div>

              <div className="lesson-intro__part">
                <h3 className="lesson-preview__label">How it works</h3>
                <p className="lesson-intro__how">{halogenSubscripts(intro.how)}</p>
              </div>

              {intro.keep.length > 0 ? (
                <div className="lesson-intro__part">
                  <h3 id="lesson-intro-keep" className="lesson-preview__label">
                    Keep in mind
                  </h3>
                  <div className="lesson-intro__keep" role="group" aria-labelledby="lesson-intro-keep">
                    {intro.keep.map((idea) => (
                      <button
                        key={idea.id}
                        type="button"
                        className="lesson-intro__chip"
                        aria-pressed={openKeep === idea.id}
                        aria-controls="lesson-intro-refresher"
                        data-keep={idea.id}
                        onClick={() => setOpenKeep(openKeep === idea.id ? null : idea.id)}
                      >
                        {idea.label}
                      </button>
                    ))}
                  </div>
                  {/* One refresher line at a time, under the row; polite so a screen reader hears it. */}
                  <p id="lesson-intro-refresher" className="lesson-intro__refresher" aria-live="polite" data-open={openKeep === null ? undefined : "true"}>
                    {openKeep === null ? "Tap one for a quick refresher." : intro.keep.find((idea) => idea.id === openKeep)?.line}
                  </p>
                </div>
              ) : null}
            </section>
          ) : null}
        </section>
      </div>

      {payoff !== null ? (
        <AnswerTray
          tone={payoff.right ? "right" : "wrong"}
          title={payoff.right ? "Nice" : "Not quite"}
          {...(payoff.right ? {} : { badge: "First tries don't count" })}
          actionLabel="Continue"
          onAction={() => setPhase("intro")}
        >
          {payoff.right ? null : (
            <>
              <p className="answer-tray__label">Correct answer:</p>
              <p className="answer-tray__answer answer-tray__answer--big">{halogenSubscripts(payoff.answer)}</p>
            </>
          )}
          <TrayWhy lead={payoff.why} {...(payoff.right ? {} : { yours: guess?.options.find((option) => option.id === picked)?.why ?? "" })} />
        </AnswerTray>
      ) : (
      <div className="lesson-end__foot beat-action-bar foot-bleed pb-safe shrink-0 border-t-2 border-bb-border bg-bb-card px-4 pt-3 pb-3 md:px-6">
        {/* The keys stay in the reading column on a wide screen: 33rem is the
            header's max-w-xl less its md:px-6, so their edges meet the
            answer rows' edges exactly (round 3: they overhung by 24px). */}
        {phase === "guess" ? (
          <div className="primer-foot mx-auto flex w-full max-w-[33rem] gap-3">
            <ChipPress variant="quiet" className="primer-foot__skip" onClick={() => setPhase("intro")}>
              Skip
            </ChipPress>
            <ChipPress className="mcq-hint__check" disabled={picked === null} onClick={() => setPhase("answered")}>
              Check
            </ChipPress>
          </div>
        ) : (
          <div className="mx-auto w-full max-w-[33rem]">
            <ChipPress ref={startRef} className="w-full" data-track="lesson.preview_start" data-cta onClick={() => onStart(picked)}>
              {startLabel}
            </ChipPress>
          </div>
        )}
      </div>
      )}
    </div>
  );
}
