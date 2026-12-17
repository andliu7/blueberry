/**
 * The day walk skips quiet days without changing a single number.
 *
 * deriveEconomy used to walk every calendar day from the first event to now.
 * The unlock-all flag dates its events 1970-01-01, so that walk was about
 * 20,000 days and a derive took seconds, which froze any screen deriving on a
 * timer. The walk now jumps over days that cannot change the answer.
 *
 * The proof that it changed nothing: fixtures/day-walk-snapshots.json holds
 * snapshots and receipts recorded from the build BEFORE the change, for empty,
 * single-event, real-looking, mixed time zone, long-gap and flag-injected
 * journals at several clock readings. Every one must come out identical now.
 * The file must never be regenerated from the new code, or it proves nothing.
 *
 * These journals carry the flag's events directly, so nothing here depends on
 * the app's dev flags.
 */

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { deriveEconomy, receiptFor, type DeriveOptions } from "../src/derive.ts";
import type { EconomyEvent } from "../src/journal.ts";

interface Recorded {
  readonly cases: readonly {
    readonly name: string;
    readonly journal: number;
    readonly now: string;
    readonly options: DeriveOptions | null;
    readonly snapshot: unknown;
  }[];
  readonly receipts: readonly {
    readonly name: string;
    readonly journal: number;
    readonly event: EconomyEvent;
    readonly now: string;
    readonly receipt: unknown;
  }[];
  readonly journals: readonly (readonly EconomyEvent[])[];
}

const recorded = JSON.parse(
  readFileSync(new URL("./fixtures/day-walk-snapshots.json", import.meta.url), "utf8"),
) as Recorded;

// Compared as JSON text, because that is the form the recording was saved in:
// equal text means equal values down to the last digit.
const asText = (value: unknown): string => JSON.stringify(value);

describe("the day walk matches the full walk it replaced", () => {
  it("covers the journals it promises to", () => {
    const names = recorded.cases.map((item) => item.name).join("\n");
    for (const shape of ["empty", "single today", "single long ago", "real new york", "real mixed zones", "gap returned", "flag only", "flag plus real", "flag plus gap"]) {
      expect(names).toContain(shape);
    }
  });

  for (const item of recorded.cases) {
    it(`snapshot: ${item.name}`, () => {
      const journal = recorded.journals[item.journal] as readonly EconomyEvent[];
      const snapshot = deriveEconomy(journal, item.now, item.options ?? undefined);
      expect(asText(snapshot)).toBe(asText(item.snapshot));
    });
  }

  for (const item of recorded.receipts) {
    it(`receipt: ${item.name}`, () => {
      const journal = recorded.journals[item.journal] as readonly EconomyEvent[];
      expect(asText(receiptFor(journal, item.event, item.now))).toBe(asText(item.receipt));
    });
  }
});

describe("a journal reaching back to 1970 derives quickly", () => {
  it("derives the flag-injected journals in well under 100 ms each", () => {
    const flagged = recorded.cases.filter((item) => item.name.startsWith("flag"));
    expect(flagged.length).toBeGreaterThan(0);
    // One warm-up derive, so the time zone formatters are built before timing.
    deriveEconomy(recorded.journals[0] as readonly EconomyEvent[], "2026-12-15T15:30:00.000Z");
    for (const item of flagged) {
      const journal = recorded.journals[item.journal] as readonly EconomyEvent[];
      const started = performance.now();
      deriveEconomy(journal, item.now, item.options ?? undefined);
      const took = performance.now() - started;
      expect(took, item.name).toBeLessThan(100);
    }
  });
});
