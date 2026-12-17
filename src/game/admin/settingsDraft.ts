/**
 * The admin settings draft: what the page shows, what is saved, and whether they differ.
 *
 * Pure on purpose (no React, no storage) so the save bar's "is anything changed?" rule is
 * tested alone (src/game/test/adminSettingsCorbel.test.ts). The page reads the saved values
 * with readSaved(), keeps a draft in state, and shows the save bar while isDirty() is true.
 * Every value here already exists somewhere, or is a pure local preference: see
 * documentation/designs/admin-settings-corbel.md.
 *
 * Where you see it: nowhere on its own. It is the logic behind #/app/admin/settings.
 * Points to: src/lib/sitePrefs.ts (only for the type of the page look).
 * Used by: AdminSettings.tsx (the settings page), TaskBoard.tsx (reads which view to open
 * on), and the test file named above.
 * Stored in: this browser's localStorage, under "bb-admin-nav" (sidebar open or collapsed)
 * and "bb-admin-board-view" (board or calendar). Nothing here goes to the server.
 */
import type { Look } from "@/lib/sitePrefs";

/** The two views the task board can open on. */
export type BoardView = "board" | "calendar";

/**
 * Every setting the page can change, as one object. The page keeps two copies of it:
 * what is saved, and the draft the switches are showing.
 */
export interface AdminSettingsValues {
  /** The page look, src/lib/sitePrefs.ts. */
  readonly look: Look;
  /** html[data-motion="reduced"], src/lib/motionPref.ts. */
  readonly reduceMotion: boolean;
  /** The admin sidebar starts hidden ("bb-admin-nav" = "collapsed"). */
  readonly navCollapsed: boolean;
  /** Which view the task board opens on ("bb-admin-board-view"). */
  readonly boardView: BoardView;
  /** First-party usage stats opt-in, src/lib/analytics.ts. */
  readonly usageStats: boolean;
}

/** The name of any one setting above. */
export type SettingKey = keyof AdminSettingsValues;

/**
 * The localStorage key names. AdminSettings.tsx writes both. AdminHome.tsx reads the first
 * one too, with the same text typed out by hand rather than imported.
 */
export const NAV_KEY = "bb-admin-nav";
export const BOARD_VIEW_KEY = "bb-admin-board-view";

/** The keys whose values differ, in a fixed order (the save bar counts them). */
export function changedKeys(saved: AdminSettingsValues, draft: AdminSettingsValues): SettingKey[] {
  return (Object.keys(saved) as SettingKey[]).filter((k) => saved[k] !== draft[k]);
}

/** True while the save bar should show. Flipping a switch and flipping it back is not a change. */
export function isDirty(saved: AdminSettingsValues, draft: AdminSettingsValues): boolean {
  return changedKeys(saved, draft).length > 0;
}

/** "1 change" / "3 changes", for the save bar. */
export function changeLabel(n: number): string {
  return `${n} unsaved ${n === 1 ? "change" : "changes"}`;
}

/** The board's opening view from storage; anything unknown is the board. */
export function parseBoardView(raw: string | null): BoardView {
  return raw === "calendar" ? "calendar" : "board";
}

/** Read the board view preference; blocked storage reads as the board. */
export function readBoardView(): BoardView {
  try {
    return parseBoardView(window.localStorage.getItem(BOARD_VIEW_KEY));
  } catch {
    return "board";
  }
}
