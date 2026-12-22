/**
 * The figures the admin side panel draws, worked out from what was read (round 2, 17 Dec).
 *
 * Pure functions only, so the tests can pin them. The panel (AdminPanel.tsx) and its
 * graphics (PanelCharts.tsx) only draw what these return. Every function keeps the
 * honesty rule: a part that was not read gives null, never a made-up number.
 *
 * Points to: adminHomeLive.ts (the home's reads), statsLive.ts (the Learners board's reads).
 */
import type { AdminHomeData } from "./adminHomeData";
import type { LiveStats } from "./statsLive";

const isLive = (data: AdminHomeData | null, part: string): boolean => data !== null && data.liveParts.includes(part);

/** One thing that wants the owner, as the admin home's "needs you" strip lists it. */
export interface HealthItem {
  readonly id: string;
  readonly text: string;
  /** The admin page that shows it in full. */
  readonly page: string;
}

/**
 * The health check. `checked` is false when nothing was read, so the panel says
 * "not checked" rather than "all calm". Same rule as the admin home: only flagged
 * questions in the activity feed raise an item today.
 */
export function healthCheck(data: AdminHomeData | null): { checked: boolean; items: HealthItem[] } {
  if (!isLive(data, "feed")) return { checked: false, items: [] };
  const flags = data!.feed.filter((f) => f.kind === "flag").length;
  const items: HealthItem[] = flags > 0 ? [{ id: "flag", text: `${flags} flagged ${flags === 1 ? "question" : "questions"} to review`, page: "activity" }] : [];
  return { checked: true, items };
}

/**
 * Activation, the panel's gauge: of the people who signed up in the period, the share
 * who also finished a lesson. Null when the funnel was not read or nobody signed up.
 */
export function activation(data: AdminHomeData | null): { share: number; finished: number; signed: number; delta: number } | null {
  if (!isLive(data, "funnel")) return null;
  const signed = data!.funnel.find((s) => s.id === "signed");
  const done = data!.funnel.find((s) => s.id === "l1done");
  if (!signed || !done || signed.count <= 0) return null;
  // The funnel caps each step at the one before, so this never passes 100%.
  return { share: Math.min(1, done.count / signed.count), finished: done.count, signed: signed.count, delta: done.delta };
}

/** The sign-ups chart: this period, the period before lined up under it, and the totals. Null when not read. */
export function growthSeries(data: AdminHomeData | null): { now: number[]; before: number[]; total: number; totalBefore: number; change: number | null } | null {
  if (!isLive(data, "growth")) return null;
  const raw = data!.signups;
  // A single day is one point; draw it as two so the line has a start and an end.
  const now = raw.length === 0 ? [0, 0] : raw.length === 1 ? [raw[0]!, raw[0]!] : [...raw];
  const b = data!.signupsBefore;
  const before = b.length >= now.length ? b.slice(-now.length) : [...new Array<number>(now.length - b.length).fill(0), ...b];
  const total = raw.reduce((a, v) => a + v, 0);
  const totalBefore = (raw.length === 1 ? before.slice(-1) : before).reduce((a, v) => a + v, 0);
  return { now, before, total, totalBefore, change: totalBefore === 0 ? null : total / totalBefore - 1 };
}

/**
 * "Learning now" as dots: one lit dot per learner in a lesson right now, out of those
 * active today, so the graphic carries the ratio. At most `cap` dots; past that each dot
 * stands for several learners and `per` says how many.
 */
export function nowDots(now: number, activeToday: number, cap = 12): { lit: number; total: number; per: number } {
  const all = Math.max(now, activeToday);
  if (all <= 0) return { lit: 0, total: cap, per: 1 };
  const per = Math.max(1, Math.ceil(all / cap));
  const total = Math.max(1, Math.ceil(all / per));
  return { lit: now > 0 ? Math.max(1, Math.round(now / per)) : 0, total, per };
}

/** One small figure on the panel's Learners tab. `value` null means not read: a dash and the reason. */
export interface LearnerFigure {
  readonly id: string;
  readonly label: string;
  readonly value: string | null;
  readonly note: string;
}

const share = (n: number): string => `${Math.round(n * 100)}%`;
const hourLabel = (h: number): string => `${h % 12 === 0 ? 12 : h % 12} ${h < 12 ? "am" : "pm"}`;

/**
 * The six figures at the top of the Learners board (StatsBoard.tsx), in the same order:
 * learners, paying, acquisition cost, most likely to join, stay, device.
 */
export function learnerFigures(stats: LiveStats | null): LearnerFigure[] {
  const ok = (k: keyof LiveStats["live"]): boolean => stats?.live[k] === true;
  const r = stats?.retention;
  const stay = ok("retention") && r && (r.d1 !== null || r.d7 !== null || r.d30 !== null);
  return [
    {
      id: "users",
      label: "Learners",
      value: ok("users") ? stats!.totalLearners.toLocaleString("en-US") : null,
      note: ok("users") ? `${stats!.active7.toLocaleString("en-US")} active in 7 days` : "Accounts not read",
    },
    {
      id: "paying",
      label: "Paying",
      value: ok("paying") && stats!.paying !== null ? stats!.paying.toLocaleString("en-US") : null,
      note: ok("paying") && stats!.paying !== null ? `${share(stats!.totalLearners ? stats!.paying / stats!.totalLearners : 0)} of learners` : "Staff read of billing not applied",
    },
    { id: "cac", label: "Acquisition cost", value: null, note: "Ad spend is not logged yet" },
    {
      id: "join",
      label: "Most likely to join",
      value: ok("join") && stats!.join ? hourLabel(stats!.join.hour) : null,
      note: ok("join") && stats!.join ? `${stats!.join.weekday} peak` : "No sign-up times read",
    },
    {
      id: "stay",
      label: "Stay: day 1, 7, 30",
      value: stay ? [r!.d1, r!.d7, r!.d30].map((v) => (v === null ? "n/a" : share(v))).join(" / ") : null,
      note: stay ? "Active that day or later" : "Too few learners old enough",
    },
    {
      id: "device",
      label: "Device",
      value: ok("device") && stats!.device ? `${share(stats!.device.mobile)} mobile` : null,
      note: ok("device") && stats!.device ? `${share(stats!.device.desktop)} desktop, by session` : "No sessions in 28 days",
    },
  ];
}

/** Sessions per hour of day over the last 7 days, phone and desktop added. Null when not read. */
export function hourStrip(stats: LiveStats | null): number[] | null {
  if (stats?.live.sessions !== true || !stats.sessions) return null;
  const d = stats.sessions.desktop[0] ?? [];
  const m = stats.sessions.mobile[0] ?? [];
  const out = new Array<number>(24).fill(0);
  // Row 0 is the last 7 days, one count per hour of the day.
  const add = (row: number[]) => row.forEach((v, i) => (out[i % 24]! += v));
  add(d);
  add(m);
  return out;
}

/** Attempts this term by unit, largest first, at most `n`. Null when not read. */
export function unitAttempts(stats: LiveStats | null, n = 6): { name: string; value: number }[] | null {
  if (stats?.live.attempts !== true || !stats.attempts) return null;
  const rows = stats.attempts.units.map((u) => ({ name: u.name, value: u.values[2] ?? 0 }));
  return rows.filter((r) => r.value > 0).sort((a, b) => b.value - a.value).slice(0, n);
}

/** This year's sign-ups per month, for the small seasonality columns. Null when not read. */
export function monthsThisYear(stats: LiveStats | null, year: number): number[] | null {
  if (stats?.live.seasonality !== true) return null;
  return stats.seasonality.find((y) => y.year === year)?.values ?? null;
}
