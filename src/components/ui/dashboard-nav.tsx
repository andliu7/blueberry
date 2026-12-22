import { useEffect, useRef, useState } from "react";
import {
  CreditCard,
  House,
  KeyRound,
  LogIn,
  Palette,
  Settings,
  Upload,
  User,
} from "lucide-react";
import { HoldToConfirm } from "@/components/ui/hold-to-confirm";
import { RING } from "@/components/ui/settings-pane";
import { useProfile } from "@/lib/profile";
import { useSession } from "@/lib/useSession";
import { cn } from "@/lib/utils";

/**
 * The dashboard's section nav.
 *
 * **Every row is a link to a route.** A section *is* a page, so a row is an anchor:
 * middle-click opens it in a tab, the browser's back button works, and a link to
 * `#/d/settings` can be sent to somebody.
 *
 * Owner, 19 Nov: the dashboard takes the look of a settings panel he liked (chatcn's),
 * "with the side bar and everything". So from 768px this is one flat column on the left
 * of one surface: who you are at the top, the sections with an icon each and a filled
 * row for the current one, and Sign in pinned at the foot. The folding groups it had
 * (Settings, Extra Options, More info) are flat rows now: four sections do not need
 * hiding, and a heading that both folded and navigated did two jobs. "More info" moved
 * to the foot of the Me pane, the one place its paragraph is read.
 *
 * On a phone the same sections are a row of tabs that scrolls sideways under the "Me"
 * title (`DashboardTabs`), which replaced the Menu button and its drawer.
 */

/** The sections that live inside the dashboard, in nav order. */
export type DashboardView =
  | "home"
  | "settings"
  | "appearance"
  | "categories"
  | "lessons"
  | "decks"
  | "subscriptions"
  | "imports"
  | "profile"
  /** Account settings (owner, 17 Dec 2026), shared with the game. */
  | "account"
  /** Staff tools: posting office hours (phase 6). Linked from Schedule, not the nav. */
  | "hours"
  /** Staff tools: paid tutors, their pay status and the ledger (T1). Linked from Schedule. */
  | "tutors"
  /** A paid tutor's own desk: hours, sessions, questionnaires, pay (T1). */
  | "tutor";

export const VIEW_TITLE: Record<DashboardView, string> = {
  home: "Me", // matches its tab in the site nav (shell round 5); was "Dashboard"
  settings: "Settings",
  appearance: "Appearance",
  categories: "Categories",
  lessons: "Lessons",
  decks: "Study Decks",
  subscriptions: "Subscriptions",
  imports: "Imports",
  profile: "Profile",
  account: "Account settings",
  hours: "Office hours",
  tutors: "Tutors",
  tutor: "Tutor desk",
};

/** `home` is the bare `#/d`, so the dashboard's own front page has one address. */
export const viewHref = (view: DashboardView) => (view === "home" ? "#/d" : `#/d/${view}`);

/** `#/d/settings` -> `settings`. Anything unrecognised is the front page. */
export function viewFromRoute(route: string): DashboardView {
  if (route === "d") return "home";
  const rest = route.startsWith("d/") ? route.slice(2) : "";
  return rest in VIEW_TITLE ? (rest as DashboardView) : "home";
}

type Section = { view: DashboardView; label: string; Icon: typeof User; meta?: string };

/**
 * The nav's rows. "Overview" names Me's own front page in the nav only: the page title
 * above already says "Me", and a tab called Me under it read as a typo.
 * Categories, Lessons and Study Decks are not here (shell round 2): they are the
 * header's Learn and Review under other names. Calendar and Tutoring likewise.
 * Notifications was here until 2026-11-15 (owner: "remove notifications from the
 * website"). #/d/notifications now lands on Me.
 */
export const SECTIONS: readonly Section[] = [
  { view: "home", label: "Overview", Icon: House },
  { view: "profile", label: "Profile", Icon: User },
  { view: "account", label: "Account", Icon: KeyRound },
  { view: "settings", label: "Settings", Icon: Settings },
  { view: "appearance", label: "Appearance", Icon: Palette },
];

/** The old "Extra Options" group: still a heading of its own, because neither is finished. */
export const EXTRA_SECTIONS: readonly Section[] = [
  { view: "subscriptions", label: "Subscriptions", Icon: CreditCard },
  { view: "imports", label: "Imports", Icon: Upload, meta: "soon" },
];

/** The desktop column. */
export function DashboardNav({ activeView }: { activeView?: DashboardView }) {
  const row = ({ view, label, Icon, meta }: Section) => {
    const active = activeView === view;
    return (
      <li key={view}>
        <a
          href={viewHref(view)}
          aria-current={active ? "page" : undefined}
          className={cn(
            "flex min-h-11 items-center gap-2.5 rounded-lg px-2.5 text-sm font-semibold",
            "transition-colors duration-[var(--bb-dur-ui)] ease-[var(--bb-ease-ui)]",
            active
              ? "bg-[var(--site-nav-wash)] text-[var(--site-nav-ink)]"
              : "text-[var(--site-quiet)] hover:bg-[var(--site-nav-wash)] hover:text-[var(--bb-deep)]",
            RING,
          )}
        >
          <Icon aria-hidden className="size-4 shrink-0" />
          <span className="min-w-0 flex-1 truncate">{label}</span>
          {meta && <span className="text-xs font-semibold text-[var(--site-quiet)]">{meta}</span>}
        </a>
      </li>
    );
  };

  return (
    <nav aria-label="Me" className="flex h-full flex-col">
      <div className="border-b border-[var(--site-hairline)] p-3">
        <ProfileRow />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        <ul className="space-y-0.5">{SECTIONS.map(row)}</ul>
        <p className="mt-5 mb-1 px-2.5 text-xs font-bold text-[var(--site-quiet)]">Extra options</p>
        <ul className="space-y-0.5">{EXTRA_SECTIONS.map(row)}</ul>
      </div>
      <div className="border-t border-[var(--site-hairline)] p-3">
        <ProfileButton />
      </div>
    </nav>
  );
}

/**
 * The phone's nav: the same sections as tabs in one row that scrolls sideways. Each
 * edge fades only while there is more hidden past it, so a fade always means "more
 * this way". The current tab is scrolled into view on arrival.
 */
export function DashboardTabs({ activeView, className }: { activeView?: DashboardView; className?: string }) {
  const strip = useRef<HTMLUListElement>(null);
  const [edges, setEdges] = useState({ start: false, end: false });

  useEffect(() => {
    const el = strip.current;
    if (!el) return;
    const measure = () => {
      setEdges({
        start: el.scrollLeft > 2,
        end: el.scrollLeft + el.clientWidth < el.scrollWidth - 2,
      });
    };
    // Bring the current tab into the strip without scrolling the page itself.
    const current = el.querySelector<HTMLElement>('[aria-current="page"]');
    if (current) {
      const left = current.offsetLeft - (el.clientWidth - current.offsetWidth) / 2;
      el.scrollLeft = Math.max(0, left);
    }
    measure();
    el.addEventListener("scroll", measure, { passive: true });
    window.addEventListener("resize", measure);
    return () => {
      el.removeEventListener("scroll", measure);
      window.removeEventListener("resize", measure);
    };
  }, [activeView]);

  // The fade stops short of fully clear, so a tab cut by the edge still peeks through
  // (at 360px the next tab began inside a fully clear fade and the row read as complete).
  const fade = 40;
  const clear = "rgb(0 0 0 / 0.4)";
  const mask = `linear-gradient(to right, ${edges.start ? clear : "black"} 0, black ${fade}px, black calc(100% - ${fade}px), ${edges.end ? clear : "black"} 100%)`;

  return (
    <nav aria-label="Me" className={className}>
      <ul
        ref={strip}
        className="-mx-4 flex gap-1 overflow-x-auto px-4 py-1 [scrollbar-width:none] sm:-mx-6 sm:px-6 [&::-webkit-scrollbar]:hidden"
        style={{ maskImage: mask, WebkitMaskImage: mask }}
      >
        {[...SECTIONS, ...EXTRA_SECTIONS].map(({ view, label, Icon }) => {
          const active = activeView === view;
          return (
            <li key={view} className="shrink-0">
              <a
                href={viewHref(view)}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-semibold whitespace-nowrap",
                  active
                    ? "bg-[var(--site-nav-wash)] text-[var(--site-nav-ink)] shadow-[inset_0_0_0_2px_var(--site-nav-ring)]"
                    : "text-[var(--site-quiet)] hover:bg-[var(--site-nav-wash)]",
                  RING,
                )}
              >
                <Icon aria-hidden className="size-4" />
                {label}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/**
 * The identity at the top of the column, which opens the Profile page.
 *
 * Kept separate from the control at the foot on purpose: this one says who you
 * are and takes you to your page, that one is a single verb.
 */
function ProfileRow() {
  const session = useSession();
  const profile = useProfile();
  const name = [profile.firstName, profile.lastName].filter(Boolean).join(" ");
  const picture = profile.avatar || session?.picture;

  return (
    <a
      href={viewHref("profile")}
      className={cn(
        "flex min-h-12 items-center gap-3 rounded-lg px-1.5 py-1.5 transition-colors duration-[var(--bb-dur-ui)] ease-[var(--bb-ease-ui)] hover:bg-[var(--site-nav-wash)]",
        RING,
      )}
    >
      <span className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[var(--bb-wash)] text-[var(--site-nav-ink)]">
        {picture ? <img src={picture} alt="" className="size-full object-cover" /> : <User aria-hidden className="size-4" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-bold text-[var(--bb-deep)]">
          {name || session?.name || "Guest"}
        </span>
        <span className="block truncate text-xs text-[var(--site-quiet)]">{session?.email ?? "Not signed in"}</span>
      </span>
    </a>
  );
}

/** The foot of the column: Sign in when out, hold to sign out when in. */
function ProfileButton() {
  const session = useSession();

  const shell = cn(
    "flex min-h-12 w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm font-semibold",
    "text-[var(--bb-deep)] transition-colors duration-[var(--bb-dur-ui)] ease-[var(--bb-ease-ui)] hover:bg-[var(--site-nav-wash)]",
    RING,
  );

  if (session) {
    return (
      <HoldToConfirm onConfirm={session.signOut} className={shell}>
        <LogIn aria-hidden className="size-4 shrink-0 rotate-180 text-[var(--site-quiet)]" />
        <span className="min-w-0 flex-1 text-left">
          <span className="block">Hold to sign out</span>
          <span className="block truncate text-xs font-normal text-[var(--site-quiet)]">{session.email}</span>
        </span>
      </HoldToConfirm>
    );
  }

  return (
    <a href="#/signin" className={shell}>
      <LogIn aria-hidden className="size-4 shrink-0 text-[var(--site-quiet)]" />
      <span className="min-w-0 flex-1">
        <span className="block">Sign in</span>
        <span className="block truncate text-xs font-normal text-[var(--site-quiet)]">Keep your progress</span>
      </span>
    </a>
  );
}

export default DashboardNav;
