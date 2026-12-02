/**
 * Unit 6 "which product?" questions: the reaction is given and the student picks the product
 * from its 1H NMR peak table, with IR only as a one-line aid. Every structure and peak comes
 * from scripts/gen_spectra.py (RDKit reaction SMARTS and the additive shift model); nothing
 * here is typed. They are drafts for the owner's review like every Unit 6 entry.
 *
 * CHANGED 30 Nov 2026 (Unit 6 plan, u6-rxn-spectra; owner question still open, the plan's
 * proposal built): six of the nine play in the u6-rxn-spectra lesson, the ones whose reaction
 * is Orgo I or Units 3 and 5 (U6_RXN_PRODUCT_IDS). The other three run NaBH4 or a Fischer
 * esterification, which Units 7 and 8 teach, so they stay under `u6-nmr-product`, a key that
 * is not a lesson node, played only by the Unit 6 Challenge (beats/practice/pools.ts,
 * CHALLENGE_EXTRAS), where the NMR tool is hidden.
 */
import { NMR_PRODUCT_QUESTIONS } from "../../tabs/spectra/nmrProducts.generated";
import type { PoolEntry, UnitPools } from "../u1/types";

export const U6_NMR_PRODUCT_KEY = "u6-nmr-product";

/** The lesson that plays the six questions whose reactions the learner has met by Unit 6. */
export const U6_RXN_NODE = "u6-rxn-spectra";

/** Question ids (gen_spectra.py) that play in u6-rxn-spectra, in play order. */
export const U6_RXN_PRODUCT_IDS: readonly string[] = Object.freeze([
  "alcohol-oxidation",
  "hydroboration",
  "markovnikov-hbr",
  "sn2-cyanide",
  "aldehyde-oxidation",
  "fc-acylation",
]);

function entryFor(question: (typeof NMR_PRODUCT_QUESTIONS)[number]): PoolEntry {
  return {
    id: `u6-nmr-prod-${question.id}`,
    item: { kind: "nmrProduct", question: { ...question, id: `u6-nmr-prod-${question.id}` } },
    explanation: `The product is ${question.product.formula}. Count the signals and the H they add up to, then read the splitting. The other choices come from the same start but differ in their ¹H pattern, so only one drawn structure fits.`,
    provenance: "scripts/gen_spectra.py: product from an RDKit reaction SMARTS, peaks from its additive-rule predictor (+-0.3 ppm 1H); decoys are other products of the same start and are required to differ in their 1H fingerprint.",
    placeholder: true,
  };
}

/** The six product questions u6-rxn-spectra plays, after its generated entries (content/u6/index.ts). */
export const U6_RXN_PRODUCT_ENTRIES: readonly PoolEntry[] = Object.freeze(
  U6_RXN_PRODUCT_IDS.map((id) => {
    const question = NMR_PRODUCT_QUESTIONS.find((q) => q.id === id);
    if (question === undefined) throw new Error(`no product question ${id} in nmrProducts.generated.ts`);
    return entryFor(question);
  }),
);

export const U6_NMR_PRODUCT_POOLS: UnitPools = Object.freeze({
  [U6_NMR_PRODUCT_KEY]: NMR_PRODUCT_QUESTIONS.filter((question) => !U6_RXN_PRODUCT_IDS.includes(question.id)).map(entryFor),
});
