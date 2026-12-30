/**
 * A reload while the lesson's reaction is up comes back to the reaction. The
 * lesson is already banked by then, so without this the page would open on the
 * finished lesson's first question.
 *
 * Kept for this browser tab only, and forgotten the moment the student leaves
 * the reaction, so opening the lesson again later never lands here.
 */
const KEY = "bb.reactionOpen";

export interface ReactionOpen {
  readonly node: string;
  /** The drawing itself was up, not the screen in front of it. */
  readonly drawing: boolean;
}

export function noteReactionOpen(open: ReactionOpen | null): void {
  try {
    if (open === null) sessionStorage.removeItem(KEY);
    else sessionStorage.setItem(KEY, JSON.stringify(open));
  } catch {
    /* Storage blocked: a reload opens the lesson instead. */
  }
}

export function reactionOpen(node: string): ReactionOpen | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as Partial<ReactionOpen> | null;
    return saved?.node === node ? { node, drawing: saved.drawing === true } : null;
  } catch {
    return null;
  }
}
