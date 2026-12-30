/**
 * What the "look up a word" box finds: the glossary's own entries, best first.
 * Pure, so a test reads it. A miss is an empty list, never a guess.
 */
import { entryTitle, filterEntries, sortEntries, type GlossaryEntry } from "../../glossary/glossaryModel";
import { wordIn } from "../../glossary/words";
import { searchTerms } from "../../tabs/chat/askModel";

/** Most entries shown for one search. */
export const MAX_FOUND = 3;

export function findInGlossary(question: string, entries: readonly GlossaryEntry[]): readonly GlossaryEntry[] {
  const word = wordIn(question);
  if (word !== null) return entries.filter((entry) => entry.id === word.word.id);
  const terms = searchTerms(question);
  // Every word together first, then each on its own, longest first.
  for (const query of [terms.join(" "), ...[...terms].sort((a, b) => b.length - a.length)]) {
    if (query.length < 2) continue;
    const found = sortEntries(filterEntries(entries, { query, section: "all", family: null }), "match", query);
    // A hit deep inside a word ("ate" in "acetate") answers nothing, so an entry must have the search at the start of a word.
    const starts = found.filter((entry) => query.split(" ").every((term) => ` ${entry.search} ${entryTitle(entry).toLowerCase()}`.replace(/[^a-z0-9+ ]/g, " ").includes(` ${term}`)));
    if (starts.length > 0) return starts.slice(0, MAX_FOUND);
  }
  return [];
}
