/**
 * The screen a lesson opens on when it has a saved position (lessonSave.ts).
 *
 * THE SAME FAMILY AS THE INTRO (owner, 15 Dec: "It can be more similar to the
 * normal one"). A fresh lesson opens on beats/LessonPreview.tsx: the X and the
 * lesson bar, Bloom with the lesson's name in a speech bubble, the reaction's
 * picture in a card, then its sections, then one key in the footer. This
 * screen keeps that frame piece for piece and swaps only the middle: where the
 * intro teaches ("Today you'll learn", "How it works", "Keep in mind"), this
 * shows where the student is. One label, the lesson's parts with the done ones
 * ticked and the one they stopped in marked, and one quiet count under them
 * ("2 of 9 questions completed"). The picture comes from the same component and
 * the same table as the intro (IntroScheme), so the two never drift apart.
 *
 * The bar in the header is the lesson bar as the student left it, already
 * filled to where they stopped. Two keys in the footer where CHECK and
 * CONTINUE always sit: CONTINUE picks up, START OVER forgets the bookmark.
 * A practice run passes no parts and no picture, and gets the bubble and the
 * count alone.
 *
 * Calm on purpose: nothing moves except Bloom's arrival, because this is a
 * doorway, not a win, and it is usually the first screen after a reload, where
 * the boot loader is the only thing allowed to animate (owner's effects rule,
 * 15 Oct). So the bubble's pop from the intro is switched off here (resume.css).
 *
 * START OVER IS A NEW RUN, SO IT IS CHARGED. The pathway lets a saved lesson
 * back in for free, because CONTINUE is the same visit the student already
 * paid for. A fresh run is not, so START OVER opens the same charge sheet
 * START does, and only a committed entry forgets the bookmark. Closing the
 * sheet leaves the bookmark and this screen exactly as they were, with focus
 * back on START OVER. The sheet's headline names the loss ("erase 4 saved
 * questions?", restartCopy.ts), because this is the one key that wipes a save.
 *
 * FOCUS WAITS FOR THE BOOT LOADER. On a reload #root is inert while the loader
 * is up, and focus() on an inert element does nothing, so CONTINUE takes focus
 * when the loader says it is gone ("blueberry:boot-gone", index.html).
 */

import { Suspense, lazy, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { hrefForLesson } from "../app/routes";
import type { ChargeGateNode } from "../charge/chargeGateModel";
import { economyKindFor, isSectionFinal, pathwayNode } from "../demo/pathwayMap";

import { Berry } from "../mascot/Berry";
import { ChipPress } from "../beats/ChipPress";
import { ExitMark } from "../beats/chromeIcons";
import { IntroScheme } from "../beats/IntroScheme";
import type { RecipeSegment } from "../beats/template";
import type { LessonIntroPic } from "../content/intro/lessonIntro.generated";
import "../beats/beat-chrome.css";
import "../beats/preview.css";
import { LeaveNow } from "./leaveNow";
import { takeResume } from "./resumeNow";
import "./resume.css";

// Loaded only when START OVER is pressed: the sheet pulls in the economy and the app store.
const ChargeGate = lazy(() => import("../charge/ChargeGate").then((m) => ({ default: m.ChargeGate })));

export interface ResumePromptProps {
  /** The node id, so START OVER can charge a fresh entry to it. */
  readonly node: string;
  /** The lesson's name, for example "Naming alkyl halides", the bubble's heading. Empty says "Your lesson". */
  readonly title: string;
  /** The one quiet line on what is saved, for example "2 of 9 questions completed". */
  readonly detail: string;
  /** The lesson's picture, the same one its intro shows (introFor(node).pic). Absent for none. */
  readonly pic?: LessonIntroPic;
  /**
   * The lesson's parts as the strip computes them (template.ts recipeSegments),
   * so the screen can tick the done ones and mark the one the student stopped in.
   * Absent for a practice run, which has no parts.
   */
  readonly steps?: readonly RecipeSegment[];
  /** What the bookmark holds, for example "4 saved questions", so the START OVER sheet can say what it erases. */
  readonly saved: string;
  /** The lesson bar as the student left it. */
  readonly bar: ReactNode;
  readonly reducedMotion: boolean;
  readonly onContinue: () => void;
  readonly onRestart: () => void;
  readonly onExit: () => void;
}

export function ResumePrompt({ node, title, detail, saved, pic, steps, bar, reducedMotion, onContinue, onRestart, onExit }: ResumePromptProps) {
  // The reward slot is not a part of the work, so the list stops before it.
  const parts = (steps ?? []).filter((step) => step.slot !== "reward");
  const continueRef = useRef<HTMLButtonElement>(null);
  const restartRef = useRef<HTMLButtonElement>(null);
  const booted = useBootGone();
  // Tapped on the path: carry on at once, before this screen is painted (resumeNow.ts).
  useLayoutEffect(() => {
    if (takeResume(node)) onContinue();
    // Once, when the screen opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // This screen already says the work is saved, so its X leaves at once (leaveNow.ts), never via the leave sheet.
  const leaveNow = useContext(LeaveNow) ?? onExit;
  // CONTINUE is the likely answer, so the keyboard lands on it, once the app can take focus.
  useEffect(() => {
    if (booted) continueRef.current?.focus({ preventScroll: true });
  }, [booted]);
  /** The charge sheet for START OVER, or null while it is closed. */
  const [restartGate, setRestartGate] = useState<ChargeGateNode | null>(null);
  const gateNode = useMemo(() => restartGateNode(node, title), [node, title]);
  // Fetch the sheet's code while the student reads, so START OVER opens at once rather than after a download.
  useEffect(() => {
    void import("../charge/ChargeGate");
  }, []);

  return (
    <div className="beat-runner resume-prompt" data-motion={reducedMotion ? "reduced" : "full"}>
      <div className="mx-auto flex w-full max-w-xl shrink-0 items-center gap-3 px-4 pt-3 pb-1 md:px-6">
        <button type="button" onClick={leaveNow} aria-label="Leave this lesson" title="Leave this lesson" className="lesson-exit">
          <ExitMark />
        </button>
        <div className="min-w-0 flex-1">{bar}</div>
      </div>

      <div className="beat-runner__stage beat-runner__stage--gutter lesson-preview__stage resume-prompt__stage">
        <section className="lesson-preview__body resume-prompt__body" aria-labelledby="resume-prompt-title">
          {/* The intro's heading, unchanged: Bloom beside a speech bubble holding the lesson's name.
              Bloom pops in once (the arrive reaction in mascot/bloomVivid.ts), then holds still. */}
          <div className="lesson-preview__coach">
            <Berry mood="happy" behaviour="idle" vivid="arrive" vividKey={1} sizePx={44} reducedMotion={reducedMotion} />
            <div className="lesson-preview__bubble">
              <h2 id="resume-prompt-title" className="bb-title-face lesson-preview__idea">
                {title !== "" ? title : "Your lesson"}
              </h2>
            </div>
          </div>

          {/* The intro's picture of the reaction, from the same component and table. */}
          {pic === undefined ? null : <IntroScheme node={node} pic={pic} />}

          {/* Where the intro teaches, this says where the student is: one label, the
              parts, one quiet count. The count shows even when there are no parts. */}
          <div className="lesson-intro__part">
            {parts.length > 0 ? (
              <>
                <h3 id="resume-prompt-progress" className="lesson-preview__label">
                  Progress
                </h3>
                <ol className="resume-steps" aria-labelledby="resume-prompt-progress">
                  {parts.map((step, at) => (
                    <li
                      key={`${step.slot}-${at}`}
                      className="resume-steps__row"
                      data-state={step.state}
                      aria-current={step.state === "current" ? "step" : undefined}
                    >
                      <StepMark state={step.state} />
                      <span>{step.label}</span>
                      {/* Said aloud only: the mark already shows it on screen. */}
                      <span className="sr-only">{step.state === "done" ? ", done" : step.state === "current" ? ", you stopped here" : ""}</span>
                    </li>
                  ))}
                </ol>
              </>
            ) : null}
            <p className="resume-prompt__saved">{detail}</p>
          </div>
        </section>
      </div>

      <div className="lesson-end__foot beat-action-bar foot-bleed pb-safe shrink-0 border-t-2 border-bb-border bg-bb-card px-4 pt-3 pb-3 md:px-6">
        {/* The keys sit in the same reading column as the intro's START (LessonPreview.tsx). */}
        <div className="resume-prompt__keys mx-auto flex w-full max-w-[33rem] flex-col gap-2">
          <ChipPress ref={continueRef} className="w-full" onClick={onContinue} data-resume="continue">
            Continue
          </ChipPress>
          <ChipPress ref={restartRef} variant="quiet" className="w-full" onClick={() => setRestartGate(gateNode)} data-resume="restart">
            Start over
          </ChipPress>
        </div>
      </div>
      {restartGate !== null ? (
        <Suspense fallback={null}>
          <ChargeGate
            node={restartGate}
            restartSaved={saved}
            onClose={() => {
              setRestartGate(null);
              // The sheet unmounts with its dialog, so the browser cannot hand focus back itself.
              // A timeout, not now: the sheet's keys close on pointerdown, and the browser's own
              // mousedown focus step runs after that and would put focus on <body>.
              window.setTimeout(() => restartRef.current?.focus({ preventScroll: true }), 0);
            }}
            onStarted={onRestart}
            reducedMotion={reducedMotion}
          />
        </Suspense>
      ) : null}
    </div>
  );
}

/** The charge door for a fresh run of this lesson, priced the way the pathway prices it. */
function restartGateNode(node: string, title: string): ChargeGateNode {
  const mapNode = pathwayNode(node);
  const kind = mapNode?.playable !== undefined ? economyKindFor(mapNode.kind, mapNode.playable) : "concept";
  const final = isSectionFinal(mapNode ?? { id: node });
  return { id: node, kind, title: title !== "" ? title : node, href: hrefForLesson(node), ...(final ? { final: true } : {}) };
}

/**
 * Whether the boot loader has let go of the app. True at once on an in-app
 * visit; on a reload it flips when index.html fires "blueberry:boot-gone".
 */
function useBootGone(): boolean {
  const [gone, setGone] = useState(() => typeof document === "undefined" || !document.documentElement.hasAttribute("data-boot"));
  useEffect(() => {
    if (gone) return;
    const done = () => setGone(true);
    window.addEventListener("blueberry:boot-gone", done);
    // The loader may have gone between the first render and this effect.
    if (!document.documentElement.hasAttribute("data-boot")) done();
    return () => window.removeEventListener("blueberry:boot-gone", done);
  }, [gone]);
  return gone;
}

/**
 * The small mark at the start of each part's row: a green disc with a dark
 * tick for done (dark ink on the goal green, theme.css), a violet ring with a
 * dot for the part the student stopped in, and an empty grey ring for the ones
 * still to come. Drawn, not an icon font, so it follows the theme's tokens.
 */
function StepMark({ state }: { readonly state: RecipeSegment["state"] }) {
  return (
    <svg className="resume-steps__mark" viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
      {state === "done" ? (
        <>
          <circle cx="10" cy="10" r="9" fill="var(--progress)" />
          <path d="M5.8 10.4l2.7 2.7 5.7-5.9" fill="none" stroke="var(--progress-ink)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </>
      ) : state === "current" ? (
        <>
          <circle cx="10" cy="10" r="8" fill="none" stroke="var(--bb-primary)" strokeWidth="2.5" />
          <circle cx="10" cy="10" r="3.5" fill="var(--bb-primary)" />
        </>
      ) : (
        <circle cx="10" cy="10" r="8" fill="none" stroke="var(--bb-border)" strokeWidth="2" />
      )}
    </svg>
  );
}
