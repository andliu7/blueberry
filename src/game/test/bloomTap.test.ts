// @vitest-environment jsdom

/** Tapping any blueberry makes it react (lib/bloomTap.ts, owner 25 Dec). */
import { afterEach, describe, expect, it } from "vitest";
import { BLOOM_TAP, berryAt, installBloomTap } from "../../lib/bloomTap";

/** jsdom has no layout, so each berry is given its box by hand. */
function put(html: string, boxes: Record<string, readonly [number, number, number, number]>): void {
  document.body.innerHTML = html;
  for (const [id, [x, y, w, h]] of Object.entries(boxes)) document.getElementById(id)!.getBoundingClientRect = () => ({ x, y, left: x, top: y, width: w, height: h, right: x + w, bottom: y + h, toJSON: () => null });
}
const at = (x: number, y: number, hit: Element | null = null) => berryAt(x, y, hit)?.id ?? null;
let stop: (() => void) | undefined;
afterEach(() => {
  stop?.();
  stop = undefined;
  document.body.innerHTML = "";
});

describe("tap the blueberry", () => {
  it("finds the character and the plain drawing, and nothing beside them", () => {
    put('<div class="berry-origin" id="a"></div><svg aria-label="Blueberry" id="b"></svg>', { a: [0, 0, 50, 50], b: [100, 0, 50, 50] });
    expect([at(10, 10), at(110, 10), at(75, 10)]).toEqual(["a", "b", null]);
  });

  it("leaves a berry that answers taps itself, and the first-load screen, alone", () => {
    put('<button data-own-tap><span class="berry-origin" id="a"></span></button><div id="boot"><svg aria-label="Blueberry" id="b"></svg></div>', { a: [0, 0, 50, 50], b: [100, 0, 50, 50] });
    expect([at(10, 10), at(110, 10)]).toEqual([null, null]);
  });

  it("does not reach a berry behind an open popup", () => {
    put('<div class="berry-origin" id="a"></div><div role="dialog" id="d"><div class="berry-origin" id="b"></div></div>', { a: [0, 0, 50, 50], b: [100, 0, 50, 50] });
    const popup = document.getElementById("d");
    expect([at(10, 10, popup), at(110, 10, popup)]).toEqual([null, "b"]);
  });

  it("tells the character once per press, and only for the main button", () => {
    put('<div class="berry-origin" id="a"></div>', { a: [0, 0, 50, 50] });
    let heard = 0;
    document.getElementById("a")!.addEventListener(BLOOM_TAP, () => (heard += 1));
    stop = installBloomTap();
    const press = (button: number) => document.body.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, clientX: 10, clientY: 10, button }));
    press(0);
    press(2);
    expect(heard).toBe(1);
  });
});
