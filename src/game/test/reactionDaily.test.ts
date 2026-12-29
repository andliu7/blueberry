import { describe, expect, it } from "vitest";
import { dayKey, dayLabel, marksFrom, reactionForDay, readDaily, saveDaily, shareText } from "../reactions/daily";
import { cardGroups } from "../reactions/collection";
import { SANDBOX_MECHANISMS } from "../sandbox/mechanismQuestion";

const arrows = (m: (typeof SANDBOX_MECHANISMS)[number]) => m.steps.reduce((n, s) => n + s.arrows.length, 0);
const day = (i: number) => dayKey(new Date(2026, 11, 28 + i));

describe("Reaction of the Day", () => {
  it("gives one reaction a day, the same one every time it is asked", () => {
    for (let i = 0; i < 400; i++) expect(reactionForDay(SANDBOX_MECHANISMS, day(i)).id).toBe(reactionForDay(SANDBOX_MECHANISMS, day(i)).id);
  });

  it("gets harder through the week, starting on Monday", () => {
    // 28 Dec 2026 is a Monday.
    for (let week = 0; week < 20; week++) {
      const counts = Array.from({ length: 7 }, (_, d) => arrows(reactionForDay(SANDBOX_MECHANISMS, day(week * 7 + d))));
      expect(counts).toEqual([...counts].sort((a, b) => a - b));
    }
  });

  it("uses every reaction before the year is out, and none twice within nine weeks", () => {
    const seen = new Map<string, number>();
    for (let i = 0; i < 364; i++) {
      const id = reactionForDay(SANDBOX_MECHANISMS, day(i)).id;
      if (seen.has(id)) expect(i - seen.get(id)!).toBeGreaterThanOrEqual(63);
      seen.set(id, i);
    }
    expect(seen.size).toBe(SANDBOX_MECHANISMS.length);
  });

  it("keeps the first result of a day", () => {
    const kept = new Map<string, string>();
    const storage = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) };
    saveDaily("2026-12-28", { id: "a", marks: ["helped"] }, storage);
    expect(saveDaily("2026-12-28", { id: "a", marks: ["first"] }, storage).marks).toEqual(["helped"]);
    expect(Object.keys(readDaily(storage))).toEqual(["2026-12-28"]);
  });

  it("shares the squares and never the reaction", () => {
    expect(dayLabel("2026-12-28")).toBe("Mon 28 Dec");
    const marks = marksFrom([{ misses: 0, helped: false }, { misses: 1, helped: false }, { misses: 0, helped: true }]);
    const text = shareText("2026-12-28", marks, "https://example.test/#/app/pathway/reactions");
    expect(text).toContain("\u{1F7E6}\u{1F7E8}\u{1F7E8}");
    const m = reactionForDay(SANDBOX_MECHANISMS, "2026-12-28");
    for (const word of [m.id, m.name, m.title]) expect(text).not.toContain(word);
  });
});

describe("the collection", () => {
  it("has a card for every reaction, empty until it is drawn clean and unhelped", () => {
    const [first, second, third] = SANDBOX_MECHANISMS;
    const at = 1_800_000_000_000;
    const groups = cardGroups(SANDBOX_MECHANISMS, {
      v: 1,
      byId: {
        [first!.id]: { status: "done", at, helpedAt: at },
        [second!.id]: { status: "done", at, helpedAt: at, soloAt: at },
        [third!.id]: { status: "done", at, helpedAt: at, soloAt: at, goldAt: at },
      },
    });
    const cards = groups.flatMap((g) => g.cards);
    expect(cards).toHaveLength(SANDBOX_MECHANISMS.length);
    const by = (id: string) => cards.find((c) => c.mech.id === id)!;
    expect(by(first!.id)).toMatchObject({ state: "empty", started: true, goldFrom: null });
    expect(by(second!.id)).toMatchObject({ state: "filled", goldFrom: new Date(at + 7 * 86_400_000).setHours(0, 0, 0, 0) });
    expect(by(third!.id)).toMatchObject({ state: "gold", goldFrom: null });
    expect(groups.reduce((n, g) => n + g.have, 0)).toBe(2);
  });
});
