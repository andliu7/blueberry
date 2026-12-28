/**
 * The last few searches, on this device only (design: reaction-lessons.md, section 5.4). Nothing is sent anywhere.
 * A search is kept when the student does something with it (opens a result, presses Enter, taps a word), not on every
 * letter. An unreadable record reads as empty.
 */
import { browserStorage, type SettingsStorage } from "../../settings/settingsStorage";

export const RECENT_KEY = "blueberry.search.recent.v1";
export const RECENT_MAX = 5;
const LONGEST = 60;

export function readRecent(storage: SettingsStorage = browserStorage()): readonly string[] {
  try {
    const parsed: unknown = JSON.parse(storage.getItem(RECENT_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string" && x.trim() !== "").slice(0, RECENT_MAX) : [];
  } catch {
    return [];
  }
}

/** The list with this search first, once, whatever its capitals. Pure. */
export function withRecent(list: readonly string[], query: string): readonly string[] {
  const q = query.trim().replace(/\s+/g, " ");
  if (q.length < 2 || q.length > LONGEST) return list;
  return [q, ...list.filter((x) => x.toLowerCase() !== q.toLowerCase())].slice(0, RECENT_MAX);
}

export function rememberSearch(query: string, storage: SettingsStorage = browserStorage()): readonly string[] {
  const next = withRecent(readRecent(storage), query);
  storage.setItem(RECENT_KEY, JSON.stringify(next));
  return next;
}

export function clearRecent(storage: SettingsStorage = browserStorage()): readonly string[] {
  storage.setItem(RECENT_KEY, "[]");
  return [];
}
