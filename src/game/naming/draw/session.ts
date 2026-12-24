/**
 * Which names a practice set asks, and in what order. Pure: the random
 * source is passed in, so a test can fix it.
 *
 * A set climbs: one-thing names first, then a main group with a substituent,
 * then a ring. A missed name comes back once at the end of the set.
 */
import type { NameDrawItem } from "./types";

/** How many names of each tier a set asks, easiest first. */
export const SET_SHAPE: readonly (readonly [1 | 2 | 3, number])[] = [
  [1, 2],
  [2, 3],
  [3, 1],
];

function pick<T>(from: readonly T[], count: number, random: () => number): T[] {
  const pool = [...from];
  const out: T[] = [];
  while (out.length < count && pool.length > 0) {
    out.push(pool.splice(Math.floor(random() * pool.length), 1)[0]!);
  }
  return out;
}

/**
 * One set. `first` puts a named item at the front (a link to one name opens
 * on it); the rest of the set follows the usual climb without repeating it.
 */
export function buildSet(items: readonly NameDrawItem[], random: () => number, first?: string | null): NameDrawItem[] {
  const lead = first == null ? undefined : items.find((item) => item.id === first);
  const rest = items.filter((item) => item !== lead);
  const out: NameDrawItem[] = lead === undefined ? [] : [lead];
  for (const [tier, count] of SET_SHAPE) {
    const taken = out.filter((item) => item.tier === tier).length;
    out.push(...pick(rest.filter((item) => item.tier === tier), Math.max(0, count - taken), random));
  }
  return out.sort((a, b) => (a === lead ? -1 : b === lead ? 1 : a.tier - b.tier));
}
