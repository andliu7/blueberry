/**
 * The reaction sandbox's lookups, equation reader and morph scene.
 *
 * NO CHEMISTRY IS DECIDED HERE. Products, stereo and the decision chart's
 * verdicts are in reactions.generated.ts, made by
 * scripts/gen_sandbox_reactions.py with RDKit reaction templates. This module
 * only finds the row a student asked for, words it, and works out where each
 * atom sits at the start and end of the morph (geometry, not chemistry).
 * A pair with no row is "No reaction I know of here": never a guess.
 */
import { REACTION_TABLE } from "./reactions.generated";
import type { RxOutcome, RxPair, RxPiece, RxReagent, RxSpecies, RxSubstrate } from "./reactionTypes";
import { gradeInchi, type DrawVerdict } from "./gradeInchi";
import { matchSmilesIn, SmilesError } from "./smilesMatch";
import { withStereoRule } from "../onboarding/stereoRule";
import type { Figure, FigureBond, FigureLabel } from "../onboarding/figures";

export type { RxOutcome, RxPair, RxPiece, RxReagent, RxSpecies, RxSubstrate } from "./reactionTypes";

const SPECIES = new Map(REACTION_TABLE.species.map((s) => [s.id, s]));
const PAIRS = new Map(REACTION_TABLE.pairs.map((p) => [p.id, p]));

export function rxSpecies(id: string): RxSpecies {
  const s = SPECIES.get(id);
  if (s === undefined) throw new Error(`no species ${id}`);
  return s;
}

export function substrates(): readonly RxSubstrate[] {
  return REACTION_TABLE.substrates;
}

export function reagents(): readonly RxReagent[] {
  return REACTION_TABLE.reagents;
}

export function substrate(id: string): RxSubstrate | null {
  return REACTION_TABLE.substrates.find((s) => s.id === id) ?? null;
}

export function reagent(id: string): RxReagent | null {
  return REACTION_TABLE.reagents.find((r) => r.id === id) ?? null;
}

export function pairId(substrateId: string, reagentId: string): string {
  return `${substrateId}~${reagentId}`;
}

/** The generated row for a pair, or null: "No reaction I know of here." */
export function pairFor(substrateId: string, reagentId: string): RxPair | null {
  return PAIRS.get(pairId(substrateId, reagentId)) ?? null;
}

/** Split a route id back into its two halves; null when it is not one. */
export function splitPairId(id: string): { substrate: string; reagent: string } | null {
  const [s, r, extra] = id.split("~");
  if (s === undefined || r === undefined || extra !== undefined) return null;
  if (substrate(s) === null || reagent(r) === null) return null;
  return { substrate: s, reagent: r };
}

/** The pairs a substrate has rows for: the reagents worth offering first. */
export function reagentsThatReact(substrateId: string): readonly string[] {
  return REACTION_TABLE.pairs.filter((p) => p.substrate === substrateId).map((p) => p.reagent);
}

/* ------------------------------------------------------------------ */
/* Reading what a student typed                                        */
/* ------------------------------------------------------------------ */

const SUB_DIGITS: Readonly<Record<string, string>> = { "₀": "0", "₁": "1", "₂": "2", "₃": "3", "₄": "4", "₅": "5", "₆": "6", "₇": "7", "₈": "8", "₉": "9", "⁺": "+", "⁻": "-" };

/** Lower case, no spaces, ordinary digits: "CH₃MgBr" and "ch3 mgbr" meet here. */
export function normalise(text: string): string {
  return text
    .replace(/[₀-₉⁺⁻]/g, (c) => SUB_DIGITS[c] ?? c)
    .replace(/[–—]/g, "-")
    .toLowerCase()
    .replace(/\s+/g, "");
}

/** Counter-ions a student may type with a salt; they take no part. */
const SPECTATORS = new Set(["na+", "k+", "li+", "[na+]", "[k+]", "[li+]", "na", "k"]);

export type Token =
  | { readonly text: string; readonly as: "substrate"; readonly id: string }
  | { readonly text: string; readonly as: "reagent"; readonly id: string }
  | { readonly text: string; readonly as: "unknown"; readonly reason: string };

function byWords(text: string): Token | null {
  const key = normalise(text);
  for (const s of REACTION_TABLE.substrates) {
    if ([s.id, s.name, ...s.aliases].some((w) => normalise(w) === key)) return { text, as: "substrate", id: s.id };
  }
  for (const r of REACTION_TABLE.reagents) {
    if ([r.id, r.label, r.name, ...r.aliases].some((w) => normalise(w) === key)) return { text, as: "reagent", id: r.id };
  }
  return null;
}

const SUBSTRATE_SPECIES = REACTION_TABLE.substrates.map((s) => rxSpecies(s.species));
const REAGENT_SPECIES = REACTION_TABLE.reagents.map((r) => rxSpecies(r.species));

function bySmiles(text: string): Token | null {
  try {
    const s = matchSmilesIn(text, SUBSTRATE_SPECIES);
    if (s !== null && s.relation !== "other") {
      const row = REACTION_TABLE.substrates.find((x) => x.species === s.id)!;
      if (s.relation === "same") return { text, as: "substrate", id: row.id };
      return { text, as: "unknown", reason: `That is the mirror image of the ${row.name} I know. I only have the other hand.` };
    }
    if (s !== null) return { text, as: "unknown", reason: `Same atoms as ${REACTION_TABLE.substrates.find((x) => x.species === s.id)!.name}, but other stereo. I only have the one in the list.` };
    const r = matchSmilesIn(text, REAGENT_SPECIES);
    if (r !== null) return { text, as: "reagent", id: REACTION_TABLE.reagents.find((x) => x.species === r.id)!.id };
  } catch (e) {
    if (!(e instanceof SmilesError)) throw e;
    return null;
  }
  return null;
}

/** One reactant or reagent as typed: a name, a formula, or a SMILES string. */
export function readToken(raw: string): Token {
  const text = raw.trim();
  return byWords(text) ?? bySmiles(text) ?? { text, as: "unknown", reason: `I don't know "${text}" yet. Pick from the lists, or try its SMILES.` };
}

export interface Equation {
  readonly tokens: readonly Token[];
  readonly substrate: string | null;
  readonly reagent: string | null;
  /** Plain words when the equation cannot be run as typed; null when it can. */
  readonly problem: string | null;
}

/**
 * Read a typed equation: "2-bromobutane + NaCN", "CC(C)Br . [OH-]",
 * "propene + HBr ->". Pieces are split on " + " (spaces either side, so a
 * charge like [Na+] is safe), on "," or on "." between SMILES. Order does not
 * matter. Counter-ions are dropped.
 */
export function readEquation(input: string): Equation {
  const left = input.split(/->|→|=>/)[0] ?? "";
  const pieces = left
    .split(/\s\+\s|,|\s*\.\s*(?![^[]*\])/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0 && !SPECTATORS.has(normalise(p)));
  if (pieces.length === 0) return { tokens: [], substrate: null, reagent: null, problem: "Type two things, like 2-bromobutane + NaCN." };
  // "H2O, H2SO4" and "H2O + H2SO4" both mean water with acid.
  const merged = mergeAcidWater(pieces);
  const tokens = merged.map(readToken);
  const unknown = tokens.find((t) => t.as === "unknown");
  const subs = tokens.filter((t) => t.as === "substrate");
  const reas = tokens.filter((t) => t.as === "reagent");
  const substrate = subs[0]?.as === "substrate" ? subs[0].id : null;
  const reagentId = reas[0]?.as === "reagent" ? reas[0].id : null;
  let problem: string | null = null;
  if (unknown !== undefined && unknown.as === "unknown") problem = unknown.reason;
  else if (substrate === null && reagentId === null) problem = "Type two things, like 2-bromobutane + NaCN.";
  else if (substrate === null) problem = "Add the molecule that reacts, like 2-bromobutane.";
  else if (reagentId === null) problem = subs.length > 1 ? "Two starting molecules. Put a reagent with one of them." : "Add a reagent, like NaCN or HBr.";
  else if (subs.length > 1 || reas.length > 1) problem = "One molecule and one reagent at a time, please.";
  return { tokens, substrate, reagent: reagentId, problem };
}

function mergeAcidWater(pieces: readonly string[]): string[] {
  const keys = pieces.map(normalise);
  const acid = keys.findIndex((k) => k === "h2so4" || k === "h3o+" || k === "acid");
  const water = keys.findIndex((k) => k === "h2o" || k === "o" || k === "water");
  if (acid < 0) return [...pieces];
  const out = pieces.filter((_p, i) => i !== acid && i !== water);
  out.push("H2O, H2SO4");
  return out;
}

/* ------------------------------------------------------------------ */
/* Wording (from the generated data, never from memory)                 */
/* ------------------------------------------------------------------ */

/** The stereo line under the product, in plain words. */
export function stereoLine(o: RxOutcome): string | null {
  if (o.family === "sn2" && o.inverted === true && o.centre !== undefined) {
    const after = o.centre.after[0];
    return `The nucleophile comes in from the back, so the carbon turns inside out. It was ${o.centre.before ?? "?"} and is now ${after ?? "?"}.`;
  }
  if (o.family === "sn1" && o.stereo === "racemic") {
    return `The flat cation is caught from both faces, so both hands form, 50:50.${o.centre?.before ? ` The ${o.centre.before} label is lost.` : ""}`;
  }
  switch (o.stereo) {
    case "racemic":
      return o.faceRule === "anti" ? "Anti addition puts the two Br on opposite faces. Both hands of that form, 50:50." : "A new stereocenter forms from a flat carbon, so both hands form, 50:50.";
    case "meso":
      return o.faceRule === "syn" ? "The two groups were cis on the C=C, so they stay cis on the ring. This one is meso: it is its own mirror image." : "This product is meso: it is its own mirror image.";
    case "mixture":
      return o.products.some((p) => /[/\\]/.test(p.smiles)) ? "More than one alkene forms here, cis and trans included." : "More than one product forms here.";
    case "single":
      return null;
    default:
      return null;
  }
}

/** Short name for a product chip: the substrate's name if unchanged, else the formula. */
export function pieceLabel(p: RxPiece): string {
  return rxSpecies(p.species)
    .formula.replace(/(\d)/g, (d) => "₀₁₂₃₄₅₆₇₈₉"[Number(d)]!)
    .replace(/\+$/, "⁺")
    .replace(/-$/, "⁻");
}

/** R/S on each stereocentre of a species, from RDKit's labels in the data. */
export function labelsOf(sp: RxSpecies): readonly { atom: number; label: "R" | "S" | null }[] {
  return sp.stereocenters.map((c) => ({ atom: c.atom, label: c.label }));
}

/* ------------------------------------------------------------------ */
/* The morph: where each atom starts and ends                            */
/* ------------------------------------------------------------------ */

export interface Pt {
  readonly x: number;
  readonly y: number;
}

export interface SceneAtom {
  readonly key: string;
  readonly el: string;
  readonly from: Pt | null;
  readonly to: Pt | null;
  /** Hydrogens written beside the letter, and the charge, at the start and the end. */
  readonly fromText: string | null;
  readonly toText: string | null;
  /** RDKit's R/S on this atom at the start and the end, when it is a labelled stereocentre. */
  readonly fromHand: "R" | "S" | null;
  readonly toHand: "R" | "S" | null;
}

export interface SceneBond {
  readonly a: string;
  readonly b: string;
  readonly from: { readonly order: number; readonly wedge?: "wedge" | "dash"; readonly narrow?: string } | null;
  readonly to: { readonly order: number; readonly wedge?: "wedge" | "dash"; readonly narrow?: string } | null;
}

export interface Scene {
  readonly atoms: readonly SceneAtom[];
  readonly bonds: readonly SceneBond[];
  /** Where the arrow and the plus sit at the start. */
  readonly plusAt: Pt;
}

const GAP = 1.9;

function shownPoints(sp: RxSpecies): Pt[] {
  return sp.atoms.slice(0, sp.shown).map((a) => ({ x: a.x2 ?? 0, y: a.y2 ?? 0 }));
}

function box(pts: readonly Pt[]) {
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
}

/** Text drawn on an atom: null for carbon, else the letter with its H and charge. */
export function atomText(sp: RxSpecies, i: number, lessH = 0): string | null {
  const a = sp.atoms[i]!;
  if (a.el === "C" && (a.charge ?? 0) === 0) return null;
  const h = Math.max(0, (a.h ?? 0) - lessH);
  if (sp.shown === 1 && a.el === "O" && h === 2 && (a.charge ?? 0) === 0) return "H₂O";
  const hs = h === 0 ? "" : h === 1 ? "H" : `H${"₀₁₂₃₄₅₆₇₈₉"[h]}`;
  const charge = a.charge === undefined || a.charge === 0 ? "" : a.charge > 0 ? "+" : "−";
  return `${a.el === "C" ? "C" : a.el}${hs}${charge}`;
}

/**
 * An atom's text split into the letters and the charge, so the charge can be
 * drawn small and raised beside the letters ("C−" read as a bond: "C–≡N").
 */
export function splitCharge(text: string): { readonly body: string; readonly charge: "+" | "−" | null } {
  const last = text.at(-1);
  if (text.length > 1 && (last === "+" || last === "−")) return { body: text.slice(0, -1), charge: last };
  return { body: text, charge: null };
}

/**
 * Which side of its letters a charge sits on: away from the atom's bonds, so it
 * never reads as one ("⁻C≡N", "O⁻" on an alkoxide whose carbon is to its left).
 * Screen x only; -1 is left, 1 is right. With no bonds, or bonds straight up and
 * down, it sits on the right, where a charge is usually written ("Br⁻").
 */
export function chargeSide(at: Pt, neighbours: readonly Pt[]): -1 | 1 {
  const pull = neighbours.reduce((s, q) => s + Math.sign(q.x - at.x) * (Math.abs(q.x - at.x) > 1e-6 ? 1 : 0), 0);
  return pull > 0 ? -1 : 1;
}

/** Best rotation (no reflection: a reflection would mirror the wedges) and shift of `p` onto `q`. */
export function fit2D(p: readonly Pt[], q: readonly Pt[]): (pt: Pt) => Pt {
  const n = p.length;
  if (n === 0) return (pt) => pt;
  const pc = { x: p.reduce((s, v) => s + v.x, 0) / n, y: p.reduce((s, v) => s + v.y, 0) / n };
  const qc = { x: q.reduce((s, v) => s + v.x, 0) / n, y: q.reduce((s, v) => s + v.y, 0) / n };
  let sxy = 0;
  let sxx = 0;
  for (let i = 0; i < n; i++) {
    const a = { x: p[i]!.x - pc.x, y: p[i]!.y - pc.y };
    const b = { x: q[i]!.x - qc.x, y: q[i]!.y - qc.y };
    sxy += a.x * b.y - a.y * b.x;
    sxx += a.x * b.x + a.y * b.y;
  }
  const th = n === 1 ? 0 : Math.atan2(sxy, sxx);
  const c = Math.cos(th);
  const s = Math.sin(th);
  return (pt) => {
    const x = pt.x - pc.x;
    const y = pt.y - pc.y;
    return { x: qc.x + c * x - s * y, y: qc.y + s * x + c * y };
  };
}

/**
 * The morph for one outcome: reactants side by side at the start; at the end,
 * each product turned and placed so its atoms move as little as they can from
 * where they started. Byproducts are then pushed clear of the product.
 */
export function buildScene(pair: RxPair, outcome: RxOutcome, productIndex = 0): Scene {
  const sub = rxSpecies(substrate(pair.substrate)!.species);
  const rea = rxSpecies(reagent(pair.reagent)!.species);
  const sp = shownPoints(sub);
  const rp = shownPoints(rea);
  const sb = box(sp);
  const rb = box(rp);
  const subW = sb.maxX - sb.minX;
  const shiftS = { x: -sb.minX - subW, y: -(sb.minY + sb.maxY) / 2 };
  const shiftR = { x: -rb.minX + GAP, y: -(rb.minY + rb.maxY) / 2 };
  const start = new Map<string, Pt>();
  sp.forEach((p, i) => start.set(`0:${i}`, { x: p.x + shiftS.x - GAP / 2, y: p.y + shiftS.y }));
  rp.forEach((p, i) => start.set(`1:${i}`, { x: p.x + shiftR.x - GAP / 2, y: p.y + shiftR.y }));

  const pieces: { piece: RxPiece; isProduct: boolean }[] = [
    { piece: outcome.products[productIndex] ?? outcome.products[0]!, isProduct: true },
    ...outcome.byproducts.map((piece) => ({ piece, isProduct: false })),
  ];

  // Keys for every end atom: its source, or a fresh key for a new H.
  const end = new Map<string, Pt>();
  const endText = new Map<string, string | null>();
  const endEl = new Map<string, string>();
  const endHand = new Map<string, "R" | "S" | null>();
  const endSpecies = new Map<string, { sp: RxSpecies; i: number }>();
  const endBonds: SceneBond[] = [];
  let productBox: ReturnType<typeof box> | null = null;
  let nextY = 0;

  pieces.forEach(({ piece, isProduct }, k) => {
    const sp2 = rxSpecies(piece.species);
    const keys = keysFor(sub, rea, sp2, piece, k);
    const pts = shownPoints(sp2);
    const pairs: [Pt, Pt][] = [];
    keys.forEach((key, i) => {
      const s = start.get(key);
      if (s !== undefined) pairs.push([pts[i]!, s]);
    });
    const move = fit2D(
      pairs.map((x) => x[0]),
      pairs.map((x) => x[1]),
    );
    let placed = pts.map(move);
    if (!isProduct && productBox !== null) {
      placed = besideProduct(placed, productBox, nextY);
      nextY = box(placed).minY - 1.3;
    }
    if (isProduct) {
      productBox = box(placed);
      nextY = productBox.maxY + 0.4;
    }
    keys.forEach((key, i) => {
      end.set(key, placed[i]!);
      endText.set(key, atomText(sp2, i));
      endEl.set(key, sp2.atoms[i]!.el);
      endHand.set(key, handOf(sp2, i));
      endSpecies.set(key, { sp: sp2, i });
    });
    for (const b of sp2.bonds) {
      if (b.hidden === true || b.a >= sp2.shown || b.b >= sp2.shown) continue;
      endBonds.push({ a: keys[b.a]!, b: keys[b.b]!, from: null, to: { order: b.order, ...(b.wedge ? { wedge: b.wedge, narrow: keys[b.a]! } : {}) } });
    }
  });

  const startBonds: SceneBond[] = [];
  for (const [side, mol] of [
    [0, sub],
    [1, rea],
  ] as const) {
    for (const b of mol.bonds) {
      if (b.hidden === true || b.a >= mol.shown || b.b >= mol.shown) continue;
      const a = `${side}:${b.a}`;
      const c = `${side}:${b.b}`;
      startBonds.push({ a, b: c, from: { order: b.order, ...(b.wedge ? { wedge: b.wedge, narrow: a } : {}) }, to: null });
    }
  }

  const bondKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);
  const bonds = new Map<string, SceneBond>();
  for (const b of startBonds) bonds.set(bondKey(b.a, b.b), b);
  for (const b of endBonds) {
    const k = bondKey(b.a, b.b);
    const old = bonds.get(k);
    bonds.set(k, old === undefined ? b : { ...old, to: b.to });
  }

  const atoms: SceneAtom[] = [];
  const startText = (key: string) => {
    const [side, i] = key.split(":");
    return atomText(side === "0" ? sub : rea, Number(i));
  };
  const startEl = (key: string) => {
    const [side, i] = key.split(":");
    return (side === "0" ? sub : rea).atoms[Number(i)]!.el;
  };
  for (const [key, from] of start) {
    const [side, idx] = key.split(":");
    atoms.push({
      key,
      el: startEl(key),
      from,
      to: end.get(key) ?? null,
      fromText: startText(key),
      toText: end.has(key) ? (endText.get(key) ?? null) : null,
      fromHand: handOf(side === "0" ? sub : rea, Number(idx)),
      toHand: endHand.get(key) ?? null,
    });
  }
  for (const [key, to] of end) {
    if (start.has(key)) continue;
    atoms.push({ key, el: endEl.get(key)!, from: null, to, fromText: null, toText: endText.get(key) ?? null, fromHand: null, toHand: endHand.get(key) ?? null });
  }
  // The moving H: drawn on its giver at the start and on its taker at the end,
  // so the proton travels instead of vanishing. Its giver and taker then write one H fewer.
  if (outcome.hMove !== undefined) {
    const giver = `${outcome.hMove.from[0]}:${outcome.hMove.from[1]}`;
    const taker = `${outcome.hMove.to[0]}:${outcome.hMove.to[1]}`;
    const gAt = start.get(giver);
    const tAt = end.get(taker);
    if (gAt !== undefined && tAt !== undefined) {
      const away = (key: string, at: Pt, pos: Map<string, Pt>, list: readonly SceneBond[], side: "from" | "to") => {
        const nbs = list.filter((b) => b[side] !== null && (b.a === key || b.b === key)).map((b) => pos.get(b.a === key ? b.b : b.a)).filter((q): q is Pt => q !== undefined);
        if (nbs.length === 0) return { x: at.x - 0.9, y: at.y };
        const mx = nbs.reduce((s, q) => s + q.x - at.x, 0);
        const my = nbs.reduce((s, q) => s + q.y - at.y, 0);
        const len = Math.hypot(mx, my) || 1;
        return { x: at.x - (mx / len) * 0.9, y: at.y - (my / len) * 0.9 };
      };
      const all = [...bonds.values()];
      const hFrom = away(giver, gAt, start, all, "from");
      const hTo = away(taker, tAt, end, all, "to");
      const idx = atoms.findIndex((a) => a.key === giver);
      const tdx = atoms.findIndex((a) => a.key === taker);
      atoms.push({ key: "hmove", el: "H", from: hFrom, to: hTo, fromText: "H", toText: "H", fromHand: null, toHand: null });
      bonds.set("hmove-from", { a: giver, b: "hmove", from: { order: 1 }, to: null });
      bonds.set("hmove-to", { a: "hmove", b: taker, from: null, to: { order: 1 } });
      const lessText = (key: string, side: "from" | "to") => {
        const [s0, i0] = key.split(":");
        if (s0 === "0" || s0 === "1") {
          if (side === "from") return atomText(s0 === "0" ? sub : rea, Number(i0), 1);
        }
        return null;
      };
      if (idx >= 0) atoms[idx] = { ...atoms[idx]!, fromText: lessText(giver, "from") };
      if (tdx >= 0) {
        const t = atoms[tdx]!;
        const endSp = endSpecies.get(taker);
        atoms[tdx] = { ...t, toText: endSp === undefined ? t.toText : atomText(endSp.sp, endSp.i, 1) };
      }
    }
  }
  const sRight = Math.max(...sp.map((p) => p.x + shiftS.x - GAP / 2));
  const rLeft = Math.min(...rp.map((p) => p.x + shiftR.x - GAP / 2));
  return sceneStereoRule({ atoms, bonds: [...bonds.values()], plusAt: { x: (sRight + rLeft) / 2, y: 0 } });
}

/**
 * The owner's stereocentre rule (onboarding/stereoRule.ts) applied to the
 * morph: no wedge or dash ends on a hydrogen. The generated species draw the
 * stereocentre's H on a wedge (2-bromobutane + NaCN did), so each end of the
 * morph is turned into a plain figure, put through withStereoRule, and the
 * answer copied back: the H on the wedge and its bond go, and the wedge or
 * dash moves to the heavy bond stereoRule picked, keeping the centre's hand.
 * An H dropped at only one end fades like any atom that leaves or arrives.
 */
const RULE_PX = 44; // one scene unit in the figure's pixels, so its label sizes and tolerances fit
export function sceneStereoRule(scene: Scene): Scene {
  let atoms = [...scene.atoms];
  let bonds = [...scene.bonds];
  for (const side of ["from", "to"] as const) {
    const at = new Map(atoms.flatMap((a) => (a[side] === null ? [] : [[a.key, { x: a[side]!.x * RULE_PX, y: -a[side]!.y * RULE_PX }] as const])));
    const index: number[] = [];
    const figBonds: FigureBond[] = [];
    bonds.forEach((b, i) => {
      const s = b[side];
      const A = at.get(b.a);
      const B = at.get(b.b);
      if (s === null || A === undefined || B === undefined) return;
      const [n, w] = s.wedge !== undefined && s.narrow === b.b ? [B, A] : [A, B];
      // An aromatic bond counts as more than single, so stereoRule never turns it into a wedge.
      const order = s.order === 1 ? 1 : s.order === 3 ? 3 : 2;
      figBonds.push({ x1: n.x, y1: n.y, x2: w.x, y2: w.y, order, ...(s.wedge !== undefined ? { stereo: s.wedge === "dash" ? "hash" : "wedge" } : {}) });
      index.push(i);
    });
    if (!figBonds.some((fb) => fb.stereo !== undefined)) continue;
    // stereoRule finds an H by its letter just past a bond's wide end, drawn at the default size.
    const labels: FigureLabel[] = atoms.flatMap((a) => (a.el === "H" && at.has(a.key) ? [{ x: at.get(a.key)!.x, y: at.get(a.key)!.y + 15 * 0.35, t: "H" }] : []));
    const figure: Figure = { bonds: figBonds, labels };
    const ruled = withStereoRule(figure);
    if (ruled === figure) continue;
    const spot = (x: number, y: number) => `${x.toFixed(1)},${y.toFixed(1)}`;
    const keyAt = new Map([...at].map(([k, q]) => [spot(q.x, q.y), k]));
    const out = new Map((ruled.bonds ?? []).map((fb) => [[spot(fb.x1, fb.y1), spot(fb.x2, fb.y2)].sort().join("|"), fb]));
    const gone = new Set<string>();
    figBonds.forEach((fb, j) => {
      const i = index[j]!;
      const b = bonds[i]!;
      const now = out.get([spot(fb.x1, fb.y1), spot(fb.x2, fb.y2)].sort().join("|"));
      if (now === undefined) {
        // The bond to the H on the wedge: it and the H leave this end of the morph.
        bonds[i] = { ...b, [side]: null };
        for (const k of [b.a, b.b]) if (atoms.find((a) => a.key === k)?.el === "H") gone.add(k);
        return;
      }
      if (now.stereo === fb.stereo && now.x1 === fb.x1 && now.y1 === fb.y1) return;
      const narrow = keyAt.get(spot(now.x1, now.y1));
      const { wedge: _w, narrow: _n, ...plain } = b[side]!;
      bonds[i] = { ...b, [side]: now.stereo === undefined || narrow === undefined ? plain : { ...plain, wedge: now.stereo === "hash" ? "dash" : "wedge", narrow } };
    });
    atoms = atoms.map((a) => (gone.has(a.key) ? { ...a, [side]: null } : a));
  }
  atoms = atoms.filter((a) => a.from !== null || a.to !== null);
  bonds = bonds.filter((b) => b.from !== null || b.to !== null);
  return { ...scene, atoms, bonds };
}

function handOf(sp: RxSpecies, i: number): "R" | "S" | null {
  return sp.stereocenters.find((c) => c.atom === i)?.label ?? null;
}

/** Each shown atom's key: heavy atoms by their source; a shown H by the H its carbon carried at the start, else new. */
function keysFor(sub: RxSpecies, rea: RxSpecies, sp: RxSpecies, piece: RxPiece, k: number): string[] {
  const heavy = piece.source.length;
  const keys: string[] = [];
  for (let i = 0; i < sp.shown; i++) {
    if (i < heavy) {
      const src = piece.source[i];
      keys.push(src === null || src === undefined ? `p${k}:${i}` : `${src[0]}:${src[1]}`);
      continue;
    }
    // A drawn H (on a stereocentre): reuse the start's drawn H on the same carbon, if there was one.
    const bond = sp.bonds.find((b) => (b.a === i && b.b < heavy) || (b.b === i && b.a < heavy));
    const carbon = bond === undefined ? -1 : bond.a === i ? bond.b : bond.a;
    const src = carbon >= 0 ? piece.source[carbon] : null;
    let key = `p${k}:${i}`;
    if (src !== null && src !== undefined) {
      const mol = src[0] === 0 ? sub : rea;
      const h = mol.bonds.find((b) => (b.a === src[1] && mol.atoms[b.b]!.el === "H" && b.b < mol.shown) || (b.b === src[1] && mol.atoms[b.a]!.el === "H" && b.a < mol.shown));
      if (h !== undefined) key = `${src[0]}:${h.a === src[1] ? h.b : h.a}`;
    }
    keys.push(key);
  }
  return keys;
}

/** Byproducts stand in a column just right of the product, top down from `top`, so they never sit on it or on each other. */
function besideProduct(pts: readonly Pt[], pb: { minX: number; maxX: number; minY: number; maxY: number }, top: number): Pt[] {
  const b = box(pts);
  const dx = pb.maxX + 1.6 - b.minX;
  const dy = top - b.maxY;
  return pts.map((p) => ({ x: p.x + dx, y: p.y + dy }));
}

/** Ease in and out, for the morph. */
export function ease(t: number): number {
  const k = Math.max(0, Math.min(1, t));
  return k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2;
}

/** An atom's place and opacity at time t (0 start, 1 end). Atoms that leave fade early; new ones fade in late. */
export function atomAt(a: SceneAtom, t: number): { readonly p: Pt; readonly o: number } {
  const e = ease(t);
  if (a.from !== null && a.to !== null) return { p: { x: a.from.x + (a.to.x - a.from.x) * e, y: a.from.y + (a.to.y - a.from.y) * e }, o: 1 };
  if (a.from !== null) return { p: a.from, o: Math.max(0, 1 - t * 2) };
  return { p: a.to!, o: Math.max(0, t * 2 - 1) };
}

/** A bond's state at time t: kept bonds switch order and wedge halfway; broken fade in the first half, formed in the second. */
export function bondAt(b: SceneBond, t: number): { readonly order: number; readonly wedge?: "wedge" | "dash"; readonly narrow?: string; readonly o: number } | null {
  if (b.from !== null && b.to !== null) {
    const s = t < 0.5 ? b.from : b.to;
    return { ...s, o: 1 };
  }
  if (b.from !== null) {
    const o = Math.max(0, 1 - t * 2.2);
    return o <= 0 ? null : { ...b.from, o };
  }
  const o = Math.max(0, t * 2.2 - 1.2);
  return o <= 0 ? null : { ...b.to!, o };
}

/* ------------------------------------------------------------------ */
/* "Draw the product": grade a drawing's InChI                          */
/* ------------------------------------------------------------------ */

export type { DrawVerdict, InchiKey } from "./gradeInchi";
export { gradeInchi } from "./gradeInchi";

/**
 * Compare a drawn product (standard InChI from the drawing board) with the
 * outcome's products. Racemic sets accept either hand; a flat drawing is
 * "right atoms, now show the stereo" when the product has a set hand.
 */
export function gradeDrawing(inchi: string, pair: RxPair): DrawVerdict {
  const main = pair.outcomes.find((o) => o.main) ?? pair.outcomes[0]!;
  const minor = pair.outcomes.filter((o) => o !== main).flatMap((o) => o.products.map((p) => rxSpecies(p.species)));
  return gradeInchi(inchi, {
    products: main.products.map((p) => rxSpecies(p.species)),
    minor,
    needsHand: main.stereo === "single" || main.stereo === "meso" || main.faceRule !== undefined,
    anyStereo: main.stereo === "mixture",
  });
}

export { DRAW_WORDS } from "./gradeInchi";
