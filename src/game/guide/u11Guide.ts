/**
 * Unit 11's guidebook, the words (25 Dec 2026). Drafts until the owner signs them off.
 *
 * Covers the two Unit 11 lessons a student can play. The other five nodes have
 * no questions, so there is nothing to quote and they are not here.
 *
 * NO NEW CHEMISTRY LIVES HERE. Unit 11 has no pool file. Its first lesson plays
 * three questions from beats/mcq/content.ts, and its second is the arrow drill
 * `phenoxide-alkylation` in demo/reactions.ts, so `source` names one of those
 * and `quote` is copied exactly from it (test/guideU11.test.ts). The drawings
 * are generated: u11Guide.figures.ts, by scripts/guide_u11.py.
 */
import type { GuideStage, UnitGuide } from "./types";
import { U11_GUIDE_EXAMPLES } from "./u11Guide.figures";

const STAGES: readonly GuideStage[] = [
  {
    id: "a",
    label: "Stage A",
    title: "Phenol acidity and phenoxide",
    optional: false,
    checkpoint: null,
    lessons: [
      {
        node: "u11-acidity",
        ideas: [
          {
            text: "Phenoxide shares its negative charge with three ring carbons. A shared charge is easier to make, so phenol is the stronger acid.",
            draw: "forms",
            mark: "shares its negative charge with three ring carbons",
            source: "mcq-phenol-reason",
            quote: "Phenoxide puts the negative charge onto three ring carbons as well as the oxygen. A charge that is shared is a charge that is easier to make, and the acid that makes it is stronger.",
          },
          {
            text: "Phenol's pKa is about 10 and cyclohexanol's is about 16.",
            draw: "alcohol",
            mark: "about 10",
            source: "mcq-phenol-meet",
            quote: "Phenol sits near pKa 10 and cyclohexanol near 16",
          },
          {
            text: "A para nitro group takes the charge onto its own oxygens by resonance, and the pKa drops to about 7.",
            draw: "nitro",
            mark: "para nitro group",
            source: "mcq-phenol-substituted",
            quote: "From the para position the nitro group takes the negative charge right off the oxygen and onto its own oxygens by resonance. That is the strongest stabilization on this list, and the pKa drops to about 7.",
          },
        ],
        example: { source: "mcq-phenol-reason", quote: "Phenoxide puts the negative charge onto three ring carbons as well as the oxygen." },
      },
      {
        node: "u11-phenoxide",
        ideas: [
          {
            text: "Phenoxide's oxygen takes a methyl carbon and the bromide leaves. This is a Williamson ether synthesis, and the product is an aryl ether.",
            mark: "oxygen takes a methyl carbon and the bromide leaves",
            source: "phenoxide-alkylation",
            quote: "Phenoxide's oxygen took the methyl carbon and bromide left: anisole by Williamson.",
          },
          {
            text: "Plain NaOH is strong enough to make phenoxide.",
            mark: "NaOH",
            source: "phenoxide-alkylation",
            quote: "The aromatic ring is why plain NaOH was enough to make this nucleophile",
          },
          {
            text: "The bond forms by SN2, the same step as any other Williamson.",
            mark: "SN2",
            source: "phenoxide-alkylation",
            quote: "the SN2 it does is the same one you already know",
          },
        ],
        example: { source: "phenoxide-alkylation", quote: "Phenoxide's oxygen took the methyl carbon and bromide left: anisole by Williamson." },
      },
    ],
    mistakes: [
      {
        mistake: "Explaining phenol's acidity with a weaker O-H bond.",
        fix: "Look at the anion. The gap opens after the proton has left.",
        source: "mcq-phenol-meet",
        quote: "The gap comes from what happens after the proton leaves rather than from the OH bond itself.",
      },
      {
        mistake: "Explaining phenol's acidity by saying the ring is aromatic.",
        fix: "The ring is aromatic before and after. What changes is the anion, whose charge spreads into the ring.",
        source: "mcq-phenol-reason",
        quote: "Its conjugate base spreads into the ring",
      },
      {
        mistake: "Giving a nitro group the same effect wherever it sits on the ring.",
        fix: "From para it takes the charge by resonance, so the phenol is a stronger acid than the meta one.",
        source: "mcq-phenol-substituted",
        quote: "From the para position the nitro group takes the negative charge right off the oxygen and onto its own oxygens by resonance.",
      },
      {
        mistake: "Reaching for NaH to make phenoxide.",
        fix: "NaOH is enough, because the ring spreads the charge.",
        source: "phenoxide-alkylation",
        quote: "The aromatic ring is why plain NaOH was enough to make this nucleophile",
      },
    ],
  },
];

export const U11_GUIDE: UnitGuide = {
  unitId: "u11",
  intro: "A phenol is an OH on a benzene ring. The ring spreads the charge of its conjugate base, so phenol loses its proton easily and the phenoxide it leaves is a good nucleophile.",
  stages: STAGES,
  examples: U11_GUIDE_EXAMPLES,
  placeholder: true,
};
