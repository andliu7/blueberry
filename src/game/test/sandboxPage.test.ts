/**
 * The sandbox route and a server render of the molecule screen: the hash
 * parses both ways, the title row exists, and the page draws every curated
 * molecule without throwing (2-D and 3-D, both in the markup).
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { hrefForSandbox, parseHash, sandboxHash } from "../app/routes";
import { labelForRoute } from "../../lib/useDocumentTitle";
import SandboxPage from "../sandbox/SandboxPage";
import { stereoMolecules } from "../sandbox/stereo";

describe("sandbox route", () => {
  it("parses molecule and reaction mode, with and without an id", () => {
    expect(parseHash("#/app/sandbox")).toEqual({ kind: "sandbox", mode: "molecule", id: null });
    expect(parseHash("#/app/sandbox/molecule/menthol")).toEqual({ kind: "sandbox", mode: "molecule", id: "menthol" });
    expect(parseHash("#/app/sandbox/molecule/menthol?hand=mirror")).toEqual({ kind: "sandbox", mode: "molecule", id: "menthol" });
    expect(parseHash("#/app/sandbox/react")).toEqual({ kind: "sandbox", mode: "react", id: null });
    expect(parseHash("#/app/sandbox/react/sn2-1")).toEqual({ kind: "sandbox", mode: "react", id: "sn2-1" });
  });
  it("builds hashes that parse back", () => {
    expect(hrefForSandbox()).toBe("#/app/sandbox");
    expect(sandboxHash).toBe(hrefForSandbox);
    for (const [mode, id] of [["molecule", "menthol"], ["react", null], ["react", "x"]] as const) {
      const r = parseHash(hrefForSandbox(mode, id));
      expect(r).toEqual({ kind: "sandbox", mode, id });
    }
  });
  it("titles the page", () => {
    expect(labelForRoute("app/sandbox")).toBe("Sandbox");
    expect(labelForRoute("app/sandbox/molecule/menthol")).toBe("Sandbox");
  });
});

describe("sandbox page renders", () => {
  for (const m of stereoMolecules()) {
    it(m.id, () => {
      const html = renderToStaticMarkup(createElement(SandboxPage, { mode: "molecule", id: m.id, reducedMotion: true }));
      expect(html).toContain("sbx-2d");
      expect(html).toContain("sbx-3d");
      expect(html).toContain("Type a name or SMILES");
    });
  }
  // Piece B: reaction mode is its own lazy chunk (ReactionMode.tsx, tested in
  // sandboxReactions.test.ts); the page shows its plain loading line first.
  it("reaction mode loads lazily, with a plain loading line", () => {
    const html = renderToStaticMarkup(createElement(SandboxPage, { mode: "react", id: null, reducedMotion: true }));
    expect(html).toContain("Loading reactions");
  });
});
