/**
 * Stereocenter walk questions (piece C, 30 Nov 2026): find the stereocenter,
 * rank its four groups by stepping out one atom at a time, then R or S.
 *
 * Every answer is RDKit's. A spec names a molecule from
 * src/game/sandbox/stereoSet.generated.ts (scripts/gen_stereo_set.py), and
 * the question reads the verdicts, ranking, sphere steps and CIP label from
 * there. Nothing chemical is written in this file: it only picks molecules
 * and atoms, and test/stereoWalk.test.ts checks each pick against the data.
 *
 * Atom numbers follow each molecule's SMILES (the comments say which carbon).
 *
 * WHERE THESE PLAY
 *   STEREO_WALK_POOLS   lesson nodes. Read by template.ts (lessonStereoItems),
 *                       which gives the node a "poolStereo" step in produce.
 *                       Only nodes in units the Orgo II workflow is NOT
 *                       editing (30 Nov: Units 2-10 and 13 are off limits).
 *   STEREO_WALK_SAMPLES the dev gallery at #/app/gallery/stereo-walk.
 * Every other place this question belongs is listed in
 * reports/gauntlet-nov30-sandbox/bars/stereocenter-walk/PLACEMENTS.md.
 */
import type { StereoPoolEntry } from "../../sandbox/stereoWalkSpec";

const PROVENANCE =
  "scripts/gen_stereo_set.py (RDKit 2026.03.5): FindPotentialStereo for the verdicts, rdCIPLabeler for R/S, and the CIP rule 1a walk for ranks and sphere steps, checked by the script against the labeler and the 3-D model.";

function entry(id: string, question: Omit<StereoPoolEntry["item"]["question"], "id">, explanation: string): StereoPoolEntry {
  return { id, item: { kind: "stereoWalk", question: { id, ...question } }, explanation, provenance: PROVENANCE, placeholder: true };
}

const BROMOBUTANE_FULL = entry(
  "stw-bromobutane-full",
  { moleculeId: "bromobutane", parts: ["find", "rank", "label"] },
  "C2 holds Br, an ethyl, a methyl and H, all different. Br ranks first. Ethyl beats methyl one atom further out.",
);

// C3 of 3-pentanol: two ethyl groups that never differ.
const PENTANOL_C3 = entry(
  "stw-pentanol-c3",
  { moleculeId: "pentan-3-ol", parts: ["find"], atom: 2 },
  "C3 holds two ethyl groups. Step out as far as you like, they never differ, so C3 is not a stereocenter.",
);

// The alpha carbon of alanine: COOH beats CH3 because C=O counts O twice.
const ALANINE_RANK = entry(
  "stw-alanine-rank",
  { moleculeId: "alanine", parts: ["rank", "label"], atom: 1 },
  "N ranks first. COOH beats CH3 at the next atom out: (O, O, O) beats (H, H, H), since the C=O oxygen counts twice.",
);

/** Lesson nodes that play a stereo walk step. Units 0 and 1 only until the Orgo II workflow is done. */
export const STEREO_WALK_POOLS: Readonly<Record<string, readonly StereoPoolEntry[]>> = Object.freeze({
  // Unit 0, chapter "shape in 3D" (content/u0/story.ts): its lesson asks for counts and R/S as MCQs.
  "u0-stereo": [BROMOBUTANE_FULL, PENTANOL_C3, ALANINE_RANK],
});

/** Everything the dev gallery plays: the lesson items above, then one of each kind of walk. */
export const STEREO_WALK_SAMPLES: readonly StereoPoolEntry[] = Object.freeze([
  BROMOBUTANE_FULL,
  PENTANOL_C3,
  ALANINE_RANK,
  entry(
    "stw-butanol-full",
    { moleculeId: "butan-2-ol-a", parts: ["find", "rank", "label"] },
    "C2 holds OH, an ethyl, a methyl and H. O ranks first. Ethyl beats methyl at the next atom out.",
  ),
  // C3 of 3-methylhexane: three carbons, split only at the third atom out.
  entry(
    "stw-methylhexane-rank",
    { moleculeId: "methylhexane", parts: ["rank", "label"], atom: 3 },
    "Three carbon groups tie at first. One atom out, methyl drops to third. Propyl beats ethyl only at the third atom out.",
  ),
  entry(
    "stw-glyceraldehyde-full",
    { moleculeId: "glyceraldehyde", parts: ["find", "rank", "label"] },
    "OH ranks first. CHO beats CH2OH one atom out: (O, O, H) beats (O, H, H).",
  ),
  // C3 of 3-methylcyclohexanone: the two ring arms split at the third atom out.
  entry(
    "stw-methylcyclohexanone-rank",
    { moleculeId: "methylcyclohexanone", parts: ["rank", "label"], atom: 1 },
    "The two ring arms tie at first. Walk both ways round the ring: the arm that reaches the C=O carbon sooner wins.",
  ),
  entry(
    "stw-methylcyclohexane-none",
    { moleculeId: "methylcyclohexane", parts: ["find"] },
    "No atom here holds four different groups. C1's two ring arms stay the same all the way round.",
  ),
  entry(
    "stw-lactic-rank",
    { moleculeId: "lactic-acid", parts: ["rank", "label"], atom: 1 },
    "OH ranks first. COOH beats CH3 one atom out, since the C=O oxygen counts twice.",
  ),
  entry(
    "stw-menthol-full",
    { moleculeId: "menthol", parts: ["find", "rank", "label"] },
    "Menthol has three stereocenters. Each holds four different groups once you walk round the ring.",
  ),
]);
