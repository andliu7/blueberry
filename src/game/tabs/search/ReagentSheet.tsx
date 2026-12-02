/**
 * The reagent search sheet (owner, 1 Dec: "swipe down in general is a reagent
 * search function"). Opened by a pull down from the top of a page on a phone
 * (app/ui/PullToSearch.tsx) and by "Search reagents" in the side menu.
 *
 * Type a name, a shorthand or a formula; tap a reagent for its card. The card
 * is the glossary's own EntryCard, so a reagent looks the same here and on the
 * glossary page, with its RDKit drawing. Two links go further: the reactions
 * that use it (the reaction search tab, #/app/search/<reagent>) and its entry
 * on the glossary page.
 *
 * Lazy: the shell loads this file on the first open, so the glossary's data
 * never rides in the first download.
 */
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";

import { hrefForGlossary, hrefForTab } from "../../app/routes";
import { closeOnBackdrop } from "../../app/ui/dismiss";
import { EntryCard } from "../../glossary/GlossaryPage";
import { glossaryEntries } from "../../glossary/glossaryModel";
import { pkaSettings } from "../../settings/pka";
import { reagentList, searchReagents, type Reagent } from "./reagentSearch";
import "../../app/ui/press.css";
import "./search.css";
import "./reagentSheet.css";

export default function ReagentSheet({ reducedMotion, onClose }: { readonly reducedMotion: boolean; readonly onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<Reagent | null>(null);
  const list = useMemo(() => reagentList(), []);
  const matches = useMemo(() => searchReagents(list, query), [list, query]);
  const settings = useSyncExternalStore(pkaSettings.subscribe, pkaSettings.getSnapshot, pkaSettings.getSnapshot);
  const entry = useMemo(
    () => (picked === null ? null : (glossaryEntries(settings, []).find((one) => one.id === picked.entryId) ?? null)),
    [settings, picked],
  );

  // showModal cannot be written in JSX. It traps focus and makes Escape close
  // the sheet; the cleanup hands focus back to whatever opened it.
  useEffect(() => {
    const dialog = ref.current;
    if (dialog === null) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (!dialog.open) dialog.showModal?.();
    input.current?.focus();
    return () => opener?.focus();
  }, []);

  return (
    <dialog
      ref={ref}
      className="rg-sheet"
      data-reagent-sheet
      data-motion={reducedMotion ? "reduced" : "full"}
      aria-label="Search reagents"
      onClose={onClose}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={closeOnBackdrop(ref, onClose)}
    >
      <div className="rg-sheet__panel">
        <div className="rg-sheet__head">
          {picked === null ? (
            <h2 className="rg-sheet__title">Search reagents</h2>
          ) : (
            <button type="button" className="rg-sheet__back" onClick={() => setPicked(null)}>
              <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden>
                <path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              All reagents
            </button>
          )}
          <button type="button" className="rg-sheet__close" aria-label="Close reagent search" onClick={onClose}>
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden>
              <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        {picked === null ? (
          <>
            <div className="sr-field">
              <svg className="sr-field__icon" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <circle cx="10.5" cy="10.5" r="6.5" stroke="currentColor" strokeWidth="3" />
                <path d="M15.5 15.5 20 20" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
              </svg>
              <input
                ref={input}
                type="search"
                value={query}
                onChange={(event) => setQuery(event.currentTarget.value)}
                placeholder="NaBH4, PCC, LiAlH4..."
                aria-label="Search reagents by name or formula"
                className="sr-input"
                enterKeyHint="search"
                autoComplete="off"
                spellCheck={false}
              />
            </div>
            <p className="rg-sheet__count" role="status">
              {matches.length === 0 ? `No reagent matches "${query.trim()}".` : matches.length === 1 ? "1 reagent" : `${matches.length} reagents`}
            </p>
            <ul className="rg-list">
              {matches.map((reagent) => (
                <li key={reagent.entryId}>
                  <button type="button" className="rg-row" data-reagent={reagent.short} onClick={() => setPicked(reagent)}>
                    <span className="rg-row__short">{reagent.short}</span>
                    <span className="rg-row__full">{reagent.full}</span>
                    {reagent.formula !== null ? <span className="rg-row__formula">{reagent.formula}</span> : null}
                  </button>
                </li>
              ))}
            </ul>
            {query.trim() !== "" ? (
              <a className="rg-sheet__more" href={hrefForTab("search", query.trim())}>
                Reactions that use &ldquo;{query.trim()}&rdquo;
              </a>
            ) : null}
          </>
        ) : (
          <div className="rg-card" data-reagent-card={picked.short}>
            {entry !== null ? <EntryCard entry={entry} focused={false} /> : <p>{picked.full}</p>}
            {picked.formula !== null ? (
              <p className="rg-card__formula">
                Formula <strong>{picked.formula}</strong>
              </p>
            ) : null}
            <div className="rg-card__actions">
              <a className="btn3d btn3d--primary btn3d--sm" href={hrefForTab("search", picked.short)}>
                Reactions with {picked.short}
              </a>
              <a className="btn3d btn3d--ghost btn3d--sm" href={hrefForGlossary(picked.entryId)}>
                Open in the glossary
              </a>
            </div>
          </div>
        )}
      </div>
    </dialog>
  );
}
