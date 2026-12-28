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
import { clampZoom, SandboxModel3D, type Mark, type Turn } from "./SandboxModel3D";
import type { Product3D, SandboxMechanism } from "./mechanismTypes";
import { findMechanism, playbackFor, questionFromMechanism, reactingAtoms, SANDBOX_MECHANISMS, targetCarbons, UNIT_NAMES } from "./mechanismQuestion";
import { markProgress, readProgress, type MechProgress } from "./mechanismProgress";
import { explanationFor, reviewHref, reviewTopics } from "./mechanismReview";
import { mechanismColorVars } from "../render/mechanismColors";
import { WhyButton, WhyMissChip, WhyPosition } from "./why/WhyEntry";
import { MeetMolecules } from "./meet/MeetMolecules";
import { hasMet, markMet, meetFor } from "./meet/meetModel";
import "./reactions.css";
import "./mechanism-mode.css";

const TrainerScreen = lazy(() => import("../tabs/trainer/engine/TrainerScreen").then((m) => ({ default: m.TrainerScreen })));

/** The player's arrows and moving electrons take the brand ink, apart from every charge colour. */
const PLAYER_ACCENT = { "--rxw-mp-accent": "var(--bb-primary-ink)" } as CSSProperties;

/** The colour roles as custom properties, for the legend. */
const ROLE_VARS = mechanismColorVars() as CSSProperties;

/** Unit 0's groups, in teaching order. Later units are one group each, in course order. */
const GROUPS: readonly SandboxMechanism["family"][] = ["sn2", "sn1", "e1", "e2"];

/** The units after unit 0 that have a mechanism, in course order. Pure, so a test reads it. */
export function laterUnits(all: readonly SandboxMechanism[]): readonly number[] {
  return [...new Set(all.filter((m) => m.unit > 0).map((m) => m.unit))].sort((a, b) => a - b);
}

/**
 * A reaction's name with its subscript set as a real subscript: the font drew the Unicode subscript n of "Sₙ2" as a
 * dot, so the chip read "S.2" (24 Dec critic). Screen readers get "SN2". Pure parts, so a test reads them.
 */
export function nameParts(name: string): readonly { readonly text: string; readonly sub: boolean }[] {
  return name.split(/(ₙ)/).filter((t) => t !== "").map((t) => (t === "ₙ" ? { text: "N", sub: true } : { text: t, sub: false }));
}

function NameText({ name }: { readonly name: string }) {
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

/** "3 steps", "1 step". */
function stepCount(m: SandboxMechanism): string {
  return `${m.steps.length} step${m.steps.length > 1 ? "s" : ""}`;
}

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
        const rows = SANDBOX_MECHANISMS.filter((m) => m.unit === 0 && m.family === family);
        if (rows.length === 0) return null;
        return (
          <section key={family} className="sbx-card mch-group" aria-label={rows[0]!.name}>
            <h2 className="mch-group__head">
              <span className="mch-chip"><NameText name={rows[0]!.name} /></span>
              <span>{rows[0]!.longName}</span>
            </h2>
            <ul className="mch-rows">
              {rows.map((m) => {
                const status = progress.byId[m.id]?.status;
                return (
                  <li key={m.id}>
                    <a className="mch-row" href={hrefForSandbox("mechanism", m.id)}>
                      <span className="mch-row__mark" data-status={status ?? "new"} aria-label={status === "done" ? "Done" : status === "watched" ? "Watched" : "Not tried"} />
                      <RowDrawing mech={m} />
                      <span className="mch-row__text">
                        <span className="mch-row__title">{m.title}</span>
                        <span className="mch-row__sub">
                          {reagentLine(m)} · {stepCount(m)}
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
      {laterUnits(SANDBOX_MECHANISMS).map((unit) => {
        const rows = SANDBOX_MECHANISMS.filter((m) => m.unit === unit);
        const unitName = UNIT_NAMES[unit] ?? "";
        return (
          <section key={unit} className="sbx-card mch-group" aria-label={`Unit ${unit}${unitName === "" ? "" : `, ${unitName}`}`}>
            <h2 className="mch-group__head">
              <span className="mch-chip">Unit {unit}</span>
              <span>{unitName}</span>
            </h2>
            <ul className="mch-rows">
              {rows.map((m) => {
                const status = progress.byId[m.id]?.status;
                return (
                  <li key={m.id}>
                    <a className="mch-row" href={hrefForSandbox("mechanism", m.id)}>
                      <span className="mch-row__mark" data-status={status ?? "new"} aria-label={status === "done" ? "Done" : status === "watched" ? "Watched" : "Not tried"} />
                      <RowDrawing mech={m} />
                      <span className="mch-row__text">
                        <span className="mch-row__title"><NameText name={m.name} /></span>
                        <span className="mch-row__sub">
                          {m.title} · {stepCount(m)}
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

/**
 * The scene a still drawing of the starting materials uses: the first step's start, with every molecule at full
 * strength and no arrow. The player dims a molecule the step's arrows do not touch (the second water of an Sn1, the
 * second ester of a Claisen, the enone of a Michael); on the Start card every starting material counts the same
 * (22 Dec critic). Pure, so a test reads it.
 */
export function startScene(mech: SandboxMechanism): SkeletalScene {
  return stillStart(buildMechanismScenes(mech.steps, true)[0]!);
}

/** A step's scene as a still of its start: no arrows, every molecule at full strength. */
function stillStart(first: SkeletalScene): SkeletalScene {
  return { ...first, arrows: [], atoms: first.atoms.map((a) => ({ ...a, bystander: false, enters: false })) };
}

/** The scene a still drawing of the products uses: the last step, read at its end. */
function endScene(mech: SandboxMechanism): SkeletalScene {
  const scenes = buildMechanismScenes(mech.steps, true);
  return scenes[scenes.length - 1]!;
}

/**
 * The list thumbnail's scene: the start, with the hydrogens on carbon left off and the lone pairs kept only on charged
 * atoms. At 148 px a full drawing was a blob of H letters (24 Dec critic, Sn1 and E1). The Start card, the drawing
 * screen and the player still draw every hydrogen and every pair. The box is the kept atoms'. Pure, so a test reads it.
 */
export function thumbScene(mech: SandboxMechanism): SkeletalScene {
  return packScene(foldHydrogens(bareScene(startScene(mech), false)));
}

/**
 * The hydrogens on an O, N or S written into its label (H₂O, not three loose letters). At this size the bond between
 * them is shorter than the letters, so nothing showed that they belong together.
 */
export function foldHydrogens(scene: SkeletalScene): SkeletalScene {
  const byId = new Map(scene.atoms.map((a) => [a.id, a]));
  const host = new Map<string, string>();
  for (const b of scene.bonds) {
    if (b.order0 <= 0) continue;
    for (const [h, x] of [[b.a, b.b], [b.b, b.a]] as const) {
      if (byId.get(h)?.el === "H" && ["O", "N", "S"].includes(byId.get(x)?.el ?? "")) host.set(h, x);
    }
  }
  const extra = (id: string) => [...host.values()].filter((x) => x === id).length;
  return {
    ...scene,
    atoms: scene.atoms.filter((a) => !host.has(a.id)).map((a) => ({ ...a, h: a.h + extra(a.id) })),
    bonds: scene.bonds.filter((b) => !host.has(b.a) && !host.has(b.b)),
  };
}

/**
 * The molecules of a still scene set side by side in a row, left to right as they were, a bond and a half apart, each
 * centred on the row. The player poses partners for the reaction (a nucleophile behind the carbon, two bonds out), which
 * at thumbnail size left each molecule a speck in a wide box. Pure, so a test reads it.
 */
export function packScene(scene: SkeletalScene): SkeletalScene {
  const parent = new Map(scene.atoms.map((a) => [a.id, a.id]));
  const find = (x: string): string => {
    let r = x;
    while (parent.get(r) !== r) r = parent.get(r)!;
    return r;
  };
  // Only bonds drawn at the start join molecules: a bond the reaction makes is in the scene with order 0 here.
  const drawn = scene.bonds.filter((b) => b.order0 > 0);
  for (const b of drawn) if (parent.has(b.a) && parent.has(b.b)) parent.set(find(b.a), find(b.b));
  const groups = new Map<string, SceneAtomOf[]>();
  for (const a of scene.atoms) {
    const r = find(a.id);
    groups.set(r, [...(groups.get(r) ?? []), a]);
  }
  const lens = drawn
    .map((b) => {
      const p = scene.atoms.find((a) => a.id === b.a);
      const q = scene.atoms.find((a) => a.id === b.b);
      return p === undefined || q === undefined ? 0 : Math.hypot(p.x0 - q.x0, p.y0 - q.y0);
    })
    .filter((l) => l > 0)
    .sort((x, y) => x - y);
  const unit = lens.length === 0 ? 1 : lens[Math.floor(lens.length / 2)]!;
  const spans = [...groups.values()]
    .map((g) => {
      const xs = g.map((a) => a.x0);
      const ys = g.map((a) => a.y0);
      return { g, minX: Math.min(...xs), maxX: Math.max(...xs), midY: (Math.min(...ys) + Math.max(...ys)) / 2 };
    })
    .sort((p, q) => p.minX + p.maxX - (q.minX + q.maxX));
  const moved = new Map<string, { dx: number; dy: number }>();
  let x = 0;
  for (const sp of spans) {
    const dx = x - sp.minX;
    const dy = -sp.midY;
    for (const a of sp.g) moved.set(a.id, { dx, dy });
    x += sp.maxX - sp.minX + 1.5 * unit;
  }
  const atoms = scene.atoms.map((a) => {
    const d = moved.get(a.id)!;
    return { ...a, x0: a.x0 + d.dx, y0: a.y0 + d.dy, x1: a.x1 + d.dx, y1: a.y1 + d.dy };
  });
  const xs = atoms.map((a) => a.x0);
  const ys = atoms.map((a) => a.y0);
  const box = atoms.length === 0 ? scene.box : { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
  return { ...scene, atoms, box, focus: box };
}

type SceneAtomOf = SkeletalScene["atoms"][number];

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

/** Size of the small starting-material drawing on a list row, px. */
const ROW_DRAW = { w: 148, h: 84 } as const;

/** The starting materials, small, beside a reaction's name in the list: a structure wherever a molecule is named. */
function RowDrawing({ mech }: { readonly mech: SandboxMechanism }) {
  const scene = useMemo(() => thumbScene(mech), [mech]);
  return (
    <span className="mch-row__draw" aria-hidden>
      <SkeletalStep scene={scene} progress={0} reducedMotion box={padBox(scene.box, THUMB_PAD)} widthPx={ROW_DRAW.w} heightPx={ROW_DRAW.h} maxBondPx={24} maxFontPx={12} label="" />
    </span>
  );
}

/** Room round a thumbnail, in bond lengths: enough that a letter at the edge (the N of cyanide) is not cut. */
export const THUMB_PAD = 1;

/** The reagent and conditions in one line, without saying the reagent twice ("H₂O, 25 °C", "NaOH", "1. NaOEt  2. H₃O⁺"). */
export function reagentLine(m: Pick<SandboxMechanism, "conditions" | "reagentLabel">): string {
  if (m.conditions === "") return m.reagentLabel;
  return m.conditions.includes(m.reagentLabel) ? m.conditions : `${m.reagentLabel} · ${m.conditions}`;
}

/**
 * Room round the still drawings, in bond lengths. The drawing fades out any molecule no arrow touches yet when it
 * sits within about two letter heights of the edge (skeletalScene's edge fade, made for the moving player). At 0.55
 * that hid the second water of Sn1 and the second ester of a Claisen from the Start card, so the student did not
 * see every starting material. One bond length keeps every molecule clear of that fade.
 */
export const STILL_PAD = 1;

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
  // Bumped by the player's "Next step" button: presses the drawing screen's Continue (TrainerScreen continueSignal).
  const [continueSignal, setContinueSignal] = useState(0);
  // Bumped by "Try again": wipes the step on the drawing screen (TrainerScreen retrySignal).
  const [retrySignal, setRetrySignal] = useState(0);
  // "Why this position?" for a ring that already holds a group: null is closed, "" opens it at its start.
  const [why, setWhy] = useState<string | null>(null);
  // The answer sheet's line while one is up, so a miss at a wrong place can offer that view.
  const [verdictLine, setVerdictLine] = useState<string | null>(null);
  // "Meet the molecules": pops up before the first drawing of a reaction, and again from its own button.
  const meet = useMemo(() => meetFor(mech), [mech]);
  const meetScenes = useMemo(() => buildMechanismScenes(mech.steps, true).map(stillStart), [mech]);
  // "draw" goes on to the drawing when it ends; "look" came from the button and just closes.
  const [meeting, setMeeting] = useState<"draw" | "look" | null>(null);
  const startDrawing = () => {
    if (meet !== null && !finished && !hasMet(mech.id)) setMeeting("draw");
    else setDrawing(true);
  };
  const n = mech.steps.length;
  const status = progress.byId[mech.id]?.status;
  const explanation = explanationFor(mech.id);
  const finished = solved || status === "done";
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
        <span className="mch-chip mch-chip--big"><NameText name={mech.name} /></span>
        <div>
          <p className="mch-head__long">{mech.longName}</p>
          <h2 className="mch-head__title">{mech.title}</h2>
        </div>
      </header>

      {/* The start and the two buttons share the first column, so both are on the first screen at every size: on a
          phone the product came first and pushed the Start card and Push the arrows a screen down (22 Dec critic). */}
      <div className="mch-stage">
        <div className="mch-first">
          <section className="sbx-card mch-start" aria-label="Starting materials">
            <div className="mch-start__top">
              <p className="mch-label">Start</p>
              <p className="mch-arrowline">
                <span className="mch-reagent">{reagentLine(mech)}</span>
                <svg className="mch-rxnarrow" viewBox="0 0 64 14" width="48" height="11" role="img" aria-label="gives">
                  <path d="M1 7 H58 M51 2 L60 7 L51 12" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </p>
            </div>
            <StartDrawing mech={mech} />
            <Legend />
            {meet === null ? null : (
              <button type="button" className="mch-quiet" onClick={() => setMeeting("look")}>
                Meet the molecules
              </button>
            )}
          </section>

          <section className="sbx-card mch-actions" aria-live="polite">
            {finished ? <p className="mch-label">What happened</p> : null}
            {finished && explanation !== null ? (
              <ol className="mch-why">
                {explanation.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ol>
            ) : (
              <p className="mch-brief">{finished ? mech.successLine : mech.brief}</p>
            )}
            {finished ? <WhyButton mechId={mech.id} onOpen={() => setWhy("")} /> : null}
            {finished ? <Refresher family={mech.family} /> : null}
            {/* One button before the student has drawn it: the reaction plays once the arrows are locked in, so a second
                big "play" button beside this one was confusing (owner, 25 Dec). Watching first is the quiet way out. */}
            <div className="mch-buttons">
              <button type="button" className={pressClassName({ variant: "primary" })} onClick={startDrawing}>
                {finished ? "Try again" : "Draw the arrows"}
              </button>
              {finished ? (
                <button type="button" className={pressClassName({ variant: "secondary" })} onClick={watchAll}>
                  Replay
                </button>
              ) : (
                <button type="button" className="mch-quiet" onClick={watchAll}>
                  Not sure? Watch it first
                </button>
              )}
            </div>
            {finished ? (
              <a className="mch-next" href={hrefForSandbox("mechanism", next.id)}>
                Next reaction: {next.title}
              </a>
            ) : null}
            <p className="mch-source">Checked against {mech.sourceRef}.</p>
          </section>
        </div>
        <ProductPanel mech={mech} reducedMotion={reducedMotion} />
      </div>

      {meeting !== null && meet !== null ? (
        <MeetMolecules
          meet={meet}
          scenes={meetScenes}
          onDone={() => {
            markMet(mech.id);
            setMeeting(null);
            setDrawing(true);
          }}
          onSkip={() => {
            markMet(mech.id);
            setMeeting(null);
            if (meeting === "draw") setDrawing(true);
          }}
        />
      ) : null}

      {drawing ? (
        <Suspense fallback={<p className="rxn-wait" role="status">Loading the arrows</p>}>
          <div className="rxn-trainer">
            <TrainerScreen
              question={question}
              reducedMotion={reducedMotion}
              curvedArrows
              skeletal
              fill
              instant
              headerEnd={
                <>
                  <WhyMissChip mech={mech} headline={verdictLine} onOpen={setWhy} />
                  <GoalChip mech={mech} />
                </>
              }
              recordMistakes={false}
              continueSignal={continueSignal}
              retrySignal={retrySignal}
              onVerdictLine={setVerdictLine}
              onStepWon={(k) => setPlayer({ upTo: k + 1, startAt: k, title: playedTitle(k, n), won: true })}
              onWatch={(k) => setPlayer({ upTo: k + 1, startAt: k, title: playedTitle(k, n), won: true })}
              onGiveUp={(k) => {
                // The give-up plays the step the student is stuck on; their drawing stays for when they close it.
                setPlayer({ upTo: k + 1, startAt: k, title: `Step ${k + 1} of ${n}, shown` });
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

/** The drawing's key. Each mark sits in its own box with its meaning beside it, so "δ+" never runs into the next one. */
function Legend() {
  return (
    <ul className="mch-legend" aria-label="Key">
      <li>
        <span className="mch-key mch-key--pos" aria-hidden>δ+</span>
        <span>partly positive</span>
      </li>
      <li>
        <span className="mch-key mch-key--neg" aria-hidden>δ−</span>
        <span>partly negative</span>
      </li>
      <li>
        <span className="mch-key mch-key--lp" aria-hidden>
          <svg viewBox="0 0 16 8" width="16" height="8">
            <circle cx="4" cy="4" r="2.6" fill="currentColor" />
            <circle cx="12" cy="4" r="2.6" fill="currentColor" />
          </svg>
        </span>
        <span>lone pair</span>
      </li>
    </ul>
  );
}

/** The ideas the explanation leans on. A press opens one line to read here, with a link to the page that teaches it. */
function Refresher({ family }: { readonly family: string }) {
  const topics = reviewTopics(family);
  const [open, setOpen] = useState<string | null>(null);
  const shown = topics.find((t) => t.id === open);
  return (
    <div className="mch-refresh">
      <p className="mch-refresh__ask">Need a refresher?</p>
      <div className="mch-refresh__chips">
        {topics.map((t) => (
          <button key={t.id} type="button" className="mch-refresh__chip" aria-expanded={open === t.id} onClick={() => setOpen(open === t.id ? null : t.id)}>
            {t.label}
          </button>
        ))}
      </div>
      {shown !== undefined ? (
        <p className="mch-refresh__line">
          {shown.line}{" "}
          <a href={reviewHref(shown)}>Open {shown.page}</a>
        </p>
      ) : null}
    </div>
  );
}

/** The starting materials, skeletal, with every lone pair, the charges and the partial charges. Nothing moves. */
function StartDrawing({ mech }: { readonly mech: SandboxMechanism }) {
  // Every starting material at full strength, placed as the player's first frame places them.
  const scene = useMemo(() => startScene(mech), [mech]);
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
        box={padBox(scene.box, STILL_PAD)}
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
export function startDrawingSize(
  widthPx: number,
  viewport: { readonly w: number; readonly h: number } = typeof window === "undefined" ? { w: 1280, h: 900 } : { w: window.innerWidth, h: window.innerHeight },
): { heightPx: number; maxBondPx: number; maxFontPx: number } {
  // Capped by the screen's height too, so the two buttons under the card stay on the first screen (22 Dec critic):
  // a phone's header, a two-line title, the action card and the tab bar take about 670 px, a desktop's header and
  // action card about 520.
  const phone = viewport.w <= 720;
  const room = viewport.h - (phone ? 670 : 520);
  const heightPx = Math.round(Math.min(420, Math.max(phone ? 170 : 240, Math.min(widthPx * 0.62, room))));
  return { heightPx, maxBondPx: widthPx < 600 ? FILL_MAX_BOND_PX.phone : FILL_MAX_BOND_PX.wide, maxFontPx: FILL_MAX_FONT_PX };
}

/**
 * Which view "Where you are going" opens on: 3-D whenever there is a model, as the owner's spec says (16 Dec 2026,
 * "the 3-D product on the right"). The flat drawing, with its wedge or hash, is the other tab. A critic (17 Dec)
 * had the flat drawing first; the spec wins, and the Sn2 entry's own closing line tells the student to turn the
 * model. Pure, so a test reads it.
 */
export function productViewOnOpen(has3d: boolean): "drawn" | "3d" {
  return has3d ? "3d" : "drawn";
}

/** "Where you are going": the product in 3-D (from the reaction table, or the mechanism's own model) and drawn flat. */
function ProductPanel({ mech, reducedMotion }: { readonly mech: SandboxMechanism; readonly reducedMotion: boolean }) {
  const [form, setForm] = useState(0);
  const ids = mech.productRef === undefined ? null : splitPairId(mech.productRef.pair);
  const pair = ids === null ? null : pairFor(ids.substrate, ids.reagent);
  const outcome = pair?.outcomes.find((o) => o.family === mech.productRef?.family);
  const fromTable = pair !== null && outcome !== undefined;
  const has3d = fromTable || mech.product3d !== undefined;
  const [view, setView] = useState<"drawn" | "3d">(() => productViewOnOpen(has3d));
  return (
    <div className="mch-product">
      <div className="mch-product__head">
        <p className="mch-label">Where you are going</p>
        {has3d ? (
          <div className="mch-views" role="tablist" aria-label="How to show the products">
            <button type="button" role="tab" aria-selected={view === "3d"} onClick={() => setView("3d")}>
              3-D
            </button>
            <button type="button" role="tab" aria-selected={view === "drawn"} onClick={() => setView("drawn")}>
              Drawn
            </button>
          </div>
        ) : null}
      </div>
      {view === "3d" && fromTable ? (
        <ProductModels pair={pair} outcome={outcome} form={form} onForm={setForm} reducedMotion={reducedMotion} />
      ) : view === "3d" && mech.product3d !== undefined ? (
        <ProductModel3D model={mech.product3d} name={mech.name} reducedMotion={reducedMotion} />
      ) : (
        <section className="sbx-card mch-start" aria-label="Products">
          <EndDrawing mech={mech} />
        </section>
      )}
    </div>
  );
}

const MODEL_START: Turn = { yaw: -0.35, pitch: 0.3 };
const NO_MARKS: ReadonlyMap<number, Mark> = new Map();
const NO_BADGES = new Map<number, never>();
const NO_TAP = () => {};

/** The product as a turnable 3-D model, for a reaction outside the reaction table. Same controls as ProductModels. */
function ProductModel3D({ model, name, reducedMotion }: { readonly model: Product3D; readonly name: string; readonly reducedMotion: boolean }) {
  const [turn, setTurn] = useState<Turn>(MODEL_START);
  const [zoom, setZoom] = useState(1);
  const [showH, setShowH] = useState(true);
  return (
    <section className="sbx-card rxn-models" aria-label="3-D model of the product">
      <SandboxModel3D atoms={model.atoms} mirrored={false} bonds={model.bonds} turn={turn} onTurn={setTurn} zoom={zoom} onZoom={setZoom} marks={NO_MARKS} badges={NO_BADGES} onAtomTap={NO_TAP} name={`the ${name} product`} reducedMotion={reducedMotion} showH={showH} />
      <div className="sbx-3d-keys">
        <button type="button" className="sbx-key" onClick={() => setZoom(clampZoom(zoom / 1.2))} aria-label="Zoom out">
          −
        </button>
        <button type="button" className="sbx-key" onClick={() => setZoom(clampZoom(zoom * 1.2))} aria-label="Zoom in">
          +
        </button>
        <button type="button" className="sbx-key" aria-pressed={showH} onClick={() => setShowH(!showH)}>
          H
        </button>
        <button
          type="button"
          className="sbx-key sbx-key--wide"
          onClick={() => {
            setTurn(MODEL_START);
            setZoom(1);
          }}
        >
          Reset
        </button>
      </div>
    </section>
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
  const scene = useMemo(() => endScene(mech), [mech]);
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
        box={padBox(endBox(scene), STILL_PAD)}
        widthPx={w}
        heightPx={h}
        maxBondPx={maxBondPx}
        maxFontPx={maxFontPx}
        label={`Products: ${mech.successLine}`}
      />
    </div>
  );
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

/** The video-style player over steps 1 to `upTo`, opening on `startAt`. Escape closes it. */
function StepPlayer({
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
              <NameText name={mech.name} /> · {open.title}
              {step !== undefined && open.upTo < mech.steps.length ? ` · ${kindWords(step.kind)}` : ""}
            </p>
            <h2 id="mch-player-title" className="rxw-mp-head__title">
              {mech.title}
            </h2>
          </div>
          {onRetry !== undefined ? (
            <button type="button" className={`${pressClassName({ variant: "secondary" })} mch-player__next`} onClick={onRetry}>
              Try again
            </button>
          ) : null}
          {onNext !== undefined ? (
            <button type="button" className={`${pressClassName({ variant: "primary" })} mch-player__next`} onClick={onNext}>
              {nextLabel(open.startAt, mech.steps.length)}
            </button>
          ) : null}
          <button type="button" className="rxw-mp-close" aria-label="Close the player" onClick={onClose}>
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden>
              <path d="M6 6 L18 18 M18 6 L6 18" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
            </svg>
          </button>
        </header>
        <MechanismTimeline key={`${open.upTo}:${open.startAt}`} mech={shown} reducedMotion={reducedMotion} startAt={open.startAt} teach={teach} video fill ofSteps={mech.steps.length} />
        <WhyButton mechId={mech.id} step={open.startAt} onOpen={onWhy} />
        <p className="mch-player__keys" aria-hidden>
          Space play or pause · ← → step · 1-7 speed · Esc close
        </p>
      </div>
    </div>
  );
}
