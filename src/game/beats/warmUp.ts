/**
 * WHICH WARM-UPS ARE STILL A QUESTION. The Concept page comes before the
 * optional warm-up (owner, 28 Dec 2026), so a warm-up that page has already
 * answered, in its picture, its list or "How it works", is a giveaway and is
 * not offered. Read by hand on 29 Dec 2026, each question beside its own page.
 * A page that states the RULE is fine when the student still has to apply it
 * to a new case. Edit this list when a Concept page or a warm-up changes.
 */
import type { LessonParts } from "./parts/types";

/** Warm-up question ids whose answer is on their lesson's Concept page. */
export const ANSWERED_BY_CONCEPT: ReadonlySet<string> = new Set([
  "u1-allylic-pick",
  "u1-allylic-moves",
  "u1-cat-allyl-vs-2",
  "u1-ani-why-alkyl",
  "u1-ani-allyl-vs-methyl",
  "u1-ani-flip",
  "u1-rad-trend",
  "u1-rad-allyl",
  "u1-rad-benzyl-vs-3",
  "u1-kvt-define-kinetic",
  "mcq-kvt-cold",
  "mcq-kvt-statement",
  "u1-hx-label-kinetic",
  "u1-hx-isoprene-site",
  "u1-x2-why-14",
  "u1-x2-pick-14",
  "u1-cd-nbsp-hexene-site",
  "u1-cd-nbsp-hexene-shifted",
  "u1-cd-3d-fumarate",
]);

/** Lessons whose one-question warm-up is answered by their own Concept page. */
export const GUESS_GIVEN: ReadonlySet<string> = new Set([
  "u1-nbs",
  "u1-da",
  "u1-dienes",
  "u1-dienophiles",
  "u2-induction",
  "u2-energy",
  "u2-resonance",
  "u2-hetero",
  "u3-arenium",
  "u3-sulfo",
  "u3-fc-alkyl",
  "u3-fc-acyl",
  "u3-nitro-red",
  "u3-c-to-ch2",
  "u3-sequencing",
  "u3-blocking",
  "u3-benzylic-br",
  "u3-birch",
  "u3-hetero-eas",
  "u3-gk",
]);

export function warmUpGiven(node: string): boolean {
  return GUESS_GIVEN.has(node);
}

/** The lesson's parts with only the warm-up steps that are still questions, or null when none is left. */
export function warmUpParts(parts: LessonParts | null): LessonParts | null {
  if (parts === null) return null;
  const steps = parts.starter.steps.filter((step) => !ANSWERED_BY_CONCEPT.has(step.source));
  return steps.length === 0 ? null : { ...parts, starter: { ...parts.starter, steps } };
}
