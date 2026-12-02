/**
 * The syllabus screen's Read step, as one pure call (ui-round 2 Dec 2026):
 * parse the paste, then match it through the textbook the student picked. The
 * screen (SyllabusSettings.tsx) calls exactly this, so a test of it is a test
 * of the screen's own path.
 *
 * The picker offers McMurry and "Not sure". It starts on whatever the paste
 * names (bookFromPaste), and the student can change it either way.
 */
import { detectBook, type BookId } from "./syllabusChapters";
import { matchLines, type MatchedLine } from "./syllabusMatch";
import { parseSyllabus } from "./syllabusParse";

/** The books the picker offers, in order, with the words the student sees. */
export const BOOK_CHOICES: readonly { readonly id: BookId; readonly label: string }[] = [
  { id: "mcmurry", label: "McMurry" },
  { id: "unknown", label: "Not sure" },
];

/** The book a paste names, for setting the picker as the student pastes. Null when it names none, so the picker keeps its choice. */
export function bookFromPaste(text: string): BookId | null {
  const book = detectBook(text);
  return book === "unknown" ? null : book;
}

/** Parse and match a pasted syllabus through the chosen book. */
export function readSyllabus(text: string, book: BookId, today: Date = new Date()): MatchedLine[] {
  return matchLines(parseSyllabus(text, today), { book });
}
