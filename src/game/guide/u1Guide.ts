/**
 * Unit 1's guidebook, the words. Drafts until the owner signs them off.
 *
 * NO NEW CHEMISTRY LIVES HERE. Every idea, every mistake and every example
 * caption names `source`, a Unit 1 pool entry or lesson question, and
 * `quote`, words copied exactly from that entry's explanation or its correct
 * option. test/guideU1.test.ts fails a quote the source does not contain, and
 * an idea whose source is not in its own lesson. The `text`, `mistake` and
 * `fix` lines are plain paraphrases of those quotes, nothing more.
 *
 * The drawings are generated: u1Guide.figures.ts, by scripts/guide_u1.py.
 */
import type { GuideStage, UnitGuide } from "./types";
import { U1_GUIDE_EXAMPLES } from "./u1Guide.figures";

const STAGES: readonly GuideStage[] = [
  {
    id: "a",
    label: "Stage A",
    title: "Allylic stability",
    optional: false,
    checkpoint: "u1-quiz-a",
    lessons: [
      {
        node: "u1-allylic",
        ideas: [
          {
            text: "The middle carbon of the allyl cation keeps four bonds in every contributor, so only the two ends, C1 and C3, ever hold the charge.",
            mark: "C1 and C3",
            source: "u1-allylic-where",
            quote: "the two END carbons share the charge",
          },
          {
            text: "Allylic means the charged carbon sits right next to a C=C. Put the charge on the C=C carbon itself, or one carbon further away, and no pi pair can reach it. That charge gets no resonance.",
            source: "u1-allylic-pick",
            quote: "In both, no pi pair can reach the empty orbital",
          },
          {
            text: "Contributors differ only in where the electrons are drawn. Atoms never move, so the real ion is one blend of the drawings, not a switch between them.",
            source: "u1-allylic-moves",
            quote: "The atoms stay put, so the real species does not switch between drawings",
          },
        ],
        example: { source: "u1-allylic-moves", quote: "The atoms stay put" },
      },
      {
        node: "u1-rank-cation",
        ideas: [
          {
            text: "When substitution ties, resonance breaks the tie, which is why a 3° allylic cation beats a 3° alkyl one.",
            mark: "resonance breaks the tie",
            source: "u1-cat-3allyl-vs-3",
            quote: "When substitution ties, resonance breaks the tie, so a 3° allylic cation beats a 3° alkyl one.",
          },
          {
            text: "Count the carbons on the charged carbon, since each one feeds the empty p orbital. The order is 3° > 2° > 1° > methyl.",
            mark: "3° > 2° > 1° > methyl",
            source: "u1-cat-ladder-alkyl",
            quote: "each one donates into the empty p orbital by hyperconjugation. That gives 3° > 2° > 1° > methyl.",
          },
          {
            text: "Score every cation twice, once for resonance and once for substitution. The one that matches the rest on both and beats them on one is the most stable.",
            mark: "once for resonance and once for substitution",
            source: "u1-cat-count-both",
            quote: "The most stable one is at least as good as the rest on both. It is also better on one.",
          },
          // ADDED 3 Nov (Unit 1 review suggestion 4): the cation half of the side-by-side rule, to sit
          // against the radical line below. It names no ranking of 1° allylic against 2° (owner, 17 Oct).
          {
            text: "An empty orbital gains a lot from alkyl donation, so substitution counts for a lot on a cation.",
            mark: "gains a lot from alkyl donation",
            source: "u1-cat-hyperconj",
            quote: "An empty orbital gains a lot from that donation, and substitution counts for a lot on a cation.",
          },
        ],
        example: { source: "u1-cat-3allyl-vs-3", quote: "so a 3° allylic cation beats a 3° alkyl one" },
      },
      {
        node: "u1-rank-anion",
        ideas: [
          {
            text: "For carbanions the alkyl trend flips to methyl > 1° > 2° > 3°, because alkyl groups push density onto a carbon that already holds a lone pair.",
            mark: "the alkyl trend flips",
            source: "u1-ani-flip",
            quote: "For a carbanion the alkyl trend flips to methyl > 1° > 2° > 3°. Each alkyl group pushes density onto a carbon that already holds a lone pair.",
          },
          {
            text: "Spreading a charge helps whatever its sign, so resonance steadies an anion the same way it steadies a cation.",
            source: "u1-ani-ring",
            quote: "Resonance helps an anion the same way it helps a cation.",
          },
          {
            text: "More s character in the lone pair's orbital steadies it, because s electrons sit closer to the nucleus. The order is sp > sp2 > sp3.",
            mark: "sp > sp2 > sp3",
            source: "u1-ani-why-sp",
            quote: "s electrons sit closer to the nucleus. The order is sp > sp2 > sp3.",
          },
        ],
        example: { source: "u1-ani-flip", quote: "For a carbanion the alkyl trend flips" },
      },
      {
        node: "u1-rank-radical",
        ideas: [
          {
            text: "Allylic and benzylic resonance beats substitution for radicals, which is why a benzylic radical beats a 3° alkyl one.",
            mark: "resonance beats substitution",
            source: "u1-rad-benzyl-vs-3",
            quote: "For radicals, allylic and benzylic resonance beats substitution",
          },
          {
            text: "Radicals differ from cations because alkyl groups help an empty orbital a lot and a half-filled one only a little.",
            mark: "a half-filled one only a little",
            source: "u1-rad-vs-cation",
            quote: "Alkyl groups help an empty orbital a lot, a half-filled one only a little.",
          },
          {
            text: "Radicals are electron poor, so they follow the cation trend of 3° > 2° > 1° > methyl.",
            mark: "3° > 2° > 1° > methyl",
            source: "u1-rad-trend",
            quote: "Radicals are electron poor, so they follow the cation trend of 3° > 2° > 1° > methyl.",
          },
        ],
        example: { source: "u1-rad-benzyl-vs-3", quote: "a benzylic radical is more stable than a 3° alkyl one" },
      },
    ],
    mistakes: [
      {
        mistake: "Calling a vinyl cation allylic.",
        fix: "A vinyl cation's empty orbital sits at right angles to the pi bond. The C=C has to be NEXT to the charged carbon, not carry the charge.",
        source: "u1-cat-vinyl",
        quote: "A C=C helps only when it is NEXT to the charged carbon.",
      },
      {
        mistake: "Using the cation ladder for a carbanion.",
        fix: "Alkyl groups help cations but hurt anions, since donation fills an empty orbital and crowds a lone pair.",
        source: "u1-qa-shared-rule",
        quote: "Alkyl groups help cations but hurt anions",
      },
      {
        mistake: "Counting a methyl on a carbon that never carries the charge.",
        fix: "Draw the contributors first, then count. A methyl only helps on a carbon that carries the charge.",
        source: "u1-cat-middle-methyl",
        quote: "Draw the contributors before you count",
      },
    ],
  },
  {
    id: "b",
    label: "Stage B",
    title: "Adding to dienes",
    optional: false,
    checkpoint: "u1-quiz-b",
    lessons: [
      {
        node: "u1-12v14",
        ideas: [
          {
            text: "The nucleophile can land on either charged carbon, which is why one cation gives two products. C2 gives the 1,2 product and C4 the 1,4 product.",
            mark: "either charged carbon",
            source: "u1-12v14-which-carbon",
            quote: "C2 gives the 1,2 product, C4 the 1,4 product",
          },
          {
            text: "H⁺ adds to an END carbon of the diene, because that is the move that leaves an allylic cation.",
            source: "u1-12v14-protonate",
            quote: "Protonate an END carbon of the diene",
          },
          {
            text: "In 1,4 addition the nucleophile takes the charge at the far end, and that pushes the C=C into the middle, C2=C3.",
            mark: "the middle, C2=C3",
            source: "u1-12v14-pick-14",
            quote: "The double bond moves to C2=C3",
          },
        ],
        example: { source: "u1-allylic-draw-cation", quote: "C2 and C4 share the charge" },
      },
      {
        node: "u1-kvt",
        ideas: [
          {
            text: "The thermodynamic product is the most stable one. It takes over when the reaction is warm and reversible, because only then can products go back and re-sort.",
            mark: "warm and reversible",
            source: "u1-kvt-define-conditions",
            quote: "It takes over when the reaction is warm and reversible",
          },
          {
            text: "The kinetic product has the lowest barrier, so it forms fastest.",
            source: "u1-kvt-define-kinetic",
            quote: "The kinetic product has the lowest barrier (lowest transition state), so it forms fastest.",
          },
        ],
        example: {
          source: "u1-kvt-draw-warm",
          quote: "Warm and reversible gives the thermodynamic product",
        },
      },
      {
        node: "u1-energy-diagram",
        ideas: [
          {
            text: "On the diagram, hump height tells you speed and well depth tells you stability, so the two can point at different products.",
            mark: "hump height tells you speed",
            source: "u1-ed-disagree",
            quote: "TS height tells you speed and product depth tells you stability.",
          },
          {
            text: "Warm gives the thermodynamic product and cold the kinetic one. When those are different compounds, cooling the flask changes which one is major.",
            source: "u1-ed-switch",
            quote: "Warm gives the thermodynamic product, and cold gives the kinetic one",
          },
        ],
        example: { source: "u1-ed-faster", quote: "the lower hump forms its product faster" },
      },
      {
        node: "u1-hx-dienes",
        ideas: [
          {
            text: "On a real diene, protonate the end carbon that leaves the best allylic cation, because the most stable cation forms fastest.",
            mark: "the best allylic cation",
            source: "u1-hx-isoprene-site",
            quote: "leaves the best allylic cation, because the most stable cation forms fastest.",
          },
          {
            text: "Call the thermodynamic product by alkene substitution. It is the product whose C=C carries more carbons, since a more substituted alkene is more stable.",
            mark: "alkene substitution",
            source: "u1-hx-label-thermo",
            quote: "Call the thermodynamic product by alkene substitution. It is the product whose C=C carries more carbons, since a more substituted alkene is more stable.",
          },
          {
            text: "This allylic cation is symmetric, so its two charged ends are the same. 1,2 and 1,4 addition give the same product.",
            source: "u1-hx-chd",
            quote: "This allylic cation is symmetric, so its two charged ends are the same. 1,2 and 1,4 addition give the same product.",
          },
        ],
        example: { source: "u1-hx-draw-isoprene-cold", quote: "Cold gives the kinetic, 1,2 product from the best cation" },
      },
      {
        node: "u1-x2",
        ideas: [
          {
            text: "Br₂ and Cl₂ add 1,2 or 1,4 through the same allylic cation as HX, because X⁺ on C1 leaves the charge shared by C2 and C4.",
            mark: "the same allylic cation",
            source: "u1-x2-pick-14",
            quote: "X2 adds 1,2 or 1,4 through the same allylic cation as HX",
          },
          {
            text: "The temperature rule is the same as for HX, so cold gives the 1,2 dihalide.",
            mark: "the 1,2 dihalide",
            source: "u1-x2-cold-cl",
            quote: "The temperature rule is the same as for HX, so cold gives the 1,2 (kinetic) dihalide.",
          },
          {
            text: "Count equivalents, because one Br₂ saturates one C=C. Two Br₂ saturate both C=C bonds.",
            mark: "both C=C bonds",
            source: "u1-x2-two-equiv",
            quote: "Two Br2 saturate both C=C bonds",
          },
        ],
        example: { source: "u1-x2-draw-warm", quote: "warm and reversible gives the 1,4 dibromide" },
      },
    ],
    mistakes: [
      {
        mistake: "Assuming 1,4 is always the major product when it is warm.",
        fix: "Count the carbons on each product's C=C instead. The more substituted alkene is the more stable product.",
        source: "u1-qb-rule",
        quote: "Decide the thermodynamic product by alkene substitution. The more substituted alkene is the more stable one, whichever label it has.",
      },
      {
        mistake: "Putting H⁺ on a middle carbon.",
        fix: "Protonate an end carbon, because only that leaves a cation next to the other C=C.",
        source: "u1-12v14-protonate",
        quote: "Protonate an END carbon of the diene",
      },
      {
        mistake: "Reading speed off how deep a product's well is.",
        fix: "Well depth only tells you how stable the product is. The rate comes from the forward barrier, start to transition state.",
        source: "u1-ed-gap",
        quote: "The forward barrier, from the start to the transition state, sets the rate",
      },
    ],
  },
  {
    id: "c",
    label: "Stage C",
    title: "Bromination with NBS",
    optional: true,
    checkpoint: "u1-quiz-c",
    lessons: [
      {
        node: "u1-nbs",
        ideas: [
          {
            text: "NBS holds Br₂ at a trace. Adding across the C=C takes a lot of Br₂, so the C=C survives.",
            mark: "the C=C survives",
            source: "u1-cd-nbs-why",
            quote: "NBS holds Br2 at a trace.",
          },
          {
            text: "The allylic C-H breaks first because the radical it leaves spreads over two carbons.",
            mark: "spreads over two carbons",
            source: "u1-cd-nbs-weakest",
            quote: "The allylic C-H breaks first because the neighbouring pi bond spreads the radical it leaves over two carbons",
          },
          {
            text: "Light or a peroxide will do, since either one starts the same chain.",
            mark: "the same chain",
            source: "u1-cd-nbs-initiator",
            quote: "Light and ROOR are interchangeable initiators.",
          },
        ],
        example: { source: "u1-cd-nbs-draw-cyclohexene", quote: "NBS swaps an allylic H for Br and leaves the C=C in place" },
      },
      {
        node: "u1-nbs-practice",
        ideas: [
          {
            text: "Both ends of the allylic radical take Br, so two products appear only when those ends differ.",
            mark: "Both ends",
            source: "u1-cd-nbsp-cyclohexene-count",
            quote: "Two products only appear when the radical's two ends differ.",
          },
          {
            text: "Ring or chain makes no difference. Any sp3 carbon bonded to a C=C carbon is allylic, because all that counts is the pi bond next door.",
            source: "u1-cd-nbsp-mch-sites",
            quote: "An allylic carbon is any sp3 carbon bonded to a C=C carbon, ring or chain.",
          },
        ],
        example: { source: "u1-cd-qc-hexene-count", quote: "3-bromohex-1-ene and 1-bromohex-2-ene" },
      },
    ],
    mistakes: [
      {
        mistake: "Reaching for a bottle of Br₂.",
        fix: "Concentrated Br₂ adds across the C=C, which is why NBS keeps it dilute.",
        source: "u1-cd-qc-high-br2",
        quote: "With Br2 concentrated, addition across the alkene outruns the radical chain",
      },
      {
        mistake: "Drawing one product and stopping.",
        fix: "Draw both contributors of the allylic radical first, because Br can land on either end.",
        source: "u1-cd-nbsp-hexene-shifted",
        quote: "Draw both contributors of the allylic radical, because Br can land on either end.",
      },
      {
        mistake: "Thinking a peroxide changes the product.",
        fix: "The initiator only starts the chain. Swap light for a peroxide and the products stay the same.",
        source: "u1-cd-qc-peroxide",
        quote: "So swapping light for peroxide leaves the chain and the products the same",
      },
    ],
  },
  {
    id: "d",
    label: "Stage D",
    title: "The Diels-Alder",
    optional: false,
    checkpoint: "u1-quiz-d",
    lessons: [
      {
        node: "u1-mo",
        ideas: [
          {
            text: "Mixing orbitals never creates or destroys any, so n p orbitals make n π MOs. Butadiene's four p orbitals give four.",
            mark: "n π MOs",
            source: "u1-cd-mo-count",
            quote: "So n p orbitals make n pi MOs, and butadiene's four p orbitals give four",
          },
          {
            text: "ψk has k minus one nodes, so each step up the ladder adds one node.",
            source: "u1-cd-mo-hex-homo",
            quote: "ψk has k minus one nodes.",
          },
          {
            text: "The longer the conjugation, the smaller the HOMO to LUMO gap, so the absorbed wavelength gets longer.",
            source: "u1-cd-mo-gap",
            quote: "Longer conjugation means a smaller HOMO to LUMO gap",
          },
        ],
        example: { source: "u1-cd-mo-bd-homo", quote: "the HOMO is ψ2 (one node) and the LUMO is ψ3 (two nodes)" },
      },
      {
        node: "u1-da",
        ideas: [
          {
            text: "Diene plus an alkene dienophile give a cyclohexene in one step. An alkyne keeps one extra C=C because only one of its pi bonds reacts.",
            mark: "a cyclohexene in one step",
            source: "u1-cd-da-ring",
            quote: "a diene and an alkene dienophile give a cyclohexene in one step",
          },
          {
            text: "It is concerted, with one transition state and no intermediate, so there is no cation or radical to rank.",
            mark: "one transition state and no intermediate",
            source: "u1-cd-da-concerted",
            quote: "The Diels-Alder is concerted, with one transition state and no intermediate.",
          },
          {
            text: "The diene's filled HOMO meets the dienophile's empty LUMO, in phase, so both ends can bond at once.",
            mark: "the dienophile's empty LUMO",
            source: "u1-cd-da-orbitals",
            quote: "A filled orbital meets an empty one, the diene's HOMO and the dienophile's LUMO.",
          },
        ],
        example: { source: "u1-cd-da-draw-acrolein", quote: "The new C=C goes where the diene's single bond was" },
      },
      {
        node: "u1-dienes",
        // The bridged-product idea moved to u1-da-stereo with its drawing (24 Oct, audit 23 Oct close behind).
        ideas: [
          {
            text: "Check the shape first, because the diene must be s-cis to react. Locked s-cis is fastest, free rotation is fine, and locked s-trans is out.",
            mark: "shape first",
            source: "u1-cd-dienes-fastest",
            quote: "Check the shape first, because the diene must be s-cis to react. Locked s-cis is fastest, free rotation is fine, and locked s-trans is out.",
          },
          {
            text: "If a diene cannot reach s-cis, its two ends never reach the dienophile together, and no donor group can rescue it.",
            source: "u1-cd-dienes-edg-locked",
            quote: "A diene that cannot reach s-cis does not react, whatever its donor groups",
          },
        ],
        example: { source: "u1-cd-dienes-draw-dmb", quote: "its middle single bond becomes the ring's C=C" },
      },
      {
        node: "u1-dienophiles",
        ideas: [
          {
            text: "Withdrawing groups (C=O, CN, NO₂) on the dienophile lower its LUMO, which brings it closer to the diene's HOMO and speeds the reaction.",
            mark: "Withdrawing groups",
            source: "u1-cd-phile-fastest",
            quote: "Withdrawing groups (C=O, CN, NO2) on the dienophile lower its LUMO",
          },
          {
            text: "A donor on the dienophile slows it, because it raises the LUMO away from the diene's HOMO.",
            source: "u1-cd-phile-fastest",
            quote: "A donor on the dienophile slows it.",
          },
        ],
        example: { source: "u1-cd-phile-draw-acrylonitrile", quote: "ends up as a substituent on the new ring" },
      },
      {
        node: "u1-da-predict",
        ideas: [
          {
            text: "Join the diene's δ− end to the dienophile's δ+ end. That is why a 1-substituted diene gives the 1,2 product on the ring (ortho) and a 2-substituted diene gives 1,4 (para).",
            mark: "Join the diene's δ− end to the dienophile's δ+ end",
            source: "u1-cd-pred-ortho-acrolein",
            quote: "Join the diene's δ− end to the dienophile's δ+ end.",
          },
          {
            text: "Working backward, the ring's C=C was the diene's C2-C3, since that is where the forward reaction put it.",
            source: "u1-cd-pred-which-bond",
            quote: "Working backward, the ring C=C was diene C2-C3.",
          },
          {
            text: "Then find the C=C and cut the two σ bonds across from it, because those are the bonds the reaction made.",
            source: "u1-cd-pred-retro-cn",
            quote: "Find the C=C, then cut the two sigma bonds across from it",
          },
        ],
        example: { source: "u1-cd-pred-draw-para", quote: "A 2-substituted diene gives the 1,4 product on the ring, para" },
      },
      {
        node: "u1-da-stereo",
        ideas: [
          {
            text: "The addition is suprafacial and concerted. So cis stays cis and trans stays trans.",
            mark: "cis stays cis and trans stays trans",
            source: "u1-cd-st-cis",
            quote: "The addition is suprafacial and concerted. So cis stays cis and trans stays trans.",
          },
          {
            text: "Exo is the more stable adduct, yet endo forms faster. Tucked under the diene, the endo approach gets extra orbital overlap, which lowers its barrier.",
            mark: "endo forms faster",
            source: "u1-cd-st-endo",
            quote: "That extra orbital overlap lowers the barrier. So endo forms faster, though exo is more stable.",
          },
          {
            text: "A cyclic diene gives a bridged bicycle, because its extra ring atoms link diene C1 to C4. A cyclic dienophile gives a fused one.",
            source: "u1-cd-st-bridged",
            quote: "A cyclic diene gives a bridged bicycle, because its extra ring atoms link diene C1 to C4. A cyclic dienophile gives a fused one.",
          },
        ],
        example: { source: "u1-cd-3d-maleate", quote: "A cis maleate gives a cis diester" },
      },
      {
        node: "u1-da-3d",
        ideas: [
          {
            text: "The ring keeps the dienophile's cis or trans relationship, because both new bonds form on one face at once.",
            mark: "keeps the dienophile's cis or trans relationship",
            source: "u1-cd-3d-fumarate",
            quote: "the ring keeps the dienophile's cis or trans relationship",
          },
          {
            text: "Nothing in a flask of achiral reagents can tell the two faces apart. A chiral product made there comes out racemic.",
            source: "u1-cd-3d-one-centre",
            quote: "A chiral product from achiral reagents is racemic. Each face of the dienophile is equally open to attack.",
          },
          {
            text: "In a norbornene, exo points toward the CH₂ bridge and endo sits under the C=C bridge, so each label names one face of the ring.",
            source: "u1-cd-3d-endo-where",
            quote: "In a norbornene, exo is syn to the CH2 bridge, endo is under the C=C bridge.",
          },
        ],
        example: { source: "u1-cd-3d-trans-racemate", quote: "A racemate is an equal mix of two mirror-image molecules. A chiral product from achiral starting materials forms as one." },
      },
      {
        node: "u1-ied",
        ideas: [
          {
            text: "Inverse demand swaps the roles. Because the groups have swapped partners, the electron-rich alkene donates and the diene accepts.",
            mark: "the diene accepts",
            source: "mcq-ied-roles",
            quote: "alkene HOMO to diene LUMO. That is inverse demand.",
          },
          {
            text: "Donating groups raise the diene's HOMO, and withdrawing groups lower the dienophile's LUMO. Swap each group onto the other partner and a different gap closes. Now the alkene's HOMO feeds the diene's LUMO.",
            mark: "the alkene's HOMO feeds the diene's LUMO",
            source: "mcq-ied-roles",
            quote: "Swap them and a different gap closes: alkene HOMO to diene LUMO",
          },
        ],
        example: { source: "u1-cd-phile-ether-role", quote: "a vinyl ether is electron-rich and a poor normal-demand dienophile" },
      },
    ],
    mistakes: [
      {
        mistake: "Trying a diene that is locked s-trans.",
        fix: "A diene that cannot reach s-cis does no Diels-Alder, whatever its donor groups, because its ends never face the dienophile together.",
        source: "u1-cd-dienes-strans",
        quote: "does not do a Diels-Alder",
      },
      {
        mistake: "Putting the ring's C=C in the wrong place.",
        fix: "It always sits at the diene's old C2-C3, since that is the only pi bond the reaction makes.",
        source: "u1-cd-pred-anhydride",
        quote: "The ring's one C=C sits across from them, at the diene's old C2-C3.",
      },
      {
        mistake: "Losing the dienophile's cis or trans.",
        fix: "Both new bonds form at once, on one face, so no bond gets a chance to rotate. Cis stays cis and trans stays trans.",
        source: "u1-cd-st-cis",
        quote: "cis stays cis and trans stays trans",
      },
      {
        mistake: "Calling exo the major adduct when the reaction is cold.",
        fix: "Under kinetic control endo forms faster, so it is major even though exo is more stable.",
        source: "u1-cd-st-endo",
        quote: "That extra orbital overlap lowers the barrier. So endo forms faster, though exo is more stable.",
      },
      {
        mistake: "Counting C=C bonds to guess the longest wavelength.",
        fix: "Only conjugated C=C count, since an sp3 carbon between two C=C splits them into separate pieces.",
        source: "u1-cd-mo-isolated",
        quote: "Counting C=C is not enough, since they must be conjugated.",
      },
    ],
  },
];

export const U1_GUIDE: UnitGuide = {
  unitId: "u1",
  intro:
    "What a C=C does to the carbon next to it, then what follows from it. That means adding to dienes, allylic bromination and the Diels-Alder. Read a stage before its lessons, or come back when one trips you up.",
  stages: STAGES,
  examples: U1_GUIDE_EXAMPLES,
  placeholder: true,
};
