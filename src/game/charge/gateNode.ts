/**
 * What a map stop costs and where it opens, for every page that starts one.
 * The Path and the study plan both use it, so they never disagree on the
 * address or the price of a lesson. Null when nothing is written for the stop.
 */
import { hrefForLesson } from "../app/routes";
import { economyKindFor, isSectionFinal, type PathwayNode } from "../demo/pathwayMap";
import type { ChargeGateNode } from "./chargeGateModel";

export function gateNodeFor(node: PathwayNode): ChargeGateNode | null {
  if (node.playable === undefined) return null;
  return {
    id: node.id,
    kind: economyKindFor(node.kind, node.playable),
    title: node.title,
    href: hrefForLesson(node.id),
    // A section's closing quiz or the unit checkpoint: the final price (owner 2026-10-20).
    ...(isSectionFinal(node) ? { final: true } : {}),
  };
}
