// @vitest-environment jsdom

/**
 * Bloom's in-between beats (mascot/transitions/), gauntlet 30 Nov, piece D.
 *
 * Round 2 (judges: "a speed bump they will learn to tap past"): only the
 * rare, big moments block, for at most 400 ms, over a see-through scrim; the
 * frequent ones are cues that never block; every caption carries real context.
 *
 * 1. The timing contract: takeovers under TRANSITION.takeoverMaxMs, faces in
 *    order inside the beat, cue motion under cueMotionMs.
 * 2. The face changes in every beat (the last judges: "it never did").
 * 3. The stylesheet types no time and no curve, paints flat, and has a
 *    reduced-motion branch by prop, by the site's attribute and by the query.
 * 4. Mounted: faces change on time, the beat ends once, a tap or a key skips
 *    it, reduced motion lands on the last face and ends on the crossfade, a
 *    wait never ends by itself, a held frame never ends.
 * 5. The wiring: PartsLesson plays them, the gallery and the Bible list them.
 */
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { REDUCED_CROSSFADE_MS, TRANSITION } from "../mascot/bloomMotion";
import { BIBLE_ROWS } from "../mascot/bloomBible";
import { BloomTransition, BloomWait, CUE_DOCK_BELOW, cueDockTop } from "../mascot/transitions/BloomTransition";
import { TRANSITIONS, TRANSITION_IDS, blocks, faceAt, lookFor, settledFace, type TransitionId } from "../mascot/transitions/bloomTransitions";
import { HOOK_MAX, beatForScreen, dailyGoalLine, partOrder, partWords, retryWords, ruleHook, scoreOf, startWords, wrapReport } from "../mascot/transitions/lessonBeats";
import { keyFrameMs, sampleWords } from "../mascot/transitions/TransitionsGallery";
import { takeoverSizePx } from "../mascot/transitions/BloomTransition";
import { U1_LESSON_PARTS } from "../content/u1/lessonParts";
import type { LessonParts } from "../beats/parts/types";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const here = dirname(fileURLToPath(import.meta.url));
const read = (rel: string) => readFileSync(resolve(here, rel), "utf8");
const cssRules = read("../mascot/transitions/bloom-transitions.css").replace(/\/\*[\s\S]*?\*\//g, "");
const timed = TRANSITION_IDS.filter((id) => TRANSITIONS[id].totalMs !== null);

describe("the in-between beats' timing contract", () => {
  it("blocks the screen only for the rare, big moments, and never past 400 ms", () => {
    expect(TRANSITION.takeoverMaxMs).toBeLessThanOrEqual(400);
    expect(TRANSITION_IDS.filter(blocks)).toEqual(["lessonStart", "unitUnlock"]);
    for (const id of TRANSITION_IDS.filter(blocks)) expect(TRANSITIONS[id].totalMs).toBeLessThanOrEqual(TRANSITION.takeoverMaxMs);
    // The frequent moves are cues: next part, fresh try, leaving, a reaction running.
    for (const id of ["nextPart", "retry", "quit", "reacting"] as const) expect(TRANSITIONS[id].layout).toBe("cue");
    // A cue's motion over content stays short.
    expect(TRANSITION.cueInMs).toBeLessThanOrEqual(TRANSITION.cueMotionMs);
    expect(TRANSITION.cueMotionMs).toBeLessThanOrEqual(300);
    expect(TRANSITION.tabTotalMs).toBeLessThanOrEqual(700);
  });

  it("leaves room for a blend between faces", () => {
    expect(TRANSITION.blendMs).toBeGreaterThan(0);
    for (const id of TRANSITION_IDS) {
      const t = TRANSITIONS[id].faces.map((f) => f.atMs);
      for (let i = 1; i < t.length; i++) expect((t[i] as number) - (t[i - 1] as number)).toBeGreaterThanOrEqual(50);
    }
  });

  it("draws a takeover's Bloom big: about 38% of the screen's short side", () => {
    expect(takeoverSizePx(390, 844)).toBe(Math.round(390 * 0.38));
    expect(takeoverSizePx(1280, 720)).toBe(274);
    expect(takeoverSizePx(200, 300)).toBe(140);
    expect(takeoverSizePx(4000, 3000)).toBe(300);
  });

  it("gives each beat its own prop, so the beats stop looking alike", () => {
    expect(TRANSITIONS.lessonStart.prop).toBe("book");
    expect(TRANSITIONS.nextPart.prop).toBe("sign");
    expect(TRANSITIONS.retry.prop).toBe("pencil");
    expect(TRANSITIONS.unitUnlock.prop).toBe("lock");
    expect(TRANSITIONS.reacting.prop).toBe("flask");
  });

  it("starts every beat on a face at 0 and changes faces in order, inside the beat", () => {
    for (const id of TRANSITION_IDS) {
      const s = TRANSITIONS[id];
      expect(s.faces[0]?.atMs).toBe(0);
      const times = s.faces.map((f) => f.atMs);
      expect([...times].sort((a, b) => a - b)).toEqual(times);
      const end = s.totalMs ?? TRANSITION.waitSwapMs * 2;
      for (const t of times) expect(t).toBeLessThan(end);
      if (s.totalMs !== null) expect(times[times.length - 1]).toBeLessThanOrEqual(s.totalMs - (s.layout === "cue" ? TRANSITION.cueInMs : TRANSITION.outMs));
    }
  });

  it("only one beat is a wait, and it hides long enough that a fast load shows nothing", () => {
    expect(TRANSITION_IDS.filter((id) => TRANSITIONS[id].totalMs === null)).toEqual(["wait"]);
    expect(TRANSITION.waitShowAfterMs).toBeGreaterThanOrEqual(150);
  });

  it("frames the reaction's bubbles inside the beat", () => {
    const lastBubbleEnds = 3 * TRANSITION.bubbleStaggerMs + TRANSITION.bubbleMs;
    expect(lastBubbleEnds).toBeLessThanOrEqual(TRANSITION.reactTotalMs - TRANSITION.cueInMs);
    expect(TRANSITION.unlockPopAtMs).toBeLessThan(TRANSITION.unlockCheerAtMs + 1);
  });
});

describe("Bloom's face changes with the moment", () => {
  it("wears at least two different faces in every beat", () => {
    for (const id of TRANSITION_IDS) expect(new Set(TRANSITIONS[id].faces.map((f) => f.mood)).size).toBeGreaterThanOrEqual(2);
  });

  it("lands each beat on a face that fits it", () => {
    expect(settledFace("lessonStart").mood).toBe("reading");
    expect(settledFace("nextPart").mood).toBe("focused");
    expect(settledFace("retry").mood).toBe("focused");
    expect(settledFace("unitUnlock").mood).toBe("cheer");
    expect(settledFace("quit").mood).toBe("calm");
    expect(settledFace("reacting").mood).toBe("excited");
    expect(settledFace("wait").mood).toBe("thinking");
  });

  it("never shows a sad or stressed face between moments (no guilt beats)", () => {
    for (const id of TRANSITION_IDS) for (const f of TRANSITIONS[id].faces) expect(["sad", "stressed"]).not.toContain(f.mood);
  });

  it("reads the face for any moment, and loops the wait", () => {
    expect(faceAt("lessonStart", 0).mood).toBe("excited");
    expect(faceAt("lessonStart", TRANSITION.startLandAtMs).mood).toBe("happy");
    expect(faceAt("lessonStart", 10_000).mood).toBe("reading");
    expect(faceAt("wait", 0).mood).toBe("thinking");
    expect(faceAt("wait", TRANSITION.waitSwapMs).mood).toBe("reading");
    expect(faceAt("wait", TRANSITION.waitSwapMs * 2).mood).toBe("thinking");
  });

  it("looks toward the new tab on a tab glance", () => {
    expect(lookFor(faceAt("tabGlance", 0), -1)?.x).toBeLessThan(0);
    expect(lookFor(faceAt("tabGlance", 0), 1)?.x).toBeGreaterThan(0);
  });

  it("no two lesson beats wear the same faces in the same order", () => {
    const seq = (id: TransitionId) => TRANSITIONS[id].faces.map((f) => f.mood).join(">");
    const lesson = ["lessonStart", "nextPart", "retry", "unitUnlock"] as const;
    expect(new Set(lesson.map(seq)).size).toBe(lesson.length);
  });

  it("freezes the overview on each beat's last face", () => {
    for (const id of timed) expect(faceAt(id, keyFrameMs(id))).toBe(settledFace(id));
  });
});

describe("the lesson picks its beat", () => {
  it("plays next part between parts and fresh try on a new try", () => {
    expect(beatForScreen("starter", "learn")).toBe("nextPart");
    expect(beatForScreen("learn", "practice")).toBe("nextPart");
    expect(beatForScreen("starter", "practice")).toBe("nextPart");
    expect(beatForScreen("learn", "starter")).toBe("nextPart");
    expect(beatForScreen("notCleared", "practice")).toBe("retry");
  });

  it("leaves the end of a lesson to its own screens", () => {
    expect(beatForScreen("practice", "wrap")).toBeNull();
    expect(beatForScreen("practice", "notCleared")).toBeNull();
    expect(beatForScreen("wrap", "more")).toBeNull();
    expect(beatForScreen("notCleared", "learn")).toBeNull();
    expect(beatForScreen("learn", "learn")).toBeNull();
  });
});

describe("the beats say something useful", () => {
  const sample = U1_LESSON_PARTS["u1-rank-cation"] as LessonParts;
  const learnFirst = { ...sample, order: "learn-first" } as LessonParts;
  const starterFirst = { ...sample, order: "starter-first" } as LessonParts;

  it("orders the parts the way the lesson plays them", () => {
    expect(partOrder(starterFirst)).toEqual(["starter", "learn", "practice"]);
    expect(partOrder(learnFirst)).toEqual(["learn", "starter", "practice"]);
  });

  it("names the part, where it sits on the four-part bar, and what it asks", () => {
    const w = partWords(starterFirst, "learn");
    expect(w.line).toBe("Part 2 of 4: Learn");
    expect(w.badge).toBe("2/4");
    expect(partWords(learnFirst, "learn").line).toBe("Part 1 of 4: Learn");
    expect(partWords(starterFirst, "starter").sub).toMatch(/^\d+ guided steps? that lead to the rule\.$/);
    expect(partWords(starterFirst, "practice").sub).toMatch(/^Get [23] right to clear it\.$/);
  });

  it("opens a lesson on its own name, and says what the new try changes", () => {
    const s = startWords(starterFirst, "starter", "Rank carbocation stability");
    expect(s.line).toBe("Rank carbocation stability");
    expect(s.sub).toMatch(/^Part 1 of 4: Warm-up\. /);
    expect(startWords(starterFirst, "starter", null).line).toBe("Part 1 of 4: Warm-up");
    const r = retryWords(starterFirst, 2);
    expect(r.line).toBe("Try 2");
    expect(r.sub).toMatch(/idea you missed/);
  });

  it("never falls back to an empty caption in the gallery", () => {
    for (const id of TRANSITION_IDS) {
      if (id === "tabGlance") continue;
      const w = sampleWords(id);
      expect(w?.line.length).toBeGreaterThan(4);
      expect(w?.sub.length).toBeGreaterThan(10);
      for (const vague of ["Learn", "Reacting.", "Let's go.", "Fresh try.", "Loading."]) expect(w?.line).not.toBe(vague);
    }
  });
});

describe("the in-between beats' stylesheet", () => {
  it("types no duration and no curve of its own", () => {
    expect(cssRules).not.toMatch(/cubic-bezier\(/);
    expect(cssRules.match(/\b\d+(?:\.\d+)?m?s\b/g) ?? []).toEqual([]);
    const eases = cssRules.match(/var\(--[a-z-]*ease[a-z-]*\)/g) ?? [];
    expect(eases.length).toBeGreaterThan(0);
    for (const ease of eases) expect(ease).toMatch(/^var\(--bb-ease-(ui|out|spring|wipe)\)$/);
  });

  it("paints flat and uses no violet", () => {
    expect(cssRules).not.toMatch(/gradient\(/);
    expect(cssRules).not.toMatch(/blur\(/);
    expect(cssRules).not.toMatch(/#2742a5/i);
    expect(cssRules).not.toMatch(/#[0-9a-f]{3,6}\b/i);
  });

  it("stops all travel under reduced motion: by prop, by the site's attribute, by the query", () => {
    expect(cssRules).toMatch(/\.btx\[data-rm="1"\] \*,[\s\S]*?animation: none !important/);
    expect(cssRules).toMatch(/html\[data-motion="reduced"\] \.btx \*,[\s\S]*?animation: none !important/);
    expect(cssRules).toMatch(/@media \(prefers-reduced-motion: reduce\)[\s\S]*?\.btx \*,[\s\S]*?animation: none !important/);
    expect(cssRules).toMatch(/\.btx\[data-rm="1"\]\[data-layout="takeover"\] \{\s*animation: btx-fade-out var\(--btx-fade-ms\) linear both/);
  });

  it("lets every tap through a cue, and shows the screen through a takeover", () => {
    expect(cssRules).toMatch(/\.btx\[data-layout="cue"\] \{[^}]*pointer-events: none/);
    expect(cssRules).toMatch(/\.btx\[data-layout="takeover"\] \{[^}]*background: color-mix\(in srgb, var\(--bb-background\) \d+%, transparent\)/);
  });
});

describe("a beat, mounted", () => {
  let host: HTMLDivElement;
  let root: Root;
  beforeEach(() => {
    vi.useFakeTimers();
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
  });
  afterEach(() => {
    act(() => root.unmount());
    host.remove();
    vi.useRealTimers();
  });
  const mount = (id: TransitionId, extra: Record<string, unknown> = {}) => {
    const onDone = vi.fn();
    act(() => root.render(createElement(BloomTransition, { id, reducedMotion: false, onDone, ...extra })));
    return onDone;
  };
  const el = () => host.querySelector(".btx") as HTMLElement;

  it("changes face on time and ends once, on its total", () => {
    const onDone = mount("lessonStart");
    expect(el().dataset.face).toBe("excited");
    act(() => vi.advanceTimersByTime(TRANSITION.startLandAtMs));
    expect(el().dataset.face).toBe("happy");
    act(() => vi.advanceTimersByTime(TRANSITION.startReadyAtMs - TRANSITION.startLandAtMs));
    expect(el().dataset.face).toBe("reading");
    expect(onDone).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(TRANSITION.startTotalMs));
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it("puts every timing on the element as a custom property", () => {
    mount("nextPart");
    expect(el().style.getPropertyValue("--btx-ms")).toBe(`${TRANSITION.partTotalMs}ms`);
    expect(el().style.getPropertyValue("--btx-cue-out-at")).toBe(`${TRANSITION.partTotalMs - TRANSITION.cueInMs}ms`);
    expect(el().style.getPropertyValue("--btx-blend-ms")).toBe(`${TRANSITION.blendMs}ms`);
  });

  it("ends a takeover at once on a tap, and only once", () => {
    const onDone = mount("lessonStart", { line: "Rank carbocation stability", sub: "Part 1 of 4: Starter." });
    expect(host.textContent).toContain("Rank carbocation stability");
    expect(host.textContent).toContain("Part 1 of 4: Starter.");
    act(() => el().dispatchEvent(new Event("pointerdown", { bubbles: true })));
    expect(onDone).toHaveBeenCalledTimes(1);
    act(() => vi.advanceTimersByTime(TRANSITION.takeoverMaxMs * 2));
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it("ends a takeover at once on Escape", () => {
    const onDone = mount("unitUnlock");
    act(() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })));
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it("a cue speaks its words, shows the part's number, and is never in the way", () => {
    const onDone = mount("nextPart", { line: "Part 2 of 4: Learn", sub: "The rule, its picture and a worked example.", badge: "2/4" });
    expect(el().dataset.layout).toBe("cue");
    expect(el().getAttribute("role")).toBe("status");
    expect(host.textContent).toContain("Part 2 of 4: Learn");
    expect(host.querySelector(".btx-sign__card")?.textContent).toBe("2/4");
    // Not a tap target and no key skips it: it has nothing to skip.
    act(() => el().dispatchEvent(new Event("pointerdown", { bubbles: true })));
    act(() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })));
    expect(onDone).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(TRANSITION.partTotalMs));
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it("blends a face change: the old face stays a moment, then leaves", () => {
    mount("lessonStart");
    expect(host.querySelectorAll(".btx-ghost").length).toBe(0);
    act(() => vi.advanceTimersByTime(TRANSITION.startLandAtMs));
    expect(host.querySelectorAll(".btx-ghost").length).toBe(1);
    act(() => vi.advanceTimersByTime(TRANSITION.blendMs));
    expect(host.querySelectorAll(".btx-ghost").length).toBe(0);
  });

  it("under reduced motion, holds the last face and ends on the crossfade", () => {
    const onDone = mount("unitUnlock", { reducedMotion: true });
    expect(el().dataset.face).toBe("cheer");
    expect(el().dataset.rm).toBe("1");
    act(() => vi.advanceTimersByTime(REDUCED_CROSSFADE_MS - 1));
    expect(onDone).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it("a wait says what it waits for, offers the rule to look over, swaps its face, and never ends by itself", () => {
    const onDone = mount("wait", { line: "Loading the practice set.", sub: "While it loads: a rule." });
    expect(host.textContent).toContain("While it loads: a rule.");
    expect(el().getAttribute("role")).toBe("status");
    expect(host.textContent).toContain("Loading the practice set.");
    expect(el().dataset.face).toBe("thinking");
    act(() => vi.advanceTimersByTime(TRANSITION.waitSwapMs));
    expect(el().dataset.face).toBe("reading");
    act(() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })));
    act(() => vi.advanceTimersByTime(TRANSITION.waitSwapMs * 10));
    expect(onDone).not.toHaveBeenCalled();
  });

  it("a held frame shows that moment's face and never ends", () => {
    const onDone = mount("reacting", { holdAtMs: TRANSITION.reactFormAtMs + 10 });
    expect(el().dataset.face).toBe("excited");
    expect(el().dataset.hold).toBe("1");
    expect(el().style.getPropertyValue("--btx-hold")).toBe(`${TRANSITION.reactFormAtMs + 10}ms`);
    act(() => vi.advanceTimersByTime(TRANSITION.reactTotalMs * 2));
    expect(onDone).not.toHaveBeenCalled();
  });

  it("hides a takeover from a screen reader (the screen under it speaks)", () => {
    mount("lessonStart");
    expect(el().getAttribute("aria-hidden")).toBe("true");
  });
});

describe("the in-between beats' wiring", () => {
  it("opens a lesson with no takeover, plays next part and fresh try with real words, and Bloom on its waits", () => {
    const src = read("../beats/parts/PartsLesson.tsx");
    // A 400 ms Bloom over the page read as a glitch (owner, 25 Dec 2026).
    expect(src).not.toContain('"lessonStart"');
    expect(src).toMatch(/beatForScreen\(was, screen\)/);
    expect(src).toMatch(/retryWords\(props\.parts, tries \+ 1\) : partWords\(props\.parts, stage, starter\)/);
    expect(src).toMatch(/<BloomTransition key=\{beat\.key\} id=\{beat\.id\} line=\{beat\.words\.line\} sub=\{beat\.words\.sub\}[^>]*onDone=\{\(\) => setBeat\(null\)\}/);
    expect(src).not.toMatch(/fallback=\{<p role="status">Loading the practice set\.<\/p>\}/);
    expect(src.match(/fallback=\{<BloomWait label="Loading the practice set\." tip=\{parts\.takeaway\.text\}/g)?.length).toBe(2);
  });

  it("ends a lesson on the celebration and its tiles, and the buttons are there at once", () => {
    const lesson = read("../beats/parts/PartsLesson.tsx");
    expect(lesson).toMatch(/<WrapScreen/);
    const src = read("../beats/parts/WrapScreen.tsx");
    expect(src).toMatch(/<BloomLessonComplete/);
    // The keys sit in the frame's foot with no delay and no disabled state.
    expect(src).toMatch(/onClick=\{onNext\}/);
    expect(src).not.toMatch(/disabled/);
    // The other lesson ending wears the same celebration.
    expect(read("../beats/BeatRunner.tsx")).toMatch(/<BloomLessonComplete[^>]*report=\{report\}/);
  });

  it("lists every beat in the moments gallery, lazily", () => {
    const src = read("../mascot/moments/MomentsGallery.tsx");
    expect(src).toMatch(/lazy\(\(\) => import\("\.\.\/transitions\/TransitionsGallery"\)\)/);
    for (const id of TRANSITION_IDS) expect(src).toContain(`"t-${id}"`);
    expect(src).toContain('"t-all"');
  });

  it("gives every beat a Bible row, drawn in the Berry gallery", () => {
    for (const id of TRANSITION_IDS) {
      const row = BIBLE_ROWS.find((r) => r.section === "F. In-between beats" && r.name === TRANSITIONS[id].title);
      expect(row?.decision).toBe("built");
      expect(row?.demo?.mood).toBe(TRANSITIONS[id].faces[0]?.mood);
    }
    expect(read("../mascot/BerryGallery.tsx")).toContain('"F. In-between beats"');
  });

  it("keeps the beats off the #/app first paint", () => {
    // Only lazy chunks import them: the lesson, the gallery, the Bible.
    expect(read("../mascot/Berry.tsx")).not.toMatch(/transitions\//);
    expect(read("../app/Shell.tsx")).not.toMatch(/transitions\//);
  });
});

describe("round 3: what the judges asked for", () => {
  const sample = U1_LESSON_PARTS["u1-rank-cation"] as LessonParts;
  const cssText = read("../mascot/transitions/bloom-transitions.css");

  it("the wait shows a one-line hook in the author's words, never a cut-off rule", () => {
    expect(ruleHook("Resonance is worth about one extra carbon of substitution, so 1° allylic sits near 2° alkyl.")).toBe(
      "Resonance is worth about one extra carbon of substitution.",
    );
    expect(ruleHook("Longer conjugation means a smaller HOMO to LUMO gap.")).toBe("Longer conjugation means a smaller HOMO to LUMO gap.");
    expect(ruleHook("x".repeat(HOOK_MAX + 1))).toBeNull();
    expect(ruleHook("")).toBeNull();
    for (const p of Object.values(U1_LESSON_PARTS)) {
      const hook = ruleHook(p.takeaway.text);
      if (hook === null) continue;
      expect(hook.length).toBeLessThanOrEqual(HOOK_MAX + 1);
      // A prefix of the takeaway itself: nothing is reworded.
      expect(p.takeaway.text.startsWith(hook.slice(0, -1))).toBe(true);
    }
  });

  it("a day short of the daily XP goal says so on the end screen, with the real numbers", () => {
    // The owner's approved wording, for the case that prompted it: one wrong answer in a Unit 1 lesson pays 19 against a goal of 20.
    expect(dailyGoalLine({ xpToday: 19, goalXp: 20 })).toBe("19 of 20 XP today. One more lesson counts today for your streak.");
    // The numbers are the live ones, whatever the goal is set to.
    expect(dailyGoalLine({ xpToday: 34, goalXp: 50 })).toBe("34 of 50 XP today. One more lesson counts today for your streak.");
    expect(dailyGoalLine({ xpToday: 0, goalXp: 10 })).toBe("0 of 10 XP today. One more lesson counts today for your streak.");
    // Goal met or passed: nothing new, the streak screen already shows it.
    expect(dailyGoalLine({ xpToday: 20, goalXp: 20 })).toBeNull();
    expect(dailyGoalLine({ xpToday: 34, goalXp: 20 })).toBeNull();
    // No goal to fall short of, or numbers that are not numbers: no line rather than a wrong one.
    expect(dailyGoalLine({ xpToday: 5, goalXp: 0 })).toBeNull();
    expect(dailyGoalLine({ xpToday: Number.NaN, goalXp: 20 })).toBeNull();
    // Part XP never rounds up into a met goal.
    expect(dailyGoalLine({ xpToday: 19.9, goalXp: 20 })).toBe("19 of 20 XP today. One more lesson counts today for your streak.");
  });

  it("the end screen says how it went in plain English, and promises coins only while they are open", () => {
    const base = { perfect: false, tries: 0, wrong: 0, hints: 0, score: { right: 4, asked: 5 }, coinsOpen: 5 };
    const words = (how: Partial<typeof base>) => wrapReport({ ...base, ...how }).tags.map((tag) => tag.text);
    expect(words({ wrong: 1 })).toEqual(["You got 1 wrong"]);
    expect(words({ wrong: 2 })).toEqual(["You got 2 wrong"]);
    expect(words({ hints: 1 })).toEqual(["You used 1 hint"]);
    expect(words({ wrong: 1, hints: 2 })).toEqual(["You got 1 wrong", "You used 2 hints"]);
    expect(words({ tries: 1, wrong: 3 })).toEqual(["Cleared on try 2", "You got 3 wrong"]);
    expect(words({ tries: 1, wrong: 3, hints: 1 })).toEqual(["Cleared on try 2", "3 wrong, 1 hint"]);
    const clean = wrapReport({ ...base, perfect: true, score: { right: 4, asked: 4 }, coinsOpen: 0 });
    expect(clean).toEqual({ perfect: true, tags: [{ kind: "perfect", text: "Perfect score" }], line: "All 4 right the first time." });
    expect(wrapReport({ ...base, wrong: 1 }).line).toBe("Get a perfect score next time for 5 more coins.");
    expect(wrapReport({ ...base, wrong: 1, coinsOpen: 0 }).line).toBeNull();
    // A count that is not known is not said.
    expect(wrapReport({ ...base, wrong: null as unknown as number }).tags).toEqual([]);
  });

  it("scores the first answer to each question", () => {
    expect(scoreOf({ step0: "right", step1: "wrong", a: "hint", b: "right" })).toEqual({ asked: 4, right: 2, wrong: 1 });
    expect(scoreOf({})).toEqual({ asked: 0, right: 0, wrong: 0 });
  });

  it("a cue is a slim card docked under the close X and the progress bar, never on them", () => {
    expect(cssText).toMatch(/\.btx\[data-layout="cue"\] \{[^}]*margin-inline: auto/);
    expect(cssText).not.toMatch(/\.btx\[data-layout="cue"\] \{[^}]*right: 0\.75rem/);
    expect(CUE_DOCK_BELOW).toContain(".lesson-exit");
    expect(CUE_DOCK_BELOW).toContain(".parts-bar");
    const host = document.createElement("div");
    host.innerHTML = `<button class="lesson-exit"></button><div class="parts-bar"></div><div class="far" data-cue-dock></div><div class="cue"></div>`;
    document.body.appendChild(host);
    const rect = (top: number, h: number) => ({ top, bottom: top + h, height: h, left: 0, right: 0, width: 10, x: 0, y: top, toJSON: () => ({}) }) as DOMRect;
    (host.querySelector(".lesson-exit") as HTMLElement).getBoundingClientRect = () => rect(12, 40);
    (host.querySelector(".parts-bar") as HTMLElement).getBoundingClientRect = () => rect(14, 58);
    // Chrome further down the page never pushes the cue off.
    (host.querySelector(".far") as HTMLElement).getBoundingClientRect = () => rect(600, 40);
    host.getBoundingClientRect = () => rect(0, 900);
    expect(cueDockTop(host.querySelector(".cue") as HTMLElement, true)).toBe(14 + 58 + 8);
    host.remove();
    const empty = document.createElement("div");
    document.body.appendChild(empty);
    expect(cueDockTop(empty, true)).toBeNull();
    empty.remove();
  });

  it("every prop is held: an arm and a hand on each", () => {
    const host = document.createElement("div");
    document.body.appendChild(host);
    const root = createRoot(host);
    for (const id of TRANSITION_IDS) {
      if (TRANSITIONS[id].prop === "none") continue;
      act(() => root.render(createElement(BloomTransition, { id, reducedMotion: true, holdAtMs: 0, badge: "2/4" })));
      expect(host.querySelectorAll(".btx-arm").length, id).toBeGreaterThan(0);
      expect(host.querySelectorAll(".btx-hand").length, id).toBeGreaterThan(0);
    }
    act(() => root.unmount());
    host.remove();
    // Only the lock itself drops into the hand; the arm does not fall with it.
    expect(cssText).toMatch(/\.btx-lock__body \{[^}]*animation: btx-drop/);
  });

  it("a face change is one motion: the old and the new face share a squash", () => {
    expect(cssText).toMatch(/\.btx-ghost \{[^}]*btx-morph-a var\(--btx-morph-ms\)/);
    expect(cssText).toMatch(/\.btx-face\[data-morph="a"\]/);
    expect(cssText).toMatch(/\.btx-face\[data-morph="b"\]/);
    expect(TRANSITION.morphMs).toBeGreaterThan(TRANSITION.blendMs);
    vi.useFakeTimers();
    const host = document.createElement("div");
    document.body.appendChild(host);
    const root = createRoot(host);
    act(() => root.render(createElement(BloomTransition, { id: "lessonStart", reducedMotion: false })));
    const face = () => (host.querySelector(".btx-face:not(.btx-ghost)") as HTMLElement).dataset.morph;
    expect(face()).toBeUndefined();
    act(() => vi.advanceTimersByTime(TRANSITION.startLandAtMs));
    const first = face();
    expect(first).toMatch(/^[ab]$/);
    act(() => vi.advanceTimersByTime(TRANSITION.startReadyAtMs - TRANSITION.startLandAtMs));
    expect(face()).not.toBe(first);
    act(() => root.unmount());
    host.remove();
    vi.useRealTimers();
  });

  it("BloomWait cuts the rule to its hook", () => {
    const host = document.createElement("div");
    document.body.appendChild(host);
    const root = createRoot(host);
    act(() => root.render(createElement(BloomWait, { label: "Loading the practice set.", tip: sample.takeaway.text, reducedMotion: true })));
    const hook = ruleHook(sample.takeaway.text);
    if (hook !== null) expect(host.textContent).toContain(`While it loads: ${hook}`);
    if (hook !== sample.takeaway.text) expect(host.textContent).not.toContain(sample.takeaway.text);
    act(() => root.unmount());
    host.remove();
  });
});
