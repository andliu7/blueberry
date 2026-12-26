/**
 * The route table. One place that knows what a URL hash means.
 *
 * Hash routing, not path routing, for the reason docs/INHERITED-DECISIONS.md D5
 * records: a static host serves files and rewrites nothing, so "/pathway" 404s
 * on refresh while "#/pathway" never leaves index.html. The sibling repo made
 * the same call for the same reason.
 *
 * Routes are data here and nowhere else. A tab component never reads
 * window.location; it receives what it needs as props from the shell.
 *
 * FIVE TABS, NOT EIGHT AND NOT FOUR. Owner amendment of 2026-08-28, recorded
 * in CLAUDE.md and in docs/OPEN-QUESTIONS.md §4:
 *
 *   "Four tabs: Path, Train, Cards, Me. The periodic table and the reaction
 *   search are not destinations, they are tools a student reaches for mid
 *   problem, so they live in the header and are reachable from every tab and
 *   from inside a lesson. Courses collapses while there is one course.
 *   Leaderboards, chat and tutor messages go behind a flag until their servers
 *   exist. Nothing is deleted and no link 404s."
 *
 * AMENDED 2026-09-01 at the calibration gate, and the amendment is deliberate
 * rather than a slide: the bar is FIVE. Path, Train, Cards, Feed, Me, in that
 * order. CLAUDE.md's tab section carries the supersession in the owner's own
 * words, docs/DESIGN-GOALS.md ("Header and tabs") makes the five-tab goal
 * images binding on the count, and every committed unit image in
 * docs/reference/design-goals/units/ draws exactly those five in exactly that
 * order. Five is mobile-ui's HARD limit, so this bar now sits on the ceiling
 * and no sixth ever joins without one leaving; owner direction of 2026-09-02
 * is that the one leaving is eventually Train, once its surfaces have a named
 * home, which is a later round's brief and not this one's.
 *
 * Feed's server-backed sections render an honest not-open state until their
 * servers exist, per the flagged-surface rule; its daily quests are derived
 * from the LOCAL journal, so they ship live. That is why Feed is `nav` and not
 * `flagged`: the tab has real content today, and only one section of it waits.
 *
 * So a tab id has a PLACEMENT, and the placement is what the shell reads:
 *
 *   nav        the five in the bar. mobile-ui: five is the hard limit, and
 *              tabs are DESTINATIONS
 *   tool       reachable from the header on every screen, and still a route of
 *              its own so a deep link and a browser back button both work
 *   collapsed  reachable, not in the bar, because one course does not need a
 *              browsing surface. #/courses still resolves and still lists all
 *              six, five of them greyed with an honest coming treatment
 *   flagged    built, off by default, still routable. See app/flags.ts
 *
 * Every id in TabId still parses, which is the half of this that is not a
 * design decision: a link a student already has in their history must land on
 * a page, and a tab we stopped showing is not a reason to serve a 404.
 */

export type TabId =
  // the five
  | "pathway"
  | "trainer"
  | "cards"
  | "feed"
  | "me"
  // header tools
  | "periodic"
  | "search"
  | "focus"
  | "spectra"
  // collapsed
  | "courses"
  // behind a flag
  | "leaderboards"
  | "chat"
  | "messages";

/**
 * `menu` (owner, 1 Dec: "make the tabs be a side dashboard that they can
 * open"): a destination that left the bar for the side menu behind the
 * header's burger (app/ui/SideMenu.tsx). Me is the one tab with it.
 */
export type TabPlacement = "nav" | "menu" | "tool" | "collapsed" | "flagged";

export interface TabDefinition {
  readonly id: TabId;
  readonly label: string;
  /** Short label for the narrow bottom bar. */
  readonly short: string;
  /** Which phase ships the data behind it. Rendered honestly on stub tabs. */
  readonly dataPhase: 5 | 6 | 7 | 8;
  readonly placement: TabPlacement;
  /**
   * For a tab that is not in the bar, which bar item it lives under.
   *
   * This exists so the bar is never blank. A student on #/courses or #/chat is
   * somewhere real, and a bar with nothing lit reads as a broken state rather
   * than as a considered one. The mapping is where the surface is REACHED from,
   * not where it is filed: Courses hangs off the pathway because the pathway is
   * the course, and everything else off Me because Me is the screen that lists
   * it.
   *
   * A nav tab is its own parent, which is the degenerate case and saves the
   * shell a null check.
   */
  readonly parent: TabId;
}

/**
 * Every tab id, with its placement. NAV_TABS below is the slice the bar draws
 * and its order is the bar's order.
 */
export const ALL_TABS: readonly TabDefinition[] = Object.freeze([
  { id: "pathway", label: "Path", short: "Path", dataPhase: 6, placement: "nav", parent: "pathway" },
  { id: "cards", label: "Cards", short: "Cards", dataPhase: 5, placement: "nav", parent: "cards" },
  // THE CENTRE TAB (gauntlet 1 Dec; owner, 30 Nov: "making a center tab come up
  // (of 5 total tabs) and be a focus/sandbox setting"). The study timer and the
  // Sandbox. It took Train's slot, as the owner's 2026-09-02 direction named:
  // Train lives on as a Path section (#/app/pathway/train) and every old
  // "#/app/trainer?reaction=" link still resolves, under Path.
  { id: "focus", label: "Focus", short: "Focus", dataPhase: 5, placement: "nav", parent: "focus" },
  // Between Cards and Me, which is the order every committed unit image draws
  // and the order the calibration gate named. FeedTab.tsx asked for exactly
  // this row, as FEED_TAB_REQUEST, rather than describing it in a report.
  { id: "feed", label: "Feed", short: "Feed", dataPhase: 5, placement: "nav", parent: "feed" },
  // Me left the bar for the side menu on 2 Dec (owner, 1 Dec: "replace the
  // bottom right corner button with the sandbox"). Still a tab route, and still
  // the parent the off-bar surfaces hang off; the side menu marks it.
  { id: "me", label: "Me", short: "Me", dataPhase: 5, placement: "menu", parent: "me" },
  { id: "periodic", label: "Periodic table", short: "Table", dataPhase: 5, placement: "tool", parent: "me" },
  { id: "search", label: "Reaction search", short: "Search", dataPhase: 5, placement: "tool", parent: "me" },
  // NMR and IR reference (owner, 29 Oct). Hidden in challenges and tests: app/ui/toolAccess.tsx.
  { id: "spectra", label: "NMR and IR", short: "NMR", dataPhase: 5, placement: "tool", parent: "me" },
  { id: "trainer", label: "Train", short: "Train", dataPhase: 5, placement: "collapsed", parent: "pathway" },
  { id: "courses", label: "Courses", short: "Courses", dataPhase: 5, placement: "collapsed", parent: "pathway" },
  { id: "leaderboards", label: "Leaderboards", short: "Boards", dataPhase: 6, placement: "flagged", parent: "me" },
  { id: "chat", label: "Ask Blueberry", short: "Chat", dataPhase: 7, placement: "flagged", parent: "me" },
  { id: "messages", label: "Messages", short: "Texts", dataPhase: 8, placement: "flagged", parent: "me" },
]);

/**
 * The tab routes that are bar items: Path, Cards, Focus, Feed. The bar itself
 * is BAR_ITEMS below, which adds the Sandbox (a page route, not a tab id).
 */
export const NAV_TABS: readonly TabDefinition[] = Object.freeze(
  ALL_TABS.filter((tab) => tab.placement === "nav"),
);

/**
 * The header tools, in the order they sit in the header.
 *
 * A tool is a thing a student reaches for WITHOUT leaving what they are doing,
 * which is why these are also rendered as a sheet over the current screen. The
 * route is the deep link and the accessible fallback, not the normal way in.
 */
export const TOOL_TABS: readonly TabDefinition[] = Object.freeze(
  ALL_TABS.filter((tab) => tab.placement === "tool"),
);

/** Tabs held behind app/flags.ts. Routable always, linked only when the flag is on. */
export const FLAGGED_TABS: readonly TabDefinition[] = Object.freeze(
  ALL_TABS.filter((tab) => tab.placement === "flagged"),
);

/** "focus" stays a ToolId so ToolSheet can still host it; since 1 Dec it is a tab, not a tools-menu row. */
export type ToolId = "periodic" | "search" | "focus" | "spectra";

/** The sandbox's three modes: build and inspect one molecule, react two, or push a mechanism's arrows. */
export type SandboxMode = "molecule" | "react" | "mechanism" | "sketch" | "web" | "scan";
const SANDBOX_MODES: ReadonlySet<string> = new Set<SandboxMode>(["molecule", "react", "mechanism", "sketch", "web", "scan"]);

export type Route =
  | { readonly kind: "tab"; readonly tab: TabId; readonly rest: readonly string[] }
  | { readonly kind: "onboarding"; readonly step: string }
  /**
   * One pathway node played as a lesson beat: "#/lesson/u3-directing". Its own
   * route rather than a tab because a beat is a full screen task with an exit,
   * the same shape onboarding has, and because the tab bar would offer an
   * escape hatch mid question.
   */
  | { readonly kind: "lesson"; readonly node: string }
  /**
   * The glossary: "#/app/glossary", or "#/app/glossary/name-acetophenone" to
   * open on one entry. A full screen page of its own rather than a tab, so the
   * five-tab bar stays five (owner items 14 and 27).
   */
  | { readonly kind: "glossary"; readonly entry: string | null }
  /** Naming and acid-base reference: "#/app/naming". */
  | { readonly kind: "naming" }
  /** "Draw it from the name" practice: "#/app/naming/draw", or "#/app/naming/draw/<item id>" to open on one name. */
  | { readonly kind: "nameDraw"; readonly item: string | null }
  /**
   * The shop on its own, with no shell around it. parseHash no longer returns
   * this: since 2026-11-09 "#/app/shop" resolves to the Path tab's shop
   * section, so the rail and the bar stay on screen. The kind is kept so
   * App.tsx's branch still compiles until its owner removes it.
   */
  | { readonly kind: "shop" }
  /** The saved mistakes and their practice run: "#/app/mistakes" (mistakes/MistakesPage.tsx). */
  | { readonly kind: "mistakes" }
  /**
   * The sandbox (gauntlet 30 Nov): "#/app/sandbox" opens molecule mode,
   * "#/app/sandbox/molecule/menthol" one molecule, "#/app/sandbox/react" and
   * "#/app/sandbox/react/<id>" reaction mode, "#/app/sandbox/mechanism" and
   * "#/app/sandbox/mechanism/<id>" the arrow-pushing trainer (17 Dec 2026,
   * sandbox-reaction-trainer.md section 4.1). A full screen page like the
   * glossary, so the five-tab bar stays five; the owner's 15 Nov plan is for it
   * to take Train's place in the bar, which is a later, owner-approved swap.
   */
  | { readonly kind: "sandbox"; readonly mode: SandboxMode; readonly id: string | null }
  /**
   * Development surfaces. Deliberately NOT in ALL_TABS, so nothing renders a
   * link to them. Reached by typing the hash, which is the right amount of
   * friction for a page whose audience is a critic and an author.
   */
  | { readonly kind: "gallery"; readonly name: string }
  /**
   * The staff lesson viewer: "#/app/admin", or "#/app/admin/u1-allylic" to open
   * on one lesson. Not in ALL_TABS; the only link to it is the staff-only row
   * on Me. A non-staff visitor who types the hash is sent to the path (App.tsx).
   */
  | { readonly kind: "admin"; readonly node: string | null }
  /**
   * Classrooms (owner, 25 Dec 2026): "#/app/classes" lists yours, "/new" makes
   * one, "/<id>" is one class. Joining has no page of its own: it is a sheet
   * over the Feed, opened by "#/app/feed?join=CODE" (classes/model.ts).
   */
  | { readonly kind: "classes"; readonly view: "list" | "new" | "class"; readonly classId: string | null }
  /**
   * The paywall test preview: "#/app/pro/offer". It renders only on a dev
   * server on this machine (app/previewGate.ts). Everywhere else the route
   * still resolves and App.tsx sends it to the path.
   */
  | { readonly kind: "pro"; readonly step: string };

const TAB_IDS = new Set<string>(ALL_TABS.map((tab) => tab.id));

/** "#/courses/orgo_2/aromaticity" gives tab courses, rest [orgo_2, aromaticity]. */
/**
 * The segment the whole game sits under inside the site: "#/app/pathway", not
 * "#/pathway".
 *
 * The site and the game each own a hash router, and before this they both read
 * the same string. Sharing it would have worked right up until the site grew a
 * route whose name matched a tab, and then one would have shadowed the other
 * silently, which is the kind of bug that surfaces months later in somebody
 * else's session. A prefix makes the split explicit and costs one hop here.
 *
 * It is stripped on the way in and added on the way out, so nothing else in the
 * game knows about it: every `hrefFor*` below still reads as the route it names.
 */
const BASE = "app";

/** The site's address for the game, for anything outside it that wants to link in. */
export const GAME_HREF = `#/${BASE}`;

export function parseHash(hash: string): Route {
  const parts = hash
    .replace(/^#\/?/, "")
    .split("?")[0]!
    .split("/")
    .filter((part) => part.length > 0)
    .map(decodeURIComponent);

  // Drop the mount prefix, so everything below matches the routes it always did.
  if (parts[0] === BASE) parts.shift();

  const head = parts[0];
  if (head === "start") return { kind: "onboarding", step: parts[1] ?? "welcome" };
  // A lesson with no node is not a lesson, so it falls through to the trainer
  // rather than rendering an empty runner.
  if (head === "lesson" && parts[1] !== undefined) return { kind: "lesson", node: parts[1] };
  // "#/review" is the hash the Charge sheet has been handing out since Phase 5
  // and it is in students' history. The deck became the Cards tab; the old link
  // lands on it rather than on a 404.
  if (head === "review") return { kind: "tab", tab: "cards", rest: [] };
  if (head === "gallery") return { kind: "gallery", name: parts[1] ?? "berry" };
  if (head === "glossary") return { kind: "glossary", entry: parts[1] ?? null };
  if (head === "naming" && parts[1] === "draw") return { kind: "nameDraw", item: parts[2] ?? null };
  if (head === "naming") return { kind: "naming" };
  // "#/app/shop" is the diamond counter's link and is in students' history.
  // It lands on the shop inside the shell, so the rail's Shop item is lit
  // (owner, 2026-11-09: Shop is a rail item like any other).
  if (head === "shop") return { kind: "tab", tab: "pathway", rest: ["shop"] };
  if (head === "mistakes") return { kind: "mistakes" };
  if (head === "sandbox") {
    const named = parts[1] !== undefined && SANDBOX_MODES.has(parts[1]);
    const mode: SandboxMode = named ? (parts[1] as SandboxMode) : "molecule";
    return { kind: "sandbox", mode, id: named ? (parts[2] ?? null) : null };
  }
  if (head === "admin") return { kind: "admin", node: parts[1] ?? null };
  if (head === "classes") {
    const id = parts[1];
    if (id === undefined) return { kind: "classes", view: "list", classId: null };
    return id === "new" ? { kind: "classes", view: "new", classId: null } : { kind: "classes", view: "class", classId: id };
  }
  if (head === "pro") return { kind: "pro", step: parts[1] ?? "offer" };
  if (head !== undefined && TAB_IDS.has(head)) {
    return { kind: "tab", tab: head as TabId, rest: parts.slice(1) };
  }
  return { kind: "tab", tab: "pathway", rest: [] };
}

/**
 * A query parameter carried INSIDE the hash, as in "#/trainer?reaction=seq-eas".
 *
 * WHY THE HASH AND NOT location.search. A deep link written as
 * "?reaction=seq-eas#/trainer" changes location.search, and changing the search
 * string is a DOCUMENT NAVIGATION: the page reloads, every module re-evaluates,
 * and the front-door loader replays. Measured on the pathway: one mainFrame
 * navigation, a sentinel set before the press gone afterwards, and roughly two
 * seconds of "FINDING YOUR PLACE" where the mechanism should be. Every "?hunt="
 * and "?sequence=" node on the map did this, which is every mechanism in the
 * product.
 *
 * Putting the parameter after the hash makes the same link a hash change, which
 * is what this app's router already listens for. parseHash has always done
 * `.split("?")[0]`, so a query inside the hash was already tolerated by the
 * route parser; nothing had used it.
 *
 * Reads the hash first and falls back to the real search string, so links a
 * student already has in their history keep working. That fallback is the whole
 * reason this is a function rather than an inline URLSearchParams call.
 */
export function hashParam(name: string): string | null {
  if (typeof window === "undefined") return null;
  const hash = window.location.hash;
  const q = hash.indexOf("?");
  if (q !== -1) {
    const found = new URLSearchParams(hash.slice(q + 1)).get(name);
    if (found !== null) return found;
  }
  return new URLSearchParams(window.location.search).get(name);
}

export function hrefForTab(tab: TabId, ...rest: readonly string[]): string {
  return `#/${BASE}/${[tab, ...rest].map(encodeURIComponent).join("/")}`;
}

export function hrefForLesson(node: string): string {
  return `#/${BASE}/lesson/${encodeURIComponent(node)}`;
}

/** The Path params hrefForPathNode writes: the lesson whose sheet opens, and "1" to open its player too. */
export const PATH_NODE_PARAM = "node";
export const PATH_WATCH_PARAM = "watch";

/**
 * The Path, opened on a lesson's unit with that lesson's sheet open; `watch` also opens its reaction to play.
 * A lesson id starts with its unit's id ("u9-aldol"), which pathReactionPlays.test.ts checks for every lesson. An id
 * the Path does not have opens the unit, or the usual page, with no sheet.
 */
export function hrefForPathNode(node: string, opts: { readonly watch?: boolean } = {}): string {
  const unit = node.split("-")[0]!;
  return `${hrefForTab("pathway")}?unit=${encodeURIComponent(unit)}&${PATH_NODE_PARAM}=${encodeURIComponent(node)}${opts.watch === true ? `&${PATH_WATCH_PARAM}=1` : ""}`;
}

/**
 * The same lesson, played as its CHALLENGE run (beats/template.ts says what
 * makes it harder). A flag inside the hash rather than a route of its own,
 * because it is the same screen on the same node: parseHash already drops
 * everything after "?", so the lesson route matches unchanged and App.tsx
 * reads the flag with hashParam.
 */
export const CHALLENGE_PARAM = "challenge";

export function hrefForChallenge(node: string): string {
  return `${hrefForLesson(node)}?${CHALLENGE_PARAM}=1`;
}

/** The review deck. The Charge sheet's free way out points here. */
export function hrefForReview(): string {
  return hrefForTab("cards");
}

export function hrefForOnboarding(step: string): string {
  return `#/${BASE}/start/${encodeURIComponent(step)}`;
}

/** The glossary, optionally opened on one entry (an id from glossary/glossaryModel.ts). */
export function hrefForGlossary(entry?: string): string {
  return entry === undefined ? `#/${BASE}/glossary` : `#/${BASE}/glossary/${encodeURIComponent(entry)}`;
}

/** Saved mistakes and their practice run. */
export function hrefForMistakes(): string {
  return `#/${BASE}/mistakes`;
}

/**
 * A unit's reaction drill inside Cards (gauntlet 1 Dec 2026, piece F):
 * #/app/cards/drill/<unit>. A sub-path of the Cards tab, so the Cards tab
 * lights; CardsTab.tsx renders it lazily.
 */
export function hrefForDrill(unit: string): string {
  return hrefForTab("cards", "drill", unit);
}

/** The drill unit a Cards tab route names (route.rest after the tab), or null. */
export function parseDrillRoute(rest: readonly string[]): string | null {
  return rest[0] === "drill" && rest[1] !== undefined && /^u\d+$/.test(rest[1]) ? rest[1] : null;
}

/**
 * The reaction types in Cards (gauntlet 3 Dec 2026, wheel PLAN piece D):
 *   #/app/cards/wheel                         the group picker
 *   #/app/cards/wheel/<group>                 one group's view (the wheel, or a later non-wheel view)
 *   #/app/cards/wheel/<group>/<reactionId>    the wheel opened with one path lit, so a path is linkable
 * A Cards sub-path, so the Cards tab lights; CardsTab.tsx renders it lazily.
 */
export function hrefForWheel(group?: string | null, reactionId?: string | null): string {
  if (group === undefined || group === null || group === "") return hrefForTab("cards", "wheel");
  if (reactionId === undefined || reactionId === null || reactionId === "") return hrefForTab("cards", "wheel", group);
  return hrefForTab("cards", "wheel", group, reactionId);
}

export interface WheelRoute {
  /** null = the picker. */
  readonly group: string | null;
  /** null = nothing lit. */
  readonly reactionId: string | null;
}

const WHEEL_SEGMENT = /^[a-z0-9][a-z0-9-]*$/;

/**
 * The reaction-type route a Cards tab route names (route.rest after the tab), or
 * null when it is not one. A malformed segment drops to the level above it (a bad
 * group to the picker, a bad reaction id to the group); ids the data does not have
 * are resolved by the screens, which fall back the same way.
 */
export function parseWheelRoute(rest: readonly string[]): WheelRoute | null {
  if (rest[0] !== "wheel") return null;
  const group = rest[1] !== undefined && WHEEL_SEGMENT.test(rest[1]) ? rest[1] : null;
  const reactionId = group !== null && rest[2] !== undefined && WHEEL_SEGMENT.test(rest[2]) ? rest[2] : null;
  return { group, reactionId };
}

/**
 * The practice ladder's revisit (gauntlet 1 Dec 2026, piece H): #/app/cards/revisit
 * for every due skill, #/app/cards/revisit/<node> for one. A Cards sub-path, so
 * the Cards tab lights; CardsTab.tsx renders it lazily.
 */
export function hrefForRevisit(skill?: string): string {
  return skill === undefined ? hrefForTab("cards", "revisit") : hrefForTab("cards", "revisit", skill);
}

/** The revisit a Cards tab route names: null when it is not one, "" for every due skill, else the node id. */
export function parseRevisitRoute(rest: readonly string[]): string | null {
  if (rest[0] !== "revisit") return null;
  return rest[1] ?? "";
}

/** The sandbox: molecule mode by default, optionally opened on one molecule or reaction id. */
export function hrefForSandbox(mode: SandboxMode = "molecule", id?: string | null): string {
  const tail = id === undefined || id === null ? "" : `/${encodeURIComponent(id)}`;
  if (mode === "molecule" && tail === "") return `#/${BASE}/sandbox`;
  return `#/${BASE}/sandbox/${mode}${tail}`;
}

/** DESIGN.md's name for hrefForSandbox, so either spelling a builder reaches for works. */
export const sandboxHash = hrefForSandbox;

/** The Naming and acid-base reference. */
export function hrefForNaming(): string {
  return `#/${BASE}/naming`;
}

/** "Draw it from the name" practice, optionally opening on one item. */
export function hrefForNameDraw(item?: string): string {
  return item === undefined ? `#/${BASE}/naming/draw` : `#/${BASE}/naming/draw/${encodeURIComponent(item)}`;
}

/** The shop, reached from the diamond counter. Resolves to the Path tab's shop section. */
export function hrefForShop(): string {
  return `#/${BASE}/shop`;
}

/** Your classes, the make-a-class form ("new"), or one class by its id. */
export function hrefForClasses(id?: string): string {
  return id === undefined ? `#/${BASE}/classes` : `#/${BASE}/classes/${encodeURIComponent(id)}`;
}

/** The class code an invite link carries, inside the hash for the reason hashParam gives. */
export const JOIN_PARAM = "join";

/** The Feed with the join sheet open and this code typed in. */
export function hrefForJoin(code: string): string {
  return `${hrefForTab("feed")}?${JOIN_PARAM}=${encodeURIComponent(code)}`;
}

/** One step of the paywall test preview (offer, plans, checkout, done, cancelled). */
export function hrefForPro(step: string): string {
  return `#/${BASE}/pro/${encodeURIComponent(step)}`;
}

/** The staff lesson viewer, optionally opened on one lesson node. */
export function hrefForAdmin(node?: string): string {
  return node === undefined ? `#/${BASE}/admin` : `#/${BASE}/admin/${encodeURIComponent(node)}`;
}

/**
 * Me > Settings, opened from the admin sidebar. The flag rides inside the hash
 * (see hashParam) and turns the settings back key into "Back to admin", so the
 * round trip admin -> settings -> admin is one tap each way (owner, 3 Nov).
 */
export const FROM_ADMIN_PARAM = "from";

export function hrefForSettingsFromAdmin(): string {
  return `${hrefForTab("me", "settings")}?${FROM_ADMIN_PARAM}=admin`;
}

/** True when the current hash carries the flag hrefForSettingsFromAdmin sets. */
export function cameFromAdmin(): boolean {
  return hashParam(FROM_ADMIN_PARAM) === "admin";
}

/** A development gallery, "#/app/gallery/berry" for the mascot (mascot/BerryGallery.tsx). */
export function hrefForGallery(name = "berry"): string {
  return `#/${BASE}/gallery/${encodeURIComponent(name)}`;
}

/* ------------------------------------------------------------- the bar -- */

/**
 * THE BOTTOM BAR, 2 Dec (owner, 1 Dec: "replace the bottom right corner
 * button with the sandbox rather than focus"). Five items, five is the
 * ceiling: Path, Cards, Focus (the raised centre circle), Feed, Sandbox. Me
 * and every other destination live in the side menu (app/ui/SideMenu.tsx).
 *
 * The Sandbox is not a TabId: "#/app/sandbox" has been its own route kind
 * since 30 Nov and every link to it in a student's history keeps parsing the
 * same way. The bar names it by href, and the shell draws it inside the bar's
 * frame (App.tsx wraps the sandbox page in <Shell>).
 */
export type BarItemId = "pathway" | "cards" | "focus" | "feed" | "sandbox";

export interface BarItem {
  readonly id: BarItemId;
  readonly label: string;
  /** Short label for the phone bar. */
  readonly short: string;
  readonly href: string;
}

export const BAR_ITEMS: readonly BarItem[] = Object.freeze([
  ...NAV_TABS.map((tab) => ({ id: tab.id as BarItemId, label: tab.label, short: tab.short, href: hrefForTab(tab.id) })),
  { id: "sandbox" as const, label: "Sandbox", short: "Sandbox", href: hrefForSandbox() },
]);

/**
 * The bar item a route lights, or null when the route lives in the side menu
 * (Me, Settings, the tools) and nothing in the bar stands for it.
 * "#/app/focus/sandbox" is gauntlet 3's in-Focus sandbox link; it now means
 * the Sandbox tab (Shell redirects it), so it lights Sandbox.
 */
export function barItemOf(route: Route): BarItemId | null {
  if (route.kind === "sandbox") return "sandbox";
  // Classes are reached from the Feed, so the Feed stays lit.
  if (route.kind === "classes") return "feed";
  if (route.kind !== "tab") return null;
  if (route.tab === "focus" && route.rest[0] === "sandbox") return "sandbox";
  const parent = tabDefinition(route.tab).parent;
  return BAR_ITEMS.some((item) => item.id === parent) ? (parent as BarItemId) : null;
}

/**
 * Which way the page slides when the bar item changes (owner, 1 Dec: "the
 * timer to sandbox should be a sliding animation"). Only between Focus and
 * Sandbox, and the direction follows the bar's order: moving right along the
 * bar brings the new page in from the right. Null means no slide.
 */
export type SlideDirection = "from-right" | "from-left";
const SLIDING: ReadonlySet<BarItemId> = new Set(["focus", "sandbox"]);
export function barSlideDirection(from: BarItemId | null, to: BarItemId | null): SlideDirection | null {
  if (from === null || to === null || from === to) return null;
  if (!SLIDING.has(from) || !SLIDING.has(to)) return null;
  const order = BAR_ITEMS.map((item) => item.id);
  return order.indexOf(to) > order.indexOf(from) ? "from-right" : "from-left";
}

export function tabDefinition(id: TabId): TabDefinition {
  const found = ALL_TABS.find((tab) => tab.id === id);
  if (found === undefined) throw new Error(`no tab ${id}`);
  return found;
}
