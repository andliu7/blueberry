/**
 * The question counts behind the time estimates (lib/studyPlan/lessonTimes.ts)
 * are the lesson planner's own. When a lesson changes, this fails; refresh with
 *   UPDATE_LESSON_TIMES=1 npx vitest run src/game/test/lessonTimes.test.ts
 */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { lessonQuestionTotal, planLesson } from "../beats/template";
import { clearAtFor, partsFor } from "../beats/parts/plan";
import { PATHWAY_UNITS } from "../demo/pathwayMap";
import { aboutMinutes, cardsMinutes, lessonMinutes, paceScale } from "@/lib/studyPlan/lessonTimes";

const FILE = fileURLToPath(new URL("../../lib/studyPlan/lessonQuestions.generated.ts", import.meta.url));
/** A lesson with parts ends when enough are right, so a usual try is the clear plus a couple of misses. */
const USUAL_MISSES = 2;

function counted(): Record<string, number> {
  const out: Record<string, number> = {};
  for (const unit of PATHWAY_UNITS) {
    for (const node of unit.nodes) {
      // Every stop opens a lesson page under its own id, the ones that end on the arrow trainer too.
      if (node.playable === undefined) continue;
      const id = node.id;
      const parts = partsFor(id);
      if (parts !== null) {
        out[node.id] = parts.starter.steps.length + clearAtFor(parts) + USUAL_MISSES;
        continue;
      }
      const plan = planLesson(id);
      const total = plan === null ? 0 : lessonQuestionTotal(plan);
      if (total > 0) out[node.id] = total;
    }
  }
  return out;
}

const text = (table: Record<string, number>) => `/**
 * How many questions each lesson asks. GENERATED from the lesson planner by
 * src/game/test/lessonTimes.test.ts (UPDATE_LESSON_TIMES=1); do not edit by hand.
 */
export const LESSON_QUESTIONS: Readonly<Record<string, number>> = {
${Object.entries(table).map(([id, n]) => `  "${id}": ${n},`).join("\n")}
};
`;

describe("time estimates", () => {
  it("the table matches what the lessons really ask", () => {
    const want = text(counted());
    if (process.env.UPDATE_LESSON_TIMES === "1") writeFileSync(FILE, want);
    expect(readFileSync(FILE, "utf8").replace(/\r\n/g, "\n")).toBe(want);
  });

  it("a longer lesson says a longer time, and a missing one says nothing", () => {
    expect(lessonMinutes("no-such-lesson")).toBeNull();
    expect(cardsMinutes(20)).toBe(5);
    expect(aboutMinutes(9)).toBe("about 9 min");
    expect(aboutMinutes(75)).toBe("about 1 hr 15 min");
  });

  it("scales by the student's own pace, never past half or double", () => {
    expect(paceScale(null)).toBe(1);
    expect(paceScale(1.4)).toBe(1.4);
    expect(paceScale(10)).toBe(2);
    expect(paceScale(0.1)).toBe(0.5);
  });
});
