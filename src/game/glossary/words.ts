/**
 * Plain words a guide uses without stopping to explain them: "trace", "tautomer".
 *
 * One list, read in three places, so a word is never defined two ways: the
 * glossary page (glossaryModel.ts), Ask Blueberry in Chat (askModel.ts) and
 * Ask Blueberry at the foot of a unit guide (guide/ask/). Its own small file so
 * Chat does not load the glossary's drawings.
 *
 * Written in our own words, not copied from a textbook. Drafts until the
 * chemist reads them.
 */
export interface GlossaryWord {
  /** The glossary entry id: #/app/glossary/word-trace. */
  readonly id: string;
  readonly title: string;
  readonly text: string;
  /** Every way a student might type it, lower case. */
  readonly said: readonly string[];
}

export const GLOSSARY_WORDS: readonly GlossaryWord[] = [
  {
    id: "word-trace",
    title: "Trace, or a catalytic amount",
    text:
      "A very small amount. A trace of acid or base over an arrow means a catalytic amount: it takes part, the last step " +
      "gives it back, and a little is enough to keep going. When a product is only a trace, hardly any of it is there at one time.",
    said: ["trace", "traces", "trace amount", "trace acid", "trace of acid", "catalytic", "catalytic amount", "catalytic acid"],
  },
  {
    id: "word-tautomers",
    title: "Tautomers",
    text:
      "Two molecules with the same formula that turn into each other by moving an H and a double bond, like a ketone and " +
      "its enol. An atom moves, so they are different molecules. Resonance forms are two drawings of one molecule.",
    said: ["tautomer", "tautomers", "tautomerism", "tautomerize", "tautomerize", "keto-enol", "keto enol"],
  },
  {
    id: "word-alpha",
    title: "Alpha (α) carbon and alpha hydrogen",
    text: "The α-carbon is the carbon right next to a C=O carbon. An α-hydrogen is an H on that α-carbon.",
    said: ["alpha", "alpha carbon", "alpha hydrogen", "alpha h", "α", "α-h", "α-carbon", "α-hydrogen"],
  },
  {
    id: "word-more-substituted",
    title: "More substituted alkene",
    text:
      "A C=C with more carbon groups attached to its two carbons. Alkyl groups stabilize a C=C, so the more substituted " +
      "one is usually the more stable one.",
    said: ["more substituted", "more substituted alkene", "substituted alkene", "substituted"],
  },
];

/** Lower case, one space between words, with the question's own marks dropped. */
const plain = (text: string) => ` ${text.toLowerCase().replace(/[?!.,;:"“”']/g, " ").replace(/\s+/g, " ").trim()} `;

/** The word a question names, longest spelling first, or null. `whole`: the question is nothing but that word. */
export function wordIn(question: string): { readonly word: GlossaryWord; readonly whole: boolean } | null {
  const text = plain(question);
  const hits = GLOSSARY_WORDS.flatMap((word) => word.said.filter((said) => text.includes(` ${said} `)).map((said) => ({ word, said })));
  const best = hits.sort((a, b) => b.said.length - a.said.length)[0];
  return best === undefined ? null : { word: best.word, whole: text.trim() === best.said };
}
