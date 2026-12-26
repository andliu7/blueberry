/**
 * The play sheet's data (design: documentation/designs/reaction-lessons.md, sections 3.2 and 3.3), with no React in
 * it: which lessons have a reaction to watch and what comes before and after each, loading one, and the still
 * drawings of the Intermediates strip.
 *
 * No chemistry is written here. The reactions come from the two generated sources (the sandbox mechanisms and the
 * aldehyde and ketone wheel), and each still is the player's own scene for a step, read at its end.
 */
import { buildMechanismScenes, type Box, type SkeletalScene } from "../../cards/wheel/skeletalScene";
import type { GenState, WheelMechanism, WheelStep } from "../../cards/wheel/types";
import type { TeachMarks } from "../../cards/wheel/MechanismPlayer";
import type { SandboxStep } from "../../sandbox/mechanismTypes";
import { findMechanism, playbackFor, reactingAtoms, targetCarbons } from "../../sandbox/mechanismQuestion";
import { REACTION_LESSONS } from "./reactionPlays.generated";

export interface ReactionPlay {
  readonly source: "sandbox" | "wheel";
  /** A sandbox mechanism id, or "reaction/variant/condition" on the wheel. */
  readonly id: string;
  /** What the key says when a lesson has more than one ("In base"). */
  readonly label: string;
  readonly steps: number;
  /** The reaction catalogue's name for what each step but the last makes, or null when it has none. */
  readonly ends: readonly (string | null)[];
}

export interface ReactionLesson {
  /** The Path lesson's id. */
  readonly node: string;
  readonly title: string;
  readonly plays: readonly ReactionPlay[];
}

export function lessonFor(node: string): ReactionLesson | null {
  return REACTION_LESSONS.find((l) => l.node === node) ?? null;
}

/** The reaction lessons before and after this one in Path order, or null at either end. */
export function neighbours(node: string): { readonly previous: ReactionLesson | null; readonly next: ReactionLesson | null } {
  const at = REACTION_LESSONS.findIndex((l) => l.node === node);
  if (at === -1) return { previous: null, next: null };
  return { previous: REACTION_LESSONS[at - 1] ?? null, next: REACTION_LESSONS[at + 1] ?? null };
}

/** "Unit 9", from the lesson's id. */
export function unitLabel(node: string): string {
  return `Unit ${node.split("-")[0]!.slice(1)}`;
}

export interface LoadedPlay {
  readonly mech: WheelMechanism;
  /** What reacts, in a few words ("Acetone in acid"), or the conditions. */
  readonly detail: string;
}

/** A play's mechanism. The wheel's data is its own file, fetched only for a play that needs it. */
export async function loadPlay(play: ReactionPlay): Promise<LoadedPlay> {
  if (play.source === "sandbox") {
    const m = findMechanism(play.id);
    if (m === null) throw new Error(`no sandbox mechanism ${play.id}`);
    return { mech: playbackFor(m), detail: m.title };
  }
  const [reactionId, variantId, conditionId] = play.id.split("/");
  const { GROUP } = await import("../../cards/wheel/aldehydesKetones.generated");
  const variant = GROUP.reactions.find((r) => r.id === reactionId)?.variants[variantId!];
  const ref = variant !== undefined && "mechanism" in variant ? variant.mechanism : null;
  const mech = ref !== null && "conditions" in ref ? ref.conditions.find((c) => c.id === conditionId) : undefined;
  if (mech === undefined) throw new Error(`no wheel mechanism ${play.id}`);
  return { mech, detail: mech.label };
}

/** The player's teaching marks, read off each step: the partial charges where the data has them, and the count of reacting atoms. */
export function teachFor(mech: WheelMechanism): TeachMarks {
  const at = (i: number): WheelStep | undefined => mech.steps[i];
  return {
    polar: (i) => (at(i) as Partial<SandboxStep> | undefined)?.polar ?? [],
    numbered: (i) => (at(i) === undefined ? [] : reactingAtoms(at(i)!)),
    targets: (i) => (at(i) === undefined ? [] : targetCarbons(at(i)!)),
  };
}

export interface Still {
  /** "Start", "Intermediate 2" or "Product". */
  readonly title: string;
  readonly name: string | null;
  /** How many steps have finished at this point: where a tap takes the player. */
  readonly afterStep: number;
  readonly scene: SkeletalScene;
  /** 0 reads the scene at its start, 1 at its end. */
  readonly progress: 0 | 1;
  readonly box: Box;
}

/**
 * A scene as a still: no arrow, and only the molecules this step's arrows touch, all at full strength. The player
 * fades the rest (a second ketone waiting its turn, a sodium ion), and drawing them here would shrink the molecule
 * the still is about. The largest molecule is always kept, even in a step that only touches its reagents.
 */
function still(scene: SkeletalScene, state: GenState, progress: 0 | 1): { readonly scene: SkeletalScene; readonly box: Box } {
  const touched = new Set(scene.atoms.filter((a) => !a.bystander && !a.spectator).map((a) => a.id));
  const heavy = (sp: GenState["species"][number]) => sp.atoms.filter((a) => a.el !== "H").length;
  const most = Math.max(...state.species.map(heavy));
  const largest = state.species.filter((sp) => heavy(sp) === most);
  if (!largest.some((sp) => sp.atoms.some((a) => touched.has(a.id)))) for (const a of largest[0]!.atoms) touched.add(a.id);
  const atoms = scene.atoms.filter((a) => a.spent !== "gone" && touched.has(a.id)).map((a) => ({ ...a, bystander: false, enters: false }));
  const kept = new Set(atoms.map((a) => a.id));
  const xs = atoms.map((a) => (progress === 1 ? a.x1 : a.x0));
  const ys = atoms.map((a) => (progress === 1 ? a.y1 : a.y0));
  const box = { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
  return { scene: { ...scene, atoms, bonds: scene.bonds.filter((b) => kept.has(b.a) && kept.has(b.b)), arrows: [], box, focus: box }, box };
}

/** The strip: the starting materials, then one still for the end of every step. The last is the product. */
export function stillsFor(mech: WheelMechanism, ends: readonly (string | null)[]): readonly Still[] {
  const scenes = buildMechanismScenes(mech.steps, true);
  const last = scenes.length - 1;
  return [
    { title: "Start", name: null, afterStep: 0, progress: 0, ...still(scenes[0]!, mech.steps[0]!.from, 0) },
    ...scenes.map((scene, i): Still => ({
      title: i === last ? "Product" : `Intermediate ${i + 1}`,
      name: i === last ? null : (ends[i] ?? null),
      afterStep: i + 1,
      progress: 1,
      ...still(scene, mech.steps[i]!.to, 1),
    })),
  ];
}
