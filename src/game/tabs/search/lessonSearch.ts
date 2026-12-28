/**
 * Finding a reaction lesson by what a student types (design: documentation/designs/reaction-lessons.md, section 5).
 * Pure: no React, no storage.
 *
 * The three axes and their rules are the reaction table's own (packages/curriculum, reactions/search.ts), so a word
 * finds lessons the way it finds reactions:
 *   name     anywhere in the title, another name or a nickname
 *   reagent  the whole reagent, ignoring case, so "H2" never finds H2SO4
 *   class    from the start of a word, so "amine" never finds an enamine
 * One rule is added. A query of one or two letters matches whole words only, or "E1" would find the E1cB.
 *
 * Names are compared with the typography taken off: "Sₙ2" is "sn2", "Diels–Alder" is "diels alder", "α" is "alpha".
 */
import type { MatchAxis } from "@blueberry/curriculum";
import { hrefForPathNode, hrefForSandbox } from "../../app/routes";
import type { MechProgress } from "../../sandbox/mechanismProgress";
import { LESSON_SYNONYMS } from "./lessonSynonyms";

export interface LessonUnit {
  readonly id: string;
  /** "Unit 9". */
  readonly label: string;
  readonly title: string;
}

export interface LessonRow {
  /** The Path lesson's id, or "sandbox-..." for a reaction with no lesson of its own. */
  readonly id: string;
  readonly unit: string;
  readonly title: string;
  /** The Path lesson, or null when the row opens the sandbox. */
  readonly node: string | null;
  /** How many steps there are to watch, or null when there is nothing to watch yet. */
  readonly steps: number | null;
  /** Sandbox mechanisms behind this row: what "watched" and "drawn" are read from. */
  readonly mechs: readonly string[];
  /** The line under the title, or "". */
  readonly reagents: string;
  readonly names: readonly string[];
  readonly tokens: readonly string[];
  readonly classes: readonly string[];
  /** Reaction catalogue rows. */
  readonly catalogue: readonly string[];
  /** Whether lessonThumbs.generated.ts has its starting materials. A lesson with no reaction data yet has none. */
  readonly drawn: boolean;
}

export interface LessonMatch {
  readonly row: LessonRow;
  readonly matchedOn: readonly MatchAxis[];
  /** The words are in the title itself, so the row needs no label to say why it came up. */
  readonly byTitle: boolean;
}

const GREEK: Readonly<Record<string, string>> = { α: "alpha", β: "beta", γ: "gamma", σ: "sigma", π: "pi" };

/** Text ready to compare: lower case, plain letters and digits, one space between words. */
export function foldName(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[αβγσπ]/g, (c) => GREEK[c]!)
    .replace(/[\u0300-\u036f'’′″]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9+]+/g, " ")
    .trim();
}

/** A reagent ready to compare: "NaBH₄" and "nabh4" are one. */
function foldReagent(text: string): string {
  return text.normalize("NFKD").replace(/[′″]/g, "").replace(/−/g, "-").replace(/\s+/g, "").toLowerCase();
}

/** Where a query sits in a name: 3 the whole name, 2 the start of it, 1 anywhere, 0 nowhere. */
function nameRank(name: string, q: string): number {
  if (name === q) return 3;
  if (q.length <= 2) return ` ${name} `.includes(` ${q} `) ? 1 : 0;
  return name.startsWith(q) ? 2 : name.includes(q) ? 1 : 0;
}

interface Folded {
  readonly title: string;
  readonly names: readonly string[];
  readonly nicknames: readonly string[];
  readonly tokens: readonly string[];
  readonly classes: readonly string[];
}

const folded = new WeakMap<LessonRow, Folded>();

function foldRow(row: LessonRow): Folded {
  let f = folded.get(row);
  if (f === undefined) {
    f = {
      title: foldName(row.title),
      names: row.names.map(foldName),
      nicknames: LESSON_SYNONYMS.filter((s) => s.rows.some((id) => row.catalogue.includes(id))).flatMap((s) => s.words.map(foldName)),
      tokens: row.tokens.map(foldReagent),
      classes: row.classes.map(foldName),
    };
    folded.set(row, f);
  }
  return f;
}

/**
 * The lessons a query finds. Best first: a title, then another name or a nickname, then a reagent, then a class; Path
 * order inside each, which is the order `rows` comes in.
 */
export function searchLessons(rows: readonly LessonRow[], query: string): readonly LessonMatch[] {
  const q = foldName(query);
  const reagent = foldReagent(query);
  if (q === "" || reagent.length < 2) return [];
  const found: { readonly match: LessonMatch; readonly score: number }[] = [];
  for (const row of rows) {
    const f = foldRow(row);
    const title = nameRank(f.title, q);
    const other = Math.max(0, ...f.names.map((n) => nameRank(n, q)), ...f.nicknames.map((n) => nameRank(n, q)));
    const matchedOn: MatchAxis[] = [];
    if (title > 0 || other > 0) matchedOn.push("name");
    if (f.tokens.includes(reagent)) matchedOn.push("reagent");
    if (q.length > 2 && f.classes.some((c) => ` ${c}`.includes(` ${q}`))) matchedOn.push("class");
    if (matchedOn.length === 0) continue;
    // A lesson's first reagent is the one it is about: NaBH4 finds hydride reduction before an alkoxymercuration's second step.
    const byReagent = f.tokens[0] === reagent ? 4 : 3;
    const score = title > 0 ? 10 + title : other > 0 ? 5 + other : matchedOn[0] === "reagent" ? byReagent : 1;
    found.push({ match: { row, matchedOn, byTitle: title > 0 }, score });
  }
  return found.sort((a, b) => b.score - a.score).map((x) => x.match);
}

/** Letters to change, add, drop or swap with a neighbour to turn one word into the other, or `max` + 1 when it is more. */
export function editDistance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let before: number[] = [];
  let last = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i += 1) {
    const row = [i];
    for (let j = 1; j <= b.length; j += 1) {
      const same = a[i - 1] === b[j - 1] ? 0 : 1;
      let d = Math.min(last[j]! + 1, row[j - 1]! + 1, last[j - 1]! + same);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d = Math.min(d, before[j - 2]! + 1);
      row.push(d);
    }
    before = last;
    last = row;
  }
  return Math.min(last[b.length]!, max + 1);
}

/** Words too common in the titles to be what a student misspelled. */
const COMMON = new Set(["reaction", "reactions", "addition", "with", "from", "into", "under", "after"]);

/**
 * The nearest words we do have, for a query that found nothing: "micheal" gives "Michael". Offered as a tap and never
 * searched for the student, so two reagents one letter apart are never quietly swapped. Four letters or more, one slip
 * in a short word and two in a longer one.
 */
export function closestNames(rows: readonly LessonRow[], query: string, limit = 3): readonly string[] {
  const q = foldName(query);
  if (q.length < 4) return [];
  const max = q.length < 6 ? 1 : 2;
  const best = new Map<string, { readonly text: string; readonly d: number }>();
  const offer = (text: string) => {
    const f = foldName(text);
    if (f.length < 4 || COMMON.has(f)) return;
    const d = editDistance(q, f, max);
    const had = best.get(f);
    if (d <= max && (had === undefined || d < had.d)) best.set(f, { text, d });
  };
  const words = LESSON_SYNONYMS.flatMap((s) => s.words);
  for (const phrase of [...rows.flatMap((r) => [r.title, ...r.names]), ...words]) {
    offer(phrase);
    for (const word of phrase.split(/[\s,/()–]+/)) offer(word);
  }
  const ranked = [...best.entries()].sort(([, a], [, b]) => a.d - b.d);
  // "Grignards" beside "Grignard" is the same offer twice.
  return ranked.filter(([f]) => !(f.endsWith("s") && best.has(f.slice(0, -1)))).slice(0, limit).map(([, x]) => x.text);
}

/** The lesson on the Path with its sheet open, or the sandbox for a reaction with no lesson. */
export function hrefForRow(row: LessonRow): string {
  return row.node === null ? hrefForSandbox("mechanism", row.mechs[0] ?? null) : hrefForPathNode(row.node);
}

/** The same lesson with its reaction open in the player, or null when it has none. The sandbox has its own player on its screen. */
export function watchHrefForRow(row: LessonRow): string | null {
  return row.node === null || row.steps === null ? null : hrefForPathNode(row.node, { watch: true });
}

/** The rows of one unit, or of every unit, under their units. */
export function shelfGroups(rows: readonly LessonRow[], units: readonly LessonUnit[], only: string | null): readonly { readonly unit: LessonUnit; readonly rows: readonly LessonRow[] }[] {
  return units.filter((u) => only === null || u.id === only).map((unit) => ({ unit, rows: rows.filter((r) => r.unit === unit.id) }));
}

/** What the student has done with a reaction, best first, or null. */
export type RowMark = "Done" | "Arrows drawn" | "Watched" | null;

/** Pure, so a test reads it. Clearing the lesson counts most, then drawing every arrow, then watching. */
export function markFor(row: LessonRow, cleared: ReadonlySet<string>, mech: MechProgress): RowMark {
  if (row.node !== null && cleared.has(row.node)) return "Done";
  const status = row.mechs.map((id) => mech.byId[id]?.status);
  return status.includes("done") ? "Arrows drawn" : status.includes("watched") ? "Watched" : null;
}
