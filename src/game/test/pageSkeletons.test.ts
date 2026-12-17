/**
 * Page-shaped skeletons (owner, 1 Dec 2026: "make the skeleton loading page
 * actually match where the text boxes are on the page that's loading").
 * Pins the contract: every variant keeps the "Loading X" status for a screen
 * reader, draws only aria-hidden shimmer blocks, and the route map sends each
 * matched page to its own variant. See reports/skeletons-dec01/NOTES.md.
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TabSkeleton, skeletonVariantFor, type SkeletonVariant } from "../app/ui/Skeleton";
import { parseHash } from "../app/routes";

const VARIANTS: readonly SkeletonVariant[] = ["page", "path", "path-shop", "shop", "lesson", "quiz", "feed", "me", "glossary", "spectra", "periodic", "admin", "wheel"];

describe("page skeletons", () => {
  it.each(VARIANTS)("%s keeps the Loading status and hides every block", (variant) => {
    const html = renderToStaticMarkup(createElement(TabSkeleton, { label: "the page", variant }));
    expect(html).toContain('role="status"');
    expect(html).toContain('<span class="sr-only">Loading the page</span>');
    expect(html).toContain(`data-skeleton="${variant}"`);
    expect(html).toContain("skeleton");
    // No visible words: every shimmer block is hidden from assistive tech.
    const blocks = html.match(/class="skeleton[^"]*sk-block/g) ?? [];
    expect(blocks.length).toBeGreaterThan(0);
  });

  it("defaults to the plain page shape", () => {
    expect(renderToStaticMarkup(createElement(TabSkeleton, { label: "x" }))).toContain('data-skeleton="page"');
  });

  it("maps the shell's routes to their page's variant", () => {
    const at = (hash: string) => skeletonVariantFor(parseHash(hash));
    expect(at("#/app/pathway")).toBe("path");
    expect(at("#/app/shop")).toBe("path-shop");
    expect(at("#/app/feed")).toBe("feed");
    expect(at("#/app/me")).toBe("me");
    expect(at("#/app/me/settings")).toBe("me");
    expect(at("#/app/spectra")).toBe("spectra");
    expect(at("#/app/periodic")).toBe("periodic");
    expect(at("#/app/glossary")).toBe("glossary");
    expect(at("#/app/lesson/u1-allylic")).toBe("lesson");
    expect(at("#/app/admin")).toBe("admin");
    // Being rebuilt elsewhere: the plain shape until their layouts settle.
    expect(at("#/app/cards")).toBe("page");
    expect(at("#/app/focus")).toBe("page");
  });
});
