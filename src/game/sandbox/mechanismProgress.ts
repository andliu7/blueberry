/**
 * What the student has done with each sandbox mechanism, on this device only
 * (design: sandbox-reaction-trainer.md, section 11.1). No table and no server:
 * syncing it to the account is a separate design.
 *
 *   done     every step drawn
 *   watched  played before it was drawn
 *
 * The best status ever reached is kept: done beats watched. An unreadable
 * record reads as empty.
 */

import { browserStorage, type SettingsStorage } from "../settings/settingsStorage";

export const MECH_PROGRESS_KEY = "blueberry.sandbox.mech.v1";

export type MechStatus = "done" | "watched";

export interface MechProgress {
  readonly v: 1;
  readonly byId: Readonly<Record<string, { readonly status: MechStatus; readonly at: number }>>;
}

const EMPTY: MechProgress = { v: 1, byId: {} };
const RANK: Readonly<Record<MechStatus, number>> = { watched: 1, done: 2 };

export function readProgress(storage: SettingsStorage = browserStorage()): MechProgress {
  try {
    const raw = storage.getItem(MECH_PROGRESS_KEY);
    if (raw === null) return EMPTY;
    const parsed = JSON.parse(raw) as Partial<MechProgress>;
    if (parsed.v !== 1 || typeof parsed.byId !== "object" || parsed.byId === null) return EMPTY;
    return { v: 1, byId: parsed.byId };
  } catch {
    return EMPTY;
  }
}

/** The record with `id` raised to `status`, never lowered. Pure. */
export function withStatus(p: MechProgress, id: string, status: MechStatus, at: number): MechProgress {
  const was = p.byId[id];
  if (was !== undefined && RANK[was.status] >= RANK[status]) return p;
  return { v: 1, byId: { ...p.byId, [id]: { status, at } } };
}

export function markProgress(id: string, status: MechStatus, storage: SettingsStorage = browserStorage()): MechProgress {
  const next = withStatus(readProgress(storage), id, status, Date.now());
  storage.setItem(MECH_PROGRESS_KEY, JSON.stringify(next));
  return next;
}
