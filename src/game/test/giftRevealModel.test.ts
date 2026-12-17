/**
 * The gift box's rules (src/game/shop/giftRevealModel.ts), held without a
 * page: the order of the reveal's steps, which cards go in the ring, where a
 * card sits as the ring turns, and that the wrapping stays in Blueberry's blue.
 */

import { describe, expect, it } from "vitest";
import { GIFT_WRAP, RING_SLOTS, RING_TURNS, cardPose, nextPhase, ringFrame, ringSlots } from "../shop/giftRevealModel";

describe("the steps of the reveal", () => {
  it("goes wrapped, opening, revealed", () => {
    expect(nextPhase("wrapped", "open", false)).toBe("opening");
    expect(nextPhase("opening", "settled", false)).toBe("revealed");
  });

  it("skips the opening step under reduced motion", () => {
    expect(nextPhase("wrapped", "open", true)).toBe("revealed");
  });

  it("never moves backwards on a second tap or a late timer", () => {
    expect(nextPhase("opening", "open", false)).toBe("opening");
    expect(nextPhase("revealed", "open", false)).toBe("revealed");
    expect(nextPhase("revealed", "settled", false)).toBe("revealed");
    expect(nextPhase("wrapped", "settled", false)).toBe("wrapped");
  });
});

describe("which cards go in the ring", () => {
  it("repeats one bought item round the whole ring", () => {
    expect(ringSlots(1)).toEqual(Array.from({ length: RING_SLOTS }, () => 0));
  });

  it("cycles a few parts in order", () => {
    expect(ringSlots(3, 8)).toEqual([0, 1, 2, 0, 1, 2, 0, 1]);
  });

  it("shows only the first parts of a big set, each once", () => {
    const slots = ringSlots(12, 8);
    expect(slots).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  });

  it("draws no ring when nothing was bought", () => {
    expect(ringSlots(0)).toEqual([]);
    expect(ringSlots(Number.NaN)).toEqual([]);
  });

  it("never points past the list of parts", () => {
    for (let parts = 1; parts <= 14; parts += 1) {
      for (const slot of ringSlots(parts)) expect(slot).toBeLessThan(parts);
    }
  });
});

describe("the ring as it turns", () => {
  it("starts and ends unseen, and is fully seen in between", () => {
    expect(ringFrame(0).opacity).toBe(0);
    expect(ringFrame(1).opacity).toBe(0);
    expect(ringFrame(0.5).opacity).toBe(1);
  });

  it("goes round the stated number of times and stops", () => {
    expect(ringFrame(0).angle).toBe(0);
    expect(ringFrame(1).angle).toBeCloseTo(RING_TURNS * 360);
    expect(ringFrame(2).angle).toBeCloseTo(RING_TURNS * 360);
  });

  it("slows down as it settles", () => {
    const early = ringFrame(0.2).angle - ringFrame(0.1).angle;
    const late = ringFrame(0.95).angle - ringFrame(0.85).angle;
    expect(late).toBeLessThan(early / 4);
  });

  it("only ever turns one way", () => {
    let last = -1;
    for (let p = 0; p <= 1.0001; p += 0.05) {
      const { angle } = ringFrame(p);
      expect(angle).toBeGreaterThanOrEqual(last);
      last = angle;
    }
  });

  it("puts the far half behind the box and dims it", () => {
    const near = cardPose(0, 8, 0);
    const far = cardPose(4, 8, 0);
    expect(near.back).toBe(false);
    expect(far.back).toBe(true);
    expect(near.light).toBe(1);
    expect(far.light).toBeLessThan(0.5);
  });

  it("spaces the cards evenly and splits them between the two halves", () => {
    const poses = Array.from({ length: 8 }, (_, i) => cardPose(i, 8, 20));
    expect(poses.filter((pose) => pose.back).length).toBe(4);
    expect(poses[1]!.theta - poses[0]!.theta).toBeCloseTo(45);
  });
});

describe("the wrapping", () => {
  const blueFamily = new Set(["#2742a5", "#142361"]);

  it("keeps the paper in Blueberry's dark blue for every rarity", () => {
    for (const wrap of Object.values(GIFT_WRAP)) expect(blueFamily.has(wrap.paper)).toBe(true);
  });

  it("uses plain six-digit colours the gift box accepts", () => {
    for (const wrap of Object.values(GIFT_WRAP)) {
      for (const colour of [wrap.paper, wrap.ribbon, wrap.glow]) expect(colour).toMatch(/^#[0-9a-f]{6}$/);
    }
  });
});
