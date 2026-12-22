/**
 * The admin's own dark mode (owner, 17 Dec 2026).
 *
 * Separate from the student theme on purpose: an admin can read the dashboard
 * dark while the app underneath stays the way students see it. It works by
 * putting the `dark` class on the admin's own root element (the admin pages and
 * the side panel), and the game's colour tokens already flip under any `.dark`
 * ancestor (src/game/theme.css). Nothing outside those roots changes.
 *
 * Where you see it: the moon key in the admin sidebar and in the admin side panel.
 * Stored in: localStorage "bb-admin-theme" ("light" or "dark"), this browser only.
 */
import { useCallback, useSyncExternalStore } from "react";

export type AdminTheme = "light" | "dark";

const KEY = "bb-admin-theme";
const EVENT = "bb-admin-theme-change";

export function readAdminTheme(): AdminTheme {
  try {
    return window.localStorage.getItem(KEY) === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

export function saveAdminTheme(theme: AdminTheme): void {
  try {
    window.localStorage.setItem(KEY, theme);
  } catch {
    /* a private window: the choice lasts until the page closes */
  }
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** The admin theme, and a function that flips it. Every admin surface follows at once. */
export function useAdminTheme(): { theme: AdminTheme; toggle: () => void } {
  const theme = useSyncExternalStore(subscribe, readAdminTheme, () => "light" as AdminTheme);
  const toggle = useCallback(() => saveAdminTheme(readAdminTheme() === "dark" ? "light" : "dark"), []);
  return { theme, toggle };
}

/** The class an admin root carries: "dark" when the admin theme is dark, else nothing. */
export const adminThemeClass = (theme: AdminTheme): string => (theme === "dark" ? " dark" : "");
