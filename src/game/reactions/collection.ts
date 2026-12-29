/**
 * The reaction collection (design: reaction-rounds-and-daily.md, section 4).
 * Pure: turns the device record into one card per reaction. Reads only; the
 * rounds that fill a card are won in the drawing.
 */
import { goldOpensAt, type MechProgress } from "../sandbox/mechanismProgress";
import type { SandboxMechanism } from "../sandbox/mechanismTypes";

export type CardState = "empty" | "filled" | "gold";

export interface ReactionCard {
  readonly mech: SandboxMechanism;
  readonly state: CardState;
  /** When a filled card can turn gold, in ms. Null for the other two states. */
  readonly goldFrom: number | null;
  /** Finished at least once, but not yet clean and unhelped. */
  readonly started: boolean;
}

export interface CardGroup {
  readonly unit: number;
  readonly cards: readonly ReactionCard[];
  /** Filled and gold together. */
  readonly have: number;
}

export function cardGroups(all: readonly SandboxMechanism[], progress: MechProgress): readonly CardGroup[] {
  const units = [...new Set(all.map((m) => m.unit))].sort((a, b) => a - b);
  return units.map((unit) => {
    const cards = all
      .filter((m) => m.unit === unit)
      .map((mech): ReactionCard => {
        const record = progress.byId[mech.id];
        const state: CardState = record?.goldAt !== undefined ? "gold" : record?.soloAt !== undefined ? "filled" : "empty";
        return { mech, state, goldFrom: goldOpensAt(record), started: state === "empty" && record?.status === "done" };
      });
    return { unit, cards, have: cards.filter((c) => c.state !== "empty").length };
  });
}
