/**
 * The sandbox's reaction mode, at #/app/sandbox/react (gauntlet 30 Nov, piece B).
 *
 * Owner, 30 Nov: "you can either type an equation, make the molecules and see
 * how they react, or you can react them yourself."
 *
 *   Type it   type "2-bromobutane + NaCN" (names, formulas or SMILES) or tap
 *             the chips; React plays the atoms sliding from the reactants to
 *             the product, wedges and R/S included, with the 3-D model below.
 *   Push it   the same pair, product hidden: push the arrows in the trainer
 *             (the real engine, for the mechanisms it has), or draw the
 *             product and have it checked.
 *
 * Every product is a row RDKit made at build time (reactions.generated.ts).
 * A pair with no row says "No reaction I know of here", never a guess.
 * Lazy: SandboxPage imports this only when reaction mode opens; the trainer
 * screen and the drawing board load only when asked for.
 */
import { lazy, Suspense, useEffect, useMemo, useRef, useState, type FormEvent } from "react";

import { ANSWER_CHECK_MS, AnswerCheck } from "@/components/ui/answer-check";
import { pressClassName } from "../app/ui/Press";
import { hashParam, hrefForSandbox } from "../app/routes";
import { navigate } from "../app/useHashRoute";
import type { DrawReader } from "../beats/draw/DrawEditor";
import { findQuestion } from "../tabs/trainer/engine/question";
import {
  atomAt,
  bondAt,
  buildScene,
  chargeSide,
  DRAW_WORDS,
  gradeDrawing,
  labelsOf,
  pairFor,
  pairId,
  pieceLabel,
  reagent as reagentRow,
  reagents,
  reagentsThatReact,
  readEquation,
  rxSpecies,
  splitPairId,
  stereoLine,
  substrate as substrateRow,
  substrates,
  splitCharge,
  type DrawVerdict,
  type RxOutcome,
  type RxPair,
  type Scene,
} from "./reactions";
import { modelAtoms } from "./sandboxModel";
import { clampZoom, SandboxModel3D, type Mark, type Turn } from "./SandboxModel3D";
import { mechanismFor } from "./mechanismLink";
import { useSuggestions } from "./useSuggestions";
import "./reactions.css";

const DrawEditor = lazy(() => import("../beats/draw/DrawEditor"));
const TrainerScreen = lazy(() => import("../tabs/trainer/engine/TrainerScreen").then((m) => ({ default: m.TrainerScreen })));

const DEFAULT_PAIR = "2-bromobutane~cyanide";
const MORPH_MS = 1700;
const START: Turn = { yaw: -0.35, pitch: 0.3 };
/** "?how=push" opens Push it. */
const HOW_PARAM = "how";

type How = "type" | "push";

export default function ReactionMode({ id, reducedMotion }: { readonly id: string | null; readonly reducedMotion: boolean }) {
  const ids = splitPairId(id ?? DEFAULT_PAIR) ?? splitPairId(DEFAULT_PAIR)!;
  const [how, setHow] = useState<How>(() => (hashParam(HOW_PARAM) === "push" ? "push" : "type"));
  const pair = pairFor(ids.substrate, ids.reagent);
  const go = (s: string, r: string) => navigate(`${hrefForSandbox("react", pairId(s, r))}${how === "push" ? `?${HOW_PARAM}=push` : ""}`);
  return (
    <div className="rxn">
      <div className="sbx-views rxn-how" role="tablist" aria-label="How to react">
        <button type="button" role="tab" aria-selected={how === "type"} onClick={() => setHow("type")}>
          Type it
        </button>
        <button type="button" role="tab" aria-selected={how === "push"} onClick={() => setHow("push")}>
          Push it
        </button>
      </div>
      <EquationBar key={`bar:${ids.substrate}~${ids.reagent}`} substrateId={ids.substrate} reagentId={ids.reagent} onRun={go} />
      {pair === null ? (
        <NoReaction substrateId={ids.substrate} reagentId={ids.reagent} onPick={go} />
      ) : how === "type" ? (
        <TypeIt key={`type:${pair.id}`} pair={pair} reducedMotion={reducedMotion} />
      ) : (
        <PushIt key={`push:${pair.id}`} pair={pair} reducedMotion={reducedMotion} onShow={() => setHow("type")} />
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* The equation bar                                                    */
/* ------------------------------------------------------------------ */

function EquationBar({ substrateId, reagentId, onRun }: { readonly substrateId: string; readonly reagentId: string; readonly onRun: (s: string, r: string) => void }) {
  const sub = substrateRow(substrateId)!;
  const rea = reagentRow(reagentId)!;
  const [text, setText] = useState(`${sub.name} + ${plain(rea.label)}`);
  const [problem, setProblem] = useState<string | null>(null);
  const reacting = new Set(reagentsThatReact(substrateId));
  const list = useSuggestions<HTMLElement>();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const eq = readEquation(text);
    if (eq.problem !== null || eq.substrate === null || eq.reagent === null) return setProblem(eq.problem);
    setProblem(null);
    list.hide();
    onRun(eq.substrate, eq.reagent);
  };
  return (
    <section ref={list.box} className="sbx-card sbx-bar" aria-label="Equation">
      <form className="sbx-bar__row" onSubmit={submit}>
        <label className="sbx-bar__field">
          <span className="sr-only">Type an equation</span>
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            onFocus={list.show}
            onClick={list.show}
            aria-expanded={list.open}
            aria-controls="rxn-suggestions"
            role="combobox"
            aria-autocomplete="none"
            placeholder="2-bromobutane + NaCN"
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="off"
            aria-describedby="rxn-eq-help"
          />
        </label>
        <button type="submit" className={pressClassName({ variant: "primary" })}>
          React
        </button>
      </form>
      <p id="rxn-eq-help" className="rxn-help">
        Names, formulas or SMILES. Put a + between them.
      </p>
      {problem !== null && (
        <p className="sbx-bar__error" role="alert">
          {problem}
        </p>
      )}
      <div id="rxn-suggestions" className="sbx-suggest" hidden={!list.open}>
      <div className="rxn-pick">
        <span className="rxn-pick__label">Start with</span>
        <div className="sbx-chips" role="list">
          {substrates().map((s) => (
            <button key={s.id} type="button" role="listitem" className={`sbx-chip${s.id === substrateId ? " is-on" : ""}`} aria-pressed={s.id === substrateId} onClick={() => onRun(s.id, reagentId)}>
              {s.name}
            </button>
          ))}
        </div>
      </div>
      <div className="rxn-pick">
        <span className="rxn-pick__label">Add</span>
        <div className="sbx-chips" role="list">
          {[...reagents()]
            .sort((a, b) => Number(reacting.has(b.id)) - Number(reacting.has(a.id)))
            .map((r) => (
              <button
                key={r.id}
                type="button"
                role="listitem"
                className={`sbx-chip${r.id === reagentId ? " is-on" : ""}${reacting.has(r.id) ? "" : " is-quiet"}`}
                aria-pressed={r.id === reagentId}
                onClick={() => onRun(substrateId, r.id)}
              >
                {r.label}
              </button>
            ))}
        </div>
      </div>
      </div>
    </section>
  );
}

/** "NaOCH₃" -> "NaOCH3", so the typed line reads back as the student would type it. */
function plain(label: string): string {
  return label.replace(/[₀-₉]/g, (c) => String("₀₁₂₃₄₅₆₇₈₉".indexOf(c))).replace(/⁺/g, "+");
}

function NoReaction({ substrateId, reagentId, onPick }: { readonly substrateId: string; readonly reagentId: string; readonly onPick: (s: string, r: string) => void }) {
  const sub = substrateRow(substrateId)!;
  const rea = reagentRow(reagentId)!;
  const options = reagentsThatReact(substrateId).map((r) => reagentRow(r)!);
  return (
    <section className="sbx-card rxn-none" aria-live="polite">
      <h2>No reaction I know of here.</h2>
      <p>
        {sub.name} + {rea.label}: I only show reactions I can work out, and this pair is not one of them. I won't guess a product.
      </p>
      {options.length > 0 && (
        <>
          <p>These react with {sub.name}:</p>
          <div className="sbx-chips">
            {options.map((r) => (
              <button key={r.id} type="button" className="sbx-chip" onClick={() => onPick(substrateId, r.id)}>
                {r.label}
              </button>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Type it                                                             */
/* ------------------------------------------------------------------ */

function TypeIt({ pair, reducedMotion }: { readonly pair: RxPair; readonly reducedMotion: boolean }) {
  const [which, setWhich] = useState(() => Math.max(0, pair.outcomes.findIndex((o) => o.main)));
  const [form, setForm] = useState(0);
  const outcome = pair.outcomes[which]!;
  const [runKey, setRunKey] = useState(0);
  return (
    <>
      <section className="sbx-card rxn-result" aria-label="Reaction">
        <Equation pair={pair} outcome={outcome} />
        {pair.outcomes.length > 1 && (
          <div className="rxn-outcomes" role="tablist" aria-label="Products">
            {pair.outcomes.map((o, i) => (
              <button
                key={o.family}
                type="button"
                role="tab"
                aria-selected={i === which}
                className={`sbx-chip${i === which ? " is-on" : ""}`}
                onClick={() => {
                  setWhich(i);
                  setForm(0);
                  setRunKey((k) => k + 1);
                }}
              >
                {o.familyName} · {o.main ? "main" : "minor"}
              </button>
            ))}
          </div>
        )}
        <Morph key={`${outcome.family}:${form}:${runKey}`} pair={pair} outcome={outcome} form={form} reducedMotion={reducedMotion} autoPlay />
        <Explain pairId={pair.id} outcome={outcome} />
      </section>
      <ProductModels pair={pair} outcome={outcome} form={form} onForm={setForm} reducedMotion={reducedMotion} />
    </>
  );
}

function Equation({ pair, outcome, hideProduct = false }: { readonly pair: RxPair; readonly outcome: RxOutcome; readonly hideProduct?: boolean }) {
  const sub = substrateRow(pair.substrate)!;
  const rea = reagentRow(pair.reagent)!;
  return (
    <div className="rxn-eq">
      <span className="rxn-eq__mol">{sub.name}</span>
      <span className="rxn-eq__op">+</span>
      <span className="rxn-eq__mol">{rea.label}</span>
      <span className="rxn-eq__arrow">
        <span className="rxn-eq__over">{rea.conditions || " "}</span>
        <svg viewBox="0 0 60 12" width="60" height="12" aria-hidden>
          <path d="M2 6h52M48 1l7 5-7 5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span className="rxn-eq__under">{hideProduct ? " " : outcome.familyName}</span>
      </span>
      {hideProduct ? (
        <span className="rxn-eq__mol rxn-eq__mol--q">?</span>
      ) : (
        // Molecules are identified by their drawing, never by a formula (owner rule): the
        // product is "drawn below"; only one-atom byproducts (Br⁻, H₂O, HBr) are written.
        <span className="rxn-eq__mol">
          {outcome.products.length > 1 ? "products, drawn below" : "product, drawn below"}
          {outcome.byproducts
            .filter((b) => rxSpecies(b.species).shown === 1)
            .map((b) => (
              <span key={b.species} className="rxn-eq__by">
                {" "}
                + {pieceLabel(b)}
              </span>
            ))}
        </span>
      )}
    </div>
  );
}

function Explain({ pairId, outcome }: { readonly pairId: string; readonly outcome: RxOutcome }) {
  const stereo = stereoLine(outcome);
  // The worked arrows for this very reaction, when the sandbox has them (the arrow trainer, Push arrows mode).
  const mech = mechanismFor(pairId, outcome.family);
  return (
    <div className="rxn-explain">
      <p className="rxn-explain__why">{outcome.why}</p>
      <p>{outcome.how}</p>
      {stereo !== null && <p className="rxn-explain__stereo">{stereo}</p>}
      {mech !== null ? (
        <a className={`${pressClassName({ variant: "secondary" })} rxn-arrows-link`} href={hrefForSandbox("mechanism", mech)} data-mechanism-link={mech}>
          See the arrows
        </a>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* The morph                                                           */
/* ------------------------------------------------------------------ */

const UNIT = 44;
const PAD = 30;

function Morph({
  pair,
  outcome,
  form,
  reducedMotion,
  autoPlay,
  hold = false,
  waitMs = 250,
}: {
  readonly pair: RxPair;
  readonly outcome: RxOutcome;
  readonly form: number;
  readonly reducedMotion: boolean;
  readonly autoPlay: boolean;
  /** Push it: stay on the reactants until the student has answered. */
  readonly hold?: boolean;
  /** How long the reactants stand still before it plays by itself. */
  readonly waitMs?: number;
}) {
  const scene = useMemo(() => buildScene(pair, outcome, form), [pair, outcome, form]);
  const [t, setT] = useState(hold || !autoPlay ? 0 : reducedMotion ? 1 : 0);
  const raf = useRef(0);
  const play = () => {
    cancelAnimationFrame(raf.current);
    if (reducedMotion) {
      setT(1);
      return;
    }
    const start = performance.now();
    const tick = (now: number) => {
      const k = Math.min(1, (now - start) / MORPH_MS);
      setT(k);
      if (k < 1) raf.current = requestAnimationFrame(tick);
    };
    setT(0);
    raf.current = requestAnimationFrame(tick);
  };
  useEffect(() => {
    if (autoPlay && !hold) {
      const wait = window.setTimeout(play, reducedMotion ? 0 : waitMs);
      return () => {
        window.clearTimeout(wait);
        cancelAnimationFrame(raf.current);
      };
    }
    return () => cancelAnimationFrame(raf.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hold]);
  return (
    <div className="rxn-morph">
      <MorphSvg scene={scene} t={t} label={`${substrateRow(pair.substrate)!.name} and ${reagentRow(pair.reagent)!.name} ${t >= 1 ? "have reacted" : "before reacting"}`} reducedMotion={reducedMotion} />
      {!hold && (
        <button type="button" className="sbx-key sbx-key--wide rxn-morph__replay" onClick={play}>
          {t >= 1 ? "Replay" : t > 0 ? "Playing" : "Play"}
        </button>
      )}
    </div>
  );
}

export function MorphSvg({ scene, t, label, reducedMotion }: { readonly scene: Scene; readonly t: number; readonly label: string; readonly reducedMotion: boolean }) {
  const pts = scene.atoms.flatMap((a) => [a.from, a.to].filter((p): p is NonNullable<typeof p> => p !== null));
  const minX = Math.min(...pts.map((p) => p.x));
  const maxX = Math.max(...pts.map((p) => p.x));
  const minY = Math.min(...pts.map((p) => -p.y));
  const maxY = Math.max(...pts.map((p) => -p.y));
  const w = (maxX - minX) * UNIT + PAD * 2;
  const h = (maxY - minY) * UNIT + PAD * 2;
  const xy = (p: { x: number; y: number }) => ({ x: PAD + (p.x - minX) * UNIT, y: PAD + (-p.y - minY) * UNIT });
  const now = new Map(scene.atoms.map((a) => [a.key, { ...atomAt(a, t), a }]));
  // Reduced motion: no sliding. The start fades straight into the end.
  const shown = reducedMotion ? (t >= 1 ? 1 : 0) : t;
  // An atom's text is its start text until halfway, then its end text; an atom only at one end keeps its own.
  const text = (a: (typeof scene.atoms)[number]) => ((shown < 0.5 && a.from !== null) || a.to === null ? a.fromText : a.toText);
  const hand = (a: (typeof scene.atoms)[number]) => (shown < 0.15 ? a.fromHand : shown > 0.85 ? a.toHand : null);
  // Where an R/S label sits: the middle of the widest empty angle around its atom, clear of every bond drawn now.
  const gapAt = (key: string, q: { x: number; y: number }) => {
    const angles = scene.bonds
      .filter((b) => (b.a === key || b.b === key) && bondAt(b, shown) !== null)
      .map((b) => now.get(b.a === key ? b.b : b.a))
      .filter((n): n is NonNullable<typeof n> => n !== undefined)
      .map((n) => {
        const r = xy(n.p);
        return Math.atan2(r.y - q.y, r.x - q.x);
      })
      .sort((x, y) => x - y);
    if (angles.length === 0) return { x: 0, y: -18 };
    let best = -1;
    let at = angles[0]! + Math.PI;
    angles.forEach((v, k) => {
      const next = k + 1 < angles.length ? angles[k + 1]! : angles[0]! + 2 * Math.PI;
      if (next - v > best) {
        best = next - v;
        at = v + (next - v) / 2;
      }
    });
    return { x: Math.cos(at) * 18, y: Math.sin(at) * 18 };
  };
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className={`rxn-svg${reducedMotion ? " is-fade" : ""}`} role="img" aria-label={label} key={reducedMotion ? String(t >= 1) : undefined}>
      <text {...xy(scene.plusAt)} dy="0.35em" textAnchor="middle" className="rxn-svg__plus" opacity={Math.max(0, 1 - shown * 3)}>
        +
      </text>
      {scene.bonds.map((b) => {
        const s = bondAt(b, reducedMotion ? shown : t);
        const A = now.get(b.a);
        const B = now.get(b.b);
        if (s === null || A === undefined || B === undefined) return null;
        const o = s.o * Math.min(A.o, B.o) * (s.o < 1 ? 1 : 1);
        if (o <= 0.01) return null;
        const pa = xy(A.p);
        const pb = xy(B.p);
        const trim = (from: { x: number; y: number }, to: { x: number; y: number }, hasText: boolean) => {
          const len = Math.hypot(to.x - from.x, to.y - from.y) || 1;
          const k = hasText ? 10 / len : 0;
          return { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k };
        };
        const p1 = trim(pa, pb, text(A.a) !== null);
        const p2 = trim(pb, pa, text(B.a) !== null);
        // Forming: a new bond between atoms that were there at the start (a drawn H that appears is not a new bond).
        const forming = b.from === null && A.a.from !== null && B.a.from !== null;
        // Only while the morph runs: before it, the drawing must not give away which bond breaks.
        const breaking = b.to === null && t > 0 && t < 1;
        const cls = `rxn-svg__bond${forming ? " is-forming" : ""}${breaking ? " is-breaking" : ""}`;
        // The scene's wedges and dashes have already been through the stereocentre rule
        // (sceneStereoRule in reactions.ts, from onboarding/stereoRule.ts), so none ends on an H.
        if (s.wedge !== undefined) {
          const [n1, n2] = s.narrow === b.b ? [p2, p1] : [p1, p2];
          const len = Math.hypot(n2.x - n1.x, n2.y - n1.y) || 1;
          const nx = (-(n2.y - n1.y) / len) * 5;
          const ny = ((n2.x - n1.x) / len) * 5;
          if (s.wedge === "wedge") return <polygon key={`${b.a}|${b.b}`} points={`${n1.x},${n1.y} ${n2.x + nx},${n2.y + ny} ${n2.x - nx},${n2.y - ny}`} className={`${cls} rxn-svg__wedge`} opacity={o} />;
          return (
            <g key={`${b.a}|${b.b}`} className={cls} opacity={o}>
              {Array.from({ length: 6 }, (_v, k) => {
                const f = (k + 1) / 6;
                const x = n1.x + (n2.x - n1.x) * f;
                const y = n1.y + (n2.y - n1.y) * f;
                const half = 0.6 + 4.6 * f;
                return <line key={k} x1={x - (nx / 5) * half} y1={y - (ny / 5) * half} x2={x + (nx / 5) * half} y2={y + (ny / 5) * half} />;
              })}
            </g>
          );
        }
        const len = Math.hypot(p2.x - p1.x, p2.y - p1.y) || 1;
        const ox = (-(p2.y - p1.y) / len) * 3.2;
        const oy = ((p2.x - p1.x) / len) * 3.2;
        return (
          <g key={`${b.a}|${b.b}`} className={cls} opacity={o}>
            {s.order === 1 && <line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} />}
            {s.order === 2 && (
              <>
                <line x1={p1.x + ox} y1={p1.y + oy} x2={p2.x + ox} y2={p2.y + oy} />
                <line x1={p1.x - ox} y1={p1.y - oy} x2={p2.x - ox} y2={p2.y - oy} />
              </>
            )}
            {s.order === 3 && (
              <>
                <line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} />
                <line x1={p1.x + ox * 1.7} y1={p1.y + oy * 1.7} x2={p2.x + ox * 1.7} y2={p2.y + oy * 1.7} />
                <line x1={p1.x - ox * 1.7} y1={p1.y - oy * 1.7} x2={p2.x - ox * 1.7} y2={p2.y - oy * 1.7} />
              </>
            )}
            {s.order === 1.5 && (
              <>
                <line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} />
                <line x1={p1.x + ox * 1.6} y1={p1.y + oy * 1.6} x2={p2.x + ox * 1.6} y2={p2.y + oy * 1.6} strokeDasharray="4 4" />
              </>
            )}
          </g>
        );
      })}
      {[...now.values()].map(({ p, o, a }) => {
        const label = text(a);
        const rs = hand(a);
        const q = xy(p);
        const op = reducedMotion ? (a.from === null ? (shown >= 1 ? 1 : 0) : a.to === null ? (shown >= 1 ? 0 : 1) : 1) : o;
        if (op <= 0.01) return null;
        const parts = label === null ? null : splitCharge(label);
        // The charge, small and raised, on the side away from the atom's bonds drawn now: "⁻C≡N", never "C−≡N".
        const side =
          parts?.charge == null
            ? 1
            : chargeSide(
                q,
                scene.bonds
                  .filter((b) => (b.a === a.key || b.b === a.key) && bondAt(b, shown) !== null)
                  .map((b) => now.get(b.a === a.key ? b.b : b.a))
                  .filter((n): n is NonNullable<typeof n> => n !== undefined)
                  .map((n) => xy(n.p)),
              );
        return (
          <g key={a.key} opacity={op}>
            {parts !== null && (
              <text x={q.x} y={q.y} dy="0.35em" textAnchor="middle" className={`rxn-svg__label sbx-ink-${a.el}`}>
                {parts.body}
              </text>
            )}
            {parts?.charge != null && (
              <text x={q.x + side * (parts.body.length * 5 + 5)} y={q.y - 7} dy="0.35em" textAnchor="middle" className={`rxn-svg__charge sbx-ink-${a.el}`} data-charge-side={side < 0 ? "left" : "right"}>
                {parts.charge}
              </text>
            )}
            {rs !== null && (
              <text x={q.x + gapAt(a.key, q).x} y={q.y + gapAt(a.key, q).y} dy="0.35em" textAnchor="middle" className="rxn-svg__hand">
                {rs}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* 3-D: before and after                                               */
/* ------------------------------------------------------------------ */

/** The before-and-after 3-D models of a pair's outcome. Also the "where you are going" panel of the mechanism trainer (MechanismMode). */
export function ProductModels({ pair, outcome, form, onForm, reducedMotion }: { readonly pair: RxPair; readonly outcome: RxOutcome; readonly form: number; readonly onForm: (f: number) => void; readonly reducedMotion: boolean }) {
  const [side, setSide] = useState<"before" | "after">("after");
  const [turn, setTurn] = useState<Turn>(START);
  const [zoom, setZoom] = useState(1);
  const [showH, setShowH] = useState(true);
  const sub = rxSpecies(substrateRow(pair.substrate)!.species);
  const piece = outcome.products[form] ?? outcome.products[0]!;
  const prod = rxSpecies(piece.species);
  const mol = side === "before" ? sub : prod;
  const atoms = useMemo(() => modelAtoms(mol, false), [mol]);
  const marks = useMemo(() => {
    const m = new Map<number, Mark>();
    for (const c of mol.stereocenters) m.set(c.atom, "sel");
    return m;
  }, [mol]);
  const labels = labelsOf(mol).filter((l) => l.label !== null);
  const many = outcome.products.length > 1;
  return (
    <section className="sbx-card rxn-models" aria-label="3-D model">
      <div className="rxn-models__head">
        <div className="sbx-views rxn-models__side" role="tablist" aria-label="Which molecule">
          <button type="button" role="tab" aria-selected={side === "before"} onClick={() => setSide("before")}>
            Before
          </button>
          <button type="button" role="tab" aria-selected={side === "after"} onClick={() => setSide("after")}>
            After
          </button>
        </div>
        {side === "after" && many && (
          <div className="sbx-chips" role="tablist" aria-label="Which product">
            {outcome.products.map((p, i) => (
              <button key={p.species} type="button" role="tab" aria-selected={i === form} className={`sbx-chip${i === form ? " is-on" : ""}`} onClick={() => onForm(i)}>
                {formLabel(outcome, i)}
              </button>
            ))}
          </div>
        )}
      </div>
      <SandboxModel3D atoms={atoms} mirrored={false} bonds={mol.bonds} turn={turn} onTurn={setTurn} zoom={zoom} onZoom={setZoom} marks={marks} badges={EMPTY_BADGES} onAtomTap={NOOP} name={side === "before" ? substrateRow(pair.substrate)!.name : "the product"} reducedMotion={reducedMotion} showH={showH} />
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
            setTurn(START);
            setZoom(1);
          }}
        >
          Reset
        </button>
      </div>
      <p className="rxn-models__labels">{labels.length === 0 ? "No stereocenter here." : `Stereocenter${labels.length > 1 ? "s" : ""} (ringed): ${labels.map((l) => l.label).join(", ")}`}</p>
    </section>
  );
}

const EMPTY_BADGES = new Map();
const NOOP = () => {};

function formLabel(o: RxOutcome, i: number): string {
  const sp = rxSpecies(o.products[i]!.species);
  const rs = sp.stereocenters.map((c) => c.label).filter((l) => l !== null);
  if (rs.length > 0) return rs.join(",");
  if (/\//.test(o.products[i]!.smiles) && /\\/.test(o.products[i]!.smiles)) return i === 0 ? "One alkene" : `Alkene ${i + 1}`;
  return `Product ${i + 1}`;
}

/* ------------------------------------------------------------------ */
/* Push it                                                             */
/* ------------------------------------------------------------------ */

function PushIt({ pair, reducedMotion, onShow }: { readonly pair: RxPair; readonly reducedMotion: boolean; readonly onShow: () => void }) {
  const main = pair.outcomes.find((o) => o.main) ?? pair.outcomes[0]!;
  const [trainer, setTrainer] = useState(false);
  const [drawing, setDrawing] = useState(false);
  const [verdict, setVerdict] = useState<DrawVerdict | null>(null);
  const [solved, setSolved] = useState(false);
  const push = main.push;
  const question = push === undefined ? null : findQuestion({ kind: push.kind, id: push.id });
  const done = solved || verdict === "right";
  return (
    <>
      <section className="sbx-card rxn-result" aria-label="React it yourself">
        <Equation pair={pair} outcome={main} hideProduct={!done} />
        <Morph key={String(done)} pair={pair} outcome={main} form={0} reducedMotion={reducedMotion} autoPlay={done} hold={!done} waitMs={verdict === "right" ? ANSWER_CHECK_MS : 250} />
        {done && <Explain pairId={pair.id} outcome={main} />}
      </section>
      <section className="sbx-card rxn-push" aria-live="polite">
        <h2>React it yourself</h2>
        {question !== null && push !== undefined ? (
          <div className="rxn-push__way">
            <p>
              {push.exact ? "Push the arrows for this reaction." : `Push the arrows on the simplest case of the same mechanism: ${push.model}.`}
              {push.firstStepOnly ? " The trainer covers the first step." : ""}
            </p>
            <button type="button" className={pressClassName({ variant: "primary" })} onClick={() => setTrainer(true)}>
              Push the arrows
            </button>
          </div>
        ) : (
          <p>The trainer has no arrows for {main.familyName} yet. Draw the product instead.</p>
        )}
        <div className="rxn-push__way">
          <p>Or draw the product, with wedges where they matter.</p>
          <button type="button" className={pressClassName({ variant: "secondary" })} onClick={() => setDrawing(true)}>
            Draw the product
          </button>
        </div>
        {verdict === "right" ? <AnswerCheck /> : null}
        {verdict !== null && <p className={`sbx-verdict ${verdict === "right" ? "is-right" : "is-wrong"}`}>{DRAW_WORDS[verdict]}</p>}
        {solved && <p className="sbx-verdict is-right">Arrows done. Here is what they make.</p>}
        {!done && (
          <button type="button" className="sbx-key sbx-key--wide" onClick={onShow}>
            Show me the answer
          </button>
        )}
      </section>
      {drawing && (
        <DrawSheet
          onClose={() => setDrawing(false)}
          onInchi={(inchi) => {
            setVerdict(gradeDrawing(inchi, pair));
            setDrawing(false);
          }}
        />
      )}
      {trainer && question !== null && (
        <Suspense fallback={<p className="bb-loading rxn-wait" role="status">Loading the arrows</p>}>
          <div className="rxn-trainer">
            <TrainerScreen
              question={question}
              reducedMotion={reducedMotion}
              onSolved={() => setSolved(true)}
              onExit={() => setTrainer(false)}
            />
          </div>
        </Suspense>
      )}
    </>
  );
}

function DrawSheet({ onClose, onInchi }: { readonly onClose: () => void; readonly onInchi: (inchi: string) => void }) {
  const reader = useRef<DrawReader | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const use = async () => {
    if (reader.current === null) return;
    setBusy(true);
    setMsg(null);
    const inchi = await reader.current.inchi();
    setBusy(false);
    if (inchi === "") return setMsg("Draw a molecule first.");
    if (inchi === null) return setMsg("I can't read that drawing. Check every atom has the right bonds.");
    onInchi(inchi);
  };
  return (
    <div className="sbx-sheet" role="dialog" aria-modal="true" aria-label="Draw the product">
      <div className="sbx-sheet__card">
        <div className="sbx-sheet__head">
          <h2>Draw the product</h2>
          <button type="button" className="sbx-key sbx-key--wide" onClick={onClose}>
            Close
          </button>
        </div>
        <div className="draw-beat__canvas sbx-sheet__board">
          <Suspense fallback={<p className="bb-loading draw-beat__wait" role="status">Loading the drawing board</p>}>
            <DrawEditor
              stereo
              onReady={(r) => {
                reader.current = r;
                setReady(true);
              }}
            />
          </Suspense>
        </div>
        {msg !== null && (
          <p className="sbx-bar__error" role="alert">
            {msg}
          </p>
        )}
        <button type="button" className={pressClassName({ variant: "primary", block: true })} disabled={!ready || busy} onClick={() => void use()}>
          Check my product
        </button>
      </div>
    </div>
  );
}
