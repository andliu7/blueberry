/**
 * The reaction wheel's layout and highlight model (PLAN.md piece B).
 *
 * Runs the real generated group through layoutWheel at phone and desktop sizes,
 * both rings and both variants, and proves: no readable box overlaps another
 * or leaves the wheel, no text is under 12 px, every spoke has a tap area of at
 * least 44 px, every arrow carries its reagents (full lines on desktop, the
 * short form on a phone), a tap on each product lands on that spoke, and the highlight
 * state machine does what the plan says.
 */
import { describe, expect, it } from "vitest";

import { GROUP } from "../cards/wheel/aldehydesKetones.generated";
import {
  centreMol,
  collisions,
  corners,
  drawable,
  emphasisOf,
  hitTest,
  layoutWheel,
  LIFT_PRODUCT,
  liftOf,
  MIN_TAP,
  PLATE_PAD,
  MIN_TEXT,
  molById,
  polysOverlap,
  primeRuns,
  nextSelection,
  noneTip,
  NOTHING,
  PATH_FONT,
  PATH_UNIT,
  ringReactions,
  spokeInputs,
  stepFocus,
  tapSquare,
  WIDE_FROM,
  type WheelLayout,
} from "../cards/wheel/wheelModel";

/** The wheel's square at 390 px (16 px gutters) and inside the 1280 px desktop grid. */
const SIZES = [358, 760] as const;

function layouts(): { name: string; size: number; layout: WheelLayout }[] {
  const out: { name: string; size: number; layout: WheelLayout }[] = [];
  for (const size of SIZES) {
    for (const ring of GROUP.rings) {
      for (const v of GROUP.variants) {
        out.push({ name: `${size}/${ring.id}/${v.id}`, size, layout: layoutWheel(centreMol(GROUP, ring.id, v.id), spokeInputs(GROUP, ring.id, v.id), size) });
      }
    }
  }
  return out;
}
const ALL = layouts();

describe("reaction wheel layout", () => {
  it("meets every rule at phone and desktop width, both rings, both variants", () => {
    for (const { name, layout } of ALL) {
      expect(collisions(layout), name).toEqual([]);
      expect(layout.ok, name).toBe(true);
    }
  });

  it("writes reagents along every arrow at rest: the full lines on desktop, the short form on a phone", () => {
    for (const { name, size, layout } of ALL) {
      expect(layout.wide, name).toBe(size >= WIDE_FROM);
      const ring = name.split("/")[1]!;
      const rxs = ringReactions(GROUP, ring);
      for (const s of layout.spokes) {
        const r = rxs.find((x) => x.id === s.id)!;
        expect(s.reagents, `${name} ${s.id}`).not.toBeNull();
        expect(s.reagents!.lines.map((l) => l.text), `${name} ${s.id}`).toEqual(size >= WIDE_FROM ? r.reagents : r.short);
        expect(s.reagents!.font, `${name} ${s.id}`).toBeGreaterThanOrEqual(MIN_TEXT);
        // Rotated along the shaft (flipped half a turn on the left so it reads left to right).
        const shaft = ((s.angle * 180) / Math.PI) % 180;
        const turn = ((s.reagents!.rotate % 180) + 180) % 180;
        expect(Math.min(Math.abs(turn - ((shaft + 180) % 180)), 180 - Math.abs(turn - ((shaft + 180) % 180))), `${name} ${s.id} rotation`).toBeLessThan(0.5);
        // Its middle sits on the arrow, between the centre and the product.
        const { x1, y1, x2, y2 } = s.arrow;
        const len = Math.hypot(x2 - x1, y2 - y1);
        const t = ((s.reagents!.x - x1) * (x2 - x1) + (s.reagents!.y - y1) * (y2 - y1)) / (len * len);
        const off = Math.abs((s.reagents!.x - x1) * (y2 - y1) - (s.reagents!.y - y1) * (x2 - x1)) / len;
        expect(t, `${name} ${s.id} along`).toBeGreaterThan(0);
        expect(t, `${name} ${s.id} along`).toBeLessThan(1);
        expect(off, `${name} ${s.id} across`).toBeLessThan(0.5);
      }
    }
  });

  it("at 358 px every spoke's reagent box clears every other reagent box, every product and the centre", () => {
    for (const { name, size, layout } of ALL) {
      if (size !== 358) continue;
      const boxes = layout.spokes.map((s) => ({ id: s.id, poly: s.reagents!.poly }));
      for (let i = 0; i < boxes.length; i++) {
        expect(polysOverlap(boxes[i]!.poly, corners(layout.centre)), `${name} ${boxes[i]!.id} centre`).toBe(false);
        for (const s of layout.spokes) expect(polysOverlap(boxes[i]!.poly, corners(s.product ?? s.none!)), `${name} ${boxes[i]!.id} x ${s.id} product`).toBe(false);
        for (let j = i + 1; j < boxes.length; j++) expect(polysOverlap(boxes[i]!.poly, boxes[j]!.poly), `${name} ${boxes[i]!.id} x ${boxes[j]!.id}`).toBe(false);
      }
    }
  });

  it("at 358 px keeps one-line neighbours from running into each other (R″OH and H₂O, wheel-entry r3)", () => {
    // Clear distance between two convex boxes, corner to edge.
    const seg = (p: { x: number; y: number }, a: { x: number; y: number }, b: { x: number; y: number }) => {
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy)));
      return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
    };
    const gap = (A: readonly { x: number; y: number }[], B: readonly { x: number; y: number }[]) => {
      let m = Infinity;
      for (const [P, Q] of [[A, B], [B, A]] as const) for (const p of P) for (let k = 0; k < 4; k++) m = Math.min(m, seg(p, Q[k]!, Q[(k + 1) % 4]!));
      return m;
    };
    for (const v of GROUP.variants) {
      const layout = ALL.find((l) => l.name === `358/carbonyl/${v.id}`)!.layout;
      const box = (id: string) => layout.spokes.find((s) => s.id === id)!.reagents!.poly;
      // Round 2 left these 1-3 px apart, so the two labels read as one line.
      expect(gap(box("hydrate"), box("hemiacetal")), v.id).toBeGreaterThanOrEqual(16);
      expect(gap(box("cyanohydrin"), box("hydrate")), v.id).toBeGreaterThanOrEqual(16);
    }
  });

  it("cuts a subscript after a prime into its own run, so it can sit against the R″", () => {
    expect(primeRuns("Ph₃P=CR″₂")).toEqual([
      { t: "Ph₃P=CR", pull: false },
      { t: "″", pull: false },
      { t: "₂", pull: true },
    ]);
    expect(primeRuns("1. R″MgBr").every((r) => !r.pull)).toBe(true);
    expect(primeRuns("R″₂NH").map((r) => r.t).join("")).toBe("R″₂NH");
  });

  it("gives every reaction a short reagent form of one or two lines", () => {
    for (const r of GROUP.reactions) {
      expect(r.short.length, r.id).toBeGreaterThanOrEqual(1);
      expect(r.short.length, r.id).toBeLessThanOrEqual(2);
    }
  });

  it("prints the rim line under a product that starts from something other than the drawn centre", () => {
    for (const { name, layout } of ALL) {
      const [, ring, variant] = name.split("/");
      for (const s of layout.spokes) {
        const r = GROUP.reactions.find((x) => x.id === s.id)!;
        const v = r.variants[variant!]!;
        const rim = "none" in v ? undefined : v.rim;
        if (rim === undefined) {
          expect(s.rim, `${name} ${s.id}`).toBeNull();
          continue;
        }
        expect(s.rim?.text, `${name} ${s.id}`).toBe(rim);
        // Inside the product's box, so the overlap tests cover it.
        const p = s.product!;
        expect(Math.abs(s.rim!.y - p.cy) <= p.h / 2, `${name} ${s.id}`).toBe(true);
        expect(ring).toBeDefined();
      }
    }
    const can = GROUP.reactions.find((x) => x.id === "cannizzaro")!.variants["aldehyde"]!;
    expect("none" in can ? null : can.rim).toBe("R = Ph");
    const halo = GROUP.reactions.find((x) => x.id === "haloform")!.variants["ketone"]!;
    expect("none" in halo ? null : halo.rim).toBe("R′ = CH₃");
  });

  it("never draws text under 12 px", () => {
    for (const { name, layout } of ALL) {
      expect(layout.centre.font, name).toBeGreaterThanOrEqual(MIN_TEXT);
      for (const s of layout.spokes) {
        if (s.product !== null) expect(s.product.font, `${name} ${s.id}`).toBeGreaterThanOrEqual(MIN_TEXT);
        if (s.reagents !== null) expect(s.reagents.font, `${name} ${s.id}`).toBeGreaterThanOrEqual(MIN_TEXT);
        if (s.rim !== null) expect(s.rim.font, `${name} ${s.id}`).toBeGreaterThanOrEqual(MIN_TEXT);
      }
    }
  });

  it("gives every spoke a tap area of at least 44 px, and a tap on each product picks that spoke", () => {
    for (const { name, layout } of ALL) {
      for (const s of layout.spokes) {
        // A 44 px square, turned with the spoke, that taps this spoke and nothing else.
        expect(tapSquare(layout, s.id), `${name} ${s.id}`).not.toBeNull();
        expect(MIN_TAP).toBe(44);
        expect(hitTest(layout, { x: s.tap.cx, y: s.tap.cy }), `${name} ${s.id}`).toEqual({ kind: "spoke", id: s.id });
        // The arrow's middle is inside the spoke's own wedge, and the wedge is 44 px across where the product sits.
        const mid = { x: (s.arrow.x1 + s.arrow.x2) / 2, y: (s.arrow.y1 + s.arrow.y2) / 2 };
        expect(hitTest(layout, mid), `${name} ${s.id} arrow`).toEqual({ kind: "spoke", id: s.id });
      }
      expect(hitTest(layout, { x: layout.cx, y: layout.cy })).toEqual({ kind: "centre" });
    }
  });

  it("keeps the arrow pointing from the centre out to its product", () => {
    for (const { name, layout } of ALL) {
      for (const s of layout.spokes) {
        const d1 = Math.hypot(s.arrow.x1 - layout.cx, s.arrow.y1 - layout.cy);
        const d2 = Math.hypot(s.arrow.x2 - layout.cx, s.arrow.y2 - layout.cy);
        expect(d2 - d1, `${name} ${s.id}`).toBeGreaterThanOrEqual(layout.wide ? 40 : 22);
      }
    }
  });

  it("draws the picked path at a readable size: bonds of 18 px or more, labels of 12 px or more", () => {
    // The wheel may shrink bonds on a phone; the path card never does.
    expect(PATH_UNIT).toBeGreaterThanOrEqual(18);
    expect(PATH_FONT).toBeGreaterThanOrEqual(MIN_TEXT);
    // On desktop the rim structures themselves stay at 18 px or more.
    for (const { name, size, layout } of ALL) if (size >= WIDE_FROM) expect(layout.unit, name).toBeGreaterThanOrEqual(18);
    // On a phone the rim bonds stay at 12 px or more, so a 12 px label never swallows its bond.
    for (const { name, size, layout } of ALL) if (size < WIDE_FROM) expect(layout.unit, name).toBeGreaterThanOrEqual(12);
  });
});

describe("the lifted path", () => {
  it("grows the picked product to about 1.3x on every spoke at both widths, and keeps the lit arrow readable", () => {
    for (const { name, layout } of ALL) {
      for (const sp of layout.spokes) {
        const lift = liftOf(layout, sp.id)!;
        const tag = `${name}/${sp.id}`;
        // The product always grows; on a short arrow (or where the plate would cover the spoke's own reagents) the
        // centre gives up its growth first, then the product.
        expect(lift.product, tag).toBeGreaterThanOrEqual(1.05);
        expect(lift.centre, tag).toBeGreaterThanOrEqual(1);
        const { x1, y1, x2, y2 } = lift.arrow;
        const len = Math.hypot(x2 - x1, y2 - y1);
        const was = Math.hypot(sp.arrow.x2 - sp.arrow.x1, sp.arrow.y2 - sp.arrow.y1);
        expect(len, tag).toBeGreaterThanOrEqual(Math.min(was, layout.wide ? 36 : 20) - 1e-6);
        // Trimmed, never lengthened, and still pointing outward.
        expect(len, tag).toBeLessThanOrEqual(was + 1e-6);
        expect(Math.hypot(x2 - layout.cx, y2 - layout.cy), tag).toBeGreaterThan(Math.hypot(x1 - layout.cx, y1 - layout.cy));
        // The grown plate stays inside the drawing.
        const b = sp.product ?? sp.none!;
        const hw = (b.w / 2 + PLATE_PAD) * lift.product;
        const hh = (b.h / 2 + PLATE_PAD) * lift.product;
        expect(b.cx + lift.dx - hw, tag).toBeGreaterThanOrEqual(0);
        expect(b.cx + lift.dx + hw, tag).toBeLessThanOrEqual(layout.width);
        expect(b.cy + lift.dy - hh, tag).toBeGreaterThanOrEqual(0);
        expect(b.cy + lift.dy + hh, tag).toBeLessThanOrEqual(layout.height);
      }
      // Most picks get the full lift.
      const big = layout.spokes.filter((sp) => liftOf(layout, sp.id)!.product >= 1.2).length;
      expect(big / layout.spokes.length, name).toBeGreaterThanOrEqual(0.6);
      expect(Math.max(...layout.spokes.map((sp) => liftOf(layout, sp.id)!.product)), name).toBe(LIFT_PRODUCT);
    }
  });

  it("tags a no-reaction tip with what does not happen when the data names it", () => {
    expect(noneTip("No Cannizzaro: a ketone has no H on the C=O carbon to pass along.", false)).toBe("No Cannizzaro");
    expect(noneTip("No Cannizzaro: a ketone has no H on the C=O carbon to pass along.", true)).toBe("No Cannizzaro");
    expect(noneTip("Ketones have no H on the C=O carbon, so nothing happens.", true)).toBe("No reaction");
    expect(noneTip(null, false)).toBe("None");
    // The ketone's Cannizzaro spoke on the real data: never a bare "None" (a ketone with an alpha H does react with hot NaOH).
    for (const { name, layout } of ALL) {
      const sp = layout.spokes.find((s) => s.id === "cannizzaro");
      if (sp?.none != null) expect(sp.none.lines, name).toEqual(["No Cannizzaro"]);
    }
  });
});

describe("drawing rules", () => {
  it("writes R groups as their labels and draws the aldehyde H", () => {
    const ald = drawable(molById(GROUP, GROUP.rings[0]!.centre["aldehyde"]!));
    expect(ald.atoms.map((a) => a.el).sort()).toEqual(["C", "H", "O", "R"]);
    const ket = drawable(molById(GROUP, GROUP.rings[0]!.centre["ketone"]!));
    expect(ket.atoms.map((a) => a.el).sort()).toEqual(["C", "O", "R", "R′"]);
    // No dummy atom ever reaches a drawing.
    for (const m of GROUP.mols) expect(drawable(m).atoms.some((a) => a.el === "*"), m.id).toBe(false);
  });
});

describe("highlight state", () => {
  const ring = ringReactions(GROUP, "carbonyl");
  const ids = ring.map((r) => r.id);

  it("toggles a spoke, swaps to another, and clears", () => {
    let s = nextSelection(NOTHING, { type: "spoke", id: "grignard" });
    expect(s).toEqual({ kind: "spoke", id: "grignard" });
    s = nextSelection(s, { type: "spoke", id: "wittig" });
    expect(s).toEqual({ kind: "spoke", id: "wittig" });
    expect(nextSelection(s, { type: "spoke", id: "wittig" })).toEqual(NOTHING);
    expect(nextSelection(s, { type: "clear" })).toEqual(NOTHING);
    const f = nextSelection(s, { type: "family", id: "add-o" });
    expect(f).toEqual({ kind: "family", id: "add-o" });
    expect(nextSelection(f, { type: "family", id: "add-o" })).toEqual(NOTHING);
  });

  it("lights the picked spoke, outlines its partners and dims the rest", () => {
    const sel = { kind: "spoke", id: "imine" } as const;
    const em = Object.fromEntries(GROUP.reactions.map((r) => [r.id, emphasisOf(sel, r, GROUP.reactions)]));
    expect(em["imine"]).toBe("on");
    expect(em["enamine"]).toBe("related");
    expect(em["wolff-kishner"]).toBe("related");
    expect(em["grignard"]).toBe("dim");
    expect(ring.filter((r) => em[r.id] === "on")).toHaveLength(1);
    for (const r of ring) expect(emphasisOf(NOTHING, r, GROUP.reactions)).toBe("rest");
  });

  it("never outlines a partner that ends in no reaction, so only one lit path ends in a product", () => {
    const sel = { kind: "spoke", id: "hydride-reduction" } as const;
    const can = GROUP.reactions.find((r) => r.id === "cannizzaro")!;
    expect(emphasisOf(sel, can, GROUP.reactions, "aldehyde")).toBe("related");
    expect(emphasisOf(sel, can, GROUP.reactions, "ketone")).toBe("dim");
    for (const v of GROUP.variants) {
      for (const picked of GROUP.reactions) {
        for (const r of GROUP.reactions) {
          if (emphasisOf({ kind: "spoke", id: picked.id }, r, GROUP.reactions, v.id) !== "related") continue;
          expect("none" in r.variants[v.id]!, `${v.id} ${picked.id} -> ${r.id}`).toBe(false);
        }
      }
    }
  });

  it("lights a whole family from its legend chip", () => {
    const sel = { kind: "family", id: "add-hc" } as const;
    for (const r of ring) expect(emphasisOf(sel, r, GROUP.reactions)).toBe(r.family === "add-hc" ? "on" : "dim");
  });

  it("moves focus clockwise and back with the arrow keys, wrapping", () => {
    expect(stepFocus(ids, null, 1)).toBe(ids[0]);
    expect(stepFocus(ids, ids[0]!, -1)).toBe(ids[ids.length - 1]);
    expect(stepFocus(ids, ids[ids.length - 1]!, 1)).toBe(ids[0]);
    expect(stepFocus(ids, ids[3]!, 1)).toBe(ids[4]);
    expect(stepFocus(ids, ids[3]!, "first")).toBe(ids[0]);
    expect(stepFocus(ids, ids[3]!, "last")).toBe(ids[ids.length - 1]);
  });
});
