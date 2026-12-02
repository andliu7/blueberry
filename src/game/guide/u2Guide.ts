/**
 * Unit 2's guidebook, the words. Drafts until the owner signs them off.
 *
 * NO NEW CHEMISTRY LIVES HERE. Every idea, every mistake and every example
 * names `source`, a Unit 2 pool entry, and `quote`, words copied exactly from
 * that entry's explanation or its correct option. test/guideU2.test.ts fails
 * a quote the source does not contain, and an idea whose source is not in its
 * own lesson. The `text`, `mistake` and `fix` lines are plain paraphrases of
 * those quotes, nothing more.
 *
 * The drawings are generated: u2Guide.figures.ts, by scripts/guide_u2.py.
 * This file is loaded only when a student opens the Unit 2 guide (index.ts).
 */
import type { GuideStage, UnitGuide } from "./types";
import { U2_GUIDE_EXAMPLES } from "./u2Guide.figures";

const STAGES: readonly GuideStage[] = [
  // 30 Nov 2026 (UNIT-2-PLAN): regrouped into the plan's three stages, each ending on its stage quiz. Lesson blocks moved whole.
  {
    id: "a",
    label: "Stage A",
    title: "Steady charges and which side wins",
    optional: false,
    checkpoint: "u2-quiz-a",
    lessons: [
      {
        node: "u2-induction",
        ideas: [
          {
            text: "A more electronegative atom holds the shared pair closer, so the bond is polar. Induction is that pull passing along the sigma bonds.",
            mark: "passing along the sigma bonds",
            source: "u2t-ind-meet-bond",
            quote: "Induction is that pull passed along a chain of sigma bonds.",
          },
          {
            text: "Every bond the pull crosses weakens it. So if you move the Cl one carbon closer to the acid group, the acid gets stronger.",
            mark: "the acid gets stronger",
            source: "u2t-ind-distance",
            quote: "Induction fades with each bond it passes through.",
          },
          {
            text: "Why is trichloroacetic acid the strongest of the chlorinated acetic acids? At the same distance, every extra electronegative atom adds its own pull, and it has three Cl.",
            mark: "adds its own pull",
            source: "u2t-ind-count",
            quote: "At the same distance, each extra electronegative atom adds to the pull.",
          },
          {
            text: "Induction works on bases too. A withdrawing atom close to N pulls on the lone pair and makes it less available, so the amine is a weaker base.",
            mark: "a weaker base",
            source: "u2t-ind-amine",
            quote: "Induction works on bases too.",
          },
        ],
        example: { source: "u2t-ind-meet-why", quote: "Cl is electronegative and pulls electron density along the sigma bonds." },
      },
      {
        node: "u2-keq-pka",
        ideas: [
          {
            text: "A higher pKa means a weaker acid. Because a weaker acid grips its proton harder, the equilibrium settles on that acid's side.",
            mark: "A higher pKa means a weaker acid",
            source: "u2t-keq-meet-weaker",
            quote: "A higher pKa means a weaker acid, and a weaker acid holds its proton more tightly",
          },
          {
            text: "Look at the acid that forms. The proton ends up wherever it is held more tightly, so if that new acid is the weaker one, the products win.",
            mark: "the products win",
            source: "u2t-keq-ethoxide-phenol",
            quote: "The acid formed is the weaker one.",
          },
          {
            text: "A base wins only when its conjugate acid is weaker than the acid it meets. Otherwise the proton stays where it started.",
            source: "u2t-keq-alkyne-base",
            quote: "A base wins when its conjugate acid is weaker than the acid it meets.",
          },
        ],
        example: { source: "u2t-keq-meet-weaker", quote: "A higher pKa means a weaker acid" },
      },
      {
        node: "u2-energy",
        ideas: [
          {
            text: "A step with a Keq inside the window, 10 to the minus 7 up to 10 to the 7, runs both ways, so some product turns back into reactant.",
            mark: "runs both ways",
            source: "u2e-meet-window",
            quote: "so the step runs both ways",
          },
          {
            text: "A reversible step can lead to a dead end. Since that step runs both ways, the reaction backs out and tries again.",
            source: "u2e-meet-deadend",
            quote: "A reversible step can lead to a dead end.",
          },
          {
            text: "An irreversible step cannot be undone, so once the reaction takes one, there is no way back. It follows that path down the energy graph.",
            mark: "follows that path down the energy graph",
            source: "u2e-first-door",
            quote: "the reaction follows that path down the energy graph",
          },
          {
            text: "Cold steps cannot go back, so the product over the lower hump wins. Warm the reaction and the steps run backwards too. Now the deeper well wins.",
            mark: "the product over the lower hump wins",
            source: "u2e-kinetic-cold",
            quote: "When the reaction is cold and irreversible, the product over the lower hump (kinetic) wins.",
          },
        ],
        example: { source: "u2e-kinetic-cold", quote: "When the reaction is cold and irreversible, the product over the lower hump (kinetic) wins." },
      },
    ],
    mistakes: [
      {
        mistake: "Thinking a far-off Cl helps as much as a near one.",
        fix: "Count the bonds. The pull fades with every one it crosses.",
        source: "u2t-ind-distance",
        quote: "Induction fades with each bond it passes through.",
      },
      {
        mistake: "Reading the pKa gap the wrong way round.",
        fix: "A higher pKa is the weaker acid. The equilibrium rests there because the weaker acid holds its proton more tightly.",
        source: "u2t-keq-meet-weaker",
        quote: "A higher pKa means a weaker acid",
      },
      {
        mistake: "Thinking the product in the deeper well always forms first.",
        fix: "Read the hump for speed and the well for stability. They are two different things.",
        source: "u2e-slip-well",
        quote: "The hump sets how fast a product forms and the well sets how stable it is.",
      },
    ],
  },
  {
    id: "b",
    label: "Stage B",
    title: "Rings that share electrons",
    optional: false,
    checkpoint: "u2-quiz-b",
    lessons: [
      {
        node: "u2-resonance",
        ideas: [
          {
            text: "Resonance forms differ only in where the pi electrons are drawn. The real molecule is one blend, so benzene's six C-C bonds are equal.",
            mark: "one blend",
            source: "u2t-res-meet-lengths",
            quote: "Resonance forms differ only in where the pi electrons are drawn.",
          },
          {
            text: "How can all five carbons of the cyclopentadienyl anion share one charge equally? In a ring of p orbitals the charge runs all the way round.",
            source: "u2t-res-meet-cp",
            quote: "In a ring of five p orbitals it runs all the way round",
          },
          {
            text: "A proton leaves more easily when the base it leaves behind is steady. So acidity comes down to the conjugate base. The more that base spreads its charge, the stronger the acid.",
            mark: "the stronger the acid",
            source: "u2t-res-cp-acid",
            quote: "Acidity follows the conjugate base.",
          },
          {
            text: "Equal bond lengths are the sign of true delocalisation. Benzene's p orbitals overlap all the way round, so its bonds even out. Tub-shaped cyclooctatetraene keeps alternating short and long ones.",
            mark: "its bonds even out",
            source: "u2t-res-lengths-cot",
            quote: "Equal bond lengths are the sign of true delocalisation.",
          },
        ],
        example: { source: "u2t-res-meet-lengths", quote: "all six benzene C-C bonds are equal" },
      },
      {
        node: "u2-huckel",
        ideas: [
          {
            text: "A ring that fails an early test never gets as far as the count, so take the tests in order. Is it cyclic? Does every ring atom have a p orbital? Is it planar? Only then ask whether it holds 4n + 2 π electrons.",
            mark: "4n + 2 π electrons",
            source: "u2-huckel-meet-gate",
            quote: "The ring must be cyclic and have a p orbital on every ring atom. It must be planar, and it must hold 4n + 2 pi electrons.",
          },
          {
            text: "One sp3 carbon breaks the loop, so the ring is nonaromatic.",
            source: "u2-huckel-meet-gate",
            quote: "One sp3 carbon breaks the loop, so the ring is nonaromatic.",
          },
          {
            text: "Flat, with 4n π electrons? That ring is antiaromatic, and it ends up worse off than an open chain.",
            source: "u2-huckel-cbd",
            quote: "A flat ring with 4n pi electrons is antiaromatic.",
          },
          {
            text: "Solve 4n + 2 for n. If you get a fraction, the count fails, so the ring cannot be aromatic.",
            source: "u2-huckel-n-cot",
            quote: "That n is not a whole number, so the count fails.",
          },
          {
            text: "For a Frost circle, draw the ring point down in a circle. Each corner is one π level, and corners at the same height are a matched (degenerate) pair.",
            mark: "a matched (degenerate) pair",
            source: "u2-huckel-meet-frost",
            quote: "Each corner is one pi level, and corners at the same height are a matched (degenerate) pair.",
          },
        ],
        example: { source: "u2-huckel-meet-gate", quote: "One sp3 carbon breaks the loop" },
      },
      {
        node: "u2-charged",
        ideas: [
          {
            text: "Take H⁺ off cyclopentadiene's CH₂ and that carbon keeps a lone pair in a p orbital. The pair joins the loop. Add it to the 4 electrons from the C=C bonds and you have 6, so n = 1 and the anion is aromatic.",
            mark: "a lone pair in a p orbital",
            source: "u2-chg-meet-anion",
            quote: "Remove H+ and that carbon keeps a lone pair in a p orbital. 4 from the C=C bonds plus 2 is 6, so n = 1 and the anion is aromatic.",
          },
          {
            text: "Tropylium can be aromatic with one carbon's p orbital empty. That orbital counts 0 electrons, but it is still a p orbital, so the loop stays unbroken.",
            source: "u2-chg-meet-cation",
            quote: "An empty p orbital counts 0 electrons but keeps the ring of p orbitals unbroken.",
          },
          {
            text: "Judge acidity by the conjugate base. The more stable the base, the stronger the acid. Of the three, only cyclopentadiene gives an aromatic anion, so it is the most acidic.",
            mark: "the stronger the acid",
            source: "u2-chg-acid-pick",
            quote: "Judge an acid by its conjugate base. The more stable the base, the stronger the acid.",
          },
        ],
        example: { source: "u2-chg-meet-anion", quote: "Remove H+ and that carbon keeps a lone pair in a p orbital" },
      },
      {
        node: "u2-annulene",
        ideas: [
          {
            text: "Cyclooctatetraene would be antiaromatic if flat, so it bends into a tub and ends up nonaromatic.",
            mark: "bends into a tub",
            source: "u2-ann-cot",
            quote: "COT would be antiaromatic if flat, so it bends into a tub.",
          },
          {
            text: "Every carbon of an annulene sits in one C=C, so its π count is its ring size. [18]Annulene has 18, which gives n = 4.",
            mark: "its ring size",
            source: "u2-ann-meet-size",
            quote: "An annulene alternates C=C all the way round, so its pi count is its ring size. [18]Annulene has 18, which gives n = 4.",
          },
          {
            text: "Antiaromatic takes two things at once, a 4n count and a flat ring. Only cyclobutadiene in that set has both, which leaves it the one antiaromatic ring.",
            source: "u2-ann-pick-anti",
            quote: "Antiaromatic needs a 4n count and a flat ring.",
          },
          {
            text: "[10]Annulene has the right count, yet it is nonaromatic. Because its inner H atoms clash, the ring cannot lie flat.",
            source: "u2-ann-10",
            quote: "[10]Annulene has the right count but cannot lie flat because of its inner H atoms, so it is nonaromatic.",
          },
        ],
        example: { source: "u2-ann-pick-anti", quote: "Only cyclobutadiene has both" },
      },
      {
        node: "u2-nmr",
        ideas: [
          {
            text: "The ring current deshields H outside an aromatic ring and shields H inside it, because it adds to the field outside the ring and opposes it inside.",
            mark: "deshields H outside",
            source: "u2-nmr-meet-inner",
            quote: "The ring current deshields H outside an aromatic ring and shields H inside it.",
          },
          {
            text: "Aromatic H come at about 6.5 to 8 ppm, downfield of vinylic H. The ring current adds to the field out there, and vinylic H get no such boost.",
            source: "u2-nmr-meet-downfield",
            quote: "Aromatic H, about 6.5 to 8 ppm, sit downfield of vinylic H",
          },
          {
            text: "Cyclooctatetraene's H show up in the vinylic band. Only an aromatic ring has a ring current, so that reading is evidence it is a nonaromatic tub.",
            mark: "evidence it is a nonaromatic tub",
            source: "u2-nmr-cot",
            quote: "COT's H appear in the vinylic band, which is evidence it is a nonaromatic tub.",
          },
        ],
        example: { source: "u2-nmr-cot", quote: "COT's H appear in the vinylic band" },
      },
      {
        node: "u2-hetero",
        ideas: [
          {
            text: "Ask whether the N already has a ring double bond. If it does, that bond is using its p orbital and the pair sits out. If it does not, the pair goes in.",
            mark: "already has a ring double bond",
            source: "u2-het-meet-contrast",
            quote: "Ask one thing of the N, whether it already has a ring double bond. In pyridine it does, so it gives 1 and the pair sits out. In pyrrole it does not, so the pair goes in.",
          },
          {
            text: "Furan's O has two lone pairs but puts only one into the ring. That one is enough for 6 π electrons. The other points out, in the plane.",
            source: "u2-het-furan-pairs",
            quote: "Only one of oxygen's pairs joins the ring, so furan has 6 pi electrons. The other pair points out, in the plane.",
          },
          {
            text: "Pyridine is a base because its pair is outside the π system.",
            source: "u2-het-protonate",
            quote: "Pyridine is a base because its pair is outside the pi system.",
          },
        ],
        example: { source: "u2-het-meet-contrast", quote: "In pyridine it does, so it gives 1 and the pair sits out." },
      },
    ],
    mistakes: [
      {
        mistake: "Picturing benzene flipping between two drawings.",
        fix: "All six bonds are the same length because benzene is one blend the whole time.",
        source: "u2t-res-meet-lengths",
        quote: "The real molecule is one blend",
      },
      {
        mistake: "Counting π electrons before checking every ring atom.",
        fix: "Check every ring atom first. If one is an sp3 CH₂, then the ring is already nonaromatic and there is nothing left to count.",
        source: "u2-ann-cpd-gate",
        quote: "One sp3 CH2 is enough to make the ring nonaromatic before you ever reach the count.",
      },
      {
        mistake: "Calling cyclooctatetraene antiaromatic.",
        fix: "Flat, it would be antiaromatic. It folds into a tub instead and ends up nonaromatic.",
        source: "u2-ann-cot-why",
        quote: "It escapes by folding into a tub, which makes it nonaromatic.",
      },
      {
        mistake: "Treating a cation's empty p orbital as a gap in the loop.",
        fix: "It counts 0 electrons, but it is still a p orbital, so the loop stays unbroken.",
        source: "u2-chg-meet-cation",
        quote: "An empty p orbital counts 0 electrons but keeps the ring of p orbitals unbroken.",
      },
      {
        mistake: "Thinking n = 0 fails the count.",
        fix: "Zero is a whole number, so 2 π electrons is aromatic.",
        source: "u2-chg-c3-cation",
        quote: "2 pi electrons, n = 0, and zero counts as a whole number.",
      },
      {
        mistake: "Counting pyridine's lone pair in the ring.",
        fix: "Its N is already in a C=N bond, and that bond uses the p orbital. So the pair sits in the plane, outside the count.",
        source: "u2-het-pyridine-pair",
        quote: "Pyridine's N is in a C=N bond, so its pair sits in an sp2 orbital in the plane.",
      },
      {
        mistake: "Counting both of furan's oxygen pairs.",
        fix: "Only one of them joins the ring. With that pair in, furan has 6 π electrons.",
        source: "u2-het-furan-pairs",
        quote: "Only one of oxygen's pairs joins the ring, so furan has 6 pi electrons.",
      },
      {
        mistake: "Protonating the imidazole N whose pair is in the ring.",
        fix: "Protonate the pyridine-like N. Its pair sits outside the ring, free to take H⁺.",
        source: "u2-het-imid-base",
        quote: "In imidazole that is the pyridine-like N.",
      },
      {
        mistake: "Expecting the inside H of [18]annulene downfield.",
        fix: "Inside the ring the current shields them, so they sit below 0 ppm.",
        source: "u2-nmr-shielded",
        quote: "[18]annulene's inner H sit below 0 ppm.",
      },
    ],
  },
  {
    id: "c",
    label: "Stage C",
    title: "What a group does, then its name",
    optional: false,
    checkpoint: "u2-quiz-c",
    lessons: [
      // NEW 30 Nov 2026 (UNIT-2-PLAN): phenol acidity. Draft.
      {
        node: "u2-phenol",
        ideas: [
          {
            text: "Ethanol and phenol are both R-OH. What is bonded to the O decides how acidic it is.",
            mark: "What is bonded to the O",
            source: "u2-phen-meet-why",
            quote: "What is bonded to the O decides how acidic it is.",
          },
          {
            text: "Phenoxide's charge lands on the ortho and para carbons. A group sitting on one of those carbons can share it by resonance.",
            source: "u2-phen-meet-reach",
            quote: "Phenoxide's charge lands on the ortho and para carbons.",
          },
          {
            text: "At meta only induction, the pull through the bonds, is left.",
            source: "u2-phen-slip-place",
            quote: "At meta only induction, the pull through the bonds, is left.",
          },
          {
            text: "Phenols with a donor on the ring are less acidic, because the donor concentrates the base's charge.",
            source: "u2-phen-cresol",
            quote: "Phenols with a donor on the ring are less acidic, because the donor concentrates the base's charge.",
          },
        ],
        example: { source: "u2-phen-ald-para", quote: "A withdrawing group at ortho or para can take phenoxide's charge onto itself by resonance." },
      },
      {
        node: "u2-ewg-edg",
        ideas: [
          {
            text: "A lone pair next to a ring can donate into it by resonance. Put OH, OR or NR2 on a ring and you get exactly that.",
            mark: "donate into it by resonance",
            source: "u2t-ewg-meet-anisole",
            quote: "A lone pair next to a ring can donate into it by resonance.",
          },
          {
            text: "A group that pulls through the pi system withdraws by resonance. Ortho and para lose the most density and end up electron poor.",
            source: "u2t-ewg-meet-nitro",
            quote: "A group that pulls through the pi system withdraws by resonance",
          },
          {
            text: "A group on an sp3 carbon cannot reach the pi system, so it works by induction alone.",
            source: "u2t-ewg-cf3",
            quote: "A group on an sp3 carbon cannot reach the pi system, so it works by induction alone.",
          },
          {
            text: "An electrophile is after electrons. Hand it a richer ring, as a donor does, and the reaction speeds up. A withdrawer lowers the density and slows it.",
            source: "u2t-ewg-eas",
            quote: "A donor raises the ring's density and speeds the reaction",
          },
        ],
        example: { source: "u2t-ewg-meet-anisole", quote: "A lone pair next to a ring can donate into it by resonance." },
      },
      {
        node: "u2-nomen",
        ideas: [
          {
            text: "A donor like OCH₃ or OH pushes a lone pair into the ring. Follow the arrows and the negative charge lands on the ortho and para carbons.",
            mark: "ortho and para",
            source: "u2-nom-res-donor",
            quote: "A donor like OCH3 or OH puts negative charge on the ortho and para carbons.",
          },
          {
            text: "An acceptor like NO₂ puts positive charge on the ortho and para carbons and leaves them electron poor. The charge skips the carbons in between. Meta is left as the least poor position.",
            mark: "Meta",
            source: "u2-nom-res-wd",
            quote: "An acceptor like NO2 makes the ortho and para carbons electron poor. Meta is left as the least poor position.",
          },
          {
            text: "Halogens are the exception. They slow the ring (deactivating), yet their lone pairs share into the ring, and that still sends attack ortho and para.",
            mark: "exception",
            source: "u2-nom-eas-halogen",
            quote: "Halogens are the exception. They slow the ring down (deactivating) but still direct ortho and para, because their lone pairs share into the ring.",
          },
          {
            text: "Toluene reacts faster than benzene, and nitrobenzene slower. The CH₃ on toluene donates electrons and activates the ring, while NO₂ is an acceptor that deactivates it.",
            mark: "faster",
            source: "u2-nom-rate",
            quote: "Donors activate the ring, so it reacts faster than benzene.",
          },
          {
            text: "Ortho is 1,2 (next door), meta is 1,3 (one carbon between), para is 1,4 (across the ring).",
            mark: "Ortho is 1,2",
            source: "u2-nom-xylene",
            quote: "Ortho is 1,2 (next door), meta is 1,3 (one carbon between), para is 1,4 (across the ring).",
          },
          {
            text: "Each position word compares exactly two groups, so o, m or p only works with two groups on the ring. With three or more, give each group a number.",
            mark: "give each group a number",
            source: "u2-nom-why-numbers",
            quote: "Use o, m or p only when two groups are on the ring. With three or more, give each group a number.",
          },
          {
            text: "Phenyl is the ring as a branch, C6H5. Benzyl is the ring plus one CH2.",
            mark: "Benzyl",
            source: "u2-nom-benzyl",
            quote: "Phenyl is the ring itself as a branch, C6H5. Benzyl is the ring plus one CH2, C6H5CH2.",
          },
          {
            text: "The principal group (COOH, OH, NH₂) takes C1. Nitro and halogens are only prefixes.",
            mark: "principal group",
            source: "u2-nom-benzoic-subs",
            quote: "The principal group (COOH) takes C1.",
          },
          {
            text: "Phenol is benzene with OH, aniline with NH₂, anisole with OCH₃.",
            source: "u2-nom-phenol",
            quote: "Phenol is benzene with OH, aniline with NH2, anisole with OCH3.",
          },
        ],
        example: { source: "u2-nom-meta", quote: "Count the ring bonds between the two groups. One is ortho, two is meta, three is para." },
      },
      {
        node: "u2-nomen-priority",
        ideas: [
          {
            text: "Each group has a rank, and the highest takes the suffix. The order runs acid, ester, amide, nitrile, aldehyde, ketone, alcohol, amine.",
            mark: "the highest takes the suffix",
            source: "u2t-np-acid",
            quote: "Rank the groups, and the highest takes the suffix.",
          },
          {
            text: "Go whichever way round the ring gives the lowest set of locants, so 2,4 beats 4,6.",
            source: "u2t-np-locants",
            quote: "Then go whichever way round gives the lowest set of locants to the rest",
          },
          {
            text: "If the locants tie, the group first alphabetically gets the lower number.",
            source: "u2t-np-alpha",
            quote: "If they tie, the group that comes first alphabetically gets the lower number.",
          },
        ],
        example: { source: "u2t-np-acid", quote: "the highest takes the suffix" },
      },
    ],
    mistakes: [
      {
        mistake: "Sending the next group meta after a donor.",
        fix: "A donor sends the electrophile ortho and para because that is where its negative charge lands. An acceptor leaves those carbons electron poor, so the electrophile goes meta.",
        source: "u2-nom-eas-donor",
        quote: "Donors direct electrophilic substitution to ortho and para.",
      },
      {
        mistake: "Calling a halogen a meta director because it deactivates.",
        fix: "A halogen's pull slows the ring, but its lone pair still sends the electrophile ortho and para.",
        source: "u2-nom-eas-halogen",
        quote: "Halogens are the exception.",
      },
      {
        mistake: "Naming 4-nitroaniline as an aminonitrobenzene.",
        fix: "NH2 outranks NO2, so aniline is the parent.",
        source: "u2-nom-nitroaniline",
        quote: "The amine outranks nitro, so it is the parent",
      },
      {
        mistake: "Mixing up meta and para.",
        fix: "Count the ring bonds between the groups. Two is meta, three is para.",
        source: "u2-nom-meta",
        quote: "two is meta, three is para",
      },
      {
        mistake: "Using o, m or p on a ring with three groups.",
        fix: "Three groups is one too many for o, m or p. Number the ring instead.",
        source: "u2-nom-why-numbers",
        quote: "An o, m or p name compares exactly two groups.",
      },
      {
        mistake: "Numbering a chlorophenol from the Cl.",
        fix: "When the parent is phenol, the OH carbon is C1.",
        source: "u2-nom-chlorophenol",
        quote: "When the parent is phenol, the OH carbon is C1",
      },
    ],
  },
];

export const U2_GUIDE: UnitGuide = {
  unitId: "u2",
  intro:
    "This unit covers when a ring is aromatic and what that changes. Three tools come first (induction, pKa, energy diagrams). Then the ring: resonance, the four tests, charged rings, annulenes, heterocycles and the NMR signal that proves it. Last comes what a group on the ring does, then what it is called. Each stage ends on a short quiz. Read a stage before its lessons, or come back when one trips you up.",
  stages: STAGES,
  examples: U2_GUIDE_EXAMPLES,
  placeholder: true,
};
