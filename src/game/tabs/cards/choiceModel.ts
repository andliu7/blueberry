/**
 * The options a "choose" question offers, for Learn's Choose rung and for
 * Test (ui round 2 Dec 2026, after gauntlet 3's judges). Pure: no React, no
 * storage, no clock.
 *
 * THREE RULES THE JUDGES ASKED FOR.
 *
 *   1. A STRUCTURE IS CHOSEN FROM DRAWINGS. When a card's answer is a
 *      molecule, every option is a drawing:
 *        - a registry reaction card with an RDKit distractor set (predict.ts)
 *          draws that set;
 *        - any other registry reaction card draws other registry reactions'
 *          products, the deck's own reactions first;
 *        - a premade section card (`secfig:` tag) draws other section cards'
 *          products with the guide's own RDKit drawing.
 *      A structure card with no drawn options gets no Choose rung at all
 *      (null). It never falls back to a list of names.
 *
 *   2. THE STARTING MATERIAL IS NEVER AN OPTION. An option whose structure is
 *      one of the card's own reactants is dropped (canonical SMILES from the
 *      generator, compared as strings), and so is an option whose words are
 *      the card's own start. "Sigma complex" is the answer to one Unit 3 card
 *      and the start of the next; on the second it used to be offered.
 *
 *   3. EVERY WRONG OPTION CARRIES ITS WHY, one line from data the app already
 *      has: the distractor's RDKit caption ("One oxidation too far"), the
 *      other reaction's registry name, or the other card's own question.
 *      Nothing here recalls chemistry.
 */
import { seededShuffle } from "@/lib/helpers";
import type { StagedReaction } from "../../../data/reactions";
import { PREDICT_ANSWERS, PREDICT_DISTRACTORS, type PredictAnswer, type PredictDistractor } from "../../cards/predictDistractors.generated";
import { sectionFigureOf } from "../../cards/sections/sectionRoute";
import type { Card } from "../../cards/types";
import { predictionChoices, PREDICT_OPTIONS } from "../../cards/ui/predict";
import { answerFor, isReversed, type AnswerWith } from "./learnModel";
import { textChoices } from "./studyModel";

export interface ChoiceOption {
  readonly key: string;
  /** Shown under a drawing only after the pick; the whole option for text. */
  readonly label: string;
  readonly correct: boolean;
  /** One line on what this wrong option is. Null on the answer. */
  readonly why: string | null;
  readonly light?: string;
  readonly dark?: string;
  /** A section card whose product row (SectionFigure, back side) is this option's drawing. */
  readonly figureCard?: Card;
}

export type ChoiceKind = "drawn" | "figure" | "text";

export interface ChoiceSet {
  readonly kind: ChoiceKind;
  readonly options: readonly ChoiceOption[];
}

/** A premade section card's structures, canonical RDKit SMILES from its seed. */
export interface SectionSmiles {
  readonly reactants: readonly string[];
  readonly products: readonly string[];
}

export interface ChoiceContext {
  readonly reactions: readonly StagedReaction[];
  readonly distractors?: Readonly<Record<string, readonly PredictDistractor[]>>;
  readonly answers?: Readonly<Record<string, PredictAnswer>>;
  /** Section cards' SMILES by card id. Absent until loaded: a section structure card then has no options yet. */
  readonly sectionSmiles?: ReadonlyMap<string, SectionSmiles>;
}

/** How many wrong drawings sit beside the answer: the predict step's count, which fits a 390px row. */
const WRONG_DRAWN = PREDICT_OPTIONS - 1;

function hash(text: string): number {
  let value = 0;
  for (let i = 0; i < text.length; i += 1) value = (value * 31 + text.charCodeAt(i)) | 0;
  return Math.abs(value);
}

function normalise(text: string): string {
  return text.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]/g, "");
}

/** The registry row a reaction card was built from, or null. */
export function registryRowOf(card: Card, reactions: readonly StagedReaction[]): StagedReaction | null {
  if (card.source.kind !== "reaction") return null;
  const id = card.source.reactionId;
  return reactions.find((reaction) => reaction.id === id) ?? null;
}

/** True when the card's answer is a molecule the app can draw. */
export function isStructureCard(card: Card, reactions: readonly StagedReaction[]): boolean {
  const row = registryRowOf(card, reactions);
  if (row !== null) return row.art.product_light !== undefined || row.art.product_dark !== undefined;
  return sectionFigureOf(card) !== null;
}

/** "Benzene, with Br₂, FeBr₃: what forms?" gives "Benzene, with Br₂, FeBr₃". */
export function questionStem(front: string): string {
  return front.replace(/\s*:\s*what forms\?\s*$/i, "").trim();
}

/** A question cut to at most `words` words, for a one-line why. */
function shortQuestion(text: string, words = 12): string {
  const parts = text.trim().split(/\s+/);
  return parts.length <= words ? parts.join(" ") : `${parts.slice(0, words).join(" ")}...`;
}

const LOWER_LEAD = new Set(["What", "The", "One", "An", "A"]);

/** A distractor's RDKit caption as a sentence: "One oxidation too far" gives "That is one oxidation too far." */
export function captionLine(caption: string): string {
  const text = caption.trim().replace(/[.]$/, "");
  const [lead = "", ...rest] = text.split(" ");
  const head = LOWER_LEAD.has(lead) ? lead.toLowerCase() : lead;
  return `That is ${[head, ...rest].join(" ")}.`;
}

function carbons(formula: string): number {
  const match = /C(\d*)(?![a-z])/.exec(formula);
  return match === null ? 0 : match[1] === "" ? 1 : Number(match[1]);
}

/* ------------------------------------------------------------------ */
/* Registry reaction cards                                              */
/* ------------------------------------------------------------------ */

function reactionChoices(card: Card, row: StagedReaction, deck: readonly Card[], instance: string, ctx: ChoiceContext): ChoiceSet | null {
  const own = new Set([row.product, ...row.reactants]);
  const distractors = ctx.distractors ?? PREDICT_DISTRACTORS;
  const answers = ctx.answers ?? PREDICT_ANSWERS;

  // 1. The RDKit distractor set, with any starting material taken out.
  const kept = (distractors[row.id] ?? []).filter((d) => !own.has(d.smiles));
  const predicted = predictionChoices(card, ctx.reactions, { ...distractors, [row.id]: kept }, answers, instance);
  if (predicted !== null) {
    return {
      kind: "drawn",
      options: predicted.map((option) => ({
        key: option.key,
        label: option.label,
        correct: option.correct,
        why: option.correct ? null : captionLine(option.label),
        ...(option.light === undefined ? {} : { light: option.light }),
        ...(option.dark === undefined ? {} : { dark: option.dark }),
      })),
    };
  }

  // 2. Other registry reactions' products, drawn: the deck's reactions first,
  //    then the same family, then the rest, nearest carbon count first.
  const answerLight = row.art.product_light;
  const answerDark = row.art.product_dark;
  if (answerLight === undefined && answerDark === undefined) return null;
  const inDeck = new Set(deck.map((other) => (other.source.kind === "reaction" ? other.source.reactionId : "")));
  const seen = new Set<string>();
  const pool = ctx.reactions
    .filter((other) => other.id !== row.id && (other.art.product_light !== undefined || other.art.product_dark !== undefined))
    .filter((other) => !own.has(other.product) && normalise(other.product_label) !== normalise(row.product_label))
    .filter((other) => (seen.has(other.product) ? false : (seen.add(other.product), true)))
    .map((other) => ({
      other,
      tier: inDeck.has(other.id) ? 0 : other.family === row.family ? 1 : 2,
      gap: Math.abs(carbons(other.product_formula) - carbons(row.product_formula)),
    }))
    .sort((a, b) => a.tier - b.tier || a.gap - b.gap || a.other.id.localeCompare(b.other.id));
  if (pool.length === 0) return null;
  const seed = hash(`${card.id}#${instance}`);
  const wrong = seededShuffle(pool.slice(0, WRONG_DRAWN * 3), seed).slice(0, WRONG_DRAWN);
  const options: ChoiceOption[] = [
    {
      key: row.id,
      label: row.product_label,
      correct: true,
      why: null,
      ...(answerLight === undefined ? {} : { light: answerLight }),
      ...(answerDark === undefined ? {} : { dark: answerDark }),
    },
    ...wrong.map(({ other }) => ({
      key: other.id,
      label: other.product_label,
      correct: false,
      why: `That is what ${other.name} makes.`,
      ...(other.art.product_light === undefined ? {} : { light: other.art.product_light }),
      ...(other.art.product_dark === undefined ? {} : { dark: other.art.product_dark }),
    })),
  ];
  return { kind: "drawn", options: seededShuffle(options, seed + 7) };
}

/* ------------------------------------------------------------------ */
/* Premade section cards                                                */
/* ------------------------------------------------------------------ */

function sectionChoices(card: Card, deck: readonly Card[], instance: string, smiles: ReadonlyMap<string, SectionSmiles>): ChoiceSet | null {
  const mine = smiles.get(card.id);
  if (mine === undefined || mine.products.length === 0) return null;
  const banned = new Set([...mine.products, ...mine.reactants]);
  const key = (list: readonly string[]) => [...list].sort().join(".");
  const seen = new Set([key(mine.products)]);
  const pool: Card[] = [];
  for (const other of deck) {
    if (other.id === card.id || sectionFigureOf(other) === null) continue;
    const theirs = smiles.get(other.id);
    if (theirs === undefined || theirs.products.length === 0) continue;
    if (theirs.products.some((s) => banned.has(s))) continue;
    // The next step of the same chain ("Sigma complex, with −H⁺" gives
    // bromobenzene) is what the card's own reagents end up making, so a student
    // who picks it is not wrong. It is never offered as a wrong option.
    if (theirs.reactants.some((s) => mine.products.includes(s))) continue;
    if (normalise(other.back) === normalise(card.back)) continue;
    const k = key(theirs.products);
    if (seen.has(k)) continue;
    seen.add(k);
    pool.push(other);
  }
  if (pool.length === 0) return null;
  const seed = hash(`${card.id}#${instance}`);
  const wrong = seededShuffle(pool, seed).slice(0, WRONG_DRAWN);
  const options: ChoiceOption[] = [
    { key: card.id, label: card.back, correct: true, why: null, figureCard: card },
    ...wrong.map((other) => ({
      key: other.id,
      label: other.back,
      correct: false,
      why: `That forms from ${shortQuestion(questionStem(other.front))}.`,
      figureCard: other,
    })),
  ];
  return { kind: "figure", options: seededShuffle(options, seed + 7) };
}

/* ------------------------------------------------------------------ */
/* Everything else: words                                               */
/* ------------------------------------------------------------------ */

/** The words that name a card's own start, which no option may be. */
function startWords(card: Card): readonly string[] {
  const out: string[] = [];
  if (card.reaction !== undefined) out.push(card.reaction.reactants, ...card.reaction.reactants.split(/\s*\+\s*/));
  if (card.sides !== undefined) out.push(card.sides.setup);
  return out.filter((text) => normalise(text).length > 0);
}

function wordChoices(card: Card, deck: readonly Card[], answerWith: AnswerWith, instance: string, reactions: readonly StagedReaction[]): ChoiceSet | null {
  const reversed = isReversed(card, answerWith);
  // A word question draws its wrong answers from word cards: a product name
  // beside three definitions is picked by elimination.
  const structure = isStructureCard(card, reactions);
  const pool = deck.filter((other) => other.id === card.id || isStructureCard(other, reactions) === structure);
  const text = textChoices(card, pool, hash(`${card.id}#${instance}`), answerFor(answerWith), startWords(card));
  if (text === null) return null;
  const byId = new Map(deck.map((other) => [other.id, other]));
  return {
    kind: "text",
    options: text.map((option) => {
      const other = byId.get(option.key);
      const asked = other === undefined ? "" : reversed ? other.back : questionStem(other.front);
      return {
        key: option.key,
        label: option.label,
        correct: option.correct,
        why: option.correct ? null : asked.length === 0 ? "That is another card's answer." : `That answers another card: ${shortQuestion(asked)}`,
      };
    }),
  };
}

/**
 * The options for one card, answer included, in display order, or null when
 * the card cannot be asked as a choice honestly.
 */
export function choicesFor(card: Card, deck: readonly Card[], answerWith: AnswerWith, instance: string, ctx: ChoiceContext): ChoiceSet | null {
  if (!isReversed(card, answerWith)) {
    const row = registryRowOf(card, ctx.reactions);
    if (row !== null && isStructureCard(card, ctx.reactions)) return reactionChoices(card, row, deck, instance, ctx);
    if (sectionFigureOf(card) !== null) return ctx.sectionSmiles === undefined ? null : sectionChoices(card, deck, instance, ctx.sectionSmiles);
  }
  return wordChoices(card, deck, answerWith, instance, ctx.reactions);
}

/** True when some card in the list needs section SMILES before its options can be built. */
export function needsSectionSmiles(cards: readonly Card[]): boolean {
  return cards.some((card) => sectionFigureOf(card) !== null);
}

/**
 * The one line under "Not quite." after a miss on Flashcard or Write, from the
 * card's own data: a registry reaction card names its reaction, a section card
 * gives the first sentence of its authored why. Null when the card has nothing
 * that explains the answer.
 */
export function missReason(card: Card, reversed: boolean): string | null {
  if (reversed) return null;
  const name = card.reaction?.name;
  if (name !== undefined && name.trim().length > 0) return `These reagents run ${name.trim()}.`;
  const why = card.why.trim();
  // A reaction card's why is its conditions list, which the face already shows.
  if (why.length === 0 || why.startsWith("Conditions:")) return null;
  if (normalise(why) === normalise(card.back)) return null;
  const first = /^.*?[.!?](?=\s|$)/.exec(why)?.[0] ?? why;
  const sentence = first.split(/\s+/).length > 20 ? `${first.split(/\s+/).slice(0, 20).join(" ")}...` : first;
  return /[.!?]$|\.\.\.$/.test(sentence) ? sentence : `${sentence}.`;
}
