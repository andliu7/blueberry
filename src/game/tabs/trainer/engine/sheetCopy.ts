/**
 * What the answer sheet says, for every outcome the trainer can return.
 *
 * ONE SHAPE FOR EVERY OUTCOME. The sheet shows one line, the headline, and
 * holds the rest in layers the student opens one tap at a time: the rule
 * behind the verdict, then where to look. A correct answer holds its
 * explanation behind a quiet "Why?", offered and never forced. Everything the
 * sheet can say is decided here, as data, so FeedbackSheet.tsx only draws.
 *
 * WHERE THE WORDS COME FROM, in the order they are tried:
 *   1. An authored distractor (../distractors.ts) for the exact arrow the
 *      grader flagged. An instructor wrote it for that mistake on that step.
 *   2. For an illegal arrow, the copy for the legality RULE that fired. One
 *      cause in chem-core covers several gestures (a site with no electrons
 *      and a pair already spent both read arrow_source_has_no_electrons), so
 *      the sheet speaks to the gesture. Where the shared registry copy already
 *      describes the gesture, it is used as written.
 *   3. For the outcomes with no cause of their own (every push legal but a
 *      different change, or pushes still missing), copy written for the
 *      trainer, because the shared success causes also serve the lesson beats
 *      and talk about a target structure the trainer never shows.
 *
 * VOICE, per CLAUDE-blueberry-game.md and MASCOT.md: a coach on the student's
 * side, disappointed with them at the problem and never in them. No scolding,
 * no rhetorical questions, no em dashes. Headlines stay short enough to hold
 * one line on a 390 px phone; sheetCopy.test.ts pins the length.
 */

import { causeCopyEntry } from "@blueberry/feedback";
import type { ArrowLegalityRuleId, ElectronFlowArrow, MechanismState, MechanismStep } from "@blueberry/chem-core";
import type { DrawVerdict } from "../grade";
import type { TrainerDistractor } from "../distractors";
import type { BranchVerdict } from "./forkModel";
import type { StrayFact } from "./strayFact";

/** The sheet's colour family. No red anywhere: a miss is neutral, a near miss is the amber family. */
export type SheetTone = "good" | "wrong" | "nearMiss" | "partial";

/** One layer the student opens. `label` is the button that opens it. */
export interface SheetLayer {
  readonly label: string;
  readonly text: string;
}

export interface SheetContent {
  readonly tone: SheetTone;
  /** The one line the sheet opens with. */
  readonly headline: string;
  /** A second, smaller line for a name the student needs at a glance: the route taken on a fork win. */
  readonly caption?: string;
  /** Opened one per tap, in order. */
  readonly layers: readonly SheetLayer[];
}

/** The longest headline that holds one line beside the layer button at 390 px. */
export const HEADLINE_MAX = 32;

/* ------------------------------------------------------------------ */
/* Illegal arrows, one entry per legality rule                         */
/* ------------------------------------------------------------------ */

interface RuleCopy {
  readonly headline: string;
  /** Omitted where the shared registry copy for the rule's cause already describes this gesture. */
  readonly why?: string;
  readonly lookAt?: string;
}

const OFF_THE_MOLECULE: RuleCopy = {
  headline: "That end is off the molecule.",
  why: "An arrow moves electrons between atoms and bonds that are drawn in this step. One end of this one does not sit on anything on the canvas, so it describes electrons going nowhere.",
  lookAt: "Undo the arrow and draw it again, starting on a lone pair or a bond you can see and ending on an atom or between two atoms.",
};

/** Exported for sheetCopy.test.ts, which holds every rule's copy to the voice lint and the headline length. */
export const RULE_COPY: Readonly<Record<ArrowLegalityRuleId, RuleCopy>> = {
  source_atom_not_in_state: OFF_THE_MOLECULE,
  source_bond_not_in_state: OFF_THE_MOLECULE,
  sink_atom_not_in_state: OFF_THE_MOLECULE,
  source_has_no_lone_pair: {
    headline: "No pair to push from there.",
    why: "Every electron this atom owns is already in a bond, so it has no lone pair for a tail to sit on. Bonding electrons move only when the arrow starts on the bond itself.",
    lookAt: "Start the arrow on one of this atom's bonds, or from an atom that really holds a lone pair.",
  },
  source_has_no_unpaired_electron: {
    headline: "No lone electron there.",
    why: "A fishhook moves a single electron, so its tail sits on a radical or on a bond that is splitting evenly. An atom whose electrons are all paired has no single electron to send.",
    lookAt: "Start the fishhook on the atom that carries the unpaired electron, or on a bond breaking evenly, with one fishhook to each side.",
  },
  single_electron_source_moved_a_pair: {
    headline: "One electron, not a pair.",
    why: "A radical has one electron to give, so an arrow from it moves one electron and is drawn as a fishhook. A full arrow claims two electrons the radical does not have.",
    lookAt: "Draw this one as a fishhook, or start the full arrow on a lone pair or a bond instead.",
  },
  source_bond_overdrawn: {
    headline: "That bond is already spent.",
    why: "A single bond holds one pair, a double bond two, a triple bond three. A full arrow leaving a bond spends one of those pairs, and a fishhook spends one electron. Once the arrows leaving this bond claim more electrons than it holds, there is nothing left to carry.",
    lookAt: "Find the other arrow that already starts on this bond. If both are needed, one of them probably belongs on a lone pair or on the bond next door.",
  },
  lone_pairs_overdrawn: {
    headline: "Those lone pairs are all used.",
    why: "Every arrow from a lone pair spends one whole pair. This atom now has more arrows leaving its lone pairs than it has lone pairs, so the last arrow asks for electrons that are already on their way somewhere else.",
    lookAt: "Count the lone pairs on the atom and the arrows leaving them. If two arrows are doing the same job, undo one. If one should come from a neighboring bond, move its tail there.",
  },
  unpaired_electrons_overdrawn: {
    headline: "That radical is already spent.",
    why: "A fishhook moves one electron, and an atom with one unpaired electron can send exactly one. A second fishhook from the same atom asks for an electron that is not there.",
    lookAt: "Count the unpaired electrons on the atom, then the fishhooks leaving it, and undo the extra one.",
  },
  endpoints_share_no_atom: {
    headline: "These two ends don't touch.",
    why: "A bond's pair can land on either of the two atoms it joins, or become a new bond from one of them. A lone pair can only become a new bond from the atom that holds it. Either way the arrow's two ends share an atom, and these two share nothing.",
  },
  sink_bonds_an_atom_to_itself: {
    headline: "An atom can't bond to itself.",
    why: "A new bond joins two different atoms and shares a pair between them. This arrow's head asks for a bond from an atom back to that same atom, so there is no second atom to share the pair with.",
    lookAt: "Move the head so it sits between two different atoms: one the moving electrons already sit on, and the new partner they bond it to.",
  },
  arrow_declares_no_change: { headline: "This arrow goes nowhere." },
};

/* ------------------------------------------------------------------ */
/* The builders                                                         */
/* ------------------------------------------------------------------ */

const WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"] as const;
/** Small counts as words, which read as speech rather than as a readout. */
function spell(n: number): string {
  return WORDS[n] ?? String(n);
}
function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function distractorSheet(distractor: TrainerDistractor): SheetContent {
  return {
    tone: "wrong",
    headline: distractor.headline,
    layers: [
      { label: "What's off", text: `${distractor.what} ${distractor.why}` },
      { label: "Where to look", text: distractor.lookAt },
    ],
  };
}

/** Element symbols spelled as spoken names, for describing a stray arrow back to its author. */
const ELEMENT_NAMES: Readonly<Record<string, string>> = {
  H: "hydrogen", C: "carbon", N: "nitrogen", O: "oxygen", F: "fluorine", P: "phosphorus",
  S: "sulfur", Cl: "chlorine", Br: "bromine", I: "iodine", Li: "lithium", Mg: "magnesium", Cu: "copper",
};
const SUBSCRIPTS = ["", "", "₂", "₃", "₄"] as const;
const ORDER_MARK = ["", "–", "=", "≡"] as const;
const HALOGENS = new Set(["F", "Cl", "Br", "I"]);

/** "an oxygen", "a carbon"; a label read as letters takes its article from the letter's sound ("an N–H bond"). */
function withArticle(phrase: string, spelledAsLetters: boolean): string {
  const first = phrase.charAt(0).toUpperCase();
  const vowelSound = spelledAsLetters ? "AEFHILMNORSX".includes(first) : "AEIOU".includes(first);
  return `${vowelSound ? "an" : "a"} ${phrase}`;
}
/** A phrase that names a class rather than a thing: useless for pointing at a canvas. */
const indefinite = (phrase: string): boolean => phrase.startsWith("a ") || phrase.startsWith("an ");

/**
 * A describer over one state. Everything it says is read off the state's own
 * atoms and bonds, never recalled, and it says nothing it cannot point at.
 *
 * AN ATOM is named by the first fact that singles it out among its own
 * element: unique element, then the sign of its charge, then a heteroatom it
 * is bonded to, then its hydrogen count, then the company it keeps. A BOND is
 * named by its element pair when that pair is unique, and by its two ends when
 * it is not, because "a C–C bond" locates nothing on a chain.
 *
 * WHAT IT REFUSES TO SAY, and why both refusals were bought the hard way:
 *
 *   An indefinite name anywhere. "into a new bond between a CH₂ carbon and a
 *   CH₂ carbon" is two different atoms wearing one phrase; a critic generating
 *   every legal arrow over sixteen steps found 26 percent of sentences naming
 *   something that does not exist, because the bond half checked for this and
 *   the sink half did not. Both halves check now, and an arrow that cannot be
 *   named is dropped.
 *
 *   Any prediction of what a bond BECOMES. This used to close with ", making
 *   it C=O", gated by a table of per-element bond-order ceilings. A ceiling
 *   per element is not a valence: the same critic caught "making it N=O" on a
 *   nitro nitrogen that already holds four bonds, and "making it C=N" on a
 *   methyl carbon, which are the five-bonded structures the table existed to
 *   prevent. The honest sentence is shorter. "Into the C–O bond" is true of
 *   the gesture whatever the gesture would produce, and one arrow in isolation
 *   does not determine a product anyway.
 */
function stateDescriber(state: MechanismState) {
  const atoms = new Map<string, { element: string; charge: number; implicit: number; heavy: string[] }>();
  const bonds: { id: string; a: string; b: string; order: number }[] = [];
  for (const member of state.members) {
    for (const atom of member.species.atoms) {
      atoms.set(atom.id, { element: atom.element, charge: atom.formalCharge, implicit: atom.implicitHydrogens, heavy: [] });
    }
    for (const bond of member.species.bonds) bonds.push({ id: bond.id, a: bond.a, b: bond.b, order: bond.order });
  }
  for (const bond of bonds) {
    const a = atoms.get(bond.a);
    const b = atoms.get(bond.b);
    if (a === undefined || b === undefined) continue;
    if (b.element !== "H") a.heavy.push(bond.b);
    if (a.element !== "H") b.heavy.push(bond.a);
  }
  const peersOf = (element: string) => [...atoms.entries()].filter(([, other]) => other.element === element);

  /**
   * The atom on its own facts. The hydrogen count is the IMPLICIT one only:
   * a drawn hydrogen is a thing on the canvas in its own right, and folding
   * it into the label turned the one CH₂ on a deprotonation step into a third
   * CH₃, so the carbon the student was reaching for could never be named.
   */
  const plainPhrase = (atomId: string): string | null => {
    const atom = atoms.get(atomId);
    if (atom === undefined) return null;
    const name = ELEMENT_NAMES[atom.element] ?? atom.element;
    const peers = peersOf(atom.element);
    if (peers.length === 1) return atom.element === "C" || atom.element === "H" ? `the ${name}` : name;
    if (atom.charge !== 0 && peers.filter(([, peer]) => Math.sign(peer.charge) === Math.sign(atom.charge)).length === 1) {
      return `the ${atom.charge > 0 ? "positive" : "negative"} ${name}`;
    }
    // Free water wears its own name: "the OH₂ oxygen" is not something a TA writes.
    if (atom.element === "O" && atom.implicit === 2 && atom.heavy.length === 0) {
      const waters = peersOf("O").filter(([, peer]) => peer.implicit === 2 && peer.heavy.length === 0).length;
      if (waters === 1) return "the water oxygen";
    }
    const partners = [...new Set(atom.heavy.map((id) => atoms.get(id)?.element ?? ""))].filter((element) => element !== "" && element !== "C").sort();
    for (const partner of partners) {
      const shares = peers.filter(([, peer]) => peer.heavy.some((id) => atoms.get(id)?.element === partner)).length;
      if (shares === 1) return `the ${name} bonded to ${ELEMENT_NAMES[partner] ?? partner}`;
    }
    const group = atom.implicit === 0 ? null : `${atom.element}H${SUBSCRIPTS[atom.implicit] ?? atom.implicit}`;
    if (group === null) return null;
    const sharing = peers.filter(([, peer]) => peer.implicit === atom.implicit).length;
    return sharing === 1 ? `the ${group} ${name}` : `${withArticle(group, true)} ${name}`;
  };

  /**
   * An atom its own facts cannot single out, placed by the company it keeps.
   * The anchors are PLAIN phrases, never anchored ones, so a name can nest one
   * level and no further: "the oxygen between the CH₂ carbon and the CH
   * carbon" is a sentence, and the same rule applied twice produced a
   * 254-character clause with four "between"s in it. An anchor of the same
   * element is refused as well, because "the oxygen on the carbon bonded to
   * oxygen" is circular and tells a student nothing.
   */
  const atomPhrase = (atomId: string): string | null => {
    const plain = plainPhrase(atomId);
    if (plain !== null && !indefinite(plain)) return plain;
    const atom = atoms.get(atomId);
    if (atom === undefined) return plain;
    const name = ELEMENT_NAMES[atom.element] ?? atom.element;
    const anchors = atom.heavy
      .filter((id) => atoms.get(id)?.element !== atom.element)
      .map(plainPhrase)
      .filter((phrase): phrase is string => phrase !== null && !indefinite(phrase));
    if (anchors.length === 0) return plain;
    const rivals = peersOf(atom.element).filter(([id]) => id !== atomId);
    const shared = rivals.some(([id]) => {
      const other = atoms.get(id);
      if (other === undefined) return false;
      const theirs = other.heavy.map(plainPhrase);
      return anchors.every((anchor) => theirs.includes(anchor));
    });
    if (shared) return plain;
    return anchors.length >= 2 ? `the ${name} between ${anchors[0]} and ${anchors[1]}` : `the ${name} on ${anchors[0]}`;
  };

  // Bonds read the way a chemist writes them: carbon first, hydrogen last
  // except against a halogen (H–Br, never Br–H), otherwise alphabetical.
  const rank = (element: string): string => (element === "C" ? "0" : element === "H" ? "2" : `1${element}`);
  const pairOrder = (first: string, second: string): readonly [string, string] => {
    if (first === "H" && HALOGENS.has(second)) return [first, second];
    if (second === "H" && HALOGENS.has(first)) return [second, first];
    return rank(first) <= rank(second) ? [first, second] : [second, first];
  };
  const label = (a: string, b: string, order: number): string | null => {
    const first = atoms.get(a)?.element;
    const second = atoms.get(b)?.element;
    const mark = ORDER_MARK[order];
    if (first === undefined || second === undefined || mark === undefined) return null;
    const [left, right] = pairOrder(first, second);
    return `${left}${mark}${right}`;
  };
  const bondPhrase = (bond: { a: string; b: string; order: number }): string | null => {
    const own = label(bond.a, bond.b, bond.order);
    if (own === null) return null;
    const alike = bonds.filter((other) => label(other.a, other.b, other.order) === own).length;
    if (alike === 1) return `the ${own} bond`;
    // Named by its ends instead. They may be anchored names; what keeps a
    // sentence readable is the length cap below, not a ban on nesting, which
    // cost a ring oxygen its only available name.
    const a = atomPhrase(bond.a);
    const b = atomPhrase(bond.b);
    return a === null || b === null || indefinite(a) || indefinite(b) ? null : `the bond between ${a} and ${b}`;
  };
  /** Nothing indefinite reaches a sentence: the whole point is pointing at one thing. */
  const definite = (phrase: string | null): string | null => (phrase === null || indefinite(phrase) ? null : phrase);

  return (arrow: ElectronFlowArrow): string | null => {
    let from: string | null = null;
    if (arrow.source.kind === "bond") {
      const sourceBondId = arrow.source.bondId;
      const bond = bonds.find((candidate) => candidate.id === sourceBondId);
      const phrase = bond === undefined ? null : bondPhrase(bond);
      from = phrase === null ? null : `from ${phrase}`;
    } else {
      const owner = definite(atomPhrase(arrow.source.atomId));
      from = owner === null ? null : `from ${arrow.source.kind === "lonePair" ? "a lone pair" : "the unpaired electron"} on ${owner}`;
    }
    let to: string | null = null;
    if (arrow.sink.kind === "atom") {
      const target = definite(atomPhrase(arrow.sink.atomId));
      to = target === null ? null : `onto ${target}`;
    } else {
      const [a, b] = arrow.sink.atomIds;
      const existing = bonds.find((bond) => (bond.a === a && bond.b === b) || (bond.a === b && bond.b === a));
      if (existing !== undefined) {
        // A bond that is already there: the pair lands in it. What that would
        // MAKE is not claimed; see the header.
        const phrase = bondPhrase(existing);
        to = phrase === null ? null : `into ${phrase}`;
      } else {
        const owner = arrow.source.kind === "bond" ? null : arrow.source.atomId;
        const far = owner === a ? b : owner === b ? a : null;
        if (far !== null) {
          const target = definite(atomPhrase(far));
          to = target === null ? null : `into a new bond to ${target}`;
        } else {
          const first = definite(atomPhrase(a));
          const second = definite(atomPhrase(b));
          to = first === null || second === null ? null : `into a new bond between ${first} and ${second}`;
        }
      }
    }
    if (from === null || to === null) return null;
    const sentence = `${from} ${to}`;
    // A pointer nobody can parse is not a pointer. Anchored names can nest,
    // and twice over they produced a 254-character clause carrying four
    // "between"s, so a sentence past this length is dropped and the sheet
    // falls back to the count. Measured against the real steps: every honest
    // one-thing-to-one-thing phrase lands well under it.
    return sentence.length > SENTENCE_MAX ? null : sentence;
  };
}

/** The longest stray description that still reads as one clause. */
const SENTENCE_MAX = 120;

/**
 * The student's own extra arrows, in words. Per arrow, not all or nothing: an
 * arrow the state cannot name cleanly is dropped and the rest are still
 * named, because losing one sentence is no reason to lose them all. Two rules
 * drop an arrow. A phrase reading the same as one of the step's own authored
 * arrows would label the right answer as the mistake, and a phrase repeating
 * another stray's would print the same sentence twice.
 */
export function describeStrays(step: MechanismStep, extras: readonly ElectronFlowArrow[]): readonly string[] | null {
  const describe = stateDescriber(step.from);
  const taken = new Set(step.arrows.map(describe).filter((phrase): phrase is string => phrase !== null));
  const named: string[] = [];
  for (const arrow of extras) {
    const phrase = describe(arrow);
    if (phrase === null || taken.has(phrase)) continue;
    taken.add(phrase);
    named.push(phrase);
  }
  return named.length > 0 ? named : null;
}

/**
 * The sheet for a drawing the grader did not accept. `distractor` is the
 * authored copy for the arrow the grader flagged, when an instructor wrote
 * one. `strays` are the student's own extra arrows already put into words
 * (describeStrays), so the near-miss sheet can point at them by name. `fact` is what the drawing leaves behind
 * (strayFact), when there is one plain thing wrong with it.
 */
export function missSheet(verdict: Exclude<DrawVerdict, { kind: "correct" }>, distractor: TrainerDistractor | null, strays?: readonly string[], fact: StrayFact | null = null): SheetContent {
  if (distractor !== null) return distractorSheet(distractor);
  switch (verdict.kind) {
    case "invalid": {
      const rule = RULE_COPY[verdict.finding.rule];
      const shared = causeCopyEntry(verdict.cause);
      return {
        tone: "wrong",
        headline: rule.headline,
        layers: [
          { label: "The rule", text: rule.why ?? `${shared.whatYouDid} ${shared.why}` },
          { label: "Where to look", text: rule.lookAt ?? shared.lookAt },
        ],
      };
    }
    case "not_requested": {
      const parts: string[] = [];
      // Name the student's own stray arrows, never the missing ones: naming a
      // missing push would hand over the answer the incomplete copy is
      // careful not to spoil. It leads the layer, because it is the only
      // sentence about THIS drawing and a stressed student reads one.
      let named = "";
      if (strays !== undefined && strays.length > 0) {
        const list = strays.join("; ");
        const all = strays.length === verdict.extra;
        named =
          verdict.drawn === 1
            ? `Your push, ${list}, is not one this step makes. `
            : strays.length === 1
              ? `${all ? "The stray one is" : "One of the strays is"} your push ${list}. `
              : `${all ? "The stray ones are" : "Among the strays are"} your pushes ${list}. `;
      }
      if (fact !== null) return factSheet(fact, named);
      if (verdict.missing > 0) parts.push(`${capitalise(spell(verdict.missing))} of the pushes this step needs ${verdict.missing === 1 ? "is" : "are"} not drawn yet.`);
      if (verdict.extra > 0 && named === "") parts.push(`${capitalise(spell(verdict.extra))} of yours ${verdict.extra === 1 ? "goes" : "go"} somewhere this step does not.`);
      return {
        tone: "nearMiss",
        headline: "That is a different change.",
        layers: [
          {
            label: "What's off",
            text: `${named}Every arrow you drew starts on real electrons. Together they describe a different change from the one this step asks for. ${parts.join(" ")}`.trim(),
          },
          {
            label: "Where to look",
            text: "Read the step at the top again and name every bond it says forms or breaks. Keep the pushes that make those changes, and any arrow that matches none of them comes off with Undo.",
          },
        ],
      };
    }
    case "incomplete": {
      const left = verdict.needed - verdict.drawn;
      return {
        tone: "partial",
        headline: `${verdict.drawn} of ${verdict.needed} pushes drawn, all sound.`,
        layers: [
          {
            label: "What's left",
            text: `${left === 1 ? "One more push" : `${capitalise(spell(left))} more pushes`} and the step is complete. A step is finished when every bond that forms or breaks has electrons moving to make it happen.`,
          },
          {
            label: "Where to look",
            text: "Look at both ends of your last arrow. An atom that just gained a pair often has to give one up in the same step, and an atom that just lost one often needs a new pair. The missing push usually starts or ends there.",
          },
        ],
      };
    }
    default: {
      const unreachable: never = verdict;
      return unreachable;
    }
  }
}

/** The sheet for a drawing with one plain thing wrong with it. The numbers come from strayFact, never from here. */
function factSheet(fact: StrayFact, named: string): SheetContent {
  if (fact.kind === "resonance") {
    return {
      tone: "nearMiss",
      headline: "That is a resonance move.",
      layers: [
        { label: "What's off", text: `${named}It leaves every atom joined to the same atoms, so it is the same molecule drawn another way. This step has to make or break a bond between two atoms.` },
        { label: "Where to look", text: "Read the step at the top again and find the two atoms it joins or pulls apart. An arrow has to start or end there." },
      ],
    };
  }
  const name = ELEMENT_NAMES[fact.element] ?? fact.element;
  const pairs = (n: number) => `${spell(n)} pair${n === 1 ? "" : "s"}`;
  const many = fact.kind === "tooMany";
  return {
    tone: "wrong",
    headline: many ? `${capitalise(name)} has no room for it.` : `That leaves ${name} short.`,
    layers: [
      { label: "What's off", text: `${named}${capitalise(name)} ${many ? "can hold" : "needs"} ${pairs(fact.holds)} of electrons, counting its bonds. As drawn, it would have ${spell(fact.pairs)}.` },
      {
        label: "Where to look",
        text: many
          ? "Look for an atom that is short of electrons, or one that gives a pair away in this same step. That is where a new pair can go."
          : `Count the pairs around ${name} before and after your arrows. If one leaves, another has to come in.`,
      },
    ],
  };
}

/** The sheet for right arrows on a route the conditions do not favor. */
export function branchSheet(verdict: Extract<BranchVerdict, { kind: "not_favoured" }>): SheetContent {
  const copy = causeCopyEntry(verdict.cause);
  return {
    tone: "nearMiss",
    headline: "Arrows right, not this route.",
    layers: [
      { label: "Why not this route", text: `Under these conditions the favored route is "${verdict.favored.label}". ${verdict.route.why}` },
      { label: "The rule", text: copy.why },
      { label: "Where to look", text: copy.lookAt },
    ],
  };
}

/**
 * The sheet on a win. `explanation` is the authored line for the step (the
 * question's success line, or the chosen route's reason on an earlier step);
 * null when the prompt at the top already says it, so the Why? has nothing
 * new to offer and is not shown.
 */
export function winSheet(headline: string, explanation: string | null, routeLabel: string | null): SheetContent {
  return {
    tone: "good",
    headline,
    ...(routeLabel !== null ? { caption: `Route: ${routeLabel}` } : {}),
    layers: explanation !== null ? [{ label: "Why?", text: explanation }] : [],
  };
}
