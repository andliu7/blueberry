/**
 * The sandbox's arrow-pushing trainer, at #/app/sandbox/mechanism (design:
 * documentation/designs/sandbox-reaction-trainer.md; first slice, 17 Dec
 * 2026: Sn2, Sn1, E1 and E2).
 *
 * Owner, 16 Dec 2026: open on the starting material with the product in 3-D
 * on the right, never auto-play; the student draws the arrows step by step
 * and each step waits for them (Sn1's cation holds until the second step is
 * drawn); after a step, or instead of drawing, a video-style player plays the
 * worked mechanism with pause, scrub and seven speeds.
 *
 * WHO DOES WHAT. Nothing here is new machinery:
 *   - the data is generated with RDKit (scripts/gen_mechanisms.py), steps,
 *     arrows, lone pairs, equivalent atoms and partial charges included;
 *   - drawing and grading is the trainer engine's TrainerScreen, with its
 *     sandbox options on (skeletal canvas, curved arrows, nothing at rest that
 *     points at the answer, misses kept out of the mistake journal);
 *   - playing is the reaction wheel's MechanismTimeline in its video look,
 *     with the count-first beat and the partial charges;
 *   - the 3-D product is reaction mode's ProductModels, from the same row of
 *     the sandbox reaction table.
 * Lazy: SandboxPage loads this only when the mode opens.
 */

import { lazy, Suspense, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { pressClassName } from "../app/ui/Press";
import { hrefForSandbox } from "../app/routes";
import { MechanismTimeline, kindWords, type TeachMarks } from "../cards/wheel/MechanismPlayer";
import { SkeletalStep } from "../cards/wheel/SkeletalStep";
import { buildMechanismScenes, FILL_MAX_BOND_PX, FILL_MAX_FONT_PX, padBox, type Box, type SkeletalScene } from "../cards/wheel/skeletalScene";
import type { WheelMechanism } from "../cards/wheel/types";
import { ProductModels } from "./ReactionMode";
import { pairFor, splitPairId } from "./reactions";
import type { SandboxMechanism } from "./mechanismTypes";
import { findMechanism, playbackFor, questionFromMechanism, reactingAtoms, SANDBOX_MECHANISMS, targetCarbons } from "./mechanismQuestion";
import { markProgress, readProgress, type MechProgress } from "./mechanismProgress";
import { mechanismColorVars } from "../render/mechanismColors";
import "./reactions.css";
import "./mechanism-mode.css";

const TrainerScreen = lazy(() => import("../tabs/trainer/engine/TrainerScreen").then((m) => ({ default: m.TrainerScreen })));

/** The player's arrows and moving electrons take the brand ink, apart from every charge colour. */
const PLAYER_ACCENT = { "--rxw-mp-accent": "var(--bb-primary-ink)" } as CSSProperties;

/** The colour roles as custom properties, for the legend. */
const ROLE_VARS = mechanismColorVars() as CSSProperties;

/** The list's groups, in teaching order. */
const GROUPS: readonly SandboxMechanism["family"][] = ["sn2", "sn1", "e1", "e2"];

export default function MechanismMode({ id, reducedMotion }: { readonly id: string | null; readonly reducedMotion: boolean }) {
  const mech = findMechanism(id);
  const [progress, setProgress] = useState<MechProgress>(() => readProgress());
  if (mech === null) {
    return <MechanismList unknown={id !== null} progress={progress} />;
  }
  return <MechanismScreen key={mech.id} mech={mech} reducedMotion={reducedMotion} onProgress={setProgress} progress={progress} />;
}

function MechanismList({ unknown, progress }: { readonly unknown: boolean; readonly progress: MechProgress }) {
  return (
    <div className="mch">
      {unknown ? <p className="sbx-note">That reaction is not in the sandbox yet.</p> : null}
      <p className="mch-intro">Pick a reaction. Draw its arrows one step at a time, then watch it play.</p>
      {GROUPS.map((family) => {
        const rows = SANDBOX_MECHANISMS.filter((m) => m.family === family);
        if (rows.length === 0) return null;
        return (
          <section key={family} className="sbx-card mch-group" aria-label={rows[0]!.name}>
            <h2 className="mch-group__head">
              <span className="mch-chip">{rows[0]!.name}</span>
              <span>{rows[0]!.longName}</span>
            </h2>
            <ul className="mch-rows">
              {rows.map((m) => {
                const status = progress.byId[m.id]?.status;
                return (
                  <li key={m.id}>
                    <a className="mch-row" href={hrefForSandbox("mechanism", m.id)}>
                      <span className="mch-row__mark" data-status={status ?? "new"} aria-label={status === "done" ? "Done" : status === "watched" ? "Watched" : "Not tried"} />
                      <span className="mch-row__text">
                        <span className="mch-row__title">{m.title}</span>
                        <span className="mch-row__sub">
                          {reagentLine(m)} · {m.steps.length} step{m.steps.length > 1 ? "s" : ""}
                        </span>
                      </span>
                    </a>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

/** The reagent and conditions in one line, without saying the reagent twice ("H₂O, 25 °C", "NaOH"). */
function reagentLine(m: SandboxMechanism): string {
  if (m.conditions === "") return m.reagentLabel;
  return m.conditions.startsWith(m.reagentLabel) ? m.conditions : `${m.reagentLabel} · ${m.conditions}`;
}

/** What the player is showing: steps 1 to `upTo` (1-based, inclusive), opening on `startAt` (0-based). */
interface PlayerOpen {
  readonly upTo: number;
  readonly startAt: number;
  readonly title: string;
}

function MechanismScreen({
  mech,
  reducedMotion,
  progress,
  onProgress,
}: {
  readonly mech: SandboxMechanism;
  readonly reducedMotion: boolean;
  readonly progress: MechProgress;
  readonly onProgress: (p: MechProgress) => void;
}) {
  const question = useMemo(() => questionFromMechanism(mech), [mech]);
  const playback = useMemo(() => playbackFor(mech), [mech]);
  const [drawing, setDrawing] = useState(false);
  const [player, setPlayer] = useState<PlayerOpen | null>(null);
  const [solved, setSolved] = useState(false);
  const n = mech.steps.length;
  const status = progress.byId[mech.id]?.status;
  const index = SANDBOX_MECHANISMS.findIndex((m) => m.id === mech.id);
  const next = SANDBOX_MECHANISMS[(index + 1) % SANDBOX_MECHANISMS.length]!;

  const watchAll = () => {
    setPlayer({ upTo: n, startAt: 0, title: "The whole reaction" });
    if (!solved && status !== "done") onProgress(markProgress(mech.id, "watched"));
  };

  return (
    <div className="mch" style={ROLE_VARS}>
      <a className="mch-back" href={hrefForSandbox("mechanism")}>
        All reactions
      </a>
      <header className="mch-head">
        <span className="mch-chip mch-chip--big">{mech.name}</span>
        <div>
          <p className="mch-head__long">{mech.longName}</p>
          <h2 className="mch-head__title">{mech.title}</h2>
        </div>
      </header>

      <div className="mch-stage">
        <section className="sbx-card mch-start" aria-label="Starting materials">
          <p className="mch-label">Start</p>
          <StartDrawing mech={mech} />
          <p className="mch-arrowline">
            <span className="mch-reagent">{reagentLine(mech)}</span>
          </p>
          <p className="mch-legend">
            <span className="mch-key mch-key--pos">+ δ+</span>
            <span className="mch-key mch-key--neg">− δ−</span>
            <span className="mch-key mch-key--lp">lone pair</span>
          </p>
        </section>
        <ProductPanel mech={mech} reducedMotion={reducedMotion} />
      </div>

      <section className="sbx-card mch-actions" aria-live="polite">
        <p className="mch-brief">{solved ? mech.successLine : mech.brief}</p>
        <div className="mch-buttons">
          <button type="button" className={pressClassName({ variant: "primary" })} onClick={() => setDrawing(true)}>
            {solved || status === "done" ? "Push the arrows again" : "Push the arrows"}
          </button>
          <button type="button" className={pressClassName({ variant: "secondary" })} onClick={watchAll}>
            Play the reaction
          </button>
        </div>
        {solved ? (
          <a className="mch-next" href={hrefForSandbox("mechanism", next.id)}>
            Next reaction: {next.title}
          </a>
        ) : null}
        <p className="mch-source">Checked against {mech.sourceRef}.</p>
      </section>

      {drawing ? (
        <Suspense fallback={<p className="rxn-wait" role="status">Loading the arrows</p>}>
          <div className="rxn-trainer">
            <TrainerScreen
              question={question}
              reducedMotion={reducedMotion}
              curvedArrows
              skeletal
              fill
              recordMistakes={false}
              onStepWon={(k) => setPlayer({ upTo: k + 1, startAt: k, title: `Step ${k + 1}, played` })}
              onWatch={(k) => setPlayer({ upTo: k + 1, startAt: k, title: `Step ${k + 1}, played` })}
              onGiveUp={(k) => {
                // The give-up plays the step the student is stuck on; their drawing stays for when they close it.
                setPlayer({ upTo: k + 1, startAt: k, title: `Step ${k + 1}, shown` });
                if (status !== "done") onProgress(markProgress(mech.id, "watched"));
              }}
              onSolved={() => {
                setSolved(true);
                onProgress(markProgress(mech.id, "done"));
              }}
              onExit={() => setDrawing(false)}
            />
          </div>
        </Suspense>
      ) : null}

      {player !== null ? (
        <StepPlayer mech={mech} playback={playback} open={player} reducedMotion={reducedMotion} onClose={() => setPlayer(null)} />
      ) : null}
    </div>
  );
}

/** The starting materials, skeletal, with every lone pair, the charges and the partial charges. Nothing moves. */
function StartDrawing({ mech }: { readonly mech: SandboxMechanism }) {
  // Scenes over the whole path, so a water that only reacts in a later step is drawn at full strength now.
  const scene = useMemo(() => buildMechanismScenes(mech.steps)[0]!, [mech]);
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(320);
  useEffect(() => {
    const el = ref.current;
    if (el === null) return;
    const read = () => setW(Math.max(200, Math.round(el.getBoundingClientRect().width)));
    read();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const { heightPx: h, maxBondPx, maxFontPx } = startDrawingSize(w);
  return (
    <div ref={ref} className="mch-start__draw">
      <SkeletalStep
        scene={scene}
        progress={0}
        reducedMotion
        box={padBox(scene.box, 0.55)}
        widthPx={w}
        heightPx={h}
        maxBondPx={maxBondPx}
        maxFontPx={maxFontPx}
        label={`Starting materials: ${mech.title}`}
        marks={{ polar: mech.steps[0]!.polar }}
      />
    </div>
  );
}

/**
 * The start card's drawing size for its width (owner, 17 Dec 2026: the molecule sat small in a big card). The
 * height follows the width so a wide card gets a tall drawing, and the bond cap is the filled player's, so the
 * start and the player draw the molecule at about the same size. Pure, so a test reads it.
 */
export function startDrawingSize(widthPx: number): { heightPx: number; maxBondPx: number; maxFontPx: number } {
  const heightPx = Math.round(Math.min(420, Math.max(240, widthPx * 0.62)));
  return { heightPx, maxBondPx: widthPx < 600 ? FILL_MAX_BOND_PX.phone : FILL_MAX_BOND_PX.wide, maxFontPx: FILL_MAX_FONT_PX };
}

/**
 * "Where you are going". It opens on the products drawn flat, the same skeletal drawing the student will push
 * arrows on, so an inversion shows as the wedge turned to a hash (critic, 17 Dec 2026: the wedge only showed in
 * the player). The 3-D model from the reaction table is one tap away; that tab is hidden if the row does not resolve.
 */
function ProductPanel({ mech, reducedMotion }: { readonly mech: SandboxMechanism; readonly reducedMotion: boolean }) {
  const [form, setForm] = useState(0);
  const [view, setView] = useState<"drawn" | "3d">("drawn");
  const ids = splitPairId(mech.productRef.pair);
  const pair = ids === null ? null : pairFor(ids.substrate, ids.reagent);
  const outcome = pair?.outcomes.find((o) => o.family === mech.productRef.family);
  const has3d = pair !== null && outcome !== undefined;
  return (
    <div className="mch-product">
      <div className="mch-product__head">
        <p className="mch-label">Where you are going</p>
        {has3d ? (
          <div className="mch-views" role="tablist" aria-label="How to show the products">
            <button type="button" role="tab" aria-selected={view === "drawn"} onClick={() => setView("drawn")}>
              Drawn
            </button>
            <button type="button" role="tab" aria-selected={view === "3d"} onClick={() => setView("3d")}>
              3-D
            </button>
          </div>
        ) : null}
      </div>
      {view === "3d" && has3d ? (
        <ProductModels pair={pair} outcome={outcome} form={form} onForm={setForm} reducedMotion={reducedMotion} />
      ) : (
        <section className="sbx-card mch-start" aria-label="Products">
          <EndDrawing mech={mech} />
        </section>
      )}
    </div>
  );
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

/** The products: the last step's scene at its end, skeletal, with the end's wedge or hash. Nothing moves. */
function EndDrawing({ mech }: { readonly mech: SandboxMechanism }) {
  const scene = useMemo(() => {
    const scenes = buildMechanismScenes(mech.steps);
    return scenes[scenes.length - 1]!;
  }, [mech]);
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(320);
  useEffect(() => {
    const el = ref.current;
    if (el === null) return;
    const read = () => setW(Math.max(200, Math.round(el.getBoundingClientRect().width)));
    read();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const { heightPx: h, maxBondPx, maxFontPx } = startDrawingSize(w);
  return (
    <div ref={ref} className="mch-start__draw">
      <SkeletalStep
        scene={scene}
        progress={1}
        reducedMotion
        box={padBox(endBox(scene), 0.55)}
        widthPx={w}
        heightPx={h}
        maxBondPx={maxBondPx}
        maxFontPx={maxFontPx}
        label={`Products: ${mech.successLine}`}
      />
    </div>
  );
}

/** The video-style player over steps 1 to `upTo`, opening on `startAt`. Escape closes it. */
function StepPlayer({
  mech,
  playback,
  open,
  reducedMotion,
  onClose,
}: {
  readonly mech: SandboxMechanism;
  readonly playback: WheelMechanism;
  readonly open: PlayerOpen;
  readonly reducedMotion: boolean;
  readonly onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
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
  return (
    <div ref={dialogRef} tabIndex={-1} className="rxw-mp mch-player" role="dialog" aria-modal="true" aria-labelledby="mch-player-title" style={PLAYER_ACCENT}>
      <div className="rxw-mp__inner">
        <header className="rxw-mp-head">
          <div className="rxw-mp-head__text">
            <p className="rxw-mp-head__eyebrow">
              {mech.name} · {open.title}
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
        <MechanismTimeline key={`${open.upTo}:${open.startAt}`} mech={shown} reducedMotion={reducedMotion} startAt={open.startAt} teach={teach} video fill />
        <p className="mch-player__keys" aria-hidden>
          Space play or pause · ← → step · 1-4 speed · Esc close
        </p>
      </div>
    </div>
  );
}
