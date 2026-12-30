/**
 * Drawing one sandbox reaction, start to finish: the trainer screen, the video-style player over it after each won
 * step, and "Why this position?". Lifted out of MechanismMode (28 Dec 2026) so the reaction page and Reaction of the
 * Day draw a reaction in the same way (design: documentation/designs/reaction-rounds-and-daily.md).
 *
 * It keeps no score of its own: the host gets one mark per step and decides what the drawing was worth.
 */

import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { ANSWER_CHECK_MS } from "@/components/ui/answer-check";
import { pressClassName } from "../app/ui/Press";
import { DOUBLE_TAP_MS } from "../beats/AnswerTray";
import { MechanismTimeline, kindWords, type TeachMarks } from "../cards/wheel/MechanismPlayer";
import { SkeletalStep } from "../cards/wheel/SkeletalStep";
import { buildMechanismScenes, padBox, type Box, type SkeletalScene } from "../cards/wheel/skeletalScene";
import type { WheelMechanism } from "../cards/wheel/types";
import { keepTabInside } from "../tabs/trainer/engine/keepTabInside";
import { unaidedQuestion } from "../tabs/trainer/engine/question";
import type { SandboxMechanism } from "./mechanismTypes";
import { playbackFor, promptGivesItAway, questionFromMechanism, reactingAtoms, targetCarbons } from "./mechanismQuestion";
import { markProgress } from "./mechanismProgress";
import { mechanismColorVars } from "../render/mechanismColors";
import { WhyButton, whyFor, WhyMissChip, WhyPosition } from "./why/WhyEntry";
import "./reactions.css";
import "./mechanism-mode.css";

const TrainerScreen = lazy(() => import("../tabs/trainer/engine/TrainerScreen").then((m) => ({ default: m.TrainerScreen })));

/**
 * From a won step to its player. The check must be off the screen first (its first frame can be 100 ms late), and the
 * sheet, with its Why? key, needs a moment on its own so there is time to reach for it. Any touch keeps the sheet.
 */
export const SHEET_ALONE_MS = ANSWER_CHECK_MS + 900;

/** The player's arrows and moving electrons take the brand ink, apart from every charge colour. */
const PLAYER_ACCENT = { "--rxw-mp-accent": "var(--bb-primary-ink)" } as CSSProperties;

/** The colour roles as custom properties, for the legend. */
export const ROLE_VARS = mechanismColorVars() as CSSProperties;

/**
 * A reaction's name with its subscript set as a real subscript: the font drew the Unicode subscript n of "Sₙ2" as a
 * dot, so the chip read "S.2" (24 Dec critic). Screen readers get "SN2". Pure parts, so a test reads them.
 */
export function nameParts(name: string): readonly { readonly text: string; readonly sub: boolean }[] {
  return name.split(/(ₙ)/).filter((t) => t !== "").map((t) => (t === "ₙ" ? { text: "N", sub: true } : { text: t, sub: false }));
}

export function NameText({ name }: { readonly name: string }) {
  return (
    <>
      {nameParts(name).map((p, i) =>
        p.sub ? (
          <sub key={i} className="mch-sub">
            {p.text}
          </sub>
        ) : (
          <span key={i}>{p.text}</span>
        ),
      )}
    </>
  );
}

/** How one step went: the checks that came back wrong, and whether a ring, a hint or the answer was shown. */
export interface StepMark {
  readonly misses: number;
  readonly helped: boolean;
}

export interface MechanismDrawingProps {
  readonly mech: SandboxMechanism;
  /** "ring": the next arrow's start is ringed. "hint": no ring, Hint from the start. "none": Hint only after two misses on a step. */
  readonly assist: "ring" | "hint" | "none";
  /** The product, in view while drawing. */
  readonly showGoal: boolean;
  readonly reducedMotion: boolean;
  /** The student left before the end. Not called after onFinished. */
  readonly onExit: () => void;
  /** The last step was continued past. Fires once, with one mark per step in order. */
  readonly onFinished: (marks: readonly StepMark[]) => void;
  /** False when watching a step must not be noted in the student's collection (the Orgo I draft). */
  readonly keepRecord?: boolean;
}

export default function MechanismDrawing({ mech, assist, showGoal, reducedMotion, onExit, onFinished, keepRecord = true }: MechanismDrawingProps) {
  const question = useMemo(() => {
    const full = questionFromMechanism(mech);
    return assist === "none" ? unaidedQuestion(full, promptGivesItAway) : full;
  }, [mech, assist]);
  const playback = useMemo(() => playbackFor(mech), [mech]);
  const n = mech.steps.length;
  const marks = useRef<StepMark[]>([]);
  const finished = useRef(false);
  const [player, setPlayer] = useState<PlayerOpen | null>(null);
  // Bumped by the player's "Next step" button: presses the drawing screen's Continue (TrainerScreen continueSignal).
  const [continueSignal, setContinueSignal] = useState(0);
  // Bumped by "Try again": wipes the step on the drawing screen (TrainerScreen retrySignal).
  const [retrySignal, setRetrySignal] = useState(0);
  // "Why this position?" for a ring that already holds a group: null is closed, "" opens it at its start.
  const [why, setWhy] = useState<string | null>(null);
  // The answer sheet's line while one is up, so a miss at a wrong place can offer that view.
  const [verdictLine, setVerdictLine] = useState<string | null>(null);

  // A won step plays the check mark first, then leaves the answer sheet alone for a moment, then plays its own animation.
  const playTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(playTimer.current), []);
  // A press or a key while the check plays means the student is using the answer sheet (Why? is on it), so the player
  // does not open over it. Replay still opens it.
  const stayOnSheet = () => window.clearTimeout(playTimer.current);
  // useCallback keeps one function across renders, so the trainer's effect runs only when its line changes.
  const hearVerdict = useCallback((line: string | null) => {
    // Continue pressed before the player opened: the student has moved on, so it stays shut.
    if (line === null) window.clearTimeout(playTimer.current);
    setVerdictLine(line);
  }, []);

  return (
    <div className="mch-drawing" style={ROLE_VARS} onPointerDownCapture={stayOnSheet} onKeyDownCapture={stayOnSheet}>
      <Suspense fallback={<p className="bb-loading rxn-wait" role="status">Loading the arrows</p>}>
        <div className="rxn-trainer">
          <TrainerScreen
            question={question}
            reducedMotion={reducedMotion}
            curvedArrows
            skeletal
            fill
            instant
            assist={assist}
            headerEnd={
              <>
                <WhyMissChip mech={mech} headline={verdictLine} onOpen={setWhy} />
                {showGoal ? <GoalChip mech={mech} /> : null}
              </>
            }
            recordMistakes={false}
            continueSignal={continueSignal}
            retrySignal={retrySignal}
            onVerdictLine={hearVerdict}
            onStepTally={(k, mark) => {
              // A step drawn again after it was won reports again, with its earlier misses still in the count.
              marks.current[k] = mark;
            }}
            onStepWon={(k) => {
              playTimer.current = window.setTimeout(() => setPlayer({ upTo: k + 1, startAt: k, title: playedTitle(k, n), won: true }), SHEET_ALONE_MS);
            }}
            onWatch={(k) => setPlayer({ upTo: k + 1, startAt: k, title: playedTitle(k, n), won: true })}
            onGiveUp={(k) => {
              // The give-up plays the step the student is stuck on; their drawing stays for when they close it.
              setPlayer({ upTo: k + 1, startAt: k, title: `Step ${k + 1} of ${n}, shown` });
              if (keepRecord) markProgress(mech.id, "watched");
            }}
            onSolved={() => {
              finished.current = true;
              onFinished([...marks.current]);
            }}
            onExit={() => {
              // The trainer also exits right after its last Continue; the host has already heard onFinished.
              if (!finished.current) onExit();
            }}
          />
        </div>
      </Suspense>

      {why !== null ? (
        <Suspense fallback={null}>
          <WhyPosition id={mech.id} place={why} reducedMotion={reducedMotion} onClose={() => setWhy(null)} />
        </Suspense>
      ) : null}

      {player !== null && why === null ? (
        <StepPlayer
          onWhy={() => setWhy("")}
          mech={mech}
          playback={playback}
          open={player}
          reducedMotion={reducedMotion}
          onClose={() => setPlayer(null)}
          onNext={
            player.won === true
              ? () => {
                  setPlayer(null);
                  setContinueSignal((c) => c + 1);
                }
              : undefined
          }
          onRetry={
            player.won === true
              ? () => {
                  setPlayer(null);
                  setRetrySignal((c) => c + 1);
                }
              : undefined
          }
        />
      ) : null}
    </div>
  );
}

/**
 * The player's title for a step just drawn: counted against the whole mechanism, so the second of three steps does
 * not read "Step 2 of 2" (24 Dec critic). Pure, so a test reads it.
 */
export function playedTitle(k: number, n: number): string {
  return `Step ${k + 1} of ${n}, played`;
}

/** The player's one-tap way on after a won step: the next step, or the end on the last. Pure, so a test reads it. */
export function nextLabel(k: number, n: number): string {
  return k + 1 < n ? "Next step" : "Finish";
}

/** What the player is showing: steps 1 to `upTo` (1-based, inclusive), opening on `startAt` (0-based). */
interface PlayerOpen {
  readonly upTo: number;
  readonly startAt: number;
  readonly title: string;
  /** Set when the step was just won while drawing: the player then offers the next step as one tap. */
  readonly won?: boolean;
}

/** The reagent and conditions in one line, without saying the reagent twice ("H₂O, 25 °C", "NaOH", "1. NaOEt  2. H₃O⁺"). */
export function reagentLine(m: Pick<SandboxMechanism, "conditions" | "reagentLabel">): string {
  if (m.conditions === "") return m.reagentLabel;
  return m.conditions.includes(m.reagentLabel) ? m.conditions : `${m.reagentLabel} · ${m.conditions}`;
}

/** The scene a still drawing of the products uses: the last step, read at its end. */
export function endScene(mech: SandboxMechanism): SkeletalScene {
  const scenes = buildMechanismScenes(mech.steps, true);
  return scenes[scenes.length - 1]!;
}

/** A scene with the hydrogens on carbon left off and lone pairs kept on charged atoms only; `atEnd` reads the end. */
export function bareScene(start: SkeletalScene, atEnd: boolean): SkeletalScene {
  const el = new Map(start.atoms.map((a) => [a.id, a.el]));
  const onCarbon = new Set<string>();
  for (const b of start.bonds) {
    if ((atEnd ? b.order1 : b.order0) === 0) continue;
    if (el.get(b.a) === "H" && el.get(b.b) === "C") onCarbon.add(b.a);
    if (el.get(b.b) === "H" && el.get(b.a) === "C") onCarbon.add(b.b);
  }
  const atoms = start.atoms
    .filter((a) => !onCarbon.has(a.id) && (!atEnd || a.spent !== "gone"))
    .map((a) => ((atEnd ? a.charge1 : a.charge0) === 0 ? { ...a, lp0: 0, lp1: 0 } : a));
  const kept = new Set(atoms.map((a) => a.id));
  const bonds = start.bonds.filter((b) => kept.has(b.a) && kept.has(b.b));
  const xs = atoms.map((a) => (atEnd ? a.x1 : a.x0));
  const ys = atoms.map((a) => (atEnd ? a.y1 : a.y0));
  const box = atoms.length === 0 ? start.box : { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
  // No arrows: a still drawing has none, and the last step's arrows can name a hydrogen left off here.
  return { ...start, atoms, bonds, arrows: [], box, focus: box };
}

/** The scene box around only the end of a step: where every atom sits once the step is over, spent ones left out. */
export function endBox(scene: SkeletalScene): Box {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const a of scene.atoms) {
    if (a.spent === "gone") continue;
    minX = Math.min(minX, a.x1);
    maxX = Math.max(maxX, a.x1);
    minY = Math.min(minY, a.y1);
    maxY = Math.max(maxY, a.y1);
  }
  return minX === Infinity ? scene.box : { minX, maxX, minY, maxY };
}

/** The goal drawing's height for its 264 px width: the product's own shape, between 160 and 360 px. Pure. */
export function goalHeight(box: Box): number {
  const w = Math.max(0.01, box.maxX - box.minX);
  return Math.round(Math.min(360, Math.max(160, (264 * (box.maxY - box.minY)) / w)));
}

/**
 * The goal's drawing. Hydrogens on carbon are left off, as a textbook draws a product, except on a very small product:
 * methanol without its H letters was a lone stick with nothing at its end (owner, 25 Dec). Pure, so a test reads it.
 */
export function goalScene(mech: SandboxMechanism): SkeletalScene {
  const end = endScene(mech);
  const kept = end.atoms.filter((a) => a.spent !== "gone");
  if (kept.length > SMALL_PRODUCT_ATOMS) return bareScene(end, true);
  const still = { ...end, atoms: kept, arrows: [] };
  const box = endBox(still);
  return { ...still, box, focus: box };
}
const SMALL_PRODUCT_ATOMS = 9;

/**
 * The goal, kept in view while the arrows are drawn (22 Dec critic; the bar is Alchemie, whose puzzles show the
 * product the whole time): a Goal chip at the end of the drawing screen's header opens a drawing of the product, and
 * on a wide screen that drawing stands beside the drawing column the whole time. On a phone it is one tap away.
 */
function GoalChip({ mech }: { readonly mech: SandboxMechanism }) {
  const scene = useMemo(() => goalScene(mech), [mech]);
  const box = useMemo(() => padBox(scene.box, 0.7), [scene]);
  const goalH = goalHeight(box);
  const [open, setOpen] = useState(false);
  // The chip is the word alone: at chip size even a small product with its lone pairs was ink soup (tried, 22 Dec).
  return (
    <div className="mch-goal">
      <button type="button" className="mch-goal__chip" aria-expanded={open} aria-label={open ? "Hide the goal product" : "Show the goal product"} onClick={() => setOpen(!open)}>
        <span className="mch-goal__word">Goal</span>
        <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden>
          <path d={open ? "M2 8 L6 4 L10 8" : "M2 4 L6 8 L10 4"} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      <div className="mch-goal__panel" data-open={open ? "" : undefined}>
        <p className="mch-label">Goal</p>
        <SkeletalStep scene={scene} progress={1} reducedMotion box={box} widthPx={264} heightPx={goalH} maxBondPx={52} maxFontPx={18} label={`The product: ${mech.name}`} />
        <p className="mch-goal__cond">{reagentLine(mech)}</p>
      </div>
    </div>
  );
}

/** The room the player keeps for the two keys at its foot (.mch-player__foot). */
const FOOT_PX = 76;
/** And the room for "Why this position?" above them, on the reactions that have it. */
const WHY_PX = 60;

/** The video-style player over steps 1 to `upTo`, opening on `startAt`. Escape closes it. */
export function StepPlayer({
  mech,
  playback,
  open,
  reducedMotion,
  onClose,
  onNext,
  onRetry,
  onWhy,
}: {
  readonly mech: SandboxMechanism;
  readonly playback: WheelMechanism;
  readonly open: PlayerOpen;
  readonly reducedMotion: boolean;
  readonly onClose: () => void;
  /** Present after a won step: closes the player and goes on to the next step in one tap. */
  readonly onNext?: () => void;
  /** Present after a won step: closes the player and clears the step so it can be drawn again. */
  readonly onRetry?: () => void;
  /** Opens "Why this position?", on the step that attacks a ring with a group. */
  readonly onWhy: () => void;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const openedAt = useRef(0);
  useEffect(() => {
    openedAt.current = performance.now();
  }, []);
  useEffect(() => {
    // Focus the dialog itself, not the close button: with the button focused, Space pressed it and shut the
    // player instead of pausing it.
    dialogRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);
  // The student never scrubs ahead of what they have drawn: the player only holds the steps up to this one.
  const shown = useMemo<WheelMechanism>(() => ({ ...playback, steps: playback.steps.slice(0, open.upTo) }), [playback, open.upTo]);
  const teach = useMemo<TeachMarks>(
    () => ({
      polar: (i) => mech.steps[i]?.polar ?? [],
      numbered: (i) => (mech.steps[i] === undefined ? [] : reactingAtoms(mech.steps[i]!)),
      targets: (i) => (mech.steps[i] === undefined ? [] : targetCarbons(mech.steps[i]!)),
    }),
    [mech],
  );
  const step = mech.steps[open.startAt];
  const hasFoot = onRetry !== undefined || onNext !== undefined;
  return (
    <div ref={dialogRef} tabIndex={-1} className="rxw-mp mch-player" role="dialog" aria-modal="true" aria-labelledby="mch-player-title" style={PLAYER_ACCENT} onKeyDown={keepTabInside}>
      <div className="rxw-mp__inner">
        <header className="rxw-mp-head">
          <div className="rxw-mp-head__text">
            <p className="rxw-mp-head__eyebrow">
              <NameText name={mech.name} /> · {open.title}
              {step !== undefined && open.upTo < mech.steps.length ? ` · ${kindWords(step.kind)}` : ""}
            </p>
            <h2 id="mch-player-title" className="rxw-mp-head__title">
              {mech.title}
            </h2>
          </div>
          <button type="button" className="rxw-mp-close" aria-label="Close the player" onClick={onClose}>
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden>
              <path d="M6 6 L18 18 M18 6 L6 18" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
            </svg>
          </button>
        </header>
        <MechanismTimeline key={`${open.upTo}:${open.startAt}`} mech={shown} reducedMotion={reducedMotion} startAt={open.startAt} teach={teach} video fill footPx={(hasFoot ? FOOT_PX : 0) + (whyFor(mech.id, open.startAt) ? WHY_PX : 0)} ofSteps={mech.steps.length} />
        <WhyButton mechId={mech.id} step={open.startAt} onOpen={onWhy} />
        <p className="mch-player__keys" aria-hidden>
          Space play or pause · ← → step · 1-7 speed · Esc close
        </p>
        {/* At the foot, where the answer sheet's own keys stood. The player opens by itself, so a finger already on its way
            to Continue would leave a reaction it never saw: a tap in the first moment does nothing. */}
        {hasFoot ? (
          <div className="mch-player__foot">
            {onRetry !== undefined ? (
              <button type="button" className={`${pressClassName({ variant: "secondary" })} mch-player__next`} onClick={onRetry}>
                Try again
              </button>
            ) : null}
            {onNext !== undefined ? (
              <button
                type="button"
                className={`${pressClassName({ variant: "primary" })} mch-player__next`}
                onClick={(event) => {
                  if (event.detail === 0 || performance.now() - openedAt.current >= DOUBLE_TAP_MS) onNext();
                }}
              >
                {nextLabel(open.startAt, mech.steps.length)}
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
