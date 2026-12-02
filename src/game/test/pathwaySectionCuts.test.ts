/**
 * Section cuts by topic (owner decision 20 Oct; tabs/pathway/pathwaySections.ts
 * SECTION_ENDS): units 3, 4, 5, 7, 8, 9 and 10 have no checkpoints of their own, so
 * they are cut after named lessons into sections of 3 to 5, each ending on its
 * test-out chest.
 */
import { describe, expect, it } from "vitest";

import { PATHWAY_UNITS } from "../demo/pathwayMap";
import { SECTION_ENDS } from "../tabs/pathway/pathwaySections";
import { testOutFor, unitSections } from "../tabs/pathway/testOuts";
import { testOutPool } from "../tabs/pathway/testOutPool";
import { unitShape } from "../tabs/pathway/unitShape";

const EXPECTED: Readonly<Record<string, readonly string[]>> = {
  // Three sections since the 23 Oct audit (top-25 #13) put directing after the arenium lesson and
  // alkylation and benzylic oxidation on the main line: twelve lessons no longer fit two sections of 3 to 5.
  // Unit 3 left this table on 30 Nov 2026 (UNIT-3-PLAN): its four stage quizzes cut it now (NAMED_ONLY below).
  // Unit 4 left this table on 30 Nov 2026 (UNIT-4-PLAN): its three section quizzes cut it now (NAMED_ONLY below).
  // Unit 5 left this table on 30 Nov 2026 (UNIT-5-PLAN): its four section quizzes cut it now (NAMED_ONLY below).
  // Unit 7 left this table on 30 Nov 2026 (UNIT-7-PLAN): its four section quizzes cut it now (NAMED_ONLY below).
  // Unit 8 left this table on 1 Dec 2026 (UNIT-8-PLAN): its five section quizzes cut it now (NAMED_ONLY below).
  // Unit 9 left this table on 30 Nov 2026 (UNIT-9-PLAN): its five section quizzes cut it now (NAMED_ONLY below).
  // Unit 10 left this table on 1 Dec 2026 (UNIT-10-PLAN): its four section quizzes cut it now (NAMED_ONLY below).
};

/**
 * Units whose road is too short for the 3-to-5 rule above, or that have no
 * test-outs yet, still read a topic name and never "Part 1" (audit 23 Oct,
 * section 5 #4). Unit 2 draws its lessons as the gate run. Unit 6 did too until
 * 30 Nov 2026; since then its three stage quizzes cut it, so it reads their names.
 */
const NAMED_ONLY: Readonly<Record<string, readonly string[]>> = {
  u2: ["Steady charges and which side wins", "Rings that share electrons", "What a group does, then its name"], // lesson unit, 30 Nov 2026
  u3: ["Why the ring attacks, and where", "Making the electrophile", "Changing a group once it is on", "Order of operations"], // four quizzes, 30 Nov 2026
  u4: ["Addition, then elimination", "Benzyne, and choosing the route", "Predict, plan, push arrows"], // three quizzes, 30 Nov 2026
  u6: ["Formula, bonds and carbons", "Reading a proton spectrum", "Structure determination"],
  u5: ["Making OH leave", "Oxidise, alkylate, mask", "Ethers and the epoxide", "Opening epoxides, making diols"], // four quizzes, 30 Nov 2026
  u7: ["Grignards, hydrides and faces", "Hydrates and acetals", "Imines, enamines and CH₂", "Wittig, enones and routes"], // four quizzes, 30 Nov 2026
  u8: ["The acid and the ladder", "Up the ladder and down", "Esters by equilibrium", "Amides, nitriles and CO₂", "Reductions, organometallics and routes"], // five quizzes, 1 Dec 2026
  u9: ["Enols and enolates", "Halogens and alkyl groups", "The aldol", "The Claisen, and will it go?", "Conjugate addition and annulation"], // five quizzes, 30 Nov 2026
  u10: ["The nitrogen lone pair", "Making amines", "Aniline and the diazonium salt", "The diazonium toolkit, and planning"], // four quizzes, 1 Dec 2026
  u11: ["Phenol acidity and phenoxide"],
  u14: ["Protecting amino acids"],
};

function unitOf(id: string) {
  return PATHWAY_UNITS.find((unit) => unit.id === id)!;
}

function spineIds(id: string): readonly string[] {
  return unitShape(unitOf(id)).column.map((node) => node.id);
}

function hasCheckpoint(id: string): boolean {
  return unitSections(unitOf(id)).some((section) => section.checkpointId !== null);
}

describe("units cut by topic", () => {
  // 1 Dec 2026: Unit 10, the last unit here, left for its section quizzes, so the table is empty until a unit needs it again.
  it("lists only units still cut after named lessons", () => {
    for (const id of Object.keys(EXPECTED)) expect(hasCheckpoint(id), id).toBe(false);
  });

  for (const [id, titles] of Object.entries(EXPECTED)) {
    describe(id, () => {
      const sections = unitSections(unitOf(id));

      it("names its sections in order", () => {
        expect(sections.map((section) => section.title)).toEqual(titles);
      });

      it("ends every section on a test-out, not a checkpoint", () => {
        for (const section of sections) {
          expect(section.checkpointId).toBeNull();
          expect(section.testId).not.toBeNull();
        }
      });

      it("holds 3 to 5 lessons in every section", () => {
        for (const section of sections) {
          expect(section.lights.length).toBeGreaterThanOrEqual(3);
          expect(section.lights.length).toBeLessThanOrEqual(5);
        }
      });

      it("covers the main line once, in authored order", () => {
        expect(sections.flatMap((section) => section.lights)).toEqual(spineIds(id));
      });

      it("gives every section its own chest, apart from the map's nodes", () => {
        const chests = sections.map((section) => section.chestId);
        expect(new Set(chests).size).toBe(chests.length);
        const nodes = new Set(PATHWAY_UNITS.flatMap((unit) => unit.nodes.map((node) => node.id)));
        for (const chest of chests) expect(nodes.has(chest)).toBe(false);
      });

      it("fills every section test-out to its full length", () => {
        for (const section of sections) {
          const test = testOutFor(section.testId!)!;
          expect(testOutPool(test)).toHaveLength(test.size);
        }
      });
    });
  }
});

describe("short units named by topic", () => {
  for (const [id, titles] of Object.entries(NAMED_ONLY)) {
    it(`${id} names its sections`, () => {
      expect(unitSections(unitOf(id)).map((section) => section.title)).toEqual(titles);
    });
  }
});

describe("SECTION_ENDS", () => {
  const units = PATHWAY_UNITS.filter((unit) => spineIds(unit.id).some((node) => SECTION_ENDS[node] !== undefined));

  it("names only main-line lessons of units with no checkpoint", () => {
    for (const key of Object.keys(SECTION_ENDS)) {
      const unit = units.find((entry) => spineIds(entry.id).includes(key));
      expect(unit, key).toBeDefined();
      expect(hasCheckpoint(unit!.id), key).toBe(false);
    }
  });

  it("ends every unit it cuts on a named lesson, so no Part N stub trails", () => {
    for (const unit of units) {
      const spine = spineIds(unit.id);
      expect(SECTION_ENDS[spine[spine.length - 1]!], unit.id).toBeDefined();
    }
  });

  it("keeps titles unique within a unit and free of em dashes", () => {
    for (const unit of units) {
      const titles = unitSections(unit).map((section) => section.title);
      expect(new Set(titles).size).toBe(titles.length);
      for (const title of titles) expect(title).not.toContain("—");
    }
  });
});
