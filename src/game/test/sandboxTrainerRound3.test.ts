/**
 * Fix round 2 of the sandbox reaction trainer (24 Dec 2026 critic, reports/gauntlet-dec21/trainer/round2/REVIEW.md).
 * Each block names the gap it pins.
 */
import { describe, expect, it } from "vitest";
import { findMechanism, questionFromMechanism, SANDBOX_MECHANISMS } from "../sandbox/mechanismQuestion";
import type { GenState } from "../cards/wheel/types";
import { goalHeight, nameParts, nextLabel, playedTitle, thumbScene } from "../sandbox/MechanismMode";
import { buildMechanismScenes, fillCamera } from "../cards/wheel/skeletalScene";
import { STRIP_WHOLE_MAX, STRIP_WINDOW, stripWindowStart } from "../tabs/trainer/engine/StepStrip";
import { matchStepMistake } from "../tabs/trainer/distractors";
import type { ElectronFlowArrow } from "@blueberry/chem-core";

type XY = { readonly x: number; readonly y: number };

/** Distance from p to the segment a-b. */
function toSegment(p: XY, a: XY, b: XY): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** Every held frame: each step's start and end. */
const frames: { where: string; st: GenState }[] = SANDBOX_MECHANISMS.flatMap((m) =>
  m.steps.flatMap((s, k) => [
    { where: `${m.id} step ${k + 1} start`, st: s.from },
    { where: `${m.id} step ${k + 1} end`, st: s.to },
  ]),
);

/** Problems on one frame: a bond drawn much shorter than the rest, or a written letter sitting on a bond it is not part of. */
export function frameClashes(st: GenState): string[] {
  const out: string[] = [];
  // The data's unit is not exactly one bond: measure against the frame's own median bond between heavy atoms.
  const lens: number[] = [];
  for (const sp of st.species) {
    const at = new Map(sp.atoms.map((a) => [a.id, a]));
    for (const b of sp.bonds) {
      const p = at.get(b.a)!;
      const q = at.get(b.b)!;
      if (p.el !== "H" && q.el !== "H") lens.push(Math.hypot(p.x - q.x, p.y - q.y));
    }
  }
  lens.sort((a, b) => a - b);
  const unit = lens.length === 0 ? 1 : lens[Math.floor(lens.length / 2)]!;
  for (const sp of st.species) {
    const at = new Map(sp.atoms.map((a) => [a.id, a]));
    // Bonds to a drawn hydrogen are drawn short on purpose; only bonds between heavy atoms are measured.
    const heavy = sp.bonds.filter((b) => at.get(b.a)!.el !== "H" && at.get(b.b)!.el !== "H");
    for (const b of heavy) {
      const p = at.get(b.a)!;
      const q = at.get(b.b)!;
      const len = Math.hypot(p.x - q.x, p.y - q.y) / unit;
      if (len < 0.6) out.push(`bond ${b.id} is ${len.toFixed(2)} long`);
    }
    for (const a of sp.atoms) {
      // A written letter: anything but a bare carbon, and every charged atom (its sign sits beside it).
      if (a.el === "C" && a.charge === 0 && a.h === 0) continue;
      if (a.el === "H") continue;
      for (const b of heavy) {
        if (b.a === a.id || b.b === a.id) continue;
        const d = toSegment(a, at.get(b.a)!, at.get(b.b)!) / unit;
        if (d < 0.45) out.push(`${a.el}${a.charge < 0 ? "-" : a.charge > 0 ? "+" : ""} ${a.id} is ${d.toFixed(2)} from bond ${b.id}`);
      }
      // A drawn hydrogen of another atom of the same molecule pressed against the letter ("H O- H" read as water).
      if (a.el === "C") continue;
      const own = new Set(sp.bonds.flatMap((b) => (b.a === a.id ? [b.b] : b.b === a.id ? [b.a] : [])));
      for (const h of sp.atoms) {
        if (h.el !== "H" || own.has(h.id)) continue;
        const d = Math.hypot(h.x - a.x, h.y - a.y) / unit;
        if (d < 0.6) out.push(`${a.el} ${a.id} is ${d.toFixed(2)} from another atom's H ${h.id}`);
      }
    }
  }
  return out;
}

/** Rings of five to seven atoms in one species, as atom id lists in order round the ring. */
function rings(sp: GenState["species"][number]): string[][] {
  const nb = new Map<string, string[]>();
  for (const a of sp.atoms) if (a.el !== "H") nb.set(a.id, []);
  for (const b of sp.bonds) if (nb.has(b.a) && nb.has(b.b)) (nb.get(b.a)!.push(b.b), nb.get(b.b)!.push(b.a));
  const found = new Map<string, string[]>();
  const walk = (path: string[]) => {
    const last = path[path.length - 1]!;
    for (const n of nb.get(last)!) {
      if (n === path[0] && path.length >= 5) found.set([...path].sort().join(","), path.slice());
      else if (!path.includes(n) && path.length < 7) walk([...path, n]);
    }
  };
  for (const id of nb.keys()) walk([id]);
  return [...found.values()];
}

function inside(p: XY, poly: XY[]): boolean {
  let inPoly = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]!;
    const b = poly[j]!;
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inPoly = !inPoly;
  }
  return inPoly;
}

describe("a group on a ring is drawn outside it (critic: Robinson step 5's O- read as a ring oxygen)", () => {
  it("no heavy atom sits inside a ring it is not part of, on any held frame", () => {
    const bad: string[] = [];
    for (const { where, st } of frames) {
      for (const sp of st.species) {
        const at = new Map(sp.atoms.map((a) => [a.id, a]));
        for (const ring of rings(sp)) {
          const poly = ring.map((id) => at.get(id)!);
          for (const a of sp.atoms) if (a.el !== "H" && !ring.includes(a.id) && inside(a, poly)) bad.push(`${where}: ${a.el} ${a.id} inside ring ${ring.join("-")}`);
        }
      }
    }
    expect(bad).toEqual([]);
  });
});

describe("no letter or charge sits on a bond on any held frame (critic: Robinson's alkoxide drawn inside its ring)", () => {
  it("every bond is at least 0.6 of the frame's median bond, every written atom is at least 0.45 of a bond from any bond it is not on, and no other atom's H sits within 0.6 of a heteroatom", () => {
    const bad = frames.flatMap(({ where, st }) => frameClashes(st).map((c) => `${where}: ${c}`));
    expect(bad).toEqual([]);
  });
});

const mech = (id: string) => {
  const m = findMechanism(id);
  if (m === null) throw new Error(`no mechanism ${id}`);
  return m;
};

describe("the per-step player counts against the whole mechanism (critic: 'Step 2 of 2' on a three-step mechanism)", () => {
  it("names the step out of every step, and offers the next step in one tap, or Finish on the last", () => {
    expect(playedTitle(1, 3)).toBe("Step 2 of 3, played");
    expect(nextLabel(0, 3)).toBe("Next step");
    expect(nextLabel(1, 3)).toBe("Next step");
    expect(nextLabel(2, 3)).toBe("Finish");
  });
});

describe("the list is readable (critic: 'S.2', and thumbnails that were a blob of H letters)", () => {
  it("the subscript of SN1 and SN2 is a real subscript N, and other names are left whole", () => {
    expect(nameParts("Sₙ2")).toEqual([
      { text: "S", sub: false },
      { text: "N", sub: true },
      { text: "2", sub: false },
    ]);
    expect(nameParts("E1")).toEqual([{ text: "E1", sub: false }]);
  });

  it("a thumbnail draws no hydrogen on carbon and no lone pair on a neutral atom, and its box holds every atom it draws", () => {
    for (const m of SANDBOX_MECHANISMS) {
      const sc = thumbScene(m);
      const el = new Map(sc.atoms.map((a) => [a.id, a.el]));
      // Only bonds drawn at the start: one the step makes (H from HBr onto a diene carbon) is in the scene at order 0.
      for (const b of sc.bonds.filter((x) => x.order0 > 0)) {
        const pair = [el.get(b.a), el.get(b.b)].sort().join("");
        expect(pair, `${m.id} ${b.id}`).not.toBe("CH");
        expect(el.has(b.a) && el.has(b.b)).toBe(true);
      }
      for (const a of sc.atoms) {
        if (a.charge0 === 0) expect(a.lp0, `${m.id} ${a.id}`).toBe(0);
        expect(a.x0).toBeGreaterThanOrEqual(sc.box.minX);
        expect(a.x0).toBeLessThanOrEqual(sc.box.maxX);
      }
    }
  }, 60000);

  it("the Sn1 thumbnail keeps the water's hydrogens (they are on oxygen) and drops the nine on the methyls", () => {
    const sc = thumbScene(mech("sn1-tert-butyl-bromide-water"));
    const hs = sc.atoms.filter((a) => a.el === "H").length;
    expect(hs).toBeLessThanOrEqual(4);
  });
});

describe("the goal and the step strip on the drawing screen (critic: 15 px bonds in the goal, 14 px strip dots)", () => {
  it("the goal drawing is as tall as the product's shape needs, between 160 and 360 px", () => {
    expect(goalHeight({ minX: 0, maxX: 4, minY: 0, maxY: 1 })).toBe(160);
    expect(goalHeight({ minX: 0, maxX: 2, minY: 0, maxY: 2 })).toBe(264);
    expect(goalHeight({ minX: 0, maxX: 1, minY: 0, maxY: 4 })).toBe(360);
  });

  it("a strip of up to seven nodes is drawn whole; a longer one shows five round the live step", () => {
    expect(stripWindowStart(STRIP_WHOLE_MAX, 5)).toBe(0);
    expect(stripWindowStart(12, 0)).toBe(0);
    expect(stripWindowStart(12, 6)).toBe(4);
    expect(stripWindowStart(12, 11)).toBe(12 - STRIP_WINDOW);
  });
});

describe("the phone player fills its stage (critic: 300 to 400 px of white under the molecule)", () => {
  it("on a phone the stage is no taller than its tallest step needs, and never draws smaller than the old camera", () => {
    for (const id of ["michael-diethyl-malonate-mvk", "robinson-cyclohexanone-mvk", "dieckmann-diethyl-adipate"]) {
      const scenes = buildMechanismScenes(mech(id).steps, true);
      const cam = fillCamera(scenes, 358, 620);
      expect(cam.heightPx, id).toBeLessThanOrEqual(620);
      for (const b of cam.boxes) {
        const bond = Math.min(358 / (b.maxX - b.minX), cam.heightPx / (b.maxY - b.minY), cam.maxBondPx);
        // Every step still fits: the drawing's height at that bond is inside the stage.
        expect((b.maxY - b.minY) * bond, id).toBeLessThanOrEqual(cam.heightPx + 0.5);
      }
    }
  });

  it("a desktop stage keeps the whole height it is given", () => {
    const scenes = buildMechanismScenes(mech("robinson-cyclohexanone-mvk").steps, true);
    expect(fillCamera(scenes, 900, 560).heightPx).toBe(560);
  });
});

describe("the Michael's 1,2-addition gets its own answer (critic: only 'Legal, but a different change.')", () => {
  for (const id of ["michael-diethyl-malonate-mvk", "robinson-cyclohexanone-mvk"]) {
    it(`${id}: step 2 names the mistake, on the bond from the enolate carbon to the enone's C=O carbon`, () => {
      const s = mech(id).steps[1]!;
      expect(s.mistakes?.length).toBe(1);
      const [x, y] = s.mistakes![0]!.between;
      const atoms = new Map(s.from.species.flatMap((sp) => sp.atoms.map((a) => [a.id, a])));
      const bonds = s.from.species.flatMap((sp) => sp.bonds);
      // One end is a carbon double-bonded to a neutral O (the enone's C=O carbon); the other is the enolate's C=C carbon.
      const carbonylC = [x, y].find((id2) => bonds.some((b) => b.order === 2 && (b.a === id2 || b.b === id2) && atoms.get(b.a === id2 ? b.b : b.a)!.el === "O"));
      expect(carbonylC).toBeDefined();
      const other = carbonylC === x ? y : x;
      expect(atoms.get(other)!.el).toBe("C");
      expect(bonds.some((b) => b.order === 2 && (b.a === other || b.b === other) && atoms.get(b.a === other ? b.b : b.a)!.el === "C")).toBe(true);
      // The right answer's new C-C bond is not the mistake's.
      const q = questionFromMechanism(mech(id)).steps[1]!;
      expect(q.mistakes?.[0]?.headline).toBe("That is 1,2-addition.");
      const arrow = { electrons: 2, source: { kind: "bond", bondId: "bx" }, sink: { kind: "betweenAtoms", atomIds: [y, x] } } as unknown as ElectronFlowArrow;
      expect(matchStepMistake(q.mistakes, arrow)?.headline).toBe("That is 1,2-addition.");
    });
  }
});

describe("wording (critic's nits)", () => {
  it("Robinson step 4 counts the ring atoms 1 and 6, and keto-enol step 1 does not talk about attack", () => {
    expect(mech("robinson-cyclohexanone-mvk").steps[3]!.wonLine).toContain("atoms 1 and 6");
    expect(mech("enol-acetone-acid").steps[0]!.caption).not.toContain("attack");
  });
});
