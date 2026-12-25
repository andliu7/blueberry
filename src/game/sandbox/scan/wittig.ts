/**
 * What the scan says about a Wittig beyond its flat product: which ylide the
 * student used, and which alkene (E or Z) is the main one.
 *
 * Both are read from the student's own molecules, never from the catalogue's
 * example. The class of an ylide is a fact about its structure:
 *
 *   stabilized     the ylide carbon sits next to C=O, C#N, SO2 or NO2, which
 *                  shares its negative charge. With an aldehyde: mainly E.
 *   unstabilized   Ph3P (or another triaryl phosphine), and the ylide carbon
 *                  carries only plain alkyl carbons. With an aldehyde: mainly Z.
 *   anything else  (benzyl, allyl, a heteroatom on the carbon, a trialkyl
 *                  phosphine) gives mixtures that depend on the conditions, so
 *                  no class is named and nothing is said about E and Z.
 *
 * E or Z is given only for one aldehyde and an ylide carbon with one hydrogen.
 * A ketone is less selective, and an aldehyde with O, N or a halogen beside it
 * can reverse the usual answer, so for those nothing is said either.
 *
 * RDKit builds the E or Z product and checks that it is the same molecule the
 * catalogue's rule gave.
 *
 * Used by: react.ts. Tests: src/game/test/sandboxScanStereo.test.ts.
 */
import type { Chem } from "./types";

const YLIDE = "[#6X3]=[PX4]";
const STABILIZED = "[CX3;$(C[CX3]=[OX1]),$(C[CX2]#[NX1]),$(C[SX4](=[OX1])=[OX1]),$(C[N+](=[OX1])[O-])]=[PX4]";
/** Three aryl groups on P; only plain sp3 carbons (or hydrogen) on the ylide carbon. */
const UNSTABILIZED = "[CX3;!$(C~[!#6;!#1;!#15]);!$(C[#6;!X4]);!$(C[CX4][!#6;!#1])]=[PX4](c)(c)c";
/** One hydrogen and one carbon on each side, and nothing on the aldehyde that can change the usual outcome. */
const ALDEHYDE = "[CX3H1;!$(C[#6][O,N,S,F,Cl,Br,I])](=[OX1])[#6]";
const YLIDE_CH = "[CX3H1]([#6])=[PX4]";

const joined = (first: string, second: string) => `[CX3H1:1](=[OX1])[#6:3].[CX3H1:2](=[PX4])[#6:4]>>[#6:3]${first}[C:1]=[C:2]${second}[#6:4]`;
const TO_E = joined("/", "/");
const TO_Z = joined("/", "\\");

export type YlideClass = "stabilized" | "unstabilized" | null;

export const isYlide = (chem: Chem, smiles: string): boolean => chem.count(smiles, YLIDE) > 0;

export function ylideClass(chem: Chem, smiles: string): YlideClass {
  if (chem.count(smiles, YLIDE) !== 1) return null;
  if (chem.count(smiles, STABILIZED) > 0) return "stabilized";
  return chem.count(smiles, UNSTABILIZED) > 0 ? "unstabilized" : null;
}

/** The reagent line for an ylide that is not one of the catalogue's own: a short formula for a straight alkyl one, else "the ylide you drew". */
export function ylideLine(chem: Chem, smiles: string): string {
  const kind = ylideClass(chem, smiles);
  const straight = /^(C+)=P\(c1ccccc1\)\(c1ccccc1\)c1ccccc1$/.exec(chem.flat(smiles) ?? "");
  const carbons = straight?.[1]!.length ?? 0;
  const name = carbons === 1 ? "Ph3P=CH2" : carbons > 1 ? `Ph3P=CH${"CH2".repeat(carbons - 2)}CH3` : "the ylide you drew";
  return kind === null ? name : `${name} (${kind === "stabilized" ? "a stabilized" : "an unstabilized"} ylide)`;
}

export interface MainIsomer {
  /** The product drawn as E or Z. */
  readonly smiles: string;
  readonly label: "mainly E" | "mainly Z";
  readonly note: string;
}

/** The main alkene, or null when the product has no E and Z or the class does not settle it. */
export function mainIsomer(chem: Chem, carbonyl: string, ylide: string, flatProduct: string): MainIsomer | null {
  const kind = ylideClass(chem, ylide);
  if (kind === null || chem.count(carbonyl, ALDEHYDE) !== 1 || chem.count(ylide, YLIDE_CH) !== 1) return null;
  const made = chem.runStereo(kind === "stabilized" ? TO_E : TO_Z, [carbonyl, ylide]);
  if (made === null || made.length !== 1 || chem.flat(made[0]!) !== flatProduct) return null;
  return kind === "stabilized"
    ? { smiles: made[0]!, label: "mainly E", note: "A stabilized ylide and an aldehyde give mainly the E alkene, so that is the one drawn." }
    : { smiles: made[0]!, label: "mainly Z", note: "An unstabilized ylide and an aldehyde give mainly the Z alkene, so that is the one drawn." };
}
