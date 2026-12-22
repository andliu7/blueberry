/**
 * Reactions mode to the arrows (owner, 17 Dec 2026): when the sandbox has a
 * worked mechanism for the reaction on screen, a button jumps straight to it.
 * Reads the generator's small index, not the mechanisms themselves, so
 * Reactions mode does not load every step of every mechanism.
 */
import { MECHANISM_INDEX_U0 } from "./mechanisms/u0.index.generated";

/** The mechanism id that draws this pair's outcome, or null when the sandbox has none. */
export function mechanismFor(pairId: string, family: string): string | null {
  return MECHANISM_INDEX_U0.find((row) => row.pair === pairId && row.family === family)?.id ?? null;
}
