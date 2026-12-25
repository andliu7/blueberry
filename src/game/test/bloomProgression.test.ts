/**
 * Bloom's progression beats (documentation/BLOOM-STATES-SPEC.md, section C):
 * the pure timings and rules in mascot/progression/progression.ts, plus the
 * static markup of the celebration components. The motion itself is judged by
 * eye; what a diff could break unseen is listed per block.
 */

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { EVOLVING, LESSON_COMPLETE, LEVEL_UP, STREAK_FLAME, UNIT_COMPLETE } from "../mascot/bloomMotion";
import { wrapReport } from "../mascot/transitions/lessonBeats";
import { BloomLessonComplete, BloomUnitComplete, lessonStats } from "../mascot/progression/BloomLessonComplete";
import {
  PARTY_COLOURS,
  celebrationConfetti,
  countUpAt,
  evolvingBeats,
  flameScaleFor,
  partyPieces,
  tileAt,
  levelUpBeats,
} from "../mascot/progression/progression";
import { shouldPlayEvolving, stageChanged } from "../mascot/progression/levelChange";

const count = (html: string, cls: string) => html.split(`class="${cls}"`).length - 1;

describe("flameScaleFor", () => {
  it("is 1 at day one, and a restart is just day one", () => {
    expect(flameScaleFor(1)).toBe(1);
    expect(flameScaleFor(0)).toBe(1);
    expect(flameScaleFor(-3)).toBe(1);
    expect(flameScaleFor(Number.NaN)).toBe(1);
  });

  it("grows one step per doubling and never shrinks as the streak grows", () => {
    expect(flameScaleFor(2)).toBeCloseTo(1 + STREAK_FLAME.perDoubling, 6);
    let last = 0;
    for (let d = 1; d <= 400; d += 1) {
      const s = flameScaleFor(d);
      expect(s).toBeGreaterThanOrEqual(last);
      last = s;
    }
  });

  it("is capped at 1.6 so the flame stays on the card", () => {
    expect(flameScaleFor(32)).toBeCloseTo(1.6, 6);
    expect(flameScaleFor(365)).toBe(STREAK_FLAME.max);
    expect(flameScaleFor(100000)).toBe(1.6);
  });
});

describe("stageChanged", () => {
  it("fires only when the stage goes up between two readings", () => {
    expect(stageChanged(3, 4)).toBe(true);
    expect(stageChanged(3, 6)).toBe(true);
    expect(stageChanged(4, 4)).toBe(false);
    expect(stageChanged(5, 4)).toBe(false);
  });

  it("never fires on the first reading, so opening the app replays nothing", () => {
    expect(stageChanged(null, 4)).toBe(false);
    expect(stageChanged(4, null)).toBe(false);
  });
});

describe("shouldPlayEvolving", () => {
  it("plays once per stage: a new stage plays, a stage already played does not", () => {
    expect(shouldPlayEvolving(2, 0)).toBe(true);
    expect(shouldPlayEvolving(5, 4)).toBe(true);
    expect(shouldPlayEvolving(4, 4)).toBe(false);
    expect(shouldPlayEvolving(3, 4)).toBe(false);
  });

  it("walking stages up one at a time plays it exactly once each", () => {
    let played = 0;
    let plays = 0;
    for (const stage of [2, 2, 3, 3, 3, 4, 2, 5]) {
      if (shouldPlayEvolving(stage, played)) {
        plays += 1;
        played = stage;
      }
    }
    expect(plays).toBe(4);
    expect(played).toBe(5);
  });
});

describe("the egg and level-up beats", () => {
  it("runs dark, silhouette, flash, reveal in order and ends under 2.4s", () => {
    const b = evolvingBeats();
    expect(b.silhouetteAt).toBe(EVOLVING.darkMs);
    expect(b.flashAt).toBe(EVOLVING.darkMs + EVOLVING.silhouetteMs);
    expect(b.revealAt).toBe(b.flashAt + EVOLVING.flashMs);
    expect(b.doneAt).toBeGreaterThan(b.revealAt);
    expect(b.doneAt).toBeLessThan(EVOLVING.maxTotalMs);
  });

  it("rolls the badge while the grow is up, and ends when the ring has faded", () => {
    const b = levelUpBeats();
    expect(b.growAt).toBe(LEVEL_UP.dipMs);
    expect(b.badgeAt).toBeGreaterThan(b.growAt);
    expect(b.badgeAt + LEVEL_UP.badgeRollMs).toBeLessThanOrEqual(b.growAt + LEVEL_UP.growMs);
    expect(b.doneAt).toBeGreaterThanOrEqual(LEVEL_UP.ringMs);
  });
});

describe("the lesson end's timing", () => {
  it("lands the tiles one after another and is over inside doneMs", () => {
    const T = LESSON_COMPLETE;
    expect([tileAt(0), tileAt(1), tileAt(2)]).toEqual([T.tilesFromMs, T.tilesFromMs + T.tileStaggerMs, T.tilesFromMs + 2 * T.tileStaggerMs]);
    // The last number to finish is the third tile's, or the coins after their flight.
    expect(tileAt(1) + T.flyMs + T.countUpMs).toBeLessThanOrEqual(T.doneMs);
    expect(T.perfectHopAtMs + 620).toBeLessThanOrEqual(T.doneMs);
    expect(T.doneMs).toBeLessThanOrEqual(2500);
  });

  it("sends confetti in two waves, three for a perfect score, all of it gone by doneMs", () => {
    const plain = partyPieces(false);
    const perfect = partyPieces(true);
    expect(perfect.length).toBeGreaterThan(plain.length);
    expect(partyPieces(true)).toEqual(perfect);
    expect(new Set(perfect.map((p) => p.colour)).size).toBe(PARTY_COLOURS);
    for (const p of perfect) expect(p.delayMs + LESSON_COMPLETE.confettiMs).toBeLessThanOrEqual(LESSON_COMPLETE.doneMs);
  });
});

describe("countUpAt", () => {
  it("starts at 0, ends exactly on the value, and never passes it", () => {
    expect(countUpAt(5, 0, 600)).toBe(0);
    expect(countUpAt(5, 600, 600)).toBe(5);
    expect(countUpAt(5, 9999, 600)).toBe(5);
    let last = 0;
    for (let t = 0; t <= 600; t += 16) {
      const n = countUpAt(37, t, 600);
      expect(Number.isInteger(n)).toBe(true);
      expect(n).toBeGreaterThanOrEqual(last);
      expect(n).toBeLessThanOrEqual(37);
      last = n;
    }
  });

  it("jumps straight to the value when there is no time to count (reduced motion)", () => {
    expect(countUpAt(12, 0, 0)).toBe(12);
    expect(countUpAt(0, 300, 600)).toBe(0);
  });
});

describe("celebrationConfetti", () => {
  it("is deterministic and the size asked for", () => {
    expect(celebrationConfetti(UNIT_COMPLETE.confettiPieces)).toEqual(celebrationConfetti(UNIT_COMPLETE.confettiPieces));
    expect(celebrationConfetti(UNIT_COMPLETE.confettiPieces)).toHaveLength(40);
    expect(celebrationConfetti(0)).toHaveLength(0);
  });

  it("stays inside the layer and inside its delay spread", () => {
    for (const piece of celebrationConfetti(40, 600)) {
      expect(Math.abs(piece.x)).toBeLessThanOrEqual(0.5);
      expect(piece.peakY).toBeLessThan(0);
      expect(piece.fallY).toBeGreaterThan(0);
      expect(piece.delayMs).toBeGreaterThanOrEqual(0);
      expect(piece.delayMs).toBeLessThanOrEqual(600);
    }
  });
});

describe("the celebration components, as markup", () => {
  const clean = wrapReport({ perfect: true, tries: 0, wrong: 0, hints: 0, score: { right: 4, asked: 4 }, coinsOpen: 0 });
  const end = { title: "Lesson cleared!", report: clean, score: { right: 4, asked: 4 }, xp: 24, diamonds: 35 };

  it("lesson complete draws exactly one berry, its confetti and three tiles", () => {
    const html = renderToStaticMarkup(createElement(BloomLessonComplete, { reducedMotion: false, ...end }));
    expect(html.split('aria-label="Bloom, looking').length - 1).toBe(1);
    expect(count(html, "bloom-party-piece")).toBe(partyPieces(true).length);
    for (const tone of ["xp", "coins", "score"]) expect(html).toContain(`data-tone="${tone}"`);
    expect(html).toContain("Perfect score");
  });

  it("lesson complete under reduced motion is the still frame: no confetti, no flight, final counts", () => {
    const html = renderToStaticMarkup(createElement(BloomLessonComplete, { reducedMotion: true, ...end }));
    expect(html).toContain('data-reduced="true"');
    expect(html).not.toContain("bloom-party");
    expect(html).not.toContain("bloom-lc-ring");
    expect(html).not.toContain("stat-tile__flyer");
    expect(html).not.toContain("animation-delay");
    const shown = html.replace(/<!-- -->|<[^>]+>/g, " ").replace(/\s+/g, "");
    for (const n of ["+24", "+35", "100%"]) expect(shown).toContain(n);
  });

  it("shows the time when the score is not known, and never a made-up score", () => {
    const stats = lessonStats({ xp: 5, diamonds: 2, score: null, seconds: 134 });
    expect(stats.map((s) => s.tone)).toEqual(["xp", "coins", "time"]);
    expect(stats[2]?.text).toBe("2:14");
    expect(lessonStats({ xp: 5, diamonds: 2, score: { right: 3, asked: 4 }, seconds: 134 })[2]).toMatchObject({ tone: "score", value: 75 });
  });

  it("unit complete is one berry in front of a trophy with a 40-piece shower", () => {
    const html = renderToStaticMarkup(createElement(BloomUnitComplete, { reducedMotion: false, costume: "referee" }));
    expect(html.split('aria-label="Bloom, looking').length - 1).toBe(1);
    expect(html).toContain("bloom-trophy-art");
    expect(count(html, "bloom-pro-flake")).toBe(40);
    expect(html).toContain("Bloom, looking proud");
  });

  it("unit complete under reduced motion keeps the trophy and drops the confetti", () => {
    const html = renderToStaticMarkup(createElement(BloomUnitComplete, { reducedMotion: true }));
    expect(html).toContain("bloom-trophy-art");
    expect(html).not.toContain("bloom-pro-flake");
  });
});
