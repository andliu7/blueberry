/**
 * The sketch pad's state and every move that changes it, as pure functions:
 * a pen stroke comes in, a new session comes out. The screen (SketchPad.tsx)
 * only draws a session and calls these.
 *
 * A session holds the clean drawing, the ink that was left as ink, the small
 * strokes still waiting to be read together as a letter, the last snap (what
 * the "Undo" chip puts back), earlier states for the toolbar's Undo, and the
 * questions waiting to be asked. Only the first question is ever shown.
 *
 * What snaps at once, with no wait: any stroke longer than a letter, a short
 * straight stroke between two atoms or on a slant (no letter starts with
 * one), a closed O, an S, a plus sign, and a three-stroke letter that fits
 * well.
 *
 * A short upright or flat stroke may be the first stroke of N, H, F, I, Br or
 * a plus sign. One long enough to be a bond (0.6 of a bond length, or drawn
 * off an atom that far) is still snapped at once, and held as `tentative`:
 * if a second small stroke lands beside it within the pause, the bond is
 * taken back and the strokes are read together as a letter. Shorter ones, a
 * C (it may be Cl) and a small arc wait for the pause.
 *
 * Used by: SketchPad.tsx. Tests: src/game/test/sketchSession.test.ts, sketchFixes.test.ts.
 */
import { checkSketch, elementWord, countWord, factsOf, fixableByPlus, samePicture, stereoPicture, straightOn, toSmiles, wedgedAtoms } from "./chem";
import { classifyStroke, fillOf, readSmallBow, SOFT_FILL, unhooked } from "./classify";
import { bowOf, boxOf, dist, distToSegment, lineAngleGap, pathLength } from "./geom";
import { GLYPH_CLOSE, GLYPH_REJECT, GLYPH_SURE, isPlus, recognizeGlyph, type GlyphGuess } from "./glyphs";
import {
  addArrow,
  addBond,
  addChain,
  addRing,
  aromaticRing,
  atomAt,
  atomById,
  bondAt,
  bondSum,
  bondsOf,
  dragAtom,
  eraseAt,
  eraseUnder,
  nearestAtom,
  parallelBond,
  placeCharge,
  placeDot,
  placeGlyph,
  raiseOrder,
  reanchor,
  setBondKind,
  setCharge,
  setElement,
  turnBond,
  type BondKind,
} from "./graph";
import { smallRings, tidyLayout, untidiness } from "./tidy";
import { ELEMENTS, EMPTY_SKETCH, type Element, type Pt, type RawStroke, type Rules, type Sketch } from "./types";

export type QuestionKind = "bondOrArrow" | "ringOrO" | "bondOrMinus" | "cationOrAnion" | "plusCharge" | "lonePairs" | "whichLetter" | "letterOrNot" | "closeRing";

export interface Question {
  readonly kind: QuestionKind;
  readonly text: string;
  /** Two plain answers. The first is what the pad does if the question is closed, except for "closeRing", where closing it leaves the ring open. */
  readonly choices: readonly { readonly id: string; readonly label: string }[];
  /** Where on the pad the question is about. */
  readonly at: Pt;
  /** The ink the question is about, still shown until it is answered. */
  readonly strokes: readonly RawStroke[];
  /** The atom the question is about, for the charge questions. */
  readonly atom?: number;
  /** For "closeRing": the loose end the stroke made, the atom it hangs from, and the atom it stopped near. */
  readonly ring?: { readonly loose: number; readonly from: number; readonly to: number };
  /** For a letter seen only on looking back (lookBack): the session before its strokes, which "Yes" goes back to. */
  readonly base?: Session;
}

/** What the "Undo" chip puts back. */
export interface Snap {
  readonly strokes: readonly RawStroke[];
  readonly before: Sketch;
  /** What the stroke became, in a few plain words. */
  readonly label: string;
  readonly at: Pt;
}

export interface Tentative {
  readonly strokes: readonly RawStroke[];
  /** The session before the first of those strokes. */
  readonly base: Session;
  /** The drawing the strokes were snapped to. Any other change since means the hold is over. */
  readonly after: Sketch;
  /** When the last of those strokes was finished, in milliseconds. */
  readonly at: number;
}

export interface Row {
  readonly strokes: readonly RawStroke[];
  readonly base: Session;
  /** The drawing after the last of those marks, when nothing was left waiting. */
  readonly after: Sketch | null;
  /** The id the next stroke will get, so a stroke in between is noticed. */
  readonly next: number;
}

/**
 * Where a bond stroke's ink ended, and the clean atom that end became. A
 * student draws the next bond from where their own ink stopped, which can be
 * well off the clean atom when their bonds are longer or shorter than the
 * pad's; such a start still joins that atom (see pullToInkEnds).
 */
export interface InkEnd {
  readonly at: Pt;
  readonly atom: number;
  /** Where the atom was then. If it has moved since (Tidy, Move), the ink end no longer counts. */
  readonly ax: number;
  readonly ay: number;
}

interface Frame {
  readonly sketch: Sketch;
  readonly ink: readonly RawStroke[];
}

export interface Session {
  readonly sketch: Sketch;
  /** Strokes kept as plain ink: put back by the chip, or not readable. */
  readonly ink: readonly RawStroke[];
  /** Small strokes waiting to be read together as a letter. */
  readonly pending: readonly RawStroke[];
  /** When the last waiting stroke was finished, in milliseconds. */
  readonly pendingAt: number;
  readonly past: readonly Frame[];
  readonly future: readonly Frame[];
  readonly last: Snap | null;
  readonly questions: readonly Question[];
  /** Whether the pad draws every lone pair: not asked yet, yes, or no. Starts at yes. */
  readonly lonePairs: "unasked" | "show" | "hide";
  /** Atoms whose + charge question was answered or closed, so the pad does not ask twice. A question that was dropped unanswered is not here. */
  readonly askedPlus: readonly number[];
  /** A short stroke snapped to a bond at once, which a second stroke beside it may still turn into a letter. */
  readonly tentative: Tentative | null;
  /** The short marks drawn one after another just now, and the session before the first. Three in a row are a dash bond, however slowly they were drawn. */
  readonly row: Row | null;
  /** One plain line about the last stroke, or null. */
  readonly note: string | null;
  readonly nextStroke: number;
  /** The strokes just drawn in one go, and the session before the first (see trackBurst and lookBack). */
  readonly burst: { readonly strokes: readonly RawStroke[]; readonly base: Session; readonly at: number } | null;
  /** The raw ends of the last few bond strokes, newest last. Raw: where the hand stopped, even when the stroke was moved (pullToInkEnds). */
  readonly ends: readonly InkEnd[];
}

export const EMPTY_SESSION: Session = {
  sketch: EMPTY_SKETCH,
  ink: [],
  pending: [],
  pendingAt: 0,
  past: [],
  future: [],
  last: null,
  questions: [],
  // The owner's rule for mechanisms: every lone pair is shown. The pad starts that way and does not ask
  // (reports/gauntlet-dec21/sketch/QUESTIONS.md 17). "unasked" brings the one-time question back.
  lonePairs: "show",
  askedPlus: [],
  tentative: null,
  row: null,
  note: null,
  nextStroke: 1,
  ends: [],
  burst: null,
};

const HISTORY = 100;

/** The chip's words for a circle drawn inside a six ring. */
const RING_CIRCLE = "Ring double bonds";
/** The chip's words after "Close it". */
const RING_CLOSED = "Ring closed";

/** Put a new drawing in place, remember the old one, and offer the chip. */
function commit(s: Session, sketch: Sketch, strokes: readonly RawStroke[], label: string): Session {
  if (sketch === s.sketch) return { ...s, ink: [...s.ink, ...strokes], last: null, note: "Nothing to join that to. It is kept as ink." };
  const all = strokes.flatMap((k) => k.points);
  const box = boxOf(all);
  const next: Session = {
    ...s,
    ends: BOND_LABELS.has(label) ? [...s.ends, ...inkEnds(s.sketch, sketch, strokes)].slice(-ENDS_KEPT) : s.ends,
    sketch,
    past: [...s.past, { sketch: s.sketch, ink: s.ink }].slice(-HISTORY),
    future: [],
    last: { strokes, before: s.sketch, label, at: { x: box.maxX, y: box.minY } },
    note: null,
  };
  return askAfter(next);
}

/** What a stroke became when it drew new bonds, for remembering where its ink ended. */
const BOND_LABELS: ReadonlySet<string> = new Set(["Bond", "Chain", "Wedge bond", "Dash bond"]);
const ENDS_KEPT = 8;

/** Each stroke's two raw ends, matched to the nearest atom of the bonds the strokes just drew. */
function inkEnds(before: Sketch, after: Sketch, strokes: readonly RawStroke[]): InkEnd[] {
  const had = new Set(before.bonds.map((b) => b.id));
  const touched = new Set(after.bonds.filter((b) => !had.has(b.id)).flatMap((b) => [b.a, b.b]));
  const atoms = after.atoms.filter((a) => touched.has(a.id));
  if (atoms.length === 0) return [];
  // The start goes with the atom furthest back along the stroke, the end with the one furthest on: a short stroke's
  // end can lie nearer its start atom than the atom it made.
  return strokes.flatMap((k) => {
    const a = k.points[0]!;
    const b = k.points[k.points.length - 1]!;
    const along = (p: { x: number; y: number }) => (p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y);
    const back = atoms.reduce((best, x) => (along(x) < along(best) ? x : best));
    const on = atoms.reduce((best, x) => (along(x) > along(best) ? x : best));
    return [
      { at: { x: a.x, y: a.y }, atom: back.id, ax: back.x, ay: back.y },
      { at: { x: b.x, y: b.y }, atom: on.id, ax: on.x, ay: on.y },
    ];
  });
}

/**
 * A bond-size stroke that starts (or ends) where the ink of an earlier bond
 * stroke ended, but not on any atom, is bent at that end onto the atom that
 * ink end became. The pull fades out over the first bond length of the
 * stroke, so the far end stays where it was drawn. Returns the points to read;
 * the raw points are what the chip gives back.
 */
export function pullToInkEnds(s: Session, points: readonly Pt[], rules: Rules, now = Infinity): readonly Pt[] {
  const B = rules.bond;
  if (s.ends.length === 0 || points.length < 2) return points;
  const len = pathLength(points);
  const shaped = len < 0.6 * B ? "no" : bondShaped(points, rules);
  // Nothing is moved while a letter may be being written (strokes waiting, or a held stroke within the pause): the
  // slant of an N starts where its first upright did.
  const writing = s.pending.length > 0 || (s.tentative !== null && now - s.tentative.at <= rules.glyphPauseMs && (shaped !== "yes" || s.tentative.strokes.length > 1));
  if (shaped === "no" || writing) return points;
  // A second line beside a bond is a double bond where it was drawn.
  if (parallelBond(s.sketch, points[0]!, points[points.length - 1]!, rules) !== null) return points;
  const target = (p: Pt): SkAtomLike | null => {
    // Started right on where the last stroke's ink stopped: that end's atom, even when another clean atom is in reach.
    // (The ink is gone once it snaps, so a hand that lands there is going by where its pen was, not by the clean atom.)
    const onAtom = atomAt(s.sketch, p, rules);
    for (const e of s.ends.slice(-2)) {
      const atom = atomById(s.sketch, e.atom);
      if (atom === undefined || atom.x !== e.ax || atom.y !== e.ay || dist(p, e.at) > 0.15 * B || dist(atom, p) > 3 * B) continue;
      // Already on that very atom: nothing to move.
      return onAtom !== null && onAtom.id === atom.id ? null : atom;
    }
    if (onAtom !== null) return null;
    let found: { atom: SkAtomLike; newest: boolean } | null = null;
    let bestD = rules.snap * B;
    s.ends.forEach((e, i) => {
      const d = dist(p, e.at);
      if (d > bestD) return;
      const atom = atomById(s.sketch, e.atom);
      if (atom === undefined || atom.x !== e.ax || atom.y !== e.ay) return;
      found = { atom, newest: i >= s.ends.length - 2 };
      bestD = d;
    });
    const hit = found as { atom: SkAtomLike; newest: boolean } | null;
    if (hit === null) return null;
    // Drawn on from the last stroke's own end: that is the atom meant, however far a hand whose bonds are longer or
    // shorter than the pad's has drifted from the clean drawing by now.
    if (hit.newest) return dist(hit.atom, p) <= 3 * B ? hit.atom : null;
    // An older ink end counts only near its atom, and only when no other atom is nearer.
    if (dist(hit.atom, p) > 0.8 * B) return null;
    const near = nearestAtom(s.sketch, p, 2 * B);
    return near !== null && near.id !== hit.atom.id ? null : hit.atom;
  };
  const first = points[0]!;
  const last = points[points.length - 1]!;
  const ta = target(first);
  const tb = target(last);
  if (ta === null && tb === null) return points;
  const da = ta === null ? null : { x: ta.x - first.x, y: ta.y - first.y };
  const db = tb === null ? null : { x: tb.x - last.x, y: tb.y - last.y };
  // Drawn on from the last ink end into open space: the whole stroke moves onto the atom, so it keeps the direction
  // and length it was drawn with. Ending on an atom, it bends instead, so that end stays on the atom.
  // (A short hand's stroke can end on that same atom, the clean atom sitting part way along it.)
  const endOn = atomAt(s.sketch, last, rules);
  if (ta !== null && da !== null && db === null && (endOn === null || endOn.id === ta.id)) return points.map((p) => ({ ...p, x: p.x + da.x, y: p.y + da.y }));
  if ((da !== null && Math.hypot(da.x, da.y) > 0.6 * len) || (db !== null && Math.hypot(db.x, db.y) > 0.6 * len)) return points;
  const span = Math.min(len, B);
  let run = 0;
  return points.map((p, i) => {
    if (i > 0) run += dist(points[i - 1]!, p);
    const wa = da === null ? 0 : Math.max(0, 1 - run / span);
    const wb = db === null ? 0 : Math.max(0, 1 - (len - run) / span);
    return { ...p, x: p.x + (da?.x ?? 0) * wa + (db?.x ?? 0) * wb, y: p.y + (da?.y ?? 0) * wa + (db?.y ?? 0) * wb };
  });
}

/**
 * "yes" for a stroke no letter could be: a straight one on a slant or longer
 * than a finger-size letter, a zig-zag bigger than one, or a wedge. "maybe"
 * for a short flat or upright straight one, which a letter can start with.
 * "no" for anything else. Letters written at the end of a bond start near
 * where its ink ended too, and must not be moved.
 */
function bondShaped(points: readonly Pt[], rules: Rules): "yes" | "maybe" | "no" {
  const B = rules.bond;
  const shape = classifyStroke(points, rules);
  const box = boxOf(points);
  const size = Math.max(box.w, box.h);
  switch (shape.kind) {
    case "line":
    case "small": {
      if (shape.kind === "small" && !shape.straight) return "no";
      const slant = lineAngleGap(Math.atan2(shape.b.y - shape.a.y, shape.b.x - shape.a.x), 0);
      // A flat or upright stroke may be the first stroke of a letter: it is moved, and held so a second stroke can take it back.
      return (slant >= 15 && slant <= 75) || dist(shape.a, shape.b) > rules.letterMax * B ? "yes" : "maybe";
    }
    case "chain":
      return size > rules.letterMax * B * 1.1 ? "yes" : "no";
    case "wedge":
      return "yes";
    default:
      return "no";
  }
}

type SkAtomLike = { readonly id: number; readonly x: number; readonly y: number };

/** The session with stroke `id` given back its raw points wherever it is held, so the chip and the ink show what was drawn. */
function rawAgain(s: Session, id: number, raw: readonly Pt[]): Session {
  const fix = (list: readonly RawStroke[]) => (list.some((k) => k.id === id) ? list.map((k) => (k.id === id ? { id, points: raw } : k)) : list);
  return {
    ...s,
    ink: fix(s.ink),
    pending: fix(s.pending),
    last: s.last === null ? null : { ...s.last, strokes: fix(s.last.strokes) },
    questions: s.questions.map((q) => (q.strokes.some((k) => k.id === id) ? { ...q, strokes: fix(q.strokes) } : q)),
    tentative: s.tentative === null ? null : { ...s.tentative, strokes: fix(s.tentative.strokes) },
    row: s.row === null ? null : { ...s.row, strokes: fix(s.row.strokes) },
  };
}

/** Keep strokes as plain ink, with a line saying why. */
function keepInk(s: Session, strokes: readonly RawStroke[], note: string): Session {
  return { ...s, ink: [...s.ink, ...strokes], past: [...s.past, { sketch: s.sketch, ink: s.ink }].slice(-HISTORY), future: [], last: null, note };
}

/** After a change: queue the + charge question for an atom with one bond too many, and the lone-pair question once. */
function askAfter(s: Session): Session {
  // A + question waiting about an atom that has since changed is dropped, or reworded for what the atom is now.
  const waiting = s.questions.flatMap((q) => {
    if (q.kind === "closeRing") return [];
    if (q.kind !== "plusCharge") return [q];
    const atom = q.atom === undefined ? undefined : atomById(s.sketch, q.atom);
    if (atom === undefined || !fixableByPlus(s.sketch, atom)) return [];
    return [{ ...q, text: `This ${elementWord(atom.el)} has ${countWord(bondSum(s.sketch, atom.id))} bonds. Give it a + charge?`, at: atom }];
  });
  let next: Session = waiting.length === s.questions.length && waiting.every((q, i) => q.text === s.questions[i]!.text) ? s : { ...s, questions: waiting };
  for (const a of s.sketch.atoms) {
    if (next.askedPlus.includes(a.id) || next.questions.some((q) => q.kind === "plusCharge" && q.atom === a.id) || !fixableByPlus(s.sketch, a)) continue;
    const n = bondSum(s.sketch, a.id);
    next = {
      ...next,
      questions: [
        ...next.questions,
        {
          kind: "plusCharge",
          text: `This ${elementWord(a.el)} has ${countWord(n)} bonds. Give it a + charge?`,
          choices: [
            { id: "plus", label: "Add +" },
            { id: "leave", label: "Leave it" },
          ],
          at: a,
          strokes: [],
          atom: a.id,
        },
      ],
    };
  }
  if (next.lonePairs === "unasked" && !next.questions.some((q) => q.kind === "lonePairs")) {
    const first = s.sketch.atoms.find((a) => (factsOf(s.sketch, a)?.lonePairs ?? 0) > 0);
    if (first !== undefined) {
      next = {
        ...next,
        questions: [
          ...next.questions,
          {
            kind: "lonePairs",
            text: "Add lone pairs?",
            choices: [
              { id: "show", label: "Show them" },
              { id: "hide", label: "Not now" },
            ],
            at: first,
            strokes: [],
            atom: first.id,
          },
        ],
      };
    }
  }
  return next;
}

/**
 * True when a new small stroke belongs with the strokes already waiting: it
 * is close by. Time is not asked here. The screen reads the waiting strokes
 * once the pen has been up for the pause, so anything still waiting when a
 * new stroke lands is a letter the student has not finished.
 */
function joinsPending(s: Session, points: readonly Pt[], rules: Rules): boolean {
  if (s.pending.length === 0) return false;
  const have = boxOf(s.pending.flatMap((k) => k.points));
  const mine = boxOf(points);
  // A finger-size letter's strokes sit further apart: the bars of a big F are half a letter apart.
  const gapY = Math.max(0.3 * rules.bond, 0.85 * Math.min(have.w, rules.small * rules.bond));
  // Sideways a letter is about as wide as it is tall: the second upright of an H lands most of a letter height away.
  const gapX = Math.max(gapY, 0.85 * have.h);
  return mine.minX <= have.maxX + gapX && mine.maxX >= have.minX - gapX && mine.minY <= have.maxY + gapY && mine.maxY >= have.minY - gapY;
}

/** A short flat line: what a minus sign looks like. */
function looksLikeMinus(a: Pt, b: Pt, rules: Rules): boolean {
  return dist(a, b) <= 0.62 * rules.bond && lineAngleGap(Math.atan2(b.y - a.y, b.x - a.x), 0) <= 20;
}

/**
 * Pen up. The stroke is classified and, if it can be, snapped at once. A small
 * stroke that may be part of a letter waits instead (see `flush`). `now` is
 * the time in milliseconds.
 */
export function penUp(given: Session, points: readonly Pt[], now: number, rules: Rules): Session {
  if (points.length === 0) return given;
  // Drawing on is an answer to "Close the ring?": no.
  const s0 = noRingQuestion(given);
  const next = readPenUp(s0, points, now, rules);
  // A stroke that may still become a letter is asked about once the pause is over (see flush).
  return next.sketch === s0.sketch || next.tentative !== null || next.pending.length > 0 ? next : askRing(next, rules);
}

/** The session with any "Close the ring?" question dropped. */
function noRingQuestion(s: Session): Session {
  return s.questions.some((q) => q.kind === "closeRing") ? { ...s, questions: s.questions.filter((q) => q.kind !== "closeRing") } : s;
}

/**
 * "Close the ring?": the bond just drawn stopped near an atom of its own
 * piece, close enough that a ring may have been meant and too far to join it.
 *
 * The distances are the pad's own. Within `snap` (0.34 of a bond, or
 * `snapLabel`, 0.46, for a letter) the stroke has already joined the atom.
 * Beyond `glyphReach` (0.6 of a bond, 34 pixels) it stopped clearly away and
 * nothing is asked. A stroke whose clean bond lands on the atom has also joined
 * it. Asked only when the ring would have three to eight atoms and no atom
 * would end up with too many bonds.
 *
 * The bond is already on the pad with its loose end, so No changes nothing.
 */
function askRing(s: Session, rules: Rules): Session {
  const last = s.last;
  if (last === null || (last.label !== "Bond" && last.label !== "Chain") || last.strokes.length !== 1) return s;
  const pts = last.strokes[0]!.points;
  const had = new Set(last.before.atoms.map((a) => a.id));
  const loose = s.sketch.atoms.filter((a) => !had.has(a.id) && bondsOf(s.sketch, a.id).length === 1);
  let best: { ring: NonNullable<Question["ring"]>; d: number } | null = null;
  const hungFrom = (atom: number) => bondsOf(s.sketch, atom).map((k) => (k.a === atom ? k.b : k.a))[0]!;
  for (const end of [pts[pts.length - 1]!, pts[0]!]) {
    if (atomAt(last.before, end, rules) !== null) continue;
    // The loose atom this end of the stroke made: it sits nearer this end than the atom it hangs from does.
    const n = loose.find((a) => dist(a, end) < dist(atomById(s.sketch, hungFrom(a.id))!, end));
    if (n === undefined) continue;
    const from = hungFrom(n.id);
    for (const t of last.before.atoms) {
      const d = dist(t, end);
      if (t.id === from || d > rules.glyphReach * rules.bond || (best !== null && d >= best.d)) continue;
      const steps = bondsApart(s.sketch, from, t.id);
      if (steps < 2 || steps > 7) continue;
      const ring = { loose: n.id, from, to: t.id };
      const closed = closeRing(s.sketch, ring, rules);
      if (checkSketch(closed).problems.length > checkSketch(s.sketch).problems.length) continue;
      best = { ring, d };
    }
  }
  if (best === null) return s;
  const { ring } = best;
  const q: Question = {
    kind: "closeRing",
    text: "Close the ring?",
    choices: [
      { id: "close", label: "Close it" },
      { id: "leave", label: "Leave it" },
    ],
    at: atomById(s.sketch, ring.to)!,
    strokes: [],
    ring,
  };
  return { ...s, tentative: null, questions: [q, ...s.questions] };
}

/** How many bonds lie between two atoms by the shortest way, or 0 when they are not joined. */
function bondsApart(s: Sketch, a: number, b: number): number {
  const far = new Map<number, number>([[a, 0]]);
  const queue = [a];
  for (const v of queue) {
    if (v === b) return far.get(v)!;
    for (const k of bondsOf(s, v)) {
      const w = k.a === v ? k.b : k.a;
      if (!far.has(w)) queue.push(w);
      if (!far.has(w)) far.set(w, far.get(v)! + 1);
    }
  }
  return 0;
}

/** The drawing with the loose end taken off and its bond run to the atom it stopped near, the ring laid out evenly. */
function closeRing(s: Sketch, ring: NonNullable<Question["ring"]>, rules: Rules): Sketch {
  const open: Sketch = { ...s, atoms: s.atoms.filter((a) => a.id !== ring.loose), bonds: s.bonds.filter((b) => b.a !== ring.loose && b.b !== ring.loose) };
  const closed: Sketch = { ...open, bonds: [...open.bonds, { id: open.nextId, a: ring.from, b: ring.to, order: 1, stereo: "none" }], nextId: open.nextId + 1 };
  return closedRing(open, closed, rules) ?? closed;
}

function readPenUp(s0: Session, points: readonly Pt[], now: number, rules: Rules): Session {
  // When the stroke began: its pen-up time less how long it took to draw.
  const began = now - Math.max(0, (points[points.length - 1]!.t ?? 0) - (points[0]!.t ?? 0));
  const read = pullToInkEnds(s0, points, rules, began);
  let next = trackRow(s0, readStroke(s0, read, now, rules), read, rules);
  if (read === points) return trackBurst(s0, next, { id: s0.nextStroke, points }, began, now, rules);
  // A moved flat or upright stroke that made a bond is held, like any short stroke a letter can start with: a second
  // stroke beside it within the pause takes the bond back and the two are read as a letter, from the raw ink.
  if (next.tentative === null && bondOnly(next, s0) && bondShaped(points, rules) === "maybe") {
    next = { ...next, tentative: { strokes: [{ id: s0.nextStroke, points }], base: s0, after: next.sketch, at: now } };
  }
  // The ink ends remembered for this stroke are where the hand really stopped, not where the stroke was moved to.
  const from = read[0]!;
  const to = read[read.length - 1]!;
  const ends = next.ends.length > s0.ends.length || next.ends !== s0.ends ? next.ends.map((e) => (e.at === from || (e.at.x === from.x && e.at.y === from.y) ? { ...e, at: points[0]! } : e.at.x === to.x && e.at.y === to.y ? { ...e, at: points[points.length - 1]! } : e)) : next.ends;
  return trackBurst(s0, { ...rawAgain(next, s0.nextStroke, points), ends }, { id: s0.nextStroke, points }, began, now, rules);
}

/** True when two drawings have the same atoms in the same places and the same bonds. Charges and dots may differ: marks add those. */
function sameFrame(p: Sketch, q: Sketch): boolean {
  if (p === q) return true;
  if (p.atoms.length !== q.atoms.length || p.bonds.length !== q.bonds.length || p.arrows.length !== q.arrows.length) return false;
  return p.atoms.every((a, i) => a.id === q.atoms[i]!.id && a.x === q.atoms[i]!.x && a.y === q.atoms[i]!.y && a.el === q.atoms[i]!.el) && p.bonds.every((b, i) => b.id === q.bonds[i]!.id && b.order === q.bonds[i]!.order && b.stereo === q.bonds[i]!.stereo);
}

/**
 * Hatch marks drawn slowly. Each short mark may already have been read on its
 * own (a dot, a minus sign, ink) by the time the next one lands, so the marks
 * are also kept here, with the session from before the first. As soon as
 * three of them make a row, everything they were read as is taken back and
 * the row becomes one dash bond. More marks on the same row redo it.
 */
function trackRow(s0: Session, next: Session, points: readonly Pt[], rules: Rules): Session {
  const shape = classifyStroke(points, rules);
  const mark = shape.kind === "dot" || (shape.kind === "small" && shape.straight && dist(shape.a, shape.b) <= 0.5 * rules.bond);
  if (!mark) return next.row === null ? next : { ...next, row: null };
  const stroke: RawStroke = { id: s0.nextStroke, points };
  const held = s0.row;
  // Strokes still waiting to be read must all be marks of this row; a letter half written is left alone.
  const ours = s0.pending.every((k) => held !== null && held.strokes.some((h) => h.id === k.id));
  if (!ours) return next.row === null ? next : { ...next, row: null };
  const goesOn = held !== null && held.next === s0.nextStroke && (held.after === null ? sameFrame(held.base.sketch, s0.sketch) : held.after === s0.sketch || sameFrame(held.base.sketch, s0.sketch));
  const strokes = goesOn ? [...held.strokes, stroke] : [stroke];
  const base = goesOn ? held.base : s0;
  if (hatchRow(strokes, rules) !== null) {
    const dash = readMarks({ ...base, nextStroke: next.nextStroke, pending: [], tentative: null, row: null }, strokes, rules);
    return { ...dash, row: { strokes, base, after: dash.sketch, next: next.nextStroke } };
  }
  return { ...next, row: { strokes, base, after: next.pending.length === 0 ? next.sketch : null, next: next.nextStroke } };
}

/**
 * Letters written with a finger are bigger than a pen's: up to about a bond
 * length (RULES.letterMax). A stroke that size can be a bond or a letter's
 * first stroke, so the pad snaps it at once and holds it as `tentative`, the
 * same way it holds a short stroke. Only strokes a letter can start with are
 * held: an upright or flat line, a curve, or a zig-zag folded into a letter's
 * box. A stroke joining two atoms already on the pad is a bond and is not held.
 */
function bigLetterStart(s: Session, shape: ReturnType<typeof classifyStroke>, points: readonly Pt[], rules: Rules, first = true): boolean {
  const B = rules.bond;
  const box = boxOf(points);
  const size = Math.max(box.w, box.h);
  if (size <= rules.small * B || size > rules.letterMax * B) return false;
  // A stroke between two atoms is a bond. One end near an atom is allowed: a big letter often starts right beside the atom it names.
  const ends = [points[0]!, points[points.length - 1]!];
  const touching = ends.filter((p) => atomAt(s.sketch, p, rules) !== null).length;
  if (touching === 2) return false;
  // Drawn from right on an atom is a bond: a letter is written with a little gap, and later strokes keep clear too.
  if (ends.some((p) => nearestAtom(s.sketch, p, (first ? 0.18 : 0.25) * B) !== null)) return false;
  // A second line close beside a bond is a double bond, never part of a letter.
  if (shape.kind === "line" && dist(shape.a, shape.b) >= 0.35 * B && parallelBond(s.sketch, shape.a, shape.b, rules) !== null) return false;
  // A curve from an atom is an arrow, unless it is an N or an S. A zig-zag from one that fits a letter's box is held:
  // a real chain at 120 degrees is wider than that.
  if (touching === 1 && shape.kind !== "line" && shape.kind !== "chain" && oneStrokeLetter(shape, points) === null) return false;
  switch (shape.kind) {
    case "line": {
      // Every letter starts with an upright or a flat stroke; later strokes (the slant of an N) may lean.
      const angle = lineAngleGap(Math.atan2(shape.b.y - shape.a.y, shape.b.x - shape.a.x), 0);
      return !first || angle <= 20 || angle >= 70;
    }
    case "chain":
    case "arrow":
    case "lineOrArrow":
    case "unknown":
      return true;
    default:
      return false;
  }
}

/** The letter a single big stroke is, when it is an N or an S that fits at least loosely. */
function oneStrokeLetter(shape: ReturnType<typeof classifyStroke>, points: readonly Pt[]): GlyphGuess | null {
  // A thin S can straighten into a line; its path is still far longer than its ends are apart.
  if (shape.kind === "line" && pathLength(points) < 1.3 * dist(points[0]!, points[points.length - 1]!)) return null;
  const one = recognizeGlyph([points]);
  if (one.score > GLYPH_REJECT || closeCall(one)) return null;
  const box = boxOf(points);
  const gap = dist(points[0]!, points[points.length - 1]!) / (Math.max(box.w, box.h) || 1);
  return one.name === "N" || (one.name === "S" && gap > 0.5) ? one : null;
}

/**
 * True when the held strokes are one bond-size straight stroke and the new
 * stroke lies wholly past one end of it, along its line: a letter written at
 * the end of a bond that was just drawn, not the second stroke of a letter.
 * A letter's strokes overlap along each other (the bar of an F runs along its
 * stem, the slant of an N spans its uprights).
 */
function pastTheEnd(held: readonly RawStroke[], points: readonly Pt[], rules: Rules): boolean {
  if (held.length !== 1) return false;
  const k = held[0]!.points;
  const a = k[0]!;
  const b = k[k.length - 1]!;
  const len = dist(a, b);
  if (len <= rules.small * rules.bond || pathLength(k) > 1.15 * len) return false;
  const ux = (b.x - a.x) / len;
  const uy = (b.y - a.y) / len;
  const along = points.map((p) => (p.x - a.x) * ux + (p.y - a.y) * uy);
  // Clear of the end by a little: the bars of an I or an F sit right on the end of its stem.
  const gap = 0.08 * rules.bond;
  return Math.min(...along) > len + gap || Math.max(...along) < -gap;
}

/** True when a group of strokes fits in one finger-size letter's box. */
function letterBox(points: readonly Pt[], rules: Rules): boolean {
  const box = boxOf(points);
  return Math.max(box.w, box.h) <= rules.letterMax * rules.bond * 1.1;
}

/** True when any stroke of a group is bigger than a pen-size letter. */
function bigGroup(strokes: readonly RawStroke[], rules: Rules): boolean {
  return strokes.some((k) => {
    const box = boxOf(k.points);
    return Math.max(box.w, box.h) > rules.small * rules.bond;
  });
}

/**
 * Strokes read one by one as they would have been with no letter in mind, for
 * a finger-size group that turned out not to be a letter.
 */
function asDrawn(s0: Session, strokes: readonly RawStroke[], rules: Rules): Session {
  let s = s0;
  for (const k of strokes) {
    s = readStroke({ ...s, tentative: null }, k.points, 0, rules, true);
    s = readPending({ ...s, tentative: null }, rules);
  }
  return s;
}

function readStroke(s0: Session, points: readonly Pt[], now: number, rules: Rules, noLetter = false): Session {
  const drawn = classifyStroke(points, rules);
  // A stroke as small as a dot, landing on a letter that is still being written, is part of the letter: the bar of a
  // small H, the stem of a small r.
  const shape: typeof drawn = drawn.kind === "dot" && s0.pending.length > 0 && joinsPending(s0, points, rules) ? { kind: "small", straight: false, a: drawn.at, b: drawn.at } : drawn;
  let s = s0;
  const held = s.tentative;
  if (held !== null) {
    s = { ...s, tentative: null };
    // A second small stroke beside a bond that was snapped a moment ago: the two may be one letter. Take the bond back
    // and read them together. Two strokes that are a bond and its second line come out as a double bond again at once.
    // When this stroke began: its pen-up time less how long it took to draw.
    const started = now - Math.max(0, (points[points.length - 1]!.t ?? 0) - (points[0]!.t ?? 0));
    const joins = started - held.at <= rules.glyphPauseMs && s.sketch === held.after && joinsPending({ ...s, pending: held.strokes }, points, rules) && !pastTheEnd(held.strokes, points, rules);
    // A finger-size stroke joins a finger-size letter when the whole still fits one letter's box and touches nothing that was there before.
    const bigJoin =
      !noLetter &&
      shape.kind !== "small" &&
      shape.kind !== "dot" &&
      letterBox([...held.strokes.flatMap((k) => k.points), ...points], rules) &&
      bigLetterStart(held.base, shape, points, rules, false) &&
      !(shape.kind === "line" && parallelBond(s.sketch, shape.a, shape.b, rules) !== null);
    if (joins && (shape.kind === "small" || bigJoin)) {
      const all = [...held.strokes, { id: s.nextStroke, points }];
      const waiting: Session = { ...held.base, nextStroke: s.nextStroke + 1, pending: all, pendingAt: now, last: null, note: null, tentative: null };
      if (finished(waiting.pending, rules)) return readPending(waiting, rules);
      const eager = readPending(waiting, rules);
      return bondOnly(eager, waiting) ? { ...eager, tentative: { strokes: all, base: held.base, after: eager.sketch, at: now } } : waiting;
    }
  }
  // A finger-size stroke that lands on a letter still being written, and keeps it to one letter's box, is part of it.
  if (
    !noLetter &&
    s.pending.length > 0 &&
    shape.kind !== "small" &&
    shape.kind !== "dot" &&
    joinsPending(s, points, rules) &&
    letterBox([...s.pending.flatMap((k) => k.points), ...points], rules) &&
    bigLetterStart(s, shape, points, rules, false)
  ) {
    const waiting: Session = { ...s, pending: [...s.pending, { id: s.nextStroke, points }], nextStroke: s.nextStroke + 1, pendingAt: now, last: null, note: null };
    return finished(waiting.pending, rules) ? readPending(waiting, rules) : waiting;
  }
  // A stroke somewhere else, or a big one, ends the letter that was being written.
  if (s.pending.length > 0 && (shape.kind !== "small" || !joinsPending(s, points, rules))) s = readPending(s, rules);
  if (!noLetter && bigLetterStart(s, shape, points, rules)) {
    const stroke: RawStroke = { id: s.nextStroke, points };
    // One stroke folded into a letter's box: an N or an S written big. A good fit is read now; a loose one waits for
    // the pause, since it may be the first stroke of a bigger letter (the B of Br) or a question once the pause is over.
    const one = oneStrokeLetter(shape, points);
    if (one !== null) {
      const next: Session = { ...s, nextStroke: s.nextStroke + 1 };
      if (one.score <= GLYPH_SURE) return readMarks(next, [stroke], rules);
      return { ...next, pending: [stroke], pendingAt: now, last: null, note: null };
    }
    const plain = readStroke(s, points, now, rules, true);
    const added = plain.sketch.arrows.length > s.sketch.arrows.length ? plain.sketch.arrows[plain.sketch.arrows.length - 1] : undefined;
    const onNothing = added === undefined || (added.fromAt === undefined && added.toAt === undefined);
    if ((bondOnly(plain, s) || plain.last?.label === "Chain" || (plain.last?.label === "Curved arrow" && onNothing)) && plain.questions.length === s.questions.length) {
      return { ...plain, tentative: { strokes: [stroke], base: s, after: plain.sketch, at: now } };
    }
    // Not a bond: kept as ink or asked about. If it looks like a letter's first stroke (the C of a big Cl), it waits.
    if (plain.questions.length === s.questions.length && plain.ink.length > s.ink.length && recognizeGlyph([points]).score <= GLYPH_REJECT) {
      return { ...s, nextStroke: s.nextStroke + 1, pending: [stroke], pendingAt: now, last: null, note: null };
    }
    return plain;
  }
  const stroke: RawStroke = { id: s.nextStroke, points };
  s = { ...s, nextStroke: s.nextStroke + 1 };
  const B = rules.bond;

  switch (shape.kind) {
    case "dot": {
      const placed = placeDot(s.sketch, shape.at, rules);
      if (placed === null) return { ...s, note: "Put a dot next to an atom to give it a lone-pair electron." };
      // The first hatch mark of a hand-drawn dash bond is often this small. Held, so the marks that follow can claim it.
      const dotted = commit(s, placed.sketch, [stroke], "Lone-pair dot");
      // Two or three dots in a row are held together: the narrow end of a dash bond can be that many.
      const more = held !== null && s.sketch === held.after && now - held.at <= rules.glyphPauseMs + 400 && held.strokes.every((k) => classifyStroke(k.points, rules).kind === "dot") && joinsPending({ ...s, pending: held.strokes }, points, rules);
      return { ...dotted, tentative: more ? { strokes: [...held.strokes, stroke], base: held.base, after: dotted.sketch, at: now } : { strokes: [stroke], base: s, after: dotted.sketch, at: now } };
    }
    case "line": {
      // A slightly bowed stroke from one atom of a bond to the other is an arrow as often as a second line. Ask.
      const atA = atomAt(s.sketch, shape.a, rules);
      const atB = atomAt(s.sketch, shape.b, rules);
      const bonded = atA !== null && atB !== null && s.sketch.bonds.some((k) => (k.a === atA.id && k.b === atB.id) || (k.a === atB.id && k.b === atA.id));
      const bow = bowOf(points);
      const arc = arcOnDrawing(s, points, rules);
      if (arc !== null) return arc(stroke);
      if (bonded && bow.ratio >= rules.bowLine) {
        return ask(s, {
          kind: "bondOrArrow",
          text: "Is this a bond or an arrow?",
          choices: [
            { id: "bond", label: "Bond" },
            { id: "arrow", label: "Arrow" },
          ],
          at: { x: 2 * bow.peak.x - (shape.a.x + shape.b.x) / 2, y: 2 * bow.peak.y - (shape.a.y + shape.b.y) / 2 },
          strokes: [stroke],
        });
      }
      return commitBond(s, stroke, shape.a, shape.b, rules);
    }
    case "chain":
      return commit(s, addChain(s.sketch, shape.points, rules), [stroke], "Chain");
    case "ring":
      return commit(s, addRing(s.sketch, shape.points, rules), [stroke], "Ring");
    case "wedge":
      return commit(s, addBond(s.sketch, shape.narrow, shape.wide, rules, "wedge"), [stroke], "Wedge bond");
    case "arrow":
      return commit(s, addArrow(s.sketch, { from: shape.from, to: shape.to, ctrl: shape.ctrl }, rules), [stroke], "Curved arrow");
    case "lineOrArrow":
      // Where it starts or ends settles it: no bond starts or ends in the middle of a bond, and a curve from shown lone
      // pairs is pushing them.
      if (arrowByPlace(s, shape.a, shape.b, bowOf(points).ratio, rules)) return commit(s, addArrow(s.sketch, { from: shape.a, to: shape.b, ctrl: shape.ctrl }, rules), [stroke], "Curved arrow");
      return ask(s, {
        kind: "bondOrArrow",
        text: "Is this a bond or an arrow?",
        choices: [
          { id: "bond", label: "Bond" },
          { id: "arrow", label: "Arrow" },
        ],
        at: shape.ctrl,
        strokes: [stroke],
      });
    case "ringOrO": {
      // A circle drawn inside a six ring is how a benzene ring is written. Nothing else goes there, so no question.
      const inside = aromaticRing(s.sketch, shape.center, rules);
      if (inside !== null) return commit(s, inside, [stroke], RING_CIRCLE);
      // A loop no bigger than a big letter, right beside an atom, is most likely the letter, so that answer comes first.
      const letterFirst = 2 * shape.radius <= rules.letterMax * B && nearestAtom(s.sketch, shape.center, shape.radius + 0.6 * B) !== null;
      const ringChoice = { id: "ring", label: "Ring" };
      const letterChoice = { id: "letter", label: "Letter O" };
      return ask(s, {
        kind: "ringOrO",
        text: letterFirst ? "Is this the letter O or a ring?" : "Is this a ring or the letter O?",
        choices: letterFirst ? [letterChoice, ringChoice] : [ringChoice, letterChoice],
        at: shape.center,
        strokes: [stroke],
      });
    }
    case "scratch": {
      const wiped = eraseUnder(s.sketch, points, rules);
      const reach = 0.25 * B;
      const ink = s.ink.filter((k) => !k.points.some((q) => points.some((p) => dist(p, q) <= reach)));
      if (wiped === s.sketch && ink.length === s.ink.length) return keepInk(s, [stroke], "Nothing under that scribble to cross out. It is kept as ink.");
      if (wiped === s.sketch) return { ...s, ink, past: [...s.past, { sketch: s.sketch, ink: s.ink }].slice(-HISTORY), future: [], last: null, note: "Crossed out." };
      return commit({ ...s, ink }, wiped, [stroke], "Crossed out");
    }
    case "small": {
      if (shape.straight && s.pending.length === 0) {
        // A shallow arc on the drawing: an arrow, or a question. Never a silent bond or second line.
        const arc = arcOnDrawing(s, points, rules);
        if (arc !== null) return arc(stroke);
        // A short stroke beside a bond is the second line of a double bond.
        const beside = parallelBond(s.sketch, shape.a, shape.b, rules);
        if (beside !== null) return commit(s, raiseOrder(s.sketch, beside.id), [stroke], beside.order === 1 ? "Double bond" : "Triple bond");
        // A short stroke that can only be a bond is one at once, with no wait for a letter.
        if (bondForSure(s, shape.a, shape.b, rules)) return readMarks(s, [stroke], rules);
      }
      // The little strokes of an arrow head drawn after its curve are taken in.
      const tip = s.last?.label === "Curved arrow" ? s.sketch.arrows[s.sketch.arrows.length - 1] : undefined;
      if (tip !== undefined && dist(boxCenter(points), tip.to) < 0.5 * B) return s;
      if (shape.straight && s.pending.length === 0 && longEnoughForABond(s, shape.a, shape.b, rules)) {
        // Long enough to be a bond, so it is one now. If it turns out to be the first stroke of a letter, the next stroke takes it back.
        const eager = readMarks(s, [stroke], rules);
        if (bondOnly(eager, s)) return { ...eager, tentative: { strokes: [stroke], base: s, after: eager.sketch, at: now } };
      }
      const waiting: Session = { ...s, pending: [...s.pending, stroke], pendingAt: now, last: null, note: null };
      // A letter that is plainly finished is read now.
      return finished(waiting.pending, rules) ? readPending(waiting, rules) : waiting;
    }
    default:
      return keepInk(s, [stroke], "Could not read that stroke. It is kept as ink.");
  }
}

/**
 * True when a slightly curved stroke can only be an arrow because of where
 * it is: it arches from one atom of a bond to the other, it starts or ends on
 * the middle of a bond (a bond starts and ends on atoms), or it starts beside
 * an atom whose lone pairs are on show and ends on an atom or a bond.
 */
function arrowByPlace(s: Session, a: Pt, b: Pt, bow: number, rules: Rules): boolean {
  const B = rules.bond;
  // From one atom of a bond to the other with a clear bow: a second line is drawn beside the bond, not arched over it.
  const atA = atomAt(s.sketch, a, rules);
  const atB = atomAt(s.sketch, b, rules);
  if (atA !== null && atB !== null && bow >= 0.13 && s.sketch.bonds.some((k) => (k.a === atA.id && k.b === atB.id) || (k.a === atB.id && k.b === atA.id))) return true;
  const midBond = (p: Pt) => atomAt(s.sketch, p, rules) === null && nearestAtom(s.sketch, p, 0.3 * B) === null && bondAt(s.sketch, p, 0.22 * B) !== null;
  if (midBond(a) || midBond(b)) return true;
  const from = nearestAtom(s.sketch, a, 0.6 * B);
  const reaches = atomAt(s.sketch, b, rules) !== null || bondAt(s.sketch, b, 0.22 * B) !== null;
  if (from === null || !reaches) return false;
  const pairsShown = from.dots > 0 || (s.lonePairs === "show" && (factsOf(s.sketch, from)?.lonePairs ?? 0) > 0);
  return pairsShown && dist(from, a) >= 0.15 * B;
}

/**
 * A shallow arc that touches the drawing is never a bond read in silence.
 * Shallow: it bows to one side and fills the space under it like an arc
 * (two thirds), not like a hand's wobble, even when the bow is too low for
 * the stroke reader to call it curved. From the middle of a bond, or from
 * shown lone pairs, it is an arrow (arrowByPlace); anywhere else on the
 * drawing the pad asks. Over open paper it is a bond: there is nothing there
 * for an arrow to push. Returns what to do with the stroke, or null.
 */
function arcOnDrawing(s: Session, points: readonly Pt[], rules: Rules): ((stroke: RawStroke) => Session) | null {
  if (s.sketch.atoms.length === 0 || points.length < 3) return null;
  const B = rules.bond;
  const a = points[0]!;
  const b = points[points.length - 1]!;
  const bow = bowOf(points);
  const fill = fillOf(points);
  const clean = bow.oneSided > 0.95;
  const arcish = bow.oneSided > 0.85 && ((bow.ratio >= rules.bowLine && fill >= (clean ? 0.5 : SOFT_FILL)) || (bow.ratio >= rules.bowFloor && clean && fill >= 0.58));
  if (!arcish || dist(a, b) < 0.4 * B) return null;
  // A second line drawn a little curved beside a bond is still a double bond. It is drawn shorter than the bond, or
  // with both ends off to the side of it. An arc over the bond starts and ends on the bond's own atoms, so it is as
  // long as the bond and its ends lie on it; one from a bond's middle or from a lone pair is longer, or ends on an atom.
  const beside = parallelBond(s.sketch, a, b, rules);
  if (beside !== null && bow.ratio < rules.bowArrow) {
    const p = atomById(s.sketch, beside.a)!;
    const q = atomById(s.sketch, beside.b)!;
    const shorter = dist(a, b) <= 0.8 * dist(p, q);
    if (shorter || (distToSegment(a, p, q) >= 0.12 * B && distToSegment(b, p, q) >= 0.12 * B)) return null;
  }
  const touches = [a, b].some((p) => nearestAtom(s.sketch, p, 0.6 * B) !== null || bondAt(s.sketch, p, 0.22 * B) !== null);
  if (!touches) return null;
  const ctrl = { x: 2 * bow.peak.x - (a.x + b.x) / 2, y: 2 * bow.peak.y - (a.y + b.y) / 2 };
  if (arrowByPlace(s, a, b, bow.ratio, rules)) return (stroke) => commit(s, addArrow(s.sketch, { from: a, to: b, ctrl }, rules), [stroke], "Curved arrow");
  return (stroke) =>
    ask(s, {
      kind: "bondOrArrow",
      text: "Is this a bond or an arrow?",
      choices: [
        { id: "bond", label: "Bond" },
        { id: "arrow", label: "Arrow" },
      ],
      at: ctrl,
      strokes: [stroke],
    });
}

const boxCenter = (points: readonly Pt[]): Pt => {
  const b = boxOf(points);
  return { x: b.cx, y: b.cy };
};

/**
 * True for a short straight stroke no letter starts with, so it need not wait:
 * it joins two atoms, or it is on a slant. Every letter and sign the pad reads
 * starts with an upright or a flat stroke, so a short upright or flat stroke
 * still has to wait for the pause.
 */
function bondForSure(s: Session, a: Pt, b: Pt, rules: Rules): boolean {
  const B = rules.bond;
  const len = dist(a, b);
  if (len < 0.4 * B) return false;
  const atA = atomAt(s.sketch, a, rules);
  const atB = atomAt(s.sketch, b, rules);
  if (atA !== null && atB !== null) return atA.id !== atB.id;
  const slant = lineAngleGap(Math.atan2(b.y - a.y, b.x - a.x), 0);
  if (slant < 25 || slant > 65) return false;
  // A slanted tick right beside an atom is a charge written fast, and that has its own question.
  return nearestAtom(s.sketch, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, rules.markReach * B) === null || len > 0.5 * B;
}

/**
 * True for a short straight stroke that is long enough to be a bond: 0.6 of a
 * bond length, or drawn off an atom to a point that far from it. A letter's
 * upright written beside an atom ends nearer than that.
 */
function longEnoughForABond(s: Session, a: Pt, b: Pt, rules: Rules): boolean {
  const least = 0.4 * rules.bond;
  if (dist(a, b) >= least) return true;
  const atA = atomAt(s.sketch, a, rules);
  const atB = atomAt(s.sketch, b, rules);
  return (atA !== null && dist(atA, b) >= least) || (atB !== null && dist(atB, a) >= least);
}

/** True when reading some strokes gave bonds and nothing else: no question about the ink, nothing kept as ink, no letter or charge. */
function bondOnly(after: Session, before: Session): boolean {
  const label = after.last?.label;
  if (label !== "Bond" && label !== "Double bond" && label !== "Triple bond") return false;
  if (after.ink.length !== before.ink.length || after.questions.some((q) => q.strokes.length > 0 && !before.questions.includes(q))) return false;
  // Every atom the strokes added is a plain carbon, and no atom that was there changed.
  return after.sketch.atoms.every((x) => {
    const was = atomById(before.sketch, x.id);
    return was === undefined ? x.el === "C" && x.charge === 0 && x.dots === 0 : was.el === x.el && was.charge === x.charge && was.dots === x.dots;
  });
}

/**
 * Short parallel strokes in a row, each lying across the row: the hatch marks
 * of a dash bond, drawn by hand. Returns the two ends of the row, or null.
 * A triple bond's three lines are also parallel, but they lie along their row
 * of middles being far shorter than the lines; hatch marks are shorter than
 * the row is long.
 */
export function hatchRow(strokes: readonly RawStroke[], rules: Rules): { readonly ends: readonly [Pt, Pt]; readonly widths: readonly [number, number] } | null {
  const B = rules.bond;
  if (strokes.length < 3) return null;
  const marks = strokes.map((k) => {
    const a = k.points[0]!;
    const b = k.points[k.points.length - 1]!;
    return { a, b, len: dist(a, b), mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, angle: Math.atan2(b.y - a.y, b.x - a.x), straight: pathLength(k.points) < dist(a, b) * 1.35 + 2 };
  });
  // A first mark so small it is a dot still counts; it has no direction of its own.
  const lines = marks.filter((m) => m.len > rules.dot * B);
  if (lines.length < 2 || marks.some((m) => !m.straight || m.len > 0.5 * B)) return null;
  if (lines.some((m) => lineAngleGap(m.angle, lines[0]!.angle) > 28)) return null;
  // The row runs across the marks. Sort the marks along it.
  const ux = -Math.sin(lines[0]!.angle);
  const uy = Math.cos(lines[0]!.angle);
  const along = (p: Pt) => p.x * ux + p.y * uy;
  const across = (p: Pt) => -p.x * uy + p.y * ux;
  const row = [...marks].sort((p, q) => along(p.mid) - along(q.mid));
  const length = along(row[row.length - 1]!.mid) - along(row[0]!.mid);
  const longest = Math.max(...marks.map((m) => m.len));
  if (length < 0.35 * B || length < 1.1 * longest) return null;
  for (let i = 1; i < row.length; i++) {
    const gap = along(row[i]!.mid) - along(row[i - 1]!.mid);
    if (gap > 0.45 * B || gap < 0.03 * B) return null;
  }
  const side = row.map((m) => across(m.mid));
  if (Math.max(...side) - Math.min(...side) > 0.3 * B) return null;
  return { ends: [row[0]!.mid, row[row.length - 1]!.mid], widths: [row[0]!.len, row[row.length - 1]!.len] };
}

/** True when the waiting strokes are a whole mark already: a closed O, an S, a plus sign, or a three-stroke N, H or F. */
function finished(strokes: readonly RawStroke[], rules: Rules): boolean {
  // Hatch marks keep coming: a dash bond has five or more, and three of them look like an I.
  if (hatchRow(strokes, rules) !== null) return false;
  const guess = recognizeGlyph(strokes.map((k) => k.points));
  if (guess.name === "+") return true;
  if (guess.score > GLYPH_SURE || closeCall(guess)) return false;
  if (strokes.length === 1) {
    // One stroke: a loop that closes is an O, a curve whose ends are far apart is an S. (A B drawn in one stroke closes
    // too, and scores as a poor S, so the S must be open and the fit good.)
    const pts = strokes[0]!.points;
    const box = boxOf(pts);
    const gap = dist(pts[0]!, pts[pts.length - 1]!) / (Math.max(box.w, box.h) || 1);
    return (guess.name === "O" && gap < 0.3) || (guess.name === "S" && gap > 0.5);
  }
  return strokes.length === 3 && (guess.name === "N" || guess.name === "H" || guess.name === "F" || guess.name === "I");
}

/** True when the second-best letter is nearly as good a fit as the best: the pad should ask, not pick. */
function closeCall(guess: GlyphGuess): boolean {
  return guess.second !== null && guess.secondScore <= GLYPH_REJECT && guess.secondScore <= guess.score * GLYPH_CLOSE;
}

function commitBond(s: Session, stroke: RawStroke, a: Pt, b: Pt, rules: Rules): Session {
  const beside = parallelBond(s.sketch, a, b, rules);
  const label = beside === null ? "Bond" : beside.order === 1 ? "Double bond" : "Triple bond";
  const made = addBond(s.sketch, a, b, rules);
  // A stroke that closes a ring of three to eight leaves the ring lopsided (one bond as long as the rest put together).
  // The ring it closed is laid out again; the chip takes back the bond and the tidying together.
  const closed = beside === null ? closedRing(s.sketch, made, rules) : null;
  if (closed !== null) return commit(s, closed, [stroke], "Ring closed and tidied");
  return commit(s, made, [stroke], label);
}

/** The drawing with the piece a new ring-closing bond made laid out again, when that ring came out lopsided; else null. */
function closedRing(before: Sketch, after: Sketch, rules: Rules): Sketch | null {
  if (after.bonds.length !== before.bonds.length + 1 || after.atoms.length !== before.atoms.length) return null;
  const bond = after.bonds[after.bonds.length - 1]!;
  const ring = smallRings(after).find((r) => r.includes(bond.a) && r.includes(bond.b) && [1, r.length - 1].includes(Math.abs(r.indexOf(bond.a) - r.indexOf(bond.b))));
  if (ring === undefined) return null;
  const sides = ring.map((id, i) => dist(atomById(after, id)!, atomById(after, ring[(i + 1) % ring.length]!)!));
  if (Math.max(...sides) <= 1.5 * Math.min(...sides)) return null;
  return keptTidy(after, tidyLayout(after, rules, bond.a, straightOn(after)));
}

/**
 * A tidied layout that shows the same stereoisomer as the drawing, or null.
 * When the layout came out as the mirror image (every wedged hand flipped,
 * cis and trans the same), the layout is flipped left to right, which turns
 * the hands back.
 */
export function keptTidy(before: Sketch, tidy: Sketch): Sketch | null {
  if (sameMolecule(before, tidy)) return tidy;
  if (wedgedAtoms(before).length === 0) return null;
  const moved = tidy.atoms.filter((a, i) => a.x !== before.atoms[i]!.x || a.y !== before.atoms[i]!.y);
  if (moved.length === 0) return null;
  const box = boxOf(moved);
  const ids = new Set(moved.map((a) => a.id));
  const mirror = reanchor({ ...tidy, atoms: tidy.atoms.map((a) => (ids.has(a.id) ? { ...a, x: 2 * box.cx - a.x } : a)) });
  return sameMolecule(before, mirror) ? mirror : null;
}

/**
 * True when a re-laid drawing reads as the same molecule and shows the same
 * stereoisomer. The SMILES alone is not enough: when a wedge or a side was
 * declined it carries no stereo, while the picture (and the molfile) still
 * shows one, and a new layout can show the other.
 */
function sameMolecule(before: Sketch, after: Sketch): boolean {
  return toSmiles(after) === toSmiles(before) && samePicture(stereoPicture(after), stereoPicture(before));
}

/**
 * The "Tidy" key: lay the whole drawing out again (see tidy.ts). Kept only
 * when it reads as the same molecule and the picture shows the same
 * stereoisomer: the same SMILES, and every wedged atom and every double bond
 * keeps its neighbours in the same places round it (stereoPicture). The chip
 * takes it back.
 */
export function tidyUp(s: Session, rules: Rules): Session {
  if (s.sketch.bonds.length === 0) return { ...s, note: "Nothing to tidy yet." };
  const tidy = keptTidy(s.sketch, tidyLayout(s.sketch, rules, undefined, straightOn(s.sketch)));
  if (tidy === null) return { ...s, last: null, note: "Tidying could change what the wedges or the double bonds show, so the drawing is left as it is." };
  if (untidiness(s.sketch, rules) < 0.02 && s.sketch.atoms.every((a, i) => dist(a, tidy.atoms[i]!) < 1)) return { ...s, note: "Already tidy." };
  const box = boxOf(s.sketch.atoms);
  return {
    ...noRingQuestion(s),
    burst: null,
    sketch: tidy,
    past: [...s.past, { sketch: s.sketch, ink: s.ink }].slice(-HISTORY),
    future: [],
    last: { strokes: [], before: s.sketch, label: "Tidied", at: { x: box.maxX, y: box.minY } },
    note: null,
  };
}

function ask(s: Session, q: Question): Session {
  return { ...s, questions: [...s.questions, q], last: null, note: null };
}

/** When the waiting strokes should be read if no more arrive, or null when none are waiting. */
export function flushDue(s: Session, rules: Rules): number | null {
  return s.pending.length === 0 ? null : s.pendingAt + rules.glyphPauseMs;
}

/**
 * The pause is over: read the waiting strokes as one mark (a minus sign, a
 * plus sign, a letter, or a short bond), then look back over the strokes
 * just drawn in one go (lookBack).
 */
export function flush(s0: Session, rules: Rules): Session {
  const next = lookBack(readPending(s0, rules), rules);
  // A stroke that was held as a possible letter turned out to be a bond: now it can be asked about.
  const held = next.tentative !== null && next.tentative.after === next.sketch;
  return (held || next.sketch !== s0.sketch) && next.questions.length === 0 ? askRing(next, rules) : next;
}

/** Read the waiting strokes as one mark, with no look back. Used while strokes are still coming. */
function readPending(s0: Session, rules: Rules): Session {
  if (s0.pending.length === 0) return s0;
  return readMarks({ ...s0, pending: [] }, s0.pending, rules);
}

/**
 * Strokes drawn in one go (each begun within the pause after the last) are
 * remembered with the session from before the first, so that once the pause
 * is over they can be looked at together (lookBack). A group that grows past
 * one finger-size letter's box starts again from its newest stroke.
 */
function trackBurst(s0: Session, next: Session, stroke: RawStroke, began: number, now: number, rules: Rules): Session {
  const held = s0.burst;
  const base: Session = held === null ? { ...s0, burst: null } : held.base;
  const goesOn = held !== null && began - held.at <= rules.glyphPauseMs && held.strokes.length < 4;
  const strokes = goesOn ? [...held.strokes, stroke] : [stroke];
  if (goesOn && letterBox(strokes.flatMap((k) => k.points), rules)) return { ...next, burst: { strokes, base, at: now } };
  return { ...next, burst: { strokes: [stroke], base: { ...s0, burst: null }, at: now } };
}

/**
 * Once the pause is over, the strokes just drawn in one go are looked at
 * together. When they fit one finger-size letter's box, beside the free end
 * of a bond that was there before them, and together they make a good
 * letter, but one by one they were read as something else (a charge, two or
 * more bonds, an arrow, or ink), the pad asks "Is this the letter X?". Yes
 * takes back what the strokes were read as and puts the letter on that end;
 * No leaves the drawing as it is. A finger writes letters about a bond long,
 * so its strokes can each pass for a bond or an arrow on their own.
 */
function lookBack(s: Session, rules: Rules): Session {
  const held = s.burst;
  if (held === null || s.pending.length > 0) return s;
  const done: Session = { ...s, burst: null };
  const B = rules.bond;
  const pts = held.strokes.flatMap((k) => k.points);
  if (!letterBox(pts, rules)) return done;
  const ids = new Set(held.strokes.map((k) => k.id));
  // Strokes left as ink were not read at all, so a looser fit is worth a question there, at any size.
  const onlyInk = s.sketch === held.base.sketch && s.ink.some((k) => ids.has(k.id));
  if (!onlyInk && !bigGroup(held.strokes, rules)) return done;
  const guess = recognizeGlyph(held.strokes.map((k) => k.points));
  if (guess.name === "+" || guess.score > (onlyInk ? 1.25 * GLYPH_REJECT : GLYPH_REJECT) || !(ELEMENTS as readonly string[]).includes(guess.name)) return done;
  const el = guess.name as Element;
  const before = held.base.sketch;
  // Read as that letter already, or asked about as a letter or a ring.
  if (s.sketch.atoms.some((a) => a.el === el && atomById(before, a.id)?.el !== el)) return done;
  if (s.questions.some((q) => (q.kind === "letterOrNot" || q.kind === "whichLetter" || q.kind === "ringOrO") && q.strokes.some((k) => ids.has(k.id)))) return done;
  // Beside the free end of a bond that was there before these strokes.
  const box = boxOf(pts);
  const center = { x: box.cx, y: box.cy };
  const end = before.atoms.find((a) => bondsOf(before, a.id).length === 1 && dist(a, center) <= Math.max(box.w, box.h) / 2 + 0.6 * B);
  if (end === undefined) return done;
  // What the strokes did instead. One new bond drawn on from the drawing, and nothing else, is left alone; one standing
  // apart from it (a thin S straightened into a line) is not.
  const had = new Set(before.bonds.map((b) => b.id));
  const added = s.sketch.bonds.filter((b) => !had.has(b.id));
  const apart = added.length > 0 && added.every((b) => atomById(before, b.a) === undefined && atomById(before, b.b) === undefined);
  const newBonds = added.length + (apart ? 1 : 0);
  const charged = s.sketch.atoms.some((a) => a.charge !== 0 && (atomById(before, a.id)?.charge ?? 0) !== a.charge);
  const arrows = s.sketch.arrows.length > before.arrows.length;
  const inked = s.ink.some((k) => ids.has(k.id));
  if (!charged && !arrows && !inked && newBonds < 2) return done;
  return ask(done, {
    kind: "letterOrNot",
    text: `Is this the letter ${el}?`,
    choices: [
      { id: el, label: `Yes, ${el}` },
      { id: "no", label: "No" },
    ],
    at: center,
    strokes: held.strokes,
    base: held.base,
  });
}

/** True when a group of small strokes is something the pad can read on its own: one straight line, a plus, or a known letter. */
function readable(strokes: readonly RawStroke[], rules: Rules): boolean {
  if (strokes.length === 1) {
    const pts = unhooked(strokes[0]!.points, rules);
    if (pathLength(pts) < dist(pts[0]!, pts[pts.length - 1]!) * 1.25) return true;
  }
  const guess = recognizeGlyph(strokes.map((k) => k.points));
  return guess.name === "+" || guess.score <= GLYPH_REJECT;
}

function readMarks(s: Session, strokes: readonly RawStroke[], rules: Rules): Session {
  const B = rules.bond;
  const all = strokes.flatMap((k) => k.points);
  const box = boxOf(all);
  const center = { x: box.cx, y: box.cy };

  const hatch = hatchRow(strokes, rules);
  const isDot = (k: RawStroke) => classifyStroke(k.points, rules).kind === "dot";
  const dotOn = (t: Session, k: RawStroke): Session => {
    const placed = placeDot(t.sketch, boxCenter(k.points), rules);
    return placed === null ? t : commit(t, placed.sketch, [k], "Lone-pair dot");
  };
  // Two strokes where one is so short it reads as a dot, sitting on the middle of the other: a small plus written fast.
  // Never a lone-pair dot and a minus sign.
  if (hatch === null && strokes.length === 2 && strokes.some(isDot) && !strokes.every(isDot)) {
    const dot = strokes.find(isDot)!;
    const bar = strokes.find((k) => !isDot(k))!;
    const a = bar.points[0]!;
    const b = bar.points[bar.points.length - 1]!;
    const middle = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const box = boxOf(dot.points);
    const across = Math.max(box.w, box.h) >= 0.08 * B;
    const straightBar = pathLength(bar.points) <= 1.2 * dist(a, b);
    if (across && straightBar && dist(boxCenter(dot.points), middle) <= 0.3 * dist(a, b)) {
      const placed = placeCharge(s.sketch, 1, middle, rules);
      if (placed !== null) return commit(s, placed.sketch, strokes, "Plus charge");
    }
  }
  if (hatch === null && strokes.length > 1 && isDot(strokes[0]!)) {
    // A dot, then something else that was not a row of hatch marks: the dot is a lone-pair electron after all.
    return readMarks(dotOn(s, strokes[0]!), strokes.slice(1), rules);
  }
  if (hatch === null && strokes.length > 1 && isDot(strokes[strokes.length - 1]!)) {
    // A letter, then a dot outside it: the letter is read on its own and the dot is a lone-pair electron beside it.
    const head = strokes.slice(0, -1);
    const dot = boxCenter(strokes[strokes.length - 1]!.points);
    const headBox = boxOf(head.flatMap((k) => k.points));
    const outside = dot.x < headBox.minX - 2 || dot.x > headBox.maxX + 2 || dot.y < headBox.minY - 2 || dot.y > headBox.maxY + 2;
    if (outside && readable(head, rules)) return dotOn(readMarks(s, head, rules), strokes[strokes.length - 1]!);
  }
  if (hatch !== null) {
    // A dash bond drawn by hand. Its narrow end is the end on an atom, or else the end with the shorter mark.
    const [p, q] = hatch.ends;
    const reach = (end: Pt) => nearestAtom(s.sketch, end, 0.6 * B);
    const atP = reach(p);
    const atQ = reach(q);
    const pNarrow = atP !== null && atQ === null ? true : atQ !== null && atP === null ? false : hatch.widths[0] <= hatch.widths[1];
    const narrow = pNarrow ? (atP ?? p) : (atQ ?? q);
    const wide = pNarrow ? (atQ ?? q) : (atP ?? p);
    // The row's ends are the middles of its first and last marks, so the far end is pushed out a little to where the bond ends.
    const far = atP !== null && atQ !== null ? wide : { x: wide.x + (wide.x - narrow.x) * 0.15, y: wide.y + (wide.y - narrow.y) * 0.15 };
    return commit(s, addBond(s.sketch, narrow, far, rules, "dash"), strokes, "Dash bond");
  }

  if (strokes.length === 1) {
    const pts = unhooked(strokes[0]!.points, rules);
    const a = pts[0]!;
    const b = pts[pts.length - 1]!;
    const straight = pathLength(pts) < dist(a, b) * 1.25 && dist(a, b) > rules.dot * B;
    // An arc up to about half a circle is read by its bow. Anything rounder is a letter.
    const read = pathLength(pts) < dist(a, b) * 1.6 ? readSmallBow(pts, rules) : "flat";
    const bowed = read === "corner" ? "flat" : read;
    const peak = bowOf(pts).peak;
    // Short and bowed deeply, like an arc: a small curved arrow, such as a lone pair reaching for the next atom.
    if (bowed === "arrow") return commit(s, addArrow(s.sketch, { from: a, to: b, ctrl: { x: 2 * peak.x - (a.x + b.x) / 2, y: 2 * peak.y - (a.y + b.y) / 2 } }, rules), strokes, "Curved arrow");
    if (bowed === "ask") {
      // Short, and bowed a little to one side: a sloppy bond or a small arrow.
      return ask(s, {
        kind: "bondOrArrow",
        text: "Is this a bond or an arrow?",
        choices: [
          { id: "bond", label: "Bond" },
          { id: "arrow", label: "Arrow" },
        ],
        at: { x: 2 * peak.x - (a.x + b.x) / 2, y: 2 * peak.y - (a.y + b.y) / 2 },
        strokes,
      });
    }
    if (straight) {
      // A shallow arc on the drawing: an arrow, or a question. Never a silent bond or second line.
      const arc = arcOnDrawing(s, strokes[0]!.points, rules);
      if (arc !== null) return arc(strokes[0]!);
      // A short stroke beside a bond is the second line of a double bond, whatever else is near.
      const beside = dist(a, b) >= 0.35 * B ? parallelBond(s.sketch, a, b, rules) : null;
      if (beside !== null) return commit(s, raiseOrder(s.sketch, beside.id), strokes, beside.order === 1 ? "Double bond" : "Triple bond");
      const near = nearestAtom(s.sketch, center, rules.markReach * B);
      const angle = lineAngleGap(Math.atan2(b.y - a.y, b.x - a.x), 0);
      const touching = atomAt(s.sketch, a, rules) ?? atomAt(s.sketch, b, rules);
      if (touching !== null && looksLikeMinus(a, b, rules) && dist(a, b) >= 0.4 * B) {
        return ask(s, {
          kind: "bondOrMinus",
          text: "Is this a bond or a minus sign?",
          choices: [
            { id: "bond", label: "Bond" },
            { id: "minus", label: "Minus sign" },
          ],
          at: b,
          strokes,
          atom: touching.id,
        });
      }
      if (near !== null && looksLikeMinus(a, b, rules)) return commit(s, placeCharge(s.sketch, -1, center, rules)!.sketch, strokes, "Minus charge");
      if (near !== null && dist(a, b) <= 0.5 * B && angle > 20 && angle < 50) {
        // A short slanted tick beside an atom could be either sign.
        return ask(s, {
          kind: "cationOrAnion",
          text: "Cation or anion here?",
          choices: [
            { id: "plus", label: "Cation, +" },
            { id: "minus", label: "Anion, -" },
          ],
          at: center,
          strokes,
          atom: near.id,
        });
      }
      if (dist(a, b) >= 0.4 * B) return commit(s, addBond(s.sketch, a, b, rules), strokes, "Bond");
      return keepInk(s, strokes, "Could not read that stroke. It is kept as ink.");
    }
  }

  const guess = recognizeGlyph(strokes.map((k) => k.points));
  if (strokes.length === 1 && guess.name === "O" && guess.score <= GLYPH_REJECT) {
    // A small circle in the middle of a six ring is the benzene circle, not an oxygen floating there.
    const inside = aromaticRing(s.sketch, center, rules);
    if (inside !== null) return commit(s, inside, strokes, RING_CIRCLE);
  }
  if (guess.name !== "+" && guess.score > GLYPH_REJECT && strokes.length > 1) {
    // Not one letter. A charge written straight after a letter lands in the same group: try it as two marks, in the order drawn.
    for (let k = strokes.length - 1; k >= 1; k--) {
      const first = strokes.slice(0, k);
      const rest = strokes.slice(k);
      if (!readable(first, rules) || !readable(rest, rules)) continue;
      // Three strokes that come apart as a plus sign and one stroke left over are as likely a letter written loosely
      // (an H whose bar crosses one upright). Ask, with the letter it most looks like first.
      const plusPart = [first, rest].find((part) => part.length === 2 && isPlus(part.map((p) => p.points)));
      const allStraight = strokes.every((k) => pathLength(k.points) < 1.2 * dist(k.points[0]!, k.points[k.points.length - 1]!));
      if (strokes.length === 3 && plusPart !== undefined && allStraight && Number.isFinite(guess.score)) {
        return ask(s, {
          kind: "whichLetter",
          text: `Is this ${guess.name} or a plus sign?`,
          choices: [
            { id: guess.name, label: guess.name },
            { id: "+", label: "Plus sign" },
          ],
          at: center,
          strokes,
        });
      }
      return readMarks(readMarks(s, first, rules), rest, rules);
    }
  }
  if (guess.name === "+") {
    // A plus is two straight strokes. When one of them bends at a corner, it may be the stem and top of an F with its
    // bar across: ask rather than put a charge on the atom.
    const bent = strokes.some((k) => pathLength(k.points) > 1.28 * dist(k.points[0]!, k.points[k.points.length - 1]!));
    if (bent) {
      return ask(s, {
        kind: "whichLetter",
        text: "Is this F or a plus sign?",
        choices: [
          { id: "F", label: "F" },
          { id: "+", label: "Plus sign" },
        ],
        at: center,
        strokes,
      });
    }
    const placed = placeCharge(s.sketch, 1, center, rules);
    if (placed === null) return keepInk(s, strokes, "Write a charge next to an atom.");
    return commit(s, placed.sketch, strokes, "Plus charge");
  }
  const big = bigGroup(strokes, rules);
  // A finger-size group that is no letter goes back to what each stroke was on its own.
  if (big && guess.score > GLYPH_REJECT) return asDrawn(s, strokes, rules);
  if (guess.score > GLYPH_REJECT) return keepInk(s, strokes, "Could not read that letter. Tap an atom to pick its element.");
  if (big && guess.score > GLYPH_SURE && !closeCall(guess)) {
    // Big strokes that look somewhat like a letter could as well be bonds. Ask.
    return ask(s, {
      kind: "letterOrNot",
      text: `Is this the letter ${guess.name}?`,
      choices: [
        { id: guess.name, label: `Yes, ${guess.name}` },
        { id: "no", label: "No" },
      ],
      at: center,
      strokes,
    });
  }
  if (closeCall(guess)) {
    // Two letters fit about as well. Ask, with the better fit first.
    return ask(s, {
      kind: "whichLetter",
      text: `Is this ${guess.name} or ${guess.second}?`,
      choices: [
        { id: guess.name, label: guess.name },
        { id: guess.second!, label: guess.second! },
      ],
      at: center,
      strokes,
    });
  }
  const placed = placeGlyph(s.sketch, guess.name, center, rules, Math.max(box.w, box.h));
  if (placed.atom === null) return { ...s, last: null, note: "That hydrogen is already counted." };
  return commit(s, placed.sketch, strokes, `Letter ${guess.name}`);
}

/** Answer the question on screen. An unknown answer takes the first choice. */
export function answer(s0: Session, choice: string, rules: Rules): Session {
  const q = s0.questions[0];
  if (q === undefined) return s0;
  // An answer is a change made after the strokes just drawn: they are no longer looked back at.
  const s: Session = { ...s0, questions: s0.questions.slice(1), burst: null };
  const pts = q.strokes[0]?.points ?? [];
  const a = pts[0];
  const b = pts[pts.length - 1];
  switch (q.kind) {
    case "bondOrArrow": {
      if (a === undefined || b === undefined) return s;
      if (choice === "arrow") return commit(s, addArrow(s.sketch, { from: a, to: b, ctrl: q.at }, rules), q.strokes, "Curved arrow");
      return commit(s, addBond(s.sketch, a, b, rules), q.strokes, "Bond");
    }
    case "ringOrO": {
      if (choice === "letter") {
        const oBox = boxOf(pts);
        return commit(s, placeGlyph(s.sketch, "O", q.at, rules, Math.max(oBox.w, oBox.h)).sketch, q.strokes, "Letter O");
      }
      // A circle drawn inside a six ring is how a benzene ring is written.
      const inside = aromaticRing(s.sketch, q.at, rules);
      if (inside !== null) return commit(s, inside, q.strokes, RING_CIRCLE);
      // A round loop has no corners of its own, so it becomes the most common ring: six.
      const r = boxOf(pts);
      const radius = Math.max(r.w, r.h) / 2;
      const six = Array.from({ length: 6 }, (_v, k) => ({ x: q.at.x + radius * Math.cos((k * Math.PI) / 3 - Math.PI / 2), y: q.at.y + radius * Math.sin((k * Math.PI) / 3 - Math.PI / 2) }));
      return commit(s, addRing(s.sketch, six, rules), q.strokes, "Ring");
    }
    case "bondOrMinus": {
      if (a === undefined || b === undefined) return s;
      if (choice === "minus" && q.atom !== undefined) return commit(s, setCharge(s.sketch, q.atom, (atomById(s.sketch, q.atom)?.charge ?? 0) - 1), q.strokes, "Minus charge");
      return commit(s, addBond(s.sketch, a, b, rules), q.strokes, "Bond");
    }
    case "cationOrAnion": {
      if (q.atom === undefined) return s;
      const sign = choice === "minus" ? -1 : 1;
      return commit(s, setCharge(s.sketch, q.atom, (atomById(s.sketch, q.atom)?.charge ?? 0) + sign), q.strokes, sign > 0 ? "Plus charge" : "Minus charge");
    }
    case "plusCharge": {
      if (q.atom === undefined) return s;
      // Answered either way, this atom is not asked about again.
      const told: Session = { ...s, askedPlus: [...s.askedPlus, q.atom] };
      if (choice !== "plus" || atomById(s.sketch, q.atom) === undefined) return told;
      // The chip stays: the stroke that drew the extra bond can still be taken back.
      return { ...edit(told, setCharge(s.sketch, q.atom, 1)), last: s.last };
    }
    case "lonePairs":
      return { ...s, lonePairs: choice === "show" ? "show" : "hide" };
    case "letterOrNot":
      if (q.base !== undefined) {
        // Seen on looking back: No keeps the drawing; Yes goes back to before the strokes and writes the letter.
        if (choice === "no") return s;
        const el = (q.choices[0]!.id) as Element;
        const ids = new Set(q.strokes.map((k) => k.id));
        const back: Session = { ...q.base, nextStroke: s.nextStroke, ends: s.ends, lonePairs: s.lonePairs, questions: s.questions.filter((x) => !x.strokes.some((k) => ids.has(k.id))) };
        const lBox = boxOf(q.strokes.flatMap((k) => k.points));
        const placed = placeGlyph(back.sketch, el, q.at, rules, Math.max(lBox.w, lBox.h));
        if (placed.atom === null) return { ...back, last: null, note: "That hydrogen is already counted." };
        return commit(back, placed.sketch, q.strokes, `Letter ${el}`);
      }
      if (choice === "no") return asDrawn(s, q.strokes, rules);
      // "yes" places the letter the same way a letter question does
      return chosenLetter(s, q, choice, rules);
    case "whichLetter":
      return chosenLetter(s, q, choice, rules);
    case "closeRing": {
      if (choice !== "close" || q.ring === undefined) return s;
      const closed = closeRing(s.sketch, q.ring, rules);
      const box = boxOf(closed.atoms);
      // No strokes on the chip: Undo goes back to the open bond, and Undo again takes the bond away.
      return { ...edit(s, closed), last: { strokes: [], before: s.sketch, label: RING_CLOSED, at: { x: box.maxX, y: box.minY } } };
    }
  }
}

/** Write the letter (or plus charge) the student picked where the strokes were. */
function chosenLetter(s: Session, q: Question, choice: string, rules: Rules): Session {
  const id = (q.choices.find((c) => c.id === choice) ?? q.choices[0]!).id;
  if (id === "+") {
    const charged = placeCharge(s.sketch, 1, q.at, rules);
    if (charged === null) return keepInk(s, q.strokes, "Write a charge next to an atom.");
    return commit(s, charged.sketch, q.strokes, "Plus charge");
  }
  const picked = id as Element;
  const qBox = boxOf(q.strokes.flatMap((k) => k.points));
  const placed = placeGlyph(s.sketch, picked, q.at, rules, Math.max(qBox.w, qBox.h));
  if (placed.atom === null) return { ...s, last: null, note: "That hydrogen is already counted." };
  return commit(s, placed.sketch, q.strokes, `Letter ${picked}`);
}

/** Close the question without choosing: its ink is kept as ink and nothing else changes. */
export function dismiss(s: Session): Session {
  const q = s.questions[0];
  if (q === undefined) return s;
  const rest = { ...s, questions: s.questions.slice(1) };
  if (q.kind === "lonePairs") return { ...rest, lonePairs: "hide" };
  if (q.base !== undefined) return rest;
  if (q.kind === "plusCharge" && q.atom !== undefined) return { ...rest, askedPlus: [...rest.askedPlus, q.atom] };
  return q.strokes.length === 0 ? rest : { ...rest, ink: [...rest.ink, ...q.strokes] };
}

/**
 * The chip: take the last snap away and put its raw strokes back, point for
 * point, as plain ink. Redo brings the snap back, and tapping the ink lets it
 * be read again (see `reread`).
 */
export function undoSnap(s: Session): Session {
  if (s.last === null) return s;
  return {
    ...s,
    burst: null,
    sketch: s.last.before,
    ink: [...s.ink, ...s.last.strokes],
    last: null,
    future: [{ sketch: s.sketch, ink: s.ink }],
    questions: s.questions.filter((q) => q.strokes.length > 0),
    note: s.last.label === RING_CLOSED ? "The ring is open again. Press Redo to close it." : s.last.strokes.length === 0 ? "Back as you drew it. Press Redo to tidy it again." : "Your stroke is back as ink. Tap it to read it again, or press Redo for the clean shape.",
  };
}

/** The ink stroke under a point, if any. */
export function inkAt(s: Session, p: Pt, reach: number): RawStroke | null {
  return s.ink.find((k) => k.points.some((q) => dist(p, q) <= reach)) ?? null;
}

export type Reread = "auto" | "bond" | "arrow" | "remove";

/**
 * Read a stroke that was left as ink again. "auto" reads it the way a new
 * stroke is read; "bond" and "arrow" say what it is; "remove" throws it away.
 */
export function reread(s0: Session, strokeId: number, how: Reread, rules: Rules): Session {
  const stroke = s0.ink.find((k) => k.id === strokeId);
  if (stroke === undefined) return s0;
  const before: Frame = { sketch: s0.sketch, ink: s0.ink };
  const s: Session = { ...s0, ink: s0.ink.filter((k) => k.id !== strokeId), note: null };
  const pts = stroke.points;
  const a = pts[0]!;
  const b = pts[pts.length - 1]!;
  let next: Session;
  if (how === "remove") next = { ...s, last: null };
  else if (how === "bond") next = commit(s, addBond(s.sketch, a, b, rules), [stroke], "Bond");
  else if (how === "arrow") {
    const peak = bowOf(pts).peak;
    next = commit(s, addArrow(s.sketch, { from: a, to: b, ctrl: { x: 2 * peak.x - (a.x + b.x) / 2, y: 2 * peak.y - (a.y + b.y) / 2 } }, rules), [stroke], "Curved arrow");
  } else next = flush(penUp(s, pts, 0, rules), rules);
  // One step of history for the whole change, so Undo puts the ink back where it was.
  return { ...next, burst: null, past: [...s0.past, before].slice(-HISTORY), future: [] };
}

/** A change made from a list or a tool rather than a stroke: remembered for Undo, no chip. */
function edit(s: Session, sketch: Sketch): Session {
  if (sketch === s.sketch) return s;
  return askAfter({ ...s, burst: null, sketch, past: [...s.past, { sketch: s.sketch, ink: s.ink }].slice(-HISTORY), future: [], last: null, note: null });
}

/** The toolbar's Undo: one step back, strokes and all. */
export function undo(s: Session): Session {
  if (s.pending.length > 0) return { ...s, pending: s.pending.slice(0, -1) };
  if (s.questions.length > 0 && s.questions[0]!.strokes.length > 0) return { ...s, questions: s.questions.slice(1) };
  const frame = s.past[s.past.length - 1];
  if (frame === undefined) return s;
  return { ...s, sketch: frame.sketch, ink: frame.ink, past: s.past.slice(0, -1), future: [{ sketch: s.sketch, ink: s.ink }, ...s.future], last: null, questions: [], note: null, burst: null };
}

export function redo(s: Session): Session {
  const frame = s.future[0];
  if (frame === undefined) return s;
  return { ...noRingQuestion(s), sketch: frame.sketch, ink: frame.ink, past: [...s.past, { sketch: s.sketch, ink: s.ink }], future: s.future.slice(1), last: null, note: null, burst: null };
}

export const canUndo = (s: Session): boolean => s.past.length > 0 || s.pending.length > 0;
export const canRedo = (s: Session): boolean => s.future.length > 0;

export function clear(s: Session): Session {
  if (s.sketch.atoms.length === 0 && s.sketch.arrows.length === 0 && s.ink.length === 0 && s.pending.length === 0) return s;
  return { ...EMPTY_SESSION, past: [...s.past, { sketch: s.sketch, ink: s.ink }].slice(-HISTORY), lonePairs: s.lonePairs, nextStroke: s.nextStroke };
}

export const pickElement = (s: Session, atom: number, el: Element): Session => edit(s, setElement(s.sketch, atom, el));
export const pickCharge = (s: Session, atom: number, charge: number): Session => edit(s, setCharge(s.sketch, atom, charge));
export const pickBond = (s: Session, bond: number, kind: BondKind): Session => edit(s, setBondKind(s.sketch, bond, kind));

/** Take every drawn lone-pair dot off an atom. */
export const clearDots = (s: Session, atom: number): Session => edit(s, { ...s.sketch, atoms: s.sketch.atoms.map((a) => (a.id === atom && a.dots > 0 ? { ...a, dots: 0 } : a)) });

/**
 * The Move tool, on release: the atom goes where it was dragged, kept clean.
 * An end atom swings round its neighbour on 30 degree steps; any other atom
 * carries its whole piece with it. `from` is the drawing as it was when the
 * drag began.
 */
export function moveAtom(s: Session, atom: number, to: Pt, rules: Rules): Session {
  const moved = dragAtom(s.sketch, atom, to, rules);
  return moved === s.sketch ? s : edit(s, moved);
}

/** The Move tool on a bond, on release: the grabbed end and its side of the molecule swing round the other end. */
export function moveBond(s: Session, bond: number, grabbed: number, to: Pt, rules: Rules): Session {
  const moved = turnBond(s.sketch, bond, grabbed, to, rules);
  return moved === s.sketch ? s : edit(s, moved);
}

/** The eraser at a point: a clean atom, bond or arrow first, else any ink there. */
export function erase(s: Session, p: Pt, rules: Rules): Session {
  const sketch = eraseAt(s.sketch, p, rules);
  if (sketch !== s.sketch) return edit(s, sketch);
  const reach = 0.25 * rules.bond;
  const ink = s.ink.filter((k) => !k.points.some((q) => dist(p, q) <= reach));
  if (ink.length === s.ink.length) return s;
  return { ...s, burst: null, ink, past: [...s.past, { sketch: s.sketch, ink: s.ink }].slice(-HISTORY), future: [], last: null };
}

/** The whole reading of the drawing, for the line under the pad. */
export const check = (s: Session) => checkSketch(s.sketch);
