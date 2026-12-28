/** "Meet the molecules" (owner, 28 Dec 2026): every reaction's cards and its one question, read from its own data. */
import { describe, expect, it } from "vitest";
import { SANDBOX_MECHANISMS } from "../sandbox/mechanismQuestion";
import { hasMet, markMet, meetFor } from "../sandbox/meet/meetModel";

const meets = SANDBOX_MECHANISMS.map((m) => ({ m, meet: meetFor(m) }));
if (process.env.SHOW_MEET === "1") {
  for (const { m, meet } of meets) console.log(`${m.id} | ask ${meet?.ask === null ? "none" : `${meet?.ask.giver} -> ${meet?.ask.taker}`}\n${meet?.cards.map((c) => `   ${c.name}: ${c.facts.join(" / ")}`).join("\n")}`);
}

describe("meet the molecules", () => {
  it("names every starting molecule of every reaction, each once", () => {
    for (const { m, meet } of meets) {
      expect(meet, m.id).not.toBeNull();
      const names = meet!.cards.map((c) => c.name);
      expect(new Set(names).size, m.id).toBe(names.length);
      for (const c of meet!.cards) expect(c.facts.length, `${m.id} ${c.name}`).toBeLessThanOrEqual(2);
    }
  });

  it("asks only about molecules on the cards, and never when a molecule reacts with itself", () => {
    for (const { m, meet } of meets) {
      if (meet!.ask === null) continue;
      const names = meet!.cards.map((c) => c.name);
      expect(names, m.id).toContain(meet!.ask.giver);
      expect(names, m.id).toContain(meet!.ask.taker);
      expect(meet!.ask.giver).not.toBe(meet!.ask.taker);
    }
    expect(meets.find((x) => x.m.id === "electrocyclic-hexatriene")!.meet!.ask).toBeNull();
    expect(meets.find((x) => x.m.id === "diels-alder-butadiene-acrolein")!.meet!.ask).toBeNull();
  });

  it("knows who gives in reactions a student will check it against", () => {
    const ask = (id: string) => meets.find((x) => x.m.id === id)!.meet!.ask;
    expect(ask("sn2-bromomethane-hydroxide")).toEqual({ giver: "hydroxide", taker: "bromomethane" });
    expect(ask("eas-bromination-benzene")).toEqual({ giver: "bromine (Br₂)", taker: "iron(III) bromide (FeBr₃)" });
    expect(ask("grignard-acetone")).toEqual({ giver: "the Grignard reagent CH₃MgBr", taker: "acetone" });
  });

  it("introduces the ring that joins in step 2, and never more than four molecules unless the start has more", () => {
    const eas = meets.find((x) => x.m.id === "eas-bromination-benzene")!.meet!;
    expect(eas.cards.map((c) => [c.step, c.name])).toEqual([[0, "bromine (Br₂)"], [0, "iron(III) bromide (FeBr₃)"], [1, "benzene"]]);
    for (const { m, meet } of meets) expect(meet!.cards.length, m.id).toBeLessThanOrEqual(Math.max(4, m.steps[0]!.from.species.length));
  });

  it("pops up once for each reaction", () => {
    const kept = new Map<string, string>();
    const storage = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) };
    expect(hasMet("a", storage)).toBe(false);
    markMet("a", storage);
    markMet("b", storage);
    markMet("a", storage);
    expect([hasMet("a", storage), hasMet("b", storage), hasMet("c", storage)]).toEqual([true, true, false]);
  });
});
