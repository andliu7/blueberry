/**
 * Unit 13's guidebook, the words (5 Dec 2026, orgo2-dec04, piece units-10-13). Drafts until the owner signs them off.
 *
 * NO NEW CHEMISTRY LIVES HERE. Every idea, every mistake and every example
 * names `source`, a Unit 13 pool entry, and `quote`, words copied exactly from
 * it. test/guideU13.test.ts fails a quote the source does not contain, and an
 * idea whose source is not in its own lesson. The `text`, `mistake` and `fix`
 * lines are plain paraphrases.
 *
 * Side quests sit in the stage of the lesson they branch from. The drawings
 * are generated: u13Guide.figures.ts, by scripts/guide_u13.py. This file is
 * loaded only when a student opens the Unit 13 guide (index.ts).
 */
import type { GuideStage, UnitGuide } from "./types";
import { U13_GUIDE_EXAMPLES } from "./u13Guide.figures";

const STAGES: readonly GuideStage[] = [
  {
    id: "a",
    label: "Stage A",
    title: "Open chain",
    optional: false,
    checkpoint: "u13-quiz-a",
    lessons: [
      {
        node: "u13-fischer",
        ideas: [
          {
            text: "A Fischer projection draws each stereocenter as a cross, with the side bonds toward you and the up and down bonds away.",
            mark: "side bonds toward you",
            source: "u13-fi-horizontal",
            quote: "A **Fischer projection** draws each stereocenter as a cross. Side bonds point toward you, and up and down bonds point away.",
          },
          {
            text: "D or L is read at the stereocenter farthest from the carbonyl. OH on the right there, as in D-glyceraldehyde, is D.",
            mark: "the stereocenter farthest from the carbonyl",
            source: "u13-fi-dl-pick",
            quote: "In a Fischer projection, look at the stereocenter at the bottom, farthest from the carbonyl. OH on the right, as in D-glyceraldehyde, is D. OH on the left is L.",
          },
          {
            text: "H sits on a side bond, toward you, so the turn you read off the page is the reverse of the real one.",
            source: "u13-fi-glyc-rs",
            quote: "In a Fischer projection H is on a side bond, toward you, so the real turn is clockwise: R.",
          },
          {
            text: "Two sugars that differ at one stereocenter are epimers; galactose is glucose's C4 epimer.",
            draw: "epimer",
            source: "u13-fi-galactose",
            quote: "Only C4 differs, so galactose is the C4 **epimer** of glucose: a sugar that differs at one stereocenter.",
          },
          {
            text: "D and L say how the far center is set. They do not tell you which way the sugar turns light.",
            mark: "how the far center is set",
            source: "u13-fi-rotation",
            quote: "D or L names the far stereocenter's arrangement, nothing more.",
          },
        ],
        example: { source: "u13-fi-meet", quote: "It is read at the stereocenter farthest from the carbonyl." },
      },
    ],
    mistakes: [
      {
        mistake: "Reading D or L at C2, next to the carbonyl.",
        fix: "Go to the other end. In glucose the one to read is C5.",
        source: "u13-fi-meet",
        quote: "D or L is read at the stereocenter farthest from the carbonyl carbon. Here that is C5.",
      },
      {
        mistake: "Counting C1 or C6 as stereocenters in the open chain.",
        fix: "C1 is a flat carbonyl carbon and C6 has two H.",
        source: "u13-fi-count",
        quote: "C1 is flat, and C6 has two H.",
      },
      {
        mistake: "Thinking L-glucose differs from D-glucose at one center.",
        fix: "A mirror image inverts every center; one change gives a diastereomer.",
        source: "u13-fi-mirror",
        quote: "Changing just one center gives a **diastereomer**, a stereoisomer that is not a mirror image.",
      },
    ],
  },
  {
    id: "b",
    label: "Stage B",
    title: "Hemiacetal",
    optional: false,
    checkpoint: "u13-quiz-b",
    lessons: [
      {
        node: "u13-hemiacetal",
        ideas: [
          {
            text: "Glucose's own C5 OH adds to its C1, so C1 holds one OH and one OR: a hemiacetal.",
            mark: "one OH and one OR",
            source: "u13-hc-group",
            quote: "C1 holds an OH and the ring O. One of each is a hemiacetal.",
          },
          {
            text: "Ring size is the carbons from the carbonyl carbon to the OH carbon, plus the O.",
            source: "u13-hc-ringsize",
            quote: "Five carbons plus one O makes six.",
          },
          {
            text: "Closing the ring makes C1 a new stereocenter, the anomeric carbon.",
            source: "u13-hc-new-centre",
            quote: "It is called the **anomeric carbon**.",
          },
          {
            text: "In fructose the carbonyl is at C2, so the count starts there.",
            draw: "fructose",
            source: "u13-hc-ketose",
            quote: "Always count from the carbonyl carbon. In fructose that is C2, so C2 to C5 plus the O gives a five-membered ring.",
          },
        ],
        example: { source: "u13-hc-meet", quote: "The OH on C5 adds to C1, so the OR is the ring O and the ring has six atoms." },
      },
      {
        node: "u13-anomers",
        ideas: [
          {
            text: "In a Haworth projection a D sugar's CH₂OH points up. Beta's C1 OH points up with it, and alpha's points down.",
            mark: "Beta's C1 OH points up with it",
            source: "u13-an-rule",
            quote: "In a Haworth projection a D sugar's CH₂OH points up. Beta's C1 OH points up with it, and alpha's points down.",
          },
          {
            text: "The anomeric carbon is the one ring carbon bonded to two O atoms, just right of the ring O.",
            source: "u13-an-meet",
            quote: "The **anomeric carbon** is the old carbonyl carbon, the one ring carbon bonded to two O atoms. It sits to the right of the ring O.",
          },
          {
            text: "Anomers differ only at C1, so they are diastereomers.",
            source: "u13-an-related",
            quote: "One center out of five changes, so they are diastereomers, not mirror images.",
          },
        ],
        example: { source: "u13-an-name", quote: "In a D sugar, alpha puts the C1 OH on the face opposite CH₂OH. Beta puts it on the same face." },
      },
      {
        node: "u13-mutarotation",
        ideas: [
          {
            text: "Mutarotation is the ring opening to the chain and closing again, on either face.",
            mark: "opening to the chain and closing again",
            source: "u13-mu-meet",
            quote: "**Mutarotation** is a ring opening to the chain and closing again.",
          },
          {
            text: "Both anomers open to one chain, because C1 is flat there.",
            source: "u13-mu-same",
            quote: "Both anomers open to one chain, because C1 is flat in the chain.",
          },
          {
            text: "Glucose settles with more beta than alpha, 63 to 37.",
            source: "u13-mu-mix",
            quote: "63 over 37 is above 1, so beta is favored at equilibrium.",
          },
          {
            text: "Acid or base speeds the trip to equilibrium without moving where it ends.",
            source: "u13-mu-catalyst",
            quote: "A catalyst speeds the trip to equilibrium. It does not move where it ends.",
          },
        ],
        example: { source: "u13-mu-how", quote: "Each anomer opens to the same chain and recloses." },
      },
      {
        node: "u13-glycoside",
        ideas: [
          {
            text: "A glycoside is a sugar whose C1 OH became OR, a full acetal.",
            mark: "C1 OH became OR",
            source: "u13-gl-meet",
            quote: "A **glycoside** is a sugar whose C1 OH became OR.",
          },
          {
            text: "Both anomers form, and alpha is the major one.",
            source: "u13-gl-meet",
            quote: "Both anomers form, mostly alpha.",
          },
          {
            text: "An acetal stays shut in neutral water, so a glycoside does not open or mutarotate.",
            source: "u13-gl-mutarot",
            quote: "No opening, no mutarotation. The glycoside is locked as the anomer it was made as.",
          },
          {
            text: "Aqueous acid undoes a glycoside, as it undoes any acetal.",
            source: "u13-gl-undo",
            quote: "Acid with water reverses acetal formation.",
          },
        ],
        example: { source: "u13-gl-meet", quote: "Both anomers form, mostly alpha." },
      },
      {
        node: "u13-protect",
        ideas: [
          {
            text: "CH₃I with Ag₂O turns every OH into OCH₃, the anomeric OH included.",
            mark: "every OH into OCH₃",
            source: "u13-pr-meet",
            quote: "Each OH becomes a methyl ether, OCH₃, the anomeric OH included.",
          },
          {
            text: "Acetic anhydride in pyridine turns every OH into an acetate ester.",
            draw: "acetate",
            source: "u13-pr-acetyl",
            quote: "Acetic anhydride with pyridine as base turns each OH into OC(=O)CH₃, an acetate ester.",
          },
          {
            text: "Once C1 is OCH₃ it is an acetal, so the ring cannot open.",
            source: "u13-pr-open",
            quote: "Methylating C1's OH makes it a methyl glycoside, an acetal.",
          },
        ],
        example: { source: "u13-pr-count", quote: "Count the OH groups: C1, C2, C3, C4 and C6." },
      },
    ],
    mistakes: [
      {
        mistake: "Counting the ring from C2 in an aldose, or from C1 in a ketose.",
        fix: "Start at the C=O carbon, C1 in an aldose and C2 in a ketose.",
        source: "u13-hc-ringsize",
        quote: "Five carbons plus one O makes six.",
      },
      {
        mistake: "Calling the two anomers enantiomers.",
        fix: "Mirror images would differ at every center. These differ at one.",
        source: "u13-an-related",
        quote: "Only C1 differs. Stereoisomers that are not mirror images are diastereomers.",
      },
      {
        mistake: "Expecting a glycoside to mutarotate like the free sugar.",
        fix: "It has no C1 OH, so it cannot open without acid and water.",
        source: "u13-gl-open",
        quote: "A glycoside has no C1 OH to turn back into the carbonyl. Without acid and water the acetal holds.",
      },
      {
        mistake: "Leaving the anomeric OH free when methylating with CH₃I and Ag₂O.",
        fix: "Cap that one as well. Glucose ends with five OCH₃.",
        source: "u13-pr-meet",
        quote: "Every OH becomes OCH₃, the C1 OH too.",
      },
    ],
  },
  {
    id: "c",
    label: "Stage C",
    title: "Open-chain reactions",
    optional: false,
    checkpoint: "u13-quiz-c",
    lessons: [
      {
        node: "u13-reduction",
        ideas: [
          {
            text: "NaBH₄ reduces the CHO to CH₂OH, giving an alditol.",
            mark: "CHO to CH₂OH",
            source: "u13-rd-what",
            quote: "C1's CHO becomes CH₂OH",
          },
          {
            text: "Only the open chain has a carbonyl, but the ring keeps opening, so the whole sample is reduced.",
            source: "u13-rd-ring",
            quote: "NaBH₄ uses up the chain, the equilibrium makes more, and the whole sample is reduced.",
          },
          {
            text: "With both ends CH₂OH, some alditols, like galactitol, are meso.",
            draw: "meso",
            source: "u13-rd-meso",
            quote: "Making both ends CH₂OH gave galactitol that symmetry.",
          },
        ],
        example: { source: "u13-rd-meet", quote: "An **alditol** is the sugar with its carbonyl reduced to CH₂OH." },
      },
      {
        node: "u13-kiliani",
        ideas: [
          {
            text: "Kiliani-Fischer adds one carbon at the CHO end, through a cyanohydrin.",
            draw: "cyanohydrin",
            mark: "adds one carbon at the CHO end",
            source: "u13-kf-meet",
            quote: "The **Kiliani-Fischer synthesis** lengthens an aldose by one carbon.",
          },
          {
            text: "The old C1 becomes a new C2 that forms both ways, so one aldose gives two C2 epimers.",
            source: "u13-kf-epimers",
            quote: "Kiliani-Fischer gives a pair of C2 epimers.",
          },
          {
            text: "The far center is copied, so a D sugar gives D sugars.",
            source: "u13-kf-dl",
            quote: "Kiliani-Fischer works at the carbonyl end, so the far center comes through as it was.",
          },
        ],
        example: { source: "u13-kf-product", quote: "The old C1 becomes the new C2, a new stereocenter." },
      },
      {
        node: "u13-wohl",
        ideas: [
          {
            text: "The Wohl degradation removes C1 and makes C2 the new CHO.",
            mark: "removes C1",
            source: "u13-wo-meet",
            quote: "C1 leaves as HCN, and C2's OH carbon becomes the new CHO.",
          },
          {
            text: "C2 loses its stereocenter, so two C2 epimers give one shorter sugar.",
            source: "u13-wo-partner",
            quote: "So two C2 epimers give the same shorter sugar.",
          },
          {
            text: "The steps run oxime, then nitrile, then loss of HCN.",
            draw: "steps",
            source: "u13-wo-steps",
            quote: "The oxime forms first, Ac₂O dehydrates it to a nitrile, and base removes HCN.",
          },
        ],
        example: { source: "u13-wo-gal", quote: "Drop C1 and make C2 the CHO." },
      },
      {
        node: "u13-oxidation",
        ideas: [
          {
            text: "Br₂ water oxidizes only the CHO, to an aldonic acid. Warm HNO₃ oxidizes both ends, to an aldaric acid.",
            mark: "both ends, to an aldaric acid",
            source: "u13-ox-hno3",
            quote: "An **aldaric acid** has CO₂H at both ends.",
          },
          {
            text: "A reducing sugar can open to a chain with a CHO.",
            source: "u13-ox-why-reducing",
            quote: "A **reducing sugar** can open to a chain with a CHO, which reduces Tollens' Ag⁺ or Benedict's Cu²⁺.",
          },
          {
            text: "A glycoside's acetal stays shut in base, so it tests negative.",
            source: "u13-ox-negative",
            quote: "A glycoside's acetal stays shut in base, so it tests negative.",
          },
        ],
        example: { source: "u13-ox-meet", quote: "Br₂ in water is mild enough to touch only that end." },
      },
      {
        node: "u13-tests",
        ideas: [
          {
            text: "In Tollens' and Benedict's tests the sugar's CHO is oxidized and the metal ion is reduced.",
            mark: "the metal ion is reduced",
            source: "u13-ts-meet",
            quote: "the sugar's CHO is oxidized and the metal ion is reduced.",
          },
          {
            text: "Fructose tests positive because base turns it into an aldose.",
            draw: "fructose",
            source: "u13-ts-fructose",
            quote: "The test runs in base, and base turns it into an aldose, which is oxidized.",
          },
          {
            text: "A disaccharide reduces only if one anomeric carbon is still a hemiacetal; sucrose has none.",
            source: "u13-ts-disacc",
            quote: "A disaccharide is reducing if one of its anomeric carbons is still a hemiacetal.",
          },
        ],
        example: { source: "u13-ts-sucrose", quote: "In sucrose that second O is the link, never an OH, so no ring can open." },
      },
      {
        node: "u13-osazone",
        ideas: [
          {
            text: "Phenylhydrazine turns C1 and C2 into C=N-NHPh: the osazone.",
            mark: "C1 and C2",
            source: "u13-oz-meet",
            quote: "An **osazone** carries C=N-NHPh at both C1 and C2.",
          },
          {
            text: "C2 is flattened, so C2 epimers give one osazone.",
            source: "u13-oz-epimer",
            quote: "C2 epimers give one osazone.",
          },
          {
            text: "A ketose whose C3 to C5 match gives the same osazone too.",
            draw: "ketose",
            source: "u13-oz-ketose",
            quote: "If C3 to C5 match, the osazone matches.",
          },
        ],
        example: { source: "u13-oz-differ", quote: "Two sugars give one osazone only if they match from C3 to the end." },
      },
      {
        node: "u13-periodic",
        ideas: [
          {
            text: "Periodic acid cuts a C-C bond when each carbon carries an OH or a carbonyl, one HIO₄ per cut.",
            mark: "each carbon carries an OH or a carbonyl",
            source: "u13-pa-meet",
            quote: "**Periodic acid**, HIO₄, cuts a C-C bond when each of its two carbons carries an OH or a carbonyl. Each cut uses one HIO₄.",
          },
          {
            text: "Each cut gives each carbon one more bond to O: the CHO end and inner CH(OH) give formic acid, a CH₂OH end formaldehyde.",
            source: "u13-pa-gly-pieces",
            quote: "CHO plus one is formic acid, CH(OH) cut twice is formic acid, CH₂OH cut once is formaldehyde.",
          },
          {
            text: "A ketone carbon cut on both sides leaves as CO₂.",
            source: "u13-pa-fru",
            quote: "A ketone carbon cut on both sides gains two bonds to O and leaves as CO₂.",
          },
          {
            text: "A pyranoside gives one formic acid and a furanoside none, which tells ring size.",
            draw: "ring",
            source: "u13-pa-ring",
            quote: "A pyranoside has a run of three C-OH carbons, so it gives one. A furanoside has two, so it gives none.",
          },
        ],
        example: { source: "u13-pa-glc-count", quote: "Every carbon of the chain carries an OH or the carbonyl, so every C-C bond is cut." },
      },
    ],
    mistakes: [
      {
        mistake: "Expecting NaBH₄ to reduce a glycoside.",
        fix: "It cannot open, so there is no carbonyl to reduce.",
        source: "u13-rd-glycoside",
        quote: "A glycoside cannot open in neutral solution, so nothing happens.",
      },
      {
        mistake: "Giving Br₂ water's product for warm HNO₃.",
        fix: "HNO₃ is stronger and oxidizes the CH₂OH end as well.",
        source: "u13-ox-hno3",
        quote: "Warm dilute HNO₃ is strong enough to oxidize the CH₂OH end as well as the CHO.",
      },
      {
        mistake: "Cutting the C1-C2 bond of a methyl glycoside with periodic acid.",
        fix: "C1 carries OCH₃ and the ring O, neither an OH nor a carbonyl.",
        source: "u13-pa-glycoside",
        quote: "C1 carries the OCH₃ and the ring O, and C5 the ring O: neither counts.",
      },
      {
        mistake: "Keeping C2's configuration after a Wohl degradation or in an osazone.",
        fix: "C2 becomes flat, so its configuration is lost.",
        source: "u13-oz-epimer",
        quote: "C2 becomes flat C=N in the osazone, so its configuration is lost.",
      },
    ],
  },
];

export const U13_GUIDE: UnitGuide = {
  unitId: "u13",
  intro:
    "This unit is about sugars: how to read their Fischer and Haworth drawings, and why the ring is a hemiacetal. Then it covers what each reagent does to the chain.",
  stages: STAGES,
  examples: U13_GUIDE_EXAMPLES,
  placeholder: true,
};
