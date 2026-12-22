/**
 * The two methods a device setting needs from localStorage, named so a test can
 * pass a Map and so a browser with storage blocked degrades to a session-only
 * choice rather than a crash.
 *
 * Its own file (17 Dec 2026) so a small setting such as the ground colour, which
 * the game reads on its first open, does not pull the whole pKa table in with
 * it. pka.ts re-exports both names, so older imports keep working.
 */
export interface SettingsStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** localStorage when there is one, and a no-op when there is not. */
export function browserStorage(): SettingsStorage {
  return {
    getItem(key) {
      try {
        return localStorage.getItem(key);
      } catch {
        return null;
      }
    },
    setItem(key, value) {
      try {
        localStorage.setItem(key, value);
      } catch {
        /* storage blocked: the choice lasts for the session */
      }
    },
  };
}
