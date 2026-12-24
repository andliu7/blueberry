/**
 * Keeping a drawing on the board: the arithmetic, with no editor in it so it
 * can be tested on its own. KetcherSurface.tsx measures the drawing and does
 * what this says.
 *
 * WHY. A board grows a chain in one direction. A chain started mid-board
 * reaches the edge after four or five carbons, and a tap on an atom that is
 * off the board lands nowhere (round 2 critic: "Draw hexan-1-ol" could not be
 * finished on a 390px phone).
 */

/** An atom this close to the board's edge, in px, sends the drawing back to the middle. */
export const EDGE = 24;
/** The clear band the drawing gets on each side when it is made smaller to fit. Wide enough for a "Br" or "OH" label. */
export const MARGIN = 40;
/** The drawing is never made smaller than this. Below it a finger cannot pick an atom. */
export const SMALLEST_ZOOM = 0.5;

/** The box round every atom, in px from the board's top left corner. */
export interface DrawnBox {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

export interface FitPlan {
  /** True when the drawing should go back to the middle of the board. */
  readonly recenter: boolean;
  /** The zoom to set first, or null to leave the size alone. */
  readonly zoom: number | null;
}

const STAY: FitPlan = { recenter: false, zoom: null };

/**
 * What to do with a drawing that takes up `drawn` on a board `width` by
 * `height` px, shown at `zoom`. Nothing, while every atom is at least EDGE
 * inside the board. Otherwise recenter, and first shrink if the drawing is
 * wider or taller than the board less a MARGIN on each side.
 */
export function planFit(drawn: DrawnBox, width: number, height: number, zoom: number): FitPlan {
  if (width < 2 * MARGIN + 1 || height < 2 * MARGIN + 1) return STAY;
  const inside = drawn.left >= EDGE && drawn.top >= EDGE && drawn.right <= width - EDGE && drawn.bottom <= height - EDGE;
  if (inside) return STAY;
  // How much of the room the drawing takes. Over 1, it cannot fit at this size.
  const over = Math.max((drawn.right - drawn.left) / (width - 2 * MARGIN), (drawn.bottom - drawn.top) / (height - 2 * MARGIN));
  if (over <= 1) return { recenter: true, zoom: null };
  const smaller = Math.max(SMALLEST_ZOOM, Math.floor((zoom / over) * 100) / 100);
  return { recenter: true, zoom: smaller < zoom ? smaller : null };
}
