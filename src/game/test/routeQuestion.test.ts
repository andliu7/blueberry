/**
 * Route questions (beats/route, owner default Q12, 5 Dec 2026): the grader walks only the table
 * scripts/u3_pools.py writes. The pins read that table; the note pin below names each stored state so
 * every reason a student can be shown has been read against the ring it is shown on.
 */
import { describe, expect, it } from "vitest";
import { U3_POOLS } from "../content/u3";
import { gradeRoute, moveStep, OUT_OF_REACH, sortReagents } from "../beats/route/grade";
import type { RouteSpec } from "../beats/route/types";

const specs: readonly RouteSpec[] = Object.values(U3_POOLS).flatMap((pool) => pool.flatMap((entry) => (entry.item.kind === "route" ? [entry.item.spec] : [])));

describe("route questions", () => {
  it("exist: the plan's three synthesis gaps and three more (10 Dec), easier first", () => {
    expect(specs.map((spec) => spec.id)).toEqual([
      "u3-syn-route-acylnitro", "u3-syn-route-nitroacid", "u3-syn-route-propyl",
      "u3-syn-route-bromoaniline", "u3-syn-route-bromopropyl", "u3-syn-route-block",
    ]);
    expect(specs.map((spec) => spec.steps)).toEqual([2, 2, 2, 3, 3, 3]);
  });

  it("keep the table whole: every key names a stored state, every reagent is offered, and each move lists only stored states", () => {
    for (const spec of specs) {
      const ids = new Set(spec.reagents.map((r) => r.id));
      expect(spec.states[spec.start], spec.id).toBeDefined();
      expect(spec.states[spec.goal], spec.id).toBeDefined();
      expect(spec.toGoal[spec.goal], spec.id).toBe(0);
      for (const [state, moves] of Object.entries(spec.moves)) {
        expect(spec.states[state], `${spec.id} ${state}`).toBeDefined();
        expect(Object.keys(moves).sort(), `${spec.id} ${state}`).toEqual([...ids].sort());
        for (const move of Object.values(moves)) {
          for (const to of move.to) expect(spec.states[to], `${spec.id} ${state}`).toBeDefined();
          if (move.to.length === 0) expect(move.note, `${spec.id} ${state} has a dead step with no reason`).toBeTruthy();
        }
      }
    }
  });

  it("passes every accepted route, the taught one included, and nothing shorter", () => {
    for (const spec of specs) {
      expect(spec.solutions.map((s) => s.join(" ")), spec.id).toContain(spec.intended.join(" "));
      for (const route of spec.solutions) expect(gradeRoute(spec, route).reached, `${spec.id} ${route.join(",")}`).toBe(true);
      expect(gradeRoute(spec, spec.intended.slice(0, -1)).reached, spec.id).toBe(false);
    }
  });

  it("fails the taught route in reverse order at its first wrong step, says why, and leaves later steps unchecked", () => {
    for (const spec of specs) {
      const reversed = [...spec.intended].reverse();
      if (spec.solutions.some((s) => s.join(" ") === reversed.join(" "))) continue;
      const g = gradeRoute(spec, reversed);
      expect(g.reached, spec.id).toBe(false);
      expect(g.firstWrong, spec.id).not.toBeNull();
      const wrong = g.steps[g.firstWrong!]!;
      expect(wrong.ok, spec.id).toBe(false);
      expect(wrong.note, spec.id).toBeTruthy();
      for (const later of g.steps.slice(g.firstWrong! + 1)) expect(later.checked, spec.id).toBe(false);
    }
  });

  // Every note a student can be shown, for every stored state, pinned by hand (5 Dec 2026 after the
  // critic found CH3Cl, AlCl3 on benzene graded with a two-director note). A new or changed note fails
  // here until someone reads it against the state it is shown on.
  const NOTE = {
    fcWithdrawer: "Friedel-Crafts does not work on a ring that carries a strong withdrawer.",
    snNoNitro: "Sn and HCl reduce a NO₂ group, and this ring has none.",
    kmno4NoBenzylic: "KMnO₄ needs a carbon with an H next to the ring, and this ring has none.",
    nbsNoBenzylic: "NBS needs one carbon with an H next to the ring.",
    desulfNoSo3h: "Dilute acid and heat take off an SO₃H group, and this ring has none.",
    znNoCarbonyl: "Zn(Hg) and HCl turn a C=O beside the ring into CH₂, and this ring has none.",
    znNitro: "Routes here turn NO₂ into NH₂ with Sn, HCl, then NaOH. Zn(Hg), HCl has no base step, so it would stop at the NH₃⁺ salt.",
    crowded: "One seat these groups favour sits between them, so routes here do not use this step.",
    mix: "That gives two rings at once, and this target has to come out pure. Routes here use only steps that give one product.",
  } as const;
  type Tag = keyof typeof NOTE;
  const FC: Record<string, Tag> = { ac: "fcWithdrawer", etco: "fcWithdrawer", mecl: "fcWithdrawer", prcl: "fcWithdrawer" };
  const NOTES: Record<string, Record<string, Record<string, Tag>>> = {
    "u3-syn-route-acylnitro": {
      "CC(=O)c1ccccc1": { ...FC, sn: "snNoNitro", kmno4: "kmno4NoBenzylic", nbs: "nbsNoBenzylic", desulf: "desulfNoSo3h" },
      "c1ccccc1": { sn: "snNoNitro", zn: "znNoCarbonyl", kmno4: "kmno4NoBenzylic", nbs: "nbsNoBenzylic", desulf: "desulfNoSo3h" },
    },
    "u3-syn-route-nitroacid": {
      "Cc1ccc([N+](=O)[O-])cc1": { ...FC, zn: "znNitro", desulf: "desulfNoSo3h" },
      "Cc1ccccc1": { sn: "snNoNitro", zn: "znNoCarbonyl", desulf: "desulfNoSo3h" },
    },
    "u3-syn-route-bromoaniline": {
      "O=[N+]([O-])c1cccc(Br)c1": { br: "crowded", cl: "crowded", no2: "crowded", so3: "crowded", ...FC, zn: "znNitro", kmno4: "kmno4NoBenzylic", nbs: "nbsNoBenzylic", desulf: "desulfNoSo3h" },
      "O=[N+]([O-])c1ccccc1": { ...FC, zn: "znNitro", kmno4: "kmno4NoBenzylic", nbs: "nbsNoBenzylic", desulf: "desulfNoSo3h" },
      "c1ccccc1": { sn: "snNoNitro", zn: "znNoCarbonyl", kmno4: "kmno4NoBenzylic", nbs: "nbsNoBenzylic", desulf: "desulfNoSo3h" },
    },
    // 10 Dec 2026: read against each ring in reports/orgo2-dec04/units-2-3/builder-dec10/routes-dump.txt.
    "u3-syn-route-propyl": {
      "CCC(=O)c1ccccc1": { ...FC, sn: "snNoNitro", kmno4: "kmno4NoBenzylic", nbs: "nbsNoBenzylic", desulf: "desulfNoSo3h" },
      "c1ccccc1": { sn: "snNoNitro", zn: "znNoCarbonyl", kmno4: "kmno4NoBenzylic", nbs: "nbsNoBenzylic", desulf: "desulfNoSo3h" },
    },
    "u3-syn-route-bromopropyl": {
      "CCC(=O)c1cccc(Br)c1": { br: "crowded", cl: "crowded", no2: "crowded", so3: "crowded", ...FC, sn: "snNoNitro", kmno4: "kmno4NoBenzylic", nbs: "nbsNoBenzylic", desulf: "desulfNoSo3h" },
      "CCC(=O)c1ccccc1": { ...FC, sn: "snNoNitro", kmno4: "kmno4NoBenzylic", nbs: "nbsNoBenzylic", desulf: "desulfNoSo3h" },
      "c1ccccc1": { sn: "snNoNitro", zn: "znNoCarbonyl", kmno4: "kmno4NoBenzylic", nbs: "nbsNoBenzylic", desulf: "desulfNoSo3h" },
    },
    "u3-syn-route-block": {
      "Cc1ccc(S(=O)(=O)O)cc1Br": { ...FC, sn: "snNoNitro", zn: "znNoCarbonyl" },
      "Cc1ccc(S(=O)(=O)O)cc1": { ...FC, sn: "snNoNitro", zn: "znNoCarbonyl" },
      "Cc1ccccc1": { br: "mix", cl: "mix", no2: "mix", ac: "mix", etco: "mix", mecl: "mix", prcl: "mix", sn: "snNoNitro", zn: "znNoCarbonyl", desulf: "desulfNoSo3h" },
    },
  };

  it("pins every reagent note on every stored state, and a step with a note moves nowhere", () => {
    for (const spec of specs) {
      const got: Record<string, Record<string, string>> = {};
      for (const [state, moves] of Object.entries(spec.moves)) {
        got[spec.states[state]!.smiles] = Object.fromEntries(Object.entries(moves).filter(([, m]) => m.note).map(([r, m]) => [r, m.note!]));
        for (const [r, m] of Object.entries(moves)) if (m.note) expect(m.to, `${spec.id} ${state} ${r}`).toEqual([]);
      }
      const want = Object.fromEntries(Object.entries(NOTES[spec.id] ?? {}).map(([smi, row]) => [smi, Object.fromEntries(Object.entries(row).map(([r, tag]) => [r, NOTE[tag]]))]));
      expect(got, spec.id).toEqual(want);
    }
  });

  it("never says a NO₂ step is done before nitrating, and never admits Zn(Hg), HCl does the wanted step", () => {
    for (const spec of specs) {
      for (const moves of Object.values(spec.moves)) {
        const note = moves.zn?.note ?? "";
        expect(note, spec.id).not.toMatch(/before nitrating|reduce the NO₂ as well/);
      }
    }
  });

  // The rule each question tests, shown on its key mistake (5 Dec 2026, critic round 2: nitrating first on
  // acylnitro only said "out of reach"). Each line restates a route_step result on the ring the wrong step made.
  const KEY_MISTAKES: Record<string, { picks: string[]; at: number; note: string }[]> = {
    "u3-syn-route-acylnitro": [
      { picks: ["no2", "ac"], at: 0, note: "That makes nitrobenzene, and the step still needed, CH₃COCl, AlCl₃, then fails on it. Friedel-Crafts does not work on a ring that carries a strong withdrawer." },
      { picks: ["etco", "no2"], at: 0, note: "That leaves a propanoyl group on the ring, and neither the target nor any ring on the way to it has one." },
    ],
    "u3-syn-route-nitroacid": [
      { picks: ["kmno4", "no2"], at: 0, note: "That makes benzoic acid. Its COOH sends groups meta, so the NO₂ would land meta, and the target needs it para." },
    ],
    "u3-syn-route-bromoaniline": [
      { picks: ["br", "no2", "sn"], at: 0, note: "That makes bromobenzene. Its Br sends groups ortho and para, so the NO₂ would land ortho or para, and the target needs it meta." },
      // 10 Dec 2026 (critic round 3): aniline does brominate, at every o/p seat; the note says where NH2 sends Br.
      { picks: ["no2", "sn", "br"], at: 1, note: "That makes aniline. Its NH₂ sends groups ortho and para, so the Br would land ortho or para, and the target needs it meta. A free NH₂ makes the ring so reactive that Br₂ adds at every ortho and para seat at once. Routes put the NH₂ on last." },
    ],
    "u3-syn-route-propyl": [
      { picks: ["prcl", "zn"], at: 0, note: "The propyl cation shifts to a 2° cation before it bonds, so that puts an isopropyl group on the ring. The target needs a straight propyl group." },
    ],
    "u3-syn-route-bromopropyl": [
      { picks: ["etco", "zn", "br"], at: 1, note: "That makes propylbenzene. Its propyl group sends groups ortho and para, so the Br would land ortho or para, and the target needs it meta." },
      { picks: ["br", "etco", "zn"], at: 0, note: "That makes bromobenzene. Its Br sends groups ortho and para, so the propanoyl group would land ortho or para, and the target needs it meta." },
    ],
    "u3-syn-route-block": [
      { picks: ["br", "so3", "desulf"], at: 0, note: "That gives two rings at once, and this target has to come out pure. Routes here use only steps that give one product." },
    ],
  };

  it("never says a ring step fails on aniline: bromination there goes, at every ortho and para seat", () => {
    for (const spec of specs) {
      for (const moves of Object.values(spec.moves)) {
        for (const move of Object.values(moves)) {
          expect(`${move.note ?? ""} ${move.ahead ?? ""}`, spec.id).not.toMatch(/over-react|aniline, and the step still needed, (Br|Cl)/);
        }
      }
    }
  });

  it("names the rule a key mistake breaks, read one step ahead from the ring it made", () => {
    for (const spec of specs) {
      for (const k of KEY_MISTAKES[spec.id] ?? []) {
        const g = gradeRoute(spec, k.picks);
        expect(g.firstWrong, `${spec.id} ${k.picks.join(",")}`).toBe(k.at);
        expect(g.steps[k.at]!.note, `${spec.id} ${k.picks.join(",")}`).toBe(k.note);
      }
    }
  });

  it("explains every wrong first step off the taught route's rings with more than 'out of reach' when one ring forms", () => {
    for (const spec of specs) {
      for (let i = 0; i < spec.steps; i++) {
        const prefix = spec.intended.slice(0, i);
        for (const r of spec.reagents) {
          const g = gradeRoute(spec, [...prefix, r.id]);
          if (g.firstWrong !== i) continue;
          const state = g.steps[i - 1]?.made ?? spec.start;
          const move = spec.moves[state]![r.id]!;
          if (move.to.length === 1) expect(g.steps[i]!.note, `${spec.id} step ${i + 1} ${r.id}`).not.toBe(OUT_OF_REACH);
        }
      }
    }
  });

  it("methylates benzene to toluene: CH3Cl, AlCl3 is a working step on a bare ring", () => {
    for (const spec of specs) {
      for (const [state, moves] of Object.entries(spec.moves)) {
        if (spec.states[state]!.smiles !== "c1ccccc1") continue;
        const to = moves.mecl!.to.map((k) => spec.states[k]!.smiles);
        expect(to, spec.id).toEqual(["Cc1ccccc1"]);
        expect(moves.mecl!.note, spec.id).toBeUndefined();
      }
    }
  });

  it("orders the one reagent list by job or A to Z, and moves a step only inside the list", () => {
    const reagents = specs[0]!.reagents;
    const job = sortReagents(reagents, "job");
    expect(job.length).toBe(reagents.length);
    expect(job.findIndex((r) => r.group === "change")).toBeGreaterThan(job.findLastIndex((r) => r.group === "ring"));
    const az = sortReagents(reagents, "az").map((r) => r.text);
    expect(az).toEqual([...az].sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base" })));
    expect(moveStep(["a", "b", "c"], 0, 1)).toEqual(["b", "a", "c"]);
    expect(moveStep(["a", "b"], 0, -1)).toEqual(["a", "b"]);
  });
});

describe("the route question view", () => {
  it("renders the start, the target, a row per step and the one reagent list, with no answer shown", async () => {
    const { createElement } = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { RouteQuestion } = await import("../beats/route/RouteQuestion");
    for (const spec of specs) {
      const html = renderToStaticMarkup(createElement(RouteQuestion, { spec, explanation: "x" }));
      expect(html.match(/data-route-step=/g)?.length, spec.id).toBe(spec.steps);
      expect(html.match(/data-reagent=/g)?.length, spec.id).toBe(spec.reagents.length);
      expect(html, spec.id).toContain(spec.states[spec.goal]!.name!);
      expect(html, spec.id).not.toContain("answer-tray");
    }
  });
});
