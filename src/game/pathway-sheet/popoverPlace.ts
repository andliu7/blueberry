/** Where a node's popover stands. Pure, so a test reads it. Every number is in screen pixels. */

export interface PlaceAsk {
  readonly node: { readonly left: number; readonly right: number; readonly top: number; readonly bottom: number };
  readonly box: { readonly width: number; readonly height: number };
  /** The stretch of the path in sight: under the unit card, over the phone's tab bar. */
  readonly view: { readonly top: number; readonly bottom: number; readonly width: number };
  /** How much further the page can scroll down. */
  readonly canScroll: number;
}

export interface Place {
  readonly side: "below" | "above";
  readonly left: number;
  /** Before any scroll: the popover moves with the page. */
  readonly top: number;
  /** The tail's middle, from the popover's left edge. */
  readonly tail: number;
  /** How far to scroll the page down so all of it is in sight. */
  readonly scroll: number;
  /** The tallest it may be. */
  readonly room: number;
}

/** Between the node's edge and the popover: the tail, and the node's own lip. */
export const GAP = 18;
const EDGE = 12;

export function popoverPlace({ node, box, view, canScroll }: PlaceAsk): Place {
  const middle = (node.left + node.right) / 2;
  const left = Math.max(EDGE, Math.min(middle - box.width / 2, view.width - EDGE - box.width));
  const tail = Math.max(24, Math.min(middle - left, box.width - 24));
  const below = node.bottom + GAP;
  const over = below + box.height + EDGE - view.bottom;
  const roomAbove = node.top - GAP - view.top;
  if (over > 0 && roomAbove >= box.height) return { side: "above", left, tail, top: node.top - GAP - box.height, scroll: 0, room: roomAbove };
  // Scrolled, but never so far that the node goes under the unit card.
  const scroll = Math.max(0, Math.min(over, canScroll, node.top - view.top - EDGE));
  return { side: "below", left, tail, top: below, scroll, room: Math.max(160, view.bottom - EDGE - below + scroll) };
}
