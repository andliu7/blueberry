/**
 * THE ORGO I DRAFT (documentation/designs/orgo1-draft.md): it stays apart from Orgo II, every question it
 * plays is real and answerable, and a production build cannot hold it.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { transformSync } from "esbuild";
import { describe, expect, it } from "vitest";

import { mcqAuthoringViolations } from "../beats/mcq/authoring";
import { mcqOptionCards } from "../beats/mcq/moleculeCards";
import { mcqVisualFor } from "../beats/mcq/mcqFigures";
import { atomChoices } from "../beats/mcq/atomPick";
import { sortFiguresFor } from "../beats/sortFigures";
import { PATHWAY_UNITS } from "../demo/pathwayMap";
import { o1Allowed, o1Open } from "../orgo1/gate";
import { existingQuestion, lessonQuestions, unitStops } from "../orgo1/lessons";
import { O1_UNITS } from "../orgo1/map.generated";
import { O1_POOLS } from "../orgo1/pools.generated";
import { O1_REUSE } from "../orgo1/reuse";
import type { PoolEntry } from "../content/u1/types";

const SRC = fileURLToPath(new URL("../..", import.meta.url));
const FOLDER = join(SRC, "game", "orgo1");
const read = (path: string) => readFileSync(path, "utf8");
const filesUnder = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? filesUnder(path) : [path];
  });
const posix = (path: string) => relative(SRC, path).split(sep).join("/");

const lessons = O1_UNITS.flatMap((unit) => unit.sections.flatMap((section) => section.lessons));
const stops = O1_UNITS.flatMap(unitStops);
const fresh: readonly (readonly [string, PoolEntry])[] = Object.entries(O1_POOLS).flatMap(([node, entries]) => entries.map((entry) => [node, entry] as const));

describe("the map", () => {
  it("holds the outline's 12 units, 126 lessons and 30 checkpoints, in order", () => {
    expect(O1_UNITS.map((unit) => unit.letter).join("")).toBe("ABCDEFGHIJKL");
    expect(lessons).toHaveLength(126);
    expect(stops.filter((stop) => stop.kind === "check")).toHaveLength(30);
    const outline = read(join(SRC, "..", "documentation", "COURSE-OUTLINE-ORGO1.md"));
    const at = lessons.map((lesson) => outline.indexOf("`" + lesson.id + "`"));
    expect(at.every((n) => n > 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
  });

  it("shares no id with Orgo II", () => {
    const ids = stops.map((stop) => stop.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.every((id) => id.startsWith("o1-"))).toBe(true);
    expect(PATHWAY_UNITS.flatMap((unit) => unit.nodes).filter((node) => node.id.startsWith("o1"))).toEqual([]);
    expect(fresh.every(([, entry]) => entry.id.startsWith("o1q-") && existingQuestion(entry.id) === null)).toBe(true);
  });
});

describe("the questions", () => {
  it("reuses only questions that exist, in lessons that exist", () => {
    const ids = new Set(lessons.map((lesson) => lesson.id));
    for (const [lesson, questions] of Object.entries(O1_REUSE)) {
      expect(ids.has(lesson), lesson).toBe(true);
      expect(new Set(questions).size, lesson).toBe(questions.length);
      for (const id of questions) {
        expect(existingQuestion(id), `${lesson} ${id}`).not.toBeNull();
        // "from Unit 1" would send an Orgo I student to an Orgo II unit.
        expect(JSON.stringify(existingQuestion(id)?.entry.item), `${lesson} ${id}`).not.toMatch(/\bUnit \d/);
      }
    }
    for (const node of Object.keys(O1_POOLS)) expect(ids.has(node), node).toBe(true);
  });

  it("leaves no gap in Units B, C and G", () => {
    for (const unit of O1_UNITS.filter((one) => "BCG".includes(one.letter))) {
      const empty = unitStops(unit).filter((stop) => stop.questions.length === 0 && !stop.optional);
      expect(empty.map((stop) => stop.id), unit.letter).toEqual([]);
    }
  });

  it("gives every new question one right answer, a reason per answer and a source, and passes the authoring rules", () => {
    expect(new Set(fresh.map(([, entry]) => entry.id)).size).toBe(fresh.length);
    for (const [node, entry] of fresh) {
      expect(entry.placeholder, entry.id).toBe(true);
      expect(entry.provenance.length, entry.id).toBeGreaterThan(10);
      expect(entry.provenance, entry.id).not.toMatch(/openstax/i);
      if (entry.item.kind === "mcq") {
        const beat = entry.item.beat;
        expect(beat.node, entry.id).toBe(node);
        expect(mcqAuthoringViolations([beat]), entry.id).toEqual([]);
        expect(beat.options.filter((option) => option.id === beat.correctOptionId), entry.id).toHaveLength(1);
        expect(beat.prompt.length, entry.id).toBeLessThanOrEqual(90);
      } else expect(entry.item.kind, entry.id).toBe("sort");
      expect(JSON.stringify(entry.item), entry.id).not.toMatch(/\u2014|lock in/i);
    }
  });

  it("draws every new question", () => {
    for (const [, entry] of fresh) {
      if (entry.item.kind !== "mcq") {
        expect(sortFiguresFor(entry.id), entry.id).toBeDefined();
        continue;
      }
      const beat = entry.item.beat;
      const visual = mcqVisualFor(beat.id);
      const cards = mcqOptionCards(beat.id, beat.options.map((option) => option.id));
      expect(visual !== null || cards !== null, entry.id).toBe(true);
      if (visual?.kind === "structure" && visual.atoms !== undefined) expect(atomChoices(beat, visual)?.length, entry.id).toBe(beat.options.length);
    }
  });

  it("does not put the right answer first or on one side every time", () => {
    const mcqs = fresh.flatMap(([, entry]) => (entry.item.kind === "mcq" ? [entry.item.beat] : []));
    const first = mcqs.filter((beat) => beat.options[0]?.id === beat.correctOptionId).length;
    expect(first).toBeGreaterThan(0);
    expect(first).toBeLessThan(mcqs.length * 0.6);
  });
});

describe("the live site cannot show it", () => {
  it("is loaded only by gate.ts, only on lines that also name DEV", () => {
    const outside = filesUnder(SRC).filter((path) => /\.tsx?$/.test(path) && !/\.test\.tsx?$/.test(path) && !path.startsWith(FOLDER + sep));
    const doors = new Set<string>();
    for (const path of outside) {
      for (const line of read(path).split(/\r?\n/)) {
        if (!/(from |import\()"[^"]*orgo1\//.test(line)) continue;
        doors.add(posix(path));
        expect(line, posix(path)).toMatch(/orgo1\/gate["']/);
      }
    }
    expect([...doors].sort()).toEqual(["game/App.tsx", "game/app/Shell.tsx", "game/app/ui/CourseChip.tsx", "game/tabs/courses/CoursesTab.tsx"]);
    const gate = read(join(FOLDER, "gate.ts")).split(/\r?\n/).filter((line) => /import\("|from "\.\//.test(line));
    expect(gate).toHaveLength(2);
    for (const line of gate) expect(line).toContain("import.meta.env.DEV ?");
  });

  it("compiles to nothing in a production build", () => {
    const built = transformSync(read(join(FOLDER, "gate.ts")), { loader: "ts", define: { "import.meta.env.DEV": "false" }, minify: true }).code;
    expect(built).not.toMatch(/Orgo1Path"|Orgo1Run"|import\(|Draft|blueberry\.o1draft|o1-/);
  });

  it("is shut wherever the page is not on localhost", () => {
    // This suite runs without a browser window, so there is no localhost address.
    expect(o1Allowed()).toBe(false);
    expect(o1Open()).toBe(false);
  });

  it("is on the finished build's own check list", () => {
    const check = read(join(SRC, "..", "scripts", "check-paywall-preview-absent.mjs"));
    for (const mark of ["Draft, not checked by a chemist", "blueberry.o1draft", "o1q-", "orgo1"]) expect(check).toContain(mark);
  });
});

describe("progress stays apart", () => {
  it("never writes the student's course, journal, coins or mistakes", () => {
    for (const path of filesUnder(FOLDER)) {
      expect(read(path), posix(path)).not.toMatch(/app\/progress"|clearNode|setCourse|startNode|earnChest|saveLessonMistakes/);
    }
  });
});

it("prints the counts", () => {
  const rows = O1_UNITS.map((unit) => {
    const all = unitStops(unit);
    const own = all.filter((stop) => stop.kind === "lesson");
    const questions = own.flatMap((stop) => lessonQuestions(stop.id));
    const made = questions.filter((q) => q.entry.id.startsWith("o1q-")).length;
    const checks = all.filter((stop) => stop.kind === "check");
    return `${unit.letter}: lessons ${own.length}, play ${own.filter((s) => s.questions.length > 0).length}, reused ${questions.length - made}, new ${made}, checks ${checks.filter((s) => s.questions.length > 0).length}/${checks.length}`;
  });
  console.log(rows.join("\n"));
  expect(rows).toHaveLength(12);
});
