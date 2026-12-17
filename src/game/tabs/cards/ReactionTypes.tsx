/**
 * The way into the reaction wheel from Cards (wheel gauntlet 3 Dec 2026, PLAN
 * piece D and section 9):
 *   ReactionTypeShelf   the "Reaction types" group on the Cards shelf
 *   ReactionTypePicker  #/app/cards/wheel, the same list as its own page
 *   ReactionTypeView    #/app/cards/wheel/<group>[/<reactionId>], one group
 *
 * Data driven: every list here is REACTION_TYPES (cards/wheel/index.ts), which
 * holds only built groups, so a group that is not generated yet never shows.
 * A row with view "wheel" opens WheelScreen; any other view (the later
 * SN1/SN2/E1/E2 flowchart) opens the entry's own lazy screen on the same route.
 *
 * Nothing heavy is imported here: WheelScreen and each group's data are their
 * own chunks, fetched the first time a student opens a group, so the Cards
 * tab's first load only gains this file and the tiny registry.
 */

import { lazy, Suspense, useEffect, useLayoutEffect, useRef, type ComponentType, type LazyExoticComponent } from "react";

import { hrefForTab, hrefForWheel } from "../../app/routes";
import { navigate } from "../../app/useHashRoute";
import { TabSkeleton } from "../../app/ui/Skeleton";
import { REACTION_TYPES, reactionType } from "../../cards/wheel";
import type { ReactionTypeEntry, ReactionViewProps, ViewTypeEntry } from "../../cards/wheel/types";
import { ChevronIcon } from "./StudyIcons";

const WheelScreen = lazy(() => import("../../cards/wheel/WheelScreen"));

/** One lazy component per non-wheel view, made once so a re-render never refetches or remounts it. */
const VIEW_SCREENS = new Map<string, LazyExoticComponent<ComponentType<ReactionViewProps>>>();
function viewScreen(entry: ViewTypeEntry): LazyExoticComponent<ComponentType<ReactionViewProps>> {
  let screen = VIEW_SCREENS.get(entry.id);
  if (screen === undefined) {
    screen = lazy(entry.screen);
    VIEW_SCREENS.set(entry.id, screen);
  }
  return screen;
}

/** Back: the way the student came when there is one, else one level up. */
function goBack(up: string): void {
  if (window.history.length > 1) window.history.back();
  else navigate(up);
}

/** A wheel in the deck ring: a rim, a hub and three spokes, in the ring icons' own stroke. */
function WheelIcon() {
  return (
    <svg className="ct-ring__icon" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" strokeWidth="2.2" />
      <circle cx="12" cy="12" r="2.4" fill="currentColor" />
      <path d="M12 9.6V3.5M14.1 13.2l5.3 3.05M9.9 13.2l-5.3 3.05" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

/**
 * Set when a shelf row opens a group, so Back to Cards lands at this group, not at the top of the shelf. The
 * session flag is used up on the first return; the mark on the shelf's own history entry stays, so Back, Forward
 * and Back again still land at the group. A fresh visit to Cards is a new entry without the mark.
 */
const RETURN_KEY = "bb.cards.rxtypesReturn";
const ENTRY_MARK = "rxtypesReturn";
function markReturn(): void {
  try {
    const st: unknown = window.history.state;
    window.history.replaceState({ ...(st !== null && typeof st === "object" ? st : {}), [ENTRY_MARK]: true }, "");
  } catch {
    // No history API: the session flag below still covers the first return.
  }
  try {
    sessionStorage.setItem(RETURN_KEY, "1");
  } catch {
    // Private mode without storage: Back lands at the top, as before.
  }
}
function hasReturn(): boolean {
  const st: unknown = window.history.state;
  if (st !== null && typeof st === "object" && (st as Record<string, unknown>)[ENTRY_MARK] === true) return true;
  try {
    return sessionStorage.getItem(RETURN_KEY) === "1";
  } catch {
    return false;
  }
}
function clearReturn(): void {
  try {
    sessionStorage.removeItem(RETURN_KEY);
  } catch {
    // Nothing stored.
  }
}

function TypeRows({ types, onOpen }: { readonly types: readonly ReactionTypeEntry[]; readonly onOpen?: () => void }) {
  return (
    <ul className="ct-deck-list">
      {types.map((t) => (
        <li key={t.id}>
          <a className="ct-deck ct-deck--link" href={hrefForWheel(t.id)} onClick={onOpen}>
            <span className="ct-ring" aria-hidden="true">
              <WheelIcon />
            </span>
            <span className="ct-deck__body">
              <span className="ct-deck__title">{t.title}</span>
              <span className="ct-deck__meta">{t.blurb}</span>
            </span>
            <ChevronIcon className="ct-deck__chev" />
          </a>
        </li>
      ))}
    </ul>
  );
}

/** The shelf group. No groups built, no group drawn. */
export function ReactionTypeShelf({ types = REACTION_TYPES }: { readonly types?: readonly ReactionTypeEntry[] }) {
  const ref = useRef<HTMLElement>(null);
  // Back from a group: bring this group into view (under the sticky app header), after the shelf above has laid out.
  useLayoutEffect(() => {
    // Cleared only once the last pass ran: StrictMode runs this effect twice, and the first run's timers are cancelled.
    if (!hasReturn()) return;
    const go = () => {
      const el = ref.current;
      if (el === null) return;
      const head = document.querySelector("[data-app-header]")?.getBoundingClientRect().height ?? 0;
      window.scrollTo({ top: Math.max(0, el.getBoundingClientRect().top + window.scrollY - head - 12), behavior: "instant" });
    };
    go();
    const raf = requestAnimationFrame(go);
    const late = window.setTimeout(() => {
      go();
      clearReturn();
    }, 250);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(late);
    };
  }, []);
  if (types.length === 0) return null;
  return (
    <section ref={ref} className="ct-shelf__group" aria-labelledby="ct-rxtypes-title">
      <h2 id="ct-rxtypes-title" className="ct-shelf__title">
        Reaction types
      </h2>
      <p className="ct-deck__meta">A group's reactions on one wheel. Not graded.</p>
      <TypeRows types={types} onOpen={markReturn} />
    </section>
  );
}

/** #/app/cards/wheel: the picker as its own page, for a shared link and for Back from a group opened by link. */
export function ReactionTypePicker({ types = REACTION_TYPES }: { readonly types?: readonly ReactionTypeEntry[] }) {
  return (
    <div className="ct-set ct-rxtypes">
      <header className="ct-rxtypes__head">
        <button type="button" className="ct-rxtypes__back" onClick={() => goBack(hrefForTab("cards"))} aria-label="Back to Cards">
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
            <path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <h1 className="ct-shelf__title">Reaction types</h1>
      </header>
      <p className="ct-deck__meta">A group's reactions on one wheel. Not graded.</p>
      {types.length === 0 ? <p className="ct-empty">No reaction types yet.</p> : <TypeRows types={types} />}
    </div>
  );
}

/**
 * One group. A group id the registry does not have (an old or mistyped link)
 * falls back to the picker, and the address follows. A reaction id the group
 * does not have falls back to the group (WheelScreen calls onReaction(null)).
 */
export function ReactionTypeView({ groupId, reactionId, reducedMotion }: { readonly groupId: string; readonly reactionId: string | null; readonly reducedMotion: boolean }) {
  const entry = reactionType(groupId);
  useEffect(() => {
    if (entry === undefined) window.location.replace(hrefForWheel());
  }, [entry]);
  if (entry === undefined) return <ReactionTypePicker />;
  const onBack = () => goBack(hrefForWheel());
  if (entry.view === "wheel") {
    return (
      <Suspense fallback={<TabSkeleton label="the reactions" variant="wheel" />}>
        <WheelScreen
          groupId={entry.id}
          reactionId={reactionId}
          reducedMotion={reducedMotion}
          onBack={onBack}
          // Replace, not push: lighting paths should not fill the back button with one entry per tap.
          onReaction={(id) => window.location.replace(hrefForWheel(entry.id, id))}
        />
      </Suspense>
    );
  }
  const Screen = viewScreen(entry);
  return (
    <Suspense fallback={<TabSkeleton label={entry.title} />}>
      <Screen groupId={entry.id} onBack={onBack} reducedMotion={reducedMotion} />
    </Suspense>
  );
}
