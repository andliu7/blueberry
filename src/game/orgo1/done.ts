/** Which draft lessons were finished, in this browser only. No coins, no streak, no journal, no sync. */
const KEY = "blueberry.o1draft.done";

export function readDone(): ReadonlySet<string> {
  try {
    const list: unknown = JSON.parse(window.localStorage.getItem(KEY) ?? "[]");
    return new Set(Array.isArray(list) ? list.filter((id): id is string => typeof id === "string") : []);
  } catch {
    return new Set();
  }
}

export function markDone(id: string): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify([...new Set([...readDone(), id])]));
  } catch {
    // Storage is blocked: the lesson still played, it is just not remembered.
  }
}
