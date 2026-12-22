import { lazy, Suspense, useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  ArrowUpRight,
  BookOpen,
  ChevronDown,
  LayoutGrid,
  Layers,
  LogIn,
  Palette,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { type DashboardView } from "@/components/ui/dashboard-nav";
import { CourseTree } from "@/components/ui/course-tree";
import { SearchResults } from "@/components/ui/deck-search";
import { SubscriptionPlans } from "@/components/ui/subscription-plans";
import {
  LinkRow,
  RING,
  Segmented,
  SettingsGroup,
  SettingsRow,
  SmallSwitch,
} from "@/components/ui/settings-pane";
import { LOOKS, useLook, useReduceMotionSwitch, useUsageStatsSwitch } from "@/lib/sitePrefs";
import { VerifyChecklist } from "@/components/ui/verify-checklist";
import { AvatarPicker } from "@/components/ui/avatar-picker";
import { BlueberryMark } from "@/components/ui/blueberry-mark";
import { HoldToConfirm } from "@/components/ui/hold-to-confirm";
import { useProfile } from "@/lib/profile";
import { useSession } from "@/lib/useSession";
import { LESSON_TOPICS } from "@/data/lessonTopics";
import { deckCount, deckHref, type Deck } from "@/data/types";
import { searchDecks } from "@/lib/searchDecks";
import { reviewedCount } from "@/lib/progress";
import { useDecks } from "@/lib/useDecks";
import { useGoogleAuth } from "@/lib/useGoogleAuth";
import { cn } from "@/lib/utils";
import { OfficeHoursEditor } from "@/components/OfficeHoursEditor";

// React.lazy + Suspense: the tutoring panels' code downloads only when one of
// these views opens, so the dashboard (and every other page) never carries it.
const TutorAdminPanel = lazy(() => import("@/components/tutoring/TutorAdminPanel"));
const TutorDesk = lazy(() => import("@/components/tutoring/TutorDesk"));
// Account settings (owner, 17 Dec 2026): shared with the game's #/app/me/account.
const AccountSettings = lazy(() => import("@/components/account/AccountSettings"));
const panelFallback = <p className="text-sm text-[var(--site-quiet)]">Loading.</p>;

/**
 * The dashboard's panels: what `#/d` and each `#/d/<view>` page shows (see
 * `DashboardPage`). The Notifications page was taken off the site on
 * 2026-11-15 (owner: "remove notifications from the website"); `useUpdates`
 * stays for the deck-update feed it read.
 *
 * Until 2026-10-07 this file also held the dashboard as a drawer laid over the
 * home page, Study Decks and the folder pages, with the "Dashboard" button in
 * their headers that opened it. The site header now carries the five
 * destinations on every page (SITE-REPLAN.md phase 3), so the drawer and its
 * button went; the panels below are unchanged.
 *
 * The sections that are not built yet say so. A greyed row marked "soon" is a
 * promise; a row that opens onto a convincing empty page is a bug report
 * waiting to happen.
 */

export type { DashboardView };

/** Decks added recently enough to be worth announcing, newest first. */
export function useUpdates() {
  const { decks, published } = useDecks();
  return useMemo(() => {
    const fromBuiltins = decks
      .filter((d) => d.added)
      .map((d) => ({ id: `built:${d.id}`, deck: d, at: d.added!, note: "Deck added" }));
    // Publishing appends to the sheet, so its own row order reversed is newest
    // first. Republishing overwrites the original row rather than adding one, so
    // a corrected re-upload keeps its old place instead of jumping the queue.
    const fromUploads = [...published]
      .reverse()
      .map((d) => ({ id: `pub:${d.id}`, deck: d as Deck, at: "", note: "Published from a text file" }));
    return [...fromBuiltins.sort((a, b) => (a.at < b.at ? 1 : -1)), ...fromUploads];
  }, [decks, published]);
}

// The seen-updates rule lives in lib/siteUpdates.ts, where it can be tested
// without a DOM. Re-exported so older imports of this file keep working.
export { SEEN_KEY, loadSeen } from "@/lib/siteUpdates";

/* ── the panels ─────────────────────────────────────────────────────────── */

/**
 * Each pane's title and one line, drawn by `DashboardPage` above the pane (owner,
 * 19 Nov, the settings-panel look). The lines are the ones that used to open each
 * panel, moved up, not rewritten. Profile and the staff tools carry their own tops.
 */
export function paneHeading(view: DashboardView): { title?: string; lead?: React.ReactNode } {
  switch (view) {
    case "home":
      return {
        title: "Overview",
        lead: (
          <>
            Everything on the site, in one place. Pick a category{" "}
            {/* Nothing is on the left on a phone: the sections are the tabs above. */}
            <span className="md:hidden">above</span>
            <span className="hidden md:inline">on the left</span>, or start from where you left off.
          </>
        ),
      };
    case "settings":
      return { title: "Settings", lead: "One of these works. The rest arrive with accounts." };
    case "appearance":
      return { title: "Appearance", lead: "A subsection of Settings, and the one part of it that is real today." };
    case "categories":
      return { title: "Categories", lead: "Two ways into the same chemistry." };
    case "subscriptions":
      return {
        title: "Subscriptions",
        lead: "Two tiers above the open site, and which side of the line each feature sits on.",
      };
    case "imports":
      return { title: "Imports", lead: "Bringing your own material in." };
    case "profile":
      return { title: "Profile" };
    case "account":
      return { title: "Account settings", lead: "Your name, picture and school, and who sees which." };
    case "decks":
      return { title: "Study Decks" };
    case "lessons":
      return { title: "Lessons" };
    default:
      return {};
  }
}

export function Panel({
  view,
  decks,
  query,
  onQuery,
  searchRef,
  go,
  onClose,
}: {
  view: DashboardView;
  decks: Deck[];
  query: string;
  onQuery: (next: string) => void;
  searchRef: React.RefObject<HTMLInputElement | null>;
  go: (view: DashboardView) => void;
  onClose: () => void;
}) {
  switch (view) {
    case "home":
      return <HomePanel decks={decks} go={go} onClose={onClose} />;
    case "decks":
      return (
        <DecksPanel
          decks={decks}
          query={query}
          onQuery={onQuery}
          searchRef={searchRef}
          onClose={onClose}
        />
      );
    case "categories":
      return <CategoriesPanel decks={decks} go={go} />;
    case "settings":
      return <SettingsPanel go={go} onClose={onClose} />;
    case "appearance":
      return <AppearancePanel />;
    case "profile":
      return <ProfilePanel onClose={onClose} />;
    case "account":
      return (
        <Suspense fallback={panelFallback}>
          <div className="max-w-xl">
            <AccountSettings />
          </div>
        </Suspense>
      );
    case "hours":
      return <OfficeHoursEditor />;
    case "tutors":
      return (
        <Suspense fallback={panelFallback}>
          <TutorAdminPanel />
        </Suspense>
      );
    case "tutor":
      return (
        <Suspense fallback={panelFallback}>
          <TutorDesk />
        </Suspense>
      );
    // A real panel rather than a redirect: a redirect fired from render is the
    // bug this replaced.
    case "lessons":
      return <LessonsPanel onClose={onClose} />;
    case "subscriptions":
      return <SubscriptionPlans onNavigate={onClose} />;
    case "imports":
      return (
        <Unbuilt title="Imports">
          <p>
            Decks already import from a text file. That is the ticket at the foot of the hub, and
            it works today. What is not built is the rest: images of your own notes, and a syllabus,
            so the site knows when your exams are.
          </p>
          <p className="mt-3">
            With your exam dates, the blueberry can change its mood as an exam gets close. You get
            the nudge without going to look for it.
          </p>
        </Unbuilt>
      );
  }
}

function HomePanel({
  decks,
  go,
  onClose,
}: {
  decks: Deck[];
  go: (view: DashboardView) => void;
  onClose: () => void;
}) {
  const cards = decks.reduce((n, d) => n + deckCount(d), 0);

  // Read once per open rather than per render: every call of these touches
  // localStorage, and there is one per deck.
  const started = useMemo(
    () =>
      decks
        .map((deck) => ({ deck, reviewed: reviewedCount(deck.id), total: deckCount(deck) }))
        .filter((row) => row.reviewed > 0)
        .sort((a, b) => b.reviewed / b.total - a.reviewed / a.total)
        .slice(0, 3),
    [decks],
  );

  const reviewed = useMemo(
    () => decks.reduce((n, d) => n + reviewedCount(d.id), 0),
    [decks],
  );

  return (
    <div>
      {/* Three numbers in one strip split by hairlines; they were three boxes, which
          stacked into a column of cards on a phone. */}
      <dl className="grid grid-cols-3 divide-x divide-[var(--site-hairline)] border-y border-[var(--site-hairline)]">
        <Stat label="Decks" value={decks.length} />
        <Stat label="Cards" value={cards} />
        <Stat label="Cards you've rated" value={reviewed} />
      </dl>

      <SettingsGroup
        className="mt-8"
        title={started.length > 0 ? "Pick up where you left off" : "Start somewhere"}
      >
        {started.length > 0 ? (
          started.map(({ deck, reviewed: done, total }) => (
            <div key={deck.id} className="py-1">
            <a
              href={deckHref(deck)}
              onClick={onClose}
              className={cn(
                "-mx-2 block rounded-lg px-2 py-3 transition-colors duration-[var(--bb-dur-ui)] ease-[var(--bb-ease-ui)] hover:bg-[var(--site-nav-wash)]",
                RING,
              )}
            >
              <span className="flex items-baseline justify-between gap-3">
                <span className="min-w-0 flex-1 truncate text-sm font-semibold text-[var(--bb-deep)]">
                  {deck.short ?? deck.title}
                </span>
                <span className="shrink-0 text-xs text-[var(--site-quiet)] tabular-nums">
                  {done}/{total}
                </span>
              </span>
              {/* Green says you moved: fill only, on a quiet track. */}
              <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-[var(--bb-wash)]">
                <span
                  className="block h-full rounded-full bg-[var(--bb-progress-edge)]"
                  style={{ width: `${Math.round((done / total) * 100)}%` }}
                />
              </span>
            </a>
            </div>
          ))
        ) : (
          <p className="py-3.5 text-sm leading-6 text-[var(--site-quiet)]">
            You haven't rated any cards yet. Ratings are what let a deck show you what still needs
            work, and they stay in this browser.
          </p>
        )}
        <LinkRow
          icon={<Layers className="size-4" />}
          label="Browse every deck"
          onClick={() => {
            window.location.hash = "#/study-decks";
          }}
        />
        <LinkRow icon={<LayoutGrid className="size-4" />} label="Categories" onClick={() => go("categories")} />
        <LinkRow icon={<Palette className="size-4" />} label="Appearance" onClick={() => go("appearance")} />
      </SettingsGroup>

      {/* The column's "More info" fold, moved here when the column went flat (19 Nov). */}
      <SettingsGroup title="More info">
        <p className="py-3.5 text-sm leading-6 text-[var(--site-quiet)]">
          Blueberry is a study site for University of Maryland organic chemistry, built by a
          student who was revising for the same assessments. Progress and ratings are kept in
          this browser only.
        </p>
      </SettingsGroup>
    </div>
  );
}

function DecksPanel({
  decks,
  query,
  onQuery,
  searchRef,
  onClose,
}: {
  decks: Deck[];
  query: string;
  onQuery: (next: string) => void;
  searchRef: React.RefObject<HTMLInputElement | null>;
  onClose: () => void;
}) {
  const hits = useMemo(() => searchDecks(decks, query), [decks, query]);
  const searching = query.trim().length >= 2;

  return (
    <div>
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-slate-400 dark:text-stone-500" />
        <input
          ref={searchRef}
          type="text"
          value={query}
          onChange={(e) => onQuery(e.target.value)}
          placeholder="Search every deck, card and row…"
          aria-label="Search decks"
          className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pr-10 pl-10 text-sm text-slate-800 shadow-sm outline-none placeholder:text-slate-400 focus-visible:border-[#7992df] focus-visible:ring-2 focus-visible:ring-[#7992df]/40 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-200 dark:placeholder:text-stone-500"
        />
        {query && (
          <button
            type="button"
            onClick={() => onQuery("")}
            aria-label="Clear search"
            className="absolute top-1/2 right-3 -translate-y-1/2 cursor-pointer rounded-full p-1 text-slate-400 transition-colors hover:text-slate-700 dark:text-stone-500 dark:hover:text-stone-200"
          >
            <X className="size-4" />
          </button>
        )}
      </div>

      {/* Results replace the tree rather than sitting under it. Both at once is
          two answers to one question, and the tree is the longer of the two. */}
      {searching ? (
        <div className="mt-5">
          <SearchResults hits={hits} query={query} onPick={onClose} />
        </div>
      ) : (
        <>
          <p className="mt-5 text-xs leading-relaxed text-slate-500 dark:text-stone-400">
            Every course, folder and deck. Open a folder to see what is inside it, or click a deck
            to go straight there.
          </p>
          <CourseTree bare decks={decks} className="mt-2" onNavigate={onClose} />
        </>
      )}
    </div>
  );
}

function CategoriesPanel({ decks, go }: { decks: Deck[]; go: (view: DashboardView) => void }) {
  const cards = decks.reduce((n, d) => n + deckCount(d), 0);

  const rows = [
    {
      view: "lessons" as const,
      icon: <BookOpen className="size-4" />,
      title: "Lessons",
      blurb: "Written notes for each topic, to read before the cards make sense.",
      meta: "Carbonyls, in seven parts",
    },
    {
      view: "decks" as const,
      icon: <Layers className="size-4" />,
      title: "Study Decks",
      blurb: "Flashcards and reference sheets, grouped by course and folder.",
      meta: `${decks.length} decks · ${cards} cards`,
    },
  ];

  return (
    <div>
      <ul className="divide-y divide-[var(--site-hairline)] border-y border-[var(--site-hairline)]">
        {rows.map((row) => (
          <li key={row.view} className="py-1">
            <button
              type="button"
              onClick={() => go(row.view)}
              className={cn(
                "group -mx-2 flex w-[calc(100%+1rem)] cursor-pointer items-start gap-3 rounded-lg px-2 py-3 text-left transition-colors duration-[var(--bb-dur-ui)] ease-[var(--bb-ease-ui)] hover:bg-[var(--site-nav-wash)]",
                RING,
              )}
            >
              {/* The berry itself behind the icon, rather than the gradient it
                  was borrowing. Same mark the home cards carry, so the two
                  ways in are recognisably the same family. The icon keeps a
                  drop shadow because it now sits on a rounded shape with light
                  and dark areas rather than a flat fill. */}
              <span className="relative mt-0.5 flex size-8 shrink-0 items-center justify-center">
                <BlueberryMark
                  aria-hidden
                  className="blueberry-glow-art absolute inset-0 size-full"
                />
                <span className="relative text-white [filter:drop-shadow(0_1px_2px_rgba(0,0,0,0.55))]">
                  {row.icon}
                </span>
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5 text-sm font-semibold text-[var(--bb-deep)]">
                  {row.title}
                  <ArrowUpRight className="size-3.5 opacity-0 transition-opacity group-hover:opacity-60" />
                </span>
                <span className="mt-0.5 block text-[0.8125rem] leading-5 text-[var(--site-quiet)]">
                  {row.blurb}
                </span>
                <span className="mt-1 block text-xs text-[var(--site-quiet)]">{row.meta}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function SettingsPanel({
  go,
  onClose,
}: {
  go: (view: DashboardView) => void;
  onClose: () => void;
}) {
  const session = useSession();
  const staff = session?.role === "admin" || session?.role === "owner";
  const [usage, toggleUsage] = useUsageStatsSwitch();
  return (
    <div>
      <SettingsGroup>
        <div className="py-3.5">
          <VerifyChecklist bare onNavigate={onClose} />
        </div>
      </SettingsGroup>

      <SettingsGroup title="This browser">
        <LinkRow
          icon={<Palette className="size-4" />}
          label="Appearance"
          description="Light or dark, and how much the site moves."
          onClick={() => go("appearance")}
        />
        {/* The footer's switch, the same store (lib/sitePrefs.ts), so the two agree. */}
        <SettingsRow
          labelId="me-usage-label"
          label="Share usage stats"
          description="Off until you switch it on. Switching it off forgets what this device kept."
          control={<SmallSwitch on={usage} onToggle={toggleUsage} labelledBy="me-usage-label" />}
        />
        {/* Staff only (owner, 2 Nov): the admin dashboard from every settings surface. */}
        {staff && (
          <LinkRow
            icon={<LayoutGrid className="size-4" />}
            label="Admin dashboard"
            description="Figures, tasks, activity and the lesson viewer."
            href="#/app/admin/home"
          />
        )}
      </SettingsGroup>

      <SettingsGroup title="With accounts">
        <SettingStub
          title="Account"
          blurb="A username and a password, so your progress follows you to any browser."
        />
        <SettingStub
          title="Study preferences"
          blurb="Default view mode, whether answers start expanded, how shuffling behaves."
        />
        <SettingStub
          title="Your data"
          blurb="Export or clear the ratings and notes held in this browser."
        />
      </SettingsGroup>
    </div>
  );
}

/**
 * Theme and motion as real controls (owner, 19 Nov). Theme was the header's sun and
 * moon, and Motion said "there is nothing to switch here" while the footer had the
 * switch. Both now use the footer's own store, so whichever you touch, the other moves.
 */
function AppearancePanel() {
  const [look, setLook] = useLook();
  const [reduced, toggleReduced] = useReduceMotionSwitch();

  return (
    <SettingsGroup>
      <SettingsRow
        stacked
        label="Theme"
        description={
          <>
            Currently {look === "dark" ? "dark" : "light"}. The choice is remembered and applied
            before the page paints, so there is no flash of the wrong one on the way back.
          </>
        }
        control={
          <Segmented
            label="Theme"
            value={look}
            options={LOOKS.map((o) => ({ id: o.id, label: o.label, swatch: o.chip }))}
            onChange={setLook}
          />
        }
      />
      <SettingsRow
        labelId="me-motion-label"
        label="Reduce motion"
        description={`Starts from your system's "reduce motion" setting. Every animation on the site checks it.`}
        control={<SmallSwitch on={reduced} onToggle={toggleReduced} labelledBy="me-motion-label" />}
      />
    </SettingsGroup>
  );
}

/**
 * Plans first, then who you are.
 *
 * Andrew asked for the tiers to be the first thing on this page, so the
 * identity block that used to open it now sits underneath.
 */
/**
 * Who you are, and nothing else.
 *
 * The three pricing cards that opened this panel are gone. A profile page is
 * where you check what you are, not where you shop: the tier is one line now,
 * with an upgrade link for the people it applies to, and Subscriptions is
 * still a section of its own for the rest.
 */
function ProfilePanel({ onClose }: { onClose: () => void }) {
  const { configured } = useGoogleAuth();
  // Either provider, so a signed-in member never reads as "Guest".
  const session = useSession();
  const user = session;
  const signOut = session?.signOut ?? (() => {});
  const role = session?.role ?? "member";
  const profile = useProfile();
  const name = [profile.firstName, profile.lastName].filter(Boolean).join(" ");

  return (
    <div className="max-w-xl">
      <AvatarPicker fallback={user?.picture ?? undefined} />

      <div className="mt-5">
        <p className="page-title text-2xl text-slate-900 dark:text-stone-100">
          {name || user?.name || "Guest"}
        </p>
        <p className="truncate text-sm text-slate-500 dark:text-stone-400">
          {user?.email ?? "Not signed in"}
        </p>
      </div>

      <StatusRow role={user ? role : null} onNavigate={onClose} />

      <div className="mt-6 flex flex-wrap items-center gap-3">
        {user ? (
          <HoldToConfirm
            onConfirm={signOut}
            className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-slate-200 px-5 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 dark:border-stone-700 dark:text-stone-300 dark:hover:bg-stone-800 dark:hover:text-stone-100"
          >
            <LogIn className="size-4 rotate-180" />
            Hold to sign out
          </HoldToConfirm>
        ) : (
          configured && (
            <>
              <a
                href="#/signin"
                onClick={onClose}
                className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full gradient-button px-5 text-sm font-semibold text-white transition hover:brightness-110"
              >
                <LogIn className="size-4" />
                Sign in
              </a>
              <a
                href="#/signup"
                onClick={onClose}
                className="inline-flex min-h-11 cursor-pointer items-center rounded-full border border-slate-200 px-5 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 dark:border-stone-700 dark:text-stone-300 dark:hover:bg-stone-800 dark:hover:text-stone-100"
              >
                Create an account
              </a>
            </>
          )
        )}
      </div>

      {!configured && (
        <p className="mt-6 flex items-start gap-2 rounded-xl border border-dashed border-slate-300 px-4 py-3 text-xs text-slate-500 dark:border-stone-700 dark:text-stone-400">
          <LogIn className="mt-0.5 size-3.5 shrink-0" />
          Sign-in is switched off in this build.
        </p>
      )}

      <div className="mt-8 border-t border-[var(--site-hairline)] pt-6">
        <ProfileIdentity />
      </div>
    </div>
  );
}

/**
 * One line for what you are.
 *
 * Upgrade is only offered to the people it means something for. Showing an
 * owner a button to become Pro would be asking them to buy what they already
 * outrank.
 */
function StatusRow({
  role,
  onNavigate,
}: {
  role: "member" | "admin" | "owner" | null;
  onNavigate: () => void;
}) {
  const tone =
    role === "owner"
      ? "bg-amber-400/15 text-amber-600 dark:text-amber-300"
      : role === "admin"
        ? "bg-[#3b60d9]/10 text-[#2742a5] dark:text-[#a8b7e9]"
        : "bg-slate-500/10 text-slate-500 dark:text-stone-400";

  return (
    <div className="mt-5 flex min-h-14 flex-wrap items-center gap-3 border-y border-[var(--site-hairline)] py-3">
      <span className="text-sm font-semibold text-[var(--bb-deep)]">Status</span>
      <span
        className={cn("rounded-full px-2.5 py-0.5 text-xs font-bold uppercase", tone)}
      >
        {role ?? "Guest"}
      </span>
      {/* A link now that Subscriptions is a page. The event this used to
          dispatch asked the modal to swap its panel, and there is no modal. */}
      {(role === null || role === "member") && (
        <a
          href="#/d/subscriptions"
          onClick={onNavigate}
          className={cn(
            "ml-auto inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold text-[var(--bb-blue-ink)] underline-offset-4 hover:underline",
            RING,
          )}
        >
          Upgrade
        </a>
      )}
    </div>
  );
}

/**
 * The one paragraph of context, under the identity rather than beside it.
 *
 * Everything that used to be here (avatar, name, buttons) is now the panel's
 * own job, so this is only what the state actually means.
 */
function ProfileIdentity() {
  const { user } = useGoogleAuth();

  return (
    <p className="text-sm leading-relaxed text-slate-500 dark:text-stone-400">
      {user
        ? "Signing in proves who is publishing a deck. Your ratings, notes and progress still live in this browser."
        : "Everything on the site works without an account. Your ratings, notes and which cards you have reviewed are all held in this browser. An account will move them to the server later."}
    </p>
  );
}

/* ── small parts ────────────────────────────────────────────────────────── */

/**
 * The foot of the sidebar: sign out when there is someone to sign out.
 *
 * It used to open the Profile panel, which the sidebar already has a row for,
 * so the same click was available twice and the one thing you might want at
 * the bottom of a nav was missing. Signed out it still opens Profile, because
 * there is nothing to sign out of and that is where signing in lives.
 */
/**
 * The foot of the sidebar: one verb, on its own surface.
 *
 * It was a gradient avatar row that opened the Profile panel, which the nav
 * already lists two rows above, so the same click existed twice and the
 * indigo-to-fuchsia fill made a piece of chrome shout louder than the content.
 * Now it is a plain bordered control that signs you in when you are out and
 * signs you out when you are in, on a surface of its own rather than a colour.
 */


function Stat({ label, value }: { label: string; value: number }) {
  return (
    // Column-reverse puts the number above its label while the markup keeps dt first;
    // justify-end packs both to the top, so the numbers line up when a label wraps.
    <div className="flex min-w-0 flex-col-reverse justify-end px-3 py-4 first:pl-0 sm:px-5">
      <dt className="mt-0.5 text-xs leading-4 text-[var(--site-quiet)]">{label}</dt>
      <dd className="page-title text-2xl text-[var(--bb-deep)] tabular-nums">{value}</dd>
    </div>
  );
}

/** A section that is promised but not built: a quiet row marked "soon". */
function SettingStub({ title, blurb }: { title: string; blurb: string }) {
  return <SettingsRow label={title} description={blurb} meta="soon" disabled />;
}

/**
 * The way into the lessons, from the hub.
 *
 * This used to be an `Unbuilt` box headed "Lessons is not built yet", sitting
 * above a sentence explaining that actually it is built and here is the link.
 * Two clicks and a contradiction to reach a page that has been finished for
 * weeks.
 *
 * One card, the whole surface of it clickable, saying what the thing actually
 * is. The dropdown underneath is the table of contents: twelve sections is
 * enough that seeing them is what tells you whether the page has what you came
 * for, and each one links straight to itself rather than to the top of the page.
 *
 * The toggle is a sibling of the card, never a child of it. Nesting a button
 * inside an anchor is invalid, and in practice the outer link swallows the
 * click — the same layering trap the folder cards keep setting.
 */
function LessonsPanel({ onClose }: { onClose: () => void }) {
  const [open, setOpen] = useState(false);
  const reduced = useReducedMotion();
  // The overview is the card itself, so listing it again inside would be the
  // contents pointing at their own cover.
  const sections = LESSON_TOPICS.filter((t) => t.id !== "overview");

  return (
    <div className="max-w-2xl">
      <a
        href="#/lessons"
        onClick={onClose}
        className="group flex items-start gap-4 rounded-2xl border border-slate-200 bg-white/85 p-5 transition-colors hover:border-[#a8b7e9] hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3b60d9] dark:border-stone-700 dark:bg-stone-900/75 dark:hover:border-[#7992df]/50 dark:hover:bg-stone-900"
      >
        <span className="relative mt-0.5 flex size-10 shrink-0 items-center justify-center">
          <BlueberryMark aria-hidden className="blueberry-glow-art absolute inset-0 size-full" />
          <span className="relative text-white [filter:drop-shadow(0_1px_2px_rgba(0,0,0,0.55))]">
            <BookOpen className="size-5" />
          </span>
        </span>

        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2 font-semibold">
            Organic Chemistry 2 Lessons
            <ArrowUpRight className="size-4 shrink-0 text-slate-400 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[#2742a5] motion-reduce:transition-none dark:text-stone-500 dark:group-hover:text-[#a8b7e9]" />
          </span>
          <span className="mt-1 block text-sm leading-6 text-slate-600 dark:text-stone-300">
            The ideas behind the cards, in the order CHEM241 takes them. Written notes
            first, then every reaction underneath with its reagents and conditions.
          </span>
          <span className="mt-2 block font-mono text-[0.7rem] tracking-wide text-slate-400 uppercase dark:text-stone-500">
            {sections.length} sections · CHEM241
          </span>
        </span>
      </a>

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls="lesson-contents"
        className="mt-2 flex min-h-11 w-full cursor-pointer items-center justify-between rounded-xl px-3 text-sm font-semibold text-slate-500 transition-colors hover:bg-slate-100/70 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3b60d9] dark:text-stone-400 dark:hover:bg-stone-900/60 dark:hover:text-stone-200"
      >
        {open ? "Hide the sections" : `Show all ${sections.length} sections`}
        <ChevronDown
          className={cn(
            "size-4 transition-transform duration-200 motion-reduce:transition-none",
            open && "rotate-180",
          )}
        />
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.ul
            id="lesson-contents"
            // Height to `auto` so the list is never clipped and never needs a
            // guessed max-height, which is what breaks the moment a title wraps.
            initial={reduced ? { opacity: 0 } : { height: 0, opacity: 0 }}
            animate={reduced ? { opacity: 1 } : { height: "auto", opacity: 1 }}
            exit={reduced ? { opacity: 0 } : { height: 0, opacity: 0 }}
            transition={{ duration: reduced ? 0 : 0.22, ease: "easeOut" }}
            className="overflow-hidden"
          >
            <div className="mt-1 grid gap-1 sm:grid-cols-2">
              {sections.map((t) => (
                <li key={t.id}>
                  <a
                    href={`#/lessons/${t.id}`}
                    onClick={onClose}
                    className="flex min-h-11 flex-col justify-center rounded-xl px-3 py-2 transition-colors hover:bg-[#f1f4fa] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3b60d9] dark:hover:bg-[#111e47]/40"
                  >
                    <span className="text-sm font-semibold">{t.label}</span>
                    <span className="mt-0.5 line-clamp-1 text-xs text-slate-500 dark:text-stone-400">
                      {t.title}
                    </span>
                  </a>
                </li>
              ))}
            </div>
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}

/**
 * A section that exists in the nav but not yet on the site.
 *
 * Deliberately plain and deliberately honest. The alternative — a page of
 * skeleton cards and a spinner — looks like something that is loading, and
 * being told a thing is coming beats being left to work out that it is broken.
 */
function Unbuilt({
  title,
  children,
}: {
  title: string;
  children?: React.ReactNode;
}) {
  return (
    <SettingsGroup
      title={
        <span className="flex items-center gap-2">
          <Sparkles aria-hidden className="size-3.5" />
          {title} is not built yet
        </span>
      }
    >
      <div className="py-4 text-sm leading-relaxed text-[var(--site-quiet)]">{children}</div>
    </SettingsGroup>
  );
}

