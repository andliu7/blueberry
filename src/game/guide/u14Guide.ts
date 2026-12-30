/**
 * Unit 14's guidebook, the words (25 Dec 2026). Drafts until the owner signs them off.
 *
 * Covers the one Unit 14 lesson a student can play. The other nine nodes have
 * no questions, so there is nothing to quote and they are not here.
 *
 * NO NEW CHEMISTRY LIVES HERE. Unit 14 has no pool file. Its lesson plays two
 * routes from beats/synthesis/corpus.ts, so `source` names one of those and
 * `quote` is copied exactly from it (test/guideU14.test.ts). The drawings are
 * generated: u14Guide.figures.ts, by scripts/guide_u14.py.
 */
import type { GuideStage, UnitGuide } from "./types";
import { U14_GUIDE_EXAMPLES } from "./u14Guide.figures";

const STAGES: readonly GuideStage[] = [
  {
    id: "a",
    label: "Stage A",
    title: "Protecting amino acids",
    optional: false,
    checkpoint: null,
    lessons: [
      {
        node: "u14-orthogonal",
        ideas: [
          {
            text: "Orthogonal protecting groups each come off with a reagent the others ignore.",
            mark: "a reagent the others ignore",
            source: "syn-u14-boc-orthogonality",
            quote: "Orthogonality means each protecting group answers to something the others ignore",
          },
          {
            text: "Boc comes off in acid, such as TFA.",
            mark: "acid, such as TFA",
            source: "syn-u14-boc-orthogonality",
            quote: "Boc is an acid labile carbamate, so acid is its key and nothing else in the molecule answers to acid.",
          },
          {
            text: "TFA leaves the nitrogen as NH₃⁺, an ammonium salt. A mild base then frees the amine.",
            draw: "salt",
            mark: "an ammonium salt",
            source: "syn-u14-boc-orthogonality",
            quote: "TFA is a strong acid, so the freed nitrogen comes off as its ammonium salt, and a mild base then frees the amine.",
          },
          {
            text: "Cbz and benzyl esters come off with H₂ over palladium.",
            draw: "hydrogen",
            mark: "H₂ over palladium",
            source: "syn-u14-boc-orthogonality",
            quote: "Cbz and benzyl esters to hydrogen over palladium",
          },
          {
            text: "Fmoc comes off with a secondary amine, such as piperidine.",
            draw: "fmoc",
            mark: "a secondary amine",
            source: "syn-u14-boc-orthogonality",
            quote: "Fmoc to a secondary amine",
          },
          {
            text: "A cyclic acetal hides a ketone from LiAlH₄, so the hydride reduces only the ester.",
            draw: "hydride",
            mark: "hides a ketone from LiAlH₄",
            source: "syn-u14-dioxolane",
            quote: "the ester is reduced while the ketone sits behind a group the hydride cannot see",
          },
          {
            text: "The acetal survives base, hydride and Grignard reagents, and aqueous acid takes it off.",
            draw: "acid",
            mark: "aqueous acid takes it off",
            source: "syn-u14-dioxolane",
            quote: "The dioxolane is stable to base, to hydride and to Grignard reagents, and it comes off in aqueous acid.",
          },
        ],
        example: { source: "syn-u14-boc-orthogonality", quote: "Boc is an acid labile carbamate, so acid is its key and nothing else in the molecule answers to acid." },
      },
    ],
    mistakes: [
      {
        mistake: "Using H₂ and Pd/C to take off a Boc.",
        fix: "That opens the benzyl ester. Boc needs acid.",
        source: "syn-u14-boc-orthogonality",
        quote: "Boc to acid, Cbz and benzyl esters to hydrogen over palladium",
      },
      {
        mistake: "Adding LiAlH₄ while the ketone is still bare.",
        fix: "Both carbonyls would go. Cover the ketone first.",
        source: "syn-u14-dioxolane",
        quote: "LiAlH₄ reduces both carbonyls on this molecule. Only one of them is meant to change.",
      },
      {
        mistake: "Adding aqueous acid before the hydride step.",
        fix: "That uncovers the ketone too early. Keep acid for the last step.",
        source: "syn-u14-dioxolane",
        quote: "it comes off in aqueous acid",
      },
    ],
  },
];

export const U14_GUIDE: UnitGuide = {
  unitId: "u14",
  intro: "To join two amino acids in the right order, you cover the groups that should not react. Each cover comes off with its own reagent, so you can take off one and leave the rest.",
  stages: STAGES,
  examples: U14_GUIDE_EXAMPLES,
  placeholder: true,
};
