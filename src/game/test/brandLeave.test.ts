/** The logo: where it goes, when it asks first, and what its hover says. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { brandHref, brandTarget, leaveReason } from "../app/brandLeave";
import { BrandMark } from "../app/ui/BrandMark";

afterEach(() => vi.unstubAllGlobals());

const device = (...on: string[]) => vi.stubGlobal("window", { matchMedia: (q: string) => ({ matches: on.includes(q) }) });

describe("the logo", () => {
  it("goes to the website in a browser with a mouse, and to the Path in the app", () => {
    device();
    expect(brandHref(brandTarget())).toBe("#/");
    device("(hover: none)");
    expect(brandHref(brandTarget())).toBe("#/app/pathway");
    device("(display-mode: standalone)");
    expect(brandTarget()).toBe("path");
    device();
    vi.stubGlobal("Capacitor", { isNativePlatform: () => true });
    expect(brandTarget()).toBe("path");
  });

  it("asks only when a card round or a focus session is open", () => {
    const idle = { inCards: false, inFocus: false, alreadyThere: false };
    expect(leaveReason(idle)).toBeNull();
    expect(leaveReason({ ...idle, inCards: true, inFocus: true })).toBe("cards");
    expect(leaveReason({ ...idle, inFocus: true })).toBe("focus");
    expect(leaveReason({ ...idle, inFocus: true, alreadyThere: true })).toBeNull();
  });

  it("carries Home over Page behind Blue over Berry", () => {
    const words = renderToStaticMarkup(createElement(BrandMark)).replace(/<svg.*?<\/svg>/g, "").replace(/<[^>]+>/g, "");
    expect(words).toBe("BlueHomeBerryPage");
  });
});
