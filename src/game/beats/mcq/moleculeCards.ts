/**
 * WHICH ANSWERS ARE DRAWN AS CARDS (owner, 25 Dec 2026).
 *
 * "Some of these reactions should be select between the two of them, not
 * choices in words. Each molecule gets a card and you get to select." So a
 * question that asks WHICH MOLECULE draws each molecule on a square card, and
 * the card is the answer. Both screens that draw options read this file: the
 * question screen (McqBeatView.tsx) and the opening guess, starter and
 * mistakes list (primerParts.tsx GuessOptions).
 *
 * Two sources, in this order:
 *
 *   1. mcqOptionTiles (mcqFigures.ts), the drawn option sets the content
 *      already carries. Nothing about those questions is decided here.
 *   2. MOLECULE_CARDS below, for questions whose answers were words although
 *      the molecules are drawn somewhere in the content already.
 *
 * NO STRUCTURE IS WRITTEN HERE. A row only points at a drawing that exists: a
 * side of the question's own pair, or a named drawing on another question.
 * test/moleculeCards.test.ts checks that every pointer lands and that no two
 * cards of a question are one drawing; which molecule each one is was checked
 * by eye when the row was added. A question whose molecules are drawn nowhere stays in words.
 *
 * An answer that is not a molecule ("They tie") keeps its words, as a full
 * width row under the cards.
 */
import { mcqOptionTiles, mcqVisualFor, type NamedFigure } from "./mcqFigures";
import { draftFigures } from "./draftFigures";
import { WHY_PAIRED, WHY_RULE, sayWhyTarget } from "../sayWhy";
import { inkBox, sharedFitBoxes, type FigureBox } from "../../onboarding/figures";

/**
 * Where a card's drawing comes from. "a" and "b" are the two sides of the
 * question's own pair. A two-part entry is another question's drawing: its id,
 * then a side of its pair ("a", "b"), a side of its scheme ("left", "right"),
 * its one structure ("main"), or one of its drawn options ("#" and the option id).
 */
export type CardSource = "a" | "b" | readonly [beatId: string, spot: string];

/** Question id, then option id, then where the drawing comes from. */
export const MOLECULE_CARDS: Readonly<Record<string, Readonly<Record<string, CardSource>>>> = Object.freeze({
  /* The question compares two molecules it already draws. */
  "mcq-phenol-meet": { phenol: "a", cyclohexanol: "b" },
  "mcq-pka-between": { between: "a", single: "b" },
  "u0-acid-stronger": { acetic_acid: "a", ethanol: "b" },
  "u0-pv-u11": { phenoxide: "a", cyclohexoxide: "b" },
  "u0-pv-u14": { glycine: "a", alanine: "b" },
  "u0-prime-ch4": { hcl: "a", water: "b" },
  "u1-cat-major": { sec: "a", pri: "b" },
  "u1-cat-allyl-vs-2": { crotyl: "a", ipr: "b" },
  "u1-cat-3allyl-vs-3": { allyl: "a", tbu: "b" },
  "u1-cat-tbu-vs-allyl": { tbu: "a", allyl: "b" },
  "u1-ani-flip": { tbu: "a", me: "b" },
  "u1-ani-major": { sec: "a", pri: "b" },
  "u1-ani-sp2-sp3": { vinyl: "a", ethyl: "b" },
  "u1-ani-allyl-vs-methyl": { me: "a", allyl: "b" },
  "u1-rad-major": { sec: "a", pri: "b" },
  "u1-rad-benzyl-vs-3": { tbu: "a", benzyl: "b" },
  "u1-qa-prenyl-cation": { pri: "a", ter: "b" },
  "u1-qa-prenyl-anion": { ter: "a", pri: "b" },
  "u1-qa-middle-methyl": { crotyl: "a", methallyl: "b" },
  "u1-qb-space-cations": { c1: "a", c4: "b" },
  "u2-het-meet-contrast": { pyridine: "a", pyrrole: "b" },
  "u2-qa-space-u1-anion": { ene: "a", ane: "b" },
  "u2t-keq-meet-weaker": { a: "a", b: "b" },
  "u2t-keq-recall-stable": { ac: "a", et: "b" },
  "u2t-res-lengths-cot": { benz: "a", cot: "b" },
  "u2-ewg-worked": { bza: "a", dma: "b" },
  "u2-ewg-acyl": { tol: "a", acp: "b" },
  "u2t-ewg-eas": { a: "a", b: "b" },
  "u2-phen-worked": { m: "a", p: "b" },
  "u2-phen-meet-why": { ph: "a", chx: "b" },
  "u2-phen-cresol": { ph: "a", cre: "b" },
  "u2-phen-ald-para": { ph: "a", hb: "b" },
  "u2t-ewg-nitrophenol": { m: "a", p: "b" },
  "u3-aren-which": { sub: "a", add: "b" },
  "u3-act-pair": { dma: "a", bn: "b" },
  "u4-act-meet": { no2: "a", ch3: "b" },
  "u4-lg-pair": { f: "a", i: "b" },
  "u5-qc-halohydrin": { trans: "a", cis: "b" },
  "u8-qa-tet-why": { est: "a", ket: "b" },
  "u9-pka-ester": { ketone: "a", ester: "b" },
  "u9-fe-circle": { bz: "a", ph: "b" },
  "u9-qd-space-aldol": { ester: "a", ald: "b" },

  /* Three molecules: the question draws two and the third is drawn elsewhere. */
  "u2-ind-worked": { three: "a", two: "b", none: ["u5-ox-jones", "#acid"] },
  "u2t-ind-recall-hyb": { yne: "a", ane: "b", ene: ["u0-pv-u1", "b"] },
  "u2-phen-ome-meta": { m: "a", p: "b", ph: ["mcq-phenol-meet", "a"] },
  "u2-qc-space-pyr": { m3: "a", m4: "b", py: ["u10-qa-space-u2-het", "a"] },

  /* The answers are named molecules, each drawn on another question. */
  "mcq-nitro-meet": { phenol: ["mcq-phenol-meet", "a"], aniline: ["mcq-nitro-ring-effect", "right"], acid: ["u10-hr-meet", "#acid"] },
  "mcq-phenol-substituted": {
    "para-nitro": ["u2t-ewg-nitrophenol", "b"],
    "meta-nitro": ["u2t-ewg-nitrophenol", "a"],
    "para-methyl": ["u2-phen-cresol", "b"],
    plain: ["u2-phen-cresol", "a"],
  },
  "u10-qa-keq": { ethanol: ["u2-qa-keq-side", "a"], acetic: ["u2-ind-slip-bond", "a"] },
  "u2e-bd-which": { a: ["u1-12v14-pick-14", "#p12"], b: ["u1-12v14-pick-14", "#p14"] },
  "u7-can-crossed": { alc: ["u10-ra-nh3", "#alcohol"], ate: ["u2-keq-why-equal", "b"], same: ["u10-nr-meet", "#ald"] },
  "u7-imn-water": { oh: ["u0-bond-fc-oh", "main"], water: ["u0-bond-lp-water", "main"], nh3: ["u0-bond-lp-nh3", "main"] },
  "u8-hun-retro": { but: ["u5-ox-jones", "#acid"], hex: ["u8-qb-space-u5-socl2", "#acid"], pent: ["u10-hr-pent", "#acid"] },
  "u8-wei-choose": { c: ["u8-lad-bottom", "#cl"], w: ["u8-wei-meet", "#w"], e: ["u3-qb-fc-fails", "#mb"] },
  "u9-ald-which": { pe: ["u5-ap-ccl4", "#ald"], bu: ["u5-ox-jones", "#ald"], pr: ["u10-ra-retro", "#propanal"] },
  "u9-cl-which": { but: ["u8-tre-propyl", "#ep"], mep: ["u6-iso-ester", "#mp"], prop: ["u7-bv-sym", "#p"], ac: ["u6-ir-acid", "#ester"] },
  "u9-aa-iso": { tbu: ["u10-gb-halide", "#t"], ipr: ["u9-ha-meet", "#alc"], bu: ["u10-gb-halide", "#p"], iso: ["u8-syn-order", "a"] },
});

/** The drawing a source points at, or null when it points at nothing. */
export function cardFigure(beatId: string, source: CardSource): NamedFigure | null {
  const [from, spot]: readonly [string, string] = typeof source === "string" ? [beatId, source] : source;
  if (spot.startsWith("#")) {
    const option = spot.slice(1);
    return mcqOptionTiles(from, [option])?.[option] ?? null;
  }
  const visual = mcqVisualFor(from);
  if (visual === null) return null;
  if (visual.kind === "pair") return spot === "a" ? visual.a : spot === "b" ? visual.b : null;
  if (visual.kind === "structure") return spot === "main" ? visual : null;
  const { left, leftName, right, rightName } = visual.scheme;
  if (spot === "left") return leftName === undefined ? { figure: left } : { figure: left, name: leftName };
  if (spot === "right" && right !== undefined) return rightName === undefined ? { figure: right } : { figure: right, name: rightName };
  return null;
}

/** How a question's answers are drawn. */
export interface OptionCards {
  /** The drawn answers by option id. An option missing here is words, and goes under the cards. */
  readonly cards: Readonly<Record<string, NamedFigure>>;
  readonly boxes: Readonly<Record<string, FigureBox>>;
  /**
   * Whether each molecule's name may sit under its card before the answer.
   * True only where the question itself already names what it compares, so the
   * name gives nothing away; every other card shows a letter until then.
   */
  readonly named: boolean;
  /** The cards show both molecules of the question's own picture, so the picture above them is left out. */
  readonly replacesVisual: boolean;
}

/**
 * A three-carbon ion zoomed to fill a big card is drawn in bars rather than
 * lines, so no card zooms in past this many drawing units across.
 */
const MIN_BOX = 66;
/** The least height a card shows, so a small molecule on a wide card is not zoomed into bars either. */
const MIN_BOX_H = 46;
/** The space kept around the drawing. */
const INK_PAD = 4;

function roomy(box: FigureBox): FigureBox {
  const grow = MIN_BOX / Math.max(box.w, box.h);
  if (grow <= 1) return box;
  const w = box.w * grow;
  const h = box.h * grow;
  return { x: box.x - (w - box.w) / 2, y: box.y - (h - box.h) / 2, w, h };
}

/**
 * The box each card draws its molecule in: zoomed to the ink, and one scale for
 * the whole set, so a bond is the same length on every card of a question.
 */
function boxesOf(cards: Readonly<Record<string, NamedFigure>>): Readonly<Record<string, FigureBox>> {
  const ids = Object.keys(cards);
  const figures = ids.map((id) => cards[id]!.figure);
  const boxes = sharedFitBoxes(figures);
  // Two molecules side by side are wide and short. Without the empty space above and below them, they fill a wide
  // phone card instead of shrinking to fit its height. Every card still gets the same height, so one scale.
  const tallest = Math.max(MIN_BOX_H, ...figures.map((figure) => inkBox(figure, INK_PAD).h));
  return Object.fromEntries(
    ids.map((id, index) => {
      const box = roomy(boxes[index]!);
      const h = Math.min(box.h, tallest);
      return [id, { ...box, y: box.y + (box.h - h) / 2, h }];
    }),
  );
}

/**
 * The words under a card. A pair that calls its molecules plain "A" and "B"
 * has no name to give, so its cards are lettered in the order they are shown,
 * like every other card, and take the answer's words afterwards.
 */
export function cardCaption(card: NamedFigure, text: string, index: number, showName: boolean): string {
  const name = card.name !== undefined && card.name.length > 1 ? card.name : null;
  return showName ? (name ?? text) : String.fromCharCode(65 + index);
}

/**
 * PICK BOTH WHEN THEY ARE EQUAL (owner, 25 Dec 2026). When a question draws
 * exactly two molecules and its one answer in words says they are the same
 * ("They tie", "Both of them"), the student picks both cards instead of
 * reading a third option. This returns that word option's id, or null when the
 * question is not of that shape ("Neither" stays a row of its own).
 */
export function bothOptionId(options: readonly { readonly id: string; readonly text: string }[], drawn: OptionCards | null): string | null {
  if (drawn === null) return null;
  const words = options.filter((option) => drawn.cards[option.id] === undefined);
  if (words.length !== 1 || options.length !== 3) return null;
  return /^(neither|none)\b/i.test(words[0]!.text) ? null : words[0]!.id;
}

/** Whether a card shows as picked: it is the pick, or the pick is "both". */
export function cardPicked(cardId: string, selectedId: string | null, both: string | null): boolean {
  return selectedId === cardId || (both !== null && selectedId === both);
}

/**
 * The answer after a tap on one of the two cards. Each card switches on and
 * off by itself: both on is the "both" answer, both off is no answer (null).
 */
export function afterCardTap(tapped: string, selectedId: string | null, both: string, cards: readonly string[]): string | null {
  const on = cards.filter((id) => (id === tapped) !== cardPicked(id, selectedId, both));
  return on.length === 0 ? null : on.length === 1 ? on[0]! : both;
}

/** Said under a question whose two cards can both be picked. */
export const PICK_BOTH_LINE = "Pick both if they are equal.";

/** The answer cards for a question, or null when its answers are words. */
export function mcqOptionCards(beatId: string, optionIds: readonly string[]): OptionCards | null {
  const tiles = mcqOptionTiles(beatId, optionIds);
  if (tiles !== null) {
    const cards = Object.fromEntries(optionIds.map((id) => [id, tiles[id]!]));
    return { cards, boxes: boxesOf(cards), named: false, replacesVisual: false };
  }
  // A say-why step's rule version asks for a reason, so its answers stay words; its paired version is a real question.
  if (beatId.startsWith(WHY_RULE)) return null;
  const id = beatId.startsWith(WHY_PAIRED) ? sayWhyTarget(beatId) : beatId;
  const sources: Readonly<Record<string, CardSource>> | undefined = MOLECULE_CARDS[id] ?? draftFigures().cards[id];
  if (sources === undefined) return null;
  const cards: Record<string, NamedFigure> = {};
  for (const [optionId, source] of Object.entries(sources)) {
    const figure = cardFigure(id, source);
    // The recap shows only the answers it is talking about, so a missing option is skipped.
    if (!optionIds.includes(optionId)) continue;
    // One missing drawing and the whole question goes back to words: half a comparison is not one.
    if (figure === null) return null;
    cards[optionId] = figure;
  }
  const own = Object.values(sources).filter((source) => typeof source === "string").length === 2;
  const whole = Object.keys(cards).length === Object.keys(sources).length;
  const named = own && Object.values(cards).every((card) => (card.name ?? "").length > 1);
  return { cards, boxes: boxesOf(cards), named, replacesVisual: own && whole };
}
