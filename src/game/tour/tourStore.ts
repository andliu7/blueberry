/**
 * Whether the tour is running, and at which stop. A tiny store outside React
 * so the Settings row can start the tour and the Shell's host can draw it,
 * without the two sharing a parent.
 */

export interface TourState {
  /** The stop on screen, or null when no tour is running. */
  readonly stop: number | null;
}

let state: TourState = { stop: null };
const listeners = new Set<() => void>();

function set(next: TourState): void {
  state = next;
  for (const listener of listeners) listener();
}

export const tourStore = {
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  getState(): TourState {
    return state;
  },
  start(): void {
    set({ stop: 0 });
  },
  goTo(stop: number): void {
    set({ stop });
  },
  stop(): void {
    set({ stop: null });
  },
};

/** Fired by the "how did you hear" card when it closes, so the tour offer can follow it. */
export const HEAR_DONE_EVENT = "blueberry:hear-done";
