/**
 * The reaction-type registry the Cards picker reads (PLAN section 9).
 *
 * Hand-written on purpose and holds no chemistry: one row per BUILT group, each
 * a lazy import so a group's generated data is its own chunk and never part of
 * the Cards tab's first load. A group that is not generated yet gets no row.
 * The Cards shelf imports this file, so it must stay tiny: no static import of
 * any group's data or screen. A row with view "flowchart" (or any later non-wheel
 * view) names its own lazy screen instead of wheel data. Room for about eight.
 */

import type { ReactionTypeEntry } from "./types";

export const REACTION_TYPES: readonly ReactionTypeEntry[] = [
  {
    id: "aldehydes-ketones",
    title: "Aldehydes and ketones",
    blurb: "Every reaction at the carbonyl and the α-carbon, on one wheel.",
    view: "wheel",
    load: () => import("./aldehydesKetones.generated").then((m) => m.GROUP),
  },
];

export function reactionType(id: string | null | undefined): ReactionTypeEntry | undefined {
  return id === null || id === undefined ? undefined : REACTION_TYPES.find((t) => t.id === id);
}
