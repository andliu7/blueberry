/**
 * The owner's stereocentre rule in the Reactions morph (gauntlet 17 Dec fix):
 * no wedge or dash ends on a hydrogen. The morph used to draw the generated
 * species' wedge straight onto the stereocentre's H (2-bromobutane + NaCN,
 * Sn2); buildScene now runs each end of the morph through stereoRule.ts.
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MorphSvg } from "../sandbox/ReactionMode";
import { buildScene, pairFor } from "../sandbox/reactions";
import { REACTION_TABLE } from "../sandbox/reactions.generated";

const mainOf = (p: NonNullable<ReturnType<typeof pairFor>>) => p.outcomes.find((o) => o.main) ?? p.outcomes[0]!;

describe("Reactions morph follows the stereo rule", () => {
  it("never puts a wedge or dash on a bond to H, in any row, at either end", () => {
    for (const p of REACTION_TABLE.pairs) {
      for (const o of p.outcomes) {
        o.products.forEach((_x, form) => {
          const scene = buildScene(p, o, form);
          const el = new Map(scene.atoms.map((a) => [a.key, a.el]));
          for (const b of scene.bonds) {
            for (const s of [b.from, b.to]) {
              if (s?.wedge === undefined) continue;
              expect(el.get(b.a) === "H" || el.get(b.b) === "H", `${p.id} ${b.a}-${b.b}`).toBe(false);
            }
          }
        });
      }
    }
  });

  it("2-bromobutane + NaCN: one stereo bond on a heavy atom at each end, the H gone, the hand still R then S", () => {
    const p = pairFor("2-bromobutane", "cyanide")!;
    const scene = buildScene(p, mainOf(p));
    expect(scene.atoms.some((a) => a.el === "H")).toBe(false);
    const centre = scene.atoms.find((a) => a.key === "0:1")!;
    expect(centre.fromHand).toBe("R");
    expect(centre.toHand).toBe("S");
    const stereoFrom = scene.bonds.filter((b) => b.from?.wedge !== undefined);
    const stereoTo = scene.bonds.filter((b) => b.to?.wedge !== undefined);
    expect(stereoFrom).toHaveLength(1);
    expect(stereoTo).toHaveLength(1);
    expect(stereoTo[0]!.to!.narrow).toBe("0:1");

    // The drawn product (end of the morph) shows exactly that one stereo bond and no H letter.
    const svg = renderToStaticMarkup(createElement(MorphSvg, { scene, t: 1, label: "product", reducedMotion: true }));
    const wedges = (svg.match(/rxn-svg__wedge/g) ?? []).length;
    const hashes = (svg.match(/<g class="rxn-svg__bond[^"]*" opacity="[^"]*">(<line[^>]*><\/line>){6}<\/g>/g) ?? []).length;
    expect(wedges + hashes).toBe(1);
    expect(svg).not.toMatch(/>H</);
  });
});
