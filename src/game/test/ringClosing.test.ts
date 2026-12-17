/**
 * The ring-closing hint animation (owner, 14 Dec 2026), held without a DOM.
 *
 * FOUR THINGS ARE PINNED HERE.
 *
 * 1. THE FRAME DATA that scripts/u13_ring_closing.py writes with RDKit
 *    (content/u13/ringClosing.ts): every keyframe holds the same atoms in the
 *    same order, the ring frame's bonds are equal, atoms and charge are kept
 *    at every step of the mechanism, and the count runs up the ring carbons
 *    and ends on the O. The script checks all of this before it writes; this
 *    file checks the file that was written, so a hand edit or a stale file
 *    fails here.
 *
 * 2. THE FILM'S OWN RULES (beats/mcq/ringClosing.ts): the beats in order, a
 *    caption for each, what is on screen at the moments that matter, and that
 *    a bond keeps its length while the chain curls.
 *
 * 3. THE OWNER'S RULES FOR EVERY REACTION FILM (15 Dec 2026): every lone
 *    pair of an atom that shows one, each pair two dots side by side; the
 *    marking before anything moves; the pull before the first arrow; the
 *    ripple that gives the reason; the O- wiggle; the color roles at 3 to 1.
 *
 * 4. THE HINT LADDER (beats/mcq/hint.ts, session.ts): first press the
 *    reworded question, second press the animation, and what it costs.
 */
import { describe, expect, it } from "vitest";

import { hintLadderFor, hintNudge, hintOptionId, hintRung } from "../beats/mcq/hint";
import {
  HOP_START,
  LONE_PAIR_OUT,
  NUMBER_OUT,
  PAIR_DOT_HALF_GAP,
  RING_BEATS,
  RING_TOTAL_MS,
  beatAt,
  beatStarts,
  bondDirections,
  layoutAt,
  pairDots,
  ringScene,
  ringSummary,
  type RingClosing,
  type RingScene,
} from "../beats/mcq/ringClosing";
import { FIGURE_PAPERS, MECHANISM_COLORS, MIN_ROLE_CONTRAST, contrastRatio } from "../render/mechanismColors";
import { advance, commitPick, currentRun, hintRungOf, ruledOutId, selectOption, showHintAnimation, startMcqSession, takeHint } from "../beats/mcq/session";
import { rightFirstTry, type McqBeat } from "../beats/types";
import { U13_POOLS } from "../content/u13";
import { U13_HINT_LADDERS } from "../content/u13/hintLadders";
import { U13_RING_CLOSINGS } from "../content/u13/ringClosing";

const AT = { at: "2026-12-14T00:00:00Z", elapsedMs: 1000 };
const closings = Object.values(U13_RING_CLOSINGS) as readonly RingClosing[];
const dist = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!);

/** A Unit 13 hemiacetal question, by id. */
function beatOf(id: string): McqBeat {
  for (const entry of U13_POOLS["u13-hemiacetal"] ?? []) {
    if (entry.item.kind === "mcq" && entry.item.beat.id === id) return entry.item.beat;
  }
  throw new Error(`${id} is not in the Unit 13 pools`);
}

describe("the frame data", () => {
  it("has glucose closing a six ring and fructose a five ring", () => {
    expect(U13_RING_CLOSINGS["glucose-c5"]?.ringSize).toBe(6);
    expect(U13_RING_CLOSINGS["fructose-c5"]?.ringSize).toBe(5);
  });

  for (const data of closings) {
    describe(data.id, () => {
      const n = data.atoms.length;
      const last = data.keyframes[data.keyframes.length - 1]!;

      it("holds the same atoms, in the same order, in every keyframe", () => {
        for (const frame of data.keyframes) {
          expect(frame.xy).toHaveLength(n);
          expect(frame.h).toHaveLength(n);
          frame.h.forEach((offset, atom) => {
            // An O always has a place for an H, a carbon never: the pattern is the atom order itself.
            expect(offset === null, `atom ${atom} in a ${frame.tag} frame`).toBe(data.atoms[atom]!.element !== "O");
          });
        }
        expect(data.keyframes[0]!.tag).toBe("open");
        expect(data.keyframes[data.curled]!.tag).toBe("curled");
        expect(last.tag).toBe("ring");
      });

      it("keeps atoms, hydrogens and charge at every step of the mechanism", () => {
        expect(data.states.map((state) => state.name)).toEqual(["open", "zwitterion", "hemiacetal"]);
        const [open, zwitterion, hemiacetal] = data.states as readonly [RingClosing["states"][number], RingClosing["states"][number], RingClosing["states"][number]];
        for (const state of data.states) {
          expect(state.formula).toBe(open.formula);
          expect(state.charge).toBe(open.charge);
          expect(state.charges.reduce((sum, q) => sum + q, 0)).toBe(state.charge);
          expect(state.hs.reduce((sum, h) => sum + h, 0)).toBe(open.hs.reduce((sum, h) => sum + h, 0));
          expect(state.charges).toHaveLength(n);
        }
        // The middle step: + on the ring O, - on the old carbonyl O, nothing else.
        expect(zwitterion.charges[data.donor]).toBe(1);
        expect(zwitterion.charges[data.carbonylO]).toBe(-1);
        expect(zwitterion.charges.filter((q) => q !== 0)).toHaveLength(2);
        // The proton: it leaves the ring O and lands on the old carbonyl O.
        expect(zwitterion.hs[data.donor]).toBe(1);
        expect(hemiacetal.hs[data.donor]).toBe(0);
        expect(hemiacetal.hs[data.carbonylO]).toBe(1);
        expect(hemiacetal.charges.every((q) => q === 0)).toBe(true);
      });

      it("forms one bond and turns the carbonyl into a single bond, and nothing else", () => {
        const bondsOf = (index: number) => new Map(data.states[index]!.bonds.map(([a, b, order]) => [`${a}-${b}`, order]));
        const open = bondsOf(0);
        const closed = bondsOf(1);
        const made = [...closed.keys()].filter((id) => !open.has(id));
        expect(made).toEqual([[data.donor, data.carbonylC].sort((a, b) => a - b).join("-")]);
        const carbonyl = [data.carbonylC, data.carbonylO].sort((a, b) => a - b).join("-");
        expect(open.get(carbonyl)).toBe(2);
        expect(closed.get(carbonyl)).toBe(1);
        for (const [id, order] of open) if (id !== carbonyl) expect(closed.get(id)).toBe(order);
        expect(data.arrows).toEqual([
          { from: { lonePair: data.donor }, to: data.carbonylC },
          { from: { bond: [data.carbonylC, data.carbonylO].sort((a, b) => a - b) }, to: data.carbonylO },
        ]);
      });

      it("ends on a ring whose bonds are all the same length", () => {
        const ring = data.count.map((entry) => entry.atom);
        const lengths = ring.map((atom, i) => dist(last.xy[atom]!, last.xy[ring[(i + 1) % ring.length]!]!));
        expect(ring).toHaveLength(data.ringSize);
        expect(Math.max(...lengths) - Math.min(...lengths)).toBeLessThan(0.2);
        expect(lengths[0]).toBeCloseTo(20, 0);
      });

      it("keeps every bond's length while the chain curls, except a group swinging over the top", () => {
        const first = data.keyframes[0]!;
        for (let k = 0; k <= data.curled; k += 1) {
          for (const [a, b] of data.states[0]!.bonds) {
            if (data.flips.includes(a!) || data.flips.includes(b!)) continue;
            expect(dist(data.keyframes[k]!.xy[a!]!, data.keyframes[k]!.xy[b!]!)).toBeCloseTo(dist(first.xy[a!]!, first.xy[b!]!), 1);
          }
        }
        // The closing O arrives next to the carbonyl carbon: a bond and a half away.
        expect(dist(data.keyframes[data.curled]!.xy[data.donor]!, data.keyframes[data.curled]!.xy[data.carbonylC]!)).toBeCloseTo(30, 0);
      });

      it("counts the ring carbons in order and ends on the O", () => {
        const carbons = data.count.slice(0, -1);
        const numbers = carbons.map((entry) => entry.number);
        expect(numbers).toEqual(numbers.map((_, i) => numbers[0]! + i));
        expect(carbons.every((entry) => data.atoms[entry.atom]!.element === "C" && data.atoms[entry.atom]!.carbon === entry.number)).toBe(true);
        expect(carbons[0]!.atom).toBe(data.carbonylC);
        expect(data.count[data.count.length - 1]).toEqual({ atom: data.donor, number: null });
        expect(data.count).toHaveLength(data.ringSize);
      });

      it("keeps every keyframe inside the one box the player draws", () => {
        for (const frame of data.keyframes) {
          for (const [x, y] of frame.xy as readonly (readonly [number, number])[]) {
            expect(x > data.box.x + 8 && x < data.box.x + data.box.w - 8).toBe(true);
            expect(y > data.box.y + 8 && y < data.box.y + data.box.h - 8).toBe(true);
          }
        }
      });

      it("has one plain sentence for every beat", () => {
        for (const beat of RING_BEATS) {
          const text = data.captions[beat.id];
          expect(text, beat.id).toBeTypeOf("string");
          expect(text!.endsWith(".")).toBe(true);
          expect(/[!?]|C=O|—/.test(text!)).toBe(false);
          expect(text!.length).toBeLessThanOrEqual(80);
        }
        expect(Object.keys(data.captions).sort()).toEqual(RING_BEATS.map((beat) => beat.id).sort());
      });

      it("names its source", () => {
        expect(data.provenance).toContain("OpenStax Organic Chemistry ch. 25, section 25.5");
      });
    });
  }

  it("glucose counts carbons 1 to 5 and then the O", () => {
    expect(U13_RING_CLOSINGS["glucose-c5"]!.count.map((entry) => entry.number)).toEqual([1, 2, 3, 4, 5, null]);
  });

  it("fructose counts carbons 2 to 5 and then the O", () => {
    expect(U13_RING_CLOSINGS["fructose-c5"]!.count.map((entry) => entry.number)).toEqual([2, 3, 4, 5, null]);
  });
});

describe("the film", () => {
  const data = U13_RING_CLOSINGS["glucose-c5"] as RingClosing;
  const starts = beatStarts();
  const startOf = (id: string) => starts[RING_BEATS.findIndex((beat) => beat.id === id)]!;
  const endOf = (id: string) => startOf(id) + RING_BEATS.find((beat) => beat.id === id)!.ms - 1;

  it("runs its beats in the stated order: marking first, the pull before the first arrow, in about 13 seconds", () => {
    expect(RING_BEATS.map((beat) => beat.id)).toEqual([
      "mark", "pairs", "ripple", "curl", "pull", "attack", "carbonyl", "bond", "charges", "proton", "settle", "count", "last", "ringO",
    ]);
    expect(RING_TOTAL_MS).toBeGreaterThanOrEqual(12000);
    expect(RING_TOTAL_MS).toBeLessThanOrEqual(14000);
    expect(beatAt(0)).toEqual({ index: 0, local: 0 });
    expect(beatAt(RING_TOTAL_MS)).toEqual({ index: RING_BEATS.length - 1, local: 1 });
    expect(beatAt(-50).index).toBe(0);
  });

  it("is the same scene for the same moment", () => {
    expect(ringScene(data, 4321)).toEqual(ringScene(data, 4321));
  });

  it("opens on the open chain with its wedges and a double bond, and no arrows", () => {
    const scene = ringScene(data, endOf("pairs"));
    expect(scene.atoms[0]!.x).toBeCloseTo(data.keyframes[0]!.xy[0]![0]!, 3);
    expect(scene.bonds.filter((bond) => bond.stereo !== null && bond.wide === 1)).toHaveLength(data.wedges.open.length);
    expect(scene.bonds.find((bond) => bond.a === data.carbonylC && bond.b === data.carbonylO)?.second).toBe(1);
    expect(scene.bonds.some((bond) => bond.a === data.donor && bond.b === data.carbonylC)).toBe(false);
    expect(scene.pairs.map((pair) => pair.scale)).toEqual([1, 1, 1, 1]);
    expect(scene.arrows.every((arrow) => arrow.draw === 0)).toBe(true);
    expect(scene.dots).toHaveLength(0);
  });

  it("draws no wedge while anything moves", () => {
    for (const ms of [startOf("curl") + 400, startOf("curl") + 900, startOf("settle") + 300]) {
      expect(ringScene(data, ms).bonds.every((bond) => bond.wide === 0), `at ${ms}ms`).toBe(true);
    }
  });

  it("keeps bond lengths while curling, between keyframes too", () => {
    const open = layoutAt(data, 0).xy;
    for (let position = 0; position <= data.curled; position += 0.25) {
      const xy = layoutAt(data, position).xy;
      for (const [a, b] of data.states[0]!.bonds) {
        if (data.flips.includes(a!) || data.flips.includes(b!)) continue;
        const now = Math.hypot(xy[a!]!.x - xy[b!]!.x, xy[a!]!.y - xy[b!]!.y);
        const then = Math.hypot(open[a!]!.x - open[b!]!.x, open[a!]!.y - open[b!]!.y);
        // Straight-line travel between two close keyframes shortens a bond by a hair: under 1.5% here.
        expect(Math.abs(now - then) / then).toBeLessThan(0.015);
      }
    }
  });

  it("draws the first arrow from the lone pair to the carbonyl carbon, then the second onto the O", () => {
    const attack = ringScene(data, endOf("attack"));
    expect(attack.arrows[0]!.draw).toBe(1);
    expect(attack.arrows[1]!.draw).toBe(0);
    expect(attack.arrows[0]!.to).toEqual(attack.atoms[data.carbonylC]);
    // The arrow leaves from one of the closing O's own pairs: the one that points most nearly at the carbon.
    const donorPairs = attack.pairs.filter((pair) => pair.atom === data.donor);
    expect(donorPairs.some((pair) => pair.at.x === attack.arrows[0]!.from.x && pair.at.y === attack.arrows[0]!.from.y)).toBe(true);
    const carbonyl = ringScene(data, endOf("carbonyl"));
    expect(carbonyl.arrows.map((arrow) => arrow.draw)).toEqual([1, 1]);
    const o = carbonyl.atoms[data.carbonylO]!;
    expect(Math.hypot(carbonyl.arrows[1]!.to.x - o.x, carbonyl.arrows[1]!.to.y - o.y)).toBeLessThan(10);
  });

  it("forms the bond by growing it, and loses the second line by drawing it back", () => {
    const mid = ringScene(data, startOf("bond") + 380);
    const forming = mid.bonds.find((bond) => bond.a === data.donor && bond.b === data.carbonylC)!;
    const carbonyl = mid.bonds.find((bond) => bond.a === data.carbonylC && bond.b === data.carbonylO)!;
    expect(forming.grow).toBeGreaterThan(0);
    expect(forming.grow).toBeLessThan(1);
    expect(carbonyl.second).toBeCloseTo(1 - forming.grow, 6);
    const done = ringScene(data, endOf("bond"));
    expect(done.bonds.find((bond) => bond.a === data.donor && bond.b === data.carbonylC)!.grow).toBe(1);
    expect(done.bonds.find((bond) => bond.a === data.carbonylC && bond.b === data.carbonylO)!.second).toBe(0);
    expect(done.arrows.every((arrow) => arrow.draw === 0)).toBe(true);
    // The attacking pair is now the bond; the carbonyl O holds the double bond's second pair as its third.
    expect(done.pairs.filter((pair) => pair.atom === data.donor)).toHaveLength(1);
    expect(done.pairs.filter((pair) => pair.atom === data.carbonylO)).toHaveLength(3);
    expect(done.charges).toHaveLength(0);
  });

  it("shows + on the ring O and - on the old carbonyl O, then clears both as the proton lands", () => {
    const charged = ringScene(data, endOf("charges"));
    expect(charged.charges.map((charge) => [charge.atom, charge.sign]).sort()).toEqual([
      [data.carbonylO, "-"],
      [data.donor, "+"],
    ].sort());
    const oxygens = data.atoms.filter((atom) => atom.element === "O").length;
    // Every O but the old carbonyl O has its H before the hop; every O but the ring O after it.
    expect(charged.hydrogens).toHaveLength(oxygens - 1);
    const flying = ringScene(data, startOf("proton") + RING_BEATS.find((beat) => beat.id === "proton")!.ms * (HOP_START + 0.2));
    expect(flying.hydrogens).toHaveLength(oxygens - 1);
    const landed = ringScene(data, endOf("proton"));
    expect(landed.charges).toHaveLength(0);
    expect(landed.hydrogens).toHaveLength(oxygens - 1);
    const o = landed.atoms[data.carbonylO]!;
    expect(landed.hydrogens.some((h) => Math.hypot(h.x - o.x, h.y - o.y) < 10)).toBe(true);
    const ringO = landed.atoms[data.donor]!;
    expect(landed.hydrogens.some((h) => Math.hypot(h.x - ringO.x, h.y - ringO.y) < 10)).toBe(false);
  });

  it("settles on the ring frame with the ring's wedges", () => {
    const scene = ringScene(data, endOf("settle"));
    const last = data.keyframes[data.keyframes.length - 1]!;
    scene.atoms.forEach((at, atom) => {
      expect(at.x).toBeCloseTo(last.xy[atom]![0]!, 3);
      expect(at.y).toBeCloseTo(last.xy[atom]![1]!, 3);
    });
    expect(scene.bonds.filter((bond) => bond.stereo !== null && bond.wide > 0.99)).toHaveLength(data.wedges.ring.length);
  });

  it("lands a dot on carbons 1 to 5 one at a time, zooms on 5, then counts the O as the sixth", () => {
    const tallies: number[] = [];
    for (let ms = startOf("count"); ms <= RING_TOTAL_MS; ms += 20) tallies.push(ringScene(data, ms).tally);
    // The count never goes down and never skips a number.
    tallies.forEach((tally, i) => {
      if (i > 0) expect(tally - tallies[i - 1]!).toBeGreaterThanOrEqual(0);
      if (i > 0) expect(tally - tallies[i - 1]!).toBeLessThanOrEqual(1);
    });
    expect(ringScene(data, endOf("count")).dots.map((dot) => dot.number)).toEqual([1, 2, 3, 4]);
    const five = ringScene(data, endOf("last"));
    expect(five.dots.map((dot) => dot.number)).toEqual([1, 2, 3, 4, 5]);
    expect(five.tally).toBe(5);
    expect(five.zoom.k).toBeGreaterThan(1.2);
    expect(ringScene(data, endOf("count")).zoom.k).toBe(1);
    const end = ringScene(data, RING_TOTAL_MS);
    expect(end.dots.map((dot) => dot.number)).toEqual([1, 2, 3, 4, 5, null]);
    expect(end.dots[5]!.atom).toBe(data.donor);
    expect(end.tally).toBe(6);
    expect(end.zoom.k).toBeCloseTo(1, 6);
  });

  it("puts each blue number inside the ring, off its own dot", () => {
    const end = ringScene(data, RING_TOTAL_MS);
    for (const dot of end.dots) {
      const at = end.atoms[dot.atom]!;
      expect(Math.hypot(dot.numberAt.x - at.x, dot.numberAt.y - at.y)).toBeCloseTo(NUMBER_OUT, 6);
    }
  });

  it("says in one sentence what the film shows", () => {
    expect(ringSummary(data)).toBe("Animation: the OH on carbon 5 of glucose adds to carbon 1, closing a ring of 6 atoms.");
    expect(ringSummary(U13_RING_CLOSINGS["fructose-c5"] as RingClosing)).toBe("Animation: the OH on carbon 5 of fructose adds to carbon 2, closing a ring of 5 atoms.");
  });

  it("fructose ends its count on five", () => {
    const end = ringScene(U13_RING_CLOSINGS["fructose-c5"] as RingClosing, RING_TOTAL_MS);
    expect(end.dots.map((dot) => dot.number)).toEqual([2, 3, 4, 5, null]);
    expect(end.tally).toBe(5);
  });
});

describe("the owner's rules for a reaction film (15 Dec 2026)", () => {
  const starts = beatStarts();
  const startOf = (id: string) => starts[RING_BEATS.findIndex((beat) => beat.id === id)]!;
  const endOf = (id: string) => startOf(id) + RING_BEATS.find((beat) => beat.id === id)!.ms - 1;
  const msOf = (id: string, share: number) => startOf(id) + RING_BEATS.find((beat) => beat.id === id)!.ms * share;
  const ofAtom = (scene: RingScene, atom: number) => scene.pairs.filter((pair) => pair.atom === atom);
  /** Which step of the mechanism a beat ends on. */
  const stepAtEnd = (id: string) => (RING_BEATS.findIndex((b) => b.id === id) < RING_BEATS.findIndex((b) => b.id === "bond") ? 0 : RING_BEATS.findIndex((b) => b.id === id) < RING_BEATS.findIndex((b) => b.id === "proton") ? 1 : 2);

  for (const data of closings) {
    describe(data.id, () => {
      it("counts each O's lone pairs from its electrons, at every step", () => {
        for (const state of data.states) {
          state.pairs.forEach((pairs, atom) => {
            const bonded = state.bonds.reduce((sum, [a, b, order]) => sum + (a === atom || b === atom ? order! : 0), 0);
            const outer = data.atoms[atom]!.element === "O" ? 6 : 4;
            expect(pairs * 2, `${state.name} atom ${atom}`).toBe(outer - state.charges[atom]! - bonded - state.hs[atom]!);
          });
        }
        expect(data.states.map((state) => [state.pairs[data.donor], state.pairs[data.carbonylO]])).toEqual([[2, 2], [1, 3], [2, 2]]);
      });

      it("shows every lone pair of an atom that shows one, at the end of every beat", () => {
        for (const beat of RING_BEATS.slice(1)) {
          const scene = ringScene(data, endOf(beat.id));
          const state = data.states[stepAtEnd(beat.id)]!;
          const shown = new Set(scene.pairs.map((pair) => pair.atom));
          expect([...shown].sort(), beat.id).toEqual([data.donor, data.carbonylO].sort());
          for (const atom of shown) {
            const full = ofAtom(scene, atom).filter((pair) => pair.scale > 0.999);
            expect(full, `${beat.id} atom ${atom}`).toHaveLength(state.pairs[atom]!);
            expect(ofAtom(scene, atom), `${beat.id} atom ${atom}`).toHaveLength(state.pairs[atom]!);
          }
        }
      });

      it("draws every pair as two dots side by side, across its direction, clear of every bond", () => {
        for (const beat of RING_BEATS.slice(1)) {
          const scene = ringScene(data, endOf(beat.id));
          const step = stepAtEnd(beat.id);
          for (const pair of scene.pairs) {
            const center = scene.atoms[pair.atom]!;
            const [one, two] = pairDots(pair);
            // Side by side: the line through the two dots crosses the pair's direction at a right angle, and the
            // dots are the stated gap apart. Never one dot outside the other.
            expect((two.x - one.x) * Math.cos(pair.angle) + (two.y - one.y) * Math.sin(pair.angle)).toBeCloseTo(0, 6);
            expect(Math.hypot(one.x - two.x, one.y - two.y)).toBeCloseTo(2 * PAIR_DOT_HALF_GAP, 6);
            if (beat.id === "pull" || beat.id === "proton") continue;
            expect(Math.hypot(pair.at.x - center.x, pair.at.y - center.y)).toBeCloseTo(LONE_PAIR_OUT, 6);
            // Off every bond and off the H: at least 25 degrees from each.
            const frame = layoutAt(data, beat.id === "mark" || beat.id === "pairs" || beat.id === "ripple" ? 0 : RING_BEATS.findIndex((b) => b.id === beat.id) >= RING_BEATS.findIndex((b) => b.id === "settle") ? data.keyframes.length - 1 : data.curled);
            for (const dir of bondDirections(data, step, pair.atom, frame.xy, frame.h)) {
              const gap = Math.abs(Math.atan2(Math.sin(pair.angle - dir), Math.cos(pair.angle - dir)));
              expect(gap, `${beat.id} atom ${pair.atom}`).toBeGreaterThan((25 * Math.PI) / 180);
            }
          }
        }
      });

      it("brings new pairs in with a short slide and grow, never a pop", () => {
        let last = 0;
        for (let share = 0; share <= 1; share += 0.02) {
          const scene = ringScene(data, msOf("pairs", share));
          for (const pair of scene.pairs) expect(pair.scale).toBeLessThanOrEqual(1);
          const total = scene.pairs.reduce((sum, pair) => sum + pair.scale, 0);
          expect(total).toBeGreaterThanOrEqual(last - 1e-9);
          last = total;
        }
        // Halfway in, some pair is still on its way out of its O.
        const mid = ringScene(data, msOf("pairs", 0.5));
        expect(mid.pairs.some((pair) => pair.scale > 0 && pair.scale < 1)).toBe(true);
        // The carbonyl O's third pair comes out of the double bond's second line, partway through the bond beat.
        const growing = ofAtom(ringScene(data, msOf("bond", 0.6)), data.carbonylO);
        expect(growing.some((pair) => pair.scale > 0 && pair.scale < 1)).toBe(true);
      });

      it("marks before anything moves: numbers on the carbons, the target carbon yellow, the chain still open", () => {
        const scene = ringScene(data, endOf("mark"));
        const first = data.atoms[data.carbonylC]!.carbon!;
        expect(scene.numbers.map((entry) => entry.number)).toEqual(
          data.atoms.flatMap((atom, i) => (atom.carbon !== undefined && (data.count.some((entry) => entry.atom === i) || atom.carbon < first) ? [atom.carbon] : [])).sort((a, b) => a - b),
        );
        expect(scene.target.atom).toBe(data.carbonylC);
        expect(scene.target.scale).toBeCloseTo(1, 1);
        expect(scene.pairs).toHaveLength(0);
        expect(scene.arrows.every((arrow) => arrow.draw === 0)).toBe(true);
        scene.atoms.forEach((at, atom) => expect([at.x, at.y]).toEqual(data.keyframes[0]!.xy[atom]));
      });

      it("runs a ripple along the carbonyl toward its O, then shows the carbon electron-poor", () => {
        const o = layoutAt(data, 0).xy[data.carbonylO]!;
        const early = ringScene(data, msOf("ripple", 0.2)).ripple;
        const later = ringScene(data, msOf("ripple", 0.3)).ripple;
        expect(early.length).toBeGreaterThan(0);
        const gap = (front: { readonly at: { readonly x: number; readonly y: number } }) => Math.hypot(front.at.x - o.x, front.at.y - o.y);
        expect(gap(later[0]!)).toBeLessThan(gap(early[0]!));
        const end = ringScene(data, endOf("ripple"));
        expect(end.ripple).toHaveLength(0);
        expect(end.poor.scale).toBeCloseTo(1, 1);
        expect(end.partials.map((partial) => [partial.atom, partial.sign])).toEqual([[data.carbonylC, "+"], [data.carbonylO, "-"]]);
      });

      it("has the lone pairs and the electron-poor carbon pull on each other before the first arrow fires", () => {
        const held = ringScene(data, endOf("curl"));
        const pulled = ringScene(data, msOf("pull", 0.25));
        const c = held.atoms[data.carbonylC]!;
        const nearest = (scene: RingScene) => Math.min(...ofAtom(scene, data.donor).map((pair) => Math.hypot(pair.at.x - c.x, pair.at.y - c.y)));
        expect(nearest(pulled)).toBeLessThan(nearest(held) - 2);
        // The orange ring leans toward the O.
        const o = held.atoms[data.donor]!;
        expect(Math.hypot(pulled.poor.at.x - o.x, pulled.poor.at.y - o.y)).toBeLessThan(Math.hypot(c.x - o.x, c.y - o.y) - 2);
        // No arrow yet.
        expect(ringScene(data, endOf("pull")).arrows.every((arrow) => arrow.draw === 0)).toBe(true);
      });

      it("wiggles the O- pairs before the proton hops, and holds them still on the stepped frames", () => {
        const still = ofAtom(ringScene(data, endOf("charges")), data.carbonylO);
        const shaking = ofAtom(ringScene(data, msOf("proton", HOP_START * 0.4)), data.carbonylO);
        expect(shaking).toHaveLength(3);
        expect(Math.max(...shaking.map((pair, i) => Math.abs(pair.angle - still[i]!.angle)))).toBeGreaterThan(0.03);
        // The proton's own still frame: landed, the O- has spent a pair on the H and the ring O has its pair back.
        const landed = ringScene(data, endOf("proton"));
        expect(ofAtom(landed, data.carbonylO)).toHaveLength(2);
        expect(ofAtom(landed, data.donor)).toHaveLength(2);
      });
    });
  }

  it("gives every color role at least 3 to 1 on the figure paper, by day and by night", () => {
    for (const role of Object.values(MECHANISM_COLORS)) {
      for (const theme of ["light", "dark"] as const) {
        for (const paper of FIGURE_PAPERS[theme]) {
          expect(contrastRatio(role[theme], paper), `${role[theme]} on ${paper}`).toBeGreaterThanOrEqual(MIN_ROLE_CONTRAST);
        }
      }
    }
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 6);
  });
});

describe("the hint ladder", () => {
  const LADDERED = ["u13-hc-meet", "u13-hc-ringsize", "u13-hc-which-oh", "u13-hc-ketose"];

  it("is carried by the four ring questions, each with an animation that exists", () => {
    expect(Object.keys(U13_HINT_LADDERS).sort()).toEqual([...LADDERED].sort());
    for (const id of LADDERED) {
      const ladder = hintLadderFor(id)!;
      expect(U13_RING_CLOSINGS[ladder.animation!], id).toBeDefined();
    }
    expect(hintLadderFor("u13-hc-ketose")!.animation).toBe("fructose-c5");
    expect(hintLadderFor("u13-hc-meet")!.animation).toBe("glucose-c5");
    expect(hintLadderFor("u13-hc-group")).toBeNull();
  });

  it("words its first rung as one question that never says the answer", () => {
    for (const id of LADDERED) {
      const beat = beatOf(id);
      const { question } = hintLadderFor(id)!;
      expect(question.endsWith("?"), id).toBe(true);
      expect(question.split("?")).toHaveLength(2);
      expect(/!|C=O|—/.test(question)).toBe(false);
      const keyText = beat.options.find((option) => option.id === beat.correctOptionId)!.text.toLowerCase();
      const words: string[] = question.toLowerCase().match(/\w+/g) ?? [];
      expect(keyText.length > 3 ? question.toLowerCase().includes(keyText) : words.includes(keyText), `${id} says ${keyText}`).toBe(false);
      expect(hintNudge(beat)).toEqual({ text: question, source: "ladder" });
    }
  });

  it("names the rungs from the two facts the session keeps", () => {
    expect(hintRung("u13-hc-meet", false, false)).toBe("none");
    expect(hintRung("u13-hc-meet", true, false)).toBe("words");
    expect(hintRung("u13-hc-meet", true, true)).toBe("shown");
    // A question with no ladder has one rung, as before.
    expect(hintRung("u13-hc-group", true, false)).toBe("used");
    expect(hintRung("u13-hc-group", true, true)).toBe("used");
  });

  it("first press: the reworded question, and one wrong option out as on any question; second press: the animation", () => {
    const beat = beatOf("u13-hc-ringsize");
    let session = startMcqSession([beat], "declared");
    expect(hintRungOf(session)).toBe("none");
    // "Show me" does nothing before the first press.
    expect(showHintAnimation(session)).toBe(session);
    session = takeHint(session);
    expect(hintRungOf(session)).toBe("words");
    // The first press greys out what it always did: one wrong option, never the key.
    expect(ruledOutId(session)).toBe(hintOptionId(beat));
    expect(hintOptionId(beat)).not.toBeNull();
    expect(hintOptionId(beat)).not.toBe(beat.correctOptionId);
    expect(selectOption(session, beat.correctOptionId).selectedId).toBe(beat.correctOptionId);
    session = showHintAnimation(session);
    expect(hintRungOf(session)).toBe("shown");
    // Opening it again changes nothing.
    expect(showHintAnimation(session)).toBe(session);
  });

  it("costs what any hint costs, once: the answer is not a first-try right, and the combo breaks", () => {
    const beat = beatOf("u13-hc-ringsize");
    const answer = (prepare: (s: ReturnType<typeof startMcqSession>) => ReturnType<typeof startMcqSession>) => {
      const ready = selectOption(prepare(startMcqSession([beat], "declared")), beat.correctOptionId);
      return commitPick(ready, AT)!;
    };
    const unaided = answer((s) => s);
    const worded = answer((s) => takeHint(s));
    const shown = answer((s) => showHintAnimation(takeHint(s)));
    expect(rightFirstTry(unaided.session.results[0]!)).toBe(true);
    expect(currentRun(unaided.session)).toBe(1);
    for (const hinted of [worded, shown]) {
      expect(hinted.reveal.matchedAnswer).toBe(true);
      expect(hinted.session.results[0]!.hinted).toBe(true);
      expect(rightFirstTry(hinted.session.results[0]!)).toBe(false);
      expect(currentRun(hinted.session)).toBe(0);
    }
    // The animation adds nothing to the record beyond what the first press wrote.
    expect(shown.session.results[0]).toEqual(worded.session.results[0]);
  });

  it("is cleared when the run moves on, and cannot be opened after the answer", () => {
    const beat = beatOf("u13-hc-ringsize");
    const other = beatOf("u13-hc-group");
    let session = showHintAnimation(takeHint(startMcqSession([beat, other], "declared")));
    const committed = commitPick(selectOption(session, beat.correctOptionId), AT)!.session;
    session = advance(committed);
    expect(session.hintUsed).toBeUndefined();
    expect(session.hintShown).toBeUndefined();
    expect(hintRungOf(session)).toBe("none");
    // Hint pressed, then answered: "Show me" no longer records anything.
    const answered = commitPick(selectOption(takeHint(startMcqSession([beat], "declared")), beat.correctOptionId), AT)!.session;
    expect(showHintAnimation(answered)).toBe(answered);
  });

  it("leaves a question with no ladder exactly as it was: one press, one option out", () => {
    const beat = beatOf("u13-hc-group");
    const session = takeHint(startMcqSession([beat], "declared"));
    expect(hintRungOf(session)).toBe("used");
    expect(ruledOutId(session)).toBe(hintOptionId(beat));
    expect(hintOptionId(beat)).not.toBeNull();
    expect(hintOptionId(beat)).not.toBe(beat.correctOptionId);
    expect(showHintAnimation(session)).toBe(session);
    expect(hintNudge(beat).source).not.toBe("ladder");
  });
});
