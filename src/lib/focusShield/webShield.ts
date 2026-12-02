/**
 * The web shield. A browser page cannot block other apps, pick them, or start
 * anything while it is closed, and its capabilities say exactly that. What it
 * can do is notice the student leaving the page (Page Visibility) and coming
 * back, which the session records without punishing.
 */
import type { FocusSchedule } from "../focusSession";
import type { FocusShield, ShieldCapabilities, ShieldEvent, ShieldSession } from "./types";

const CAPABILITIES: ShieldCapabilities = Object.freeze({
  blockOtherApps: false,
  pickApps: false,
  scheduleWhileClosed: false,
  detectLeave: true,
});

export function createWebShield(doc: Document | undefined = typeof document === "undefined" ? undefined : document): FocusShield {
  const listeners = new Set<(event: ShieldEvent) => void>();
  let session: ShieldSession | null = null;
  let away = false;
  let stored: readonly FocusSchedule[] = [];

  const emit = (event: ShieldEvent) => listeners.forEach((l) => l(event));

  const onVisibility = () => {
    if (doc === undefined || session === null) return;
    if (doc.hidden && !away) {
      away = true;
      emit({ kind: "left", at: Date.now() });
    } else if (!doc.hidden && away) {
      away = false;
      emit({ kind: "returned", at: Date.now() });
    }
  };

  return {
    platform: "web",
    capabilities: () => CAPABILITIES,
    authorization: async () => "unsupported",
    requestAuthorization: async () => "unsupported",
    pickApps: async () => null,
    async begin(next) {
      if (session === null) doc?.addEventListener("visibilitychange", onVisibility);
      session = next;
      away = doc?.hidden ?? false;
    },
    async end(reason) {
      if (session === null) return;
      doc?.removeEventListener("visibilitychange", onVisibility);
      session = null;
      if (away) emit({ kind: "returned", at: Date.now() });
      away = false;
      emit({ kind: "ended", at: Date.now(), reason });
    },
    async schedule(rules) {
      stored = rules;
      void stored;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
