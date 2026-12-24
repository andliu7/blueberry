/**
 * Requests for reactions the database does not have yet.
 *
 * When "React these" ends in "Not in our database yet", the molecules are
 * kept here so the student sees the request was noted, and so the list can be
 * sent to the server once there is a table for it (design doc, "Not built").
 *
 * The page shows the list ("Your requests") so a request is never a line that
 * vanishes; each can be opened again or removed.
 *
 * Stored in: this browser only, localStorage key "blueberry.scan.requests.v1".
 * Nothing is sent anywhere. At most 50 are kept; the oldest drop off.
 */
import type { UnknownReason } from "./types";

export interface ScanRequest {
  /** ISO time the request was made. */
  readonly at: string;
  /** The molecules, canonical SMILES, sorted. */
  readonly molecules: readonly string[];
  readonly reason: UnknownReason;
  /** Named conditions given with the molecules (reagent ids). Absent on requests saved before conditions existed. */
  readonly conditions?: readonly string[];
}

const KEY = "blueberry.scan.requests.v1";
const KEEP = 50;

interface Store {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function store(): Store | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

export function loadRequests(from: Store | null = store()): readonly ScanRequest[] {
  if (from === null) return [];
  try {
    const parsed = JSON.parse(from.getItem(KEY) ?? "[]") as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((r): r is ScanRequest => typeof r === "object" && r !== null && typeof (r as ScanRequest).at === "string" && Array.isArray((r as ScanRequest).molecules));
  } catch {
    return [];
  }
}

/**
 * Note a request. The same molecules asked twice are one request (the newer
 * time wins). Returns false when the browser would not store it, so the page
 * never claims "saved" when it was not.
 */
export function logRequest(molecules: readonly string[], reason: UnknownReason, now: Date = new Date(), to: Store | null = store(), conditions: readonly string[] = []): boolean {
  if (to === null) return false;
  const sorted = [...molecules].sort();
  const tags = [...conditions].sort();
  const same = (r: ScanRequest) => r.molecules.length === sorted.length && r.molecules.every((m, i) => m === sorted[i]) && (r.conditions ?? []).join() === tags.join();
  const made: ScanRequest = tags.length > 0 ? { at: now.toISOString(), molecules: sorted, reason, conditions: tags } : { at: now.toISOString(), molecules: sorted, reason };
  const next = [...loadRequests(to).filter((r) => !same(r)), made].slice(-KEEP);
  try {
    to.setItem(KEY, JSON.stringify(next));
    return true;
  } catch {
    return false;
  }
}

/** Take one request off the list (by its time), or all of them with no time given. Returns what is left. */
export function removeRequest(at: string | null, from: Store | null = store()): readonly ScanRequest[] {
  if (from === null) return [];
  const next = at === null ? [] : loadRequests(from).filter((r) => r.at !== at);
  try {
    from.setItem(KEY, JSON.stringify(next));
  } catch {
    return loadRequests(from);
  }
  return next;
}
