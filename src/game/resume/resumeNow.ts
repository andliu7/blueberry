/**
 * A tap on a half-done lesson goes straight back to where the student stopped,
 * with no "Continue" screen in between (owner, 28 Dec 2026). The path asks for
 * that just before it opens the lesson, and the resume screen takes the
 * request once and answers itself. A reload, or a link opened by hand, asks
 * for nothing, so it still shows the screen with its Start over key.
 */
import { nodeOfHref } from "./lessonSave";

let asked: string | null = null;

export function resumeAtOnce(href: string): void {
  asked = nodeOfHref(href);
}

/** True once per request, for the lesson it named. */
export function takeResume(node: string): boolean {
  const yes = asked === node;
  asked = null;
  return yes;
}
