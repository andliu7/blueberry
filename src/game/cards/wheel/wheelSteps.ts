/**
 * Generated wheel steps (types.ts WheelStep) into chem-core MechanismSteps,
 * through the real constructors (createAtom, createBond, createSpecies,
 * createState, createArrow, createStep). Pure: no React, no DOM.
 *
 * The generator already derived the arrows by diffing the two states; loading
 * them here lets chem-core check that derivation independently
 * (declaredDeltas against observedDeltas), which is what the wheel's data test
 * does for every step.
 *
 * Two mappings, both stated here so nobody wonders later:
 *   - An R group ("*" with a label) is loaded as carbon carrying the hydrogens
 *     that make it neutral (a methyl stand-in). No arrow ever ends on an R
 *     group's electrons, so this changes no bookkeeping that the arrows touch.
 *   - Chromium (Jones oxidation) is not in chem-core's element table. It is
 *     passed through as its symbol; deltas never read element properties, so
 *     the arrow check still runs. Formal-charge derivation skips it (see
 *     isElement in the test).
 */

import {
  createArrow,
  createAtom,
  createBond,
  createSpecies,
  createState,
  createStep,
  type Atom,
  type Element,
  type ElectronFlowArrow,
  type MechanismState,
  type MechanismStep,
  type Species,
} from "@blueberry/chem-core";
import type { GenArrow, GenSpecies, GenState, WheelStep } from "./types";

function bondSumAt(sp: GenSpecies, atomId: string): number {
  let n = 0;
  for (const b of sp.bonds) if (b.a === atomId || b.b === atomId) n += b.order;
  return n;
}

export function speciesFromGen(sp: GenSpecies): Species {
  const atoms: Atom[] = sp.atoms.map((a) => {
    if (a.el === "*") {
      return createAtom({
        id: a.id,
        element: "C",
        formalCharge: 0,
        lonePairs: 0,
        implicitHydrogens: Math.max(0, 4 - bondSumAt(sp, a.id)),
      });
    }
    return createAtom({
      id: a.id,
      element: a.el as Element,
      formalCharge: a.charge,
      lonePairs: a.lonePairs,
      implicitHydrogens: a.h,
    });
  });
  const bonds = sp.bonds.map((b) => createBond({ id: b.id, a: b.a, b: b.b, order: b.order }));
  return createSpecies({ id: sp.id, atoms, bonds });
}

export function stateFromGen(id: string, st: GenState): MechanismState {
  const members = st.species.map((sp) => ({
    species: speciesFromGen(sp),
    role: sp.spectator ? ("counterion" as const) : ("intermediate" as const),
  }));
  const spectators = st.species
    .filter((sp) => sp.spectator)
    .map((sp) => ({
      speciesId: sp.id,
      reason: "unreacting_counterion" as const,
      justification: "A metal ion no arrow touches in this step.",
      declaredBy: "scripts/gen_reaction_wheel.py",
    }));
  return createState({ id, members, spectators });
}

export function arrowFromGen(ar: GenArrow): ElectronFlowArrow {
  const source =
    "lonePair" in ar.source
      ? ({ kind: "lonePair", atomId: ar.source.lonePair } as const)
      : ({ kind: "bond", bondId: ar.source.bond } as const);
  const sink =
    "atom" in ar.sink
      ? ({ kind: "atom", atomId: ar.sink.atom } as const)
      : ({ kind: "betweenAtoms", atomIds: [ar.sink.between[0], ar.sink.between[1]] } as const);
  return createArrow({ id: ar.id, electrons: ar.electrons, source, sink });
}

/** The atoms an arrow set touches, for the step's reaction centres. */
function centres(arrows: readonly GenArrow[]): string[] {
  const out = new Set<string>();
  for (const ar of arrows) {
    if ("lonePair" in ar.source) out.add(ar.source.lonePair);
    else {
      const [x, y] = ar.source.bond.slice(1).split("-");
      out.add(`a${x}`);
      out.add(`a${y}`);
    }
    if ("atom" in ar.sink) out.add(ar.sink.atom);
    else ar.sink.between.forEach((a) => out.add(a));
  }
  return [...out].sort();
}

export function wheelStepToMechanismStep(step: WheelStep): MechanismStep {
  return createStep({
    id: step.id,
    from: stateFromGen(`${step.id}:from`, step.from),
    to: stateFromGen(`${step.id}:to`, step.to),
    arrows: step.arrows.map(arrowFromGen),
    identity: { elementaryStep: step.kind, reactionCenters: centres(step.arrows) },
  });
}
