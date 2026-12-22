// @vitest-environment jsdom
/**
 * The shared sliding switch (components/ui/slide-toggle.tsx, 17 Dec).
 *
 * Pins what a keyboard and a screen reader rely on: it is a button with
 * role="switch" and aria-checked, Space and Enter each flip it exactly once,
 * a held key does not flip it again, other keys do nothing, and a disabled
 * switch ignores everything. Also pins the motion's shape in the stylesheet:
 * each state names its own leading edge, and reduced motion turns it off.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { act, createElement, useState } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it } from "vitest";
import { SlideToggle } from "@/components/ui/slide-toggle";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function mount(disabled = false) {
  const flips: boolean[] = [];
  function Host() {
    const [on, setOn] = useState(false);
    return createElement(SlideToggle, {
      checked: on,
      disabled,
      "aria-label": "Strict mode",
      onCheckedChange: (next: boolean) => {
        flips.push(next);
        setOn(next);
      },
    });
  }
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  act(() => root.render(createElement(Host)));
  const button = host.querySelector<HTMLButtonElement>("button")!;
  const key = (type: "keydown" | "keyup", k: string, repeat = false) => {
    const event = new KeyboardEvent(type, { key: k, repeat, bubbles: true, cancelable: true });
    act(() => {
      button.dispatchEvent(event);
    });
    return event;
  };
  return {
    button,
    flips,
    key,
    unmount() {
      act(() => root.unmount());
      host.remove();
    },
  };
}

describe("the slide toggle", () => {
  it("is a switch a screen reader can name and read", () => {
    const m = mount();
    expect(m.button.getAttribute("role")).toBe("switch");
    expect(m.button.getAttribute("type")).toBe("button");
    expect(m.button.getAttribute("aria-checked")).toBe("false");
    expect(m.button.getAttribute("aria-label")).toBe("Strict mode");
    m.unmount();
  });

  it("flips once on Enter and once on Space, and stops the page scrolling on Space", () => {
    const m = mount();
    const enter = m.key("keydown", "Enter");
    expect(enter.defaultPrevented).toBe(true);
    expect(m.button.getAttribute("aria-checked")).toBe("true");
    expect(m.button.getAttribute("data-state")).toBe("on");
    const space = m.key("keydown", " ");
    expect(space.defaultPrevented).toBe(true);
    // The browser's own click for Space comes on key up; that one is cancelled.
    expect(m.key("keyup", " ").defaultPrevented).toBe(true);
    expect(m.button.getAttribute("aria-checked")).toBe("false");
    expect(m.flips).toEqual([true, false]);
    m.unmount();
  });

  it("ignores a held key's repeats and every other key", () => {
    const m = mount();
    m.key("keydown", " ");
    m.key("keydown", " ", true);
    m.key("keydown", " ", true);
    m.key("keydown", "a");
    m.key("keydown", "Tab");
    expect(m.flips).toEqual([true]);
    m.unmount();
  });

  it("flips on a click too", () => {
    const m = mount();
    act(() => m.button.click());
    expect(m.button.getAttribute("aria-checked")).toBe("true");
    m.unmount();
  });

  it("does nothing while disabled", () => {
    const m = mount(true);
    m.key("keydown", "Enter");
    m.key("keydown", " ");
    act(() => m.button.click());
    expect(m.flips).toEqual([]);
    expect(m.button.getAttribute("aria-checked")).toBe("false");
    m.unmount();
  });

  it("stretches the leading edge first in both directions, and holds still under reduced motion", () => {
    const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../../components/ui/slide-toggle.css"), "utf8");
    const on = css.match(/\[data-state="on"\] \.slide-toggle__knob \{([^}]*)\}/)?.[1] ?? "";
    const off = css.match(/\[data-state="off"\] \.slide-toggle__knob \{([^}]*)\}/)?.[1] ?? "";
    // Going right the right edge leads with no delay and the left follows after the lag; going left, the mirror.
    expect(on).toMatch(/right var\(--st-lead\) var\(--bb-ease-spring\),\s*left var\(--st-follow\) var\(--bb-ease-spring\) var\(--st-lag\)/);
    expect(off).toMatch(/left var\(--st-lead\) var\(--bb-ease-spring\),\s*right var\(--st-follow\) var\(--bb-ease-spring\) var\(--st-lag\)/);
    expect(css).toMatch(/html\[data-motion="reduced"\] \.slide-toggle \.slide-toggle__knob \{\s*transition: none/);
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)/);
  });
});
