/**
 * The stereocenter walk question (piece C, 30 Nov 2026). A molecule is
 * shown; the student taps an atom and says whether it is a stereocenter;
 * then the walk steps out from it one sphere at a time, lighting the atoms
 * and bonds just reached, while the student ranks the groups; then R or S on
 * the 3-D model turned so priority 4 points away.
 *
 * The flow is the pure state machine in stereoWalkModel.ts; this file draws
 * it. The drawing and the 3-D model are the sandbox's own (piece A), so the
 * question and the sandbox look and behave the same. Every answer is RDKit's
 * (stereo.ts). Lazy-loaded: PoolItemsStep and the gallery import it with
 * React.lazy, so the 120 kB of stereo data never joins the first paint.
 *
 * THE FIRST MISS IS THE JUDGED RESULT (KeqTypedQuestion's rule): it is sent
 * the moment it happens; a clean run is sent when the question ends.
 *
 * Reduced motion: chips and notes appear at once (stereoWalk.css), and the
 * 3-D model jumps instead of sliding (SandboxModel3D).
 */
import { useEffect, useMemo, useReducer, useRef, useState } from "react";

import { AnswerTray, TrayWhy } from "../beats/AnswerTray";
import type { BeatResult, MasteryLevel } from "../beats/types";
import { place } from "../beats/model3d";
import { Press } from "../app/ui/Press";
import { SandboxDrawing2D } from "./SandboxDrawing2D";
import { SandboxModel3D, type Badge, type Mark, type Turn } from "./SandboxModel3D";
import { drawnBonds, modelAtoms, turnFourBack } from "./sandboxModel";
import { priorities, stereoMolecule, type SphereBranch } from "./stereo";
import {
  branchAtoms,
  branchBonds,
  branchDuplicates,
  initialWalk,
  knownRanks,
  sameFrames,
  setText,
  walkReducer,
  type RankFrame,
  type WalkState,
} from "./stereoWalkModel";
import type { StereoWalkSpec } from "./stereoWalkSpec";
import "./sandbox.css";
import "./stereoWalk.css";

export interface StereoWalkQuestionProps {
  readonly question: StereoWalkSpec;
  readonly level?: MasteryLevel;
  readonly onResult?: (result: BeatResult) => void;
  readonly onContinue?: () => void;
  /** Passed down when the caller already knows; otherwise read from the OS once. */
  readonly reducedMotion?: boolean;
  /** The pool entry's explanation, shown in the tray at the end. */
  readonly explanation?: string;
}

function osReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

const NO_EDITS = new Map();
const NO_BADGES: ReadonlyMap<number, Badge> = new Map();

export function StereoWalkQuestion({ question: q, level = 2, onResult, onContinue, reducedMotion, explanation }: StereoWalkQuestionProps) {
  const mol = stereoMolecule(q.moleculeId);
  if (mol === null) throw new Error(`stereo walk ${q.id}: no molecule ${q.moleculeId}`);
  const [state, dispatch] = useReducer(walkReducer, q, initialWalk);
  const [still] = useState(() => reducedMotion ?? osReducedMotion());
  const [view, setView] = useState<"2d" | "3d">("2d");
  const atoms = useMemo(() => modelAtoms(mol, false), [mol]);
  const [turn, setTurn] = useState<Turn>({ yaw: 0.5, pitch: -0.35 });
  const [zoom, setZoom] = useState(1);
  const bonds = useMemo(() => drawnBonds(mol, NO_EDITS), [mol]);

  // The judged result: the first miss, the moment it happens, or a clean finish.
  const sent = useRef(false);
  const started = useRef(Date.now());
  useEffect(() => {
    if (sent.current || onResult === undefined) return;
    if (!state.missed && state.stage !== "done") return;
    sent.current = true;
    const base = { beatId: q.id, level, elapsedMs: Date.now() - started.current, at: new Date().toISOString(), cause: "no_named_cause_logged" } as const;
    onResult(state.missed ? { ...base, kind: "invalid" } : { ...base, kind: "correct", cause: "matches_requested_route" });
  }, [state.missed, state.stage, onResult, q.id, level]);

  // R or S is read on the 3-D model with priority 4 at the back: turn it there once.
  const labelAt = state.stage === "label" && state.centre !== null ? state.centre : null;
  useEffect(() => {
    if (labelAt === null) return;
    setTurn(turnFourBack(atoms, mol, labelAt));
    setZoom(1);
    setView("3d");
  }, [labelAt, atoms, mol]);

  const frame: RankFrame | undefined = state.stage === "rank" ? state.frames[state.frameAt] : undefined;
  const explainFrames = state.stage === "explain" && state.explainAtom !== null ? sameFrames(mol, state.explainAtom) : [];
  const explainFrame = explainFrames[state.explainAt];

  // What is lit: rings, priority badges and bonds, shared by both views.
  const { marks, badges, lit } = useMemo(() => {
    const marks = new Map<number, Mark>();
    const badges = new Map<number, Badge>();
    let lit = new Set<string>();
    if (state.stage === "find" && state.picked !== null) marks.set(state.picked, "sel");
    if (explainFrame !== undefined && state.explainAtom !== null) {
      const at = state.explainAtom;
      marks.set(at, "sel");
      const froms = explainFrame.branches.map((b) => b.from);
      for (const f of froms) for (const a of branchAtoms(mol, at, f, explainFrame.sphere)) marks.set(a, "walk");
      lit = branchBonds(mol, at, froms, explainFrame.sphere);
    }
    if (state.centre !== null && state.stage !== "find" && state.stage !== "explain") {
      const c = state.centre;
      marks.set(c, "sel");
      const ranks = state.stage === "rank" ? knownRanks(state) : new Map(priorities(mol, c).map((n, i) => [n, i + 1]));
      for (const [n, r] of ranks) badges.set(n, { n: r });
      if (state.stage === "label" || state.stage === "done") for (const n of ranks.keys()) if (!marks.has(n)) marks.set(n, "walk");
      if (frame !== undefined) {
        // A group already ranked drops its glow, so what stays lit is what is still being compared.
        const active = frame.members.filter((m) => !(ranks.has(m) && frame.kind === "order" && (frame.sphere > 1 || state.taken > 0)));
        for (const m of active) for (const a of branchAtoms(mol, c, m, frame.sphere)) if (a !== c) marks.set(a, "walk");
        lit = branchBonds(mol, c, active, frame.sphere);
      }
    }
    return { marks, badges, lit };
  }, [state, frame, explainFrame, mol]);

  const tap = (atom: number) => dispatch({ type: "tap", atom });
  const lastExplain = explainFrame !== undefined && state.explainAt + 1 >= explainFrames.length;
  const prompt = promptFor(state, frame, explainFrame?.sphere ?? null, mol.stereocenters.length > 0, lastExplain);

  return (
    <div className={`swq${still ? " swq--still" : ""}`} data-question={q.id} data-stage={state.stage}>
      <p className="swq__name">{mol.name}</p>
      <p className="swq__prompt bb-h3">{prompt}</p>

      <div className="swq__views" role="tablist" aria-label="View">
        <button type="button" role="tab" aria-selected={view === "2d"} onClick={() => setView("2d")}>
          Drawing
        </button>
        <button type="button" role="tab" aria-selected={view === "3d"} onClick={() => setView("3d")}>
          3-D
        </button>
      </div>

      <div className="swq__stage">
        {view === "2d" ? (
          <SandboxDrawing2D mol={mol} bonds={bonds} marks={marks} badges={badges} hands={null} wedgeable={null} onAtomTap={tap} onBondTap={() => undefined} litBonds={lit} />
        ) : (
          <div className="swq__model">
            <SandboxModel3D
              atoms={atoms}
              mirrored={false}
              bonds={mol.bonds}
              turn={turn}
              onTurn={setTurn}
              zoom={zoom}
              onZoom={setZoom}
              marks={marks}
              badges={state.stage === "label" || state.stage === "done" ? NO_BADGES : badges}
              onAtomTap={tap}
              name={mol.name}
              reducedMotion={still}
              // Only the H atoms the walk has reached or ranked: every other H hides the groups being compared.
              showH={false}
            />
            {state.centre !== null && (state.stage === "label" || state.stage === "done") ? (
              <RankOverlay atoms={atoms} ranking={priorities(mol, state.centre)} turn={turn} zoom={zoom} arrow={state.hand !== null} />
            ) : null}
          </div>
        )}
      </div>

      {explainFrame !== undefined ? <SetRow key={`e${state.explainAt}`} branches={explainFrame.branches} sphere={explainFrame.sphere} dupCount={0} /> : null}
      {frame !== undefined && frame.sphere > 1 && state.centre !== null ? (
        <SetRow
          key={`r${state.frameAt}`}
          branches={frame.branches.filter((b) => frame.kind === "tied" || !knownRanks(state).has(b.from))}
          sphere={frame.sphere}
          dupCount={frame.members.reduce((n, m) => n + branchDuplicates(mol, state.centre!, m, frame.sphere).length, 0)}
          onPick={frame.kind === "order" && !state.frameDone ? tap : undefined}
        />
      ) : null}

      {state.stage !== "done" ? (
        <p aria-live="polite" className={`swq__note${state.note === null ? "" : ` swq__note--${state.note.tone}`}`}>
          {state.note?.text ?? ""}
        </p>
      ) : null}

      <div className="swq__keys">
        {state.stage === "find" && state.picked !== null ? (
          <>
            <Press variant="secondary" onClick={() => dispatch({ type: "answer", yes: true })}>
              Yes, it is
            </Press>
            <Press variant="secondary" onClick={() => dispatch({ type: "answer", yes: false })}>
              No, it is not
            </Press>
          </>
        ) : null}
        {state.stage === "find" && state.picked === null && q.atom === undefined ? (
          <Press variant="ghost" onClick={() => dispatch({ type: "none" })}>
            None here
          </Press>
        ) : null}
        {state.stage === "explain" ? <Press onClick={() => dispatch({ type: "next" })}>{state.explainAt + 1 < explainFrames.length ? "Step out" : "Got it"}</Press> : null}
        {state.stage === "rank" && state.frameDone ? (
          <Press onClick={() => dispatch({ type: "next" })}>{state.frameAt + 1 < state.frames.length ? "Step out" : state.spec.parts.includes("label") ? "On to R or S" : "Done"}</Press>
        ) : null}
        {state.stage === "label" ? (
          <>
            <Press variant="secondary" onClick={() => dispatch({ type: "hand", hand: "R" })}>
              R, clockwise
            </Press>
            <Press variant="secondary" onClick={() => dispatch({ type: "hand", hand: "S" })}>
              S, counterclockwise
            </Press>
          </>
        ) : null}
      </div>

      {state.stage === "done" ? (
        <AnswerTray tone={state.missed ? "wrong" : "right"} title={state.missed ? "Got there" : "Nice!"} actionLabel="Continue" onAction={onContinue} actionDisabled={onContinue === undefined}>
          <TrayWhy lead={state.note?.text ?? "Done."} more={[explanation ?? explanationOf(q, mol.stereocenters.length)]} />
        </AnswerTray>
      ) : null}
    </div>
  );
}

/** The pool's explanation lives with the entry; the question only has the spec, so the tray names what was walked. */
function explanationOf(q: StereoWalkSpec, centres: number): string {
  if (q.parts.length === 1 && q.parts[0] === "find") return centres === 0 ? "No stereocenter in this one." : "Four different groups make a stereocenter.";
  return "Rank by atomic number. On a tie, step out one atom and compare the sets, highest atom first.";
}

function promptFor(state: WalkState, frame: RankFrame | undefined, explainSphere: number | null, hasCentre: boolean, lastExplain: boolean): string {
  switch (state.stage) {
    case "find":
      if (state.spec.atom !== undefined) return "Look at the circled atom. Is it a stereocenter?";
      return state.picked === null ? (hasCentre ? "Tap an atom you think is a stereocenter." : "Tap an atom to check it. Is any of them a stereocenter?") : "Is this a stereocenter?";
    case "explain":
      if (lastExplain && explainSphere !== 1) return "Still the same, and there is nothing further out. These groups never differ.";
      return explainSphere === 1 ? "These groups look the same. Step out to compare them." : "Step out one atom on each. Compare the sets.";
    case "rank":
      if (frame === undefined) return "";
      if (frame.kind === "tied") return "Still tied. The sets match, so step out one more atom.";
      if (frame.sphere === 1) return state.spec.parts.includes("find") ? "Now rank its four groups. Tap the highest atomic number first." : "Rank the four groups on the circled atom. Tap the highest atomic number first.";
      return "One atom further out. Tap the group whose set wins.";
    case "label":
      return "Priority 4 points away from you. Follow 1, 2, 3. Which way does it turn?";
    case "done":
      return state.hand !== null ? "Follow the arrow: 1, 2, 3, with 4 at the back." : "All done. Here is the answer.";
  }
}

/** The sets of the branches being compared, side by side. Tappable when the student is picking a winner. */
function SetRow({
  branches,
  sphere,
  dupCount,
  onPick,
}: {
  readonly branches: readonly SphereBranch[];
  readonly sphere: number;
  readonly dupCount: number;
  readonly onPick?: ((atom: number) => void) | undefined;
}) {
  return (
    <div className="swq__sets">
      <p className="swq__sets-head">{sphere === 1 ? "Atoms touching it" : `${ordinal(sphere)} atom out`}</p>
      <div className="swq__chips">
        {branches.map((b, i) =>
          onPick === undefined ? (
            <span key={b.from} className="swq-chip" style={{ animationDelay: `${i * 90}ms` }}>
              {setText(b, sphere)}
            </span>
          ) : (
            <button key={b.from} type="button" className="swq-chip swq-chip--pick" style={{ animationDelay: `${i * 90}ms` }} onClick={() => onPick(b.from)}>
              {setText(b, sphere)}
            </button>
          ),
        )}
      </div>
      {dupCount > 0 ? <p className="swq__sets-foot">A double bond counts its far atom twice.</p> : null}
    </div>
  );
}

function ordinal(n: number): string {
  return n === 2 ? "Second" : n === 3 ? "Third" : n === 4 ? "Fourth" : `${n}th`;
}

/**
 * Priority badges over the 3-D model, and the 1 -> 2 -> 3 arrow once R or S
 * is answered. Drawn on top, in the same frame SandboxModel3D draws in (its
 * 320 box, `place`, and its scale rule), so a nearer atom never hides a badge.
 */
function RankOverlay({
  atoms,
  ranking,
  turn,
  zoom,
  arrow,
}: {
  readonly atoms: readonly { el: string; x: number; y: number; z: number }[];
  readonly ranking: readonly number[];
  readonly turn: Turn;
  readonly zoom: number;
  readonly arrow: boolean;
}) {
  const SIZE = 320;
  const radius = Math.max(1, ...atoms.map((a) => Math.hypot(a.x, a.y, a.z))) + 0.35;
  const scale = ((SIZE / 2 - 8) / radius) * zoom;
  const placed = place({ smiles: "", labels: [], atoms, bonds: [] }, turn.yaw, turn.pitch);
  const pt = (i: number) => ({ x: SIZE / 2 + placed[i]!.sx * scale, y: SIZE / 2 + placed[i]!.sy * scale });
  const [p1, p2, p3] = [pt(ranking[0]!), pt(ranking[1]!), pt(ranking[2]!)];
  const mid = { x: (p1.x + p2.x + p3.x) / 3, y: (p1.y + p2.y + p3.y) / 3 };
  // Each leg bows away from the middle of the three, so the arrow reads as a turn.
  const leg = (a: { x: number; y: number }, b: { x: number; y: number }) => {
    const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const dx = m.x - mid.x;
    const dy = m.y - mid.y;
    const len = Math.hypot(dx, dy) || 1;
    return `Q ${m.x + (dx / len) * 22} ${m.y + (dy / len) * 22} ${b.x} ${b.y}`;
  };
  return (
    <svg className="swq__arrow" viewBox={`0 0 ${SIZE} ${SIZE}`} aria-hidden>
      <defs>
        <marker id="swq-head" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0 0 L10 5 L0 10 z" />
        </marker>
      </defs>
      {arrow ? <path className="swq__turn" d={`M ${p1.x} ${p1.y} ${leg(p1, p2)} ${leg(p2, p3)}`} markerEnd="url(#swq-head)" /> : null}
      {ranking.map((atom, i) => {
        // 4 sits straight behind the centre, so its badge goes below-left, clear of the centre's ring.
        const p = pt(atom);
        const bx = p.x + (i === 3 ? -16 : 13);
        const by = p.y + (i === 3 ? 18 : -13);
        return (
          <g key={atom} className="sbx-badge">
            <circle cx={bx} cy={by} r={10} />
            <text x={bx} y={by} dy="0.35em" textAnchor="middle">
              {i + 1}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
