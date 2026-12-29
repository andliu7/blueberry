/**
 * The side menu (owner, 1 Dec): "make the tabs be a side dashboard that they
 * can open. like a burger icon on the top right that opens the sidebar and
 * it's like a light grey with a faint border and the same white so it kinda
 * blends against the background".
 *
 * A burger at the right end of the header (44px, "Menu", aria-expanded) opens
 * a panel from the right edge: a light grey ground behind a faint 1px border,
 * white rows on it, the current destination marked with aria-current="page".
 * The rows are app/menu.ts.
 *
 * HOW IT CLOSES: a tap outside the panel, Escape, a swipe to the right, the
 * close key, or following a row. Focus is trapped inside while it is open
 * (a modal <dialog> makes the page behind it inert, and Tab wraps between the
 * first and last control here as well, for browsers and test DOMs that do not
 * do that), and on close it goes back to the burger.
 *
 * WHY A <dialog>: Escape, the top layer and inert from the platform, the same
 * call ToolRail.tsx, CourseChip.tsx and the reagent sheet make.
 */
import { lazy, Suspense, useEffect, useRef, useState, type KeyboardEvent, type RefObject, type TouchEvent } from "react";

import { MENU_GROUP_LABELS, MENU_GROUP_ORDER, menuCurrent, menuItems, type MenuItem } from "../menu";
import type { Route, ToolId } from "../routes";
import { TabIcon, type IconId } from "./TabIcon";
import "./sideMenu.css";

/** The rating panel, fetched on the first press: it is not needed to draw the menu. */
const FeedbackPanel = lazy(() => import("@/components/FeedbackPanel"));

/** A swipe this far to the right, mostly sideways, closes the panel. */
export const SWIPE_CLOSE_PX = 56;

export function swipeCloses(dx: number, dy: number): boolean {
  return dx >= SWIPE_CLOSE_PX && Math.abs(dx) > Math.abs(dy) * 1.5;
}

const FOCUSABLE = "a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex='-1'])";

/** The burger. Three bars, 44px, labelled "Menu". */
export function MenuButton({ open, onOpen, buttonRef }: { readonly open: boolean; readonly onOpen: () => void; readonly buttonRef: RefObject<HTMLButtonElement | null> }) {
  return (
    <button
      ref={buttonRef}
      type="button"
      className="menu-burger"
      data-menu-burger
      aria-label="Menu"
      aria-haspopup="dialog"
      aria-expanded={open}
      aria-controls="side-menu"
      onClick={onOpen}
    >
      <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden>
        <path d="M4 6.5h16M4 12h16M4 17.5h16" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
      </svg>
    </button>
  );
}

const ICON_OF: Partial<Record<MenuItem["id"], IconId>> = {
  me: "me",
  // The same cog the wide-screen rail shows for Settings (TabIcon.tsx).
  settings: "settings",
  messages: "messages",
  leaderboards: "leaderboards",
  chat: "chat",
  reactions: "reactions",
  challenges: "challenges",
  train: "train",
  shop: "shop",
  courses: "courses",
  periodic: "periodic",
  spectra: "spectra",
  search: "search",
};

function RowMark({ item }: { readonly item: MenuItem }) {
  const icon = ICON_OF[item.id];
  if (icon !== undefined) return <TabIcon tab={icon} className="side-menu__icon" />;
  // The rows with no tab drawing of their own get a plain glyph in ink.
  const path =
    item.id === "settings"
      ? "M12 8.5a3.5 3.5 0 1 0 0 7a3.5 3.5 0 0 0 0-7zM12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"
      : item.id === "glossary"
        ? "M5 4.5h10.5a3 3 0 0 1 3 3v12H8a3 3 0 0 1-3-3zM5 16.5a3 3 0 0 1 3-3h10.5"
        : item.id === "feedback"
          ? "M12 3.6l2.6 5.3l5.8.8l-4.2 4.1l1 5.8l-5.2-2.7l-5.2 2.7l1-5.8l-4.2-4.1l5.8-.8z"
        : item.id === "mistakes"
          ? "M12 3.5l9 16H3zM12 10v4.5M12 17.2v.3"
          : item.id === "naming"
            ? "M4 7h16M4 12h10M4 17h13"
            : "M12 3.5l7.5 3v5.5c0 4.5-3.2 7.6-7.5 9c-4.3-1.4-7.5-4.5-7.5-9V6.5z";
  return (
    <svg viewBox="0 0 24 24" className="side-menu__icon side-menu__icon--line" aria-hidden focusable="false">
      <path d={path} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function SideMenu({
  open,
  route,
  staff,
  assessment = false,
  reducedMotion,
  rail = false,
  returnFocusTo,
  onClose,
  onSearch,
  onTool,
}: {
  readonly open: boolean;
  readonly route: Route;
  readonly staff: boolean;
  readonly assessment?: boolean;
  readonly reducedMotion: boolean;
  /** True while the wide-screen rail is showing; the rows it carries then leave this menu (app/menu.ts). */
  readonly rail?: boolean;
  readonly returnFocusTo: RefObject<HTMLElement | null>;
  readonly onClose: () => void;
  readonly onSearch: () => void;
  readonly onTool: (tool: ToolId) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const [rating, setRating] = useState(false);
  const items = menuItems({ staff, assessment, rail });
  const current = menuCurrent(route);
  const search = items.find((item) => item.action === "search");

  useEffect(() => {
    const dialog = ref.current;
    if (dialog === null) return;
    if (open && !dialog.open) {
      if (typeof dialog.showModal === "function") dialog.showModal();
      else dialog.setAttribute("open", "");
      // The search key first: it is the one action, and focus has to land inside.
      // preventScroll: a focus that scrolls the dialog fought the slide in and
      // made the panel jump, overshoot and leave a gap (sideMenu.css, 15 Dec).
      panel.current?.querySelector<HTMLElement>(FOCUSABLE)?.focus({ preventScroll: true });
    }
    if (!open && dialog.open) {
      if (typeof dialog.close === "function") dialog.close();
      else dialog.removeAttribute("open");
      returnFocusTo.current?.focus();
    }
  }, [open, returnFocusTo]);

  const onKeyDown = (event: KeyboardEvent<HTMLDialogElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      onClose();
      return;
    }
    if (event.key !== "Tab" || panel.current === null) return;
    const focusable = [...panel.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
    if (focusable.length === 0) return;
    const first = focusable[0]!;
    const last = focusable[focusable.length - 1]!;
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const onTouchStart = (event: TouchEvent<HTMLDivElement>) => {
    const touch = event.touches[0];
    swipe.current = touch === undefined ? null : { x: touch.clientX, y: touch.clientY };
  };
  const onTouchEnd = (event: TouchEvent<HTMLDivElement>) => {
    const from = swipe.current;
    const touch = event.changedTouches[0];
    swipe.current = null;
    if (from !== null && touch !== undefined && swipeCloses(touch.clientX - from.x, touch.clientY - from.y)) onClose();
  };

  const row = (item: MenuItem) => {
    const mark = item.id === current ? "page" : undefined;
    const body = (
      <>
        <span className="side-menu__mark" aria-hidden>
          <RowMark item={item} />
        </span>
        <span className="side-menu__label">{item.label}</span>
      </>
    );
    return (
      <li key={item.id}>
        {item.href !== undefined ? (
          <a href={item.href} className="side-menu__row" data-menu-row={item.id} aria-current={mark} onClick={onClose}>
            {body}
          </a>
        ) : (
          <button
            type="button"
            className="side-menu__row"
            data-menu-row={item.id}
            aria-current={mark}
            onClick={() => {
              onClose();
              if (item.tool !== undefined) onTool(item.tool);
              if (item.action === "feedback") setRating(true);
            }}
          >
            {body}
          </button>
        )}
      </li>
    );
  };

  return (
    <>
    <dialog
      ref={ref}
      id="side-menu"
      className="side-menu"
      data-side-menu={open ? "open" : "closed"}
      data-motion={reducedMotion ? "reduced" : "full"}
      aria-label="Menu"
      onKeyDown={onKeyDown}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClose={() => {
        if (open) onClose();
      }}
      onClick={(event) => {
        // The dialog element is the full screen ground; the panel is not.
        if (event.target === ref.current) onClose();
      }}
    >
      <div ref={panel} className="side-menu__panel" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
        <div className="side-menu__head">
          <h2 className="side-menu__title">Menu</h2>
          <button type="button" className="side-menu__close" aria-label="Close menu" onClick={onClose}>
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden>
              <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
            </svg>
          </button>
        </div>
        {search !== undefined ? (
          <button
            type="button"
            className="side-menu__search"
            data-menu-row="search-reagents"
            onClick={() => {
              onClose();
              onSearch();
            }}
          >
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" aria-hidden>
              <circle cx="10.5" cy="10.5" r="6.5" stroke="currentColor" strokeWidth="3" />
              <path d="M15.5 15.5 20 20" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
            </svg>
            <span>{search.label}</span>
          </button>
        ) : null}
        {MENU_GROUP_ORDER.map((group) => {
          const rows = items.filter((item) => item.group === group && item.action !== "search");
          if (rows.length === 0) return null;
          return (
            <section key={group} className="side-menu__group" aria-label={MENU_GROUP_LABELS[group]}>
              <h3 className="side-menu__group-title">{MENU_GROUP_LABELS[group]}</h3>
              <ul className="side-menu__list">{rows.map(row)}</ul>
            </section>
          );
        })}
      </div>
    </dialog>
    {rating ? (
      <Suspense fallback={null}>
        <FeedbackPanel
          onClose={() => {
            setRating(false);
            returnFocusTo.current?.focus();
          }}
        />
      </Suspense>
    ) : null}
    </>
  );
}
