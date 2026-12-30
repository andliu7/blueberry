/**
 * Tab goes round a screen that covers the page, instead of out into the buttons underneath it. For screens that are
 * not a native dialog, which does this by itself.
 */

import type { KeyboardEvent } from "react";

const STOPS = "a[href], button, input, select, textarea, [tabindex]";

export function keepTabInside(event: KeyboardEvent<HTMLElement>): void {
  if (event.key !== "Tab" || event.defaultPrevented) return;
  const screen = event.currentTarget;
  const stops = [...screen.querySelectorAll<HTMLElement | SVGElement>(STOPS)].filter(
    (el) => el.tabIndex >= 0 && !el.matches(":disabled") && (typeof el.checkVisibility !== "function" || el.checkVisibility({ visibilityProperty: true })),
  );
  const first = stops[0];
  const last = stops[stops.length - 1];
  if (first === undefined || last === undefined) return;
  const at = document.activeElement;
  if (event.shiftKey ? at !== first && at !== screen : at !== last) return;
  event.preventDefault();
  (event.shiftKey ? last : first).focus();
}
