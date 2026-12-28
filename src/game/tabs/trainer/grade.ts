/**
 * Grading a drawn step in the shell, and the honest limits of doing so.
 *
 * chem-core defines AttemptResolution, the four result types, and the cause
 * registry, and arrowLegalityFindings is its runtime judge of whether arrows
 * are legal on a state. What it does NOT have is a function that takes a
 * drawn MechanismStep and produces an AttemptResolution: the validators
 * compute resolutions from authored fixtures, never from live input. That is
 * a real gap, recorded in STATUS.md, and the right home for it is chem-core,
 * not this file.
 *
 * So this grader does the part that is sound today and names the part that
 * is not:
 *
 *   invalid   any arrow fails legality. The finding's cause is the named cause
 *             and packages/feedback has authored copy for it. This is the
 *             real Tier 1 path and it is fully honest.
 *   correct   the drawn arrow set equals the authored step's arrow set, as
 *             sets, ignoring ids. Copy: matches_requested_route.
 *   not_requested  legal arrows that are not the authored set. chem-core
 *             cannot yet say which transformation they describe, so the copy
 *             says that plainly instead of pretending to a named route. It
 *             is NOT valid_transformation_not_requested from the registry,
 *             because that cause promises the name of what was built and
 *             this shell cannot supply one.
 *   incomplete  fewer arrows than the step needs, all legal. Not a result
 *             type; a prompt to keep going.
 */

import {
  arrowLegalityFindings,
  type ArrowLegalityFinding,
  type CauseId,
  type ElectronFlowArrow,
  type ElectronSink,
  type ElectronSource,
  type MechanismStep,
} from "@blueberry/chem-core";
import { canonicalArrowKey, type SymmetryClasses } from "./equivalence";

export type DrawVerdict =
  | { readonly kind: "correct"; readonly cause: CauseId }
  | { readonly kind: "invalid"; readonly cause: CauseId; readonly finding: ArrowLegalityFinding }
  | { readonly kind: "not_requested"; readonly missing: number; readonly extra: number; readonly drawn: number; readonly extras: readonly ElectronFlowArrow[] }
  | { readonly kind: "incomplete"; readonly drawn: number; readonly needed: number };

function sourceKey(source: ElectronSource): string {
  switch (source.kind) {
    case "lonePair":
      return `lp:${source.atomId}`;
    case "bond":
      return `bond:${source.bondId}`;
    case "singleElectron":
      return `se:${source.atomId}`;
    default: {
      const unreachable: never = source;
      return String(unreachable);
    }
  }
}

function sinkKey(sink: ElectronSink): string {
  if (sink.kind === "atom") return `atom:${sink.atomId}`;
  const [a, b] = sink.atomIds;
  return `between:${[a, b].sort().join("+")}`;
}

export function arrowKey(arrow: ElectronFlowArrow): string {
  return `${arrow.electrons}e ${sourceKey(arrow.source)} -> ${sinkKey(arrow.sink)}`;
}

/**
 * The same ring of electrons drawn the other way round, or null when the step
 * is not one. A Diels-Alder or a Cope has no start: its pairs move round a
 * ring at once, and clockwise and counterclockwise arrows make the same bonds,
 * so both are right. Only for pericyclic steps where every arrow runs from a
 * bond to a bond and no H is in the ring. With an H in it (a decarboxylation)
 * the direction says which atom takes the proton, so there only one is right.
 */
export function otherWayRound(step: MechanismStep): readonly ElectronFlowArrow[] | null {
  if (step.identity.elementaryStep !== "pericyclic_step") return null;
  const atoms = new Map(step.from.members.flatMap((m) => m.species.atoms.map((a) => [a.id, a.element] as const)));
  const bonds = new Map(step.from.members.flatMap((m) => m.species.bonds.map((b) => [b.id, [b.a, b.b] as const] as const)));
  const out: ElectronFlowArrow[] = [];
  const used = new Set<ElectronFlowArrow>();
  for (const arrow of step.arrows) {
    if (arrow.source.kind !== "bond" || arrow.sink.kind !== "betweenAtoms") return null;
    const ends = bonds.get(arrow.source.bondId);
    if (ends === undefined || [...ends, ...arrow.sink.atomIds].some((id) => atoms.get(id) === "H")) return null;
    const next = step.arrows.find((o) => o !== arrow && o.sink.kind === "betweenAtoms" && o.sink.atomIds.filter((id) => ends.includes(id)).length === 1);
    if (next === undefined || used.has(next)) return null;
    used.add(next);
    out.push({ ...arrow, sink: next.sink });
  }
  return out;
}

const METALS: ReadonlySet<string> = new Set(["B", "Al", "Mg", "Li"]);

/**
 * An arrow from a B-H, Al-H or C-Mg bond to an atom, read the way it is meant.
 * The canvas binds whichever end of the bond the finger was nearer, so the
 * same picture (B-H bond to the C=O carbon) could be stored as a new B-C bond
 * and marked wrong. The pair always goes with the H or the carbon, never the
 * metal, so the metal's end is swapped for the other one. A step whose own
 * answer does bond that metal end is left as drawn.
 */
export function readMetalPairs(step: MechanismStep, drawn: readonly ElectronFlowArrow[]): readonly ElectronFlowArrow[] {
  const element = new Map(step.from.members.flatMap((m) => m.species.atoms.map((a) => [a.id, a.element] as const)));
  const ends = new Map(step.from.members.flatMap((m) => m.species.bonds.map((b) => [b.id, [b.a, b.b] as const] as const)));
  const isMetal = (id: string) => METALS.has(element.get(id as never) ?? "");
  const authored = new Set(step.arrows.map(arrowKey));
  return drawn.map((arrow) => {
    if (arrow.source.kind !== "bond" || arrow.sink.kind !== "betweenAtoms" || authored.has(arrowKey(arrow))) return arrow;
    const pair = ends.get(arrow.source.bondId);
    const metal = pair?.find(isMetal);
    const carried = pair?.find((id) => !isMetal(id));
    const [a, b] = arrow.sink.atomIds;
    if (metal === undefined || carried === undefined || (a !== metal && b !== metal)) return arrow;
    const target = a === metal ? b : a;
    if (target === carried) return arrow;
    return { ...arrow, sink: { ...arrow.sink, atomIds: [carried, target] } };
  });
}

/** `symmetry`, when the step carries generated classes, decides which atoms are the same answer (equivalence.ts). */
export function gradeDrawing(step: MechanismStep, asDrawn: readonly ElectronFlowArrow[], symmetry?: SymmetryClasses): DrawVerdict {
  const drawn = readMetalPairs(step, asDrawn);
  const findings = arrowLegalityFindings(drawn, step.from);
  const first = findings[0];
  if (first !== undefined) return { kind: "invalid", cause: first.cause, finding: first };

  // Canonical keys, so a student who pushes the OTHER of two chemically
  // identical N=O pairs is graded right. See equivalence.ts for what counts as
  // identical and why the rule is deliberately narrow.
  //
  // Counted as multisets rather than sets, which matters exactly here: two
  // equivalent arrows collapse to one key, so a set would score someone who
  // drew BOTH of them as perfectly correct instead of one arrow over.
  const tally = (keys: readonly string[]): Map<string, number> => {
    const counts = new Map<string, number>();
    for (const key of keys) counts.set(key, (counts.get(key) ?? 0) + 1);
    return counts;
  };
  const keysOf = (arrows: readonly ElectronFlowArrow[]) => tally(arrows.map((arrow) => canonicalArrowKey(step.from, arrow, symmetry)));
  const have = keysOf(drawn);
  const shared = (want: ReadonlyMap<string, number>): number => [...want].reduce((n, [key, k]) => n + Math.min(k, have.get(key) ?? 0), 0);
  // A cyclic step is graded against whichever way round the student went.
  const authored = keysOf(step.arrows);
  const turned = otherWayRound(step);
  const other = turned === null ? null : keysOf(turned);
  const wanted = other !== null && shared(other) > shared(authored) ? other : authored;

  let missing = 0;
  for (const [key, n] of wanted) missing += Math.max(0, n - (have.get(key) ?? 0));
  let extra = 0;
  for (const [key, n] of have) extra += Math.max(0, n - (wanted.get(key) ?? 0));

  if (missing === 0 && extra === 0) return { kind: "correct", cause: "matches_requested_route" };
  if (extra === 0 && drawn.length < step.arrows.length) {
    return { kind: "incomplete", drawn: drawn.length, needed: step.arrows.length };
  }
  // The drawn arrows that fill no slot in the authored set, in draw order.
  // The sheet names these back to the student, so the verdict carries the
  // arrows themselves, not only the count.
  const slots = new Map(wanted);
  const extras: ElectronFlowArrow[] = [];
  for (const arrow of drawn) {
    const key = canonicalArrowKey(step.from, arrow, symmetry);
    const left = slots.get(key) ?? 0;
    if (left > 0) slots.set(key, left - 1);
    else extras.push(arrow);
  }
  return { kind: "not_requested", missing, extra, drawn: drawn.length, extras };
}
