import { useSyncExternalStore } from "react";
import { isReducedMotion, useReducedMotionPref } from "@/lib/motionPref";
import { readAnalyticsConsent, setAnalyticsConsent } from "@/lib/analytics";

/**
 * The three site settings, theme, Reduce motion and Share usage stats, as hooks.
 *
 * They were written inside the footer. Me's Settings and Appearance panes now show the
 * same switches (owner, 19 Nov), and two copies of the toggle-and-save code is two
 * places to drift. Both surfaces read the live value from the page (an attribute on
 * <html>, or the consent store), so flipping one moves the other at once.
 *
 * React pattern: `useSyncExternalStore` subscribes a component to a value kept outside
 * React and re-renders it when that value changes.
 */

export type Look = "white" | "lavender" | "dark";

/** The page looks in the order they are offered. Clouds is `white` for historical reasons. */
export const LOOKS: readonly { id: Look; label: string; chip: string }[] = [
  { id: "white", label: "Clouds", chip: "linear-gradient(180deg, #cfeaf6, #ffffff)" },
  { id: "lavender", label: "Lavender", chip: "linear-gradient(180deg, #e1e7ff, #d8e6ff)" },
  { id: "dark", label: "Dark", chip: "#101827" },
];

function currentLook(): Look {
  if (typeof document === "undefined") return "white";
  const root = document.documentElement;
  if (root.classList.contains("dark")) return "dark";
  return root.getAttribute("data-look") === "white" ? "white" : "lavender";
}

function subscribeToLook(onChange: () => void) {
  if (typeof MutationObserver === "undefined") return () => {};
  const watcher = new MutationObserver(onChange);
  watcher.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-look"] });
  return () => watcher.disconnect();
}

/**
 * Set the page look. The same steps as the theme toggler on the deck pages: crossfade
 * every surface for the swap, set the attributes, and save the choice so index.html's
 * pre-paint script restores it on the next load. Dark leaves the saved page colour
 * alone. It writes the key by hand so the site does not load the game's settings;
 * `blueberry:look` tells that store if it is already running.
 */
export function chooseLook(next: Look) {
  const root = document.documentElement;
  root.classList.add("theme-transition");
  window.setTimeout(() => root.classList.remove("theme-transition"), 260);
  root.classList.toggle("dark", next === "dark");
  if (next !== "dark") {
    root.toggleAttribute("data-look", next === "white");
    if (next === "white") root.setAttribute("data-look", "white");
    document.getElementById("bb-ground-override")?.remove();
  }
  try {
    localStorage.setItem("theme", next === "dark" ? "dark" : "light");
    if (next !== "dark") {
      localStorage.setItem("blueberry.ground.v1", JSON.stringify({ preset: next, custom: "#2742a5" }));
    }
  } catch {
    /* private mode: the choice lasts until reload */
  }
  window.dispatchEvent(new Event("blueberry:look"));
}

export function useLook(): [Look, (next: Look) => void] {
  const look = useSyncExternalStore(subscribeToLook, currentLook, () => "white" as Look);
  return [look, chooseLook];
}

/**
 * Reduce motion on or off. Motion is one attribute, `html[data-motion="reduced"]`
 * (src/lib/motionPref.ts). Saved as "reduced" or "full", so index.html can honour
 * the choice before first paint even when it disagrees with the OS setting.
 */
export function setReducedMotion(next: boolean) {
  if (next) document.documentElement.setAttribute("data-motion", "reduced");
  else document.documentElement.removeAttribute("data-motion");
  try {
    localStorage.setItem("motion", next ? "reduced" : "full");
  } catch {
    /* private mode: the choice lasts until reload */
  }
}

export function useReduceMotionSwitch(): [boolean, () => void] {
  const reduced = useReducedMotionPref();
  return [reduced, () => setReducedMotion(!isReducedMotion())];
}

/**
 * Share usage stats on or off (owner, 24 Oct): the opt-in for first-party analytics
 * (src/lib/analytics.ts). Off until switched on; switching off forgets what the device kept.
 */
const CONSENT_EVENT = "blueberry:analytics-consent";

function subscribeToUsage(onChange: () => void) {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(CONSENT_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CONSENT_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

const usageOn = () => readAnalyticsConsent() === "granted";

export function useUsageStatsSwitch(): [boolean, () => void] {
  const on = useSyncExternalStore(subscribeToUsage, usageOn, () => false);
  return [on, () => setAnalyticsConsent(usageOn() ? "declined" : "granted")];
}
