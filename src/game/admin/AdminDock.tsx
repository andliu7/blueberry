/**
 * The admin's phone navigation: a dock fixed to the bottom edge with the four pages used most
 * and a More key that opens a bottom sheet with the rest (owner, 10 Dec: the reference
 * dashboards' bottom dock and "More" sheet). Below 900px only; the desktop sidebar is unchanged
 * (adminDock.css hides this and hides the old top strip on a phone).
 *
 * Rendered by SideNav (AdminHome.tsx), so every admin page has it. Links are the same hrefs
 * the sidebar uses, from routes.ts.
 *
 * Where you see it: every #/app/admin/... page, on a screen narrower than 900px.
 * Points to: ../app/routes.ts (builds the links), src/lib/motionPref.ts (the reduce motion
 * setting), adminDock.css (the look).
 * Used by: SideNav in AdminHome.tsx.
 * Stored in: nothing. Whether the More sheet is open lives only in memory.
 */
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Activity, BookOpen, ExternalLink, Flower2, Home, ListChecks, MessageSquare, Moon, MoreHorizontal, Settings, Sun, Users } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useReducedMotionPref } from "@/lib/motionPref";
import { hrefForAdmin, hrefForTab } from "../app/routes";
import { useAdminTheme } from "./adminTheme";
import "./adminDock.css";

// One link in the dock or the sheet: a name, where it goes, and its icon.
interface DockItem {
  readonly id: string;
  readonly label: string;
  readonly href: string;
  readonly Icon: LucideIcon;
}

/** The four links that are always on the dock. */
export const DOCK_MAIN: readonly DockItem[] = [
  { id: "home", label: "Home", href: hrefForAdmin("home"), Icon: Home },
  { id: "stats", label: "Learners", href: hrefForAdmin("stats"), Icon: Users },
  { id: "tasks", label: "Tasks", href: hrefForAdmin("tasks"), Icon: ListChecks },
  { id: "lessons", label: "Lessons", href: hrefForAdmin("lessons"), Icon: BookOpen },
];
/** The links inside the More sheet. The last one leaves the admin and opens the student app. */
export const DOCK_MORE: readonly DockItem[] = [
  { id: "activity", label: "Activity", href: hrefForAdmin("activity"), Icon: Activity },
  { id: "feedback", label: "Feedback", href: hrefForAdmin("feedback"), Icon: MessageSquare },
  { id: "bloom", label: "Bloom", href: hrefForAdmin("bloom"), Icon: Flower2 },
  { id: "settings", label: "Settings", href: hrefForAdmin("settings"), Icon: Settings },
  { id: "app", label: "Open the app", href: hrefForTab("pathway"), Icon: ExternalLink },
];

/**
 * The dock and its More sheet. `current` is the id of the page being shown, passed down from
 * SideNav, so the matching link can be marked as the current page.
 */
export function AdminDock({ current }: { current: string }) {
  const [open, setOpen] = useState(false);
  const reduced = useReducedMotionPref();
  const { theme, toggle: toggleTheme } = useAdminTheme();
  const moreBtn = useRef<HTMLButtonElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  // True when the current page is one of the More links, so the More key is marked instead.
  const inMore = DOCK_MORE.some((i) => i.id === current);

  // When the sheet opens: move keyboard focus to its first link, and let Escape close it and
  // put focus back on the More key.
  useEffect(() => {
    if (!open) return;
    sheet.current?.querySelector<HTMLElement>("a")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        moreBtn.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  // A page change closes the sheet.
  useEffect(() => setOpen(false), [current]);

  return (
    <>
      <nav className="ad-dock" aria-label="Admin pages">
        {DOCK_MAIN.map(({ id, label, href, Icon }) => (
          <a key={id} className="ad-dock__item" href={href} aria-current={id === current ? "page" : undefined}>
            <Icon size={22} aria-hidden />
            <span>{label}</span>
          </a>
        ))}
        <button
          ref={moreBtn}
          type="button"
          className="ad-dock__item"
          aria-haspopup="dialog"
          aria-expanded={open}
          data-current={inMore ? "true" : undefined}
          onClick={() => setOpen((o) => !o)}
        >
          <MoreHorizontal size={22} aria-hidden />
          <span>More</span>
        </button>
      </nav>

      <AnimatePresence>
        {open ? (
          <>
            <motion.div key="scrim" className="ad-scrim" onClick={() => setOpen(false)} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
            <motion.div
              key="sheet"
              ref={sheet}
              className="ad-sheet"
              role="dialog"
              aria-modal="true"
              aria-label="More admin pages"
              initial={reduced ? { opacity: 0 } : { y: "100%" }}
              animate={reduced ? { opacity: 1 } : { y: 0 }}
              exit={reduced ? { opacity: 0 } : { y: "100%" }}
              transition={{ type: "spring", stiffness: 480, damping: 42 }}
            >
              <span className="ad-sheet__grip" aria-hidden />
              <ul>
                {DOCK_MORE.map(({ id, label, href, Icon }) => (
                  <li key={id}>
                    <a className="ad-sheet__link" href={href} aria-current={id === current ? "page" : undefined} onClick={() => setOpen(false)}>
                      <Icon size={22} aria-hidden />
                      {label}
                    </a>
                  </li>
                ))}
                {/* The admin dark mode (adminTheme.ts); the desktop sidebar has the same key. */}
                <li>
                  <button type="button" className="ad-sheet__link" aria-pressed={theme === "dark"} onClick={toggleTheme}>
                    {theme === "dark" ? <Sun size={22} aria-hidden /> : <Moon size={22} aria-hidden />}
                    Dark mode
                  </button>
                </li>
              </ul>
              <button type="button" className="ad-sheet__close" onClick={() => setOpen(false)}>
                Close
              </button>
            </motion.div>
          </>
        ) : null}
      </AnimatePresence>
    </>
  );
}
