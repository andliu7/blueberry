/**
 * Step-by-step grading for a route question (types.ts). Pure: it walks the
 * generator's table and nothing else.
 *
 * A step is right when one of the rings it makes can still reach the target in
 * the steps that are left (so any accepted route passes, not only the taught
 * one). The first wrong step ends the walk: what comes after it starts from a
 * ring the route should never have made, so it is shown as not checked. When
 * the step works but strands the route, the generator's `ahead` note says which
 * rule the next taught step breaks on that ring.
 */
import type { RouteReagent, RouteSpec } from "./types";

export interface RouteStepResult {
  readonly reagent: string;
  /** False for every step after the first wrong one. */
  readonly checked: boolean;
  readonly ok: boolean;
  /** The state this step made (the one on a good route when there is one), or null when nothing useful formed. */
  readonly made: string | null;
  readonly note: string | null;
}

export interface RouteGrade {
  readonly steps: readonly RouteStepResult[];
  readonly reached: boolean;
  /** Index of the first wrong step, or null. */
  readonly firstWrong: number | null;
}

export const OUT_OF_REACH = "That step works, but from this ring the target is out of reach in the steps left.";

/** The same fallback in the question's own word for a state (Unit 8 and 9 write "molecule"), never "ring" on a chain. */
export function outOfReach(noun: string | undefined): string {
  return noun === undefined || noun === "ring" ? OUT_OF_REACH : `That step works, but from this ${noun} the target is out of reach in the steps left.`;
}

export function gradeRoute(spec: RouteSpec, picks: readonly string[]): RouteGrade {
  const out: RouteStepResult[] = [];
  let state = spec.start;
  let firstWrong: number | null = null;
  picks.forEach((reagent, i) => {
    if (firstWrong !== null) {
      out.push({ reagent, checked: false, ok: false, made: null, note: null });
      return;
    }
    const move = spec.moves[state]?.[reagent];
    const made = move?.to ?? [];
    const left = spec.steps - (i + 1);
    const good = made.filter((key) => (spec.toGoal[key] ?? Number.POSITIVE_INFINITY) <= left);
    if (good.length > 0) {
      state = good[0]!;
      out.push({ reagent, checked: true, ok: true, made: state, note: null });
      return;
    }
    firstWrong = i;
    out.push({ reagent, checked: true, ok: false, made: made[0] ?? null, note: move?.note ?? (made.length > 0 ? move?.ahead ?? outOfReach(spec.noun) : "Nothing useful forms in this step.") });
  });
  const reached = firstWrong === null && (spec.open === true ? picks.length > 0 && picks.length <= spec.steps : picks.length === spec.steps) && state === spec.goal;
  return { steps: out, reached, firstWrong };
}

/** The rings a route passes through, step by step (for the reveal of the taught route). */
export function routeStates(spec: RouteSpec, picks: readonly string[]): readonly (string | null)[] {
  return gradeRoute(spec, picks).steps.map((step) => step.made);
}

export type ReagentOrder = "job" | "az";

/** The one long list, in the order the student picked: grouped by job (authored order kept), or A to Z. */
export function sortReagents(reagents: readonly RouteReagent[], order: ReagentOrder): readonly RouteReagent[] {
  if (order === "az") return [...reagents].sort((a, b) => a.text.localeCompare(b.text, "en", { sensitivity: "base" }));
  return [...reagents.filter((r) => r.group === "ring"), ...reagents.filter((r) => r.group === "change")];
}

/** Move one step up (-1) or down (+1); out of range leaves the list as it is. */
export function moveStep<T>(list: readonly T[], index: number, by: -1 | 1): readonly T[] {
  const to = index + by;
  if (index < 0 || index >= list.length || to < 0 || to >= list.length) return list;
  const next = [...list];
  [next[index], next[to]] = [next[to]!, next[index]!];
  return next;
}
