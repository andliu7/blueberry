/**
 * A sections nav and one pane: the surface Settings and the Me dashboard share
 * (owner, 19 Nov: "use this as inspiration for a settings remodel ... the
 * dashboard should kinda have this look too with the side bar").
 *
 * WIDE (the host is 42rem or more, a container query in me.css): the nav is a
 * column on the left, sticky under the app header, and the panel is one card.
 * NARROW: the nav is a sideways-scrolling row of tabs, sticky under the app
 * header, faded only on the edge that has more hidden; the pane is the card.
 *
 * ARIA: a tablist of tabs with one tabpanel, the WAI-ARIA tabs pattern with
 * automatic activation. Arrow keys (either axis, since the row turns into a
 * column), Home and End move the choice and the focus together. Panes swap
 * instantly, so there is nothing to slow down under reduced motion.
 *
 * REACT PATTERN, named: a controlled component. The screen owns which section
 * is open (useState there) and this only draws it and reports clicks, so a
 * deep link like ?focus=goal is just the screen's starting state.
 */

import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

export interface PaneSection {
  readonly id: string;
  /** The tab's word. */
  readonly label: string;
  readonly icon: ReactNode;
  /** A short figure on the tab's right, in the column only ("2/5"). */
  readonly meta?: string;
  /** The heading over the pane, when it differs from the tab's word. null hides it. */
  readonly title?: string | null;
}

export function SectionPanes({
  idBase,
  label,
  sections,
  active,
  onSelect,
  footer,
  children,
}: {
  readonly idBase: string;
  /** The tablist's accessible name. */
  readonly label: string;
  readonly sections: readonly PaneSection[];
  readonly active: string;
  readonly onSelect: (id: string) => void;
  /** Links after the tabs (Settings on the Me dashboard); they navigate, so they are not tabs. */
  readonly footer?: ReactNode;
  readonly children: ReactNode;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState({ start: false, end: false });
  const current = sections.find((section) => section.id === active) ?? sections[0];
  const title = current?.title === undefined ? current?.label : current.title;

  // The nav sticks under the app header, whose height moves with the safe area
  // and the HUD, so it is measured rather than copied (Shell.tsx's note on
  // data-app-header). ResizeObserver re-measures when the header changes.
  useEffect(() => {
    const host = hostRef.current;
    const header = document.querySelector<HTMLElement>("[data-app-header]");
    if (host === null || header === null || typeof ResizeObserver === "undefined") return;
    const publish = () => host.style.setProperty("--me-nav-top", `${header.offsetHeight}px`);
    publish();
    const observer = new ResizeObserver(publish);
    observer.observe(header);
    return () => observer.disconnect();
  }, []);

  // Which edge of the tab row has more hidden; only that edge fades.
  useEffect(() => {
    const scroller = scrollRef.current;
    if (scroller === null) return;
    const measure = () => {
      const max = scroller.scrollWidth - scroller.clientWidth;
      setMore({ start: scroller.scrollLeft > 2, end: max - scroller.scrollLeft > 2 });
    };
    measure();
    scroller.addEventListener("scroll", measure, { passive: true });
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    observer?.observe(scroller);
    return () => {
      scroller.removeEventListener("scroll", measure);
      observer?.disconnect();
    };
  }, []);

  // Keep the chosen tab in view in the sideways row. scrollLeft, not
  // scrollIntoView, so the page itself never jumps.
  useEffect(() => {
    const scroller = scrollRef.current;
    const tab = scroller?.querySelector<HTMLElement>(`#${idBase}-tab-${active}`);
    if (scroller == null || tab == null || scroller.scrollWidth <= scroller.clientWidth) return;
    // 44px clear of each edge, so the chosen tab is never under the 40px fade.
    const pad = 44;
    const left = tab.getBoundingClientRect().left - scroller.getBoundingClientRect().left + scroller.scrollLeft;
    if (left < scroller.scrollLeft + pad) scroller.scrollLeft = left - pad;
    else if (left + tab.offsetWidth > scroller.scrollLeft + scroller.clientWidth - pad) scroller.scrollLeft = left + tab.offsetWidth - scroller.clientWidth + pad;
  }, [active, idBase]);

  const choose = (id: string) => {
    onSelect(id);
    // Scrolled down a long pane, a new one opens at its top, not mid page.
    const panel = panelRef.current;
    const scroller = scrollRef.current;
    if (panel === null || scroller === null) return;
    const top = panel.getBoundingClientRect().top;
    const nav = scroller.getBoundingClientRect();
    // As a row (one tab high) the sticky nav covers the pane's top; as a
    // column it sits beside the pane, and only the app header covers it.
    const row = nav.height < 80;
    const header = Number.parseFloat(hostRef.current?.style.getPropertyValue("--me-nav-top") || "0");
    const covered = row ? nav.bottom : header;
    if (top < covered) window.scrollBy(0, top - covered - 8);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const last = sections.length - 1;
    const next =
      event.key === "ArrowRight" || event.key === "ArrowDown"
        ? index === last ? 0 : index + 1
        : event.key === "ArrowLeft" || event.key === "ArrowUp"
          ? index === 0 ? last : index - 1
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? last
              : null;
    if (next === null) return;
    event.preventDefault();
    const target = sections[next];
    if (target === undefined) return;
    choose(target.id);
    document.getElementById(`${idBase}-tab-${target.id}`)?.focus();
  };

  return (
    <div ref={hostRef} className="me-panes-host">
      <div className="me-panel">
        <nav className="me-nav" aria-label={label}>
          <div ref={scrollRef} className="me-nav-scroll" data-more-start={more.start} data-more-end={more.end}>
            <div role="tablist" aria-label={label} className="me-nav-list">
              {sections.map((section, index) => {
                const selected = section.id === current?.id;
                return (
                  <button
                    key={section.id}
                    id={`${idBase}-tab-${section.id}`}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    aria-controls={`${idBase}-panel`}
                    tabIndex={selected ? 0 : -1}
                    className="me-nav-item"
                    onClick={() => choose(section.id)}
                    onKeyDown={(event) => onKeyDown(event, index)}
                  >
                    <span className="me-nav-icon" aria-hidden>
                      {section.icon}
                    </span>
                    <span className="me-nav-label">{section.label}</span>
                    {/* The space keeps the accessible name "Achievements 0/5", not "Achievements0/5". */}
                    {section.meta === undefined ? null : <span className="me-nav-meta"> {section.meta}</span>}
                  </button>
                );
              })}
            </div>
            {footer === undefined ? null : <div className="me-nav-foot">{footer}</div>}
          </div>
        </nav>
        <div
          ref={panelRef}
          id={`${idBase}-panel`}
          role="tabpanel"
          aria-labelledby={`${idBase}-tab-${current?.id ?? ""}`}
          className="me-pane"
          data-pane={current?.id}
        >
          {title === null || title === undefined ? null : <h2 className="me-pane-title">{title}</h2>}
          <div className="me-pane-body">{children}</div>
        </div>
      </div>
    </div>
  );
}

/* The section icons: 20px, one colour (the tab's ink), shapes only. */

const ICON = { viewBox: "0 0 24 24", width: 20, height: 20, "aria-hidden": true, fill: "none", stroke: "currentColor", strokeWidth: 2.4, strokeLinecap: "round", strokeLinejoin: "round" } as const;

export function PaneIcon({ name }: { readonly name: "sliders" | "target" | "flask" | "cards" | "staff" | "person" | "chart" | "medal" | "tools" | "gear" | "key" }) {
  switch (name) {
    case "sliders":
      return (
        <svg {...ICON}>
          <path d="M4 7h10M18 7h2M4 17h2M10 17h10" />
          <circle cx="16" cy="7" r="2.2" />
          <circle cx="8" cy="17" r="2.2" />
        </svg>
      );
    case "target":
      return (
        <svg {...ICON}>
          <circle cx="12" cy="12" r="8.5" />
          <circle cx="12" cy="12" r="4.5" />
          <circle cx="12" cy="12" r="0.8" fill="currentColor" />
        </svg>
      );
    case "flask":
      return (
        <svg {...ICON}>
          <path d="M9.5 3h5M10 3v6l-5 9a2 2 0 0 0 1.8 3h10.4a2 2 0 0 0 1.8-3l-5-9V3" />
          <path d="M7.5 15h9" />
        </svg>
      );
    case "cards":
      return (
        <svg {...ICON}>
          <rect x="3.5" y="6" width="12" height="15" rx="2.5" />
          <path d="M8.5 3h9.5a2.5 2.5 0 0 1 2.5 2.5V16" />
        </svg>
      );
    case "staff":
      return (
        <svg {...ICON}>
          <rect x="3" y="5" width="18" height="13" rx="2.5" />
          <path d="M10 9l5 2.5-5 2.5z" fill="currentColor" />
        </svg>
      );
    case "person":
      return (
        <svg {...ICON}>
          <circle cx="12" cy="8.5" r="4" />
          <path d="M4.5 20.5c1.2-3.7 4-5.5 7.5-5.5s6.3 1.8 7.5 5.5" />
        </svg>
      );
    case "chart":
      return (
        <svg {...ICON}>
          <path d="M5 20V12M12 20V5M19 20v-6" />
        </svg>
      );
    case "medal":
      return (
        <svg {...ICON}>
          <path d="M12 3l7.5 4.3v8.4L12 20l-7.5-4.3V7.3z" />
          <path d="M12 8.5l1.2 2.4 2.6.4-1.9 1.8.5 2.6-2.4-1.3-2.4 1.3.5-2.6-1.9-1.8 2.6-.4z" fill="currentColor" strokeWidth="1" />
        </svg>
      );
    case "tools":
      return (
        <svg {...ICON}>
          <rect x="4" y="4" width="6.5" height="6.5" rx="1.8" />
          <rect x="13.5" y="4" width="6.5" height="6.5" rx="1.8" />
          <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.8" />
          <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.8" />
        </svg>
      );
    case "key":
      return (
        <svg {...ICON}>
          <circle cx="8" cy="12" r="4" />
          <path d="M12 12h9M17.5 12v3M20.5 12v2.5" />
        </svg>
      );
    default:
      return (
        <svg {...ICON}>
          <circle cx="12" cy="12" r="3" />
          <path d="M12 2.8v2.6M12 18.6v2.6M2.8 12h2.6M18.6 12h2.6M5.5 5.5l1.8 1.8M16.7 16.7l1.8 1.8M5.5 18.5l1.8-1.8M16.7 7.3l1.8-1.8" />
          <circle cx="12" cy="12" r="6.6" />
        </svg>
      );
  }
}
