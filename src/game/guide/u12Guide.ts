/**
 * Unit 12's guidebook, the words (25 Dec 2026). Drafts until the owner signs them off.
 *
 * NO NEW CHEMISTRY LIVES HERE. Every idea, every mistake and every example
 * names `source`, a Unit 12 pool entry, and `quote`, words copied exactly from
 * it. test/guideU12.test.ts fails a quote the source does not contain, and an
 * idea whose source is not in its own lesson. The `text`, `mistake` and `fix`
 * lines are plain paraphrases.
 *
 * Side quests sit right after the lesson they branch from, as on the path.
 * The drawings are generated: u12Guide.figures.ts, by scripts/guide_u12.py.
 * This file is loaded only when a student opens the Unit 12 guide (index.ts).
 * The two nodes with no questions yet (u12-dipolar, u12-wh) are not here.
 */
import type { GuideStage, UnitGuide } from "./types";
import { U12_GUIDE_EXAMPLES } from "./u12Guide.figures";

const STAGES: readonly GuideStage[] = [
  {
    id: "a",
    label: "Stage A",
    title: "Cycloadditions",
    optional: false,
    checkpoint: null,
    lessons: [
      {
        node: "u12-da",
        ideas: [
          {
            text: "The diene's two ends, C1 and C4, each bond one alkene carbon. The one C=C left sits between C2 and C3.",
            mark: "C1 and C4, each bond one alkene carbon",
            source: "u12-da-worked",
            quote: "The diene's ends, C1 and C4, each make a new sigma bond to one alkene carbon. The old C2-C3 single bond becomes the ring's one C=C.",
          },
          {
            text: "The diene must sit s-cis, both C=C on the same side of the middle bond, so its ends can reach the alkene.",
            mark: "s-cis",
            source: "u12-da-scis",
            quote: "The diene must sit s-cis, both C=C on the same side of the middle bond, so C1 and C4 can reach the dienophile.",
          },
          {
            text: "The fastest partners are opposite: a donor on the diene and a withdrawing group, such as C=O or C≡N, on the alkene.",
            mark: "a donor on the diene and a withdrawing group",
            source: "u12-da-diene-rate",
            quote: "The partners are opposite: a donor on the diene and a withdrawing group on the alkene.",
          },
          {
            text: "The alkene adds from one face, so groups that are cis on the alkene end up cis on the ring, and trans stay trans.",
            mark: "adds from one face",
            source: "u12-da-cis",
            quote: "The dienophile adds suprafacially, from one face, so groups cis on the alkene end up cis on the ring.",
          },
          {
            text: "The endo product forms: the C=O groups end up under the new C=C, away from the CH₂ bridge.",
            draw: "endo",
            mark: "under the new C=C",
            source: "u12-da-endo",
            quote: "The endo adduct forms: the C=O groups sit under the diene as the bonds form, so they end up under the new C=C, away from the CH₂ bridge.",
          },
          {
            text: "A donor at diene C1 gives the 1,2 product. A donor at diene C2 gives the 1,4 product.",
            source: "u12-da-para",
            quote: "A donor at diene C2 gives the 1,4 product, often called para. Push the lone pair to find the rich end, then match it to the poor end.",
          },
        ],
        example: { source: "u12-da-worked", quote: "Diene C1 and C4 bond to the two alkene carbons. The pi bond left sits between C2 and C3." },
      },
      {
        node: "u12-22",
        ideas: [
          {
            text: "Count the pi pairs. A [2+2] has two, an even number, so it closes on one face only with light.",
            mark: "only with light",
            source: "u12-22-count",
            quote: "Count the pi pairs: one from each alkene, two in all. Even with heat is antarafacial; light makes it suprafacial.",
          },
          {
            text: "Suprafacial means both new bonds form on one face of a pi system. Antarafacial means they form on opposite faces.",
            mark: "both new bonds form on one face",
            source: "u12-22-antara",
            quote: "Suprafacial means both new bonds form on one face of a pi system; antarafacial means opposite faces.",
          },
          {
            text: "With heat, one pair of end lobes matches and the other clashes, so heat cannot close the ring.",
            mark: "matches and the other clashes",
            source: "u12-22-phase",
            quote: "Joined end to end on one face, one new bond is bonding and one is not, so heat cannot do it.",
          },
          {
            text: "Light lifts an electron into pi*, and then both ends match.",
            source: "u12-22-light-phase",
            quote: "With light the excited ethene's highest filled orbital is pi*. It matches the other ethene's LUMO at both ends, so the [2+2] is allowed.",
          },
          {
            text: "Light reverses the heat rule for a [4+2] as well, so three pairs on one face need heat.",
            source: "u12-22-light42",
            quote: "Light reverses the heat rule. Three pairs, the [4+2], is now antarafacial; two pairs, a [2+2], is suprafacial.",
          },
        ],
        example: { source: "u12-22-worked", quote: "Light makes the suprafacial path allowed, and the two C=C join into a cyclobutane fused to the ring." },
      },
    ],
    mistakes: [
      {
        mistake: "Trying a Diels-Alder with a diene that a ring holds s-trans.",
        fix: "Expect no reaction. Those ends point away from each other for good.",
        source: "u12-da-scis",
        quote: "The ring holds its two C=C pointing away from each other, s-trans. The ends cannot reach one alkene.",
      },
      {
        mistake: "Drawing trans esters from fumarate as cis on the ring.",
        fix: "Copy the alkene. Trans in gives trans out, as a racemic pair.",
        source: "u12-da-trans",
        quote: "Suprafacial addition keeps the alkene's pattern. E groups become trans on the ring, as a racemic pair.",
      },
      {
        mistake: "Heating two simple alkenes and expecting a cyclobutane.",
        fix: "Heat does nothing useful here. Shine light on them.",
        source: "u12-22-count",
        quote: "Two pi pairs is even. Light makes the suprafacial path allowed.",
      },
      {
        mistake: "Drawing a cation as the first step of a Diels-Alder.",
        fix: "No ion forms. Three pi pairs is an odd count, so heat alone allows it on one face.",
        source: "u12-da-heat",
        quote: "An odd number of pairs lets both parts bond on one face with heat alone.",
      },
    ],
  },
  {
    id: "b",
    label: "Stage B",
    title: "Electrocyclic reactions and shifts",
    optional: false,
    checkpoint: null,
    lessons: [
      {
        node: "u12-electro",
        ideas: [
          {
            text: "With heat, an odd number of pi pairs turns disrotatory and an even number turns conrotatory.",
            mark: "odd number of pi pairs turns disrotatory",
            source: "u12-el-motion6",
            quote: "Heat: an odd number of pi pairs turns disrotatory, an even number conrotatory.",
          },
          {
            text: "Disrotatory means the two ends turn in opposite directions. Conrotatory means they turn the same way.",
            mark: "opposite directions",
            source: "u12-el-motion6",
            quote: "Disrotatory, opposite directions",
          },
          {
            text: "Light reverses the rule: three pairs then turn conrotatory.",
            mark: "Light reverses the rule",
            source: "u12-el-light",
            quote: "Light reverses the rule: three pairs turn conrotatory.",
          },
          {
            text: "When a ring opens, count the pairs in the open diene. The same rule covers opening and closing.",
            draw: "opening",
            mark: "count the pairs in the open diene",
            source: "u12-el-motion4",
            quote: "Count the pairs in the open diene: two. Even with heat is conrotatory, opening or closing.",
          },
          {
            text: "A methyl on an E end starts outside and one on a Z end starts inside. One of each, turned disrotatory, ends trans.",
            source: "u12-el-ezz",
            quote: "Three pairs with heat is disrotatory. The 6Z methyl starts inside, so the two methyls end on opposite faces: trans.",
          },
        ],
        example: { source: "u12-el-worked", quote: "Both methyls start outside, and disrotatory keeps them on one face: cis." },
      },
      {
        node: "u12-cope",
        ideas: [
          {
            text: "Number the 1,5-diene C1 to C6. C3-C4 breaks, C1 bonds C6, and both pi bonds move in one place.",
            mark: "C3-C4 breaks, C1 bonds C6",
            source: "u12-cope-worked",
            quote: "The C3-C4 sigma bond breaks, a new C1-C6 bond forms, and the pi bonds shift to C2=C3 and C4=C5.",
          },
          {
            text: "A Cope needs exactly two sp³ carbons between its two C=C.",
            mark: "exactly two sp³ carbons",
            source: "u12-cope-which",
            quote: "A Cope needs a 1,5-diene: two C=C with exactly two sp³ carbons between them.",
          },
          {
            text: "The side with the more substituted alkene is favored.",
            mark: "more substituted alkene",
            source: "u12-cope-dimethyl",
            quote: "A more substituted alkene favors this side.",
          },
          {
            text: "In an oxy-Cope the product is an enol, which turns into its aldehyde.",
            draw: "oxy",
            mark: "an enol",
            source: "u12-cope-oxy",
            quote: "In an oxy-Cope the OH carbon ends on a C=C, so the product is an enol, which turns into the aldehyde.",
          },
          {
            text: "When C3-C4 is part of a small ring, the Cope opens that ring and closes a bigger one.",
            draw: "small",
            source: "u12-cope-ring",
            quote: "When the C3-C4 bond is in a small ring, the Cope opens that ring and the new C1-C6 bond closes a bigger one.",
          },
        ],
        example: { source: "u12-cope-worked", quote: "C3-C4 breaks, C1 bonds C6, and the two C=C move in one bond each." },
      },
      {
        node: "u12-claisen",
        ideas: [
          {
            text: "The Claisen is a Cope with O at position 3. The O-C4 bond breaks, C1 bonds C6, and the O ends in a C=O.",
            mark: "a Cope with O at position 3",
            source: "u12-cl-worked",
            quote: "The Claisen is a Cope with O at position 3. The O-C4 bond breaks, C1 bonds C6, and the O ends in a C=O.",
          },
          {
            text: "On an aryl ether, the allyl group moves from the O to the ring carbon next to it, and the product is a phenol.",
            mark: "the ring carbon next to it",
            source: "u12-cl-aryl",
            quote: "The aromatic Claisen moves the allyl group from O to the ring carbon next to it, then the ring regains aromaticity as a phenol.",
          },
          {
            text: "The [3,3] step makes a dienone first. One H then moves from the ring carbon to the O.",
            draw: "dienone",
            mark: "a dienone first",
            source: "u12-cl-dienone",
            quote: "The pericyclic step makes a cyclohexadienone. Moving one H from ring carbon to O then gives the phenol.",
          },
          {
            text: "The dienone is not aromatic and the phenol is, so that H shift runs all the way.",
            source: "u12-cl-why",
            quote: "The dienone is not aromatic; the phenol is. Regaining aromaticity pulls the H shift all the way.",
          },
          {
            text: "The allyl group bonds through its far end, so a methyl on that end lands on the carbon beside the ring.",
            draw: "far",
            source: "u12-cl-crotyl",
            quote: "The allyl piece attaches through its far end, C6. A group on that end ends up on the carbon bonded to the ring.",
          },
        ],
        example: { source: "u12-cl-worked", quote: "C-O breaks, the two ends bond, and the O keeps a C=O." },
      },
      {
        node: "u12-15h",
        ideas: [
          {
            text: "In a [1,5] shift the H leaves one end of a five-atom chain and lands on the other end.",
            mark: "one end of a five-atom chain",
            source: "u12-15h-atoms",
            quote: "The H leaves one end of the five-atom chain and lands on the other.",
          },
          {
            text: "Two C=C and the C-H sigma bond make three pairs. Odd with heat is suprafacial, so the H slides across one face.",
            mark: "three pairs",
            source: "u12-15h-face",
            quote: "Count the pairs: two C=C and the C-H sigma bond, three in all. Odd with heat is suprafacial, so the H slides across one face.",
          },
          {
            text: "A [1,7] shift has four pairs, so with heat the H crosses from the top face to the bottom.",
            mark: "from the top face to the bottom",
            source: "u12-15h-17",
            quote: "Three C=C and the C-H make four pairs. Even with heat is antarafacial: the H leaves the top face and lands on the bottom.",
          },
          {
            text: "The three methylcyclopentadienes trade places by H shifts, and they mix at room temperature.",
            draw: "three",
            source: "u12-15h-second",
            quote: "The three isomers mix at room temperature.",
          },
        ],
        example: { source: "u12-15h-worked", quote: "The H moves to the far end of that chain, which in the ring is the carbon next door." },
      },
    ],
    mistakes: [
      {
        mistake: "Turning both ends of a heated octatriene the same way.",
        fix: "Three pairs is odd, so heat turns the ends in opposite directions.",
        source: "u12-el-motion6",
        quote: "Three pairs is odd. Heat turns odd counts disrotatory.",
      },
      {
        mistake: "Breaking a bond next to a C=C in a Cope.",
        fix: "The bond that breaks is C3-C4, between the two allyl pieces.",
        source: "u12-cope-bond",
        quote: "The bond between the two allyl pieces breaks; a new one forms at the far ends.",
      },
      {
        mistake: "Stopping an oxy-Cope at the enol.",
        fix: "Move the O-H proton to carbon and draw the aldehyde.",
        source: "u12-cope-oxy",
        quote: "The [3,3] shift makes an enol, and the enol turns into its aldehyde.",
      },
      {
        mistake: "Moving a methyl that is already on the ring during an aryl Claisen.",
        fix: "Leave the methyl where it is. Find the carbon beside the O and put the allyl there.",
        source: "u12-cl-tolyl",
        quote: "The methyl does not move. The allyl goes to the carbon beside the O, and the ring becomes a phenol again.",
      },
      {
        mistake: "Drawing a [1,3] H shift across one face with heat.",
        fix: "Count the pairs. Heat allows the odd count, [1,5], on one face.",
        source: "u12-15h-which",
        quote: "Only the odd count, the [1,5] shift, is suprafacial with heat.",
      },
    ],
  },
];

export const U12_GUIDE: UnitGuide = {
  unitId: "u12",
  intro: "Pericyclic reactions move all their electrons in one step, round a ring. Count the pi pairs, check for heat or light, and the rule gives you the product.",
  stages: STAGES,
  examples: U12_GUIDE_EXAMPLES,
  placeholder: true,
};
