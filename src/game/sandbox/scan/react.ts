/**
 * "React these together", with no AI: the catalogue's own reaction rules run
 * on the student's molecules by RDKit.
 *
 * WHAT IT WILL AND WILL NOT SAY. A product is shown only when every check
 * below passes. Anything else is "Not in our database yet". "No reaction" is
 * said only for a class the catalogue itself lists as a no-reaction case.
 *
 * The checks, in order, for each rule use in the catalogue:
 *
 *   1. EVERY MOLECULE IS USED. Each of the student's molecules fills one of
 *      the rule's slots, or is one of the reaction's listed co-reactants. A
 *      molecule left over means conditions the catalogue does not have.
 *   2. AN EMPTY SLOT IS A NAMED REAGENT. A slot the student left empty is
 *      filled only with the small reagent the catalogue feeds there (water,
 *      HBr, Br2), and the result names it under "With".
 *   3. THE SAME KIND OF MOLECULE AS A CHECKED EXAMPLE. A molecule takes a
 *      slot only if it carries exactly the functional groups of an example
 *      the catalogue checked there. A rule checked on plain ketones says
 *      nothing about a keto ester. A plain reagent slot (hydroxide, HBr)
 *      takes only that same reagent, because the reagent line names it.
 *   4. ONE PLACE TO REACT. A molecule that holds the reaction's starting
 *      group more often than the catalogue's example does is not run: which
 *      one reacts, or both, is not in the rule.
 *   5. ONE PRODUCT. The rule's SMARTS are tried in order and the first that
 *      gives anything wins (the order is the regiochemistry). If that one
 *      gives two different products, or a product in loose pieces, the rule
 *      does not decide and nothing is shown.
 *   6. THE RULE'S OWN LIMITS. Each reaction says what its molecule must be
 *      (E1 wants a tertiary halide) and what it must never be (SN2 at a
 *      neopentyl carbon, anything at a bridgehead). The first kind is simply
 *      not offered; the second is refused with a line that says why.
 *
 * AN ANSWER OR A QUESTION. A reading is shown as the answer only when the
 * student's own molecules and named conditions settle it (Candidate.decided).
 * If the reading had to add a reagent, or needs a condition the student did
 * not name (peroxide, PCC, heat), or a rule was refused for these molecules,
 * the page asks "Which conditions" even when there is one choice.
 *
 * STEREO. The rules run on molecules with wedges dropped, and that decides
 * the product. A few rules then work the wedges out (SN2 inverts; tosylate
 * formation keeps; Lindlar gives cis): the same reaction is run again with
 * wedges kept, and its product is drawn only if it is the same molecule the
 * flat rule gave. A Wittig draws its main E or Z alkene when the ylide's
 * structure settles it (wittig.ts). Every other product is drawn flat and the
 * page says so.
 */
import { isYlide, mainIsomer, ylideLine } from "./wittig";
import type { Candidate, Chem, EntryDef, Outcome, Product, ScanData, TemplateDef, UnknownReason } from "./types";

/** Workup reagents in a catalogue equation. A student is never asked for these: the reagent line names them. */
const WORKUP: ReadonlySet<string> = new Set(["O", "[OH3+]"]);

/** An ester's alkoxy group as the alkoxide (ethyl acetate gives ethoxide): what a matching base must be. */
const ESTER_ALKOXIDE = "[CX3](=O)[OX2:1][CX4:2]>>[O-:1][C:2]";

/** At most this many molecules react at once: the catalogue's largest rule takes four. */
export const MAX_MOLECULES = 4;

/** The functional groups (catalogue ids) found in a molecule. */
export function groupsOf(chem: Chem, data: ScanData, smiles: string): ReadonlySet<string> {
  const found = new Set<string>();
  for (const g of data.groups) if (chem.count(smiles, g.smarts) > 0) found.add(g.id);
  return found;
}

/** Every way to put `items` into `n` places, each item in its own place, places left empty marked null. */
function placements<T>(items: readonly T[], n: number): (T | null)[][] {
  if (items.length > n) return [];
  const out: (T | null)[][] = [];
  const walk = (i: number, slots: (T | null)[]) => {
    if (i === items.length) {
      out.push([...slots]);
      return;
    }
    for (let s = 0; s < n; s++) {
      if (slots[s] !== null) continue;
      slots[s] = items[i]!;
      walk(i + 1, slots);
      slots[s] = null;
    }
  };
  walk(0, new Array<T | null>(n).fill(null));
  return out;
}

/** The first SMARTS in the list that gives anything, and what it gives. Null if the list cannot run on this many reactants. */
function derive(chem: Chem, template: TemplateDef, feed: readonly string[]): readonly string[] | null {
  for (const smarts of template.smarts) {
    const got = chem.run(smarts, feed);
    if (got === null) return null;
    if (got.length > 0) return got;
  }
  return [];
}

/** What the student handed in, made ready: counter-ions dropped, salts read as their anion, drawn conditions (NaBH4) turned into named ones. */
export interface Prepared {
  /** Canonical SMILES, wedges kept. */
  readonly molecules: readonly string[];
  /** Named conditions (reagent ids) that were drawn as molecules. */
  readonly tags: readonly string[];
  /** How many pieces RDKit could not read. */
  readonly dropped: number;
}

export function prepare(chem: Chem, data: ScanData, raw: readonly string[]): Prepared {
  const molecules: string[] = [];
  const tags: string[] = [];
  let dropped = 0;
  const parts = raw.flatMap((r) => r.split("."));
  for (const part of parts) {
    let canonical = chem.canonical(part.trim());
    if (canonical === null || canonical === "") {
      if (part.trim() !== "") dropped++;
      continue;
    }
    // Na-O-H drawn with a bond is the salt: take the metal off and leave the anion.
    for (let pass = 0; pass < 3; pass++) {
      let changed = false;
      for (const rule of data.saltRules) {
        const out = chem.runStereo(rule, [canonical]);
        if (out !== null && out.length === 1 && !out[0]!.includes(".")) {
          canonical = out[0]!;
          changed = true;
        }
      }
      if (!changed) break;
    }
    const flat = chem.flat(canonical);
    if (flat === null || flat === "") {
      dropped++;
      continue;
    }
    if (data.spectators.includes(flat)) continue;
    const named = data.reagents.find((r) => r.smiles === null && r.drawn.includes(flat));
    if (named !== undefined) {
      if (!tags.includes(named.id)) tags.push(named.id);
      continue;
    }
    molecules.push(canonical);
  }
  return { molecules, tags, dropped };
}

/** The reagent name for a molecule (HBr, NaOCH3), or null if it has none. */
export function reagentName(chem: Chem, data: ScanData, smiles: string): string | null {
  const flat = chem.flat(smiles);
  return data.reagents.find((r) => r.smiles !== null && r.smiles === flat)?.label ?? null;
}

/** The reagent line with "{n|words}" filled in from the molecules that took the slots, and "{b|words}" from the base that stood beside them. */
function fillLine(chem: Chem, data: ScanData, line: string, feed: readonly string[], base: string | null = null): string {
  return line.replace(/\{(\d|b)\|([^}]*)\}/g, (_all, slot: string, words: string) => {
    const mine = slot === "b" ? (base ?? undefined) : feed[Number(slot)];
    return (mine === undefined ? null : reagentName(chem, data, mine)) ?? words;
  });
}

interface Fired {
  /** Flat products (more than one only for a reaction whose product comes apart). */
  readonly flats: readonly string[];
  /** The same products as drawn: with wedges where the rule works them out. */
  readonly shown: readonly string[];
  readonly supplied: readonly string[];
  readonly feed: readonly string[];
  /** Co-reactants the reaction needs that the student did not give. */
  readonly missing: boolean;
  /** One of the reaction's own named co-reactants (I2 for a haloform, not just "a base") is missing. */
  readonly missingCo: boolean;
  /** The base that stood beside the reaction (for the "{b|...}" in the line), or null. */
  readonly base: string | null;
  /** A student molecule that only sat out as a workup reagent (water beside a carbonation). */
  readonly idle: boolean;
}

type Try =
  | { readonly kind: "product"; readonly fired: Fired }
  | { readonly kind: "refused"; readonly reason: UnknownReason; readonly why: string | null }
  | { readonly kind: "nothing"; readonly feed: readonly string[] }
  /** The student named a condition this reaction does not use. */
  | { readonly kind: "condition" }
  | null;

interface Ctx {
  readonly chem: Chem;
  readonly data: ScanData;
  readonly groups: Map<string, ReadonlySet<string>>;
  /** Flat SMILES to the student's own SMILES with wedges. */
  readonly drawn: ReadonlyMap<string, string>;
  readonly tags: readonly string[];
}

function groupsFor(ctx: Ctx, smiles: string): ReadonlySet<string> {
  const known = ctx.groups.get(smiles);
  if (known !== undefined) return known;
  const found = groupsOf(ctx.chem, ctx.data, smiles);
  ctx.groups.set(smiles, found);
  return found;
}

const hits = (ctx: Ctx, smiles: string, smarts: string) => ctx.chem.count(smiles, smarts) > 0;

/** The wedges for a product the flat rule already decided, or the flat product when the rule has no stereo form or it disagrees. */
function withWedges(ctx: Ctx, template: TemplateDef, feed: readonly string[], flat: string): string {
  if (template.stereo.length === 0) return flat;
  const drawn = feed.map((f) => ctx.drawn.get(f) ?? f);
  for (const smarts of template.stereo) {
    const got = ctx.chem.runStereo(smarts, drawn);
    if (got === null || got.length === 0) continue;
    const same = got.filter((p) => ctx.chem.flat(p) === flat);
    // One answer or none. Two different drawings of the same flat product would mean the rule does not decide.
    return same.length === 1 && got.length === 1 ? same[0]! : flat;
  }
  return flat;
}

/**
 * One rule use against the student's molecules. A product, a refusal (the
 * rule would fire but a check failed), "nothing" (the molecules fit the slots
 * and the rule gives no product), or null (the molecules do not fit at all).
 */
function tryEntry(ctx: Ctx, entry: EntryDef, given: readonly string[]): Try {
  const template = ctx.data.templates[entry.template];
  if (template === undefined) return null;
  if (ctx.tags.some((t) => !entry.tags.includes(t) && !entry.also.includes(t))) return { kind: "condition" };
  if (entry.gated && !entry.tags.some((t) => ctx.tags.includes(t))) return null;
  const slots = template.fill.length;
  // Two of the same aldehyde in a Cannizzaro are one molecule to the rule.
  let mols = entry.double ? [...new Set(given)] : given;
  // "Excess" readings need the reagent drawn twice; one copy then stands for both.
  let twice: string | null = null;
  if (entry.twice !== null) {
    twice = given.find((m, i) => given.indexOf(m) !== i) ?? null;
    if (twice === null) return null;
    const at = mols.indexOf(twice);
    mols = [...mols.slice(0, at), ...mols.slice(at + 1)];
  }
  // Molecules that are a listed co-reactant, or of the base class, may sit out; the rest must take a slot.
  const spare = [...entry.co];
  const inSlots: string[] = [];
  const sitOut: string[] = [];
  for (const m of mols) {
    const at = spare.indexOf(m);
    if (at !== -1) {
      spare.splice(at, 1);
      sitOut.push(m);
    } else if (entry.coAny.some((q) => hits(ctx, m, q))) sitOut.push(m);
    else inSlots.push(m);
  }
  // A co-reactant may also be meant for a slot (water is both a co-reactant and a slot filler in places): try both readings.
  const readings: { taking: readonly string[]; out: readonly string[] }[] = [{ taking: inSlots, out: sitOut }];
  if (sitOut.length > 0) readings.push({ taking: [...mols], out: [] });

  const found = new Map<string, Fired>();
  let refused: { reason: UnknownReason; why: string | null } | null = null;
  let nothing: readonly string[] | null = null;
  for (const { taking, out } of readings) {
    if (taking.length === 0) continue;
    // The reaction's own co-reactants (not workup) that the student left out, and a base it expects and did not get.
    const missingCo = [...new Set(entry.co)].some((c) => !WORKUP.has(c) && !out.includes(c));
    const missing = missingCo || (entry.coNeeded && !out.some((m) => entry.coAny.some((q) => hits(ctx, m, q))) && !(entry.coTag !== null && ctx.tags.includes(entry.coTag)));
    const base = out.find((m) => entry.coAny.some((q) => hits(ctx, m, q))) ?? null;
    const idle = out.some((m) => WORKUP.has(m) && entry.co.includes(m));
    for (const placed of placements(taking, slots)) {
      for (const [from, to] of entry.repeat) if (placed[to!] == null && placed[from!] != null) placed[to!] = placed[from!]!;
      const feed: string[] = [];
      const filled: string[] = [];
      let fits = true;
      for (let s = 0; s < slots && fits; s++) {
        const mine = placed[s] ?? null;
        if (mine !== null) feed.push(mine);
        else if (template.fill[s] != null) {
          feed.push(template.fill[s]!);
          filled.push(template.fill[s]!);
        } else fits = false;
      }
      if (!fits) continue;
      if (entry.needs.some((n) => !hits(ctx, feed[n.slot] ?? "", n.smarts))) continue;
      if (twice !== null && placed[entry.twice!] !== twice) continue;
      const got = derive(ctx.chem, template, feed);
      if (got === null) continue;
      if (got.length === 0) {
        nothing ??= feed;
        continue;
      }
      // The rule fires on this placing. Now the checks that decide whether its answer can be shown.
      let reason: UnknownReason | null = null;
      let why: string | null = null;
      for (const g of entry.guards) {
        const targets = g.slot === -1 ? got : placed[g.slot] != null ? [feed[g.slot]!] : [];
        if (targets.some((t) => hits(ctx, t, g.smarts) && (!g.bridged || ctx.chem.bridgeheads(t) > 0))) {
          reason = "guard";
          why = g.why;
          break;
        }
      }
      for (let s = 0; s < slots && reason === null; s++) {
        const mine = placed[s] ?? null;
        if (mine === null) continue;
        const has = groupsFor(ctx, mine);
        if (entry.exact[s] ? mine !== entry.feed[s] : !sameSet(has, entry.groups[s]!)) {
          reason = "other-groups";
          break;
        }
        // The starting group may appear as often as it does in the catalogue's own example (twice for a ring closure), never more.
        for (const g of entry.groupsIn) {
          if (!has.has(g)) continue;
          const def = ctx.data.groups.find((d) => d.id === g);
          if (def === undefined) continue;
          if (ctx.chem.sites(mine, def.smarts) > Math.max(1, ctx.chem.sites(entry.feed[s]!, def.smarts))) reason = "more-than-one-site";
        }
      }
      if (reason === null && (got.length > 1 || (!entry.pieces && got[0]!.includes(".")))) reason = "more-than-one-site";
      // Claisen and the ester alkylations: the alkoxide must be the ester's own, or the esters swap groups.
      if (reason === null && base !== null && entry.matchBase.length > 0) {
        const fits = entry.matchBase.every((s) => {
          const own = feed[s] === undefined ? null : ctx.chem.run(ESTER_ALKOXIDE, [feed[s]!]);
          return own !== null && own.includes(ctx.chem.flat(base) ?? base);
        });
        if (!fits) {
          reason = "guard";
          why = WHY_BASE_MISMATCH;
        }
      }
      if (reason !== null) {
        // A guard's line is the most useful thing to tell the student; keep it over a plainer refusal.
        if (refused === null || (reason === "guard" && refused.reason !== "guard")) refused = { reason, why };
        continue;
      }
      const flats = entry.pieces ? [...new Set(got[0]!.split("."))].sort() : [got[0]!];
      const shown = flats.length === 1 ? [withWedges(ctx, template, feed, flats[0]!)] : flats;
      found.set(flats.join("."), { flats, shown, supplied: filled, feed, missing, missingCo, base, idle });
    }
  }
  if (found.size === 1) return { kind: "product", fired: [...found.values()][0]! };
  if (found.size > 1) return { kind: "refused", reason: "more-than-one-site", why: null };
  if (refused !== null) return { kind: "refused", ...refused };
  if (nothing !== null) return { kind: "nothing", feed: nothing };
  return null;
}

const WHY_BASE_MISMATCH =
  "The base does not match the ester's alkoxy group, so the esters swap groups and give a mixture. Use the alkoxide that matches the ester (NaOEt for an ethyl ester).";

function sameSet(a: ReadonlySet<string>, b: readonly string[]): boolean {
  return a.size === b.length && b.every((g) => a.has(g));
}

export interface Found {
  readonly candidates: readonly Candidate[];
  /** Why the list is empty when it is. */
  readonly reason: UnknownReason;
  /** A guard's line, when a rule was refused for these molecules (even if other readings survive). */
  readonly refused: string | null;
}

/** Every reading the catalogue has for these molecules under these named conditions, in catalogue order. */
export function findCandidates(chem: Chem, data: ScanData, molecules: readonly string[], tags: readonly string[] = []): Found {
  const mols: string[] = [];
  const drawn = new Map<string, string>();
  for (const m of molecules) {
    const flat = chem.flat(m);
    if (flat === null || flat === "") return { candidates: [], reason: "unreadable", refused: null };
    mols.push(flat);
    const canonical = chem.canonical(m);
    // Two copies drawn with different wedges cannot both be "the" drawing of the flat molecule: leave it flat.
    if (canonical !== null) drawn.set(flat, drawn.has(flat) && drawn.get(flat) !== canonical ? flat : canonical);
  }
  if (mols.length === 0) return { candidates: [], reason: "no-rule", refused: null };
  if (mols.length > MAX_MOLECULES) return { candidates: [], reason: "too-many", refused: null };
  const ctx: Ctx = { chem, data, groups: new Map(), drawn, tags };
  const named = (uses: { readonly tags: readonly string[] }) => uses.tags.some((t) => tags.includes(t));

  interface Group {
    entry: EntryDef;
    conditions: string;
    products: Product[];
    supplied: readonly string[];
    notes: string[];
    decided: boolean;
    lacks: boolean;
    adds: boolean;
    idle: boolean;
  }
  const byKey = new Map<string, Group>();
  let refused: UnknownReason | null = null;
  let guardLine: string | null = null;
  let wrongCondition = false;
  // Reactions whose rule took these molecules and gave no product: the only place "No reaction" can come from.
  const quiet = new Map<string, readonly string[]>();
  for (const entry of data.entries) {
    const got = tryEntry(ctx, entry, mols);
    if (got === null) continue;
    if (got.kind === "condition") {
      wrongCondition = true;
      continue;
    }
    if (got.kind === "refused") {
      // A refusal of a reaction whose named condition the student did not give is not news to them: keep quiet about it.
      if (entry.tags.length > 0 && !named(entry)) continue;
      if (refused === null || (got.reason === "guard" && refused !== "guard")) refused = got.reason;
      if (got.why !== null) guardLine ??= got.why;
      continue;
    }
    if (got.kind === "nothing") {
      if (!quiet.has(`${entry.rxn}|${entry.template}`)) quiet.set(`${entry.rxn}|${entry.template}`, got.feed);
      continue;
    }
    const f = got.fired;
    // The line for a Wittig names the ylide the student used: the catalogue's words for it if it has them, else ours.
    const ylideAt = f.feed.findIndex((m) => isYlide(chem, m));
    const ylide = f.feed[ylideAt];
    const conditions = ylide === undefined ? fillLine(chem, data, entry.conditions, f.feed, f.base) : (data.entries.find((e) => e.rxn === entry.rxn && e.feed.includes(ylide))?.conditions ?? ylideLine(chem, ylide));
    const asDrawn = (m: string) => drawn.get(m) ?? m;
    const main = ylide === undefined || f.feed.length !== 2 || f.flats.length !== 1 ? null : mainIsomer(chem, asDrawn(f.feed[1 - ylideAt]!), asDrawn(ylide), f.flats[0]!);
    const key = `${entry.rxn}|${conditions}`;
    // Settled by the student's own input: nothing added, and either a named condition of this reaction, or
    // (for a reaction that needs none) at least two molecules with no co-reactant left out.
    // Water the rule adds as the source of an OH (hydroboration, alkyne hydration) is not a reagent the student left out.
    // Conditions that must all be given (heat for an acid dehydration) hold back an answer until they are.
    const needOk = entry.need.every((t) => tags.includes(t));
    const decided = needOk && (entry.tags.length > 0 ? named(entry) && f.supplied.every((s) => s === "O") : f.supplied.length === 0 && !f.missing && mols.length >= 2);
    // A molecule the student did not give. A reaction picked by a named condition counts only what the rule had to add.
    const lacks = f.supplied.some((s) => s !== "O" || entry.tags.length === 0) || (entry.tags.length === 0 && f.missing);
    // Adds a particular molecule the student did not draw (not just "a base of this kind").
    const adds = f.supplied.some((s) => s !== "O") || (entry.tags.length === 0 && f.missingCo);
    const group = byKey.get(key) ?? { entry, conditions, products: [], supplied: f.supplied, notes: [], decided: false, lacks: true, adds: true, idle: true };
    group.lacks &&= lacks;
    group.adds &&= adds;
    // Water read only as a workup counts against a reading unless the student named that reading's condition.
    group.idle &&= f.idle && !(entry.tags.length > 0 && named(entry));
    f.flats.forEach((flat, i) => {
      if (!group.products.some((p) => p.flat === flat)) group.products.push({ smiles: main?.smiles ?? f.shown[i]!, flat, label: f.flats.length > 1 ? "" : entry.label, ...(main === null ? {} : { main: main.label }) });
    });
    if (main !== null && !group.notes.includes(main.note)) group.notes.push(main.note);
    for (const n of entry.notes) {
      const mine = f.feed[n.slot];
      if (mine === undefined || !hits(ctx, mine, n.smarts)) continue;
      if (n.withSlot !== undefined && n.withSmarts !== undefined && !hits(ctx, f.feed[n.withSlot] ?? "", n.withSmarts)) continue;
      if (!group.notes.includes(n.text)) group.notes.push(n.text);
    }
    group.decided ||= decided;
    byKey.set(key, group);
  }

  const candidates: Candidate[] = [];
  for (const [key, g] of byKey) {
    candidates.push({
      key,
      rxn: g.entry.rxn,
      name: g.entry.name,
      conditions: g.conditions,
      // A label only means something beside another product.
      products: g.products.length > 1 ? g.products : g.products.map((p) => ({ ...p, label: "" })),
      why: null,
      supplied: g.supplied,
      link: data.links[g.entry.rxn] ?? null,
      disagree: g.entry.disagree !== null && (!g.entry.disagreeStereo || g.products.some((p) => chem.openCenters(p.smiles))) ? g.entry.disagree : null,
      together: g.entry.together,
      notes: g.notes,
      decided: g.decided,
      lacks: g.lacks,
      adds: g.adds,
      idle: g.idle,
    });
  }

  // "No reaction": a class the catalogue lists, the same functional groups as its case, and the rule giving nothing.
  for (const rule of data.none) {
    const key = `${rule.rxn}|${rule.conditions}`;
    if (byKey.has(key)) continue;
    if (tags.some((t) => !rule.tags.includes(t) && !rule.also.includes(t))) continue;
    const feed = quiet.get(`${rule.rxn}|${rule.template}`);
    if (feed === undefined) continue;
    const mine = feed[rule.slot];
    if (mine === undefined || !mols.includes(mine)) continue;
    if (chem.count(mine, rule.smarts) === 0) continue;
    if (!feed.every((m, s) => !mols.includes(m) || sameSet(groupsFor(ctx, m), rule.groups[s] ?? []))) continue;
    const decided = feed.every((m) => mols.includes(m)) && (rule.tags.length > 0 ? named(rule) : mols.length >= 2);
    candidates.push({ key, rxn: rule.rxn, name: rule.name, conditions: rule.conditions, products: [], why: rule.why, supplied: [], link: data.links[rule.rxn] ?? null, disagree: null, together: false, notes: [], decided, lacks: !feed.every((m) => mols.includes(m)), adds: false, idle: false });
  }
  const reason: UnknownReason = refused ?? (wrongCondition && tags.length > 0 ? "condition" : "no-rule");
  return { candidates, reason, refused: guardLine };
}

/** The answer for a set of molecules: one of the three results, or the conditions question on the way to one. */
export function react(chem: Chem, data: ScanData, molecules: readonly string[], tags: readonly string[] = []): Outcome {
  const found = findCandidates(chem, data, molecules, tags);
  const { reason, refused } = found;
  // When the student's own molecules settle a reading, a reading that needs a molecule they did not give (water for the halohydrin)
  // is not a rival: they can add it. A reading that needs a named condition (peroxide, heat) still is.
  const settled = found.candidates.some((c) => c.decided);
  const candidates = settled ? found.candidates.filter((c) => !c.lacks || c.decided) : found.candidates;
  if (candidates.length === 0) return unknown(data, reason, reason === "guard" ? refused : null, tags);
  // Every reading leaves one of the drawn molecules out (water read only as a workup) and none settles it: asking
  // would offer only answers to a question the student did not set, so say it is not in the database.
  // The same when two or more molecules were drawn and every reading needs yet another one (acetone and NaOH read only as a
  // haloform that adds I2). One molecule alone still gets the question: the student is asking what it can do.
  if (!settled && (candidates.every((c) => c.idle) || (molecules.length >= 2 && candidates.every((c) => c.adds)))) {
    return unknown(data, refused !== null ? "guard" : "no-rule", refused, tags);
  }
  const sig = (c: Candidate) => c.products.map((p) => p.flat).sort().join(" ");
  // The question lists each different answer once per reaction: two reagent lines of one reaction that give the same product are one choice.
  const seen = new Set<string>();
  const choices = candidates.filter((c) => {
    const id = `${c.name}|${sig(c)}`;
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
  const first = candidates.find((c) => c.decided) ?? candidates[0]!;
  // Several reactions, one product: that is one answer, not a question.
  const oneAnswer = first.products.length > 0 && candidates.every((c) => sig(c) === sig(first));
  if (oneAnswer || choices.length === 1) {
    // An answer only when the student's own input settles it and no rule was refused on the way.
    if (first.decided && refused === null) return oneAnswer ? { kind: "product", candidate: first, same: candidates.filter((c) => c !== first) } : settle(first);
    return { kind: "pick", candidates: [first], refused };
  }
  return { kind: "pick", candidates: choices, refused };
}

/** A chosen reading as a result. */
export function settle(candidate: Candidate): Outcome {
  return candidate.products.length === 0 ? { kind: "none", candidate } : { kind: "product", candidate, same: [] };
}

/** "Not in our database yet", with its one line. */
export function unknown(data: ScanData, reason: UnknownReason, guardLine: string | null = null, tags: readonly string[] = []): Outcome {
  return { kind: "unknown", reason, line: guardLine ?? unknownLine(reason, tags.map((t) => data.reagents.find((r) => r.id === t)?.label ?? t)) };
}

/** The one line a student reads under "Not in our database yet". */
export function unknownLine(reason: UnknownReason, conditions: readonly string[] = []): string {
  if (reason === "unreadable") return "One of the molecules could not be read. Fix it and try again.";
  if (reason === "more-than-one-site") return "There is more than one place on this molecule where the reaction could happen, and our rule does not say which one reacts, or whether they all do.";
  if (reason === "other-groups") return "Our rule for this reaction was checked on simpler molecules than this one.";
  if (reason === "guard") return "Our rule for this reaction does not run on this molecule.";
  if (reason === "condition") return `No reaction in our list uses ${conditions.join(" and ") || "that condition"} with these molecules.`;
  if (reason === "not-listed") return "The conditions you had in mind are not in our list for these molecules.";
  if (reason === "too-many") return `Our rules take at most ${MAX_MOLECULES} molecules at once.`;
  return "No reaction in our list takes these molecules together.";
}
