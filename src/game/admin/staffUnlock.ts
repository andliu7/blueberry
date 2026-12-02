/**
 * Staff see the whole path open (owner, 9 Nov: staff should see everything a
 * student can see, unlocked).
 *
 * DISPLAY ONLY. This takes the status the pathway is about to draw and turns
 * every "locked" stop that has content into "open". It writes nothing: no
 * journal event, no progress, no coins, no entitlement, and it never calls the
 * server. Staff progress stays what the journal says, so "done" and START do
 * not move. A student who forced this in the browser would open lessons that
 * already ship in the public bundle; anything paid is still decided by RLS and
 * the billing functions.
 *
 * A stop with nothing written behind it (`queued`) stays shut, because there
 * is nothing to open.
 *
 * Pure and tiny on purpose: the pathway is in the entry chunk and imports this.
 */
import type { AccountRole } from "@/lib/account";
import type { MapNodeStatus } from "../tabs/pathway/pathwayState";
import type { GatedPathway } from "../tabs/pathway/reviewCheckpoints";
import { isStaffRole } from "./staff";

export function openForStaff(role: AccountRole, gated: GatedPathway): GatedPathway {
  if (!isStaffRole(role)) return gated;
  let changed = false;
  const nodes = new Map<string, MapNodeStatus>(gated.status.nodes);
  for (const [id, node] of nodes) {
    if (node.state === "locked" && !node.queued) {
      nodes.set(id, { ...node, state: "open" });
      changed = true;
    }
  }
  if (!changed && gated.gatedBy.size === 0) return gated;
  // No stop is held by a review once every stop is open, so no "finish the review first" line is drawn.
  return { status: { ...gated.status, nodes }, gatedBy: new Map() };
}
