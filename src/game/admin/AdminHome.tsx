/**
 * The admin home page: "#/app/admin/home". Staff only; it is mounted from AdminViewer,
 * which App.tsx only renders behind AdminGate. Lazy, so it is in no entry chunk.
 *
 * WHAT IT IS. One calm page that answers "how is Blueberry doing?" in the order a
 * founder asks it, in the manner of the Stripe Dashboard home: a short greeting, one
 * strip of the four numbers that matter, one big chart with a dotted line for the
 * period before, a narrow column of side figures, then the detail underneath (learner
 * funnel, activity, system status, billing). Drill-down is a plain text link, not a
 * button. No chart library: every graphic is inline SVG.
 *
 * It borrows from the ten components the owner pasted (stat cards, stat strip, bento,
 * activity feed, funnel, system status, collapsible sidebar, billing table) and
 * rebuilds them in Blueberry's tokens. See adminHomeData.ts for the data contract:
 * a figure shows only for a part read from the database.
 *
 * The tasks card shows Next up and the top five; the full board is #/app/admin/tasks.
 *
 * Points to: adminHomeLive.ts (reads the figures from Supabase), adminHomeData.ts (their
 * shape and formatting), honesty.tsx (the Live badge, source notes and empty states),
 * AdminMotion.tsx (the page's moves), TaskBoard.tsx (the Tasks card), AdminDock.tsx (phone navigation), ../app/routes.ts (links),
 * src/lib/AuthContext.tsx (the name in the greeting), and the three stylesheets adminHome.css,
 * adminHomeExtra.css and adminHomeDesk.css.
 * Used by: AdminViewer.tsx. It shows this page at /home, and wraps every other admin page in
 * AdminShell (at the bottom of this file) so they all share the sidebar.
 * Stored in: localStorage "bb-admin-nav" (sidebar open or collapsed). The figures are read
 * from the Supabase tables profiles, progress_events, analytics_events and entitlements
 * (in adminHomeLive.ts) and are never written from here.
 */
import { Moon, Sun } from "lucide-react";
import { adminThemeClass, useAdminTheme } from "./adminTheme";
import { lazy, Suspense, useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import type { KeyboardEvent, PointerEvent, ReactNode } from "react";
import { getSupabase } from "@/lib/supabase";
import { useAuth } from "@/lib/AuthContext";
import type { DateRange } from "@/components/ui/calendar";
import { hrefForAdmin, hrefForSettingsFromAdmin, hrefForTab } from "../app/routes";
import { AdminDock } from "./AdminDock";
import {
  formatMoney,
  linePath,
  relativeTime,
  emptyAdminHome,
  stepRate,
  type AdminHomeData,
  type FeedKind,
  type StatCell,
} from "./adminHomeData";
import { fetchLive, periodDays, periodLabel, PRESETS, presetPeriod, sampleView, type Period, type PresetId } from "./adminHomeLive";
import { EMPTY_COPY, EmptyValue, ExampleWash, LiveBadge, SOURCES, SourceNote, type FailReason } from "./honesty";
import "./adminHome.css";
import "./adminHomeExtra.css";
import "./adminHomeDesk.css";
import { FunnelStage, GrowthBars, HelloTitle, StatPanel, stepTone, useMakeRoom, ViewKey } from "./AdminMotion";
import "./adminPanel.css";
// Last, so its rules win over the older sheets.
import "./adminMotion.css";

// The date picker and the Tasks card are fetched only when they are needed.
const Calendar = lazy(() => import("@/components/ui/calendar").then((m) => ({ default: m.Calendar })));
const TaskSummary = lazy(() => import("./TaskBoard").then((m) => ({ default: m.TaskSummary })));
/** Fired by the page's New task button; TaskBoard opens its composer on it. */
const NEW_TASK_EVENT = "bb-admin-new-task";

/** Is this part read from the database right now? Everything else is an example. */
const isLive = (data: AdminHomeData, part: string): boolean => data.liveParts.includes(part);

/** The tag on a card head: Live when read, "No data, example" when not. */
function SampleTag({ data, part }: { data: AdminHomeData; part: string }) {
  // Only live parts get a pill. An example card is already dashed and says "No data" in its body,
  // and the one header chip says "No data, example" once for the screen.
  return isLive(data, part) ? <LiveBadge /> : null;
}

/* ------------------------------------------------------------------ helpers */

// True when the person asked for less motion, in the site's own setting or in their system settings.
function reducedMotion(): boolean {
  if (typeof document === "undefined") return true;
  if (document.documentElement.dataset.motion === "reduced") return true;
  return typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

// The small up or down change beside a number, as a percent or in points.
function Delta({ value, unit = "%", digits = 1 }: { value: number | null; unit?: "%" | "pt"; digits?: number }) {
  // No earlier data to compare with: say so instead of inventing a percentage.
  if (value === null) return <span className="ah-muted">No earlier data</span>;
  const up = value >= 0;
  const n = Math.abs(value * 100).toFixed(digits);
  return (
    <span className={`ah-delta ${up ? "is-up" : "is-down"}`}>
      <svg viewBox="0 0 12 12" aria-hidden focusable="false">
        <path d={up ? "M6 10V2M2.5 5.5 6 2l3.5 3.5" : "M6 2v8M2.5 6.5 6 10l3.5-3.5"} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span className="ah-sr">{up ? "Up " : "Down "}</span>
      {n}
      {unit === "%" ? "%" : " pt"}
    </span>
  );
}

// A tiny line graph with no axes, for a stat cell.
function Sparkline({ points, label }: { points: number[]; label: string }) {
  if (points.length < 2) return null;
  const w = 96;
  const h = 32;
  const max = Math.max(...points);
  const min = Math.min(...points);
  const span = max - min || 1;
  const pts = points.map((p, i): [number, number] => [(i / (points.length - 1)) * w, h - 3 - ((p - min) / span) * (h - 6)]);
  return (
    <svg className="ah-spark" viewBox={`0 0 ${w} ${h}`} role="img" aria-label={label}>
      <path d={`${linePath(pts)} L${w} ${h} L0 ${h} Z`} className="ah-spark__fill" />
      <path d={linePath(pts)} className="ah-spark__line" vectorEffect="non-scaling-stroke" />
      {/* Seen only on opening: a bar per day rises to the line's own point, then gives way to the line. */}
      <g className="ah-spark__bars" aria-hidden>
        {pts.map(([x, y], i) => (
          <rect key={i} x={Math.min(w - 3, Math.max(0, x - 1.5))} y={y} width="3" height={h - y} rx="1.5" style={{ ["--ahm-i" as string]: i }} />
        ))}
      </g>
    </svg>
  );
}

// Every icon on the page, drawn by name from one list of path shapes.
function Icon({ name }: { name: string }) {
  const paths: Record<string, string> = {
    home: "M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z",
    people: "M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm0 2c-3 0-5 1.5-5 3.5V19h10v-2.5C14 14.5 12 13 9 13zm7-2a2.5 2.5 0 1 0 0-5M16.5 13c2.2.3 3.5 1.5 3.5 3.3V19h-3",
    pulse: "M3 12h4l2.5-6 4 12L16 12h5",
    book: "M5 4h10a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h10",
    funnel: "M4 5h16l-6 7v6l-4 2v-8z",
    card: "M3 7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3 10h18",
    server: "M5 5h14v5H5zM5 14h14v5H5zM8 7.5h.01M8 16.5h.01",
    star: "M12 4l2.4 5 5.4.7-4 3.7 1 5.4L12 16.1 7.2 18.8l1-5.4-4-3.7 5.4-.7z",
    back: "M15 5 8 12l7 7",
    chevrons: "M13 6l-6 6 6 6M19 6l-6 6 6 6",
    download: "M12 4v11m0 0-4-4m4 4 4-4M5 20h14",
    dots: "M5 12h.01M12 12h.01M19 12h.01",
    check: "M5 12.5 10 17l9-10",
    clock: "M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z",
    flag: "M6 21V4m0 0h11l-2 4 2 4H6",
    flame: "M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 2 2 2 0-3-1-5 1-8z",
    chat: "M5 5h14a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-7l-4 4v-4H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z",
    mail: "M4 6h16v12H4zM4 7l8 6 8-6",
    plus: "M12 5v14M5 12h14",
    gear: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12a7 7 0 0 0-.1-1.2l2-1.6-2-3.4-2.4.9a7 7 0 0 0-2-1.2L14 3h-4l-.5 2.5a7 7 0 0 0-2 1.2l-2.4-.9-2 3.4 2 1.6a7 7 0 0 0 0 2.4l-2 1.6 2 3.4 2.4-.9a7 7 0 0 0 2 1.2L10 21h4l.5-2.5a7 7 0 0 0 2-1.2l2.4.9 2-3.4-2-1.6c.1-.4.1-.8.1-1.2z",
  };
  return (
    <svg className="ah-icon" viewBox="0 0 24 24" aria-hidden focusable="false">
      <path d={paths[name] ?? paths.dots} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// The frame every section sits in: a title, an optional note and side link, then the content.
function Card({ title, info, aside, children, className = "", id }: { title: string; info?: ReactNode; aside?: ReactNode; children: ReactNode; className?: string; id?: string }) {
  const hid = useId();
  return (
    <section className={`ah-card ${className}`} aria-labelledby={hid} id={id}>
      <header className="ah-card__head">
        <h2 id={hid} className="ah-card__title">
          {title}
          {info}
        </h2>
        {aside}
      </header>
      {children}
    </section>
  );
}

/* ------------------------------------------------------------------ side navigation */

// One link in the sidebar.
interface NavItem {
  id: string;
  label: string;
  icon: string;
  href: string;
  badge?: number;
  /** In-page jump: scrolls to the section id instead of leaving. */
  jump?: boolean;
}

/**
 * The sidebar on the left of every admin page, plus the phone dock (AdminDock.tsx).
 * `current` is the id of the page being shown. `onPage` is accepted but nothing reads it.
 */
export function SideNav({ current = "home" }: { current?: string; onPage?: readonly string[] }) {
  const { theme: adminTheme, toggle: toggleTheme } = useAdminTheme();
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem("bb-admin-nav") === "collapsed";
    } catch {
      return false;
    }
  });
  // Admin settings (AdminSettings.tsx) can save a new start state; follow it without a reload.
  useEffect(() => {
    const onPref = () => {
      try {
        setCollapsed(window.localStorage.getItem("bb-admin-nav") === "collapsed");
      } catch {
        /* blocked storage: keep what is shown */
      }
    };
    window.addEventListener("bb-admin-nav-change", onPref);
    return () => window.removeEventListener("bb-admin-nav-change", onPref);
  }, []);
  // The Hide menu button: flip the sidebar and remember the choice in localStorage.
  const toggle = () => {
    setCollapsed((c) => {
      try {
        window.localStorage.setItem("bb-admin-nav", c ? "open" : "collapsed");
      } catch {
        /* a private window: the toggle still works for this visit */
      }
      return !c;
    });
  };
  // No badge counts: payments and system status have no data source, so there is nothing true to count.
  const overview: NavItem[] = [
    { id: "home", label: "Home", icon: "home", href: hrefForAdmin("home") },
    { id: "stats", label: "Learners", icon: "people", href: hrefForAdmin("stats") },
    { id: "activity", label: "Activity", icon: "pulse", href: hrefForAdmin("activity") },
    { id: "feedback", label: "Feedback", icon: "chat", href: hrefForAdmin("feedback") },
    { id: "lessons", label: "Lessons", icon: "book", href: hrefForAdmin("lessons") },
    { id: "tasks", label: "Tasks", icon: "check", href: hrefForAdmin("tasks") },
  ];
  // Owner, 3 Nov: "can't go back on Bloom" and "can't go back to the admin from the settings
  // page". Bloom opens inside this shell (#/app/admin/bloom) so the sidebar stays on screen,
  // and Settings carries ?from=admin so its back key returns here rather than to Me.
  // 10 Dec: Settings is now the admin's own page (AdminSettings.tsx, the owner's Corbel
  // reference); the app settings are its first link, still with ?from=admin.
  // "Open the app" lives here once; the home header no longer repeats it.
  const account: NavItem[] = [
    { id: "bloom", label: "Bloom", icon: "star", href: hrefForAdmin("bloom") },
    { id: "settings", label: "Settings", icon: "gear", href: hrefForAdmin("settings") },
    { id: "app", label: "Open the app", icon: "back", href: hrefForTab("pathway") },
  ];

  const jumpTo = (id: string) => (e: React.MouseEvent) => {
    // The hash is the router's, so a bare "#ah-funnel" link would navigate away. Scroll instead.
    e.preventDefault();
    document.getElementById(id.replace("#", ""))?.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block: "start" });
  };

  // `kind` is for the phone strip: pages show as words, account links as icons (adminHome.css).
  const group = (label: string, items: NavItem[], kind: "pages" | "jumps" | "account") => (
    <div className={`ah-nav__group is-${kind}`}>
      <p className="ah-nav__label">{label}</p>
      <ul>
        {items.map((it) => (
          <li key={it.id}>
            <a
              className="ah-nav__link"
              href={it.href}
              aria-current={it.id === current ? "page" : undefined}
              title={collapsed ? it.label : undefined}
              onClick={it.jump ? jumpTo(it.href) : undefined}
            >
              <Icon name={it.icon} />
              <span className="ah-nav__text">{it.label}</span>
              {it.badge !== undefined && it.badge > 0 ? (
                <span className="ah-nav__badge" aria-label={`${it.badge} to look at`}>
                  {it.badge}
                </span>
              ) : null}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );

  return (
    <>
    <nav className={`ah-nav${collapsed ? " is-collapsed" : ""}`} aria-label="Admin">
      <div className="ah-nav__brand">
        <span className="ah-nav__mark" aria-hidden>
          B
        </span>
        <span className="ah-nav__text ah-nav__name">Blueberry admin</span>
      </div>
      {group("Overview", overview, "pages")}
      {/* "On this page" jumps removed (owner, 2 Dec 2026): "it clutters and is confusing when it disappears". */}
      {group("Account", account, "account")}
      {/* The admin's own dark mode (adminTheme.ts): only the admin pages and panel turn dark. */}
      <button type="button" className="ah-nav__hide ah-nav__theme" aria-pressed={adminTheme === "dark"} onClick={toggleTheme} title={collapsed ? "Dark mode" : undefined}>
        {adminTheme === "dark" ? <Sun className="ah-icon" aria-hidden /> : <Moon className="ah-icon" aria-hidden />}
        <span className="ah-nav__text">Dark mode</span>
      </button>
      <button type="button" className="ah-nav__hide" aria-pressed={collapsed} onClick={toggle}>
        <Icon name="chevrons" />
        <span className="ah-nav__text">{collapsed ? "Show menu" : "Hide menu"}</span>
      </button>
    </nav>
    {/* Phone only (adminDock.css): a bottom dock and a More sheet replace the top strip. */}
    <AdminDock current={current} />
    </>
  );
}

/* ------------------------------------------------------------------ stat strip */

// Which source note each stat cell shows.
const STAT_SOURCE: Record<string, string> = { active: SOURCES.active, signups: SOURCES.signups, paying: SOURCES.paying };

// One cell of the top strip: a label, the number, its change and a small graph. When the
// number was not read from the database it shows a dash, and the graph is marked as an example.
// A read figure's tile is also a key: pressing it opens the days behind the number (StatPanel).
const statText = (cell: StatCell): string => (cell.kind === "money" ? formatMoney(Math.round(cell.value) * 100) : cell.value.toLocaleString("en-US"));

function StatCellView({ cell, live, at, open, panelId, onToggle }: { cell: StatCell; live: boolean; at: number; open: boolean; panelId: string; onToggle: () => void }) {
  const text = statText(cell);
  const source = STAT_SOURCE[cell.id] ?? SOURCES.money;
  return (
    <li className={`ah-stat${live ? " is-openable" : " is-example"}`} data-stat={cell.id} style={{ ["--ahm-at" as string]: at }}>
      {live ? (
        <button type="button" className="ahm-tile__key" aria-expanded={open} aria-controls={open ? panelId : undefined} aria-label={`${cell.label}, day by day`} onClick={onToggle}>
          <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden focusable="false">
            <path d="M8 3v10M3 8h10" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        </button>
      ) : null}
      <p className="ah-stat__label">
        {cell.label}
        <SourceNote live={live} source={source} />
        {live ? <LiveBadge /> : null}
      </p>
      {live ? (
        <p className="ah-stat__row">
          <span className="ah-stat__value">{text}</span>
          <Delta value={cell.delta} />
        </p>
      ) : (
        <p className="ah-stat__row">
          <span className="ah-stat__value">
            <EmptyValue />
          </span>
        </p>
      )}
      {live ? (
        <Sparkline points={cell.spark} label={`${cell.label}, last 14 days`} />
      ) : (
        <ExampleWash>
          <Sparkline points={cell.spark} label={`Example graph for ${cell.label}`} />
        </ExampleWash>
      )}
      <p className="ah-stat__hint">{cell.hint}.{live && cell.delta !== null ? " Compared with the period before." : ""}</p>
    </li>
  );
}

/** The strip of figures, and the panel the pressed tile opens. `end` is the last day of the period. */
function StatStrip({ data, end }: { data: AdminHomeData; end: Date }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const list = useRef<HTMLUListElement>(null);
  const panelId = useId();
  const makeRoom = useMakeRoom(list, openId);
  const cells = data.stats.filter((s) => s.id !== "revenue");
  const isRead = (s: StatCell) => data.liveParts.includes(`stat:${s.id}`);
  const at = cells.findIndex((s) => s.id === openId && isRead(s));
  const opened = cells[at];
  const show = (id: string | null) => {
    makeRoom();
    setOpenId(id);
  };
  return (
    <ul className="ah-strip" aria-label="The numbers that matter" ref={list} onKeyDown={(e) => e.key === "Escape" && openId !== null && show(null)}>
      {cells.map((s, i) => (
        <StatCellView key={s.id} cell={s} live={isRead(s)} at={i} open={opened === s} panelId={panelId} onToggle={() => show(opened === s ? null : s.id)} />
      ))}
      {opened ? <StatPanel key={opened.id} id={panelId} cell={opened} text={statText(opened)} end={end} at={at} /> : null}
    </ul>
  );
}

/* ------------------------------------------------------------------ growth chart */

// The big sign-ups chart: this period as a solid line, the period before as a dotted one.
// Hover, or use the arrow keys, to read a single day.
function GrowthChart({ data }: { data: AdminHomeData }) {
  const [hover, setHover] = useState<number | null>(null);
  // A single day has one point; draw it as two so the line has a start and an end.
  const cur = useMemo(() => (data.signups.length === 1 ? [data.signups[0]!, data.signups[0]!] : data.signups.length ? data.signups : [0, 0]), [data.signups]);
  const prev = useMemo(() => (data.signupsBefore.length >= cur.length ? data.signupsBefore.slice(-cur.length) : [...new Array<number>(cur.length - data.signupsBefore.length).fill(0), ...data.signupsBefore]), [data.signupsBefore, cur.length]);
  const range = data.signups.length || 1;
  const total = cur.reduce((a, b) => a + b, 0);
  const totalPrev = prev.reduce((a, b) => a + b, 0);
  const delta = totalPrev === 0 ? null : total / totalPrev - 1;
  const live = isLive(data, "growth");
  // The same daily counts as a line or as one bar per day. A single day stays a line.
  const [wantBars, setWantBars] = useState(false);
  const bars = wantBars && data.signups.length > 1;

  // The chart is drawn in a 600 by 220 box and stretched to fit. `xy` turns a list of daily
  // counts into points in that box.
  const W = 600;
  const H = 220;
  const max = Math.max(...cur, ...prev, 1) * 1.15;
  const yOf = (v: number) => H - 6 - (v / max) * (H - 18);
  // A line runs edge to edge; a bar needs its own slot, so in bars each day sits mid-slot.
  const xOf = (i: number, n: number) => (bars ? (i + 0.5) / n : i / (n - 1)) * W;
  const xy = (series: number[]): Array<[number, number]> => series.map((v, i) => [xOf(i, series.length), yOf(v)]);
  const curPts = xy(cur);
  const prevPts = xy(prev);
  const ref = useRef<HTMLDivElement>(null);

  // Which day the pointer is over, from how far across the chart it is.
  const idxFromX = (clientX: number) => {
    const r = ref.current?.getBoundingClientRect();
    if (!r || r.width === 0) return null;
    const across = (clientX - r.left) / r.width;
    return Math.max(0, Math.min(cur.length - 1, bars ? Math.floor(across * cur.length) : Math.round(across * (cur.length - 1))));
  };
  const onMove = (e: PointerEvent) => setHover(idxFromX(e.clientX));
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "ArrowRight") setHover((h) => Math.min(cur.length - 1, (h ?? -1) + 1));
    else if (e.key === "ArrowLeft") setHover((h) => Math.max(0, (h ?? cur.length) - 1));
    else if (e.key === "Escape") setHover(null);
    else return;
    e.preventDefault();
  };
  const at = hover ?? cur.length - 1;
  const daysAgo = cur.length - 1 - at;

  return (
    <Card
      title="New sign-ups"
      className={`ah-growth${live ? "" : " is-example"}`}
      info={<SourceNote live={live} source={SOURCES.signups} />}
      aside={
        <span className="ahm-aside">
          <SampleTag data={data} part="growth" />
          {live && data.signups.length > 1 ? <ViewKey view={bars ? "bars" : "line"} other={bars ? "line" : "bars"} onChange={() => setWantBars(!bars)} what="sign-ups" /> : null}
        </span>
      }
    >
      <div className="ah-growth__top">
        <div>
          {live ? (
            <>
              <p className="ah-big">{total.toLocaleString("en-US")}</p>
              <p className="ah-muted">
                <Delta value={delta} /> <span>vs the {range === 1 ? "day" : `${range} days`} before ({totalPrev.toLocaleString("en-US")})</span>
              </p>
            </>
          ) : (
            <p className="ah-big">
              <EmptyValue />
            </p>
          )}
        </div>
        {live ? <p className="ah-growth__read" aria-live="polite">
          <strong>{cur[at]}</strong> {cur[at] === 1 ? "sign-up" : "sign-ups"}
          <span className="ah-muted"> {daysAgo === 0 ? "on the last day" : `${daysAgo} days before the end`}, before: {prev[at]}</span>
        </p> : null}
      </div>
      <div
        ref={ref}
        className="ah-chart"
        tabIndex={live ? 0 : -1}
        role="img"
        aria-label={live ? `Sign-ups per day for the chosen ${range} days. ${total} in total. Use the arrow keys to read each day.` : "No sign-ups read yet. The chart is empty."}
        style={live ? undefined : { pointerEvents: "none" }}
        onPointerMove={onMove}
        onPointerLeave={() => setHover(null)}
        onKeyDown={onKey}
        onBlur={() => setHover(null)}
      >
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden focusable="false">
          {[0.25, 0.5, 0.75].map((f) => (
            <line key={f} x1="0" x2={W} y1={H * f} y2={H * f} className="ah-chart__grid" vectorEffect="non-scaling-stroke" />
          ))}
          {live ? (
            <path d={linePath(prevPts)} className="ah-chart__prev" vectorEffect="non-scaling-stroke" />
          ) : (
            // Nothing read: a flat baseline at zero, like Stripe's empty chart. No invented shape.
            <line x1="0" x2={W} y1={H - 2} y2={H - 2} className="ah-chart__zero" vectorEffect="non-scaling-stroke" />
          )}
        </svg>
        {/* The line has its own layer, so it can be drawn in and step aside while the card holds still. */}
        {live ? (
          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden focusable="false" className={`ahm-lines${bars ? " is-off" : ""}`}>
            <path d={`${linePath(curPts)} L${W} ${H} L0 ${H} Z`} className="ah-chart__area" />
            <path d={linePath(curPts)} className="ah-chart__line" vectorEffect="non-scaling-stroke" />
          </svg>
        ) : null}
        {live && bars ? <GrowthBars days={cur} top={(v) => (yOf(v) / H) * 100} base={((H - 6) / H) * 100} hover={hover} /> : null}
        {hover !== null ? (
          <>
            <span className="ah-chart__rule" style={{ left: `${(curPts[at]![0] / W) * 100}%` }} />
            <span className="ah-chart__dot" style={{ left: `${(curPts[at]![0] / W) * 100}%`, top: `${(curPts[at]![1] / H) * 100}%` }} />
          </>
        ) : null}
      </div>
      <div className="ah-chart__axis" aria-hidden>
        <span>{range === 1 ? "Start of day" : `${range - 1} days ago`}</span>
        <span>End of period</span>
      </div>
      {live ? (
        <p className="ah-legend">
          <span className={`ah-legend__key is-now${bars ? " is-bar" : ""}`} /> This period <span className="ah-legend__key is-before" /> The period before
        </p>
      ) : null}
    </Card>
  );
}

/* ------------------------------------------------------------------ funnel */

// One step of the funnel: its count, a bar sized against the first step, and the share kept from the step before.
function FunnelRow({ label, count, top, rate, delta, index, steps }: { label: string; count: number; top: number; rate: number; delta: number; index: number; steps: number }) {
  // A step nobody reached has no bar; any other keeps at least a dot.
  const pct = count === 0 ? 0 : Math.max(4, (count / top) * 100);
  return (
    <li className="ah-fn">
      <div className="ah-fn__text">
        <span className="ah-fn__label">{label}</span>
        <span className="ah-fn__count">{count.toLocaleString("en-US")}</span>
      </div>
      <div className="ah-fn__track" aria-hidden>
        <span className="ah-fn__bar" style={{ width: `${pct}%`, background: stepTone(index, steps), ["--ah-step" as string]: index }} />
      </div>
      <div className="ah-fn__meta">
        <span>{index === 0 ? "Everyone who arrived" : `${rate}% of the step before`}</span>
        {index === 0 ? null : <Delta value={delta} unit="pt" digits={1} />}
      </div>
    </li>
  );
}

// The name of the step that keeps the smallest share of the people from the step before.
function worstStep(f: AdminHomeData["funnel"]): string {
  let worst = f[1] ?? f[0]!;
  let low = 2;
  for (let i = 1; i < f.length; i += 1) {
    const r = stepRate(f[i]!.count, f[i - 1]!.count);
    if (r / 100 < low) {
      low = r / 100;
      worst = f[i]!;
    }
  }
  return worst.label;
}

// The learner funnel card: visited, signed up, first lesson, paid.
function Funnel({ data }: { data: AdminHomeData }) {
  const live = isLive(data, "funnel");
  // The steps as bars, or as parts of one ring: how many stopped at each step.
  const [view, setView] = useState<"bars" | "ring">("bars");
  const top = data.funnel[0]!.count;
  const first = data.funnel[0]!;
  const last = data.funnel[data.funnel.length - 1]!;
  const sources = ["profiles", "progress_events", ...(data.funnel.some((f) => f.id === "visited") ? ["analytics_events (visits)"] : []), ...(data.funnel.some((f) => f.id === "paid") ? ["entitlements (Pro)"] : [])].join(", ");
  return (
    <Card title="Learner funnel" id="ah-funnel" className={live ? "" : "is-example"} info={<SourceNote live={live} source={sources} />} aside={<span className="ahm-aside"><SampleTag data={data} part="funnel" />{live && data.funnel.length > 1 && top > 0 ? <ViewKey view={view} other={view === "bars" ? "ring" : "bars"} onChange={() => setView(view === "bars" ? "ring" : "bars")} what="the funnel" /> : null}<a className="ah-link" href={hrefForAdmin("stats")}>See learners</a></span>}>
      <p className="ah-muted ah-card__lede">
        {!live
          ? "Visited, signed up, first lesson, paid. Counts fill in once figures are read."
          : data.funnel.length < 2 || first.count === 0
            ? "No one in this period yet."
            : `Of every 100 who ${first.id === "visited" ? "visited" : "signed up"}, about ${Math.round((last.count / first.count) * 100)} reach "${last.label}". The biggest drop is at "${worstStep(data.funnel)}".`}
      </p>
      {live ? (
        <FunnelStage stages={data.funnel} view={view}>
        <ol className="ah-funnel">
          {data.funnel.map((s, i) => (
            <FunnelRow key={s.id} label={s.label} count={s.count} top={top} rate={stepRate(s.count, data.funnel[i - 1]?.count)} delta={s.delta} index={i} steps={data.funnel.length} />
          ))}
        </ol>
        </FunnelStage>
      ) : (
        // Nothing read: the steps in the real layout, each count a quiet dash and each
        // track empty. No bar widths, because any width would be an invented figure.
        <ol className="ah-funnel is-empty">
          {data.funnel.map((s) => (
            <li key={s.id} className="ah-fn">
              <div className="ah-fn__text">
                <span className="ah-fn__label">{s.label}</span>
                <span className="ah-fn__count">
                  <EmptyValue />
                </span>
              </div>
              <div className="ah-fn__track" aria-hidden />
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}

/* ------------------------------------------------------------------ activity feed */

// The icon and colour tone for each kind of activity line.
const FEED_ICON: Record<FeedKind, { icon: string; tone: string }> = {
  signup: { icon: "plus", tone: "violet" },
  lesson: { icon: "book", tone: "blue" },
  paid: { icon: "card", tone: "green" },
  flag: { icon: "flag", tone: "amber" },
  streak: { icon: "flame", tone: "amber" },
};

// The recent activity list, newest first.
function Feed({ data }: { data: AdminHomeData }) {
  const live = isLive(data, "feed");
  return (
    <Card title="Recent activity" id="ah-feed" className={live ? "" : "is-example"} info={<SourceNote live={live} source={SOURCES.feed} />} aside={<><SampleTag data={data} part="feed" /><a className="ah-link" href={hrefForAdmin("activity")}>View all</a></>}>
      {!live ? <p className="ah-empty">Sign-ups, lessons and purchases list here, newest first.</p> : null}
      {live && data.feed.length === 0 ? <p className="ah-empty">Nothing happened in this period.</p> : null}
      <ul className="ah-feed">
        {(live ? data.feed : []).map((f, i) => {
          const m = FEED_ICON[f.kind];
          return (
            <li key={f.id} className="ah-feed__item" style={{ ["--ah-i" as string]: i }}>
              <span className={`ah-dot is-${m.tone}`}>
                <Icon name={m.icon} />
              </span>
              <span className="ah-feed__text">{f.text}</span>
              <time className="ah-feed__time">{relativeTime(f.minutesAgo)}</time>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

/* ------------------------------------------------------------------ the desk, when nothing is read */

// A small right arrow used on buttons and links.
const ARROW = (
  <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden focusable="false">
    <path d="M3 8h9M8.5 4.5 12 8l-3.5 3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/** The note's headline per reason: a few words. */
const NOTE_TITLE: Record<FailReason | "checking", string> = {
  checking: "Reading your figures",
  "signed-out": "Figures need a staff account",
  blocked: EMPTY_COPY.blocked.title,
  error: "The figures did not load",
  "no-supabase": EMPTY_COPY["no-supabase"].title,
};

/** The one line under it: why there is nothing to show, and what fills in. */
const NOTE_WHY: Record<FailReason | "checking", string> = {
  checking: "Sign-ups, active learners, paying learners and the funnel fill in as soon as your session is found.",
  "signed-out": "Sign-ups, active learners, paying learners and the funnel are read from the database with a staff account.",
  blocked: "The server refused the read. Check the account is staff, then try again.",
  error: "Sign-ups, active learners, paying learners and the funnel fill in once the read succeeds.",
  "no-supabase": "This build has no database connection, so no figure can be read.",
};

/**
 * Gauntlet round 4, 4 Nov: with nothing read, the home no longer opens on four dashes.
 * The tasks are the real work, so they lead; this compact note sits beside them on a
 * desk (under them on a phone): one headline, one line of why, one action. Billing and
 * uptime follow as two calm rows, parked on purpose, never styled as an error.
 */
function FiguresNote({ reason, onRetry }: { reason: FailReason | "ok" | null; onRetry: () => void }) {
  const key: FailReason | "checking" = reason == null || reason === "ok" ? "checking" : reason;
  const act = EMPTY_COPY[key].action;
  return (
    <aside className="ahd-note" aria-labelledby="ahd-note-h" data-testid="connect-banner">
      <div className="ahd-note__top" aria-live="polite">
        <span className="ahd-note__icon" aria-hidden>
          <svg viewBox="0 0 24 24" width="18" height="18" focusable="false">
            <g fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M4 19V10" />
              <path d="M10 19V5" />
              <path d="M16 19v-6" />
              <path d="M21 19H3" />
            </g>
          </svg>
        </span>
        <h2 id="ahd-note-h" className="ahd-note__title">
          {NOTE_TITLE[key]}
        </h2>
        <p className="ahd-note__why">{NOTE_WHY[key]}</p>
        {act === "account" ? (
          <a className="ah-outline ahd-note__act" href={hrefForSettingsFromAdmin()}>
            Open your account {ARROW}
          </a>
        ) : act === "retry" ? (
          <button type="button" className="ah-outline ahd-note__act" onClick={onRetry}>
            {EMPTY_COPY[key].label} {ARROW}
          </button>
        ) : null}
      </div>
      <ul className="ahd-note__later" id="ah-billing" aria-label="Parked for now">
        <li>
          <strong>Billing</strong>
          <span>Off for now, on purpose. Purchases list here once Stripe is on.</span>
        </li>
        <li>
          <strong>Uptime</strong>
          <span>Optional. No status monitor yet.</span>
        </li>
      </ul>
    </aside>
  );
}

/** The home with nothing read: the tasks first, the figures note beside them. */
function EmptyDesk({ reason, onRetry }: { reason: FailReason | "ok" | null; onRetry: () => void }) {
  return (
    <div className="ahd" data-testid="empty-layout">
      <Suspense fallback={<p className="bb-loading ah-muted">Loading tasks...</p>}>
        <TaskSummary />
      </Suspense>
      <FiguresNote reason={reason} onRetry={onRetry} />
    </div>
  );
}

/* ------------------------------------------------------------------ system status */

// The parts with no data source yet, and the sentence shown for each.
const NOT_CONNECTED: Array<{ id: string; title: string; what: string; source: string }> = [
  { id: "revenue", title: "Revenue", what: "Billing is off for now, on purpose. Money in shows here once Stripe is switched on.", source: SOURCES.money },
  { id: "payouts", title: "Payouts", what: "What Stripe sends to the bank, once billing is on.", source: SOURCES.money },
  { id: "status", title: "System status", what: "Optional: a status monitor could report the API, database and sign-in here.", source: SOURCES.status },
];

/** One quiet card for the parts that are off on purpose. No figures, no graphs, no invented incidents. */
function NotConnected() {
  return (
    <Card title="Coming later" id="ah-system" className="is-example">
      <ul className="ah-nc" data-testid="not-connected">
        {NOT_CONNECTED.map((n) => (
          <li key={n.id}>
            <p className="ah-nc__title">
              {n.title}
              <SourceNote live={false} source={n.source} />
            </p>
            <p className="ah-muted">{n.what}</p>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/* ------------------------------------------------------------------ billing */

// Friendlier names for plan ids. Empty for now, so the plan id itself is shown.
const PLAN_LABEL: Record<string, string> = {};

// The purchases table. Plan and status only; the amounts stay with Stripe.
function Billing({ data }: { data: AdminHomeData }) {
  const live = isLive(data, "billing");
  return (
    <Card
      title="Purchases"
      id="ah-billing"
      info={<SourceNote live={live} source="entitlements table, newest 20 rows, plan and status only; amounts are held by Stripe" why="Needs the staff read migration, applied once." />}
      aside={live ? <LiveBadge /> : undefined}
    >
      {live ? (
        <div className="ah-tablewrap">
          <table className="ah-table">
            <thead>
              <tr>
                <th scope="col">Plan</th>
                <th scope="col" className="ah-hide-sm">Type</th>
                <th scope="col">Date</th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {data.purchases.map((r) => (
                <tr key={r.id}>
                  <th scope="row">{PLAN_LABEL[r.plan] ?? r.plan}</th>
                  <td className="ah-hide-sm">{r.kind === "pass" ? "One-off pass" : "Subscription"}</td>
                  <td>{new Date(r.at).toLocaleDateString("en-US", { day: "numeric", month: "short" })}</td>
                  <td>
                    <span className={`ah-pill is-${["active", "trialing", "complete"].includes(r.status) ? "good" : "info"}`}>{r.status[0]!.toUpperCase() + r.status.slice(1).replace(/_/g, " ")}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="ah-empty">Billing is parked for now. Purchases list here, newest first, once Stripe is switched on.</p>
      )}
    </Card>
  );
}

/* ------------------------------------------------------------------ needs you */

// One thing that needs the owner: its text, and where its link jumps to.
interface Attention {
  id: string;
  icon: string;
  tone: "amber" | "blue";
  text: string;
  to: string;
  action: string;
}

/** What wants a decision. Only parts read from the database count; an example tile never raises a flag. */
function attentionItems(data: AdminHomeData): Attention[] {
  const out: Attention[] = [];
  if (isLive(data, "feed")) {
    const flags = data.feed.filter((f) => f.kind === "flag").length;
    if (flags > 0) out.push({ id: "flag", icon: "flag", tone: "blue", text: `${flags} flagged ${flags === 1 ? "question" : "questions"} to review`, to: "#ah-feed", action: "See activity" });
  }
  return out;
}

// The "needs you" strip. It is drawn only when the activity feed was read from the database.
function NeedsYou({ data }: { data: AdminHomeData }) {
  const items = attentionItems(data);
  const checked = isLive(data, "feed");
  // Nothing read means nothing checked; the banner at the top already says why.
  if (!checked) return null;
  const jump = (to: string) => (e: React.MouseEvent) => {
    e.preventDefault();
    document.querySelector(to)?.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block: "start" });
  };
  return (
    <section className={`ah-need${items.length === 0 ? " is-calm" : ""}`} aria-labelledby="ah-need-h" id="ah-need">
      <h2 id="ah-need-h" className="ah-need__title">
        {items.length === 0 ? (checked ? "All calm. Nothing needs you." : "Nothing to check yet.") : `${items.length} ${items.length === 1 ? "thing needs" : "things need"} you`}
      </h2>
      <p className="ah-muted">{checked ? "Checked: sign-ups and lessons. Billing is parked and there is no status monitor, so neither is checked." : "Nothing is checked until figures are read."}</p>
      {items.length > 0 ? (
        <ul className="ah-need__list">
          {items.map((i) => (
            <li key={i.id}>
              <span className={`ah-dot is-${i.tone}`}>
                <Icon name={i.icon} />
              </span>
              <span className="ah-need__text">{i.text}</span>
              <a className="ah-link" href={i.to} onClick={jump(i.to)}>
                {i.action}
              </a>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

/* ------------------------------------------------------------------ page */

// A greeting for the time of day.
function greeting(): string {
  const h = new Date().getHours();
  return h < 5 ? "Still up" : h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

/* ------------------------------------------------------------------ date selector */

// The date controls: quick presets, and a button that opens a calendar to pick any range.
function PeriodBar({ period, preset, now, onPreset, onRange }: { period: Period; preset: PresetId | null; now: Date; onPreset: (id: PresetId) => void; onRange: (p: Period) => void }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<DateRange>({ from: period.from, to: period.to });
  const panel = useId();
  useEffect(() => {
    if (!open) return;
    const away = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", away);
    return () => document.removeEventListener("keydown", away);
  }, [open]);
  // A day was clicked in the calendar. Once both ends are picked, apply the range and close.
  const choose = (r: DateRange) => {
    setDraft(r);
    if (r.from && r.to) {
      onRange({ from: r.from, to: r.to });
      setOpen(false);
    }
  };
  return (
    <div className="ah-period">
      <div className="ah-seg" role="group" aria-label="Period">
        {PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            aria-pressed={preset === p.id}
            onClick={() => {
              onPreset(p.id);
              setOpen(false);
            }}
          >
            {p.label}
          </button>
        ))}
      </div>
      <button
        type="button"
        className="ah-datebtn"
        aria-expanded={open}
        aria-controls={panel}
        onClick={() => {
          setDraft({ from: period.from, to: period.to });
          setOpen((o) => !o);
        }}
      >
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden>
          <path d="M4 8h16M7 3v4M17 3v4M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
        <span>{periodLabel(period, now)}</span>
      </button>
      {open ? (
        <div className="ah-pop ah-pop--float" id={panel} role="dialog" aria-label="Pick a date range">
          <p className="ah-muted">Click a start day, then an end day.</p>
          <Suspense fallback={<p className="bb-loading ah-muted">Loading calendar...</p>}>
            <Calendar mode="range" label="Date range" selected={draft} onSelect={choose} defaultMonth={period.to} weekStartsOn={1} disabled={(d) => d > now} />
          </Suspense>
        </div>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------ page */

// How often the figures are read again: every 30 seconds.
const REFRESH_MS = 30_000;

/** The page. `data` is only passed in by tests; normally the figures are read live. */
export default function AdminHome({ data: injected }: { readonly data?: AdminHomeData }) {
  const { theme: adminTheme } = useAdminTheme();
  // The greeting names whoever is signed in (profiles.display name), not a fixed person:
  // two more staff are on the roster. With no name read it is just the greeting.
  const { profileName } = useAuth();
  const firstName = profileName?.trim().split(/\s+/)[0] ?? "";
  const [now, setNow] = useState(() => new Date());
  const [period, setPeriod] = useState<Period>(() => presetPeriod("30", new Date()));
  const [preset, setPreset] = useState<PresetId | null>("30");
  const [reason, setReason] = useState<FailReason | "ok" | null>(null);
  const [live, setLive] = useState<AdminHomeData | null>(null);

  // What to draw, in order of preference: data handed in by a test, live data, or an empty
  // example so the layout still shows.
  const sample = useMemo(() => sampleView(emptyAdminHome, period, now), [period, now]);
  const data = injected ?? live ?? sample;

  // Read the figures from Supabase for the chosen period. On failure, keep the reason so the
  // page can say why.
  const load = useCallback(async () => {
    if (injected) return;
    const at = new Date();
    const res = await fetchLive(await getSupabase(), period, at);
    setNow(at);
    if (res.ok) {
      setLive(res.data);
      setReason("ok");
    } else {
      setLive(null);
      setReason(res.reason);
    }
  }, [period, injected]);

  useEffect(() => {
    // Read once now, then again every 30 seconds.
    void load();
    if (injected) return;
    const id = window.setInterval(() => void load(), REFRESH_MS);
    return () => window.clearInterval(id);
  }, [load, injected]);

  const days = periodDays(period);
  const empty = data.liveParts.length === 0;
  // Beside the title like Stripe's "Create payment", but outlined: Start on Next up is the
  // screen's one filled button. It opens the task board's composer below.
  const newTask = () => {
    window.dispatchEvent(new Event(NEW_TASK_EVENT));
    document.getElementById("ah-tasks")?.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block: "start" });
  };
  return (
    <div className={`ah${adminThemeClass(adminTheme)}`} data-admin-theme={adminTheme}>
      <SideNav current="home" onPage={empty ? [] : undefined} />
      <main className="ah-main" id="ah-main">
        <header className="ah-hello">
          <div>
            <HelloTitle text={firstName === "" ? greeting() : `${greeting()}, ${firstName}`} />
            <p className="ah-muted" id="ah-today">
              {isLive(data, "today")
                ? `${data.today.learningNow.toLocaleString("en-US")} learning right now, ${data.today.activeToday.toLocaleString("en-US")} active today. `
                : ""}
              {empty ? "Here is what is on your desk. Figures fill in with a staff account." : `Showing ${days === 1 ? periodLabel(period, now).toLowerCase() : `${days} days`}.`}
            </p>
            {isLive(data, "today") ? (
              <p className="ah-source" data-testid="today-source">
                Source: {SOURCES.today}.
              </p>
            ) : null}
          </div>
          <div className="ah-hello__acts">
            {data.source === "sample" ? null : (
              <span className="ah-chip is-live" role="note">
                {data.liveParts.length} {data.liveParts.length === 1 ? "part" : "parts"} live. {data.asOf}
              </span>
            )}
            <button type="button" className="ah-outline" onClick={newTask}>
              <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden focusable="false">
                <path d="M8 3v10M3 8h10" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
              New task
            </button>
          </div>
        </header>
        {empty ? (
          // Nothing read: the tasks first, one compact note on the figures beside them.
          <>
            <EmptyDesk reason={injected ? "signed-out" : reason} onRetry={() => void load()} />
          </>
        ) : (
        <>
        <PeriodBar
          period={period}
          preset={preset}
          now={now}
          onPreset={(id) => {
            setPreset(id);
            setPeriod(presetPeriod(id, new Date()));
          }}
          onRange={(p) => {
            setPreset(null);
            setPeriod(p);
          }}
        />

        <StatStrip data={data} end={period.to} />

        <NeedsYou data={data} />

        <div className="ah-cols ah-cols--solo">
          <GrowthChart data={data} />
        </div>

        <div className="ah-cols ah-cols--even">
          <Funnel data={data} />
          <Feed data={data} />
        </div>

        <Suspense fallback={<p className="bb-loading ah-muted">Loading tasks...</p>}>
          <TaskSummary />
        </Suspense>

        <div className="ah-cols ah-cols--even">
          <Billing data={data} />
          <NotConnected />
        </div>
        </>
        )}
      </main>
    </div>
  );
}

/** The dashboard's frame (sidebar that hides, plus the page) around any other admin page. */
export function AdminShell({ current, children }: { current: string; children: React.ReactNode }) {
  const { theme: adminTheme } = useAdminTheme();
  return (
    <div className={`ah${adminThemeClass(adminTheme)}`} data-admin-theme={adminTheme}>
      <SideNav current={current} />
      <main className="ah-main" id="ah-main">
        {children}
      </main>
    </div>
  );
}
