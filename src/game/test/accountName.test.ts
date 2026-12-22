/**
 * The name's one save path and its one precedence rule (owner, item 11).
 * accountName.ts says why the account wins over the device.
 */

import { afterEach, describe, expect, it, vi } from "vitest";

const { getSupabase } = vi.hoisted(() => ({ getSupabase: vi.fn() }));
vi.mock("@/lib/supabase", () => ({ getSupabase }));

import { firstNameOf, resolveDisplayName, saveAccountName, saveDisplayName } from "@/lib/accountName";

afterEach(() => {
  getSupabase.mockReset();
});

describe("resolveDisplayName", () => {
  it("prefers the display name, then the first word of the account or sign-in name, then the device", () => {
    expect(resolveDisplayName({ displayName: "Ada99", profileName: "Ada Lovelace", metaName: "Ada L", localName: "ada" })).toBe("Ada99");
    expect(resolveDisplayName({ profileName: "Ada Lovelace", metaName: "Ada L", localName: "ada" })).toBe("Ada");
    expect(resolveDisplayName({ profileName: null, metaName: "Grace Hopper", localName: "ada" })).toBe("Grace");
    expect(resolveDisplayName({ profileName: null, metaName: null, localName: "ada" })).toBe("ada");
  });

  it("never shows the private surname", () => {
    expect(resolveDisplayName({ displayName: null, profileName: "Ada Lovelace", metaName: null, localName: null })).not.toContain("Lovelace");
  });

  it("skips blanks and trims", () => {
    expect(resolveDisplayName({ displayName: "  ", profileName: "   ", metaName: "", localName: "  Grace  " })).toBe("Grace");
    expect(resolveDisplayName({ profileName: null, metaName: undefined, localName: " " })).toBeNull();
    expect(resolveDisplayName({ profileName: null, metaName: null, localName: null })).toBeNull();
  });
});

describe("saveDisplayName", () => {
  function fakeClient(error: unknown, rows: unknown = error ? null : [{ id: "u1" }]) {
    const select = vi.fn(() => Promise.resolve({ data: rows, error }));
    const eq = vi.fn(() => ({ select }));
    const update = vi.fn(() => ({ eq }));
    const from = vi.fn(() => ({ update }));
    return { from, update, eq, select, client: { from } };
  }

  it("writes display_name, never full_name", async () => {
    const fake = fakeClient(null);
    getSupabase.mockResolvedValue(fake.client);
    expect(await saveDisplayName("u1", "  Ada   L ")).toEqual({});
    expect(fake.update).toHaveBeenCalledWith({ display_name: "Ada L" });
    expect(fake.eq).toHaveBeenCalledWith("id", "u1");
  });

  it("refuses a name the display-name rule blocks before asking the server", async () => {
    const fake = fakeClient(null);
    getSupabase.mockResolvedValue(fake.client);
    expect((await saveDisplayName("u1", "BlueberryAdmin")).error).toContain("kept for Blueberry");
    expect((await saveDisplayName("u1", "x")).error).toEqual(expect.any(String));
    expect(fake.update).not.toHaveBeenCalled();
  });

  it("turns the server's refusal into the student's sentence", async () => {
    getSupabase.mockResolvedValue(fakeClient({ message: "display_name: limit" }).client);
    expect((await saveDisplayName("u1", "Ada")).error).toContain("times a month");
  });

  it("says so when the column is not live yet", async () => {
    getSupabase.mockResolvedValue(fakeClient({ code: "42703", message: "column display_name does not exist" }).client);
    expect((await saveDisplayName("u1", "Ada")).error).toContain("not switched on yet");
  });
});

describe("firstNameOf", () => {
  it("keeps the first word", () => {
    expect(firstNameOf("Ada Lovelace")).toBe("Ada");
    expect(firstNameOf("  Grace   Hopper ")).toBe("Grace");
    expect(firstNameOf("Bloom")).toBe("Bloom");
  });

  it("returns null for no name", () => {
    expect(firstNameOf(null)).toBeNull();
    expect(firstNameOf("   ")).toBeNull();
  });
});

describe("saveAccountName", () => {
  /** `rows` is what `.select("id")` hands back: the rows the update changed. */
  function fakeClient(error: unknown, rows: unknown = error ? null : [{ id: "u1" }]) {
    const select = vi.fn(() => Promise.resolve({ data: rows, error }));
    const eq = vi.fn(() => ({ select }));
    const update = vi.fn(() => ({ eq }));
    const from = vi.fn(() => ({ update }));
    return { from, update, eq, select, client: { from } };
  }

  it("updates the student's own profiles row", async () => {
    const fake = fakeClient(null);
    getSupabase.mockResolvedValue(fake.client);

    expect(await saveAccountName("u1", "Ada Lovelace")).toEqual({});
    expect(fake.from).toHaveBeenCalledWith("profiles");
    expect(fake.update).toHaveBeenCalledWith({ full_name: "Ada Lovelace" });
    expect(fake.eq).toHaveBeenCalledWith("id", "u1");
    expect(fake.select).toHaveBeenCalledWith("id");
  });

  it("returns an error when no row matched, so the UI never says saved for nothing", async () => {
    getSupabase.mockResolvedValue(fakeClient(null, []).client);
    expect((await saveAccountName("u1", "Ada")).error).toEqual(expect.any(String));
  });

  it("returns an error when the update fails", async () => {
    getSupabase.mockResolvedValue(fakeClient({ message: "permission denied" }).client);
    const result = await saveAccountName("u1", "Ada");
    expect(result.error).toEqual(expect.any(String));
  });

  it("returns an error when there is no client", async () => {
    getSupabase.mockResolvedValue(null);
    expect((await saveAccountName("u1", "Ada")).error).toEqual(expect.any(String));
    getSupabase.mockRejectedValue(new Error("chunk failed"));
    expect((await saveAccountName("u1", "Ada")).error).toEqual(expect.any(String));
  });
});
