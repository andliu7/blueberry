/**
 * THE ONLY DOOR to the Orgo I draft. Every other file in this folder is loaded from here and nowhere else.
 *
 * `import.meta.env.DEV` is written on the same line as each `import()`, so a production build turns the line
 * into `null` and never emits the files. The words of the draft sit behind the same check, so they are not in
 * a build either. At run time the page must also be on localhost. test/orgo1Draft.test.ts holds this, and
 * scripts/check-paywall-preview-absent.mjs checks every finished build for it.
 */
import { lazy, useSyncExternalStore } from "react";
import { previewAllowed } from "../app/previewGate";

export const Orgo1Path = import.meta.env.DEV ? lazy(() => import("./Orgo1Path")) : null;
export const Orgo1Run = import.meta.env.DEV ? lazy(() => import("./Orgo1Run")) : null;

/** What the course chip says, or null in a production build. */
export const O1_DRAFT = import.meta.env.DEV ? { name: "Orgo I (draft)", note: "Draft, not checked by a chemist", key: "blueberry.o1draft.open" } : null;

export function o1Allowed(): boolean {
  return O1_DRAFT !== null && typeof window !== "undefined" && previewAllowed({ dev: import.meta.env.DEV, hostname: window.location.hostname });
}

/** A lesson address that belongs to the draft. Orgo II ids never start this way (test). */
export function isO1Node(node: string): boolean {
  return import.meta.env.DEV && node.startsWith("o1-");
}

const listeners = new Set<() => void>();

export function o1Open(): boolean {
  if (O1_DRAFT === null || !o1Allowed()) return false;
  try {
    return window.localStorage.getItem(O1_DRAFT.key) === "1";
  } catch {
    return false;
  }
}

/** Show the draft path, or go back to the real course. Never touches the student's own course or journal. */
export function setO1Open(open: boolean): void {
  if (O1_DRAFT === null || !o1Allowed()) return;
  try {
    if (open) window.localStorage.setItem(O1_DRAFT.key, "1");
    else window.localStorage.removeItem(O1_DRAFT.key);
  } catch {
    // Storage is blocked: the draft just does not open.
  }
  for (const listener of listeners) listener();
}

/** React pattern: useSyncExternalStore re-renders a component when a value kept outside React changes. */
export function useO1Open(): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    o1Open,
    () => false,
  );
}
