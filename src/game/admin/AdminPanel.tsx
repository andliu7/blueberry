/**
 * The admin side panel over the real app (owner, 17 Dec 2026).
 *
 * An admin uses Blueberry exactly as a student sees it. A tab on the right edge
 * slides out this panel, which holds every figure without leaving the page:
 *  - Overview: the four tiles, the health check, the sign-ups chart against the period
 *    before, the activation gauge, today, the funnel and the latest events (the same
 *    reads as the admin home);
 *  - Learners: the Learners board's figures (learners, paying, acquisition cost, join,
 *    stay, device) and its charts (sessions by hour, attempts by unit, sign-ups by month);
 *  - Tools: this page in the admin, and the admin-only options.
 * A row at the foot links every page of the full admin board, which stays at #/app/admin.
 *
 * The look borrows the Corbel dashboard the owner saved
 * (src/components/ui/corbel-sales-dashboard.tsx): toned figure tiles, one of them
 * inverted, numbers that count up, a little graphic in each tile. It has its own
 * dark mode (adminTheme.ts) that leaves the app under it alone.
 *
 * Honesty rule (adminHonesty.test.ts): a figure that was not read shows a dash and
 * the reason, never an invented number.
 *
 * Where you see it: any app page inside the shell (Path, Cards, Focus, Sandbox, Feed,
 * Me), for a staff account only. Shell.tsx loads this file lazily, so a student's
 * browser never downloads it.
 * Points to: adminHomeLive.ts and statsLive.ts (the reads), adminPanelModel.ts (what is
 * drawn from them), PanelCharts.tsx (the bigger graphics), adminNames.ts and NameSwitch.tsx (privacy),
 * adminTheme.ts (dark mode), ../app/routes.ts (every link).
 * Stored in: sessionStorage "bb-admin-panel" (open or shut) and "bb-admin-panel-tab" (which
 * tab), this browser tab only. Nothing is written to the server.
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, animate, motion, useMotionValue, useTransform } from "motion/react";
import {
  Activity,
  BookOpen,
  CircleCheck,
  CircleAlert,
  Flower2,
  Gauge,
  Home,
  ListChecks,
  MessageSquare,
  Moon,
  RefreshCw,
  Settings,
  Sun,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import { getSupabase } from "@/lib/supabase";
import { useAuth } from "@/lib/AuthContext";
import { useReducedMotionPref } from "@/lib/motionPref";
import { hrefForAdmin } from "../app/routes";
import type { Route } from "../app/routes";
import type { AdminHomeData, StatCell } from "./adminHomeData";
import { fetchLive, PRESETS, presetPeriod, type PresetId } from "./adminHomeLive";
import { fetchStats, type LiveStats } from "./statsLive";
import { activation, growthSeries, healthCheck, hourStrip, learnerFigures, monthsThisYear, nowDots, unitAttempts } from "./adminPanelModel";
import { NowDots, PanelBars, PanelColumns, PanelGauge, PanelGrowth } from "./PanelCharts";
import { EMPTY_COPY, EmptyValue, type FailReason } from "./honesty";
import { adminThemeClass, useAdminTheme } from "./adminTheme";
import { NameSwitch } from "./NameSwitch";
import "./adminPanel.css";

const OPEN_KEY = "bb-admin-panel";
const TAB_KEY = "bb-admin-panel-tab";

/** The panel's three tabs. */
export const PANEL_TABS: ReadonlyArray<{ id: PanelTab; label: string }> = [
  { id: "overview", label: "Overview" },
  { id: "learners", label: "Learners" },
  { id: "tools", label: "Tools" },
];
export type PanelTab = "overview" | "learners" | "tools";
const REFRESH_MS = 30_000;

/** Every page of the full admin board, in the sidebar's order. The side board itself is unchanged. */
export const PANEL_PAGES: ReadonlyArray<{ id: string; label: string; Icon: LucideIcon }> = [
  { id: "home", label: "Home", Icon: Home },
  { id: "stats", label: "Learners", Icon: Users },
  { id: "activity", label: "Activity", Icon: Activity },
  { id: "feedback", label: "Feedback", Icon: MessageSquare },
  { id: "lessons", label: "Lessons", Icon: BookOpen },
  { id: "tasks", label: "Tasks", Icon: ListChecks },
  { id: "bloom", label: "Bloom", Icon: Flower2 },
  { id: "settings", label: "Settings", Icon: Settings },
];

/** The four tiles: which stat, which Corbel tone, which little graphic. */
const TILES: ReadonlyArray<{ id: string; tone: "ink" | "sky" | "mint" | "lemon"; graphic: "spark" | "bars" | "ring" | "dots"; more: { label: string; page: string } }> = [
  { id: "active", tone: "ink", graphic: "spark", more: { label: "See learners", page: "stats" } },
  { id: "signups", tone: "sky", graphic: "bars", more: { label: "See growth", page: "home" } },
  { id: "paying", tone: "mint", graphic: "ring", more: { label: "See billing", page: "home" } },
  { id: "now", tone: "lemon", graphic: "dots", more: { label: "See activity", page: "activity" } },
];

const num = (n: number) => Math.round(n).toLocaleString("en-US");

function readOpen(): boolean {
  try {
    return window.sessionStorage.getItem(OPEN_KEY) === "open";
  } catch {
    return false;
  }
}
function readTab(): PanelTab {
  try {
    const t = window.sessionStorage.getItem(TAB_KEY);
    return t === "learners" || t === "tools" ? t : "overview";
  } catch {
    return "overview";
  }
}
function saveTab(tab: PanelTab): void {
  try {
    window.sessionStorage.setItem(TAB_KEY, tab);
  } catch {
    /* blocked storage: the tab still switches for this page */
  }
}
function saveOpen(open: boolean): void {
  try {
    window.sessionStorage.setItem(OPEN_KEY, open ? "open" : "shut");
  } catch {
    /* blocked storage: the panel still opens for this page */
  }
}

/** A figure that counts up to its value from where it was, like Corbel's tiles. Static when motion is reduced. */
export function CountUp({ value, reduced }: { value: number; reduced: boolean }) {
  const mv = useMotionValue(reduced ? value : 0);
  const text = useTransform(mv, num);
  useEffect(() => {
    if (reduced) {
      mv.set(value);
      return;
    }
    const run = animate(mv, value, { duration: 1.1, ease: [0.33, 1, 0.68, 1] });
    return () => run.stop();
  }, [value, reduced, mv]);
  // The final number for a screen reader, the moving one for the eye.
  return (
    <>
      <span className="adm-sr">{num(value)}</span>
      <motion.span aria-hidden>{text}</motion.span>
    </>
  );
}

/** Up or down versus the period before; nothing at all when there is nothing to compare. */
function Delta({ value }: { value: number | null }) {
  if (value === null) return null;
  const up = value >= 0;
  return (
    <span className={`adm-delta ${up ? "is-up" : "is-down"}`}>
      <span aria-hidden>{up ? "↑" : "↓"}</span>
      <span className="adm-sr">{up ? "up " : "down "}</span>
      {Math.abs(value * 100).toFixed(1)}%
    </span>
  );
}

/** A small line that draws itself in. */
function Spark({ points, reduced }: { points: readonly number[]; reduced: boolean }) {
  if (points.length < 2) return null;
  const w = 84;
  const h = 40;
  const max = Math.max(...points);
  const min = Math.min(...points);
  const span = max - min || 1;
  const xy = points.map((p, i) => [2 + (i / (points.length - 1)) * (w - 6), h - 4 - ((p - min) / span) * (h - 10)] as const);
  const line = xy.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
  const end = xy[xy.length - 1]!;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="adm-graphic" aria-hidden>
      <motion.path d={`${line} L${end[0]} ${h} L2 ${h} Z`} className="adm-spark__fill" initial={{ opacity: reduced ? 1 : 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.6, delay: 0.7 }} />
      <motion.path d={line} className="adm-spark__line" initial={{ pathLength: reduced ? 1 : 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.1, delay: 0.2 }} />
      <circle cx={end[0]} cy={end[1]} r={3} className="adm-spark__dot" />
    </svg>
  );
}

/** The last seven days as rising bars; the newest bar is filled. */
function Bars({ points, reduced }: { points: readonly number[]; reduced: boolean }) {
  const last = points.slice(-7);
  if (last.length === 0) return null;
  const max = Math.max(1, ...last);
  return (
    <span className="adm-graphic adm-bars" aria-hidden>
      {last.map((v, i) => (
        <span key={i} className="adm-bars__well">
          <motion.span
            className={`adm-bars__fill${i === last.length - 1 ? " is-last" : ""}`}
            initial={{ scaleY: reduced ? v / max : 0 }}
            animate={{ scaleY: Math.max(0.06, v / max) }}
            transition={{ duration: 0.8, delay: 0.15 + i * 0.06 }}
          />
        </span>
      ))}
    </span>
  );
}

/** Paying learners as a share of active ones, a ring. Only drawn when both are read. */
function Ring({ share, reduced }: { share: number | null; reduced: boolean }) {
  if (share === null) return null;
  const r = 15;
  const c = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(1, share));
  return (
    <svg viewBox="0 0 40 40" className="adm-graphic adm-ring" aria-hidden>
      <circle cx="20" cy="20" r={r} className="adm-ring__well" />
      <motion.circle
        cx="20"
        cy="20"
        r={r}
        className="adm-ring__fill"
        strokeDasharray={c}
        initial={{ strokeDashoffset: reduced ? c * (1 - clamped) : c }}
        animate={{ strokeDashoffset: c * (1 - clamped) }}
        transition={{ duration: 1, delay: 0.3 }}
        transform="rotate(-90 20 20)"
      />
      <text x="20" y="23" textAnchor="middle" className="adm-ring__text">
        {Math.round(clamped * 100)}%
      </text>
    </svg>
  );
}

interface TileModel {
  readonly id: string;
  readonly label: string;
  readonly hint: string;
  readonly value: number | null;
  readonly delta: number | null;
  readonly spark: readonly number[];
}

/** The figures the four tiles show, from what was read. A part not read has a null value. */
export function panelTiles(data: AdminHomeData | null): TileModel[] {
  const live = (part: string) => data !== null && data.liveParts.includes(part);
  const stat = (id: string): StatCell | undefined => data?.stats.find((s) => s.id === id);
  const fromStat = (id: string, label: string): TileModel => {
    const s = stat(id);
    const ok = live(`stat:${id}`) && s !== undefined;
    return { id, label, hint: s?.hint ?? "", value: ok ? s.value : null, delta: ok ? s.delta : null, spark: ok ? s.spark : [] };
  };
  return [
    fromStat("active", "Active learners"),
    fromStat("signups", "New sign-ups"),
    fromStat("paying", "Paying learners"),
    {
      id: "now",
      label: "Learning now",
      hint: "Did something in a lesson in the last 15 minutes",
      value: live("today") && data !== null ? data.today.learningNow : null,
      delta: null,
      spark: [],
    },
  ];
}

function Tile({ tile, tone, graphic, more, payingShare, activeToday, reduced, index }: { tile: TileModel; tone: string; graphic: string; more: { label: string; page: string }; payingShare: number | null; activeToday: number; reduced: boolean; index: number }) {
  const dots = graphic === "dots" && tile.value !== null ? nowDots(tile.value, activeToday) : null;
  return (
    <motion.article
      className={`adm-tile is-${tone}`}
      initial={reduced ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1], delay: 0.08 + index * 0.06 }}
    >
      <h3 className="adm-tile__label" title={tile.hint}>
        {tile.label}
      </h3>
      <div className="adm-tile__row">
        <div className="adm-tile__figure">
          <p className="adm-tile__value">{tile.value === null ? <EmptyValue /> : <CountUp value={tile.value} reduced={reduced} />}</p>
          {tile.value === null ? (
            <p className="adm-tile__note">Not read</p>
          ) : dots !== null ? (
            <p className="adm-tile__note">
              of {num(Math.max(activeToday, tile.value))} active today{dots.per > 1 ? `, a dot is ${dots.per}` : ""}
            </p>
          ) : (
            <Delta value={tile.delta} />
          )}
        </div>
        {tile.value === null ? null : graphic === "spark" ? (
          <Spark points={tile.spark} reduced={reduced} />
        ) : graphic === "bars" ? (
          <Bars points={tile.spark} reduced={reduced} />
        ) : graphic === "ring" ? (
          <Ring share={payingShare} reduced={reduced} />
        ) : dots !== null ? (
          <NowDots lit={dots.lit} total={dots.total} />
        ) : null}
      </div>
      <a className="adm-tile__more" href={hrefForAdmin(more.page)}>
        {more.label}
      </a>
    </motion.article>
  );
}

/** The funnel as horizontal bars, each a share of the first step. */
function Funnel({ data, reduced }: { data: AdminHomeData; reduced: boolean }) {
  const top = Math.max(1, data.funnel[0]?.count ?? 0, ...data.funnel.map((s) => s.count));
  return (
    <ol className="adm-funnel">
      {data.funnel.map((s, i) => (
        <li key={s.id}>
          <span className="adm-funnel__label">{s.label}</span>
          <span className="adm-funnel__track" aria-hidden>
            <motion.span
              className="adm-funnel__bar"
              initial={{ scaleX: reduced ? s.count / top : 0 }}
              animate={{ scaleX: s.count / top }}
              transition={{ duration: 0.8, delay: 0.1 + i * 0.05 }}
            />
          </span>
          <span className="adm-funnel__count">{num(s.count)}</span>
        </li>
      ))}
    </ol>
  );
}

/** Where the open page sits in the admin, if anywhere: a lesson's own viewer page, else the lessons list. */
export function pageTool(route: Route): { label: string; href: string } {
  if (route.kind === "lesson") return { label: "Open this lesson in the viewer", href: hrefForAdmin(route.node) };
  return { label: "Open the lessons viewer", href: hrefForAdmin("lessons") };
}

/** A titled card in the panel. */
function Card({ id, title, aside, tone, children }: { id: string; title: string; aside?: ReactNode; tone?: "ink"; children: ReactNode }) {
  return (
    <section className={`adm-card${tone === "ink" ? " is-ink" : ""}`} aria-labelledby={id}>
      <div className="adm-card__head">
        <h3 id={id} className="adm-card__title">
          {title}
        </h3>
        {aside}
      </div>
      {children}
    </section>
  );
}

/** The home's "needs you" line: all calm, the things to look at, or not checked. */
function Health({ data }: { data: AdminHomeData | null }) {
  const { checked, items } = healthCheck(data);
  if (!checked) {
    return (
      <p className="adm-health is-unchecked">
        <CircleAlert size={16} aria-hidden />
        Not checked yet. The health check reads the activity feed.
      </p>
    );
  }
  if (items.length === 0) {
    return (
      <p className="adm-health is-calm">
        <CircleCheck size={16} aria-hidden />
        All calm. Nothing needs you.
      </p>
    );
  }
  return (
    <ul className="adm-health is-flag">
      {items.map((it) => (
        <li key={it.id}>
          <CircleAlert size={16} aria-hidden />
          <a href={hrefForAdmin(it.page)}>{it.text}</a>
        </li>
      ))}
    </ul>
  );
}

const MONTH_TICKS = ["Jan", "Apr", "Jul", "Oct", "Dec"] as const;
const HOUR_TICKS = ["12 am", "6 am", "12 pm", "6 pm", "11 pm"] as const;
const hourName = (h: number) => `${h % 12 === 0 ? 12 : h % 12} ${h < 12 ? "am" : "pm"}`;
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** The Overview tab: tiles, health, the sign-ups chart, the activation gauge, today, funnel, latest. */
function Overview({ data, reduced }: { data: AdminHomeData | null; reduced: boolean }) {
  const tiles = panelTiles(data);
  const active = tiles[0]?.value ?? null;
  const paying = tiles[2]?.value ?? null;
  const payingShare = active !== null && paying !== null && active > 0 ? paying / active : null;
  const activeToday = data !== null && data.liveParts.includes("today") ? data.today.activeToday : 0;
  const growth = growthSeries(data);
  const act = activation(data);
  return (
    <>
      <section className="adm-tiles" aria-label="The numbers that matter">
        {TILES.map((t, i) => (
          <Tile key={t.id} tile={tiles.find((x) => x.id === t.id)!} tone={t.tone} graphic={t.graphic} more={t.more} payingShare={payingShare} activeToday={activeToday} reduced={reduced} index={i} />
        ))}
      </section>

      <Health data={data} />

      <Card
        id="adm-growth"
        title="Sign-ups"
        aside={
          <span className="adm-legend" aria-hidden>
            <span className="is-now">This period</span>
            <span className="is-before">Before</span>
          </span>
        }
      >
        <div className="adm-growth__total">
          <p className="adm-big">{growth === null ? <EmptyValue /> : <CountUp value={growth.total} reduced={reduced} />}</p>
          {growth === null ? <p className="adm-tile__note">Not read</p> : growth.change === null ? <span className="adm-muted">nothing in the period before</span> : <Delta value={growth.change} />}
        </div>
        <PanelGrowth series={growth} reduced={reduced} />
      </Card>

      <Card id="adm-activation" title="Activation" tone="ink">
        <div className="adm-gauge-wrap">
          <PanelGauge share={act?.share ?? null} reduced={reduced} />
          <div className="adm-gauge__read">
            <p className="adm-big">{act === null ? <EmptyValue /> : <>{Math.round(act.share * 100)}%</>}</p>
            {act === null ? null : <Delta value={act.delta} />}
          </div>
        </div>
        <p className="adm-gauge__caption">
          {act === null
            ? "Of the people who sign up, the share who finish a lesson. Drawn once the funnel is read."
            : `${num(act.finished)} of ${num(act.signed)} who signed up in the period finished a lesson.`}
        </p>
        <a className="adm-tile__more" href={hrefForAdmin("home")}>
          See the funnel
        </a>
      </Card>

      {data !== null && data.liveParts.includes("today") ? (
        <Card id="adm-today" title="Today">
          <dl className="adm-today">
            <div>
              <dt>Active today</dt>
              <dd>
                <CountUp value={data.today.activeToday} reduced={reduced} />
              </dd>
            </div>
            <div>
              <dt>Sign-ups today</dt>
              <dd>
                <CountUp value={data.today.signupsToday} reduced={reduced} />
              </dd>
            </div>
            <div>
              <dt>Lessons finished</dt>
              <dd>
                <CountUp value={data.today.lessonsFinishedToday} reduced={reduced} />
              </dd>
            </div>
          </dl>
        </Card>
      ) : null}

      {data !== null && data.liveParts.includes("funnel") ? (
        <Card id="adm-funnel" title="Funnel">
          <Funnel data={data} reduced={reduced} />
        </Card>
      ) : null}

      {data !== null && data.liveParts.includes("feed") && data.feed.length > 0 ? (
        <Card id="adm-feed" title="Latest">
          <ul className="adm-feed">
            {data.feed.slice(0, 5).map((f) => (
              <li key={f.id}>
                <span className={`adm-feed__dot is-${f.kind}`} aria-hidden />
                <span>{f.text}</span>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
    </>
  );
}

/** The Learners tab: the Learners board's six figures and its charts, read with the same staff reads. */
function Learners({ stats, reason, reduced }: { stats: LiveStats | null; reason: FailReason | "ok" | null; reduced: boolean }) {
  const figures = learnerFigures(stats);
  const hours = hourStrip(stats);
  const units = unitAttempts(stats);
  const year = new Date().getFullYear();
  const months = monthsThisYear(stats, year);
  const why = reason !== null && reason !== "ok" ? EMPTY_COPY[reason] : null;
  return (
    <>
      {why !== null ? (
        <p className="adm-status">
          <strong>{why.title}.</strong> {why.body}
        </p>
      ) : stats === null ? (
        <p className="adm-status">Reading the learners...</p>
      ) : null}
      <section className="adm-figs" aria-label="Learner figures">
        {figures.map((f) => (
          <div key={f.id} className="adm-fig">
            <p className="adm-fig__label">{f.label}</p>
            <p className="adm-fig__value">{f.value === null ? <EmptyValue /> : f.value}</p>
            <p className="adm-fig__note">{f.note}</p>
          </div>
        ))}
      </section>
      <Card id="adm-hours" title="Sessions by hour, last 7 days">
        <PanelColumns values={hours} labels={HOUR_TICKS} slots={24} reduced={reduced} peakNote={(i) => `Busiest around ${hourName(i)}`} />
        {hours === null ? <p className="adm-empty-note">No sessions read yet.</p> : null}
      </Card>
      <Card id="adm-units" title="Attempts by unit, this term">
        <PanelBars rows={units} reduced={reduced} empty={units === null ? "Attempts not read yet." : "No attempts this term yet."} />
      </Card>
      <Card id="adm-months" title={`Sign-ups by month, ${year}`}>
        <PanelColumns values={months} labels={MONTH_TICKS} slots={12} reduced={reduced} peakNote={(i) => `Most in ${MONTH_NAMES[i]}`} />
        {months === null ? <p className="adm-empty-note">Sign-up dates not read yet.</p> : null}
      </Card>
      <a className="adm-link" href={hrefForAdmin("stats")}>
        <Users size={18} aria-hidden />
        Open the full Learners board
      </a>
    </>
  );
}

/** The edge tab and the panel. Rendered by Shell.tsx for staff only. */
export default function AdminPanel({
  route,
  defaultOpen,
  defaultTab,
  sample,
}: {
  route: Route;
  /** Tests only: start open without storage. */
  defaultOpen?: boolean;
  /** Tests only: start on this tab. */
  defaultTab?: PanelTab;
  /** Tests and screenshots only: draw these figures and read nothing. Shell.tsx never passes it. */
  sample?: { data: AdminHomeData | null; stats: LiveStats | null };
}) {
  const { role, profileName } = useAuth();
  const { theme, toggle: toggleTheme } = useAdminTheme();
  const reduced = useReducedMotionPref();
  const [open, setOpenState] = useState(() => defaultOpen ?? readOpen());
  const [tab, setTabState] = useState<PanelTab>(() => defaultTab ?? readTab());
  const [preset, setPreset] = useState<PresetId>("7");
  const [data, setData] = useState<AdminHomeData | null>(sample?.data ?? null);
  const [reason, setReason] = useState<FailReason | "ok" | null>(sample ? "ok" : null);
  const [stats, setStats] = useState<LiveStats | null>(sample?.stats ?? null);
  const [statsReason, setStatsReason] = useState<FailReason | "ok" | null>(sample ? "ok" : null);
  const [loading, setLoading] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const handle = useRef<HTMLButtonElement>(null);

  const setOpen = useCallback((next: boolean) => {
    setOpenState(next);
    saveOpen(next);
  }, []);
  const setTab = useCallback((next: PanelTab) => {
    setTabState(next);
    saveTab(next);
  }, []);

  // On a wide screen the app makes room for the open panel instead of sliding under it
  // (adminPanel.css reads this mark), so the header readouts and the menu stay reachable.
  useEffect(() => {
    const root = document.documentElement;
    if (open) root.dataset.adminPanel = "open";
    else delete root.dataset.adminPanel;
    return () => {
      delete root.dataset.adminPanel;
    };
  }, [open]);

  // Read the figures only while the panel is open, and again every 30 seconds.
  // The Learners reads are heavier, so they run only while that tab is showing.
  const load = useCallback(async () => {
    setLoading(true);
    const at = new Date();
    const supabase = await getSupabase();
    if (tab === "learners") {
      const res = await fetchStats(supabase, at);
      setLoading(false);
      if (res.ok) {
        setStats(res.data);
        setStatsReason("ok");
      } else {
        setStats(null);
        setStatsReason(res.reason);
      }
      return;
    }
    const res = await fetchLive(supabase, presetPeriod(preset, at), at);
    setLoading(false);
    if (res.ok) {
      setData(res.data);
      setReason("ok");
    } else {
      setData(null);
      setReason(res.reason);
    }
  }, [preset, tab]);
  useEffect(() => {
    if (!open || tab === "tools" || sample) return;
    void load();
    const id = window.setInterval(() => void load(), REFRESH_MS);
    return () => window.clearInterval(id);
  }, [open, tab, load, sample]);

  // Escape shuts the panel and hands focus back to the tab. Opening moves focus into it.
  useEffect(() => {
    if (!open) return;
    panel.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        handle.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, setOpen]);

  const firstName = profileName?.trim().split(/\s+/)[0] ?? "";
  const tool = pageTool(route);
  const live = data !== null && data.liveParts.length > 0;
  const why = reason !== null && reason !== "ok" ? EMPTY_COPY[reason] : null;

  return (
    <div className={`adm-root${adminThemeClass(theme)}`} data-admin-theme={theme}>
      <button
        ref={handle}
        type="button"
        className="adm-handle"
        aria-expanded={open}
        aria-controls="adm-panel"
        onClick={() => setOpen(!open)}
        data-open={open ? "true" : undefined}
      >
        <Gauge size={18} aria-hidden />
        <span>Admin</span>
      </button>

      <AnimatePresence>
        {open ? (
          <>
            {/* Phone only (adminPanel.css): a scrim behind the full-width panel. On a wide screen the app stays usable beside it. */}
            <motion.div key="scrim" className="adm-scrim" onClick={() => setOpen(false)} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
            <motion.aside
              key="panel"
              id="adm-panel"
              ref={panel}
              tabIndex={-1}
              className="adm-panel"
              aria-label="Admin panel"
              initial={reduced ? { opacity: 0 } : { x: "100%" }}
              animate={reduced ? { opacity: 1 } : { x: 0 }}
              exit={reduced ? { opacity: 0 } : { x: "100%" }}
              transition={{ type: "spring", stiffness: 420, damping: 40 }}
            >
              <header className="adm-head">
                <div className="adm-head__title">
                  <span className="adm-head__mark" aria-hidden>
                    B
                  </span>
                  <div>
                    <h2>Admin</h2>
                    <p>
                      {firstName === "" ? "" : `${firstName}, `}
                      {role === "owner" ? "owner" : "admin"}. You are seeing the app as a student does.
                    </p>
                  </div>
                </div>
                <div className="adm-head__acts">
                  <button type="button" className="adm-icon-btn" aria-pressed={theme === "dark"} aria-label="Dark mode" title="Dark mode" onClick={toggleTheme}>
                    {theme === "dark" ? <Sun size={18} aria-hidden /> : <Moon size={18} aria-hidden />}
                  </button>
                  <button type="button" className="adm-icon-btn" aria-label="Close the admin panel" onClick={() => setOpen(false)}>
                    <X size={18} aria-hidden />
                  </button>
                </div>
              </header>

              <div className="adm-tabs" role="tablist" aria-label="Admin panel sections">
                {PANEL_TABS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    id={`adm-tab-${t.id}`}
                    aria-selected={t.id === tab}
                    aria-controls="adm-tabpanel"
                    onClick={() => setTab(t.id)}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <div className="adm-scroll" id="adm-tabpanel" role="tabpanel" aria-labelledby={`adm-tab-${tab}`}>
                {tab === "overview" ? (
                  <>
                    <div className="adm-bar">
                      <div className="adm-seg" role="group" aria-label="Period">
                        {PRESETS.map((p) => (
                          <button key={p.id} type="button" aria-pressed={p.id === preset} onClick={() => setPreset(p.id)}>
                            {p.label}
                          </button>
                        ))}
                      </div>
                      <button type="button" className="adm-icon-btn is-small" aria-label="Read the figures again" title="Refresh" onClick={() => void load()} data-busy={loading ? "true" : undefined}>
                        <RefreshCw size={15} aria-hidden />
                      </button>
                    </div>

                    <p className="adm-status" aria-live="polite">
                      {live ? (
                        <>
                          <span className="adm-live">Live</span> {data.asOf}
                        </>
                      ) : why !== null ? (
                        <>
                          <strong>{why.title}.</strong> {why.body}
                        </>
                      ) : (
                        "Reading the figures..."
                      )}
                    </p>

                    <Overview data={data} reduced={reduced} />
                  </>
                ) : tab === "learners" ? (
                  <Learners stats={stats} reason={statsReason} reduced={reduced} />
                ) : (
                  <>
                    <Card id="adm-tools" title="This page">
                      <a className="adm-link" href={tool.href}>
                        <BookOpen size={18} aria-hidden />
                        {tool.label}
                      </a>
                      {/* Dev only, like the page it opens (src/App.tsx): it saves to a file on this computer. */}
                      {import.meta.env.DEV ? (
                        <a className="adm-link" href="#/signoff/guides">
                          <BookOpen size={18} aria-hidden />
                          Review every unit guide
                        </a>
                      ) : null}
                    </Card>

                    <Card id="adm-options" title="Options">
                      <label className="adm-switch">
                        <input type="checkbox" role="switch" checked={theme === "dark"} aria-checked={theme === "dark"} onChange={toggleTheme} />
                        <span className="adm-switch__track" aria-hidden />
                        <span className="adm-switch__text">
                          Admin dark mode
                          <small>Only the admin pages and this panel. The app keeps its own theme.</small>
                        </span>
                      </label>
                      <NameSwitch />
                      {role === "owner" ? null : <p className="adm-note">Learners show as first name and last initial. Only the owner can show display names.</p>}
                    </Card>
                  </>
                )}
              </div>

              {/* Every page of the full admin board, always one tap away at the foot of the panel. */}
              <nav className="adm-foot" aria-label="Admin board">
                <ul className="adm-pages">
                  {PANEL_PAGES.map(({ id, label, Icon }) => (
                    <li key={id}>
                      <a href={hrefForAdmin(id)} title={`Admin ${label}`}>
                        <Icon size={18} aria-hidden />
                        <span>{label}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </nav>
            </motion.aside>
          </>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
