/**
 * Where a header readout's popup goes (owner, 1 Dec 2026: "i don't like the
 * focusing in on the coins and energy. or the streak. maybe just make them
 * popups").
 *
 * Pure geometry, so a test can pin the phone case without a browser: the card
 * hangs under the readout it explains with its arrow on the readout's centre,
 * slides sideways to stay a gutter inside the screen (the coins sit near the
 * right edge at 390px), and gives up being anchored, becoming a bottom sheet,
 * only when it cannot fit at all.
 */

export interface PopoverRect {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

export type PopoverPlacement =
  | { readonly mode: "anchored"; readonly left: number; readonly top: number; readonly arrow: number }
  | { readonly mode: "sheet" };

/** Clear space kept between the card and each screen edge. */
export const POPOVER_GUTTER = 12;
/** Space between the readout's bottom and the card's top: the arrow lives in it. */
export const POPOVER_GAP = 10;
/** How close the arrow may come to the card's own rounded corners. */
const ARROW_INSET = 20;

const clamp = (value: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, value));

export function placePopover(
  anchor: PopoverRect,
  card: { readonly width: number; readonly height: number },
  viewport: { readonly width: number; readonly height: number },
): PopoverPlacement {
  const top = anchor.top + anchor.height + POPOVER_GAP;
  const fitsAcross = card.width + POPOVER_GUTTER * 2 <= viewport.width;
  const fitsBelow = top + card.height + POPOVER_GUTTER <= viewport.height;
  if (!fitsAcross || !fitsBelow) return { mode: "sheet" };
  const centre = anchor.left + anchor.width / 2;
  const left = clamp(centre - card.width / 2, POPOVER_GUTTER, viewport.width - card.width - POPOVER_GUTTER);
  const arrow = clamp(centre - left, ARROW_INSET, card.width - ARROW_INSET);
  return { mode: "anchored", left, top, arrow };
}
