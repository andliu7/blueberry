/**
 * The glossary entries for one search, drawn with the glossary page's own card.
 * Lazy (GuideAsk.tsx), so the glossary's drawings load on the first search and
 * never with the guide.
 */
import { useMemo, useSyncExternalStore } from "react";

import { hrefForGlossary } from "../../app/routes";
import { EntryCard } from "../../glossary/GlossaryPage";
import { glossaryEntries } from "../../glossary/glossaryModel";
import { pkaSettings } from "../../settings/pka";
import { findInGlossary } from "./lookup";

export default function Found({ question }: { readonly question: string }) {
  // The student's own pKa table, so a number here matches the one in their lessons.
  const settings = useSyncExternalStore(pkaSettings.subscribe, pkaSettings.getSnapshot, pkaSettings.getSnapshot);
  const found = useMemo(() => findInGlossary(question, glossaryEntries(settings, [])), [question, settings]);
  if (found.length === 0) return <p className="ug-ask__miss">“{question}” is not in the glossary yet. Try one word, like enolate, trace or LDA.</p>;
  return (
    <>
      {found.map((entry) => (
        <EntryCard key={entry.id} entry={entry} focused={false} />
      ))}
      <a className="ug-also" href={hrefForGlossary(found[0]!.id)}>
        Open the glossary →
      </a>
    </>
  );
}
