/**
 * Unit 0's guidebook, the words. Drafts until the owner signs them off.
 *
 * Same rule as u1Guide.ts: NO NEW CHEMISTRY LIVES HERE. Every idea, mistake
 * and example caption names `source`, a Unit 0 pool entry, and `quote`, words
 * copied exactly from that entry's explanation or its correct option.
 * test/guideU0.test.ts fails a quote the source does not contain, and an idea
 * whose source is not in its own chapter's pool.
 *
 * The drawings are generated: u0Guide.figures.ts, by scripts/u0_pools.py.
 *
 * Three stages, matching the story: the bench (chapter 1), the Orgo I review
 * (chapters 2 to 8, closed by the test out quiz), and the peek at Orgo II
 * (chapter 9, the map). Each lesson is a chapter's practice node.
 */
import type { GuideStage, UnitGuide } from "./types";
import { U0_GUIDE_EXAMPLES } from "./u0Guide.figures";

const STAGES: readonly GuideStage[] = [
  {
    id: "bench",
    label: "Chapter 1",
    title: "Your lab bench",
    optional: false,
    checkpoint: null,
    lessons: [
      {
        node: "u0-controls",
        ideas: [
          {
            text: "An alcohol is an O-H on an sp³ carbon, so look for an O that carries an H. Tap that group to pick it.",
            mark: "an O-H on an sp³ carbon",
            source: "u0-ctl-tap",
            quote: "An alcohol is an O-H on an sp³ carbon.",
          },
          {
            text: "A formula counts every atom. More bonds between two carbons leaves room for fewer H, because each carbon still makes only four bonds.",
            source: "u0-ctl-match",
            quote: "More bonds between two carbons leaves room for fewer H, because each carbon still makes only four bonds.",
          },
          {
            text: "Ethanol is two carbons with an O-H on the end, and that O-H is what makes it an alcohol. You build it on the sketchpad.",
            source: "u0-ctl-draw",
            quote: "two carbons with an O-H on the end",
          },
        ],
        example: { source: "u0-ctl-draw", quote: "two carbons with an O-H on the end" },
      },
    ],
    mistakes: [
      {
        mistake: "Calling any molecule with an O in it an alcohol.",
        fix: "An alcohol needs an O-H on an sp³ carbon, so an O with no H on it does not count.",
        source: "u0-ctl-tap",
        quote: "An alcohol is an O-H on an sp³ carbon.",
      },
      {
        mistake: "Drawing the O between the two carbons.",
        fix: "That is dimethyl ether, because its O sits between the carbons. Ethanol keeps its O-H on the end.",
        source: "u0-ctl-draw",
        quote: "an O-H on the end",
      },
      {
        mistake: "Giving ethene and ethyne the same H count as ethane.",
        fix: "Each extra bond between the carbons takes the place of two H, since every carbon still stops at four bonds.",
        source: "u0-ctl-match",
        quote: "because each carbon still makes only four bonds",
      },
    ],
  },
  {
    id: "review",
    label: "Chapters 2 to 8",
    title: "Orgo I review",
    optional: false,
    checkpoint: "u0-check",
    lessons: [
      {
        node: "u0-bonding",
        ideas: [
          {
            text: "Formal charge is the valence electrons an atom brought, minus the electrons it owns, so an atom that owns one extra electron is minus 1.",
            mark: "minus the electrons it owns",
            source: "u0-bond-fc-nh4",
            quote: "Formal charge is valence electrons minus the electrons the atom owns.",
          },
          {
            text: "A neutral O makes two bonds and keeps two lone pairs, because two bonds use 2 of its 6 valence electrons.",
            source: "u0-bond-lp-water",
            quote: "Neutral O makes two bonds and keeps two lone pairs",
          },
          {
            text: "Three bonds use 3 of nitrogen's 5 valence electrons. The last 2 stay as one lone pair, so a neutral N makes three bonds and keeps one pair.",
            source: "u0-bond-lp-nh3",
            quote: "Neutral N makes three bonds and keeps one lone pair, since three bonds use 3 of its 5 valence electrons.",
          },
        ],
        example: { source: "u0-bond-fc-nh4", quote: "so it is +1" },
      },
      {
        node: "u0-resonance",
        ideas: [
          {
            text: "Resonance contributors keep every atom in place. Only electrons move, which is why the drawings are one molecule.",
            mark: "Only electrons move",
            source: "u0-res-moves",
            quote: "so only electrons move, and the ones that move are lone pairs and pi bonds.",
          },
          {
            text: "In acetate both O atoms share the charge, which makes it a stable base.",
            source: "u0-res-where",
            quote: "Both O atoms share the charge, which is why acetate is a stable base.",
          },
          {
            text: "Resonance needs a pi bond right next to the charge, since that is where the pair can move.",
            source: "u0-res-which",
            quote: "Resonance needs a pi bond next to the charge.",
          },
        ],
        example: { source: "u0-res-count", quote: "the minus on one O or on the other" },
      },
      {
        node: "u0-acids",
        ideas: [
          {
            text: "Lower pKa means a stronger acid, because it gives up its H⁺ more easily.",
            mark: "Lower pKa",
            source: "u0-acid-sort",
            quote: "A lower pKa means a stronger acid.",
          },
          {
            text: "A conjugate base is the acid with one H⁺ taken off, so acetic acid's is acetate.",
            source: "u0-acid-cb-acetic",
            quote: "A conjugate base is the acid minus one H⁺.",
          },
          {
            text: "Acid and base react toward the weaker acid and the weaker base, so compare the pKa on each side.",
            source: "u0-acid-equilibrium",
            quote: "Acid and base react toward the weaker acid and weaker base.",
          },
        ],
        example: { source: "u0-acid-stronger", quote: "acetate shares its charge over two O atoms" },
      },
      {
        node: "u0-nuc-elec",
        ideas: [
          {
            text: "A nucleophile gives a pair of electrons, so look for a lone pair.",
            mark: "gives a pair of electrons",
            source: "u0-ne-hydroxide",
            quote: "A nucleophile gives a pair of electrons.",
          },
          {
            text: "An electrophile is electron poor, like the delta plus carbon of a C-Br bond, where Br pulls the shared pair away.",
            source: "u0-ne-ch3br",
            quote: "An electrophile is electron poor.",
          },
          {
            text: "In every aldehyde and ketone, the carbonyl carbon is the electrophile, because O pulls on the C=O.",
            source: "u0-ne-acetone",
            quote: "The carbonyl carbon is the electrophile in every aldehyde and ketone, because O pulls on the C=O and leaves it delta plus.",
          },
        ],
        example: { source: "u0-ne-ch3br", quote: "the carbon is delta plus" },
      },
      {
        node: "u0-arrows",
        ideas: [
          {
            text: "A curved arrow always starts at electrons, either a lone pair or a bond, because it shows where electrons move.",
            mark: "starts at electrons",
            source: "u0-arr-tail",
            quote: "An arrow always starts at electrons, either a lone pair or a bond, because arrows show where electrons move.",
          },
          {
            text: "One full arrowhead moves two electrons, which is one bond's worth.",
            source: "u0-arr-means",
            quote: "A curved arrow with a full head moves two electrons",
          },
          {
            text: "The leaving group takes the bond's two electrons with it, so bromide leaves with a minus.",
            source: "u0-arr-second",
            quote: "so bromide leaves holding both electrons",
          },
        ],
        example: { source: "u0-arr-product", quote: "One makes a new C-O bond while the other breaks the C-Br bond" },
      },
      {
        node: "u0-subst-elim",
        ideas: [
          {
            text: "First, count the carbons bonded to the carbon that holds the leaving group, since that count is the carbon's class.",
            mark: "count the carbons",
            source: "u0-se-degree",
            quote: "Count the carbons bonded to the carbon that holds the leaving group, because that count is the class.",
          },
          {
            text: "Nothing blocks the backside of a methyl or 1° carbon. Give it a strong nucleophile and it goes SN2.",
            source: "u0-se-methyl",
            quote: "Methyl and 1° carbons with a strong nucleophile react by SN2",
          },
          {
            text: "A 3° carbon with a strong base goes E2, because three carbons block the backside.",
            source: "u0-se-e2",
            quote: "A strong base on a 3° carbon means E2, because three carbons block the backside.",
          },
          {
            text: "A 3° carbon with a weak nucleophile goes SN1. The leaving group leaves first, so a 3° cation forms before water adds.",
            mark: "The leaving group leaves first",
            source: "u0-se-sn1",
            quote: "the leaving group goes first (SN1)",
          },
        ],
        example: { source: "u0-se-e2", quote: "The base pulls a beta H as Br leaves" },
      },
      {
        node: "u0-stereo",
        ideas: [
          {
            text: "A stereocentre is a carbon holding four different groups, so a carbon with two identical groups is not one.",
            mark: "four different groups",
            source: "u0-st-count",
            quote: "A stereocentre is a carbon with four different groups.",
          },
          {
            text: "Rank the groups by the atomic number of the attached atom, so O beats C.",
            source: "u0-st-priority",
            quote: "rank by the atomic number of the atom attached",
          },
          {
            text: "The mirror image of an R centre is S, because reflecting it reverses the turn.",
            source: "u0-st-mirror",
            quote: "The mirror image of an R centre is S, because reflecting it reverses the turn.",
          },
          {
            text: "On an alkene, compare the top group on each carbon, since CIP ranking picks them. Opposite sides is E. Same side is Z.",
            mark: "Same side is Z",
            source: "u0-st-ez",
            quote: "Opposite sides is E, and same side is Z.",
          },
        ],
        example: { source: "u0-st-mirror", quote: "The two are enantiomers." },
      },
    ],
    mistakes: [
      {
        mistake: "Starting an arrow on the atom under attack.",
        fix: "Arrows start at electrons and end where the new bond forms, because they track electrons, not atoms.",
        source: "u0-arr-tail",
        quote: "An arrow always starts at electrons",
      },
      {
        mistake: "Drawing resonance by moving an atom.",
        fix: "Keep the skeleton still, since contributors have the same atoms joined the same way. Move only lone pairs and pi bonds.",
        source: "u0-res-moves",
        quote: "so only electrons move, and the ones that move are lone pairs and pi bonds.",
      },
      {
        mistake: "Picking the acid with the bigger pKa as the stronger one.",
        fix: "It is the other way round. The acid that gives up its H⁺ more easily has the lower pKa, and it is the stronger one.",
        source: "u0-acid-stronger",
        quote: "A lower pKa means a stronger acid.",
      },
      {
        mistake: "Calling a 3° bromide with a strong base an SN2.",
        fix: "The crowded 3° carbon blocks backside attack, so a strong base pulls off a beta H instead. That is E2.",
        source: "u0-se-e2",
        quote: "A strong base on a 3° carbon means E2, because three carbons block the backside.",
      },
    ],
  },
  {
    id: "preview",
    label: "Chapter 9",
    title: "Orgo II preview",
    optional: false,
    checkpoint: null,
    lessons: [
      {
        node: "u0-preview",
        ideas: [
          {
            text: "In the Diels-Alder both new bonds form at once, so a diene and a C=C close into a six-membered ring in one step.",
            mark: "in one step",
            source: "u0-pv-u1",
            quote: "The Diels-Alder joins a diene and a C=C into a cyclohexene in one step.",
          },
          {
            text: "Benzene is aromatic because its flat ring of p orbitals holds six pi electrons, and that makes it extra stable.",
            source: "u0-pv-u2",
            quote: "Benzene is aromatic",
          },
          {
            text: "Amines add to a carbonyl carbon and water leaves, giving an imine, so the C=O becomes a C=N.",
            source: "u0-pv-u7",
            quote: "Amines add to the carbonyl carbon and water leaves, giving an imine.",
          },
        ],
        example: { source: "u0-pv-u1", quote: "joins a diene and a C=C into a cyclohexene" },
      },
    ],
    mistakes: [
      {
        mistake: "Expecting benzene to add Br₂ the way an alkene does.",
        fix: "Aromatic rings substitute, since adding would cost them their aromaticity. Br replaces an H and the ring stays aromatic.",
        source: "u0-pv-u3",
        quote: "Aromatic rings substitute instead of adding",
      },
      {
        mistake: "Counting every carbon of open-chain glucose as a stereocentre.",
        fix: "Only C2 to C5 hold four different groups, so only they are stereocentres.",
        source: "u0-pv-u13",
        quote: "C2 to C5 each hold four different groups.",
      },
      {
        mistake: "Thinking an amine needs a charge to act as a base.",
        fix: "The lone pair on N is enough, because a base only needs a pair to give.",
        source: "u0-pv-u10",
        quote: "Amines are bases because N keeps one lone pair.",
      },
    ],
  },
];

export const U0_GUIDE: UnitGuide = {
  unitId: "u0",
  intro:
    "Unit 0 shows you how the lessons work and goes back over the Orgo I ideas every later unit leans on. Each chapter is a page of Bloom's notebook, and the end gives you a first look at Orgo II.",
  stages: STAGES,
  examples: U0_GUIDE_EXAMPLES,
  placeholder: true,
};
