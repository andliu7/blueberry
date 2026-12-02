/**
 * Maps a syllabus's topics onto Blueberry's units, sections and lessons
 * (STATUS C1), and turns the matched lines into a SyllabusPlan.
 *
 * DETERMINISTIC, with a confidence per match:
 *   1.0   the topic is an alias (syllabusAliases.ts) or a map title, exactly
 *   0.8+  an alias sits inside the topic ("Hückel's rule and annulenes")
 *   0.45 to 0.85  the topic's words overlap a unit or lesson title, scaled
 *         by how much of the topic and of the title they cover
 *   capped at 0.45 when a rival scores within 0.1: a lookalike, so flagged.
 *         A rival is another unit, or another lesson of the same unit when
 *         the best is a lesson ("Hofmann": rearrangement or elimination)
 * Buckets: high >= 0.8, medium >= 0.5, low below, none with no candidate.
 * Low and none are FLAGGED: the screen asks the student to pick a unit or
 * mark the line not covered.
 * Exact means the same words in any order ("Acidity of phenol" is "Phenol
 * acidity"), after spelling variants and one-letter typos are evened out.
 *
 * The book (syllabusChapters.ts, read from the paste or passed in): a line's
 * chapter numbers break a near tie toward the chapter's unit, and a line
 * with chapter numbers and no topic words ("Ch 18") maps through the
 * chapter table, medium. Topic words always win over the chapter when they
 * clearly disagree. With an unknown book, a chapter-only line is flagged.
 *
 * Lazy: only the syllabus screen imports this.
 */
import { PATHWAY_UNITS, unitName, type PathwayNode } from "../demo/pathwayMap";
import { unitSections } from "../tabs/pathway/testOuts";
import { ALSO_TAUGHT, SPELLING_VARIANTS, SYLLABUS_ALIASES } from "./syllabusAliases";
import { chapterEntry, chapterUnits, detectBook, type BookId } from "./syllabusChapters";
import type { SyllabusLine } from "./syllabusParse";
import { branchSection, type SyllabusExam, type SyllabusPlan, type SyllabusWeek } from "./syllabusPlan";

export interface Candidate {
  readonly unitId: string;
  /** The lesson it names, or null for a whole unit. */
  readonly nodeId: string | null;
  /** The section the lesson sits in, or null for a whole unit. */
  readonly section: number | null;
  readonly confidence: number;
  /** True for an alias or a title hit exactly, or the student's own pick: what may mark a side quest covered. */
  readonly explicit: boolean;
}

export type Bucket = "high" | "medium" | "low" | "none";

export interface TopicMatch {
  readonly topic: string;
  readonly best: Candidate | null;
  /** Every candidate, best first, at most five. */
  readonly candidates: readonly Candidate[];
  readonly bucket: Bucket;
  /** The student's own answer to a flag: a candidate, or "not-covered". Absent until they pick. */
  readonly chosen?: Candidate | "not-covered";
}

export interface MatchedLine {
  readonly line: SyllabusLine;
  readonly matches: readonly TopicMatch[];
}

/* ------------------------------------------------------------------ */
/* Words                                                               */
/* ------------------------------------------------------------------ */

const STOP = new Set([
  "of", "the", "and", "to", "a", "an", "in", "on", "with", "for", "by", "vs", "versus", "via", "from", "as", "its", "their",
  "reaction", "intro", "introduction", "part", "i", "ii", "iii", "review", "chemistry", "cont", "continued", "more", "course",
  "basic", "basics", "overview", "concept", "chapter", "unit", "topic", "organic", "lecture", "selected",
]);

function singular(word: string): string {
  // "syntheses" is "synthesis", "analyses" is "analysis".
  if (/(?:th|ly)eses$/.test(word) || /yses$/.test(word)) return `${word.slice(0, -2)}is`;
  return word.length > 3 && word.endsWith("s") && !/(?:ss|us|is)$/.test(word) ? word.slice(0, -1) : word;
}

/** A phrase as compared words: lower case, accents off, "'s" off, plurals off, filler words off, Greek letters and spelling variants made one. */
export function wordsOf(text: string): string[] {
  return text
    .replace(/α/g, " alpha ")
    .replace(/β/g, " beta ")
    .replace(/γ/g, " gamma ")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/['’]s\b/g, "")
    .split(/[^a-z0-9]+/)
    .filter((word) => word !== "" && !STOP.has(word))
    .map(singular)
    .map((word) => SPELLING_VARIANTS[word] ?? word);
}

/** One edit apart: a letter added, dropped, changed, or two neighbours swapped. */
function oneEdit(a: string, b: string): boolean {
  if (a === b || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i += 1;
  if (a.length === b.length) {
    if (a.slice(i + 1) === b.slice(i + 1)) return true;
    return a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2);
  }
  return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
}

/**
 * A long word the map and aliases never use, read as the one known word a
 * single typo away with the same first letter ("Diekmann" for "Dieckmann",
 * "Sandmayer" for "Sandmeyer"). Short words, and words with two such
 * neighbours, are left alone. A variant that is itself a known word
 * ("Hoffmann", from Woodward–Hoffmann) needs SPELLING_VARIANTS instead.
 */
function corrected(words: readonly string[]): string[] {
  const vocab = built().vocab;
  return words.map((word) => {
    if (word.length < 7 || vocab.has(word) || /\d/.test(word)) return word;
    const near = [...vocab].filter((known) => known[0] === word[0] && known.length >= 6 && oneEdit(word, known));
    return near.length === 1 ? near[0]! : word;
  });
}

interface Entry {
  readonly words: readonly string[];
  readonly target: string;
  readonly kind: "alias" | "title";
  /** From ALSO_TAUGHT: another unit that teaches the name, picked only by the line's chapter. */
  readonly secondary: boolean;
  /** The words sorted: equal keys are an exact match in any order. */
  readonly key: string;
}

let index: { entries: Entry[]; nodes: Map<string, { unitId: string; node: PathwayNode }>; vocab: Set<string> } | null = null;

const keyOf = (words: readonly string[]): string => [...words].sort().join(" ");

function built() {
  if (index !== null) return index;
  const nodes = new Map<string, { unitId: string; node: PathwayNode }>();
  const entries: Entry[] = [];
  const add = (words: string[], target: string, kind: Entry["kind"], secondary = false) => entries.push({ words, target, kind, secondary, key: keyOf(words) });
  for (const unit of PATHWAY_UNITS) {
    add(wordsOf(unitName(unit.title)), unit.id, "title");
    for (const node of unit.nodes) {
      nodes.set(node.id, { unitId: unit.id, node });
      // "9b · Aldol addition" is matched as "Aldol addition".
      add(wordsOf(node.title.replace(/^\d+[a-z]?\s*·\s*/, "")), node.id, "title");
    }
  }
  for (const [phrase, target] of Object.entries(SYLLABUS_ALIASES)) add(wordsOf(phrase), target, "alias");
  for (const [phrase, targets] of Object.entries(ALSO_TAUGHT)) for (const target of targets) add(wordsOf(phrase), target, "alias", true);
  const kept = entries.filter((entry) => entry.words.length > 0);
  index = { entries: kept, nodes, vocab: new Set(kept.flatMap((entry) => entry.words)) };
  return index;
}

/** The unit a target id names, or null for an id that is not on the map. */
export function unitOfTarget(target: string): string | null {
  if (PATHWAY_UNITS.some((unit) => unit.id === target)) return target;
  return built().nodes.get(target)?.unitId ?? null;
}

/** The section a lesson sits in, by the map's own section cut. */
export function sectionOfNode(unitId: string, nodeId: string): number | null {
  const unit = PATHWAY_UNITS.find((entry) => entry.id === unitId);
  if (unit === undefined) return null;
  const node = unit.nodes.find((entry) => entry.id === nodeId);
  if (node === undefined) return null;
  if (node.kind === "branch") return branchSection(unit, node);
  return unitSections(unit).find((section) => section.lights.includes(nodeId))?.number ?? null;
}

function candidateFor(target: string, confidence: number, explicit: boolean): Candidate | null {
  const unitId = unitOfTarget(target);
  if (unitId === null) return null;
  const nodeId = target === unitId ? null : target;
  return { unitId, nodeId, section: nodeId === null ? null : sectionOfNode(unitId, nodeId), confidence, explicit };
}

/** A whole unit as a candidate, for the student's own pick. */
export function unitCandidate(unitId: string): Candidate {
  return { unitId, nodeId: null, section: null, confidence: 1, explicit: true };
}

/** Words that make the phrase before them a condition, not a topic: "Acid-Base Catalyzed Formation of Acetals" is about acetals. */
const CONDITION = new Set(["catalyzed", "catalysed", "promoted", "mediated"]);

function contains(haystack: readonly string[], needle: readonly string[]): boolean {
  for (let at = 0; at + needle.length <= haystack.length; at += 1) {
    if (CONDITION.has(haystack[at + needle.length] ?? "")) continue;
    if (needle.every((word, i) => haystack[at + i] === word)) return true;
  }
  return false;
}

export function bucketOf(confidence: number | null): Bucket {
  if (confidence === null) return "none";
  return confidence >= 0.8 ? "high" : confidence >= 0.5 ? "medium" : "low";
}

interface Score {
  confidence: number;
  explicit: boolean;
  /** How the words named it: the whole phrase, an alias inside it, or a title overlap. */
  level: "exact" | "alias" | "title";
  secondary: boolean;
}

/**
 * Matches one topic phrase. See the header for the scores.
 *
 * `prefer` is the units the line's chapters name in its book. When the topic's
 * words NAME lessons in more than one unit, the chapter picks among those
 * units: "Enamines" is enamine formation (Unit 7) in an aldehydes chapter and
 * Stork alkylation (Unit 9) in an alpha-substitution chapter. Naming means
 * the whole phrase is an alias or title, or, when none is, an alias sits
 * inside it; a loose title overlap never counts. Words that name one unit
 * win outright, whatever the chapter says (EAS filed under Ch 15 is Unit 3).
 * Failing that, a chapter still settles a near tie between lookalikes. A tie
 * between two lessons of the chosen unit settles on the whole unit.
 */
export function matchTopic(topic: string, prefer: readonly string[] = []): TopicMatch {
  const words = corrected(wordsOf(topic));
  const scores = new Map<string, Score>();
  const offer = (target: string, score: Score) => {
    const was = scores.get(target);
    if (was === undefined || score.confidence > was.confidence || (score.confidence === was.confidence && was.secondary && !score.secondary)) scores.set(target, score);
  };
  if (words.length > 0) {
    const key = keyOf(words);
    for (const entry of built().entries) {
      if (entry.key === key) offer(entry.target, { confidence: 1, explicit: true, level: "exact", secondary: entry.secondary });
      else if (entry.kind === "alias" && contains(words, entry.words)) offer(entry.target, { confidence: 0.8 + 0.15 * (entry.words.length / words.length), explicit: false, level: "alias", secondary: entry.secondary });
      else if (entry.kind === "title") {
        const overlap = words.filter((word) => word.length >= 3 && entry.words.includes(word)).length;
        if (overlap > 0) offer(entry.target, { confidence: 0.45 + 0.4 * (overlap / words.length) * Math.sqrt(overlap / entry.words.length), explicit: false, level: "title", secondary: false });
      }
    }
  }
  const scored = [...scores.entries()]
    .flatMap(([target, score]) => {
      const candidate = candidateFor(target, Math.round(score.confidence * 100) / 100, score.explicit);
      return candidate === null ? [] : [{ candidate, score }];
    })
    // Best first; on a tie the unit's own name for it beats another unit's, a lesson beats its whole unit, then map order.
    .sort((a, b) => b.candidate.confidence - a.candidate.confidence || Number(a.score.secondary) - Number(b.score.secondary) || (a.candidate.nodeId === null ? 1 : 0) - (b.candidate.nodeId === null ? 1 : 0));
  let candidates = scored.map((entry) => entry.candidate);
  const secondary = new Set(scored.filter((entry) => entry.score.secondary).map((entry) => entry.candidate));

  // A lookalike: two units, or two lessons of one unit, score the same, so neither is trusted.
  // A lesson and its own whole unit are not rivals: either way the unit is right.
  const rivals = (best: Candidate, pool: readonly Candidate[]) =>
    pool.filter((candidate) => candidate !== best && !secondary.has(candidate) && best.confidence - candidate.confidence < 0.1 && (candidate.unitId !== best.unitId || (best.nodeId !== null && candidate.nodeId !== null && candidate.nodeId !== best.nodeId)));
  /** The chapter's choice, made first in the list: two lessons of its unit tied become the unit, two of its units tied stay a lookalike. */
  const choose = (pick: Candidate, among: readonly Candidate[]): Candidate[] => {
    const rest = candidates.filter((candidate) => candidate !== pick);
    const left = among.filter((candidate) => candidate !== pick && pick.confidence - candidate.confidence < 0.1 && (candidate.unitId !== pick.unitId || (pick.nodeId !== null && candidate.nodeId !== null && candidate.nodeId !== pick.nodeId)));
    if (left.some((candidate) => candidate.unitId !== pick.unitId)) return [{ ...pick, confidence: Math.min(pick.confidence, 0.45) }, ...rest];
    if (left.length > 0) return [{ unitId: pick.unitId, nodeId: null, section: null, confidence: pick.confidence, explicit: false }, ...rest];
    return [pick, ...rest];
  };

  const top = candidates[0];
  const exact = scored.some((entry) => entry.score.level === "exact");
  // What the words name: exact hits if there are any, else aliases inside the phrase.
  const named = scored.filter((entry) => entry.score.level === (exact ? "exact" : "alias")).map((entry) => entry.candidate);
  const preferredNamed = named.filter((candidate) => prefer.includes(candidate.unitId));
  if (top !== undefined && preferredNamed.length > 0 && new Set(named.map((candidate) => candidate.unitId)).size > 1) {
    candidates = choose(preferredNamed[0]!, preferredNamed);
  } else if (top !== undefined && top.confidence < 1 && rivals(top, candidates).length > 0) {
    const preferred = candidates.filter((candidate) => prefer.includes(candidate.unitId) && top.confidence - candidate.confidence < 0.1);
    candidates = preferred.length > 0 ? choose(preferred[0]!, preferred) : [{ ...top, confidence: Math.min(top.confidence, 0.45) }, ...candidates.slice(1)];
  }
  candidates = candidates.slice(0, 5);
  const best = candidates[0] ?? null;
  return { topic, best, candidates, bucket: bucketOf(best?.confidence ?? null) };
}

export interface MatchOptions {
  /** The course's textbook. Omitted, it is read from the paste ("Textbook: McMurry"); "unknown" reads no chapters. */
  readonly book?: BookId;
}

/** A chapter-only line ("Ch 18") as one match per chapter: through the book's table, else flagged. */
function chapterMatches(line: SyllabusLine, book: BookId): TopicMatch[] {
  const entries = line.chapters.map((chapter) => ({ chapter, entry: chapterEntry(book, chapter) }));
  if (entries.every(({ entry }) => entry === null)) return [{ topic: `Ch ${line.chapters.join(", ")}`, best: null, candidates: [], bucket: "none" }];
  return entries.map(({ chapter, entry }): TopicMatch => {
    if (entry === null) return { topic: `Ch ${chapter}`, best: null, candidates: [], bucket: "none" };
    const candidates = entry.units.map((unitId): Candidate => ({ unitId, nodeId: null, section: null, confidence: 0.75, explicit: false }));
    return { topic: `Ch ${chapter}: ${entry.title}`, best: candidates[0]!, candidates, bucket: bucketOf(0.75) };
  });
}

/** Topic and exam lines, each topic matched. Skipped and holiday lines are dropped. */
export function matchLines(lines: readonly SyllabusLine[], options: MatchOptions = {}): MatchedLine[] {
  const book = options.book ?? detectBook(lines.map((line) => line.raw).join("\n"));
  return lines.flatMap((line): MatchedLine[] => {
    if (line.kind === "skip" || line.kind === "holiday") return [];
    const prefer = chapterUnits(book, line.chapters);
    const matches = line.topics.map((topic) => matchTopic(topic, prefer)).filter((match) => wordsOf(match.topic).length > 0);
    if (line.kind === "topic" && matches.length === 0 && line.chapters.length > 0) return [{ line, matches: chapterMatches(line, book) }];
    if (line.kind === "topic" && matches.length === 0) return [];
    return [{ line, matches }];
  });
}

/** The candidate a match counts as: the student's pick, else the best unless it is flagged. */
export function accepted(match: TopicMatch): Candidate | null {
  if (match.chosen === "not-covered") return null;
  if (match.chosen !== undefined) return match.chosen;
  return match.bucket === "high" || match.bucket === "medium" ? match.best : null;
}

/** True when the student still has to answer this match (exam lines never ask). */
export function isFlagged(row: MatchedLine, match: TopicMatch): boolean {
  return row.line.kind === "topic" && match.chosen === undefined && (match.bucket === "low" || match.bucket === "none");
}

/* ------------------------------------------------------------------ */
/* The plan                                                             */
/* ------------------------------------------------------------------ */

function dayNumber(date: string): number {
  return Math.round(Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10))) / 86_400_000);
}

/** Week numbers from dates, for a syllabus with dates and no week column: Monday to Sunday, from the first date's week. */
function weekFromDates(rows: readonly MatchedLine[]): (row: MatchedLine) => number | null {
  if (rows.some((row) => row.line.week !== null)) return (row) => row.line.week;
  const dated = rows.flatMap((row) => (row.line.date === null ? [] : [dayNumber(row.line.date)]));
  if (dated.length === 0) return () => null;
  const first = Math.min(...dated);
  // 1970-01-01 was a Thursday, so (day + 3) mod 7 is days since Monday.
  const monday = first - ((first + 3) % 7);
  return (row) => (row.line.date === null ? null : Math.floor((dayNumber(row.line.date) - monday) / 7) + 1);
}

/** The plan the matched lines describe. Pure: `now` stamps it. */
export function buildPlan(rows: readonly MatchedLine[], now: number = Date.now()): SyllabusPlan {
  const weekOf = weekFromDates(rows);
  const unitOrder: string[] = [];
  const sectionsSeen = new Map<string, number[]>();
  const weeks = new Map<number, { start: string | null; unitIds: string[] }>();
  const exams: SyllabusExam[] = [];
  const sideQuests = new Set<string>();
  let sinceExam: string[] = [];

  for (const row of rows) {
    const picks = row.matches.flatMap((match) => {
      const pick = accepted(match);
      return pick === null ? [] : [pick];
    });
    if (row.line.kind === "exam") {
      const named = picks.map((pick) => pick.unitId);
      exams.push({ date: row.line.date, title: row.line.title ?? "Exam", unitIds: [...new Set([...sinceExam, ...named])] });
      sinceExam = [];
      continue;
    }
    const week = weekOf(row);
    if (week !== null && !weeks.has(week)) weeks.set(week, { start: null, unitIds: [] });
    const entry = week === null ? null : weeks.get(week)!;
    if (entry !== null && row.line.date !== null && (entry.start === null || row.line.date < entry.start)) entry.start = row.line.date;
    for (const pick of picks) {
      if (!unitOrder.includes(pick.unitId)) unitOrder.push(pick.unitId);
      if (!sinceExam.includes(pick.unitId)) sinceExam.push(pick.unitId);
      if (entry !== null && !entry.unitIds.includes(pick.unitId)) entry.unitIds.push(pick.unitId);
      if (pick.section !== null) {
        const seen = sectionsSeen.get(pick.unitId) ?? [];
        if (!seen.includes(pick.section)) seen.push(pick.section);
        sectionsSeen.set(pick.unitId, seen);
      }
      if (pick.explicit && pick.nodeId !== null && built().nodes.get(pick.nodeId)?.node.kind === "branch") sideQuests.add(pick.nodeId);
    }
  }

  const sectionOrder: Record<string, number[]> = {};
  for (const unitId of unitOrder) {
    const unit = PATHWAY_UNITS.find((entry) => entry.id === unitId)!;
    const all = unitSections(unit).map((section) => section.number);
    const seen = (sectionsSeen.get(unitId) ?? []).filter((number) => all.includes(number));
    sectionOrder[unitId] = [...seen, ...all.filter((number) => !seen.includes(number))];
  }
  const weekList: SyllabusWeek[] = [...weeks.entries()].sort((a, b) => a[0] - b[0]).map(([week, entry]) => ({ week, start: entry.start, unitIds: entry.unitIds }));

  return { version: 1, updatedAt: now, weeks: weekList, unitOrder, sectionOrder, notCovered: [], sideQuests: [...sideQuests], exams };
}
