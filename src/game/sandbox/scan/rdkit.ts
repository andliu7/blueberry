/**
 * RDKit in the browser, for the scan only.
 *
 * RDKit's web build is two files in public/rdkit/ (a loader script and a
 * 7.5MB WebAssembly file, about 2.4MB over the wire). They are not in the app
 * bundle and nothing fetches them until the scan page needs to read or react
 * a molecule. loadChem() adds the loader script to the page once and hands
 * back the small Chem interface (types.ts) the engine runs on.
 *
 * chemFrom() is the same adapter without the browser part, so the tests can
 * give it the very same RDKit build loaded from disk.
 */
import type { Chem } from "./types";

/** The parts of RDKit's web API this file uses. Every object must be freed with delete(). */
interface RdMol {
  delete(): void;
  get_smiles(details?: string): string;
  get_svg_with_highlights(details: string): string;
  get_substruct_matches(query: RdMol): string;
  get_stereo_tags(): string;
  get_descriptors(): string;
  set_new_coords(useCoordGen?: boolean): boolean;
  generate_aligned_coords(template: RdMol, details: string): string;
}
interface RdMolList {
  delete(): void;
  append(mol: RdMol): number;
  size(): number;
  at(i: number): RdMol | null;
}
interface RdReaction {
  delete(): void;
  run_reactants(reactants: RdMolList, maxProducts: number): { size(): number; get(i: number): RdMolList | undefined; delete(): void };
}
export interface RdModule {
  get_mol(input: string): RdMol | null;
  get_qmol(input: string): RdMol | null;
  get_rxn(input: string): RdReaction | null;
  MolList: new () => RdMolList;
  get_mcs_as_smarts(mols: RdMolList, details: string): string;
  version(): string;
}

const FLAT = JSON.stringify({ doIsomericSmiles: false });
/** Puts one double bond's two groups on opposite sides. RDKit drops the mark where the bond has no cis and trans. */
const ONE_SIDE = "[*:1]-[#6X3,#7X2+0:2]=[#6X3,#7X2+0:3]-[*:4]>>[*:1]/[*:2]=[*:3]/[*:4]";
/** More outcomes than any rule here gives on a small molecule; a cap so a pathological match cannot hang the page. */
const MAX_OUTCOMES = 200;

/** The Chem interface over a loaded RDKit module. */
export function chemFrom(rd: RdModule): Chem {
  const reactions = new Map<string, RdReaction | null>();
  const queries = new Map<string, RdMol | null>();
  const slots = new Map<string, number>();
  // One press asks the same question of the same molecule hundreds of times (many rule uses share a rule); remember the answers.
  const counts = new Map<string, number>();
  const runs = new Map<string, readonly string[]>();

  const withMol = <T>(smiles: string, read: (mol: RdMol) => T, otherwise: T): T => {
    let mol: RdMol | null = null;
    try {
      mol = smiles === "" ? null : rd.get_mol(smiles);
      return mol === null ? otherwise : read(mol);
    } catch {
      return otherwise;
    } finally {
      mol?.delete();
    }
  };
  // The engine asks for the same few molecules hundreds of times in one press; remember the answers.
  const flats = new Map<string, string | null>();
  const flat = (smiles: string): string | null => {
    const known = flats.get(smiles);
    if (known !== undefined) return known;
    const made = withMol<string | null>(
      smiles,
      // Twice, as the catalogue's own build does: dropping stereo can change which atom order is canonical.
      (m) => withMol<string | null>(m.get_smiles(FLAT), (again) => again.get_smiles(FLAT), null),
      null,
    );
    if (flats.size > 5000) flats.clear();
    flats.set(smiles, made);
    return made;
  };
  const reaction = (smarts: string): RdReaction | null => {
    if (!reactions.has(smarts)) {
      let made: RdReaction | null = null;
      try {
        made = rd.get_rxn(smarts);
      } catch {
        made = null;
      }
      reactions.set(smarts, made);
      // Reactant slots: the parts before ">>", split on dots outside brackets and parentheses.
      let depth = 0;
      let n = 1;
      for (const ch of smarts.slice(0, smarts.indexOf(">>"))) {
        if (ch === "[" || ch === "(") depth++;
        else if (ch === "]" || ch === ")") depth--;
        else if (ch === "." && depth === 0) n++;
      }
      slots.set(smarts, n);
    }
    return reactions.get(smarts) ?? null;
  };
  const query = (smarts: string): RdMol | null => {
    if (!queries.has(smarts)) {
      let made: RdMol | null = null;
      try {
        made = rd.get_qmol(smarts);
      } catch {
        made = null;
      }
      queries.set(smarts, made);
    }
    return queries.get(smarts) ?? null;
  };

  const runStereo: Chem["runStereo"] = (smarts, reactants) => {
    const rxn = reaction(smarts);
    if (rxn === null || slots.get(smarts) !== reactants.length) return null;
    const list = new rd.MolList();
    const made: RdMol[] = [];
    try {
      for (const r of reactants) {
        const mol = r === "" ? null : rd.get_mol(r);
        if (mol === null) return null;
        made.push(mol);
        list.append(mol);
      }
      const outcomes = rxn.run_reactants(list, MAX_OUTCOMES);
      const found = new Set<string>();
      try {
        for (let i = 0; i < outcomes.size(); i++) {
          const set = outcomes.get(i);
          if (set === undefined) continue;
          try {
            if (set.size() !== 1) return null;
            const p = set.at(0);
            if (p === null) continue;
            let text = "";
            try {
              text = p.get_smiles();
            } catch {
              text = "";
            } finally {
              p.delete();
            }
            // Read it back in, as run() does: what RDKit cannot sanitize is not a molecule.
            const clean = text === "" ? null : withMol<string | null>(text, (m) => m.get_smiles(), null);
            if (clean !== null) found.add(clean);
          } finally {
            set.delete();
          }
        }
      } finally {
        outcomes.delete();
      }
      return [...found].sort();
    } catch {
      return [];
    } finally {
      list.delete();
      for (const m of made) m.delete();
    }
  };
  /**
   * What stereo a molecule could show and does not. RDKit drops a wedge or a cis/trans mark that means nothing, so
   * the test is to add them and read the molecule back: every unmarked carbon is given a wedge, then each double
   * bond in turn is set to one side, and a mark that survives was missing. get_stereo_tags alone is not enough. It
   * says "(?)" for a plain center, but nothing for a double bond with no side, or for cis and trans on a ring.
   */
  const gaps = new Map<string, { centers: boolean; bonds: boolean }>();
  const openStereo = (smiles: string): { centers: boolean; bonds: boolean } => {
    const known = gaps.get(smiles);
    if (known !== undefined) return known;
    const read = (text: string) =>
      withMol(
        text,
        (m) => {
          const tags = JSON.parse(m.get_stereo_tags()) as { CIP_atoms?: [number, string][]; CIP_bonds?: unknown[] };
          return { wedges: m.get_smiles().match(/\[C@/g)?.length ?? 0, sides: tags.CIP_bonds?.length ?? 0, unmarked: (tags.CIP_atoms ?? []).some((t) => t[1].includes("?")) };
        },
        { wedges: 0, sides: 0, unmarked: false },
      );
    const drawn = read(smiles);
    const marked = withMol(smiles, (m) => m.get_smiles(JSON.stringify({ allHsExplicit: true })).replace(/\[CH\]/g, "[C@H]").replace(/\[C\]/g, "[C@]"), "");
    const tries = [marked, ...(runStereo(ONE_SIDE, [marked]) ?? [])].map(read);
    const made = { centers: drawn.unmarked || tries.some((t) => t.wedges > drawn.wedges), bonds: tries.some((t) => t.sides > drawn.sides) };
    if (gaps.size > 5000) gaps.clear();
    gaps.set(smiles, made);
    return made;
  };

  return {
    flat,
    canonical: (smiles) => withMol<string | null>(smiles, (m) => m.get_smiles(), null),
    run: (smarts, reactants) => {
      const rxn = reaction(smarts);
      if (rxn === null || slots.get(smarts) !== reactants.length) return null;
      const key = `${smarts} ${reactants.join(" ")}`;
      const known = runs.get(key);
      if (known !== undefined) return known;
      const list = new rd.MolList();
      const made: RdMol[] = [];
      try {
        for (const r of reactants) {
          const f = flat(r);
          const mol = f === null ? null : rd.get_mol(f);
          if (mol === null) return null;
          made.push(mol);
          list.append(mol);
        }
        const outcomes = rxn.run_reactants(list, MAX_OUTCOMES);
        const found = new Set<string>();
        try {
          for (let i = 0; i < outcomes.size(); i++) {
            const set = outcomes.get(i);
            if (set === undefined) continue;
            try {
              if (set.size() !== 1) return null;
              const p = set.at(0);
              if (p === null) continue;
              let text = "";
              try {
                text = p.get_smiles(FLAT);
              } catch {
                text = "";
              } finally {
                p.delete();
              }
              // Read the product back in: one that RDKit cannot sanitize is not a molecule and is dropped.
              const clean = text === "" ? null : flat(text);
              if (clean !== null) found.add(clean);
            } finally {
              set.delete();
            }
          }
        } finally {
          outcomes.delete();
        }
        const sorted = [...found].sort();
        if (runs.size > 20000) runs.clear();
        runs.set(key, sorted);
        return sorted;
      } catch {
        return [];
      } finally {
        list.delete();
        for (const m of made) m.delete();
      }
    },
    runStereo,
    bridgeheads: (smiles) =>
      withMol(
        smiles,
        (m) => {
          const d = JSON.parse(m.get_descriptors()) as { NumBridgeheadAtoms?: number };
          return typeof d.NumBridgeheadAtoms === "number" ? d.NumBridgeheadAtoms : 0;
        },
        0,
      ),
    count: (smiles, smarts) => {
      const key = `${smiles} ${smarts}`;
      const known = counts.get(key);
      if (known !== undefined) return known;
      const q = query(smarts);
      if (q === null) return 0;
      const n = withMol(
        smiles,
        (m) => {
          const hits = JSON.parse(m.get_substruct_matches(q)) as unknown;
          return Array.isArray(hits) ? hits.length : 0;
        },
        0,
      );
      if (counts.size > 20000) counts.clear();
      counts.set(key, n);
      return n;
    },
    sites: (smiles, smarts) => {
      const q = query(smarts);
      if (q === null) return 0;
      return withMol(
        smiles,
        (m) => {
          const hits = JSON.parse(m.get_substruct_matches(q)) as unknown;
          if (!Array.isArray(hits)) return 0;
          // One site per atom the pattern starts on: trimethylamine is one amine, not three N-C bonds.
          return new Set(hits.map((h) => (h as { atoms?: number[] }).atoms?.[0])).size;
        },
        0,
      );
    },
    svg: (smiles, width, height, alignTo) =>
      withMol<string | null>(
        smiles,
        (m) => {
          // Lay the product out like the molecule it came from, so a student can compare the two drawings atom by
          // atom (an SN2 inversion shows as the wedge flipping on the same skeleton). Any failure: RDKit's own layout.
          if (alignTo !== undefined && alignTo !== "") {
            let ref: RdMol | null = null;
            let list: RdMolList | null = null;
            try {
              ref = rd.get_mol(alignTo);
              if (ref !== null) {
                ref.set_new_coords();
                list = new rd.MolList();
                list.append(ref);
                list.append(m);
                const core = rd.get_mcs_as_smarts(list, JSON.stringify({ Timeout: 1, RingMatchesRingOnly: true, CompleteRingsOnly: true }));
                if (core !== "") m.generate_aligned_coords(ref, JSON.stringify({ referenceSmarts: core, acceptFailure: true, allowRGroups: false }));
              }
            } catch {
              // Leave the product with RDKit's own layout.
            } finally {
              list?.delete();
              ref?.delete();
            }
          }
          return m.get_svg_with_highlights(
            JSON.stringify({
              width,
              height,
              bondLineWidth: 2,
              // Black lines on a clear ground: the card behind is the app's own, and its CSS tints the ink per theme.
              backgroundColour: [1, 1, 1, 0],
              clearBackground: false,
              atomColourPalette: { "-1": [0, 0, 0] },
              fixedBondLength: 28,
              padding: 0.08,
              addStereoAnnotation: false,
            }),
          );
        },
        null,
      ),
    openCenters: (smiles) => openStereo(smiles).centers,
    openBonds: (smiles) => openStereo(smiles).bonds,
    hasOpenStereo: (smiles) => openStereo(smiles).centers || openStereo(smiles).bonds,
  };
}

let loading: Promise<Chem> | null = null;

/**
 * Fetch RDKit (once) and return the Chem interface. Rejects if the files
 * cannot be fetched; the page then says so and offers to try again.
 */
export function loadChem(): Promise<Chem> {
  if (loading !== null) return loading;
  const base = `${import.meta.env.BASE_URL}rdkit/`;
  loading = new Promise<Chem>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = `${base}RDKit_minimal.js`;
    script.async = true;
    script.onerror = () => reject(new Error("RDKit could not be fetched"));
    script.onload = () => {
      const init = (window as unknown as { initRDKitModule?: (options: { locateFile: (file: string) => string }) => Promise<RdModule> }).initRDKitModule;
      if (init === undefined) {
        reject(new Error("RDKit did not load"));
        return;
      }
      init({ locateFile: (file) => base + file }).then((rd) => resolve(chemFrom(rd)), reject);
    };
    document.head.appendChild(script);
  }).catch((error: unknown) => {
    // Let a later press try again instead of handing back the same failure forever.
    loading = null;
    throw error;
  });
  return loading;
}
