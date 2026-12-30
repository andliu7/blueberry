/**
 * On a right answer Bloom smiles and stays put (owner, 29 Dec 2026): the large check mark in the
 * middle of the screen is the one thing that moves. This takes the hop, the sparkles and the flash
 * off a right answer's reaction and keeps the face. A miss is untouched, so it still shakes.
 */
import type { BerryReactionProps } from "../mascot/useBerryReactions";

export function stillWhenRight(berry: BerryReactionProps, reducedMotion: boolean): BerryReactionProps & { readonly reducedMotion: boolean } {
  // berryReaction.ts gives these two faces to a right answer and to nothing else.
  if (berry.mood !== "happy" && berry.mood !== "excited") return { ...berry, reducedMotion };
  return { mood: berry.mood, state: berry.state, behaviour: "idle", behaviourKey: 0, chain: [], sparkleKey: 0, flashKey: 0, reducedMotion: true };
}
