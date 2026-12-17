/**
 * The per-unit reaction drill (gauntlet 1 Dec 2026, piece F): the model.
 *
 * NO CHEMISTRY IS DECIDED HERE. Every product, minor product and wrong choice
 * is a row scripts/gen_reaction_drill.py made with RDKit templates at build
 * time (u<N>.generated.ts). This module loads a unit's rows, picks the next
 * item, grades a pick by id and a drawing by InChI (the sandbox's own grader),
 * and words the result. No runtime chemistry, no server call, so no cold start.
 *
 * Each unit's file is its own lazy chunk: only DRILL_UNITS (counts) ships with
 * the Cards shelf.
 *
 * Where you see it: #/app/cards/drill/<unit>. This file has no screen of its own; it is the
 * rules behind DrillScreen.tsx.
 * Points to: ../../sandbox/gradeInchi.ts (grades a drawing), types.ts (the row shapes),
 * units.ts (which units have a drill), and the u<N>.generated.ts data files.
 * Used by: DrillScreen.tsx, and the tests reactionDrill, drillPenAndBank and cardsChoices
 * in src/game/test.
 * Stored in: this browser's localStorage. Nothing goes to the server.
 *   "blueberry_drill_bank_v1:<unit>"    reaction types switched off
 *   "blueberry_drill_missed_v1:<unit>"  misses per reaction type
 *   "blueberry_drill_mode_v1"           Pick, Draw it or Board
 *   "blueberry_drill_bank_sort_v1"      the bank's sort order
 */
import { gradeInchi, type DrawVerdict } from "../../sandbox/gradeInchi";
import type { DistractorWhy, DrillItem, DrillMol, DrillUnitData } from "./types";

export type { DrillItem, DrillMol } from "./types";
export { drillCount, drillUnits, hasDrill } from "./units";

/* ------------------------------------------------------------------ */
/* Units and loading                                                    */
/* ------------------------------------------------------------------ */

// One loader per unit that has a drill. Each fetches that unit's data file only when asked,
// so none of them is downloaded up front. A new unit needs a line here.
const LOADERS: Readonly<Record<string, () => Promise<DrillUnitData>>> = {
  u0: () => import("./u0.generated").then((m) => m.DRILL),
  u1: () => import("./u1.generated").then((m) => m.DRILL),
  u3: () => import("./u3.generated").then((m) => m.DRILL),
  u5: () => import("./u5.generated").then((m) => m.DRILL),
  u7: () => import("./u7.generated").then((m) => m.DRILL),
  u8: () => import("./u8.generated").then((m) => m.DRILL),
  u9: () => import("./u9.generated").then((m) => m.DRILL),
  u10: () => import("./u10.generated").then((m) => m.DRILL),
  u12: () => import("./u12.generated").then((m) => m.DRILL),
  u13: () => import("./u13.generated").then((m) => m.DRILL),
};

/**
 * One reaction type (the code calls it a "family"), such as nitration: its name, its
 * reagents, the one line on how it works, and how many problems it has.
 */
export interface DrillFamily {
  readonly id: string;
  readonly name: string;
  readonly reagents: readonly string[];
  readonly how: string;
  readonly count: number;
}

/** A whole unit, ready to use: its reaction types and its problems. */
export interface DrillUnit {
  readonly unit: string;
  readonly families: readonly DrillFamily[];
  readonly items: readonly DrillItem[];
}

/** Resolve a unit's rows into items with their molecules. Throws on a dangling id: the data is generated and tested, so that is a build bug. */
export function hydrate(data: DrillUnitData): DrillUnit {
  const mols = new Map(data.species.map((m) => [m.id, m]));
  const mol = (id: string): DrillMol => {
    const m = mols.get(id);
    if (m === undefined) throw new Error(`drill ${data.unit}: no molecule ${id}`);
    return m;
  };
  const fams = new Map(data.families.map((f) => [f.id, f]));
  const items = data.items.map((row): DrillItem => {
    const fam = fams.get(row.family);
    if (fam === undefined) throw new Error(`drill ${data.unit}: no family ${row.family}`);
    return {
      id: row.id,
      unit: data.unit,
      family: row.family,
      familyName: fam.name,
      level: row.level,
      substrate: mol(row.substrate),
      substrateName: row.substrateName,
      partner: row.partner === null ? null : mol(row.partner),
      partnerName: row.partnerName,
      twice: row.twice,
      reagents: fam.reagents,
      products: row.products.map(mol),
      minor: row.minor.map(mol),
      distractors: row.distractors.map((d) => ({ species: mol(d.species), why: d.why, from: d.from })),
      stereo: row.stereo,
      how: fam.how,
    };
  });
  return {
    unit: data.unit,
    families: data.families.map((f) => ({ id: f.id, name: f.name, reagents: f.reagents, how: f.how, count: f.count })),
    items,
  };
}

// Units already loaded, or loading, so a second visit does not fetch again.
const cache = new Map<string, Promise<DrillUnit>>();

/** Load a unit's drill. Null when the unit has none. Called by DrillScreen.tsx. */
export function loadDrill(unit: string): Promise<DrillUnit> | null {
  const loader = LOADERS[unit];
  if (loader === undefined) return null;
  let p = cache.get(unit);
  if (p === undefined) {
    p = loader().then(hydrate);
    cache.set(unit, p);
  }
  return p;
}

/* ------------------------------------------------------------------ */
/* Choosing the next item: harder when right, easier on a miss          */
/* ------------------------------------------------------------------ */

/**
 * The practice ladder's rule (DESIGN.md H2), local to the drill until piece
 * H's practice-ladder/ladder.ts lands: two right in a row at a level moves up
 * one, a miss moves down one, and the top level held twice reads "Got it".
 */
export const UP_AFTER = 2;
export type Level = 1 | 2 | 3;

/**
 * Where the student is on the ladder: the level, right answers in a row at that level, and
 * whether the top level has been held.
 */
export interface Ladder {
  readonly level: Level;
  readonly streak: number;
  readonly gotIt: boolean;
}

/** Everyone starts at level 1. */
export const START_LADDER: Ladder = { level: 1, streak: 0, gotIt: false };

/** The ladder after one answer. `top` is the highest level the chosen problems have. */
export function climb(state: Ladder, right: boolean, top: Level): Ladder {
  if (!right) return { level: Math.max(1, state.level - 1) as Level, streak: 0, gotIt: state.gotIt };
  const streak = state.streak + 1;
  if (state.level >= top) return { level: top, streak, gotIt: state.gotIt || streak >= UP_AFTER };
  if (streak >= UP_AFTER) return { level: (state.level + 1) as Level, streak: 0, gotIt: state.gotIt };
  return { ...state, streak };
}

/** The highest level the chosen reaction types actually have, so a bank with no level 3 can still be "got it". */
export function topLevel(items: readonly DrillItem[]): Level {
  return items.reduce<Level>((top, it) => (it.level > top ? it.level : top), 1);
}

/**
 * The next item: unseen at the ladder's level, else the nearest level below,
 * else above; when the bank is used up, start the round again. A seeded
 * random keeps it testable. Never the item just shown, and a different
 * reaction type from it while the bank holds more than one (interleaving).
 */
export function pickNext(items: readonly DrillItem[], ladder: Ladder, seen: ReadonlySet<string>, last: string | null, rand: () => number): DrillItem | null {
  if (items.length === 0) return null;
  // Levels to try, in order: the ladder's level, then lower ones from the nearest down, then higher ones.
  const order: Level[] = [ladder.level, ...([1, 2, 3] as Level[]).filter((l) => l < ladder.level).reverse(), ...([1, 2, 3] as Level[]).filter((l) => l > ladder.level)];
  // Interleave: a different reaction type from the one just shown, whenever the bank has one.
  const lastFamily = last === null ? null : (items.find((it) => it.id === last)?.family ?? null);
  const fresh = items.filter((it) => !seen.has(it.id) && it.id !== last);
  const other = (pool: readonly DrillItem[]) => pool.filter((it) => it.family !== lastFamily);
  // Four pools, strictest first: unseen and a different type, any unseen, any other type,
  // then anything except the problem just shown.
  for (const pool of [other(fresh), fresh, other(items.filter((it) => it.id !== last)), items.filter((it) => it.id !== last)]) {
    for (const level of order) {
      const at = pool.filter((it) => it.level === level);
      if (at.length > 0) return at[Math.floor(rand() * at.length)]!;
    }
  }
  return items[0]!;
}

/** A small seeded random (mulberry32), so a test can replay a run. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ------------------------------------------------------------------ */
/* Pick: four drawings                                                  */
/* ------------------------------------------------------------------ */

export interface DrillOption {
  readonly key: string;
  readonly mol: DrillMol;
  /** null for the answer. */
  readonly why: DistractorWhy | null;
  readonly from: string | null;
}

/** The answer (the first accepted product) and the three wrong choices, shuffled by the item id so a replay shows the same order. */
export function optionsFor(item: DrillItem): readonly DrillOption[] {
  const all: DrillOption[] = [{ key: item.products[0]!.id, mol: item.products[0]!, why: null, from: null }, ...item.distractors.map((d) => ({ key: d.species.id, mol: d.species, why: d.why, from: d.from }))];
  // Turn the item id into a number and seed the shuffle with it. Same item, same order.
  let h = 0;
  for (const c of item.id) h = (Math.imul(h, 31) + c.charCodeAt(0)) | 0;
  const rand = seeded(h);
  for (let i = all.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [all[i], all[j]] = [all[j]!, all[i]!];
  }
  return all;
}

/** The possible results of an answer. The same list the sandbox grader uses. */
export type Verdict = DrawVerdict;

/**
 * Grade a picked drawing by its id. No chemistry runs here: the data file already says why
 * each wrong choice is wrong.
 */
export function gradePick(item: DrillItem, key: string): Verdict {
  if (item.products.some((p) => p.id === key)) return "right";
  const d = item.distractors.find((x) => x.species.id === key);
  if (d?.why === "minor") return "minor";
  if (d?.why === "otherStereo") return item.products.some((p) => p.mirrorInchi === d.species.inchi) ? "mirror" : "otherStereo";
  return "wrong";
}

/** A drawing, graded by the sandbox's own rules on this item's products. */
export function gradeDraw(item: DrillItem, inchi: string): Verdict {
  return gradeInchi(inchi, {
    products: item.products,
    minor: item.minor,
    needsHand: item.stereo === "single" || item.stereo === "meso" || (item.stereo === "racemic" && item.products.some((p) => p.hands.length > 1)),
    anyStereo: false,
  });
}

/* ------------------------------------------------------------------ */
/* Words (TEXT-RULES: short, names the move, no verdict word first)     */
/* ------------------------------------------------------------------ */

/** Why a wrong pick is wrong: what the student picked, then where to look. */
export function whyWrong(item: DrillItem, why: DistractorWhy | null, from: string | null): string {
  switch (why) {
    case "minor":
      return "That one forms too, but less of it. Look for the product with the more stable result.";
    case "otherRegio":
      return regioHint(item);
    case "otherStereo":
      return stereoHint(item);
    case "overReaction":
      return from === null ? "That's what forms if the reaction keeps going. These conditions stop one step sooner." : `That's what ${from} gives. These conditions stop one step sooner.`;
    case "stopsEarly":
      return from === null ? "That's a stop on the way. These conditions take it one step further." : `That's what ${from} gives. These conditions take it one step further.`;
    case "otherFamily":
      return from === null ? "That's a different reaction. Read the reagents over the arrow again." : `That's what ${from} gives. Read the reagents over the arrow again.`;
    case "noChange":
      return "That's a starting material. Under these conditions it reacts.";
    default:
      return "Look again at which bonds break and form.";
  }
}

// The hint for a product at the wrong position, worded per reaction type.
function regioHint(item: DrillItem): string {
  const f = item.family;
  if (f === "eas-bromination" || f === "nitration" || f === "friedel-crafts-acylation") return "Right reaction, other ring position. The group already on the ring picks the spot: check if it directs ortho/para or meta.";
  if (f === "sandbox:hx" || f === "sandbox:hydration") return "Right atoms, other end of the C=C. The new group goes to the carbon with more carbons on it.";
  if (f === "epoxide-opening-base") return "That's where acid would open it. Methoxide hits the less crowded carbon.";
  if (f === "ether-cleavage") return "Other C–O bond. Br⁻ breaks the bond at a 3° carbon or a methyl. It never breaks a ring C–O.";
  if (f === "michael-addition") return "That's addition to the carbonyl. The enolate adds to the far end of the C=C instead.";
  return "Right reaction, other site. Check which atom the reagent attacks.";
}

// The hint for a product with the wrong 3-D arrangement, worded per reaction type.
function stereoHint(item: DrillItem): string {
  const f = item.family;
  if (f === "alcohol-pbr3" || f === "sandbox:sn2") return "Right atoms, wrong hand. The attack comes from the back, so the carbon turns inside out.";
  if (f === "epoxidation-mcpba") return "Right atoms, wrong 3-D. Groups cis on the alkene stay cis on the epoxide.";
  if (f === "epoxide-opening-base") return "Right atoms, wrong 3-D. The back-side attack puts OH and OCH₃ on opposite faces.";
  if (f === "sandbox:x2") return "Right atoms, wrong 3-D. Br₂ adds anti, so the two Br sit on opposite faces.";
  if (f === "diels-alder") return "Right atoms, wrong 3-D. Groups cis on the dienophile stay cis on the ring.";
  return "Right atoms, but check the wedges.";
}

/** The line under a right answer: what made it right. */
export function rightLine(item: DrillItem): string {
  return item.how;
}

/** The stereo line, from the data's own kind. */
export function stereoLine(item: DrillItem): string | null {
  switch (item.stereo) {
    case "racemic":
      return "A new stereocenter forms, and both hands form 50:50. Either drawing counts.";
    case "meso":
      return "This product is meso: it is its own mirror image.";
    case "single":
      return "One hand forms. The wedges matter here.";
    default:
      return item.products.length > 1 ? "Ortho and para both form. Para is drawn, and either counts." : null;
  }
}

/** The headline shown for each result. */
export const VERDICT_WORDS: Readonly<Record<Verdict, string>> = {
  right: "That's the product.",
  rightFlat: "Right atoms. Now show the stereo with a wedge or a dash.",
  mirror: "Right atoms, wrong hand.",
  otherStereo: "Right atoms, wrong 3-D.",
  minor: "That one forms too, but it's the minor product.",
  wrong: "Not this one.",
};

/** The title after a sketch the student marked. */
export const SELF_WORDS = { right: "Got it.", wrong: "Not yet. Compare the two again." } as const;

/* ------------------------------------------------------------------ */
/* The bank: which reaction types are on, per unit, per device          */
/* ------------------------------------------------------------------ */

// The localStorage key for one unit's bank.
const BANK_KEY = (unit: string) => `blueberry_drill_bank_v1:${unit}`;

/** The families switched OFF (so a new family arrives switched on). Null storage or bad data reads as all on. */
export function readBankOff(unit: string): ReadonlySet<string> {
  try {
    const raw = window.localStorage.getItem(BANK_KEY(unit));
    if (raw === null) return new Set();
    const list: unknown = JSON.parse(raw);
    return new Set(Array.isArray(list) ? list.filter((x): x is string => typeof x === "string") : []);
  } catch {
    return new Set();
  }
}

/** Save the switched-off reaction types for a unit. */
export function writeBankOff(unit: string, off: ReadonlySet<string>): void {
  try {
    window.localStorage.setItem(BANK_KEY(unit), JSON.stringify([...off]));
  } catch {
    /* private mode: the bank resets next visit, nothing else breaks */
  }
}

/** The items the bank allows. An empty bank allows nothing; the screen says so. */
export function inBank(unit: DrillUnit, off: ReadonlySet<string>): readonly DrillItem[] {
  return unit.items.filter((it) => !off.has(it.family));
}

/* ------------------------------------------------------------------ */
/* The running tally                                                    */
/* ------------------------------------------------------------------ */

/**
 * The run's score: tried, right, the current streak and the best streak. Kept in memory
 * only, so a reload starts over.
 */
export interface Tally {
  readonly tried: number;
  readonly right: number;
  readonly streak: number;
  readonly best: number;
}

export const EMPTY_TALLY: Tally = { tried: 0, right: 0, streak: 0, best: 0 };

/** First answer per item counts; a "right atoms, now the wedges" drawing is not yet right. */
export function tallyAfter(t: Tally, right: boolean): Tally {
  const streak = right ? t.streak + 1 : 0;
  return { tried: t.tried + 1, right: t.right + (right ? 1 : 0), streak, best: Math.max(t.best, streak) };
}

/** The tally and the ladder together, so one answer updates both at once. */
export interface Score {
  readonly tally: Tally;
  readonly ladder: Ladder;
}

/** One answer, however it was given (a pick, the board, or a sketch marked by the student), applied to the run. "Show me" is never right. */
export function scoreAnswer(s: Score, verdict: Verdict, gaveUp: boolean, top: Level): Score {
  const right = verdict === "right" && !gaveUp;
  return { tally: tallyAfter(s.tally, right), ladder: climb(s.ladder, right, top) };
}

/* ------------------------------------------------------------------ */
/* How the student answers: Pick, Draw it (pen), or the drawing board   */
/* ------------------------------------------------------------------ */

/** The three ways to answer. */
export type AnswerMode = "pick" | "pen" | "board";
const MODE_KEY = "blueberry_drill_mode_v1";
const MODES: readonly AnswerMode[] = ["pick", "pen", "board"];

/** The last way the student chose to answer, on this device. Pick when unset or unreadable. */
export function readMode(): AnswerMode {
  try {
    const raw = window.localStorage.getItem(MODE_KEY);
    return MODES.includes(raw as AnswerMode) ? (raw as AnswerMode) : "pick";
  } catch {
    return "pick";
  }
}

/** Remember the way the student chose to answer. */
export function writeMode(mode: AnswerMode): void {
  try {
    window.localStorage.setItem(MODE_KEY, mode);
  } catch {
    /* private mode: the choice resets next visit */
  }
}

/**
 * A sketch is not graded by the app: the student sees the real product beside
 * it and marks it. "Got it" counts as a right answer and "Not yet" as a wrong
 * one, in the tally, the level and the misses alike.
 */
export function selfVerdict(gotIt: boolean): Verdict {
  return gotIt ? "right" : "wrong";
}

/* ------------------------------------------------------------------ */
/* The bank's list: misses per reaction type, and the sort orders       */
/* ------------------------------------------------------------------ */

/** Misses per reaction type id, for the "Most missed" sort. */
export type Missed = Readonly<Record<string, number>>;
const MISSED_KEY = (unit: string) => `blueberry_drill_missed_v1:${unit}`;

/** Read a unit's miss counts. Missing or broken data reads as no misses. */
export function readMissed(unit: string): Missed {
  try {
    const raw = window.localStorage.getItem(MISSED_KEY(unit));
    if (raw === null) return {};
    const obj: unknown = JSON.parse(raw);
    if (obj === null || typeof obj !== "object" || Array.isArray(obj)) return {};
    const out: Record<string, number> = {};
    for (const [k, v] of Object.entries(obj)) if (typeof v === "number" && v > 0) out[k] = Math.floor(v);
    return out;
  } catch {
    return {};
  }
}

/** Save a unit's miss counts. */
export function writeMissed(unit: string, missed: Missed): void {
  try {
    window.localStorage.setItem(MISSED_KEY(unit), JSON.stringify(missed));
  } catch {
    /* private mode: misses reset next visit */
  }
}

/** A miss (or "Show me") adds one to the reaction type; a right answer leaves the count alone. */
export function missedAfter(missed: Missed, family: string, right: boolean): Missed {
  return right ? missed : { ...missed, [family]: (missed[family] ?? 0) + 1 };
}

/** The four orders the bank list can be shown in. */
export type BankSort = "course" | "az" | "missed" | "size";
export const BANK_SORTS: readonly { readonly id: BankSort; readonly label: string }[] = [
  { id: "course", label: "Course order" },
  { id: "az", label: "A to Z" },
  { id: "missed", label: "Most missed" },
  { id: "size", label: "Most problems" },
];
const SORT_KEY = "blueberry_drill_bank_sort_v1";

/** The sort order last chosen on this device. Course order when unset. */
export function readSort(): BankSort {
  try {
    const raw = window.localStorage.getItem(SORT_KEY);
    return BANK_SORTS.some((s) => s.id === raw) ? (raw as BankSort) : "course";
  } catch {
    return "course";
  }
}

/** Remember the sort order. */
export function writeSort(sort: BankSort): void {
  try {
    window.localStorage.setItem(SORT_KEY, sort);
  } catch {
    /* private mode */
  }
}

/** The bank's rows in the chosen order. Ties keep course order, so the list never shuffles between renders. */
export function sortFamilies(families: readonly DrillFamily[], sort: BankSort, missed: Missed = {}): readonly DrillFamily[] {
  const rank = new Map(families.map((f, i) => [f.id, i]));
  const course = (a: DrillFamily, b: DrillFamily) => rank.get(a.id)! - rank.get(b.id)!;
  const list = [...families];
  switch (sort) {
    case "az":
      return list.sort((a, b) => a.name.localeCompare(b.name, "en", { sensitivity: "base" }) || course(a, b));
    case "missed":
      return list.sort((a, b) => (missed[b.id] ?? 0) - (missed[a.id] ?? 0) || course(a, b));
    case "size":
      return list.sort((a, b) => b.count - a.count || course(a, b));
    default:
      return list;
  }
}
