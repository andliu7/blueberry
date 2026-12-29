import { createHash } from "node:crypto";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

describe("Google's own sign-in button", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });
  const draw = async () => {
    const { GoogleDirectButton } = await import("@/components/ui/google-direct-button");
    return renderToStaticMarkup(createElement(GoogleDirectButton, { fallback: "usual button", onError: () => {} }));
  };

  it("shows the usual button until it is switched on", async () => {
    vi.stubEnv("VITE_GOOGLE_SIGNIN_CLIENT_ID", "");
    expect(await draw()).toBe("usual button");
  });

  it("makes room for Google's button once it is switched on", async () => {
    vi.stubEnv("VITE_GOOGLE_SIGNIN_CLIENT_ID", "abc.apps.googleusercontent.com");
    vi.stubGlobal("window", globalThis);
    expect(await draw()).toContain("ga-google-direct");
    vi.unstubAllGlobals();
  });

  it("gives Google the hash and keeps the original, new each time", async () => {
    const { makeNonce } = await import("@/components/ui/google-direct-button");
    const [one, two] = [await makeNonce(), await makeNonce()];
    expect(one.hashed).toBe(createHash("sha256").update(one.raw).digest("hex"));
    expect(one.raw).not.toBe(two.raw);
  });
});
