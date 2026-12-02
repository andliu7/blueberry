/**
 * Admin statistics board (Learners). Staff only; the page that mounts it must sit behind
 * the same AdminGate as AdminViewer. Default export so it can be React.lazy-imported
 * as its own chunk and never enters the #/app entry.
 *
 * HONESTY RULE (owner, 29 Oct, tightened 10 Nov). Once anything is read, every part is
 * either real, with its source behind the info mark, or it is not drawn: a stat tile
 * shows a dash, and a chart card shows one no-data block (NoDataBlock, honesty.tsx)
 * that says why and what will fill it. This file holds no example data of any kind.
 * A card that was not read is handed empty arrays, so there is no invented shape to
 * draw even by accident. The page fetches through statsLive.ts.
 * Before anything is read, LearnersEmpty shows one block that says why and what will
 * show here. It prints no figure at all.
 *
 * Sources, all read through staff RLS:
 *   Learners, sign-ups, join time, seasonality   profiles (created_at)
 *   Active, stay (day 1, 7, 30), first lesson    progress_events
 *   Where attempts go                            progress_events kind "attempt", grouped by unit
 *   Device, sessions by hour                     analytics_events (device, session_id)
 *   Paying                                       entitlements (needs the staff-read migration)
 * No source exists yet for: acquisition cost (ad spend is not logged) and flagged questions.
 */
import { useEffect, useState } from "react";
import { AnalyticsBento, type AnalyticsBentoProps, type CardKey } from "@/components/ui/analytics-bento";
import { getSupabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import { withTimeout } from "./activityModel";
import { fetchStats, type LiveStats, type StatsResult } from "./statsLive";
import { EmptyValue, LiveBadge, NoDataBlock, SignInState, SourceNote, type FailReason, type PreviewLine } from "./honesty";
import "./learners.css";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const pct = (n: number): string => `${n >= 0 ? "+" : "-"}${Math.abs(Math.round(n))}%`;
const share = (n: number): string => `${Math.round(n * 100)}%`;
const hourLabel = (h: number): string => `${String(h).padStart(2, "0")}:00`;
const sum = (a: number[]): number => a.reduce((x, y) => x + y, 0);
const argMax = (a: number[]): number => a.reduce((best, v, i) => (v > a[best]! ? i : best), 0);
const argMin = (a: number[]): number => a.reduce((best, v, i) => (v < a[best]! ? i : best), 0);

const GROUP_COLORS = ["#b3c3fa", "#9fd6c4", "#f6c98d", "#f3b6c6", "#a9c8f5", "#d9e3a1", "#e5c2f0", "#b7e0e8"];

/* ------------------------------------------------------------------ small pieces */

function Stat({ label, value, note, live, source, why }: { label: string; value: string; note?: string; live: boolean; source: string; why?: string }) {
  return (
    <div className="min-w-0 rounded-2xl border border-border bg-card p-4 text-card-foreground">
      <div className="ah-tile-label">
        <span className="ah-tile-label__text">{label}</span>
        <SourceNote live={live} source={source} why={why} />
        {live ? <LiveBadge className="ml-1" /> : null}
      </div>
      {/* The figure is the tile's headline: the scale's 24px figure step, dark ink, above its caption. */}
      <div className="ah-stat-value mt-2.5 font-semibold leading-none tracking-tight tabular-nums text-foreground">{live ? value : <EmptyValue />}</div>
      {live && note && <div className="mt-1.5 text-xs text-muted-foreground">{note}</div>}
    </div>
  );
}

/**
 * A card's state. Live: its source behind an info mark beside the title. Not read: the
 * card's own no-data block, in place of the chart (learners.css hides the blank frame).
 */
const stateOf = (live: boolean, title: string, source: string, why: string): { example: boolean; badge?: React.ReactNode; note?: React.ReactNode } =>
  live ? { example: false, badge: <SourceNote live source={source} /> } : { example: true, note: <NoDataBlock title={title} why={why} source={source} /> };

/** What a card that was not read is handed: nothing. The bento needs one year to exist, so it gets an empty one. */
const NO_YEARS: AnalyticsBentoProps["seasonality"]["years"] = [{ label: "", values: [], stats: [], rows: [] }];

/* ------------------------------------------------------------------ the page before anything is read */

/**
 * Nothing read (owner, 9 Nov: honest empty states, no fake figures). The page used to
 * draw fixed sample numbers under a "Sample data" strip. An invented 1,284 learners is
 * still an invented figure, so it is gone: one centred block names the cause, carries
 * the one action, and lists what the page shows once it can read. No number, no bar,
 * no dash. The moment one figure is read, the live board replaces this block.
 */
export const LEARNERS_PREVIEW: readonly PreviewLine[] = [
  { id: "learners", label: "Learners", detail: "Accounts, and how many were active in the last 7 days" },
  { id: "signups", label: "New sign-ups", detail: "Per day for the last 30 days, against the 30 before" },
  { id: "stay", label: "Stay", detail: "Who came back on day 1, day 7 and day 30" },
  { id: "attempts", label: "Where attempts go", detail: "By unit, this week, this month and this term" },
  { id: "season", label: "Exam seasonality", detail: "Sign-ups per month, year on year" },
];

export function LearnersEmpty({ reason, onRetry }: { reason: FailReason | "ok" | null | undefined; onRetry?: () => void }) {
  return (
    <div data-testid="learners-empty">
      <SignInState reason={reason} onRetry={onRetry} preview={LEARNERS_PREVIEW} />
    </div>
  );
}

/* ------------------------------------------------------------------ the board */

/** `live` null means nothing was read (signed out, blocked, no connection): the page is LearnersEmpty. */
export function AnalyticsBoard({ live, reason, onRetry, className, bare = false }: { live: LiveStats | null; reason?: FailReason | "ok" | null; onRetry?: () => void; className?: string; bare?: boolean }) {
  const L = live?.live;
  const ok = (k: keyof LiveStats["live"]): boolean => L?.[k] === true;
  const anyLive = L !== undefined && Object.values(L).some(Boolean);

  const signups = ok("signups") ? live!.signups : { series: [], previous: 0 };
  const signupTotal = sum(signups.series.map((p) => p.value));
  const signupDelta = signups.previous > 0 ? pct(((signupTotal - signups.previous) / signups.previous) * 100) : "";

  const sess = ok("sessions") && live!.sessions ? live!.sessions : null;
  const sessionTotal = sess ? sum(sess.desktop[0] ?? []) + sum(sess.mobile[0] ?? []) : 0;
  const priorTotal = sess && sess.desktop.length > 1 ? sum(sess.desktop[1]!) + sum(sess.mobile[1] ?? []) : 0;
  const sessionDelta = priorTotal > 0 ? pct(((sessionTotal - priorTotal) / priorTotal) * 100) : "";
  const peakHour = sess ? argMax(sess.mobile[0] ?? []) : 0;

  const att = ok("attempts") ? live!.attempts! : null;
  const groups = att ? att.units.map((u, i) => ({ id: u.group, name: u.name, color: GROUP_COLORS[i % GROUP_COLORS.length]!, ink: "dark" as const })) : [];
  const periods = att
    ? att.periods.map((p) => ({ label: p.label, total: p.total, delta: p.deltaPercent === null ? "" : pct(p.deltaPercent), compare: p.deltaPercent === null ? "No earlier data" : p.compare }))
    : [];
  const units = att ? att.units : [];

  const seasonYears = ok("seasonality")
    ? live!.seasonality.map((t) => ({
        label: String(t.year),
        values: t.values,
        stats: [
          { label: "Busiest month", value: t.values[argMax(t.values)]!, note: MONTHS[argMax(t.values)]! },
          { label: "Sign-ups in year", value: sum(t.values), note: "all months" },
        ],
        rows: [{ label: "Quietest month", value: MONTHS[argMin(t.values)]! }],
      }))
    : NO_YEARS;

  const retention = live?.retention;
  const stayText = ok("retention") && retention && (retention.d1 !== null || retention.d7 !== null || retention.d30 !== null)
    ? [retention.d1, retention.d7, retention.d30].map((v) => (v === null ? "n/a" : share(v))).join(" / ")
    : null;

  return (
    <div className={cn("ah-learners", bare ? "w-full min-w-0" : "mx-auto w-full max-w-[1320px] px-4 py-6 sm:px-6", className)}>
      {/* Inside the admin (bare) the page around it owns the title; standalone it carries its own. */}
      {bare ? null : (
        <header className="mb-5 flex flex-wrap items-baseline gap-3">
          <h1 className="m-0 text-[1.75rem] font-bold tracking-tight text-foreground">Learners</h1>
        </header>
      )}
      {anyLive ? <p className="mb-3 mt-0 text-sm text-muted-foreground">Tiles marked Live are counted from the database. The info mark on each says from where.</p> : null}
      {anyLive ? (
      <>
      <section aria-label="Users, acquisition cost, join and stay, device" className="mb-4 mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Stat
          label="Learners"
          live={ok("users")}
          value={(live?.totalLearners ?? 0).toLocaleString("en-US")}
          note={`${(live?.active7 ?? 0).toLocaleString("en-US")} active in 7 days`}
          source="profiles (accounts) and progress_events (active in 7 days)"
        />
        <Stat
          label="Paying"
          live={ok("paying")}
          value={(live?.paying ?? 0).toLocaleString("en-US")}
          note={`${share(live && live.totalLearners ? (live.paying ?? 0) / live.totalLearners : 0)} of learners`}
          source="entitlements (active Pro)"
          why="Staff read of entitlements is a migration the owner has not applied."
        />
        <Stat label="Acquisition cost (CAC)" live={false} value="" source="logged ad spend" why="Spend is not logged anywhere yet." />
        <Stat
          label="Most likely to join"
          live={ok("join")}
          value={live?.join ? hourLabel(live.join.hour) : ""}
          note={live?.join ? `${live.join.weekday} peak${live.join.medianDays === null ? "" : `, first lesson in ${live.join.medianDays} ${live.join.medianDays === 1 ? "day" : "days"} median`}` : undefined}
          source="profiles (created_at, your local time)"
        />
        <Stat
          label="Stay: day 1, 7, 30"
          live={stayText !== null}
          value={stayText ?? ""}
          note="Active on that day or later, of learners old enough to measure"
          source="profiles and progress_events (last 90 days)"
        />
        <Stat
          label="Device"
          live={ok("device")}
          value={live?.device ? `${share(live.device.mobile)} mobile` : ""}
          note={live?.device ? `${share(live.device.desktop)} desktop, by session` : undefined}
          source="analytics_events (device, one per session, last 28 days)"
        />
      </section>

      <AnalyticsBento
        monoFamily="var(--admin-font, ui-sans-serif, system-ui, sans-serif)"
        currency=""
        credit={false}
        cardState={{
          revenue: stateOf(ok("signups"), "New sign-ups", "profiles, created_at, counted per day", "The read of accounts did not come back."),
          sessions: stateOf(ok("sessions"), "Sessions by hour", "analytics_events, first event of each session, by hour", "No session with a device has been recorded in the last 28 days."),
          categories: stateOf(ok("attempts"), "Where learners spend attempts", "progress_events kind attempt, grouped by pathway unit", "No attempt has been recorded this term."),
          seasonality: stateOf(ok("seasonality"), "Exam seasonality", "profiles, created_at, counted per month", "No sign-up has been recorded this year or last."),
        } satisfies Partial<Record<CardKey, ReturnType<typeof stateOf>>>}
        revenue={{
          label: "New sign-ups",
          caption: "Last 30 days",
          unit: "Sign-ups",
          value: signupTotal,
          delta: signupDelta,
          note: signupDelta ? "vs the 30 days before" : "No earlier data to compare",
          series: signups.series,
        }}
        sessions={{
          label: "Sessions by hour",
          value: sessionTotal,
          delta: sessionDelta,
          note: `Mobile peaks at ${hourLabel(peakHour)} (your local time)`,
          desktop: sess?.desktop ?? [],
          mobile: sess?.mobile ?? [],
          labels: { desktop: "Desktop", mobile: "Mobile", prior: "Prior week", current: "last 7 days" },
        }}
        categories={{
          title: "Where learners spend attempts",
          groups,
          periods,
          items: units,
        }}
        seasonality={{
          title: "Exam seasonality",
          unit: "Sign-ups",
          switchLabel: "Year",
          axis: MONTHS,
          years: seasonYears,
        }}
        colors={{ revenue: ["#4e73eb", "#2742a5"], desktop: ["#4e73eb", "#2742a5"], mobile: ["#f59e0b", "#ea580c"], radar: "#4e73eb" }}
      />
      </>
      ) : (
        // Nothing read: one honest block, no figures (9 Nov).
        <LearnersEmpty reason={reason === undefined ? "signed-out" : reason} onRetry={onRetry} />
      )}
    </div>
  );
}

/** The lazy page: reads the live figures, and keeps every tile quiet while it cannot. */
export default function StatsBoardPage({ bare = false, onLive }: { bare?: boolean; onLive?: (live: LiveStats | null) => void }) {
  const [live, setLive] = useState<LiveStats | null>(null);
  const [reason, setReason] = useState<FailReason | "ok" | null>(null);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    let cancelled = false;
    setReason(null);
    void (async () => {
      // The client itself is a lazy import: if that never settles, say so and offer a retry.
      const supabase = await withTimeout(getSupabase());
      const res: StatsResult = supabase === "timeout" ? { ok: false, reason: "error" } : await fetchStats(supabase, new Date());
      if (cancelled) return;
      if (res.ok) {
        setLive(res.data);
        setReason("ok");
      } else {
        setLive(null);
        setReason(res.reason);
      }
      onLive?.(res.ok ? res.data : null);
    })();
    return () => {
      cancelled = true;
    };
  }, [tries]);
  return <AnalyticsBoard live={live} reason={reason} bare={bare} onRetry={() => setTries((n) => n + 1)} />;
}
