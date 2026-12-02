/**
 * Textbook chapter tables for the syllabus import (STATUS C1).
 *
 * A syllabus line such as "Ch 18" names no topic words, so the matcher reads
 * the chapter number through the course's book. Two rules, in this order:
 *   - topic words always win. A chapter only breaks a near tie between
 *     lookalikes, or fills in for a line that has no topic words at all.
 *     Professors renumber (one files EAS under Ch 15, where McMurry has it in
 *     16), so a chapter never overrides a confident word match.
 *   - an unknown book reads no chapters: a chapter-only line stays flagged and
 *     the student maps it by hand, as before this table existed.
 *
 * Targets are UNITS, never lesson ids: lesson ids in Units 2 to 10 are still
 * being added and renamed, and a chapter is a unit-sized thing anyway.
 *
 * To add a book: a BookId, an entry in BOOKS, and a pattern in detectBook.
 * Topic names only; nothing here is chemistry shown to a student.
 */

export type BookId = "mcmurry" | "unknown";

export interface ChapterEntry {
  readonly chapter: number;
  /** The book's chapter title, shown on a chapter-only match. */
  readonly title: string;
  /** Blueberry units the chapter covers, the main one first. */
  readonly units: readonly string[];
}

export interface Book {
  readonly id: Exclude<BookId, "unknown">;
  readonly name: string;
  readonly edition: string;
  readonly chapters: readonly ChapterEntry[];
}

/**
 * McMurry, Organic Chemistry. Checked 2026-12-01 against the table of contents
 * of "Organic Chemistry: A Tenth Edition" (OpenStax, 2023), which keeps the
 * chapter order of the 8th and 9th editions (Cengage). Chapters 1 to 11 are
 * Orgo I; only 2 (acids and bases) is listed from them, as Orgo II syllabi
 * open with an acid-base review. 28, 29 and 31 have no Blueberry unit.
 */
const MCMURRY: Book = {
  id: "mcmurry",
  name: "McMurry, Organic Chemistry",
  edition: "10th (OpenStax 2023); same chapter numbers as the 8th and 9th",
  chapters: [
    { chapter: 2, title: "Polar Covalent Bonds; Acids and Bases", units: ["u2"] },
    { chapter: 12, title: "Structure Determination: Mass Spectrometry and Infrared Spectroscopy", units: ["u6"] },
    { chapter: 13, title: "Structure Determination: Nuclear Magnetic Resonance Spectroscopy", units: ["u6"] },
    { chapter: 14, title: "Conjugated Compounds and Ultraviolet Spectroscopy", units: ["u1"] },
    { chapter: 15, title: "Benzene and Aromaticity", units: ["u2"] },
    { chapter: 16, title: "Chemistry of Benzene: Electrophilic Aromatic Substitution", units: ["u3", "u4"] },
    { chapter: 17, title: "Alcohols and Phenols", units: ["u5", "u11"] },
    { chapter: 18, title: "Ethers and Epoxides; Thiols and Sulfides", units: ["u5"] },
    { chapter: 19, title: "Aldehydes and Ketones: Nucleophilic Addition Reactions", units: ["u7"] },
    { chapter: 20, title: "Carboxylic Acids and Nitriles", units: ["u8"] },
    { chapter: 21, title: "Carboxylic Acid Derivatives: Nucleophilic Acyl Substitution Reactions", units: ["u8"] },
    { chapter: 22, title: "Carbonyl Alpha-Substitution Reactions", units: ["u9"] },
    { chapter: 23, title: "Carbonyl Condensation Reactions", units: ["u9"] },
    { chapter: 24, title: "Amines and Heterocycles", units: ["u10"] },
    { chapter: 25, title: "Biomolecules: Carbohydrates", units: ["u13"] },
    { chapter: 26, title: "Biomolecules: Amino Acids, Peptides, and Proteins", units: ["u14"] },
    { chapter: 27, title: "Biomolecules: Lipids", units: ["u15"] },
    { chapter: 30, title: "Orbitals and Organic Chemistry: Pericyclic Reactions", units: ["u12"] },
  ],
};

export const BOOKS: Readonly<Record<Exclude<BookId, "unknown">, Book>> = { mcmurry: MCMURRY };

/** The chapter's entry in a book, or null for an unknown book or an unlisted chapter. */
export function chapterEntry(book: BookId, chapter: number): ChapterEntry | null {
  if (book === "unknown") return null;
  return BOOKS[book].chapters.find((entry) => entry.chapter === chapter) ?? null;
}

/** Every unit the chapters name in a book, in order, without repeats. Empty for an unknown book. */
export function chapterUnits(book: BookId, chapters: readonly number[]): string[] {
  const units: string[] = [];
  for (const chapter of chapters) {
    for (const unit of chapterEntry(book, chapter)?.units ?? []) if (!units.includes(unit)) units.push(unit);
  }
  return units;
}

/** The book a pasted syllabus names, from its text (a "Textbook: McMurry" line), or "unknown". */
export function detectBook(text: string): BookId {
  if (/\bmc\s?murry\b/i.test(text)) return "mcmurry";
  return "unknown";
}
