/**
 * Unit 9's ready questions. Drafts until the chemist reads them. The two lines
 * that go past the unit's own questions, and so need that read most, are the
 * reason the keto form wins (bond strength) and "a trace is given back".
 */
import type { GuideQuestionSet } from "./types";

export const U9_ASK: readonly GuideQuestionSet[] = [
  {
    node: "u9-tautomer",
    questions: [
      {
        id: "trace",
        ask: "What does “trace” mean here?",
        answer:
          "It means a catalytic amount: just a little acid. H₃O⁺ gives an H⁺ to the ketone in step 1, and water takes an H⁺ away in step 2, " +
          "which makes H₃O⁺ again. The acid is given back, so a small amount is enough.",
        quotes: [],
        mechanism: "enol-acetone-acid",
      },
      {
        id: "two-pictures",
        ask: "What is the difference between the two pictures?",
        answer:
          "They start from two different ketones. Propan-2-one has 3 carbons and its two sides match, so it has one enol. " +
          "Butan-2-one has one more carbon, so its two sides differ and it has two enols.",
        quotes: [{ source: "u9-tau-count", quote: "Because one side is a CH₃ and the other a CH₂, the two enols are different." }],
        draw: "two",
      },
      {
        id: "who-attacks",
        ask: "Does the H⁺ attack the oxygen?",
        answer:
          "It is the other way round. Oxygen has the lone pairs and is δ−, so its lone pair takes the H⁺. " +
          "Curved arrows start at electrons, and H⁺ has none to give.",
        quotes: [],
        mechanism: "enol-acetone-acid",
      },
      {
        id: "keto-wins",
        ask: "Why does the keto form usually win?",
        answer:
          "The C=O bond is very strong, so a simple ketone is lower in energy than its enol. Left alone, the enol goes back to the keto form. " +
          "Some enols get extra help. The enol of pentane-2,4-dione has its C=C in conjugation with the other C=O.",
        quotes: [
          { source: "u9-tau-keto", quote: "The keto form is the favored tautomer. Left to itself, a simple enol settles back to it." },
          { source: "u9-tau-acac", quote: "the new C=C sits right beside the second C=O, close enough to be conjugated with it" },
        ],
      },
      {
        id: "more-substituted",
        ask: "Why is the more substituted enol more stable?",
        answer:
          "Count the carbon groups on each C=C. One enol of butan-2-one has two and the other has one. " +
          "Alkyl groups stabilize a C=C, so the enol with two is the more stable one, the same rule you use for alkenes.",
        quotes: [{ source: "u9-kvt-why", quote: "Alkyl groups stabilize it the same way they stabilize an alkene." }],
        draw: "two",
      },
    ],
  },
];
