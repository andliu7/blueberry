/**
 * THE PRACTICE LADDER (gauntlet 1 Dec 2026, piece H; reports/gauntlet-dec01/DESIGN.md H2).
 *
 * Per answer, the next question is one rung harder after two right in a row
 * and one rung easier after a miss. A skill says "got it" once its top rung
 * has been held twice in a row. Pure: no clock, no storage, no React, so the
 * suite replays it (test/practiceLadder.test.ts).
 *
 * A SKILL is a pathway node id (for the reaction drill, `drill:<unit>:<family>`).
 * An item's difficulty `d` is 1..3: a pool entry's declared mastery level
 * (L1 recall -> 1, L2 -> 2, L3 produce -> 3; L0 is a first meeting and is
 * played as 1), or a drill item's generated `level`.
 *
 * WHY TOP RUNG COMES FROM THE POOL. A pool with no level 3 item can still be
 * "got it" at 2. Asking for a rung nobody wrote would make the label
 * unreachable, which is a lie of omission.
 *
 * The ladder does not decide when a run clears or pays: practice/run.ts keeps
 * its queue, its in-a-row tiers and its requeue-once rule. The ladder only
 * picks which unseen problem comes next (inRun.ts).
 */

import { declaredLevel, type MasteryLevel } from "../beats/types";
import type { PoolEntry } from "../content/u1/types";

export type Rung = 1 | 2 | 3;

export interface LadderState {
  readonly skill: string;
  /** The difficulty the next item is drawn at. */
  readonly rung: Rung;
  /** Right answers in a row at this rung. */
  readonly streakAtRung: number;
  /** Reached and held the top rung. Never cleared by a miss inside the session. */
  readonly gotIt: boolean;
}

/** Two right in a row at a rung moves up one. */
export const UP_AFTER = 2;
/** Two right in a row at the skill's top rung sets "got it". */
export const GOT_IT_AT_TOP = 2;

export function clampRung(n: number): Rung {
  return n >= 3 ? 3 : n <= 1 ? 1 : 2;
}

export function startLadder(skill: string, startRung: Rung): LadderState {
  return { skill, rung: startRung, streakAtRung: 0, gotIt: false };
}

/**
 * One answer lands. `topRung` is the highest difficulty the skill's pool holds.
 *   right: streak + 1; at UP_AFTER below the top, climb one rung and restart
 *          the streak; at the top, GOT_IT_AT_TOP sets gotIt
 *   miss:  drop one rung (floor 1), streak 0, gotIt unchanged
 */
export function answer(state: LadderState, right: boolean, topRung: Rung): LadderState {
  const top = topRung;
  // A start rung above what the pool holds is read as the top.
  const rung = clampRung(Math.min(state.rung, top));
  if (!right) return { ...state, rung: clampRung(rung - 1), streakAtRung: 0 };
  const streak = state.streakAtRung + 1;
  if (rung >= top) {
    return { ...state, rung, streakAtRung: streak, gotIt: state.gotIt || streak >= GOT_IT_AT_TOP };
  }
  if (streak >= UP_AFTER) return { ...state, rung: clampRung(rung + 1), streakAtRung: 0 };
  return { ...state, rung, streakAtRung: streak };
}

export interface LadderItem {
  readonly id: string;
  readonly d: Rung;
}

/**
 * The next item: an unseen one at the rung; else the nearest rung below; else
 * the nearest above; else null (the pool has honestly run out). Within a rung
 * the given order wins, so authored order is kept.
 */
export function pickItem(items: readonly LadderItem[], state: LadderState, seen: ReadonlySet<string>): string | null {
  const fresh = items.filter((item) => !seen.has(item.id));
  if (fresh.length === 0) return null;
  const at = (d: number) => fresh.find((item) => item.d === d)?.id ?? null;
  const exact = at(state.rung);
  if (exact !== null) return exact;
  for (let d = state.rung - 1; d >= 1; d -= 1) {
    const below = at(d);
    if (below !== null) return below;
  }
  for (let d = state.rung + 1; d <= 3; d += 1) {
    const above = at(d);
    if (above !== null) return above;
  }
  return null;
}

/** The highest difficulty the items hold; 1 for an empty list. */
export function topRungOf(items: readonly LadderItem[]): Rung {
  return clampRung(items.reduce((top, item) => Math.max(top, item.d), 1));
}

/** Where a practice run starts: pace +1 or a skill that slipped on a revisit starts at 2, otherwise at 1. */
export function startRungFor(pace: -1 | 0 | 1, slipped = false): Rung {
  return pace > 0 || slipped ? 2 : 1;
}

function rungOfLevel(level: MasteryLevel): Rung {
  return clampRung(level === 0 ? 1 : level);
}

/** A pool entry's difficulty, read from the levels its author declared. Never typed by hand here. */
export function entryDifficulty(entry: PoolEntry): Rung {
  const item = entry.item;
  switch (item.kind) {
    case "mcq":
      return rungOfLevel(declaredLevel(item.beat.levels));
    case "sort":
      return rungOfLevel(declaredLevel(item.content.beat.levels));
    case "draw":
      return rungOfLevel(declaredLevel(item.beat.levels));
    // The two typed surfaces play at fixed rungs in PracticeRunner (Keq at 2, the NMR pick at 1).
    case "keqTyped":
      return 2;
    case "nmrProduct":
      return 1;
    case "route":
      return rungOfLevel(declaredLevel(item.spec.levels));
    default:
      return 1;
  }
}

export function ladderItems(entries: readonly PoolEntry[]): readonly LadderItem[] {
  return entries.map((entry) => ({ id: entry.id, d: entryDifficulty(entry) }));
}
