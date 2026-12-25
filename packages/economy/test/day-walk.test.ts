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

/**
 * The one rule that has changed since the recording: a lesson replay paid 0
 * coins then, and pays 2 now, plus the 5 flawless coins once per node (owner,
 * 25 Dec 2026). Those coins are counted here by hand, straight from the journal,
 * and added to the recorded coin totals. Every other number must match as saved.
 */
function replayCoins(journal: readonly EconomyEvent[]): number {
  const cleared = new Set<string>();
  const flawless = new Set<string>();
  let coins = 0;
  for (const event of [...journal].sort((a, b) => Date.parse(a.at) - Date.parse(b.at))) {
    if (event.kind !== "node_cleared" || event.nodeKind === "quiz") continue;
    const replay = cleared.has(event.nodeId) && event.nodeKind !== "review";
    if (replay) coins += 2;
    if (replay && event.flawless && !flawless.has(event.nodeId)) coins += 5;
    if (event.flawless) flawless.add(event.nodeId);
    cleared.add(event.nodeId);
  }
  return coins;
}

function withReplayCoins(snapshot: unknown, coins: number): unknown {
  const then = snapshot as { diamonds: { balance: number; earned: number; spent: number } };
  return { ...then, diamonds: { ...then.diamonds, balance: then.diamonds.balance + coins, earned: then.diamonds.earned + coins } };
}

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
      expect(asText(snapshot)).toBe(asText(withReplayCoins(item.snapshot, replayCoins(journal))));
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
  // About a hundred derives in all: a few seconds on a busy machine, more than
  // the default 5 s. The time that matters is checked per derive, below.
  it("derives the flag-injected journals as fast as the same events dated recently, and under a second", { timeout: 60_000 }, () => {
    const flagged = recorded.cases.filter((item) => item.name.startsWith("flag"));
    expect(flagged.length).toBeGreaterThan(0);
    // One warm-up derive, so the time zone formatters are built before timing.
    deriveEconomy(recorded.journals[0] as readonly EconomyEvent[], "2026-12-15T15:30:00.000Z");
    for (const item of flagged) {
      const journal = recorded.journals[item.journal] as readonly EconomyEvent[];
      // The same journal with the flag's events moved from 1970 to its first
      // real day: the same events and the same work, minus the 56 years of
      // empty days. What this test guards is that those empty days cost
      // nothing (the old full walk took SECONDS over them, derive.ts).
      const firstReal = journal.find((event) => event.at >= "2000")?.at ?? item.now;
      const recent = journal.map((event) => (event.at < "2000" ? { ...event, at: firstReal } : event)) as readonly EconomyEvent[];
      // Timed in turn, five times each, fastest of each kept (gift-fixes, 17 Dec,
      // round 2). A fixed 100 ms bar on the clock alone was flaky under a loaded
      // run: other test files and other programs stretched it past 100 ms on a
      // derive that takes 40 to 80 ms on a quiet machine. Interleaved, both
      // timings are stretched by the same load, so comparing them holds.
      let tookFlagged = Infinity;
      let tookRecent = Infinity;
      for (let run = 0; run < 5; run += 1) {
        let started = performance.now();
        deriveEconomy(journal, item.now, item.options ?? undefined);
        tookFlagged = Math.min(tookFlagged, performance.now() - started);
        started = performance.now();
        deriveEconomy(recent, item.now, item.options ?? undefined);
        tookRecent = Math.min(tookRecent, performance.now() - started);
      }
      // The empty years add at most the same again plus a little (measured:
      // they add close to nothing). A walk back over them a day at a time adds
      // seconds, and fails both lines, the second even on the busiest machine.
      expect(tookFlagged, `${item.name}: 1970 journal against the same events dated recently (${tookRecent.toFixed(1)} ms)`).toBeLessThan(2 * tookRecent + 30);
      expect(tookFlagged, item.name).toBeLessThan(1000);
    }
  });
});
