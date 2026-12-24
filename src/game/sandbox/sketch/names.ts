/**
 * A name for a drawing outside the Sandbox's curated set: ring and benzene
 * basics a student draws by hand (cyclohexane, benzene, toluene, phenol).
 *
 * NO NAME IS TYPED HERE. Every row of names.generated.ts comes from
 * scripts/gen_sketch_names.py: names from PubChem (scripts/name_draw_pubchem.json),
 * structures, stereo checks and both Kekule forms of each benzene ring from
 * RDKit. Every row has no stereo at all, so only atoms and bonds need to match.
 *
 * Used by: SketchMode.tsx. Tests: src/game/test/sketchRound4.test.ts.
 */
import { matchSmilesIn } from "../smilesMatch";
import type { StereoMolecule } from "../stereoTypes";
import { SKETCH_NAMES } from "./names.generated";

const NAMED: readonly StereoMolecule[] = SKETCH_NAMES.map((r, i) => ({ id: `${r.key}-${i}`, name: r.name, smiles: r.smiles, shown: 0, atoms: [], bonds: [], stereocenters: [], candidates: [] }));

/** The name of a one-piece drawing's SMILES, or null when it is not in the list or cannot be read. */
export function plainName(smiles: string): string | null {
  if (smiles === "" || smiles.includes(".")) return null;
  try {
    const hit = matchSmilesIn(smiles, NAMED);
    return hit === null ? null : (NAMED.find((m) => m.id === hit.id)?.name ?? null);
  } catch {
    return null;
  }
}
