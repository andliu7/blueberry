/**
 * The app shell: header, the tab bar, and the outlet the current tab renders in.
 *
 * FIVE TABS. Owner amendment of 2026-08-28 as amended at the calibration gate
 * of 2026-09-01, quoted in full in routes.ts and in CLAUDE.md. Since 2 Dec:
 * Path, Cards, Focus (the raised centre tab), Feed, Sandbox (BAR_ITEMS in
 * routes.ts), with Train a Path section and Me and everything else in the side
 * menu behind the header's burger (app/ui/SideMenu.tsx, rows in app/menu.ts). The periodic table and the reaction search are header TOOLS,
 * not destinations; Courses collapsed to a link because there is one course;
 * leaderboards, chat and tutor messages sit behind app/flags.ts. Every id still
 * parses and every route still resolves, so a link a student already has lands
 * on a page.
 *
 * WHAT THE HEADER CARRIES, AND WHY IT CHANGED AGAIN ON 2026-09-05.
 *
 * The committed goal images are the specification for this row, and every one
 * of them draws the same three things: a cartoonish flask course chip with the
 * course name on the LEFT, and on the RIGHT one flat cartoon flame with the
 * streak beside it and one teal diamond with the gem count. See
 * docs/reference/design-goals/units/unit02-path.jpg and unit07-path.jpg, and
 * docs/DESIGN-GOALS.md, "Header and tabs". What the build carried instead was
 * two bare outlined tool buttons on the left and a wide tinted CHARGE pill with
 * its own inset meter on the right, and neither appears in any reference frame.
 *
 * SO TWO THINGS MOVED, and one deliberately did not.
 *
 *  1. THE TOOLS COLLAPSED TO ONE CONTROL, tucked in behind the course chip.
 *     CLAUDE.md's placement table is unchanged and is not negotiable: the
 *     periodic table and the reaction search are reachable from every screen
 *     and from inside a lesson, which is the half of "interactive, always
 *     reachable" a tab never satisfied. What changed is that the shell header
 *     spends ONE 44px slot on them rather than two, because two bare icon
 *     buttons beside the chip is the "seven chips at one weight" finding the P3
 *     judge already charged us for and it is not what any reference frame
 *     draws. The lesson header keeps BOTH buttons directly (see
 *     beats/BeatRunner.tsx), because mid-problem is where one tap matters and
 *     that row has the width for it.
 *
 *  2. THE WIDE CHARGE PILL IS GONE. Charge is a compact readout in the same
 *     genus as its two neighbours now: a mark and a number. Its 2xl number, its
 *     word and its inset meter are what made it wide, and the inset meter is
 *     also D1's recorded residue from the S3 round, "two meters of different
 *     genera still share the header". One meter now shares the header with
 *     nothing: the daily goal edge, drawn as ten ticks along the bottom.
 *
 *  3. CHARGE ITSELF STAYS IN THE ROW, and this is a stated divergence from the
 *     goal images rather than an oversight. The images draw two readouts; we
 *     draw three. The images are AI drafts of a Duolingo-shaped header and
 *     Duolingo has no charge system, so there was never a frame for one to
 *     appear in. CLAUDE.md wins over the images by its own last line, and it
 *     makes docs/ECONOMY.md's mitigation set load bearing: a pacing limiter a
 *     student cannot see until it stops them is exactly the anti-pattern
 *     docs/THREE-TEACHERS.md names in the bar's own energy system. Reported for
 *     the owner rather than resolved silently.
 *
 * The wordmark leaves the phone header for the same reason the reference bar
 * has no wordmark on a signed-in screen: the tab bar already says which app
 * this is, and 390px of header is worth more to the course than to a logo. It
 * stays above the rail on the wide layout, where there is room.
 *
 * Every tab is behind React.lazy, so a student who opens the app for a
 * mechanism downloads the mechanism. The trainer used to be a static import so
 * the payload gate would not weigh an empty shell; the gate now weighs the
 * chunks a cold #/app load really fetches (the route plus the Path tab, named
 * in vite.config.ts), so the trainer no longer has to ride in the first
 * download. The skeleton fallbacks are the loading contract: never a blank
 * rectangle.
 */

import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { BAR_ITEMS, barItemOf, barSlideDirection, hrefForSandbox, hrefForTab, tabDefinition, type BarItem, type BarItemId, type Route, type SlideDirection, type TabId, type ToolId } from "./routes";
import { RAIL_ORDER, startsRailGroup, type RailEntryId } from "./railOrder";
import { useAuth } from "@/lib/AuthContext";
import { useReducedMotionPref } from "@/lib/motionPref";
import { isStaffRole } from "../admin/staff";
import { MenuButton, SideMenu } from "./ui/SideMenu";
import { TourHost } from "../tour/TourHost";
import { PullToSearch } from "./ui/PullToSearch";
import { isFlagOn } from "./flags";
import { TabSkeleton, skeletonVariantFor } from "./ui/Skeleton";
import { BootReady } from "./Loader";
import { BrandLink } from "./ui/BrandLink";
import { useReducedMotion } from "./hooks";
import { CourseChip } from "./ui/CourseChip";
import { Orgo1Path, useO1Open } from "../orgo1/gate";
import { Hud } from "./ui/Hud";
import { ChestHost } from "../chest/ChestHost";
import { WelcomeHost } from "../welcome/WelcomeHost";
import { UpsellHost } from "../upsell/UpsellHost";
import { HearHost } from "../onboarding/HearHost";
import { NotOpenYet } from "./ui/NotOpenYet";
import { ToolSheet } from "./ui/ToolRail";
import { TabIcon } from "./ui/TabIcon";
import { StrictGate, surfaceOfTab } from "../tabs/focus/StrictGate";
import "./ui/tabs.css";
// Importing this paints the student's saved page colour, so it applies before Settings is ever opened.
import "../settings/groundTheme";

const TrainerTab = lazy(() => import("../tabs/trainer/TrainerTab").then((m) => ({ default: m.TrainerTab })));
import { ChallengesPath, PATH_SECTIONS, PATH_SECTION_TABS, PathSections, pathSideOf, type PathSection } from "../tabs/pathway/PathwaySideTabs";
const PathwayTab = lazy(() => import("../tabs/pathway/PathwayTab"));
const ShopPage = lazy(() => import("../shop/ShopPage"));
const ReactionsPage = lazy(() => import("../reactions/ReactionsPage"));
const CardsTab = lazy(() => import("../tabs/cards/CardsTab"));
const FeedTab = lazy(() => import("../tabs/feed/FeedTab"));
const MeTab = lazy(() => import("../tabs/me/MeTab"));
const CoursesTab = lazy(() => import("../tabs/courses/CoursesTab"));
const SearchTab = lazy(() => import("../tabs/search/SearchTab"));
const LeaderboardsTab = lazy(() => import("../tabs/leaderboards/LeaderboardsTab"));
const PeriodicTab = lazy(() => import("../tabs/periodic/PeriodicTab"));
const FocusTab = lazy(() => import("../tabs/focus/FocusTab"));
const SpectraTab = lazy(() => import("../tabs/spectra/SpectraTab"));
const ChatTab = lazy(() => import("../tabs/chat/ChatTab"));
const MessagesTab = lazy(() => import("../tabs/messages/MessagesTab"));

/**
 * One item in the bar.
 *
 * An <a> and not a button, so the browser's own middle click, back button and
 * "copy link" all work on a destination. `aria-current="page"` is both the
 * accessible state and the CSS hook the active chip hangs off, which means the
 * two can never disagree: there is no second boolean to keep in sync.
 */
function TabLink({ item, current, groupStart = false }: { readonly item: BarItem; readonly current: "page" | "true" | undefined; readonly groupStart?: boolean }) {
  // The centre tab (Focus, 1 Dec) is the raised one: its icon sits on a disc
  // lifted above the bar on the phone. The disc is drawn by tabs.css and keeps
  // the item's box the same size, so the bar's height test still holds.
  const centre = item.id === "focus";
  return (
    <a
      href={item.href}
      aria-current={current}
      data-bar-item={item.id}
      // Marks the first item of a rail group, so tabs.css can put space above it (app/railOrder.ts).
      data-rail-group-start={groupStart ? "" : undefined}
      className={`press tabbar-item${centre ? " tabbar-item--centre" : ""}`}
    >
      {centre ? (
        <span className="tabbar-centre-disc" aria-hidden>
          <TabIcon tab={item.id} className="tabbar-icon" />
        </span>
      ) : (
        <TabIcon tab={item.id} className="tabbar-icon" />
      )}
      <span className="tabbar-label md:hidden">{item.short}</span>
      <span className="tabbar-label hidden md:inline">{item.label}</span>
    </a>
  );
}

/**
 * THE FOCUS AND SANDBOX SLIDE (owner, 1 Dec: "the timer to sandbox should be
 * a sliding animation"). When the lit bar item moves between Focus and
 * Sandbox, the page comes in from the side the new item sits on: Sandbox is
 * right of Focus, so going to it slides in from the right and coming back
 * slides in from the left. Web Animations on the <main>, so nothing remounts
 * and nothing moves in the layout; reduced motion swaps instantly.
 */
const SLIDE_MS = 280;
function useBarSlide(bar: BarItemId | null, reducedMotion: boolean) {
  const main = useRef<HTMLElement>(null);
  const previous = useRef(bar);
  const [direction, setDirection] = useState<SlideDirection | null>(null);
  useLayoutEffect(() => {
    const from = previous.current;
    previous.current = bar;
    const next = barSlideDirection(from, bar);
    setDirection(next);
    const node = main.current;
    if (next === null || reducedMotion || node === null || typeof node.animate !== "function") return;
    const offset = next === "from-right" ? "36%" : "-36%";
    const animation = node.animate(
      [
        { transform: `translateX(${offset})`, opacity: 0 },
        { transform: "translateX(0)", opacity: 1 },
      ],
      { duration: SLIDE_MS, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" },
    );
    return () => animation.cancel();
  }, [bar, reducedMotion]);
  return { main, direction };
}

/**
 * Challenges or Shop on the desktop rail. Owner, 2026-11-09: "challenges and
 * shop should go on the same tablist level as the others", so each is drawn
 * exactly like a tab: same classes, same icon box, same label, same
 * aria-current="page" tile. The one difference is the phone, where the bar
 * stays the five tabs ("on an app it would just be train cards feed and me"):
 * tabs.css hides these two below md and the Path screens keep their own left
 * column there (PathwaySideTabs.tsx). While one of them is open, Path is the
 * lit item of the phone bar (aria-current="true") and carries no aria-current
 * at all on the rail, so the rail exposes exactly one current item.
 */
function RailSectionLink({
  id,
  label,
  href,
  active,
  groupStart = false,
}: {
  readonly id: PathSection;
  readonly label: string;
  readonly href: string;
  readonly active: boolean;
  readonly groupStart?: boolean;
}) {
  return (
    <a
      href={href}
      aria-current={active ? "page" : undefined}
      className="press tabbar-item tabbar-rail-only"
      data-path-section={id}
      data-rail-group-start={groupStart ? "" : undefined}
    >
      <TabIcon tab={id} className="tabbar-icon" />
      <span>{label}</span>
    </a>
  );
}

/**
 * SETTINGS ON THE RAIL (owner, 15 Dec: "settings, at least for computer and
 * iPad users, should be in the left column"). The last rail item, pushed to
 * the bottom of the rail and apart from the destinations above it, where
 * most desktop apps keep it. Hidden on the phone like Challenges and Shop:
 * there it stays in the side menu and on the Me page. It goes to the same
 * address as the side menu's Settings row.
 */
function RailSettingsLink({ active }: { readonly active: boolean }) {
  return (
    <a href={hrefForTab("me", "settings")} aria-current={active ? "page" : undefined} className="press tabbar-item tabbar-rail-only" data-rail-settings>
      <TabIcon tab="settings" className="tabbar-icon" />
      <span>Settings</span>
    </a>
  );
}

/**
 * True when the bar is the desktop rail. The same 48rem line tabs.css turns
 * the bar into a rail at, read live so a resized window follows it.
 */
const RAIL_QUERY = "(min-width: 48rem)";
function subscribeRail(onChange: () => void): () => void {
  if (typeof window.matchMedia !== "function") return () => {};
  const query = window.matchMedia(RAIL_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}
function readRail(): boolean {
  return typeof window.matchMedia === "function" && window.matchMedia(RAIL_QUERY).matches;
}

/**
 * The three flagged surfaces render honestly rather than 404ing.
 *
 * flags.ts decides whether the app LINKS to a surface, never whether it
 * renders: a student who typed the hash or followed an old link has to land
 * somewhere true. With the flag off that landing is NotOpenYet; with it on the
 * built surface renders as it always did.
 */
function Flagged({ flag, children }: { readonly flag: "leaderboards" | "chat" | "messages"; readonly children: ReactNode }) {
  if (isFlagOn(flag)) return <>{children}</>;
  return <NotOpenYet surface={flag} />;
}

function Outlet({
  route,
  onImmersiveChange,
}: {
  readonly route: Route;
  readonly onImmersiveChange: (immersive: boolean) => void;
}) {
  // Hooks run before any early return, always, or React loses track of them
  // between renders.
  const reducedMotion = useReducedMotion();
  if (route.kind !== "tab") return null;
  return (
    <StrictGate surface={surfaceOfTab(route.tab, route.rest)}>
      <OutletBody tab={route.tab} rest={route.rest} reducedMotion={reducedMotion} onImmersiveChange={onImmersiveChange} />
    </StrictGate>
  );
}

/** The Path page: the student's course, or the Orgo I draft when it is chosen on a dev server (orgo1/gate.ts). */
function OrgoPath({ segment, reducedMotion }: { readonly segment: string | undefined; readonly reducedMotion: boolean }) {
  const draft = useO1Open();
  return draft && Orgo1Path !== null ? (
    <Suspense fallback={<TabSkeleton label="the draft path" />}>
      <Orgo1Path segment={segment} reducedMotion={reducedMotion} />
    </Suspense>
  ) : (
    <PathwayTab reducedMotion={reducedMotion} />
  );
}

function OutletBody({
  tab,
  rest,
  reducedMotion,
  onImmersiveChange,
}: {
  readonly tab: TabId;
  readonly rest: readonly string[];
  readonly reducedMotion: boolean;
  readonly onImmersiveChange: (immersive: boolean) => void;
}) {
  switch (tab) {
    case "trainer":
      return <TrainerTab reducedMotion={reducedMotion} />;
    case "pathway": {
      const side = pathSideOf(rest);
      return (
        <PathSections active={side}>
          {side === "train" ? (
            <TrainerTab reducedMotion={reducedMotion} />
          ) : side === "reactions" ? (
            <Suspense fallback={<TabSkeleton label="your reactions" variant="path-shop" />}>
              <ReactionsPage drawing={rest[1] === "today"} reducedMotion={reducedMotion} />
            </Suspense>
          ) : side === "challenges" ? (
            <ChallengesPath />
          ) : side === "shop" ? (
            <Suspense fallback={<TabSkeleton label="the shop" variant="path-shop" />}>
              <ShopPage reducedMotion={reducedMotion} embedded />
            </Suspense>
          ) : (
            <OrgoPath segment={rest[0]} reducedMotion={reducedMotion} />
          )}
        </PathSections>
      );
    }
    case "cards":
      return <CardsTab onImmersiveChange={onImmersiveChange} />;
    case "feed":
      return <FeedTab />;
    case "me":
      return <MeTab />;
    case "courses":
      return <CoursesTab rest={rest} reducedMotion={reducedMotion} />;
    case "search":
      return <SearchTab query={rest[0] ?? ""} />;
    case "periodic":
      return <PeriodicTab selected={rest[0] ?? null} />;
    case "focus":
      // "#/app/focus/sandbox" is redirected to the Sandbox page below, so Focus is only ever the timer.
      return <FocusTab />;
    case "spectra":
      return <SpectraTab />;
    case "leaderboards":
      return (
        <Flagged flag="leaderboards">
          <LeaderboardsTab />
        </Flagged>
      );
    case "chat":
      return (
        <Flagged flag="chat">
          <ChatTab />
        </Flagged>
      );
    case "messages":
      // Not behind <Flagged> any more: since 2026-10-16 its two threads (Bloom
      // and Study reminders) run on local state and need no server.
      return <MessagesTab />;
    default: {
      const unreachable: never = tab;
      return <>{unreachable}</>;
    }
  }
}

/**
 * THE HEADER'S TOOL SLOT IS GONE, 2 Dec. The one "Tools" control that opened
 * the periodic table, the reaction search and NMR and IR became rows in the
 * side menu (app/menu.ts), which open the same sheets (ToolSheet) over the
 * current screen. Still two taps from every screen, the same count as before,
 * and the 44px it freed is the burger's, so the header still fits at 360.
 * The lesson header keeps both tools directly (beats/BeatRunner.tsx).
 */

/** The reagent search sheet, loaded on its first open (it carries the glossary's data). */
const ReagentSheet = lazy(() => import("../tabs/search/ReagentSheet"));
// The admin side panel (owner, 17 Dec): staff only, so a student's browser never fetches it.
const AdminPanel = lazy(() => import("../admin/AdminPanel"));

export function Shell({ route, children }: { readonly route: Route; readonly children?: ReactNode }) {
  /**
   * True while a tab is running a full screen task and the bar should get out
   * of the way. mobile-ui: "The bar is contextual: entering an editor may
   * replace or hide it entirely."
   *
   * The state is here rather than in the tab because the bar is here. That is
   * LIFTING STATE UP, the React pattern for a flag one component owns and
   * another sets; useCallback keeps the setter identity stable so the tab's
   * reporting effect does not re-run on every shell render.
   */
  const [immersive, setImmersive] = useState(false);
  const onImmersiveChange = useCallback((next: boolean) => setImmersive(next), []);
  const activeTab = route.kind === "tab" ? route.tab : null;
  // The bar lights the item the current route lives UNDER, so #/courses lights
  // Path and the sandbox lights Sandbox. Routes that live in the side menu (Me,
  // Settings, the tools) light nothing here; the menu marks them instead.
  const litTab = barItemOf(route);
  // Challenges and Shop render inside the Path screen and have their own rail entries.
  const pathSide = route.kind === "tab" && route.tab === "pathway" ? pathSideOf(route.rest) : null;
  const section = PATH_SECTIONS.find((one) => one.id === pathSide) ?? null;
  // Settings is the one Me page with a rail item of its own (wide screens only).
  const settingsOpen = route.kind === "tab" && route.tab === "me" && route.rest[0] === "settings";
  // The header names the screen that is open, so on Challenges or Shop it
  // says so and not "Path" (the lit rail item and the title must agree).
  const label =
    section !== null ? section.label : route.kind === "sandbox" ? "Sandbox" : route.kind === "classes" ? "Classes" : activeTab === null ? "the page" : tabDefinition(activeTab).label;
  const rail = useSyncExternalStore(subscribeRail, readRail);
  // What the lit tab says while a section is open: nothing on the rail, where
  // the section's own item is the current page; "true" on the phone bar, where
  // Path is the only item standing for it.
  const litCurrent = section === null ? "page" : rail ? undefined : "true";

  // The OS setting OR the site's own Reduce motion switch (html[data-motion],
  // src/lib/motionPref.ts): either one turns the slide, the menu's slide-in
  // and the pull indicator's travel off. The game hook alone reads only the OS.
  const osReducedMotion = useReducedMotion();
  const siteReducedMotion = useReducedMotionPref();
  const reducedMotion = osReducedMotion || siteReducedMotion;
  const { main, direction } = useBarSlide(litTab, reducedMotion);
  const { role } = useAuth();
  const burger = useRef<HTMLButtonElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [tool, setTool] = useState<ToolId | null>(null);
  const [reagents, setReagents] = useState(false);
  const closeMenu = useCallback(() => setMenuOpen(false), []);
  const openReagents = useCallback(() => setReagents(true), []);

  /*
   * A ROUTE CHANGE CLOSES THE MENU AND EVERY SHEET. This shell stays mounted
   * across tabs, so without it a sheet stayed open over the next page. The
   * router hands the shell a new `route` object on every hash change, so an
   * effect keyed on it runs once per navigation.
   */
  useEffect(() => {
    setMenuOpen(false);
    setTool(null);
    setReagents(false);
  }, [route]);

  /*
   * GAUNTLET 3'S IN-FOCUS SANDBOX LINK. "#/app/focus/sandbox" was the Sandbox
   * half of the Focus tab; the Sandbox is its own bar item now, so the old
   * address lands on it. replace(), not an assignment, so the back button
   * does not bounce straight back here.
   */
  const focusSandbox = route.kind === "tab" && route.tab === "focus" && route.rest[0] === "sandbox";
  useEffect(() => {
    if (focusSandbox) window.location.replace(hrefForSandbox());
  }, [focusSandbox]);

  /** One rail or bar entry by id: a tab drawn by TabLink, or a Path section drawn by RailSectionLink. */
  const railEntry = (id: RailEntryId, groupStart: boolean) => {
    const item = BAR_ITEMS.find((one) => one.id === id);
    if (item !== undefined) return <TabLink key={id} item={item} groupStart={groupStart} current={item.id === litTab ? litCurrent : undefined} />;
    const one = PATH_SECTION_TABS.find((tab) => tab.id === id);
    return one === undefined ? null : <RailSectionLink key={id} {...one} groupStart={groupStart} active={one.id === pathSide} />;
  };

  return (
    <div className="bb-ground flex min-h-dvh flex-col md:flex-row" data-shell-view={route.kind === "sandbox" ? "sandbox" : undefined}>
      <nav aria-label="Tabs" className={`tabbar order-last md:order-first ${immersive ? "tabbar--away" : ""}`}>
        {/* THE WORDMARK LINKS TO THE WEBSITE (owner, 2026-10-17: "it should
            also be a link to the home or the website, for now while it's on
            the website"). It goes to #/, the site's home, a destination nothing
            else on the rail offers, so the round two objection below (two
            adjacent controls for one place) does not apply to it. In the
            phone app a tap goes to the Path instead, and it asks first when
            something would be lost (owner, 24 Dec; app/brandLeave.ts).

            Earlier history: round two demoted it from a link to a label. It used to be an anchor to #/pathway, which
            is exactly where the Path tab immediately below it goes: two
            controls, adjacent, for one destination, and only one of them
            carries a word saying so. Rule 4 of the sticker language was reading
            it as a boxed control with no outline for that reason, 40 findings
            across the walk, and the answer that improves the design rather than
            the number is to stop it being a control. A wordmark is a wordmark.
            It is `aria-hidden` because the app's name is already the document
            title, and a screen reader hearing "Blueberry" before every tab list
            gains nothing.

            THE S3 DESIGN PASS TOOK THE FACE OFF IT, and left the word. The
            32px glyph here was `BlueberryMark`, which is not a logo that
            resembles the mascot: it is the exact component `Berry` renders, so
            every desktop screen in the app drew the same character twice, once
            at 32px in the rail and once at 59 to 92px on the page. That is
            sticker rule 10, it stood at 66 rows across four rounds, and P3's
            own round two judge had already written it in words: "the same
            blueberry face appears four times on one screen, so the number that
            matters fights five other glyphs."

            We are stricter than the bar here on purpose, and it is worth
            saying so rather than letting a number decide it. Duolingo's own
            desktop rail carries the owl above its nav while the owl is also on
            the page. The reason we do not is that our rail is a WORD and its
            rail is a mark: "Blueberry" in the display face identifies the app
            without spending the character, and the character is then worth
            something when it appears. Same argument as rule 3, where the bar's
            nodes are fake extrusions and ours are outlines. */}
        <BrandLink inCards={immersive} />
        {/* On a computer or an iPad: the rail in its grouped order
            (app/railOrder.ts), then Settings at the bottom. On a phone: the
            five bar items in the bar's own order, then the rail-only items,
            which tabs.css hides there. Train is in neither: it lives in the
            side menu (owner, 15 Dec). */}
        {rail
          ? RAIL_ORDER.map((id) => railEntry(id, startsRailGroup(id)))
          : [...BAR_ITEMS.map((item) => item.id), ...PATH_SECTION_TABS.map((one) => one.id)].map((id) => railEntry(id as RailEntryId, false))}
        <RailSettingsLink active={settingsOpen} />
      </nav>

      {/* overflow-x-clip, and `clip` rather than `hidden` on purpose.

            The peeking stickers are MEANT to hang off the right edge: the
            pathway's berry sits at 342->437 in a 393px viewport and the Cards
            berry at 265->409, both by design and both liked by name. What was
            not by design is that nothing clipped them, so the document's
            scrollWidth ran to 440 and Chrome's mobile emulation answered by
            widening the layout viewport to 440 to fit it. Every screen was
            then being laid out 47px wider than the phone it was drawn for,
            which is why a bottom sheet measured 440px wide and ran off the
            right edge.

            `hidden` would fix the overflow and break the header, because an
            ancestor with overflow hidden becomes the scroll container and a
            `sticky` child then sticks to THAT rather than to the viewport.
            `overflow-x: clip` clips without creating a scroll container, which
            is the entire reason the value exists. */}
        <div className={`flex min-h-dvh min-w-0 flex-1 flex-col overflow-x-clip md:pb-0 ${immersive ? "pb-4" : "pb-24"}`}>
        {/* THE BORDER IS BACK, 2026-09-23. It was dropped because the header's
            bottom edge WAS the daily goal meter, and a border a pixel above a
            track is a seam rather than a design. The owner deleted that meter
            ("i also dont like the bar for the daily goal charge, etc."), so
            the header needs its own edge again or a cream sheet sits on a
            cream page with nothing between them. See Hud.tsx, round four. */}
        {/* THE HEADER IS A CREAM SHEET, not a translucent blur of the page.
            Two reasons, and neither is taste. Sticker rule 2 and 3 forbid glass
            outright, and the eight-tab bar already dropped its blur for that.
            And every readout in this row is a coloured number: on the lavender
            ground the streak orange measures 1.97:1 and the diamond sky 1.89:1,
            both far under the floors they are held to, while on the cream card
            they are 3.87 and 3.72 as graphics with their ink variants over 4.5
            as text. Coloured ink lives on a card in this palette; the page is a
            ground, not a surface to write on. */}
        {/* data-app-header is a HANDLE, not a style hook: a tab with its own
            sticky strip has to land under this bar, and this bar's height
            moves with the safe area, the type scale and whatever the HUD is
            showing. Measuring it beats copying it. See OrgoMapTrack in
            tabs/pathway/PathwayTab.tsx, which publishes --path-rail-top. */}
        <header data-app-header className="pt-safe sticky top-0 z-10 flex items-center justify-between gap-1 border-b border-bb-border bg-bb-card px-1.5 pb-2 sm:gap-3 sm:px-4 md:px-6">
          {/* TOOLS ON THE LEFT, SCORES ON THE RIGHT. The blind critic's finding
              on the P3 round was that the header's left half held chrome at the
              same size and weight as the readouts, so the row had seven equal
              chips and no primacy. The split survives; what changed is that the
              left half is now worth its space. A tool is an OBJECT you pick up,
              so it carries an outline per sticker rule 3; the readouts opposite
              are flat because they are readings, not controls. Two different
              kinds of thing, drawn as two different kinds of thing. */}
          {/* SIX 44px CONTROLS DO NOT FIT IN 390px, and the S3 capture proved
              it: the tool rail ran to x=152 while the HUD started at x=140, so
              the search button was painted under the diamond pill. Twelve
              pixels of overlap, and shrinking six controls to close it would
              break the 44pt hit target mobile-ui states as a hard floor.

              That capture is what the row is still budgeted against, and the
              budget is met now with room rather than by hiding a label. The
              phone row is FOUR controls: the course chip, one tool control and
              two readouts, with charge as a third readout costing a mark and a
              number rather than a pill and a meter. Language is not in the row
              at all (owner, 2026-10-17): it is a setting chosen once, and its
              full row under SETTINGS on the Me tab opens the language sheet.

              `shrink-0` on the tool control and on the HUD is the structural
              half: a flex row whose children may shrink below their content is
              a row that overlaps, and this one has to be unable to. */}
          <div className="flex min-w-0 items-center gap-1.5">
            {/* A label, not a heading: each page draws its own h1, and two h1s on
                one screen (this plus the page title) broke heading navigation.
                The ONE exception is the Path, which draws no title of its own
                (A2 round 4: the audit found no h1 on the home screen), so there
                this label is the page's h1. Challenges and Shop render inside
                the Path screen with no h1 either (the embedded shop hides its
                own header), so the label is their h1 too and reads their name. */}
            {activeTab === "pathway" ? (
              <h1 className="bb-h1 hidden truncate pr-1 text-bb-foreground lg:block">{label}</h1>
            ) : (
              <p data-header-label className="bb-h1 hidden truncate pr-1 text-bb-foreground lg:block">{label}</p>
            )}
            {/* A deck page draws Cards > deck name here on a wide screen (tabs/cards/DeckCrumbs.tsx). */}
            <div data-header-crumbs className="min-w-0 empty:hidden" />
            {/* THE COURSE, NOT THE APP'S NAME. See CourseChip.tsx. The page
                label beside it moved from `md` to `lg` because the two say
                overlapping things at a glance and the course is the one a
                student cannot work out from the lit tab underneath. */}
            <CourseChip />
          </div>
          {/* THE READOUTS, THEN THE BURGER, at the right end (owner, 1 Dec: "a
              burger icon on the top right"). The burger is the row's last
              control and `shrink-0`, so at 360 the readouts give way first;
              their popups anchor to their own marks (Hud.tsx), not the row. */}
          <div data-header-end className="flex shrink-0 items-center gap-0.5 sm:gap-2">
            {/* The Feed is a calm screen: no score counters over it. */}
            {activeTab === "feed" ? null : <Hud />}
            <MenuButton open={menuOpen} onOpen={() => setMenuOpen(true)} buttonRef={burger} />
          </div>
        </header>

        <main ref={main} className="min-h-0 flex-1" data-bar-slide={direction ?? undefined}>
          {children ?? (
            <Suspense fallback={<TabSkeleton label={label} variant={skeletonVariantFor(route)} />}>
              {/* Renders nothing. It cannot mount until this boundary has
                  resolved, which is the honest definition of "the page behind
                  the loader is in position". See app/Loader.tsx. */}
              <BootReady />
              <Outlet route={route} onImmersiveChange={onImmersiveChange} />
            </Suspense>
          )}
        </main>
      </div>
      {/* The chest offer and the C1 opening, over everything (chest/ChestHost.tsx). */}
      <ChestHost route={route} />
      {/* What is true today and the gift for opening the app, once the page is idle (welcome/WelcomeHost.tsx). */}
      <WelcomeHost calm={route.kind === "tab" && route.rest.length === 0 && (route.tab === "pathway" || route.tab === "me")} reducedMotion={reducedMotion} />
      {/* The Pro sheet, after the chest, never over it (upsell/UpsellHost.tsx). */}
      <UpsellHost />
      {/* "How did you hear about us?", once, on the path after the first cleared lesson (onboarding/HearHost.tsx). */}
      <HearHost onPath={route.kind === "tab" && route.tab === "pathway" && route.rest.length === 0} />
      {/* "Want a 1-minute tour?" once for a new student, and the tour itself (tour/TourHost.tsx). */}
      <TourHost onPath={route.kind === "tab" && route.tab === "pathway" && route.rest.length === 0} reducedMotion={reducedMotion} />

      {/* The side menu, and the sheets its rows open (app/ui/SideMenu.tsx). */}
      <SideMenu
        open={menuOpen}
        route={route}
        staff={isStaffRole(role)}
        reducedMotion={reducedMotion}
        rail={rail}
        returnFocusTo={burger}
        onClose={closeMenu}
        onSearch={openReagents}
        onTool={setTool}
      />
      <ToolSheet tool={tool} onClose={() => setTool(null)} />
      {/* Staff see the app as a student does, with a slide-out admin panel on the right edge (admin/AdminPanel.tsx).
          The role is the server's profiles.role, the same one is_staff() reads. */}
      {isStaffRole(role) ? (
        <Suspense fallback={null}>
          <AdminPanel route={route} />
        </Suspense>
      ) : null}
      {/* Pull down from the top of a page to search reagents, touch only (app/ui/PullToSearch.tsx). */}
      <PullToSearch enabled={!immersive && !menuOpen && !reagents && tool === null} reducedMotion={reducedMotion} onOpen={openReagents} />
      {reagents ? (
        <Suspense fallback={null}>
          <ReagentSheet reducedMotion={reducedMotion} onClose={() => setReagents(false)} />
        </Suspense>
      ) : null}

    </div>
  );
}
