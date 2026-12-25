/**
 * Cards > My cards: where this deck sits, and the way back (owner, 25 Dec:
 * "when I go to my cards it should show Cards > My Cards at the top not a
 * separate header").
 *
 * On a wide screen it is drawn in the app's top bar, in the place of the bar's
 * own "Cards" label, so the page has one header. On anything narrower the bar
 * has no room for a name (the course and the readouts fill it), so the same
 * crumbs open the page instead. `createPortal` is what lets this component,
 * deep in the page, draw into the bar: React keeps it here, the DOM puts it there.
 */

import { useLayoutEffect, useState } from "react";
import { createPortal } from "react-dom";
import { hrefForTab } from "../../app/routes";
import { ChevronIcon } from "./StudyIcons";

/** From this width the top bar has room for a deck's name. */
export const CRUMBS_IN_BAR = "(min-width: 80rem)";

/** A name longer than this wraps in the top bar, so there it is set smaller. */
const LONG_TITLE = 24;

export function DeckCrumbs({ title }: { readonly title: string }) {
  const [bar, setBar] = useState<Element | null>(null);
  useLayoutEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const wide = window.matchMedia(CRUMBS_IN_BAR);
    const place = () => setBar(wide.matches ? document.querySelector("[data-header-crumbs]") : null);
    place();
    wide.addEventListener?.("change", place);
    return () => wide.removeEventListener?.("change", place);
  }, []);

  const crumbs = (
    <nav className="ct-crumbs" aria-label="Breadcrumb" data-in-bar={bar !== null ? "" : undefined}>
      <ol className="ct-crumbs__list">
        <li className="ct-crumbs__up">
          <a className="ct-crumbs__link" href={hrefForTab("cards")}>
            Cards
          </a>
          <ChevronIcon className="ct-crumbs__chev" />
        </li>
        <li className="ct-crumbs__here">
          <h1 className="ct-crumbs__title" aria-current="page" title={title} data-long={title.length > LONG_TITLE ? "" : undefined}>
            {title}
          </h1>
        </li>
      </ol>
    </nav>
  );
  return bar === null ? crumbs : createPortal(crumbs, bar);
}
