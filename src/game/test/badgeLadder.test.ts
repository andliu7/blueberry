// @vitest-environment jsdom
// @vitest-environment-options {"url": "http://localhost/?flags="}
/**
 * The ten badges on Me: every top number is reachable with today's content,
 * past work counts, nothing moves down, a badge pays nothing, and the third
 * star gives Bloom a hat he can wear.
 */
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { deriveEconomy, type EconomyEvent } from "@blueberry/economy";
import { adoptDevice, swapDeviceRecords } from "../app/deviceRecords";
import { OWNER_KEY } from "../app/progressSync";
import { parseHash } from "../app/routes";
import { CARD_LOG_KEY, EMPTY_CARD_LOG, noteCardWorked, readCardLog } from "../cards/cardLog";
import { rateCard, startCard } from "../cards/scheduler";
import { DECKS_KEY } from "../cards/store";
import { PATHWAY_UNITS, checkpointNodeId, hasChallengeRun } from "../demo/pathwayMap";
import { noteSecondDrawing } from "../beats/lessonRounds";
import { BADGE_HATS, DEVICE_OWNER_KEY } from "../mascot/bloomHats";
import HatArt from "../mascot/hats/HatArt";
import { HAT_NAMES } from "../mascot/hats/hatNames";
import { MISTAKE_CAP, MISTAKE_KEY, createMistakeBank, mistakeBank } from "../mistakes/mistakeBank";
import { readDaily, saveDaily } from "../reactions/daily";
import { MECH_PROGRESS_KEY, markDrawing, readProgress, withDrawing } from "../sandbox/mechanismProgress";
import { SANDBOX_MECHANISMS } from "../sandbox/mechanismQuestion";
import { canTurnGold } from "../tabs/pathway/gold";
import { BadgeList, namesOf } from "../tabs/me/BadgeList";
import { BADGES, COURSE_LESSONS, NOTHING_YET, badgesFrom, closestFirst, countAll, hatsEarned, newSince, raise, studyDays, type BadgeId, type Counts } from "../tabs/me/badgeLadder";
import { badgeLinks } from "../tabs/me/badgeLinks";
import { useSection } from "../tabs/me/useSection";
import { BADGE_KEY, countLadder, noteFix, readLadder, saveLadder } from "../tabs/me/badgeStore";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const DEVICE = { soloReactions: 0, fixedMistakes: 0, dailyReactions: 0, cardLog: EMPTY_CARD_LOG, days: [] as readonly string[] };
const base = (day = "2026-10-14") => ({ at: `${day}T10:00:00.000Z`, tz: "UTC" });
const clear = (nodeId: string, day?: string): EconomyEvent => ({ ...base(day), kind: "node_cleared", nodeId, nodeKind: "concept", flawless: false, stepsInOneSitting: 1, spine: true, difficulty: 3 });
const playable = PATHWAY_UNITS.flatMap((unit) => unit.nodes).filter((node) => node.playable !== undefined);
const main = playable.filter((node) => node.kind !== "branch").map((node) => node.id);
const side = playable.filter((node) => node.kind === "branch").map((node) => node.id);
const top = (id: BadgeId) => BADGES.find((badge) => badge.id === id)!.steps[2].need;
const count = (journal: readonly EconomyEvent[], device = DEVICE) => countAll(journal, 0, device);
const badge = (counts: Counts, id: BadgeId) => badgesFrom(raise(NOTHING_YET, counts)).find((one) => one.id === id)!;

describe("the ladder", () => {
  it("is ten badges of three rising steps, each with its own hat", () => {
    expect(BADGES).toHaveLength(10);
    expect(new Set(BADGES.map((one) => one.hat))).toEqual(new Set(BADGE_HATS));
    for (const { steps } of BADGES) expect(steps[0].need < steps[1].need && steps[1].need < steps[2].need).toBe(true);
  });

  it("asks for no more than today's content holds", () => {
    expect(top("fresh")).toBe(main.length);
    expect(top("bond")).toBeLessThanOrEqual(SANDBOX_MECHANISMS.length);
    expect(top("gold")).toBeLessThanOrEqual(playable.filter((node) => canTurnGold(node.id)).length);
    expect(top("side")).toBeLessThanOrEqual(side.length);
    expect(top("second")).toBeLessThanOrEqual(MISTAKE_CAP);
  });

  it("reaches the XP top inside the course: every main lesson once, and a Challenge on each that has one", () => {
    const at = "2026-10-14T10:00:00.000Z";
    const challenges = PATHWAY_UNITS.flatMap((unit) => unit.nodes).filter((node) => node.kind !== "branch" && hasChallengeRun(node));
    const journal: EconomyEvent[] = [...main, ...side].map((id) => clear(id)).concat(challenges.map((node) => ({ ...base(), kind: "challenge_passed", nodeId: node.id })));
    expect(deriveEconomy(journal, at).xp.total).toBeGreaterThanOrEqual(top("activation"));
  });
});

describe("what counts", () => {
  it("counts a main lesson once, however often it is replayed, and never a side quest, an old topic lesson, a unit check or a preview", () => {
    const journal = [clear(main[0]!), clear(main[0]!), clear(side[0]!), clear("lesson:sn2"), clear(checkpointNodeId("u1")), clear("no-such-stop"), { ...clear(main[1]!), at: "1970-01-01T00:00:00.000Z" }];
    expect(count(journal)).toMatchObject({ lessons: 1, sideQuests: 1 });
  });

  it("finishes Fresh Picked on the last main lesson, with side quests standing in for none", () => {
    const almost = [...main.slice(1), ...side].map((id) => clear(id));
    expect(badge(count(almost), "fresh")).toMatchObject({ earned: 2, value: COURSE_LESSONS - 1, target: COURSE_LESSONS });
    expect(badge(count([...almost, clear(main[0]!)]), "fresh").earned).toBe(3);
    // The number on the row goes on from where the last star left it, side quests or not.
    const at = (n: number) => badge(count([...main.slice(0, n), ...side].map((id) => clear(id))), "fresh").value;
    expect([at(49), at(50), at(51)]).toEqual([49, 50, 51]);
  });

  it("counts lessons tested out of, gold lessons once each, presents once each and every card graded", () => {
    const [gold, plain] = playable.filter(hasChallengeRun).map((node) => node.id) as [string, string];
    const journal: EconomyEvent[] = [
      { ...base(), kind: "tested_out", testId: "t", nodeIds: [gold, plain] },
      { ...base(), kind: "challenge_passed", nodeId: gold },
      { ...base(), kind: "challenge_passed", nodeId: gold },
      { ...base(), kind: "chest_opened", chestId: "a" },
      { ...base(), kind: "chest_opened", chestId: "a" },
      { ...base(), kind: "cards_reviewed", graded: 12 },
      { ...base(), kind: "cards_reviewed", graded: 9 },
    ];
    expect(count(journal)).toMatchObject({ lessons: 2, goldLessons: 1, chests: 1, cards: 21 });
  });

  it("counts days studied in total, gaps included, and not days the app was only opened", () => {
    const journal: EconomyEvent[] = [clear("a", "2026-10-01"), clear("b", "2026-10-01"), clear("c", "2026-10-20"), { ...base("2026-10-05"), kind: "chest_earned", source: "daily_gift" }, { ...base("2026-10-06"), kind: "settings", examDate: null }];
    expect(studyDays(journal)).toEqual(["2026-10-01", "2026-10-20"]);
    expect(count(journal).studyDays).toBe(2);
  });

  it("counts a day spent only on drawings, the Reaction of the Day or Mistakes, once", () => {
    const journal = [clear("a", "2026-10-01")];
    expect(count(journal, { ...DEVICE, days: ["2026-10-01", "2026-10-02", "2026-10-02"] }).studyDays).toBe(2);
    // Drawing one reaction again on a later day keeps the earlier day.
    const noon = (d: number) => new Date(2026, 9, d, 12).getTime();
    const first = withDrawing({ v: 1, byId: {} }, "m", { helped: false, misses: 0 }, noon(3));
    const again = withDrawing(withDrawing(first, "m", { helped: true, misses: 1 }, noon(4)), "m", { helped: true, misses: 0 }, noon(5));
    expect(again.byId["m"]!.days).toEqual(["2026-10-03", "2026-10-04", "2026-10-05"]);
  });

  it("counts a present saved as a lesson, before presents had their own event, and only once", () => {
    const old = clear("u8-quiz-a-chest");
    expect(count([old, { ...base(), kind: "chest_opened", chestId: "u8-quiz-a-chest" }])).toMatchObject({ chests: 1, lessons: 0 });
  });

  it("adds no XP and no coins: nothing in the economy knows a badge exists", async () => {
    const economy = await import("@blueberry/economy");
    expect(Object.keys(economy).filter((name) => /badge|achievement/i.test(name))).toEqual([]);
  });

  it("counts every reaction drawn to the end with no help, wrong arrows or not, and the same one once", () => {
    window.localStorage.clear();
    const solo = () => countLadder(readLadder(), [], 0).best.counts.soloReactions;
    markDrawing("m1", { helped: true, misses: 0 });
    expect(solo()).toBe(0);
    markDrawing("m1", { helped: false, misses: 1 });
    expect(solo()).toBe(1);
    // A wrong arrow still leaves the Sandbox card empty.
    expect(readProgress().byId["m1"]!.soloAt).toBeUndefined();
    noteSecondDrawing("wolff-extrusion", [{ misses: 0, helped: true }]);
    expect(solo()).toBe(1);
    noteSecondDrawing("wolff-extrusion", [{ misses: 2, helped: false }]);
    noteSecondDrawing("wolff-extrusion", [{ misses: 0, helped: false }]);
    expect(solo()).toBe(2);
    // The lesson's own drawing of a reaction the Sandbox has too.
    noteSecondDrawing("seq-snar", [{ misses: 1, helped: false }]);
    markDrawing("snar-4-fluoronitrobenzene-methoxide", { helped: false, misses: 0 });
    expect(solo()).toBe(3);
    // A clean drawing saved before the new mark existed.
    window.localStorage.setItem(MECH_PROGRESS_KEY, JSON.stringify({ v: 1, byId: { old: { status: "done", at: 1, soloAt: 1 } } }));
    expect(solo()).toBe(3);
  });

  it("still counts a question fixed once and missed again", () => {
    const bank = createMistakeBank(null);
    const miss = [{ id: "q", kind: "mcq", node: "n" }] as const;
    bank.record(miss);
    bank.markFixed("mcq:q");
    bank.record(miss);
    bank.record(miss);
    expect(bank.getSnapshot().entries[0]).toMatchObject({ fixedAt: null, fixedBefore: true, misses: 3 });
  });
});

describe("flashcards", () => {
  const at = (d: number, hour = 12) => new Date(2026, 9, d, hour);
  const total = (journal: readonly EconomyEvent[] = []) => count(journal, { ...DEVICE, cardLog: readCardLog(undefined, at(9)) }).cards;
  const run = (d: number, graded: number): EconomyEvent => ({ at: at(d).toISOString(), tz: Intl.DateTimeFormat().resolvedOptions().timeZone, kind: "cards_reviewed", graded });
  beforeEach(() => window.localStorage.clear());

  it("counts a card once a day in each study mode", () => {
    for (const mode of ["flashcards", "flashcards", "test"] as const) noteCardWorked(mode, "a", at(1));
    noteCardWorked("flashcards", "b", at(1));
    noteCardWorked("flashcards", "a", at(2));
    expect(total()).toBe(4);
    expect(Object.keys(readCardLog().days)).toEqual(["2026-10-01", "2026-10-02"]);
  });

  it("does not count a finished review run twice, and keeps runs journalled before the record began", () => {
    for (const id of ["a", "b", "c"]) noteCardWorked("review", id, at(5));
    // The run told the coins 2, because one card was not due. The day before is the journal's alone.
    expect(total([run(4, 7), run(5, 2)])).toBe(10);
  });

  it("counts cards rated before the record existed, and the days they were rated on", () => {
    const rated = rateCard(startCard("a", at(3)), "good", at(3));
    window.localStorage.setItem(DECKS_KEY, JSON.stringify({ snapshot: { review: { a: rated, b: startCard("b", at(3)) } } }));
    expect(total()).toBe(1);
    expect(countLadder(readLadder(), [], 0).days).toContain("2026-10-03");
    // The old rating is frozen: rating it again adds one, not two.
    noteCardWorked("review", "a", at(6));
    expect(total()).toBe(2);
  });

  it("gives another account none of them, though the saved cards stay on the device", () => {
    const rated = rateCard(startCard("a", at(3)), "good", at(3));
    window.localStorage.setItem(DECKS_KEY, JSON.stringify({ snapshot: { review: { a: rated } } }));
    window.localStorage.setItem(DEVICE_OWNER_KEY, "ben");
    swapDeviceRecords("ann", "ben", window.localStorage);
    expect(total()).toBe(0);
    window.localStorage.setItem(DEVICE_OWNER_KEY, "ann");
    swapDeviceRecords("ben", "ann", window.localStorage);
    expect(total()).toBe(1);
    expect(window.localStorage.getItem(CARD_LOG_KEY)).not.toBe("{}");
  });
});

describe("never down", () => {
  const high = { ...count([]), lessons: 60, xp: 1200, chests: 4 };

  it("keeps the highest count and step when a record shrinks", () => {
    const best = raise(raise(NOTHING_YET, high), count([]));
    expect(best.counts).toMatchObject({ lessons: 60, xp: 1200, chests: 4 });
    expect(best.steps).toMatchObject({ fresh: 2, activation: 2, unboxing: 1 });
  });

  it("keeps a finished badge when the course grows past the count", () => {
    const [fresh] = badgesFrom({ counts: { lessons: COURSE_LESSONS - 10 }, steps: { fresh: 3 } });
    expect(fresh).toMatchObject({ earned: 3, value: COURSE_LESSONS, target: COURSE_LESSONS });
  });

  it("is kept per account, and the first account takes what was made signed out even if it never opens Me", () => {
    const map = new Map<string, string>();
    const storage = { getItem: (key: string) => map.get(key) ?? null, setItem: (key: string, value: string) => void map.set(key, value) };
    saveLadder({ best: raise(NOTHING_YET, high), seen: null }, storage);
    map.set(DEVICE_OWNER_KEY, "ann");
    adoptDevice("ann", storage);
    map.set(DEVICE_OWNER_KEY, "ben");
    expect(readLadder(storage)).toMatchObject({ best: NOTHING_YET, seen: null });
    map.set(DEVICE_OWNER_KEY, "ann");
    expect(readLadder(storage).best.counts.xp).toBe(1200);
    map.set(BADGE_KEY, "{broken");
    expect(readLadder(storage).best).toEqual(NOTHING_YET);
  });

  it("hands the device records over with the account, and gives them back", () => {
    window.localStorage.clear();
    mistakeBank.reload();
    const owner = (id: string, from: string) => {
      window.localStorage.setItem(DEVICE_OWNER_KEY, id);
      swapDeviceRecords(from, id, window.localStorage);
    };
    markDrawing("m1", { helped: false, misses: 0 });
    saveDaily("2026-10-02", { id: "m1", marks: ["first"] });
    noteSecondDrawing("wolff-extrusion", [{ misses: 1, helped: false }]);
    mistakeBank.record([{ id: "q", kind: "mcq", node: "n" }]);
    mistakeBank.markFixed("mcq:q");
    const ann = countLadder(readLadder(), [], 0);
    expect(ann.best.counts).toMatchObject({ soloReactions: 2, dailyReactions: 1, fixedMistakes: 1, studyDays: 2 });
    owner("ben", "ann");
    expect(countLadder(readLadder(), [], 0).best.counts).toMatchObject({ soloReactions: 0, dailyReactions: 0, fixedMistakes: 0, studyDays: 0 });
    markDrawing("m2", { helped: true, misses: 0 });
    owner("ann", "ben");
    expect(countLadder(readLadder(), [], 0).best.counts).toEqual(ann.best.counts);
    owner("ben", "ann");
    expect(Object.keys(readProgress().byId)).toEqual(["m2"]);
    expect(readDaily()).toEqual({});
  });

  it("still moves Second Attempt after the bank has dropped an old fix", () => {
    window.localStorage.clear();
    const fixed = (id: string) => ({ key: `mcq:${id}`, id, kind: "mcq", node: "n", at: "2026-10-01T10:00:00Z", misses: 1, why: null, fixedAt: "2026-10-01T10:00:00Z" });
    const bank = (...ids: string[]) => {
      window.localStorage.setItem(MISTAKE_KEY, JSON.stringify(ids.map(fixed)));
      mistakeBank.reload();
    };
    bank("a", "b");
    const before = countLadder(readLadder(), [], 0);
    bank("b", "c");
    expect(countLadder(before, [], 0).best.counts.fixedMistakes).toBe(3);
  });

  it("counts a fix the bank drops before Me is ever opened", () => {
    window.localStorage.clear();
    mistakeBank.reload();
    mistakeBank.record([{ id: "old", kind: "mcq", node: "n" }]);
    mistakeBank.markFixed("mcq:old");
    noteFix();
    mistakeBank.record(Array.from({ length: MISTAKE_CAP }, (_unused, i) => ({ id: `q${i}`, kind: "mcq" as const, node: "n" })));
    expect(mistakeBank.getSnapshot().entries.some((entry) => entry.key === "mcq:old")).toBe(false);
    expect(countLadder(readLadder(), [], 0).best.counts).toMatchObject({ fixedMistakes: 1, studyDays: 1 });
  });

  it("names the account key the journal's sync uses", () => {
    expect(DEVICE_OWNER_KEY).toBe(OWNER_KEY);
  });
});

describe("the closest three", () => {
  it("puts the nearest first, leaves finished badges out, and loses none", () => {
    const badges = badgesFrom(raise(NOTHING_YET, { ...count([]), chests: 100, xp: 90, cards: 10, studyDays: 1 }));
    const { closest, rest } = closestFirst(badges);
    expect(closest.map((one) => one.id)).toEqual(["activation", "flip", "steady"]);
    expect(rest).toHaveLength(7);
    expect(rest.map((one) => one.id)).toContain("unboxing");
  });

  it("starts a new student on the first three in the list", () => {
    expect(closestFirst(badgesFrom(NOTHING_YET)).closest.map((one) => one.id)).toEqual(["fresh", "bond", "gold"]);
  });

  it("leads with what is new: every finished badge, then a new star", () => {
    const badges = badgesFrom(raise(NOTHING_YET, { ...count([]), chests: 100, cards: 2000, xp: 100, studyDays: 2 }));
    const of = (...ids: BadgeId[]) => badges.filter((one) => ids.includes(one.id));
    expect(closestFirst(badges, of("unboxing")).closest.map((one) => one.id)).toEqual(["unboxing", "steady", "activation"]);
    expect(closestFirst(badges, of("activation", "unboxing", "flip")).closest.map((one) => one.id)).toEqual(["flip", "unboxing", "activation"]);
    const done = badges.map((one) => ({ ...one, earned: 3 }));
    // Six hats at once still show three rows, and the other three lead the rest.
    const split = closestFirst(done, done.slice(4));
    expect(split.closest).toEqual(done.slice(4, 7));
    expect(split.rest.slice(0, 3)).toEqual(done.slice(7));
  });

  it("says what is new since the last look, and only a waiting hat on the first one", () => {
    const badges = badgesFrom(raise(NOTHING_YET, { ...count([]), chests: 100, xp: 100, cards: 20 }));
    expect(newSince(badges, null).map((one) => one.id)).toEqual(["unboxing"]);
    expect(namesOf(newSince(badges, { flip: 1 }))).toBe("Activation Energy and Unboxing");
    expect(namesOf(newSince(badges, {}))).toBe("Flip Reaction, Activation Energy and 1 more");
  });
});

describe("the hats", () => {
  beforeEach(() => {
    vi.resetModules();
    window.localStorage.clear();
  });

  it("are drawn and named, with no ids to collide", () => {
    for (const hat of BADGE_HATS) {
      const svg = renderToStaticMarkup(createElement(HatArt, { hat }));
      expect(svg).toMatch(/<(path|ellipse)/);
      expect(svg).not.toMatch(/ id=|url\(|filter/);
      expect(HAT_NAMES[hat].name).not.toBe("");
    }
  });

  it("earned signed out go to the first account, and never to the next one", async () => {
    let hats = await import("../mascot/bloomHats");
    hats.noteBadgeHats(["bow"]);
    window.localStorage.setItem(DEVICE_OWNER_KEY, "ann");
    hats.adoptHats("ann");
    expect(JSON.parse(window.localStorage.getItem("blueberry.bloom.hat.v1")!)).toMatchObject({ badges: ["bow"], owner: "ann" });
    window.localStorage.setItem(DEVICE_OWNER_KEY, "ben");
    vi.resetModules();
    hats = await import("../mascot/bloomHats");
    hats.pickHat("bow");
    expect(JSON.parse(window.localStorage.getItem("blueberry.bloom.hat.v1")!).badges).toBeUndefined();
  });

  it("come from finished badges only, wait for Wear, and stay on after a reload", async () => {
    expect(hatsEarned(badgesFrom(raise(NOTHING_YET, { ...count([]), chests: 100, cards: 250 })))).toEqual(["bow"]);
    const hats = await import("../mascot/bloomHats");
    hats.pickHat("bow");
    expect(hats.wornHat({ pick: "bow", level: 1 })).toBeNull();
    expect(hats.wornHat({ pick: null, level: 1, badges: ["bow"] })).toBeNull();
    expect(hats.wornHat({ pick: "bow", level: 1, badges: ["bow"] })).toBe("bow");
    hats.noteBadgeHats(["bow"]);
    hats.noteLevel(4);
    expect(JSON.parse(window.localStorage.getItem("blueberry.bloom.hat.v1")!)).toEqual({ pick: "bow", level: 4, badges: ["bow"] });
  });
});

describe("on screen", () => {
  let root: Root | null = null;
  beforeEach(() => window.history.replaceState(null, "", "#/app/me"));
  afterEach(() => act(() => root?.unmount()));

  const show = (badges: ReturnType<typeof badgesFrom>, seen: Partial<Record<BadgeId, number>> | null, onSeen = vi.fn()) => {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    const draw = (now: typeof seen) => act(() => root!.render(createElement(BadgeList, { badges, links: badgeLinks([]), seen: now, onSeen })));
    draw(seen);
    return { host, draw, onSeen, rows: () => [...host.querySelectorAll<HTMLElement>("li")].map((li) => li.dataset["badge"]) };
  };
  const badges = badgesFrom(raise(NOTHING_YET, { ...count([]), chests: 100 }));

  it("puts a new hat and its Wear button first, holds them through this look, and drops them the next", () => {
    const first = show(badges, { unboxing: 2 });
    expect(first.host.textContent).toContain("New star: Unboxing. Bloom has a new hat.");
    expect(first.rows()[0]).toBe("unboxing");
    expect(first.host.querySelectorAll(".me-prize--key")).toHaveLength(1);
    // Me now says it was seen. The row must not vanish under the student.
    first.draw({ unboxing: 3 });
    expect(first.rows()[0]).toBe("unboxing");
    act(() => root!.unmount());
    const next = show(badges, { unboxing: 3 });
    expect(next.rows()).toEqual(["fresh", "bond", "gold"]);
    expect(next.host.textContent).not.toContain("New star");
  });

  it("links every unfinished row to where it is earned, and says which rows count on this device", () => {
    const { host } = show(badges, { unboxing: 3 });
    expect([...host.querySelectorAll("li a")].map((a) => a.getAttribute("href"))).toEqual(["#/app/pathway", "#/app/sandbox/mechanism", "#/app/pathway"]);
    expect(host.textContent).toContain("Bond Villain counts on this device only.");
    const links = badgeLinks([clear(main[0]!)]);
    expect(links.gold).toContain(`node=${main[0]}`);
    expect(side.some((id) => links.side.includes(`node=${id}`))).toBe(true);
    expect(parseHash(links.second).kind).toBe("mistakes");
  });

  it("opens the same list at the same row after Back, and fresh on a new visit", () => {
    vi.useFakeTimers();
    window.scrollBy = vi.fn() as unknown as typeof window.scrollBy;
    try {
      const first = show(badges, { unboxing: 3 });
      act(() => first.host.querySelector<HTMLButtonElement>("[aria-expanded]")!.click());
      act(() => first.host.querySelector<HTMLElement>('[data-badge="daily"] a h3')!.click());
      act(() => root!.unmount());
      window.history.replaceState(window.history.state, "", "#/app/me");
      const back = show(badges, { unboxing: 3 });
      act(() => vi.runAllTimers());
      expect(back.rows()).toHaveLength(10);
      expect(document.activeElement).toBe(back.host.querySelector('[data-badge="daily"] a'));
      act(() => root!.unmount());
      window.history.replaceState(null, "");
      expect(show(badges, { unboxing: 3 }).rows()).toHaveLength(3);
    } finally {
      vi.useRealTimers();
    }
  });

  it("keeps the open section in the address, and follows a link to another one", () => {
    const now: { section: string; pick: (id: string) => void } = { section: "", pick: () => {} };
    const Probe = () => {
      [now.section, now.pick] = useSection(["overview", "progress", "achievements"]);
      return null;
    };
    window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
    window.history.replaceState(null, "", "#/app/me?from=admin&focus=goal");
    root = createRoot(document.createElement("div"));
    act(() => root!.render(createElement(Probe)));
    expect(now.section).toBe("overview");
    act(() => now.pick("achievements"));
    expect(now.section).toBe("achievements");
    expect(window.location.hash).toBe("#/app/me?from=admin&section=achievements");
    const go = (hash: string) =>
      act(() => {
        window.history.replaceState(null, "", hash);
        window.dispatchEvent(new HashChangeEvent("hashchange"));
      });
    go("#/app/pathway");
    expect(now.section).toBe("achievements");
    go("#/app/me?section=progress");
    expect(now.section).toBe("progress");
    go("#/app/me");
    expect(now.section).toBe("overview");
  });

  it("shows three, then all ten on one tap with focus on the first new row, and marks the ladder as seen", () => {
    const { host, onSeen } = show(badges, { unboxing: 3 });
    expect(host.querySelectorAll("li")).toHaveLength(3);
    // Every hat still to come is named on the row, for a student who cannot hover.
    expect([...host.querySelectorAll(".me-prize-name")].map((one) => one.textContent)).toEqual(["Straw hat", "Bowler", "Gold laurel"]);
    const more = host.querySelector<HTMLButtonElement>("[aria-expanded]")!;
    act(() => more.click());
    expect(more.getAttribute("aria-expanded")).toBe("true");
    expect(host.querySelectorAll("li")).toHaveLength(10);
    expect(document.activeElement).toBe(host.querySelectorAll("li")[3]);
    expect(host.querySelectorAll(".me-prize--key")).toHaveLength(1);
    expect(onSeen).toHaveBeenCalledTimes(1);
  });
});
