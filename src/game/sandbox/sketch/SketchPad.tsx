/**
 * The sketch pad itself: a blank card you draw on with a finger, a pen or a
 * mouse. A messy stroke becomes a clean bond on pen up, and the "Undo" chip
 * under the pad puts the raw stroke back.
 *
 * Almost nothing but the drawing sits on the drawing surface. The chip, the
 * question and the tap list appear in a tray under the pad, so none of them
 * can cover the atom you are working on or take a stroke meant for it. The one
 * exception is "Close the ring?" (RingAsk): it is about one spot, so it opens
 * beside it, clear of the atoms it asks about, and goes away when you draw on.
 * The chip stays beside a question: one tap gets the raw stroke back even
 * while the pad is asking something.
 *
 * This file only draws a session and passes pen strokes to session.ts, where
 * every decision is made. It hands each new session to its parent so the
 * result line below the pad can read it.
 *
 * Where you see it: Sandbox, "Draw" (#/app/sandbox/sketch).
 * Used by: SketchMode.tsx. Stored in: nothing.
 */
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";

import { checkSketch, factsOf, labelFor } from "./chem";
import { dist } from "./geom";
import { atomById, bondAt, bondsOf, dragAtom, nearestAtom, turnBond, type BondKind } from "./graph";
import {
  answer,
  canRedo,
  canUndo,
  clear,
  clearDots,
  dismiss,
  erase,
  flush,
  inkAt,
  moveAtom,
  moveBond,
  penUp,
  pickBond,
  pickCharge,
  pickElement,
  redo,
  reread,
  tidyUp,
  undo,
  undoSnap,
  type Question,
  type Reread,
  type Session,
} from "./session";
import { ELEMENTS, RULES, type Pt, type RawStroke, type SkAtom, type SkBond, type Sketch } from "./types";

const B = RULES.bond;

/** SVG path data through a list of points. */
function pathOf(points: readonly Pt[]): string {
  if (points.length === 0) return "";
  if (points.length === 1) return `M${points[0]!.x} ${points[0]!.y}l0.01 0`;
  return points.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join("");
}

const SUB = "₀₁₂₃₄₅₆₇₈₉";
const LETTER_WIDTH: Readonly<Record<string, number>> = { C: 12.3, N: 12.3, O: 13.2, S: 11.3, F: 10.4, Cl: 17, Br: 18, I: 4.8, H: 12.3 };

/**
 * Where lone pairs and a charge sit around an atom: `count` directions on 30
 * degree steps, clear of the bonds and of each other. Up to three are chosen
 * together, so two pairs on an OH end up well apart and do not read as one
 * cluster of four dots; more than three are placed one after another.
 */
function freeAngles(s: Sketch, atom: SkAtom, hSide: number | null, count: number): number[] {
  const taken = bondsOf(s, atom.id).map((b) => {
    const other = atomById(s, b.a === atom.id ? b.b : b.a)!;
    return Math.atan2(other.y - atom.y, other.x - atom.x);
  });
  // The side the hydrogens are written on is taken too.
  if (hSide !== null) taken.push(hSide);
  const candidates = Array.from({ length: 12 }, (_v, k) => (k * Math.PI) / 6 - Math.PI / 2);
  const gap = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
  const roomOf = (c: number, others: readonly number[]) => Math.min(...others.map((t) => gap(c, t)), Math.PI);
  const n = Math.max(1, count);
  if (n <= 3 && taken.length > 0) {
    // Every way of picking n of the twelve directions; keep the one whose tightest gap is widest.
    let best: number[] = [];
    let bestTight = -1;
    let bestSum = -1;
    const pick = (from: number, chosen: number[]) => {
      if (chosen.length === n) {
        const rooms = chosen.map((c, i) => roomOf(c, [...taken, ...chosen.filter((_o, k) => k !== i)]));
        const tight = Math.min(...rooms);
        const sum = rooms.reduce((x, y) => x + y, 0);
        if (tight > bestTight + 1e-9 || (Math.abs(tight - bestTight) <= 1e-9 && sum > bestSum + 1e-9)) {
          best = [...chosen];
          bestTight = tight;
          bestSum = sum;
        }
        return;
      }
      for (let k = from; k < candidates.length; k++) pick(k + 1, [...chosen, candidates[k]!]);
    };
    pick(0, []);
    // The roomiest direction first: a bare corner's charge sign takes it.
    return best.sort((a, b) => roomOf(b, taken) - roomOf(a, taken));
  }
  const chosen: number[] = [];
  for (let k = 0; k < Math.max(n, 5); k++) {
    let best = candidates[0]!;
    let bestRoom = -1;
    for (const c of candidates) {
      const room = roomOf(c, [...taken, ...chosen]);
      if (room > bestRoom + 1e-9) {
        bestRoom = room;
        best = c;
      }
    }
    chosen.push(best);
  }
  return chosen;
}

function Bond({ s, b }: { readonly s: Sketch; readonly b: SkBond }) {
  const p = atomById(s, b.a)!;
  const q = atomById(s, b.b)!;
  const len = dist(p, q) || 1;
  const ux = (q.x - p.x) / len;
  const uy = (q.y - p.y) / len;
  // Pull the line back from an atom that shows a letter.
  const backA = labelFor(s, p).el === null ? 0 : 12;
  const backB = labelFor(s, q).el === null ? 0 : 12;
  const x1 = p.x + ux * backA;
  const y1 = p.y + uy * backA;
  const x2 = q.x - ux * backB;
  const y2 = q.y - uy * backB;
  if (b.stereo === "wedge") {
    return <polygon className="skp-bond skp-bond--wedge" points={`${x1},${y1} ${x2 - uy * 5.5},${y2 + ux * 5.5} ${x2 + uy * 5.5},${y2 - ux * 5.5}`} />;
  }
  if (b.stereo === "dash") {
    return (
      <g className="skp-bond">
        {Array.from({ length: 7 }, (_v, k) => {
          const t = (k + 1) / 7;
          const x = x1 + (x2 - x1) * t;
          const y = y1 + (y2 - y1) * t;
          const half = 0.8 + 4.8 * t;
          return <line key={k} x1={x - uy * half} y1={y + ux * half} x2={x + uy * half} y2={y - ux * half} />;
        })}
      </g>
    );
  }
  const offsets = b.order === 1 ? [0] : b.order === 2 ? [-3.2, 3.2] : [-6, 0, 6];
  return (
    <g className="skp-bond">
      {offsets.map((o) => (
        <line key={o} x1={x1 - uy * o} y1={y1 + ux * o} x2={x2 - uy * o} y2={y2 + ux * o} />
      ))}
    </g>
  );
}

function Atom({ s, a, bad, showPairs }: { readonly s: Sketch; readonly a: SkAtom; readonly bad: boolean; readonly showPairs: boolean }) {
  const label = labelFor(s, a);
  const facts = factsOf(s, a);
  const electrons = showPairs ? Math.max((facts?.lonePairs ?? 0) * 2, a.dots) : a.dots;
  const reach = label.el === null ? 11 : 17;
  const bareCharge = label.el === null && label.charge !== 0;
  const sign = label.charge > 0 ? "+" : "−";
  // A hydrogen on its own carries one more hydrogen in the table: it is H2, and is written that way.
  const lone = label.el === "H" && label.h === 1;
  const hText = lone ? SUB[2]! : label.h === 0 ? "" : label.h === 1 ? "H" : `H${SUB[label.h] ?? label.h}`;
  // Hydrogens go on the side away from the bonds: HO when the bond comes in from the right.
  const mine = bondsOf(s, a.id);
  const pull = mine.reduce((sum, b) => sum + (atomById(s, b.a === a.id ? b.b : b.a)!.x - a.x), 0);
  // An atom on its own is written the way its formula is: H2O, H2S, HF, HCl, HBr, HI, but NH3 and CH4.
  const hydrideFirst = mine.length === 0 && label.el !== null && ["O", "S", "F", "Cl", "Br", "I"].includes(label.el);
  const hLeft = (pull > 1 || hydrideFirst) && !lone;
  // Letter widths are estimates for the 17px bold label face; close enough to centre one or two letters.
  const half = label.el === null ? 0 : (LETTER_WIDTH[label.el] ?? 12) / 2;
  const hWidth = label.h === 0 ? 0 : 12.3 + (label.h > 1 ? 7 : 0);
  const angles = freeAngles(s, a, label.el !== null && label.h > 0 ? (hLeft ? Math.PI : 0) : null, Math.ceil(electrons / 2) + (bareCharge ? 1 : 0));
  const dots: Pt[] = [];
  for (let k = 0; k < electrons; k++) {
    // Two dots share one direction, side by side. A bare corner's charge sign has the first direction.
    const angle = angles[(Math.floor(k / 2) + (bareCharge ? 1 : 0)) % angles.length]!;
    const side = k % 2 === 0 ? -1 : 1;
    const alone = k === electrons - 1 && k % 2 === 0;
    const off = alone ? 0 : side * 3.6;
    dots.push({ x: a.x + Math.cos(angle) * reach - Math.sin(angle) * off, y: a.y + Math.sin(angle) * reach + Math.cos(angle) * off });
  }
  return (
    <g className="skp-atom">
      {bad && <circle cx={a.x} cy={a.y} r={15} className="skp-atom__bad" />}
      {label.el !== null && (
        // One line of text, placed so the element's own letter sits on the atom: a bond ends at the O of OH, not between the letters.
        <text x={a.x - half - (hLeft ? hWidth : 0)} y={a.y} dy="0.36em" textAnchor="start" className={`skp-atom__label skp-el-${label.el}`}>
          {hLeft ? hText : ""}
          {label.el}
          {hLeft ? "" : hText}
          {label.charge !== 0 && (
            <tspan dy="-0.55em" fontSize="0.8em">
              {sign}
            </tspan>
          )}
        </text>
      )}
      {bareCharge && (
        <text x={a.x + Math.cos(angles[0]!) * 13} y={a.y + Math.sin(angles[0]!) * 13} dy="0.36em" textAnchor="middle" className="skp-atom__charge">
          {sign}
        </text>
      )}
      {dots.map((d, k) => (
        <circle key={k} cx={d.x} cy={d.y} r={1.9} className="skp-atom__dot" />
      ))}
    </g>
  );
}

/** The size of the "Close the ring?" card, in pixels. sketch.css gives it the same width. */
const ASK_W = 188;
const ASK_H = 100;

/**
 * Where the card goes: beside the gap, on the side where it covers the fewest
 * atoms. The three atoms the question is about are never covered.
 */
export function ringAskSpot(s: Sketch, ring: NonNullable<Question["ring"]>, size: { readonly w: number; readonly h: number }): { readonly left: number; readonly top: number } {
  const about = [ring.loose, ring.to, ring.from].flatMap((id) => atomById(s, id) ?? []);
  const gap = about.slice(0, 2);
  const minX = Math.min(...gap.map((a) => a.x));
  const maxX = Math.max(...gap.map((a) => a.x));
  const minY = Math.min(...gap.map((a) => a.y));
  const maxY = Math.max(...gap.map((a) => a.y));
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const off = 22;
  const clamp = (v: number, most: number) => Math.max(8, Math.min(v, most - 8));
  const corners = [
    { left: maxX + off, top: cy - ASK_H / 2 },
    { left: minX - off - ASK_W, top: cy - ASK_H / 2 },
    { left: cx - ASK_W / 2, top: minY - off - ASK_H },
    { left: cx - ASK_W / 2, top: maxY + off },
    // The pad's own corners, for a drawing that fills the middle.
    { left: 0, top: 0 },
    { left: size.w, top: 0 },
    { left: 0, top: size.h },
    { left: size.w, top: size.h },
  ].map((c) => ({ left: clamp(c.left, size.w - ASK_W), top: clamp(c.top, size.h - ASK_H) }));
  const near = (c: { left: number; top: number }, a: Pt, gap: number) => a.x > c.left - gap && a.x < c.left + ASK_W + gap && a.y > c.top - gap && a.y < c.top + ASK_H + gap;
  // Never on an atom it asks about; clear of it by 14 pixels when there is room; then over as few others as can be.
  const cost = (c: { left: number; top: number }, i: number) =>
    about.reduce((t, a) => t + (near(c, a, 5) ? 1000 : near(c, a, 14) ? 40 : 0), 0) + s.atoms.filter((a) => near(c, a, 14)).length * 10 + (i > 3 ? 25 : 0);
  return corners.reduce((best, c, i) => (cost(c, i) < best.cost ? { spot: c, cost: cost(c, i) } : best), { spot: corners[0]!, cost: cost(corners[0]!, 0) }).spot;
}

/** "Close the ring?" beside the gap. Escape, a tap on the pad or drawing on all mean no. */
function RingAsk({ s, question, size, onAnswer }: { readonly s: Sketch; readonly question: Question; readonly size: { readonly w: number; readonly h: number }; readonly onAnswer: (choice: string) => void }) {
  const answerRef = useRef(onAnswer);
  answerRef.current = onAnswer;
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") answerRef.current("leave");
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  return (
    <div className="skp-ring" role="group" aria-label={question.text} style={ringAskSpot(s, question.ring!, size)}>
      <p className="skp-ring__text">{question.text}</p>
      <div className="skp-ring__keys">
        {question.choices.map((c) => (
          <button key={c.id} type="button" className={`skp-ask__key${c.id === "leave" ? " skp-ask__key--quiet" : ""}`} onClick={() => onAnswer(c.id)}>
            {c.label}
          </button>
        ))}
      </div>
    </div>
  );
}

type Picker = { readonly kind: "atom"; readonly id: number } | { readonly kind: "bond"; readonly id: number } | { readonly kind: "ink"; readonly id: number } | null;

type Tool = "draw" | "move" | "erase";

const INK_READS: readonly { readonly id: Reread; readonly label: string }[] = [
  { id: "auto", label: "Read it again" },
  { id: "bond", label: "It is a bond" },
  { id: "arrow", label: "It is an arrow" },
  { id: "remove", label: "Remove" },
];

const BOND_KINDS: readonly { readonly id: BondKind; readonly label: string }[] = [
  { id: "single", label: "Single" },
  { id: "double", label: "Double" },
  { id: "triple", label: "Triple" },
  { id: "wedge", label: "Wedge" },
  { id: "dash", label: "Dash" },
  { id: "flip", label: "Flip" },
];

export function SketchPad({
  session,
  onChange,
  onStroke,
  reading,
}: {
  readonly session: Session;
  readonly onChange: (next: Session) => void;
  /** One line saying what the drawing reads as. Shown right under the tray on a phone, where the full result card is further down the page. */
  readonly reading?: ReactNode;
  /** Every raw stroke as it is finished, with how long the snap took in milliseconds. For the recorder. */
  readonly onStroke?: (points: readonly Pt[], ms: number) => void;
}) {
  const svg = useRef<SVGSVGElement | null>(null);
  const live = useRef<SVGPathElement | null>(null);
  const drawing = useRef<{ id: number; points: Pt[] } | null>(null);
  const penSeen = useRef(0);
  const latest = useRef(session);
  latest.current = session;
  const [size, setSize] = useState({ w: 600, h: 420 });
  const [tool, setTool] = useState<Tool>("draw");
  const [picker, setPicker] = useState<Picker>(null);
  /** True from pen down to pen up. The letter pause does not run while it is. */
  const [penDown, setPenDown] = useState(false);
  /** When the pen last came up, in milliseconds. */
  const [upAt, setUpAt] = useState(0);
  /** The Move tool, mid-drag: which atom, and the drawing as it would be if the pen came up now. */
  const dragging = useRef<{ readonly kind: "atom"; readonly id: number } | { readonly kind: "bond"; readonly id: number; readonly grabbed: number } | null>(null);
  /** True while the pointer that is down was the one that waved "Close the ring?" away. */
  const tapAway = useRef(false);
  const tray = useRef<HTMLDivElement | null>(null);
  const [preview, setPreview] = useState<Sketch | null>(null);

  useEffect(() => {
    const el = svg.current;
    if (el === null) return;
    // The drawing is kept in screen pixels, so the SVG's own units must be exactly its size on screen.
    const read = () => {
      const box = el.getBoundingClientRect();
      if (box.width > 0 && box.height > 0) setSize({ w: Math.round(box.width), h: Math.round(box.height) });
    };
    read();
    const watch = new ResizeObserver(read);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  // Small strokes wait a moment so the strokes of one letter are read together. The wait is counted from the last pen
  // up and never runs while the pen is down: a slow writer's letter is not read half-written.
  // Strokes drawn in one go are also looked at together once the pause is over (session.ts lookBack).
  const waiting = session.pending.length > 0 || session.burst !== null;
  useEffect(() => {
    if (!waiting || penDown) return;
    const due = Math.max(upAt, latest.current.pendingAt, latest.current.burst?.at ?? 0) + RULES.glyphPauseMs;
    const timer = window.setTimeout(() => onChange(flush(latest.current, RULES)), Math.max(0, due - performance.now()));
    return () => window.clearTimeout(timer);
  }, [waiting, penDown, upAt, session.pendingAt, onChange]);

  const at = (e: { clientX: number; clientY: number }, t: number): Pt => {
    const box = svg.current!.getBoundingClientRect();
    return { x: Math.round((e.clientX - box.left) * 10) / 10, y: Math.round((e.clientY - box.top) * 10) / 10, t: Math.round(t) };
  };

  const down = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (e.pointerType === "pen") penSeen.current = performance.now();
    // A palm resting on the glass while a pen is in use is not a stroke.
    if (e.pointerType === "touch" && performance.now() - penSeen.current < 1500) return;
    if (drawing.current !== null || (e.pointerType === "mouse" && e.button !== 0)) return;
    try {
      // Keeps the stroke coming when the pen slides off the pad. Not every pointer can be captured; drawing works without it.
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* drawing still works inside the pad */
    }
    setPicker(null);
    // Touching the pad while it asks "Close the ring?" means no. A stroke then goes on as usual; a tap does only that.
    tapAway.current = latest.current.questions[0]?.kind === "closeRing";
    if (tapAway.current) {
      latest.current = dismiss(latest.current);
      onChange(latest.current);
    }
    setPenDown(true);
    const p = at(e, performance.now());
    drawing.current = { id: e.pointerId, points: [p] };
    if (tool === "erase") onChange(erase(latest.current, p, RULES));
    else if (tool === "move") {
      // An atom moves (or swings, at the end of a chain). A bond grabbed between its atoms turns: the nearer end swings round the other.
      const sk = latest.current.sketch;
      // Close to an atom it is the atom. Further along a bond it is the bond. Off both, a near miss still takes the atom.
      const bond = nearestAtom(sk, p, 0.3 * B) === null ? bondAt(sk, p, 12) : null;
      const atom = bond === null ? nearestAtom(sk, p, 0.45 * B) : null;
      if (atom !== null) dragging.current = { kind: "atom", id: atom.id };
      else if (bond !== null) dragging.current = { kind: "bond", id: bond.id, grabbed: dist(atomById(sk, bond.a)!, p) <= dist(atomById(sk, bond.b)!, p) ? bond.a : bond.b };
      else dragging.current = null;
    }
    else live.current?.setAttribute("d", pathOf([p]));
  };

  const move = (e: ReactPointerEvent<SVGSVGElement>) => {
    const d = drawing.current;
    if (d === null || d.id !== e.pointerId) return;
    if (e.pointerType === "pen") penSeen.current = performance.now();
    const native = e.nativeEvent;
    const events = typeof native.getCoalescedEvents === "function" ? native.getCoalescedEvents() : [];
    for (const one of events.length > 0 ? events : [native]) d.points.push(at(one, performance.now()));
    const here = d.points[d.points.length - 1]!;
    if (tool === "erase") onChange(erase(latest.current, here, RULES));
    else if (tool === "move") {
      const g = dragging.current;
      if (g !== null) setPreview(g.kind === "atom" ? dragAtom(latest.current.sketch, g.id, here, RULES) : turnBond(latest.current.sketch, g.id, g.grabbed, here, RULES));
    } else live.current?.setAttribute("d", pathOf(d.points));
  };

  const up = (e: ReactPointerEvent<SVGSVGElement>) => {
    const d = drawing.current;
    if (d === null || d.id !== e.pointerId) return;
    drawing.current = null;
    live.current?.setAttribute("d", "");
    setPenDown(false);
    setUpAt(performance.now());
    if (tool === "erase") return;
    const s = latest.current;
    const first = d.points[0]!;
    const moved = Math.max(...d.points.map((p) => dist(p, first)));
    if (tool === "move") {
      const g = dragging.current;
      dragging.current = null;
      setPreview(null);
      const end = d.points[d.points.length - 1]!;
      if (g !== null && moved >= 6) onChange(g.kind === "atom" ? moveAtom(s, g.id, end, RULES) : moveBond(s, g.id, g.grabbed, end, RULES));
      return;
    }
    if (moved < 6 && tapAway.current) return;
    if (moved < 6) {
      // A tap: on an atom, a bond or a stroke left as ink it opens the list; anywhere else it is a dot.
      const atom = nearestAtom(s.sketch, first, 0.3 * B);
      if (atom !== null) return setPicker({ kind: "atom", id: atom.id });
      const bond = bondAt(s.sketch, first, 9);
      if (bond !== null) return setPicker({ kind: "bond", id: bond.id });
      const ink = inkAt(s, first, 10);
      if (ink !== null) return setPicker({ kind: "ink", id: ink.id });
    }
    const t0 = performance.now();
    const next = penUp(s, d.points, t0, RULES);
    onStroke?.(d.points, performance.now() - t0);
    onChange(next);
  };

  const cancel = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (drawing.current?.id !== e.pointerId) return;
    drawing.current = null;
    dragging.current = null;
    setPreview(null);
    setPenDown(false);
    setUpAt(performance.now());
    live.current?.setAttribute("d", "");
  };

  const s = preview ?? session.sketch;
  const bad = new Set(checkSketch(s).problems.map((p) => p.atom));
  const first = session.questions[0] ?? null;
  // "Close the ring?" is asked on the pad beside the gap; every other question is asked in the tray.
  const ringQuestion = first?.kind === "closeRing" && preview === null ? first : null;
  const question = first?.kind === "closeRing" ? null : first;
  const ringEnds = ringQuestion?.ring === undefined ? null : ([atomById(s, ringQuestion.ring.loose), atomById(s, ringQuestion.ring.to)] as const);
  const askedInk: readonly RawStroke[] = question?.strokes ?? [];
  const pickedAtom = picker?.kind === "atom" ? (atomById(s, picker.id) ?? null) : null;
  const pickedBond = picker?.kind === "bond" ? (s.bonds.find((b) => b.id === picker.id) ?? null) : null;
  const bondMiddle = (b: SkBond): Pt => {
    const p = atomById(s, b.a)!;
    const q = atomById(s, b.b)!;
    return { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 };
  };
  const pickedInk = picker?.kind === "ink" ? (session.ink.find((k) => k.id === picker.id) ?? null) : null;
  const pickedAt: Pt | null = pickedAtom ?? (pickedBond === null ? null : bondMiddle(pickedBond));
  const empty = s.atoms.length === 0 && s.arrows.length === 0 && session.ink.length === 0 && session.pending.length === 0 && question === null;
  const close = () => setPicker(null);
  const listOpen = pickedAt !== null || pickedInk !== null;
  // On a short screen the list can open below the fold or under the app's bottom bar. Bring it into view.
  useEffect(() => {
    if (listOpen) tray.current?.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
  }, [listOpen, picker]);
  const chip =
    session.last === null ? null : (
      <button type="button" className="skp-chip" onClick={() => onChange(undoSnap(session))} aria-label={`${session.last.label}. Undo: put my stroke back`}>
        <span className="skp-chip__what">{session.last.label}</span>
        <span className="skp-chip__undo">Undo</span>
      </button>
    );

  return (
    <div className="skp">
      <div className="skp__surface">
        <svg
          ref={svg}
          className={`skp__svg is-${tool}`}
          viewBox={`0 0 ${size.w} ${size.h}`}
          preserveAspectRatio="xMinYMin meet"
          role="img"
          aria-label="Drawing pad. Draw bonds with a finger, a pen or a mouse."
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={cancel}
        >
          <defs>
            <marker id="skp-head" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M1 1.5 L9 5 L1 8.5" fill="none" stroke="context-stroke" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </marker>
          </defs>
          {session.ink.map((k) => (
            <path key={k.id} d={pathOf(k.points)} className={`skp-ink skp-ink--kept${pickedInk?.id === k.id ? " is-picked" : ""}`} />
          ))}
          {s.bonds.map((b) => (
            <Bond key={b.id} s={s} b={b} />
          ))}
          {s.arrows.map((a) => (
            <g key={a.id}>
              <path d={`M${a.from.x} ${a.from.y} Q${a.ctrl.x} ${a.ctrl.y} ${a.to.x} ${a.to.y}`} className="skp-arrow" markerEnd="url(#skp-head)" />
              {/* A small ring where an end is fixed to an atom or a bond, so it is plain the arrow took hold. */}
              {a.fromAt !== undefined && <circle cx={a.from.x} cy={a.from.y} r={3} className="skp-arrow__hold" />}
            </g>
          ))}
          {s.atoms.map((a) => (
            <Atom key={a.id} s={s} a={a} bad={bad.has(a.id)} showPairs={session.lonePairs === "show"} />
          ))}
          {session.pending.map((k) => (
            <path key={k.id} d={pathOf(k.points)} className="skp-ink" />
          ))}
          {askedInk.map((k) => (
            <path key={k.id} d={pathOf(k.points)} className="skp-ink skp-ink--asked" />
          ))}
          {ringEnds?.[0] !== undefined && ringEnds[1] !== undefined && <path d={pathOf([ringEnds[0], ringEnds[1]])} className="skp-ink skp-ink--asked" />}
          {pickedAt !== null && <circle cx={pickedAt.x} cy={pickedAt.y} r={16} className="skp-picked" />}
          <path ref={live} className="skp-ink" />
        </svg>

        {/* Right after the pad in the page, so Tab reaches it next. */}
        <div aria-live="polite">{ringQuestion !== null && <RingAsk s={s} question={ringQuestion} size={size} onAnswer={(choice) => onChange(answer(session, choice, RULES))} />}</div>

        {empty && <p className="skp__hint">Draw a line. It becomes a bond.</p>}
      </div>

      {/* The tray: one thing at a time, under the pad and never on it. */}
      <div className="skp__tray" aria-live="polite" ref={tray}>
        {listOpen ? (
          <div className="skp-pick" role="group" aria-label={pickedAtom !== null ? "Change this atom" : pickedBond !== null ? "Change this bond" : "This stroke was left as ink"}>
            {pickedAtom !== null && (
              <>
                <div className="skp-pick__row">
                  {ELEMENTS.map((el) => (
                    <button key={el} type="button" className={`skp-key${pickedAtom.el === el ? " is-on" : ""}`} aria-pressed={pickedAtom.el === el} onClick={() => onChange(pickElement(session, pickedAtom.id, el))}>
                      {el}
                    </button>
                  ))}
                </div>
                <div className="skp-pick__row">
                  {([-1, 0, 1] as const).map((c) => (
                    <button
                      key={c}
                      type="button"
                      className={`skp-key${pickedAtom.charge === c ? " is-on" : ""}`}
                      aria-pressed={pickedAtom.charge === c}
                      aria-label={c === 0 ? "No charge" : c > 0 ? "Plus charge" : "Minus charge"}
                      onClick={() => onChange(pickCharge(session, pickedAtom.id, c))}
                    >
                      {c === 0 ? "0" : c > 0 ? "+" : "−"}
                    </button>
                  ))}
                  {pickedAtom.dots > 0 && (
                    <button type="button" className="skp-key skp-key--wide" onClick={() => onChange(clearDots(session, pickedAtom.id))}>
                      Clear dots
                    </button>
                  )}
                </div>
              </>
            )}
            {pickedBond !== null && (
              <div className="skp-pick__row">
                {BOND_KINDS.map((k) => (
                  <button key={k.id} type="button" className="skp-key skp-key--wide" onClick={() => onChange(pickBond(session, pickedBond.id, k.id))}>
                    {k.label}
                  </button>
                ))}
              </div>
            )}
            {pickedInk !== null && (
              <div className="skp-pick__row">
                {INK_READS.map((k) => (
                  <button
                    key={k.id}
                    type="button"
                    className="skp-key skp-key--wide"
                    onClick={() => {
                      onChange(reread(session, pickedInk.id, k.id, RULES));
                      close();
                    }}
                  >
                    {k.label}
                  </button>
                ))}
              </div>
            )}
            <div className="skp-pick__row">
              {pickedAt !== null && (
                <button
                  type="button"
                  className="skp-key skp-key--wide"
                  onClick={() => {
                    onChange(erase(session, pickedAt, RULES));
                    close();
                  }}
                >
                  Remove
                </button>
              )}
              <button type="button" className="skp-key skp-key--wide skp-key--done" onClick={close}>
                Done
              </button>
            </div>
          </div>
        ) : question !== null ? (
          <>
            {/* The chip keeps its place beside a question about the atom the stroke changed. */}
            {chip}
            <div className="skp-ask" role="group" aria-label="A question about your drawing">
              <p className="skp-ask__text">{question.text}</p>
              <div className="skp-ask__keys">
                {question.choices.map((c) => (
                  <button key={c.id} type="button" className="skp-ask__key" onClick={() => onChange(answer(session, c.id, RULES))}>
                    {c.label}
                  </button>
                ))}
                <button type="button" className="skp-ask__close" aria-label="Close the question" onClick={() => onChange(dismiss(session))}>
                  <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden>
                    <path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
                  </svg>
                </button>
              </div>
            </div>
          </>
        ) : chip !== null ? (
          chip
        ) : (
          <p className="skp__idle">{session.note ?? (tool === "move" ? "Drag an end atom to swing it, any other atom to move its piece, or a bond to turn it." : tool === "erase" ? "Rub over what you want gone." : waiting ? "Reading your letter" : "")}</p>
        )}
      </div>

      {reading !== undefined && <div className="skp__reading">{reading}</div>}

      <div className="skp__tools" role="toolbar" aria-label="Drawing tools">
        {(["draw", "move", "erase"] as const).map((t) => (
          <button
            key={t}
            type="button"
            className={`skp-tool${tool === t ? " is-on" : ""}`}
            aria-pressed={tool === t}
            onClick={() => {
              setTool(t);
              close();
            }}
          >
            {t === "draw" ? "Draw" : t === "move" ? "Move" : "Erase"}
          </button>
        ))}
        {/* Lay the whole drawing out again: even bonds, 120 degree chains, regular rings. The chip takes it back. */}
        <button
          type="button"
          className="skp-tool"
          disabled={session.sketch.bonds.length === 0}
          onClick={() => {
            onChange(tidyUp(session, RULES));
            close();
          }}
        >
          Tidy
        </button>
        <span className="skp__gap" />
        <button
          type="button"
          className="skp-tool"
          disabled={!canUndo(session)}
          onClick={() => {
            onChange(undo(session));
            close();
          }}
        >
          Undo
        </button>
        <button
          type="button"
          className="skp-tool"
          disabled={!canRedo(session)}
          onClick={() => {
            onChange(redo(session));
            close();
          }}
        >
          Redo
        </button>
        <button
          type="button"
          className="skp-tool"
          onClick={() => {
            onChange(clear(session));
            close();
          }}
        >
          Clear
        </button>
      </div>
    </div>
  );
}
