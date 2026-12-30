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
import { useProfile } from "@/lib/profile";
import { useSession } from "@/lib/useSession";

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
 * title, which replaced the Menu button and its drawer.
 *
 * Owner, 29 Dec 2026: consistent with the app, so both are the game's own tabs.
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

/** Below the line in the list: what the account costs, and what is not finished. */
export const EXTRA_SECTIONS: readonly Section[] = [
  { view: "subscriptions", label: "Subscriptions", Icon: CreditCard },
  { view: "imports", label: "Imports", Icon: Upload, meta: "soon" },
];

/**
 * The sections, in the game's own tabs (me.css): a column beside the pane when there is
 * room, a row that scrolls sideways on a phone. Each edge of the row fades only while
 * there is more past it, and the current tab is scrolled into view on arrival.
 */
export function DashboardNav({ activeView }: { activeView?: DashboardView }) {
  const strip = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState({ start: false, end: false });

  useEffect(() => {
    const el = strip.current;
    if (!el) return;
    const measure = () =>
      setMore({ start: el.scrollLeft > 2, end: el.scrollLeft + el.clientWidth < el.scrollWidth - 2 });
    // Bring the current tab into the row without scrolling the page itself.
    const current = el.querySelector<HTMLElement>('[aria-current="page"]');
    if (current && el.scrollWidth > el.clientWidth) {
      const left = current.getBoundingClientRect().left - el.getBoundingClientRect().left + el.scrollLeft;
      el.scrollLeft = Math.max(0, left - (el.clientWidth - current.offsetWidth) / 2);
    }
    measure();
    el.addEventListener("scroll", measure, { passive: true });
    window.addEventListener("resize", measure);
    return () => {
      el.removeEventListener("scroll", measure);
      window.removeEventListener("resize", measure);
    };
  }, [activeView]);

  const tab = ({ view, label, Icon, meta }: Section) => (
    <a key={view} href={viewHref(view)} aria-current={activeView === view ? "page" : undefined} className="me-nav-item">
      <span className="me-nav-icon" aria-hidden>
        <Icon strokeWidth={2.4} />
      </span>
      <span className="me-nav-label">{label}</span>
      {meta && <span className="me-nav-meta">{meta}</span>}
    </a>
  );

  return (
    <nav aria-label="Me" className="me-nav">
      <div ref={strip} className="me-nav-scroll" data-more-start={more.start} data-more-end={more.end}>
        <ProfileRow />
        <div className="me-nav-list">{SECTIONS.map(tab)}</div>
        <div className="me-nav-foot">{EXTRA_SECTIONS.map(tab)}</div>
        <ProfileButton />
      </div>
    </nav>
  );
}

/** Who you are, at the top of the column. It opens the Profile page. */
function ProfileRow() {
  const session = useSession();
  const profile = useProfile();
  const name = [profile.firstName, profile.lastName].filter(Boolean).join(" ");
  const picture = profile.avatar || session?.picture;

  return (
    <a href={viewHref("profile")} className="me-site__who">
      <span className="me-site__face">
        {picture ? <img src={picture} alt="" /> : <User aria-hidden size={20} strokeWidth={2.4} />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="me-row-title truncate">{name || session?.name || "Guest"}</span>
        <span className="me-row-detail truncate">{session?.email ?? "Not signed in"}</span>
      </span>
    </a>
  );
}

/** The foot of the column: Sign in when out, hold to sign out when in. */
function ProfileButton() {
  const session = useSession();
  if (session)
    return (
      <HoldToConfirm onConfirm={session.signOut} className="me-site__out">
        Hold to sign out
      </HoldToConfirm>
    );
  return (
    <a href="#/signin" className="me-site__out">
      <LogIn aria-hidden size={20} strokeWidth={2.4} />
      Sign in
    </a>
  );
}

export default DashboardNav;
