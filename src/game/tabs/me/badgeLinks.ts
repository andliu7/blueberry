/**
 * Where each badge is earned, so a row on Me can take the student there. A
 * lesson badge goes to the exact lesson when there is one to name.
 */
import type { EconomyEvent } from "@blueberry/economy";
import { hrefForMistakes, hrefForPathNode, hrefForSandbox, hrefForTab } from "../../app/routes";
import { PATHWAY_UNITS } from "../../demo/pathwayMap";
import { canTurnGold, goldNodes } from "../pathway/gold";
import { deriveMapPathway, statusOf } from "../pathway/pathwayState";
import type { BadgeId } from "./badgeLadder";

const toNode = (id: string | undefined): string => (id === undefined ? hrefForTab("pathway") : hrefForPathNode(id));

export function badgeLinks(journal: readonly EconomyEvent[]): Readonly<Record<BadgeId, string>> {
  const status = deriveMapPathway(PATHWAY_UNITS, journal);
  const done = (id: string) => ["done", "review"].includes(statusOf(status, id).state);
  const nodes = PATHWAY_UNITS.flatMap((unit) => unit.nodes).filter((node) => node.playable !== undefined);
  const gold = goldNodes(journal);
  const quests = nodes.filter((node) => node.kind === "branch" && !done(node.id));
  // With none open yet, the first one's own sheet says what opens it.
  const quest = quests.find((node) => statusOf(status, node.id).state !== "locked") ?? quests[0];
  const path = hrefForTab("pathway");
  return {
    fresh: path,
    activation: path,
    steady: path,
    gold: toNode(nodes.find((node) => done(node.id) && canTurnGold(node.id) && !gold.has(node.id))?.id),
    side: toNode(quest?.id),
    bond: hrefForSandbox("mechanism"),
    flip: hrefForTab("cards"),
    // Daily quests are on the Feed, and finishing them earns presents.
    unboxing: hrefForTab("feed"),
    second: hrefForMistakes(),
    daily: hrefForTab("pathway", "reactions"),
  };
}
