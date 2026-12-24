/**
 * "Draw it from the name", at #/app/naming/draw.
 *
 * A short practice set: six names, easiest first (session.ts). A missed name
 * comes back once at the end, marked "Asked again". A link to one name
 * (#/app/naming/draw/<item id>) opens the set on it.
 *
 * Lazy (App.tsx), and the board inside it is lazy again (surface.ts), so
 * nothing here lands in the first load.
 */
import { useState } from "react";

import { Press } from "../../app/ui/Press";
import { hrefForNameDraw, hrefForNaming } from "../../app/routes";
import { navigate } from "../../app/useHashRoute";
import { NAME_DRAW_ITEMS } from "./nameDraw.generated";
import { NameDrawQuestion } from "./NameDrawQuestion";
import { buildSet } from "./session";
import type { NameDrawItem } from "./types";
import "../../glossary/glossary.css";
import "./nameDraw.css";

/**
 * True when the browser loaded the site on this page. The browser's own
 * record of that load keeps the address it was asked for, and moving between
 * our pages (a hash change) never adds a record.
 */
const LANDED_HERE = (() => {
  try {
    const load = performance.getEntriesByType("navigation")[0];
    if (load === undefined) return false;
    return new URL(load.name).hash.startsWith(hrefForNameDraw());
  } catch {
    return false;
  }
})();

interface Turn {
  readonly item: NameDrawItem;
  readonly again: boolean;
}

export default function NameDrawPage({ first }: { readonly first: string | null }) {
  // useState(fn) runs the function once, at mount, so the set does not reshuffle on every render.
  const [queue, setQueue] = useState<readonly Turn[]>(() => buildSet(NAME_DRAW_ITEMS, Math.random, first).map((item) => ({ item, again: false })));
  const [at, setAt] = useState(0);
  const [right, setRight] = useState(0);
  // A link to another name while this page is open starts a set on that name.
  // React's "reset state when a prop changes" pattern: compare during render.
  const [opened, setOpened] = useState(first);
  if (opened !== first) {
    setOpened(first);
    setQueue(buildSet(NAME_DRAW_ITEMS, Math.random, first).map((item) => ({ item, again: false })));
    setAt(0);
    setRight(0);
  }
  const turn = queue[at];
  // The last name asked. It keeps the question, and so the board, on the page
  // under the end screen: New set then starts at once instead of loading a board again.
  const held = turn ?? queue[queue.length - 1];
  const asked = queue.filter((t) => !t.again).length;

  // Back goes to the page the student came from, but only if that page is
  // ours. A student who opened the site on this page (a shared link, a
  // bookmark) has another site behind them, so Back goes to Naming instead.
  function goBack() {
    if (!LANDED_HERE && window.history.length > 1) window.history.back();
    else navigate(hrefForNaming());
  }

  function restart() {
    setQueue(buildSet(NAME_DRAW_ITEMS, Math.random, null).map((item) => ({ item, again: false })));
    setAt(0);
    setRight(0);
  }

  return (
    <div className="gl-page ug-overlay name-draw-page">
      <div className="gl-bar">
        <div className="gl-bar__in">
          <button type="button" className="gl-back bb-back-disc" aria-label="Back" onClick={goBack}>
            <svg viewBox="0 0 24 24" aria-hidden focusable="false">
              <path d="M15 5 8 12l7 7" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          {/* Not a heading: the page's one h1 is the question itself. */}
          <p className="gl-bar__title">
            <span className={turn === undefined ? undefined : "name-draw-page__title"}>Draw from the name</span>
            {/* On a screen too short for a prompt line (a phone on its side) the question sits here instead.
                Hidden from screen readers: the h1 below still says it. */}
            {turn === undefined ? null : (
              <span className="name-draw-page__short-prompt" aria-hidden>
                Draw {turn.item.name}
              </span>
            )}
          </p>
          {/* The count covers the set as first asked; a name asked again says so above its prompt instead. */}
          {turn === undefined || turn.again ? null : (
            <span className="name-draw-page__count" aria-label={`Question ${at + 1} of ${asked}`}>
              {at + 1} of {asked}
            </span>
          )}
        </div>
      </div>

      <main className="gl-main name-draw-page__main">
        {turn === undefined ? (
          <section className="name-draw-page__done">
            <h1 className="draw-beat__prompt">
              {right} of {asked} drawn on the first try
            </h1>
            <Press variant="primary" size="md" block onClick={restart}>
              New set
            </Press>
            <Press variant="secondary" size="md" block onClick={() => navigate(hrefForNaming())}>
              Naming rules
            </Press>
          </section>
        ) : null}
        {held === undefined ? null : (
          // No key: the question stays mounted and keeps one board for the page's whole life (see NameDrawQuestion.tsx).
          // Under the end screen it is hidden but still mounted.
          <div className="name-draw-page__question" hidden={turn === undefined}>
            <NameDrawQuestion
              turn={turn === undefined ? `done:${at}` : `${held.item.id}:${at}`}
              item={held.item}
              again={held.again}
              onResult={(ok) => {
                if (ok && !held.again) setRight((n) => n + 1);
                // A first miss comes back once, at the end of the set.
                if (!ok && !held.again) setQueue((now) => [...now, { item: held.item, again: true }]);
              }}
              onContinue={() => setAt((n) => n + 1)}
            />
          </div>
        )}
      </main>
    </div>
  );
}
