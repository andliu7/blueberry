/**
 * "Type a molecule": find what a typed SMILES is in the curated set.
 *
 * NO CHEMISTRY IS DECIDED HERE. The repo has no RDKit.js, so the sandbox can
 * only show molecules scripts/gen_stereo_set.py has already worked out. This
 * file reads a SMILES string into a graph (atoms, bonds, the written order of
 * each atom's neighbours and its @ or @@ tag), finds a curated molecule with
 * the same graph, and compares the tags at RDKit's stereocenters:
 *
 *   same    every stereocenter has the same hand (or neither gives one)
 *   mirror  every given hand is the opposite one: the mirror image
 *   other   same atoms and bonds, different or missing stereo
 *
 * scripts/gen_sandbox_keys.py writes 225 RDKit random SMILES with RDKit's own
 * answer for each, and src/game/test/sandboxMatch.test.ts holds this file to
 * every one of them, so a parsing slip cannot show the wrong hand.
 *
 * Covers the SMILES a student types: the organic subset, bracket atoms with H
 * count, charge and @/@@, branches, ring closures (including %nn), bond
 * symbols, aromatic lowercase. One molecule at a time ("." is refused).
 */
import { withoutStereo } from "../beats/draw/grade";
import { SANDBOX_KEYS } from "./sandboxKeys.generated";
import { isStereocenter, stereoMolecules, type StereoMolecule } from "./stereo";

type Chiral = "@" | "@@" | null;

export interface ParsedAtom {
  readonly el: string;
  readonly aromatic: boolean;
  readonly charge: number;
  readonly chiral: Chiral;
  /** Neighbours in the order SMILES reads them for @ and @@; -1 is the bracket H. */
  readonly order: number[];
}

export interface ParsedBond {
  readonly a: number;
  readonly b: number;
  /** 1.5 for an aromatic bond (":" or two lowercase atoms with no symbol). */
  readonly order: 1 | 1.5 | 2 | 3;
}

export interface ParsedSmiles {
  readonly atoms: ParsedAtom[];
  readonly bonds: ParsedBond[];
}

export class SmilesError extends Error {}

const ORGANIC = ["Cl", "Br", "B", "C", "N", "O", "P", "S", "F", "I"];
const AROMATIC = ["b", "c", "n", "o", "p", "s"];
const BOND: Readonly<Record<string, 1 | 1.5 | 2 | 3>> = { "-": 1, "=": 2, "#": 3, ":": 1.5, "/": 1, "\\": 1 };

/** Read a SMILES string. Throws SmilesError with a short, plain reason. */
export function parseSmiles(input: string): ParsedSmiles {
  const s = input.trim();
  if (s.length === 0) throw new SmilesError("Type a SMILES first.");
  if (s.includes(".")) throw new SmilesError("One molecule at a time, please.");
  const atoms: { el: string; aromatic: boolean; charge: number; chiral: Chiral; order: number[] }[] = [];
  const bonds: ParsedBond[] = [];
  const stack: number[] = [];
  const rings = new Map<number, { atom: number; slot: number; bond: number | null }>();
  let prev = -1;
  let pending: number | null = null;
  let i = 0;

  const addBond = (a: number, b: number, sym: number | null) => {
    const both = atoms[a]!.aromatic && atoms[b]!.aromatic;
    const order = sym ?? (both ? 1.5 : 1);
    bonds.push({ a, b, order: order as ParsedBond["order"] });
  };

  const addAtom = (el: string, aromatic: boolean, charge: number, chiral: Chiral, hCount: number) => {
    const idx = atoms.length;
    const order: number[] = [];
    atoms.push({ el, aromatic, charge, chiral, order });
    if (prev >= 0) {
      order.push(prev);
      atoms[prev]!.order.push(idx);
      addBond(prev, idx, pending);
    }
    if (hCount > 0) order.push(-1);
    pending = null;
    prev = idx;
  };

  while (i < s.length) {
    const ch = s[i]!;
    if (ch === "(") {
      if (prev < 0) throw new SmilesError("A branch needs an atom before it.");
      stack.push(prev);
      i++;
      continue;
    }
    if (ch === ")") {
      const back = stack.pop();
      if (back === undefined) throw new SmilesError("There is a ) with no ( to close.");
      prev = back;
      i++;
      continue;
    }
    if (ch in BOND) {
      pending = BOND[ch]!;
      i++;
      continue;
    }
    if (/[0-9%]/.test(ch)) {
      if (prev < 0) throw new SmilesError("A ring number needs an atom before it.");
      let n: number;
      if (ch === "%") {
        const two = s.slice(i + 1, i + 3);
        if (!/^[0-9]{2}$/.test(two)) throw new SmilesError("After % come two digits.");
        n = Number(two);
        i += 3;
      } else {
        n = Number(ch);
        i++;
      }
      const open = rings.get(n);
      if (open === undefined) {
        const slot = atoms[prev]!.order.length;
        atoms[prev]!.order.push(-2); // filled when the ring closes
        rings.set(n, { atom: prev, slot, bond: pending });
      } else {
        rings.delete(n);
        if (open.atom === prev) throw new SmilesError("A ring cannot close on the atom it opened at.");
        atoms[open.atom]!.order[open.slot] = prev;
        atoms[prev]!.order.push(open.atom);
        addBond(open.atom, prev, pending ?? open.bond);
      }
      pending = null;
      continue;
    }
    if (ch === "[") {
      const end = s.indexOf("]", i);
      if (end < 0) throw new SmilesError("A [ is never closed.");
      const body = s.slice(i + 1, end);
      const m = /^(\d*)([A-Z][a-z]?|[a-z][a-z]?)(@@|@)?(H\d*)?([+-]+\d*)?(:\d+)?$/.exec(body);
      if (m === null) throw new SmilesError(`I can't read [${body}].`);
      let sym = m[2]!;
      // "[Cl]", "[se]": a two-letter symbol only when it is a real one here.
      if (sym.length === 2 && !["Cl", "Br", "Si", "Se", "Na", "Li", "Mg", "se", "as"].includes(sym)) {
        throw new SmilesError(`I don't know the element ${sym}.`);
      }
      const aromatic = sym[0] === sym[0]!.toLowerCase();
      if (aromatic) sym = sym[0]!.toUpperCase() + sym.slice(1);
      const hPart = m[4];
      const hCount = hPart === undefined ? 0 : hPart.length === 1 ? 1 : Number(hPart.slice(1));
      const chPart = m[5];
      let charge = 0;
      if (chPart !== undefined) {
        const sign = chPart[0] === "+" ? 1 : -1;
        const digits = chPart.replace(/[+-]/g, "");
        charge = sign * (digits.length > 0 ? Number(digits) : chPart.length);
      }
      addAtom(sym, aromatic, charge, (m[3] as Chiral | undefined) ?? null, hCount);
      i = end + 1;
      continue;
    }
    const two = s.slice(i, i + 2);
    if (two === "Cl" || two === "Br") {
      addAtom(two, false, 0, null, 0);
      i += 2;
      continue;
    }
    if (ORGANIC.includes(ch)) {
      addAtom(ch, false, 0, null, 0);
      i++;
      continue;
    }
    if (AROMATIC.includes(ch)) {
      addAtom(ch.toUpperCase(), true, 0, null, 0);
      i++;
      continue;
    }
    throw new SmilesError(`I can't read "${ch}" here.`);
  }
  if (stack.length > 0) throw new SmilesError("A ( is never closed.");
  if (rings.size > 0) throw new SmilesError("A ring number is opened but never closed.");
  if (atoms.length === 0) throw new SmilesError("Type a SMILES first.");
  return { atoms, bonds };
}

export type MatchRelation = "same" | "mirror" | "other";

export interface SmilesMatch {
  readonly id: string;
  readonly relation: MatchRelation;
}

/** Two bond orders that can be the same bond: an aromatic bond is either Kekule order. */
function bondsAgree(x: number, y: number): boolean {
  return x === y || x === 1.5 || y === 1.5;
}

interface Graph {
  readonly atoms: readonly ParsedAtom[];
  readonly adj: readonly Map<number, number>[];
}

function graphOf(p: ParsedSmiles): Graph {
  const adj = p.atoms.map(() => new Map<number, number>());
  for (const b of p.bonds) {
    adj[b.a]!.set(b.b, b.order);
    adj[b.b]!.set(b.a, b.order);
  }
  return { atoms: p.atoms, adj };
}

/** Every mapping query atom -> curated atom that keeps elements, charges and bonds. Small molecules, so plain backtracking. */
function* isomorphisms(q: Graph, t: Graph): Generator<number[]> {
  const n = q.atoms.length;
  if (n !== t.atoms.length) return;
  const map = new Array<number>(n).fill(-1);
  const used = new Array<boolean>(n).fill(false);
  // Visit the query in a connected order so every atom after the first has a mapped neighbour to check against.
  const order: number[] = [];
  const seen = new Set<number>();
  const visit = (start: number) => {
    const queue = [start];
    seen.add(start);
    while (queue.length > 0) {
      const v = queue.shift()!;
      order.push(v);
      for (const w of q.adj[v]!.keys())
        if (!seen.has(w)) {
          seen.add(w);
          queue.push(w);
        }
    }
  };
  for (let v = 0; v < n; v++) if (!seen.has(v)) visit(v);

  const fits = (qv: number, tv: number) => {
    const qa = q.atoms[qv]!;
    const ta = t.atoms[tv]!;
    if (qa.el !== ta.el || qa.charge !== ta.charge) return false;
    if (q.adj[qv]!.size !== t.adj[tv]!.size) return false;
    for (const [qw, order] of q.adj[qv]!) {
      const tw = map[qw]!;
      if (tw < 0) continue;
      const tOrder = t.adj[tv]!.get(tw);
      if (tOrder === undefined || !bondsAgree(order, tOrder)) return false;
    }
    return true;
  };

  function* step(k: number): Generator<number[]> {
    if (k === n) {
      yield [...map];
      return;
    }
    const qv = order[k]!;
    for (let tv = 0; tv < n; tv++) {
      if (used[tv] || !fits(qv, tv)) continue;
      map[qv] = tv;
      used[tv] = true;
      yield* step(k + 1);
      map[qv] = -1;
      used[tv] = false;
    }
  }
  yield* step(0);
}

/** Parity of the permutation taking list `a` to list `b` (same members): true when odd. */
function oddPermutation(a: readonly number[], b: readonly number[]): boolean {
  const pos = a.map((x) => b.indexOf(x));
  let odd = false;
  const seen = new Array<boolean>(pos.length).fill(false);
  for (let i = 0; i < pos.length; i++) {
    if (seen[i]) continue;
    let len = 0;
    for (let j = i; !seen[j]; j = pos[j]!) {
      seen[j] = true;
      len++;
    }
    if (len % 2 === 0) odd = !odd;
  }
  return odd;
}

/**
 * Compare the written hands at RDKit's stereocenters, under one mapping.
 * Returns same, mirror or other. "same" also covers "neither says".
 */
function relationUnder(q: ParsedSmiles, t: ParsedSmiles, mol: StereoMolecule, map: readonly number[]): MatchRelation {
  const inverse = new Array<number>(map.length);
  map.forEach((tv, qv) => (inverse[tv] = qv));
  let agree = 0;
  let oppose = 0;
  for (let tv = 0; tv < t.atoms.length; tv++) {
    if (!isStereocenter(mol, tv)) continue;
    const ta = t.atoms[tv]!;
    const qa = q.atoms[inverse[tv]!]!;
    if (ta.chiral === null && qa.chiral === null) continue;
    if (ta.chiral === null || qa.chiral === null) return "other";
    const mapped = qa.order.map((x) => (x < 0 ? -1 : map[x]!));
    if (mapped.length !== ta.order.length || mapped.some((x) => !ta.order.includes(x))) return "other";
    const sameTag = qa.chiral === ta.chiral;
    const sameHand = sameTag !== oddPermutation(mapped, ta.order);
    if (sameHand) agree++;
    else oppose++;
  }
  if (oppose === 0) return "same";
  if (agree === 0) return "mirror";
  return "other";
}

const RANK: Readonly<Record<MatchRelation, number>> = { same: 0, mirror: 1, other: 2 };

let parsedSet: { mol: StereoMolecule; parsed: ParsedSmiles; graph: Graph }[] | null = null;

function curated() {
  parsedSet ??= stereoMolecules().map((mol) => {
    const parsed = parseSmiles(mol.smiles);
    return { mol, parsed, graph: graphOf(parsed) };
  });
  return parsedSet;
}

/**
 * The curated molecule a SMILES is, and how its stereo compares: same before
 * mirror before other, list order breaking ties (the rule
 * gen_sandbox_keys.py applies on RDKit's side). Null when nothing matches.
 * Throws SmilesError when the string cannot be read.
 */
export function matchSmiles(input: string): SmilesMatch | null {
  const q = parseSmiles(input);
  const qg = graphOf(q);
  let best: SmilesMatch | null = null;
  for (const { mol, parsed, graph } of curated()) {
    let rel: MatchRelation | null = null;
    for (const map of isomorphisms(qg, graph)) {
      const r = relationUnder(q, parsed, mol, map);
      if (rel === null || RANK[r] < RANK[rel]) rel = r;
      if (rel === "same") break;
    }
    if (rel !== null && (best === null || RANK[rel] < RANK[best.relation])) best = { id: mol.id, relation: rel };
    if (best?.relation === "same") break;
  }
  return best;
}

const parsedLists = new WeakMap<readonly StereoMolecule[], { mol: StereoMolecule; parsed: ParsedSmiles; graph: Graph }[]>();

/**
 * matchSmiles over any list of molecules instead of the curated set: the
 * reaction sandbox (piece B) uses it for its own reactants and reagents. Same
 * ranking, same reader, same stereo comparison. Throws SmilesError when the
 * string cannot be read.
 */
export function matchSmilesIn(input: string, mols: readonly StereoMolecule[]): SmilesMatch | null {
  const q = parseSmiles(input);
  const qg = graphOf(q);
  let list = parsedLists.get(mols);
  if (list === undefined) {
    list = mols.map((mol) => {
      const parsed = parseSmiles(mol.smiles);
      return { mol, parsed, graph: graphOf(parsed) };
    });
    parsedLists.set(mols, list);
  }
  let best: SmilesMatch | null = null;
  for (const { mol, parsed, graph } of list) {
    let rel: MatchRelation | null = null;
    for (const map of isomorphisms(qg, graph)) {
      const r = relationUnder(q, parsed, mol, map);
      if (rel === null || RANK[r] < RANK[rel]) rel = r;
      if (rel === "same") break;
    }
    if (rel !== null && (best === null || RANK[rel] < RANK[best.relation])) best = { id: mol.id, relation: rel };
    if (best?.relation === "same") break;
  }
  return best;
}

/** A name from the curated set ("menthol", "2-butanol"), any case. The first row with that name wins. */
export function matchName(input: string): string | null {
  const key = input.trim().toLowerCase();
  if (key.length === 0) return null;
  return stereoMolecules().find((m) => m.name.toLowerCase() === key)?.id ?? null;
}

/**
 * "Draw it": the curated molecule a Ketcher drawing is, by standard InChI
 * (Ketcher's Indigo and the generator's RDKit call the same InChI library).
 * Same InChI first, then the mirror image's, then the same atoms and bonds
 * with other stereo. Null when nothing in the set matches.
 */
export function matchInchi(inchi: string): SmilesMatch | null {
  const key = inchi.trim();
  if (key.length === 0) return null;
  const same = SANDBOX_KEYS.find((k) => k.inchi === key);
  if (same !== undefined) return { id: same.id, relation: "same" };
  const mirror = SANDBOX_KEYS.find((k) => k.mirrorInchi === key);
  if (mirror !== undefined) return { id: mirror.id, relation: "mirror" };
  const flat = withoutStereo(key);
  const other = SANDBOX_KEYS.find((k) => withoutStereo(k.inchi) === flat);
  return other === undefined ? null : { id: other.id, relation: "other" };
}
