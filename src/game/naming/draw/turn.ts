/**
 * One turn of "Draw it from the name": what the question remembers about the
 * name on screen, and how that changes when the student edits the board.
 * Data and plain functions only, so the tests can run it without a board.
 */
import type { NameDrawVerdict } from "./grade";

/** loading: the board is arriving. ready: drawing. checking: reading the board. retry: first miss. right: solved. reveal: the answer is shown. */
export type Phase = "loading" | "ready" | "checking" | "retry" | "right" | "reveal";

export type Miss = Extract<NameDrawVerdict, { kind: "wrong" }>;

/** Everything that starts over with each new name. */
export interface TurnState {
  readonly turn: string;
  readonly phase: Phase;
  /** False until the student first touches the board, so Check cannot fire on an untouched one. */
  readonly edited: boolean;
  /** The one line above Check when a press on it was not a try. */
  readonly note: string;
  readonly tries: number;
  readonly miss: Miss | null;
  /** The student's own drawing as an image, for the reveal. Null when the surface cannot picture itself. */
  readonly mine: string | null;
}

export const freshTurn = (turn: string, phase: Phase): TurnState => ({ turn, phase, edited: false, note: "", tries: 0, miss: null, mine: null });

/**
 * The student changed the board. Check wakes up. And if the first-miss tray
 * is up, it goes, the same as pressing Try again: the verdict was about a
 * drawing that no longer exists (round 2 critic). The miss itself is kept,
 * so a second miss still shows the answer.
 */
export function afterEdit(now: TurnState): TurnState {
  const phase = now.phase === "retry" ? "ready" : now.phase;
  return now.edited && phase === now.phase ? now : { ...now, edited: true, phase };
}
