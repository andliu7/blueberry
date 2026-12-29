/**
 * The order of the left rail on a computer or an iPad (owner, 15 Dec: "Can
 * you reorder the things in the left column"). Shell.tsx draws the rail from
 * this list; the phone's bottom bar keeps its own order (BAR_ITEMS in
 * routes.ts), because there Focus has to stay in the raised middle slot.
 *
 * THREE GROUPS, in the order a student uses them (HCI handbook 5.3, N03c p22:
 * "high-frequency or critical user paths receive prominence"):
 *
 *   1. Learn:     Path, Cards. Lessons and review, the two things a student
 *                 opens nearly every visit, so they sit first, where the eye
 *                 and the pointer start.
 *   2. Practise:  Focus, Sandbox. The study timer and the molecule playground,
 *                 tools a student reaches for during a study block.
 *   3. Progress:  Feed, Reactions, Challenges, Shop. Daily quests, the
 *                 reaction of the day, the challenge road and spending what was earned: the reward
 *                 loop, which comes after the work.
 *
 * Each group is drawn with extra space above it (Gestalt proximity, N07 p20:
 * group by white space rather than borders), so a student scans three small
 * groups instead of one list of nine (Hick-Hyman, N06 p12: choice time grows
 * with the number of options in view). Settings sits apart at the very bottom,
 * where most apps keep it, and Train lives in the side menu.
 */
import type { BarItemId } from "./routes";

/** A rail entry: one of the bar's tabs, or a Path section that has its own tab. */
export type RailEntryId = BarItemId | "reactions" | "challenges" | "shop";

export const RAIL_GROUPS: readonly (readonly RailEntryId[])[] = [
  ["pathway", "cards"],
  ["focus", "sandbox"],
  ["feed", "reactions", "challenges", "shop"],
];

/** The same entries as one flat list, top to bottom. */
export const RAIL_ORDER: readonly RailEntryId[] = RAIL_GROUPS.flat();

/** True for the first entry of every group after the first: it gets the extra space above it. */
export function startsRailGroup(id: RailEntryId): boolean {
  return RAIL_GROUPS.slice(1).some((group) => group[0] === id);
}
