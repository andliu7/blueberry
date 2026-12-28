/**
 * What students type for a reaction, and the reaction catalogue rows each word means (design: reaction-lessons.md,
 * section 5.3). Kept by hand, because a nickname is not chemistry and cannot be worked out. lessonIndex.test.ts fails
 * if a row does not exist, or if a word leads to no lesson.
 *
 * Only words the lesson titles, the catalogue's names and the reagent lines do not already hold.
 */
export const LESSON_SYNONYMS: readonly { readonly words: readonly string[]; readonly rows: readonly string[] }[] = [
  { words: ["SN 2", "backside attack"], rows: ["0.1"] },
  { words: ["SN 1", "solvolysis"], rows: ["0.2"] },
  { words: ["Hofmann alkene", "beta elimination"], rows: ["0.3"] },
  { words: ["organomagnesium", "Grignard reagent"], rows: ["7.1", "8.21", "8.23", "9.18"] },
  { words: ["organolithium"], rows: ["7.3"] },
  { words: ["conjugate addition", "1,4-addition"], rows: ["9.16", "9.17"] },
  { words: ["direct addition"], rows: ["9.18"] },
  { words: ["ester hydrolysis in base", "soap making"], rows: ["8.13"] },
  { words: ["ketal"], rows: ["7.11", "7.12"] },
  { words: ["Schiff base"], rows: ["7.15"] },
  { words: ["gem diol", "geminal diol"], rows: ["7.9"] },
  { words: ["DA", "4+2", "cycloaddition"], rows: ["1.4"] },
  { words: ["EAS", "electrophilic aromatic substitution"], rows: ["3.1", "3.3", "3.4", "3.5", "3.6"] },
  { words: ["nucleophilic aromatic substitution", "Meisenheimer"], rows: ["4.1"] },
  { words: ["aryne"], rows: ["4.2"] },
  { words: ["sodium borohydride", "borohydride"], rows: ["7.7"] },
  { words: ["LAH", "lithium aluminium hydride", "lithium aluminum hydride"], rows: ["7.7", "8.18"] },
  { words: ["DIBAL"], rows: ["8.20"] },
  { words: ["thionyl chloride"], rows: ["8.6", "5.4"] },
  { words: ["cuprate", "organocuprate"], rows: ["8.22", "9.17"] },
  { words: ["Sandmeyer"], rows: ["10.11"] },
  { words: ["diazotization", "diazotisation"], rows: ["10.10"] },
  { words: ["iodoform", "bromoform"], rows: ["9.4"] },
  { words: ["beta-keto ester"], rows: ["9.9", "9.10", "9.11"] },
  { words: ["epoxide ring opening"], rows: ["5.18", "5.19", "5.20"] },
  { words: ["mesylation", "tosylation"], rows: ["5.6"] },
];
