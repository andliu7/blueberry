/**
 * The reward payout (coin gauntlet): the paths are real motion, the tally moves
 * only on landings and ends true, and the screen keeps the owner's rules. The
 * box the coins leave is the shop's present since 17 Dec (d117).
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { counterSteps } from "../chest/chestFlow";
import { PAYOUT_COIN_MAX, coinFlight, launchDelays, payoutCoinCount, scatterSpot, spillFlight, spillRest, spillThrowFor, SPILL_GOAL_PX, SPILL_WORDS_PX, type PayoutStage } from "../chest/payoutPath";

const stage: PayoutStage = { from: { x: 195, y: 397 }, to: { x: 122, y: 84 }, rise: 250, reach: 151 };
const source = readFileSync(resolve(__dirname, "../chest/ChestOpening.tsx"), "utf8");
const css = readFileSync(resolve(__dirname, "../chest/chestOpening.css"), "utf8");

describe("how many coins fly", () => {
  it("is one for one, up to the most that read", () => {
    expect(payoutCoinCount(0)).toBe(0);
    expect(payoutCoinCount(5)).toBe(5);
    expect(payoutCoinCount(25)).toBe(PAYOUT_COIN_MAX);
    expect(payoutCoinCount(5000)).toBe(PAYOUT_COIN_MAX);
  });

  it("makes every landing add to the tally, and the last one reach the true total", () => {
    for (const total of [1, 5, 7, 25, 50, 1250]) {
      const steps = counterSteps(0, total, payoutCoinCount(total));
      expect(steps.at(-1)).toBe(total);
      steps.forEach((step, i) => expect(step).toBeGreaterThan(i === 0 ? 0 : steps[i - 1]!));
    }
  });

  it("launches in order, dense first, with the last coin held back to land alone", () => {
    const delays = launchDelays(24);
    expect(delays[0]).toBe(0);
    delays.slice(1).forEach((delay, i) => expect(delay).toBeGreaterThan(delays[i]!));
    const firstGap = delays[1]! - delays[0]!;
    const lastGap = delays[23]! - delays[22]!;
    expect(lastGap).toBeGreaterThan(firstGap * 2);
    expect(launchDelays(0)).toEqual([]);
    expect(launchDelays(1)).toEqual([0]);
  });
});

describe("a coin's flight", () => {
  const flights = Array.from({ length: PAYOUT_COIN_MAX }, (_unused, i) => coinFlight(i, stage));

  it("starts at the mouth of the box and ends on the tally's coin", () => {
    for (const { frames } of flights) {
      expect(frames[0]!.x).toBeCloseTo(stage.from.x);
      expect(frames[0]!.y).toBeCloseTo(stage.from.y);
      expect(frames.at(-1)!.x).toBeCloseTo(stage.to.x);
      expect(frames.at(-1)!.y).toBeCloseTo(stage.to.y);
      expect(frames[0]!.offset).toBe(0);
      expect(frames.at(-1)!.offset).toBeCloseTo(1);
    }
  });

  it("never climbs into the tally on the throw, and never leaves the sides of a phone", () => {
    for (const { frames, hang, duration } of flights) {
      const thrown = frames.filter((f) => f.offset * duration <= hang);
      expect(Math.min(...thrown.map((f) => f.y))).toBeGreaterThanOrEqual(stage.from.y - stage.rise - 1);
      for (const f of frames) {
        expect(f.x).toBeGreaterThan(24);
        expect(f.x).toBeLessThan(390 - 24);
      }
    }
  });

  it("leaves as a column and opens into a spray", () => {
    const xAt = (share: number) => flights.map(({ frames }) => frames[Math.round(frames.length * share)]!.x - stage.from.x);
    const width = (xs: number[]) => Math.max(...xs) - Math.min(...xs);
    expect(width(xAt(0.1))).toBeLessThan(width(xAt(0.5)) / 3);
  });

  it("has weight: gravity through the throw, no kink where the pull takes over, fast at the strike", () => {
    for (const { frames, duration, hang } of flights) {
      const dt = duration / (frames.length - 1) / 1000;
      const vy = frames.slice(1).map((f, i) => (f.y - frames[i]!.y) / dt);
      const speed = (n: number) => Math.hypot(vy[n]!, (frames[n + 1]!.x - frames[n]!.x) / dt);
      const hangAt = Math.floor(hang / 1000 / dt);
      expect(vy[0]!).toBeLessThan(-500);
      // Gravity alone across the throw: the speed changes the same every step.
      for (let n = 2; n < hangAt - 1; n += 1) expect(vy[n]! - vy[n - 1]!).toBeCloseTo(2600 * dt, 0);
      expect(Math.abs(speed(hangAt + 1) - speed(hangAt - 1))).toBeLessThan(500);
      expect(speed(frames.length - 2)).toBeGreaterThan(900);
    }
  });

  it("is the same every time", () => {
    expect(coinFlight(3, stage)).toEqual(coinFlight(3, stage));
  });
});

describe("the stream", () => {
  const corner: PayoutStage = { from: { x: 195, y: 398 }, to: { x: 344, y: 49 }, rise: 300, reach: 151 };
  const flights = Array.from({ length: PAYOUT_COIN_MAX }, (_unused, i) => coinFlight(i, corner));
  const widthAt = (fromEnd: number) => {
    const xs = flights.map(({ frames }) => frames[frames.length - 1 - fromEnd]!.x);
    return Math.max(...xs) - Math.min(...xs);
  };

  it("draws every coin together into one ribbon as it nears the counter", () => {
    const spray = Math.max(...flights.map(({ frames, duration, hang }) => Math.abs(frames[Math.round((hang / duration) * (frames.length - 1))]!.x - corner.from.x)));
    expect(spray).toBeGreaterThan(30);
    expect(widthAt(3)).toBeLessThan(spray);
    expect(widthAt(1)).toBeLessThan(widthAt(3));
  });

  it("bows well off the straight line to the counter, so the path reads as an arc", () => {
    for (const { frames, duration, hang } of flights) {
      const top = Math.round((hang / duration) * (frames.length - 1));
      const swing = frames.slice(top);
      const a = swing[0]!;
      const b = swing.at(-1)!;
      const length = Math.hypot(b.x - a.x, b.y - a.y);
      const bow = Math.max(...swing.map((f) => Math.abs((b.x - a.x) * (a.y - f.y) - (a.x - f.x) * (b.y - a.y)) / length));
      expect(bow).toBeGreaterThan(30);
    }
  });

  it("stays on the smallest phone, and takes long enough to follow", () => {
    const small: PayoutStage = { from: { x: 160, y: 300 }, to: { x: 280, y: 40 }, rise: 220, reach: 116 };
    for (let i = 0; i < PAYOUT_COIN_MAX; i += 1) {
      const { frames, duration, hang } = coinFlight(i, small);
      for (const f of frames) {
        expect(f.x).toBeGreaterThan(0);
        expect(f.x).toBeLessThan(320);
      }
      expect(duration - hang).toBeGreaterThanOrEqual(700);
    }
  });
});

describe("the spill", () => {
  it("rests on the ground in front of the box, in heaps and strays, on the spot it was thrown at", () => {
    const spots = Array.from({ length: 26 }, (_unused, i) => scatterSpot(i, 26, 170, 130));
    for (const spot of spots) {
      expect(Math.abs(spot.x)).toBeLessThanOrEqual(170);
      expect(spot.y).toBeGreaterThanOrEqual(0);
      expect(spot.y).toBeLessThanOrEqual(130);
    }
    // Not a row: the pieces use the depth of the ground.
    const ys = spots.map((spot) => spot.y);
    expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(60);
    const vy = -800;
    const vx = spillThrowFor(120, vy, 150);
    expect(spillFlight(vx, vy, 150).frames.at(-1)!.x).toBeCloseTo(120);
  });

  it("keeps the old heaps in front of the box where the screen has the room", () => {
    // A phone, 390 by 844: the rig is 288.6 wide and its front edge stands at 523.
    const ground = { w: 390, h: 844, groundY: 523, rigW: 288.6, rigH: 300.8, goal: true };
    const rests = Array.from({ length: 26 }, (_unused, i) => spillRest(i, 26, ground));
    for (const [i, rest] of rests.entries()) {
      const spot = scatterSpot(i, 26, Math.min(190, 390 / 2 - 28), 844 - 523 - SPILL_GOAL_PX);
      expect(rest.x).toBe(spot.x);
      expect(rest.y).toBeGreaterThanOrEqual(spot.y);
      expect(rest.far).toBe(0);
      expect(ground.groundY + rest.y).toBeLessThanOrEqual(ground.h - SPILL_GOAL_PX);
    }
  });

  it("on a short screen lands beside the box and never on the goal card or the words", () => {
    // 1164 by 574 (the round 1 miss), a short landscape phone, and the wide layout just over 600 tall.
    const screens = [
      { w: 1164, h: 574, groundY: 355.9, rigW: 252.6, rigH: 263.3 },
      { w: 667, h: 375, groundY: 232.5, rigW: 165, rigH: 172 },
      { w: 1164, h: 620, groundY: 396.8, rigW: 266.6, rigH: 277.9 },
    ];
    for (const screen of screens) {
      for (const goal of [true, false]) {
        const ground = { ...screen, goal };
        const line = ground.h - (goal ? SPILL_GOAL_PX : SPILL_WORDS_PX);
        const rests = Array.from({ length: 26 }, (_unused, i) => spillRest(i, 26, ground));
        for (const rest of rests) {
          // Its centre is above the line the words need, or at the ground line when even that is taken.
          expect(ground.groundY + rest.y).toBeLessThanOrEqual(Math.max(line, ground.groundY - 1) + 1e-6);
          // Level with the box or behind its front edge means beside it, clear of its feet.
          if (rest.y < 10) expect(Math.abs(rest.x)).toBeGreaterThanOrEqual(ground.rigW * 0.46 - 1e-6);
          expect(Math.abs(rest.x)).toBeLessThanOrEqual(ground.w / 2 - 28 + 1e-6);
          // Still on the ground: never above the horizon.
          expect(rest.y).toBeGreaterThanOrEqual(-ground.rigH * 0.295);
        }
        // Both sides of the box get some.
        expect(rests.some((rest) => rest.x < 0)).toBe(true);
        expect(rests.some((rest) => rest.x > 0)).toBe(true);
      }
    }
  });

  it("plays for exactly the time its sum took, so gravity stays gravity", () => {
    const { frames, duration } = spillFlight(100, -700, 150);
    expect(frames.at(-1)!.offset).toBeCloseTo(1);
    expect(duration).toBeGreaterThan(300);
    expect(duration).toBeLessThanOrEqual(1950);
  });

  it("stays on a phone and bounces lower each time", () => {
    for (const vx of [-155, 155]) {
      const { frames } = spillFlight(vx, -950, 150);
      expect(Math.max(...frames.map((f) => Math.abs(f.x)))).toBeLessThan(195 - 22);
    }
    const { frames } = spillFlight(60, -950, 150);
    const hits = frames.map((f, i) => (f.y === 150 ? i : -1)).filter((i) => i >= 0);
    expect(hits.length).toBeGreaterThanOrEqual(2);
    const peakBetween = (a: number, b: number) => 150 - Math.min(...frames.slice(a, b + 1).map((f) => f.y));
    expect(peakBetween(hits[1]!, frames.length - 1)).toBeLessThan(peakBetween(hits[0]!, hits[1]!));
  });
});

describe("the box", () => {
  it("is the shop's present, in the reward wrap, standing on the ground", () => {
    expect(source).toContain('from "../shop/Present"');
    expect(source).toContain("<Present");
    expect(source).toContain("wrap={REWARD_WRAP}");
    expect(source).toContain("<ChestWorld />");
    expect(css).toMatch(/\.chest-world__foot[\s\S]*?var\(--chest-land-foot\)/);
  });

  it("does not download the painted chest any more", () => {
    expect(source).not.toMatch(/from "\.\/ChestModel"|from "\.\/chestPaint"/);
  });

  it("lets the coins out when the light leaves the box, from its mouth", () => {
    expect(source).toContain("presentBurstMs(false)");
    expect(source).toContain("size * PRESENT_POINTS.mouth");
  });

  it("writes the economy once, on the tap, before anything moves", () => {
    const tap = source.slice(source.indexOf("const tap = () => {"), source.indexOf("const open = phase !=="));
    expect(tap.match(/request\.open\(\)/g)).toHaveLength(1);
    expect(source.match(/request\.open\(\)/g)).toHaveLength(1);
  });
});

describe("the screen", () => {
  it("keeps the owner's rule: one tap target (Chances is the only other control), tap to continue", () => {
    expect(source.match(/<button/g)).toHaveLength(1);
    expect(source).toContain('"Tap to continue"');
    expect(css).toMatch(/\.chest-open \{[\s\S]*?position: fixed;[\s\S]*?inset: 0;[\s\S]*?background: var\(--chest-ground\)/);
  });

  it("moves the number only when a coin lands", () => {
    expect(source).toContain("setTally(steps[landed - 1]");
    expect(source.match(/setTally\(/g)).toHaveLength(1);
  });

  it("writes the balance in its own lettering, climbing by each landing, with the payout as a chip under it", () => {
    expect(source).toContain("formatCoins(walletFrom + tally)");
    expect(source).toContain("<CoinNumerals text={walletText} />");
    expect(source).toContain('className="chest-open__tally-gain"');
  });

  it("never shows +0 over the box: the payoff is the whole payout from the burst", () => {
    expect(source).not.toContain("text={`+${tally}`}");
    expect(source.match(/<CoinNumerals text=\{finalText\} \/>/g)?.length).toBe(2);
  });

  it("listens to the site's motion switch as well as the OS, in code and in the stylesheet", () => {
    expect(source).toContain("useReducedMotionPref");
    expect(css).toMatch(/html\[data-motion="reduced"\] \.chest-open \*/);
    // Last in the file, so no later rule can win it back.
    expect(css.lastIndexOf('html[data-motion="reduced"]')).toBeGreaterThan(css.lastIndexOf("@keyframes"));
  });

  it("flies with no per-frame filter", () => {
    const flyer = css.slice(css.indexOf(".chest-coin {"), css.indexOf("/* What it paid. */"));
    expect(flyer).not.toMatch(/\bfilter:/);
    expect(css.match(/\.chest-spray \{[^}]*\}/)?.[0] ?? "").not.toMatch(/\bfilter:/);
  });
});
