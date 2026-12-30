import { describe, expect, it } from "vitest";
import { BEATS, BLOOM_PX, FOLLOW, beatReady, bounceIn, enterSide, followMove, hopTo, inView, landingSpot, perchOn, type Box } from "../tabs/pathway/pathFollow";

const view: Box = { left: 0, top: 100, right: 400, bottom: 900 };
const box = (left: number, top: number, w = 80, h = 72): Box => ({ left, top, right: left + w, bottom: top + h });
const hits = (a: Box, b: Box) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

describe("when Bloom follows", () => {
  it("stays at the current lesson while it is on screen", () => {
    expect(followMove(box(10, 400), null, view)).toBe("stay");
  });
  it("follows once his spot is gone, and not again while the student can see him", () => {
    expect(followMove(box(10, -900), null, view)).toBe("follow");
    expect(followMove(box(10, -900), box(10, 300), view)).toBe("stay");
    expect(followMove(box(10, -900), box(10, 40), view)).toBe("follow");
  });
  it("goes home when the current lesson is back on screen", () => {
    expect(followMove(box(10, 400), box(10, 700), view)).toBe("home");
  });
  it("counts half a box as on screen", () => {
    expect(inView(box(0, 64), view)).toBe(true);
    expect(inView(box(0, 60), view)).toBe(false);
    expect(inView(null, view)).toBe(false);
  });
});

describe("which edge he comes from", () => {
  it("is the one he was left behind", () => {
    expect(enterSide(box(0, -500), view, false)).toBe("top");
    expect(enterSide(box(0, 2000), view, true)).toBe("bottom");
  });
  it("follows the scroll when he was never on the page", () => {
    expect(enterSide(null, view, true)).toBe("top");
    expect(enterSide(null, view, false)).toBe("bottom");
  });
});

describe("where he lands", () => {
  const lesson = box(160, 460);
  it("is beside the lesson nearest the middle, and level with it", () => {
    const far = box(160, 200);
    const spot = landingSpot([far, lesson], [far, lesson], view)!;
    expect(spot.at.y + BLOOM_PX).toBe(lesson.bottom);
    expect(spot.lessonSide).toBe(-1);
    expect(spot.bubbleFits).toBe(true);
  });
  it("never touches a lesson, a label or a button, wherever they are", () => {
    // A small seeded generator, so a failure repeats.
    let seed = 7;
    const roll = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    let landed = 0;
    for (let run = 0; run < 400; run++) {
      const lessons = [0, 1, 2, 3, 4].map((i) => box(40 + roll(240), 110 + i * 150));
      const extras = [0, 1, 2].map(() => box(roll(320), 100 + roll(700), 60 + roll(80), 30 + roll(40)));
      const spot = landingSpot(lessons, [...lessons, ...extras], view);
      if (spot === null) continue;
      landed++;
      const body = box(spot.at.x, spot.at.y, BLOOM_PX, BLOOM_PX);
      expect([...lessons, ...extras].some((b) => hits(body, b))).toBe(false);
      expect(body.left >= view.left && body.right <= view.right && body.top >= view.top && body.bottom <= view.bottom).toBe(true);
    }
    expect(landed).toBeGreaterThan(200);
  });
  it("takes the other side when a label is in the way, and stays away when nowhere is clear", () => {
    const label = box(250, 470, 120, 40);
    expect(landingSpot([lesson], [lesson, label], view)!.lessonSide).toBe(1);
    expect(landingSpot([lesson], [lesson, { left: 0, top: 100, right: 400, bottom: 900 }], view)).toBeNull();
    expect(landingSpot([], [], view)).toBeNull();
  });
});

describe("the beat", () => {
  it("cools down", () => {
    expect(beatReady(null, 5)).toBe(true);
    expect(beatReady(1000, 1000 + FOLLOW.beatGapMs - 1)).toBe(false);
    expect(beatReady(1000, 1000 + FOLLOW.beatGapMs)).toBe(true);
  });
  it("waits seconds, not a moment, before he comes along", () => {
    expect(FOLLOW.followMs).toBeGreaterThanOrEqual(3000);
    expect(FOLLOW.settleMs).toBeLessThan(1000);
  });
  it("has more than one act, each in time order, ending quiet and then at rest", () => {
    expect(BEATS.length).toBeGreaterThan(2);
    for (const beat of BEATS) {
      expect(beat.map((s) => s.atMs)).toEqual(beat.map((s) => s.atMs).sort((a, b) => a - b));
      expect(beat.slice(-2).map((s) => s.face)).toEqual(["idle", "idle"]);
      expect(beat.at(-1)!.act).toBe("rest");
      expect(beat.at(-2)!.atMs).toBeLessThan(6000);
    }
  });
});

describe("the jumps", () => {
  const to = { x: 200, y: 500 };
  for (const [name, frames, from] of [
    ["in from the top", bounceIn({ x: 170, y: -72 }, to), { x: 170, y: -72 }],
    ["in from the bottom", bounceIn({ x: 170, y: 900 }, to), { x: 170, y: 900 }],
    ["a hop", hopTo({ x: 20, y: 700 }, to), { x: 20, y: 700 }],
  ] as const) {
    it(`${name} starts and ends exactly in place, in time order, in under 1.6 s`, () => {
      const [a, z] = [frames[0]!, frames.at(-1)!];
      expect([a.x, a.y]).toEqual([from.x, expect.closeTo(from.y, 5)]);
      expect([z.x, z.y]).toEqual([to.x, expect.closeTo(to.y, 5)]);
      expect(z.sx).toBeCloseTo(1);
      expect(z.sy).toBeCloseTo(1);
      for (let i = 1; i < frames.length; i++) expect(frames[i]!.ms).toBeGreaterThanOrEqual(frames[i - 1]!.ms);
      expect(z.ms).toBeLessThan(1600);
      // He never sinks through the ground he lands on.
      if (from.y < to.y) expect(Math.max(...frames.map((f) => f.y))).toBeLessThanOrEqual(to.y + 0.01);
    });
  }
  it("puts his feet on the popup's top edge, near where he jumped from", () => {
    const panel = box(100, 300, 480, 300);
    expect(perchOn(panel, 0, { top: 0 }).x).toBe(128);
    expect(perchOn(panel, 300, { top: 0 })).toEqual({ x: 300, y: 300 - BLOOM_PX * 0.9 + 1 });
    expect(perchOn(box(0, 10, 480, 300), 300, { top: 0 }).y).toBe(0);
  });
  it("moves along the edge until he hides no lesson and no name", () => {
    const panel = box(0, 400, 390, 300);
    const node = box(150, 330, 90, 70);
    const { x } = perchOn(panel, 160, { top: 0 }, [node]);
    expect(x + BLOOM_PX <= node.left || x >= node.right).toBe(true);
    expect(x).toBeGreaterThanOrEqual(2);
    // Nowhere clear: he still stands on the edge.
    expect(perchOn(panel, 160, { top: 0 }, [box(0, 300, 390, 100)]).x).toBe(160);
  });
});
