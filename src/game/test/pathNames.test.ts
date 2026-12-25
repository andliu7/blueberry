/**
 * Every node on every unit's path wears a name, and every name fits
 * (owner, 25 Dec 2026). The line widths are a letter count here; the real
 * boxes were measured in a browser at 320, 390, 820 and 1280.
 */
import { describe, expect, it } from "vitest";
import { PATHWAY_UNITS, unitCheckpointNode, type PathwayUnit } from "../demo/pathwayMap";
import { LINE_CHARS, MAX_LINES, SHORT_NAMES, nameLines, pathName } from "../tabs/pathway/pathNames";
import { splitSections } from "../tabs/pathway/pathwaySections";
import { REVIEW_CHECKPOINTS, reviewsAfter } from "../tabs/pathway/reviewCheckpoints";
import { roadOf, unitShape } from "../tabs/pathway/unitShape";

interface Named {
  readonly id: string;
  readonly title: string;
  readonly side: boolean;
}

/** Every named node on the unit's page, by section, the way PathwayTab cuts them; the unit's end is the last group. */
function groups(unit: PathwayUnit): readonly (readonly Named[])[] {
  const shape = unitShape(unit);
  const stops = roadOf(unit, shape).flatMap((row) => [
    { id: row.node.id, title: row.node.title, checkpoint: row.node.role === "quiz" && row.soon.length === 0, item: row.sides },
    ...reviewsAfter(row.node.id).map((review) => ({ id: review.id, title: review.title, checkpoint: true, item: [] })),
  ]);
  const sections = splitSections(stops).map((section) =>
    section.stops.flatMap((stop) => [
      { id: stop.id, title: stop.title, side: false },
      ...stop.item.map((side) => ({ id: side.id, title: side.title, side: true })),
    ]),
  );
  const end = [...shape.checkpoint.filter((node) => node.playable !== undefined), unitCheckpointNode(unit)];
  return [...sections, end.map((node) => ({ id: node.id, title: node.title, side: false }))];
}

describe("the name beside every node", () => {
  for (const unit of PATHWAY_UNITS) {
    it(`${unit.id}: is there, fits in two lines and is not repeated in its section`, () => {
      for (const group of groups(unit)) {
        const names = group.map(pathName);
        for (const name of names) expect(name.trim()).not.toBe("");
        expect(new Set(names).size, names.join(" | ")).toBe(names.length);
        for (const node of group) {
          const chars = node.side ? LINE_CHARS.side : LINE_CHARS.main;
          const lines = nameLines(pathName(node), chars);
          expect(lines.length, `${node.id}: ${lines.join(" / ")}`).toBeLessThanOrEqual(MAX_LINES);
          for (const line of lines) expect(line.length, `${node.id}: ${line}`).toBeLessThanOrEqual(chars);
        }
      }
    });
  }

  it("never cuts a name off with dots", () => {
    for (const name of Object.values(SHORT_NAMES)) expect(name).not.toMatch(/…|\.\.\./);
  });

  it("keeps no short name for a node that is gone, and none that says the title again", () => {
    const all = new Map([...PATHWAY_UNITS.flatMap((unit) => unit.nodes), ...REVIEW_CHECKPOINTS].map((node) => [node.id, node.title]));
    for (const [id, name] of Object.entries(SHORT_NAMES)) {
      expect(all.has(id), id).toBe(true);
      expect(all.get(id), id).not.toBe(name);
    }
  });
});

describe("where a name breaks", () => {
  it("breaks after a space, a dash or an invisible break, and shows the hyphen only there", () => {
    expect(nameLines("Friedel–Crafts alkylation", 14)).toEqual(["Friedel–Crafts", "alkylation"]);
    expect(nameLines("Decarb\u00ADoxylation", 14)).toEqual(["Decarb-", "oxylation"]);
    expect(nameLines("Decarb\u00ADoxylation", 20)).toEqual(["Decarboxylation"]);
  });
});
