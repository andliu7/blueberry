/**
 * What follows onboarding, pinned (documentation/designs/onboarding-paywall-test.md,
 * 12.3 to 12.5): which lesson "Take me in" opens, what onboarding may send and
 * ask for, and where an ad may never be drawn.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { PATHWAY_UNITS } from "../demo/pathwayMap";
import { clearAtFor, partsFor } from "../beats/parts/plan";
import { firstLessonNode, playableLessons } from "../onboarding/firstLesson";
import { ALL_DRAFT_LINES, withoutMark } from "../onboarding/copy";

const GAME = fileURLToPath(new URL("..", import.meta.url));
const SRC = fileURLToPath(new URL("../..", import.meta.url));

function filesUnder(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? filesUnder(path) : [path];
  });
}
const sourceUnder = (dir: string) => filesUnder(dir).filter((path) => /\.tsx?$/.test(path));

describe("the first lesson after onboarding", () => {
  const lessons = playableLessons(PATHWAY_UNITS);
  const pick = (choice: "placement" | "beginning") =>
    firstLessonNode({ choice, units: PATHWAY_UNITS, journal: [], partsFor });

  it("is a real, playable lesson for both starts", () => {
    for (const choice of ["placement", "beginning"] as const) {
      const node = pick(choice);
      expect(node).not.toBeNull();
      expect(lessons.map((lesson) => lesson.id)).toContain(node!.id);
    }
  });

  it("is a simple lesson with parts for a new student, whichever start they pick", () => {
    // The first lesson carries the first impression, so it has to be one that
    // clears on the simple rule. The number is read from the parts table.
    for (const choice of ["placement", "beginning"] as const) {
      const parts = partsFor(pick(choice)!.id);
      expect(parts).not.toBeNull();
      expect(parts!.difficulty).toBe("simple");
      expect(clearAtFor(parts!)).toBeLessThan(3);
    }
  });

  it("starts at the first lesson of the course when the student asks for the beginning", () => {
    expect(pick("beginning")!.id).toBe(lessons[0]!.id);
  });

  it("never picks a lesson past the one the path marks as current", () => {
    // A lookup that calls nothing simple: the pick falls back to the first lesson.
    const none = firstLessonNode({ choice: "placement", units: PATHWAY_UNITS, journal: [], partsFor: () => null });
    expect(none!.id).toBe(lessons[0]!.id);
    // Every lesson simple: the pick is the current lesson itself, never a later one.
    const all = firstLessonNode({
      choice: "placement",
      units: PATHWAY_UNITS,
      journal: [],
      partsFor: (id) => ({ ...partsFor(lessons[0]!.id)!, difficulty: "simple" as const, ideas: [id] }),
    });
    expect(all!.id).toBe(lessons[0]!.id);
  });

  it("gives no lesson, and so the path, when the course has none", () => {
    expect(firstLessonNode({ choice: "placement", units: [], journal: [], partsFor })).toBeNull();
  });

  it("is where Onboarding sends the student, with the path as the fallback", () => {
    const src = readFileSync(join(GAME, "onboarding/Onboarding.tsx"), "utf8");
    expect(src).toMatch(/navigate\(lesson === null \? hrefForTab\("pathway"\) : hrefForLesson\(lesson\.id\)\)/);
  });
});

describe("onboarding and privacy", () => {
  it("asks for no free text anywhere in the flow", () => {
    for (const path of sourceUnder(join(GAME, "onboarding"))) {
      const src = readFileSync(path, "utf8");
      expect(src, path).not.toMatch(/<input/);
      expect(src, path).not.toMatch(/<textarea/);
    }
  });

  it("sends nothing before the student has agreed to share usage stats", () => {
    // Analytics is opt-in. track() drops an event unless the answer is "granted".
    const analytics = readFileSync(join(SRC, "lib/analytics.ts"), "utf8");
    expect(analytics).toMatch(/const ON_BY_DEFAULT = false;/);
    expect(analytics).toMatch(/export function track\(.*\): void \{\r?\n\s*if \(!analyticsAllowed\(\)\) return;/);
    // Onboarding reaches analytics only through that gated call, and never writes a row itself.
    for (const path of sourceUnder(join(GAME, "onboarding"))) {
      const src = readFileSync(path, "utf8");
      expect(src, path).not.toMatch(/getSupabase|analytics_events|\btrack\(/);
    }
    // The placement quiz sends no answer at all.
    expect(readFileSync(join(GAME, "onboarding/PlacementStep.tsx"), "utf8")).not.toMatch(/trackChoice/);
  });

  it("says nothing the lesson rules make untrue", () => {
    const lines = ALL_DRAFT_LINES.map(withoutMark);
    expect(lines).not.toContain("Nothing here is a test.");
    expect(lines).not.toContain("Mistakes never cost you anything.");
    // A retry costs charge, so the candidate note was dropped rather than shipped.
    expect(lines).not.toContain("You can try a lesson again any time.");
  });
});

describe("ads stay out of teaching screens", () => {
  it("draws no ad slot inside a lesson, hint, feedback or onboarding screen", () => {
    for (const dir of ["beats", "lesson", "onboarding", "resume", "charge", "chest", "mascot"]) {
      for (const path of sourceUnder(join(GAME, dir))) {
        expect(readFileSync(path, "utf8"), path).not.toMatch(/AdSlot/);
      }
    }
  });
});
