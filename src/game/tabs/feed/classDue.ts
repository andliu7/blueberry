/**
 * Class work due, for the card at the very top of the Feed.
 *
 * NOTHING FILLS THIS YET. Classes are designed (documentation/designs/
 * classrooms.md) but their tables are not live, so `useClassDue` returns an
 * empty list and the card never draws. The row below is the shape the planned
 * `my_class_todo()` call returns. When it ships, that hook is the one place to
 * change. Never put sample assignments here: a student would believe them.
 */

import { hrefForLesson, hrefForSandbox, hrefForTab } from "../../app/routes";

export type ClassDueStatus = "not_started" | "missing" | "joined_late" | "done" | "late";

export interface ClassDueItem {
  readonly assignmentId: string;
  readonly className: string;
  readonly title: string;
  readonly kind: "lesson" | "unit" | "reaction";
  readonly refId: string;
  /** ISO 8601, or null when the teacher set no date. */
  readonly dueAt: string | null;
  readonly status: ClassDueStatus;
}

const NONE: readonly ClassDueItem[] = Object.freeze([]);

export function useClassDue(): readonly ClassDueItem[] {
  return NONE;
}

export function isDone(item: ClassDueItem): boolean {
  return item.status === "done" || item.status === "late";
}

/** At most three rows: open work first, soonest due first, undated work last. */
export function topDue(items: readonly ClassDueItem[]): readonly ClassDueItem[] {
  const time = (item: ClassDueItem): number => (item.dueAt === null ? Number.MAX_SAFE_INTEGER : Date.parse(item.dueAt));
  return [...items].sort((a, b) => Number(isDone(a)) - Number(isDone(b)) || time(a) - time(b)).slice(0, 3);
}

/** Calm on purpose: past-due work reads as still open, with no warning words. */
export function dueLabel(item: ClassDueItem, now: Date): string {
  if (isDone(item)) return "Done";
  if (item.status === "joined_late") return "Assigned before you joined";
  if (item.dueAt === null) return "No due date";
  const due = new Date(item.dueAt);
  const near = Math.abs(due.getTime() - now.getTime()) < 6 * 86_400_000;
  const day = due.toLocaleDateString("en-US", near ? { weekday: "long" } : { month: "short", day: "numeric" });
  if (due.getTime() < now.getTime()) return `Due ${day}, still open`;
  return `Due ${day}, ${due.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}`;
}

/** Straight into the assigned thing, as Andrew asked (24 Dec, Q16). A unit opens the path. */
export function hrefForDue(item: ClassDueItem): string {
  if (item.kind === "lesson") return hrefForLesson(item.refId);
  if (item.kind === "reaction") return hrefForSandbox("mechanism", item.refId);
  return hrefForTab("pathway");
}
