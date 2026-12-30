/** What the energy sheet needs to know about a lesson's Challenge, for every key that starts one from inside a lesson. */
import { hrefForChallenge } from "../app/routes";
import { economyKindFor, pathwayNode } from "../demo/pathwayMap";
import type { ChargeGateNode } from "./chargeGateModel";

export function challengeCharge(node: string): ChargeGateNode {
  const mapNode = pathwayNode(node);
  return {
    id: node,
    kind: mapNode?.playable === undefined ? "concept" : economyKindFor(mapNode.kind, mapNode.playable),
    title: mapNode?.title ?? node,
    href: hrefForChallenge(node),
    challenge: true,
  };
}
