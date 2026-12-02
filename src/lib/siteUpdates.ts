/**
 * Which site updates this browser has already seen.
 *
 * The Notifications page (`#/d/notifications`) lists decks added to the site, and
 * the Me rail shows a count beside its row. This file is the rule for that count,
 * kept out of the components so it can be tested without a DOM.
 *
 * Three rules, each one a defect before 9 Nov:
 *
 * 1. **A first visit has nothing unread.** "Unread" means new since you were last
 *    here. A browser that has never been here has no "last here", so the first
 *    visit records what exists as the baseline. Before, a brand new visitor was
 *    told they had unread notifications about a deck added three months earlier.
 * 2. **Opening the page clears the count at once.** The count used to be read from
 *    localStorage during render and written back in an effect, with nothing to
 *    cause a second render, so the badge stayed up while you were looking at the
 *    very list it counted.
 * 3. **Nothing is invented.** Every row comes from a real deck. There is no
 *    server-side notification table, so nothing here can say more than that.
 */

export const SEEN_KEY = "blueberry_seen_updates";

type Store = Pick<Storage, "getItem" | "setItem">;

function store(): Store | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

/** The ids already seen, or `null` when this browser has never recorded any. */
export function readSeen(from: Store | null = store()): Set<string> | null {
  try {
    const raw = from?.getItem(SEEN_KEY);
    if (raw == null) return null;
    const parsed: unknown = JSON.parse(raw);
    return new Set(Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : []);
  } catch {
    // A corrupt entry is treated as a first visit rather than as "all unread".
    return null;
  }
}

/** Kept for callers that only want a set. A first visit reads as empty. */
export function loadSeen(): Set<string> {
  return readSeen() ?? new Set();
}

export function writeSeen(seen: ReadonlySet<string>, to: Store | null = store()): void {
  try {
    to?.setItem(SEEN_KEY, JSON.stringify([...seen]));
  } catch {
    // Private browsing refuses localStorage. Nothing to recover.
  }
}

/** The ids not seen yet, in the order given. A first visit (`null`) has none. */
export function unreadIds(ids: readonly string[], seen: ReadonlySet<string> | null): string[] {
  if (seen === null) return [];
  return ids.filter((id) => !seen.has(id));
}

/**
 * What the seen set should become, or `null` when it should stay as it is.
 *
 * `viewing` is whether the Notifications page is the one on screen. A first visit
 * records everything wherever it lands; after that only looking at the list
 * marks anything read.
 */
export function nextSeen(
  ids: readonly string[],
  seen: ReadonlySet<string> | null,
  viewing: boolean,
): Set<string> | null {
  if (seen === null) return new Set(ids);
  if (!viewing) return null;
  const unread = unreadIds(ids, seen);
  return unread.length === 0 ? null : new Set([...seen, ...unread]);
}
