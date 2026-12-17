/**
 * Admin settings: "#/app/admin/settings". Staff only; mounted from AdminViewer inside the admin
 * shell, which App.tsx renders only behind AdminGate.
 *
 * The owner's reference (10 Dec, a 21st.dev sales dashboard) lent the PATTERN, not the code:
 * a list of sections (a column on desktop, a sideways row of tabs on a phone), each section a
 * few grouped cards of rows (label, one help line, the control on the right), and a save bar
 * that slides up only while something is changed. Save applies the draft, Discard throws it
 * away, and a toast says it worked. Design note: documentation/designs/admin-settings-corbel.md.
 *
 * Only settings that already exist, or pure local preferences. Nothing here writes to the
 * server: roles, team and alerts are shown as they are, read only.
 *
 * Points to: src/lib/AuthContext.tsx (who is signed in and their role), src/lib/sitePrefs.ts
 * (page look, reduce motion, the usage stats switch), src/lib/motionPref.ts,
 * src/lib/analytics.ts (stats consent), settingsDraft.ts (what counts as a change),
 * ../app/routes.ts (the link to the app's own settings), adminSettings.css (the look).
 * Used by: AdminViewer.tsx, which shows it when the address ends in /settings.
 * Stored in: this browser's localStorage. "bb-admin-nav" and "bb-admin-board-view" are
 * written here. The look, motion and stats choices are saved by the lib files above.
 */
import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { KeyboardEvent, ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Bell, Check, ChevronRight, Palette, User, Users } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import { LOOKS, chooseLook, setReducedMotion, useLook, useUsageStatsSwitch, type Look } from "@/lib/sitePrefs";
import { useReducedMotionPref } from "@/lib/motionPref";
import { setAnalyticsConsent } from "@/lib/analytics";
import { hrefForSettingsFromAdmin } from "../app/routes";
import {
  BOARD_VIEW_KEY,
  NAV_KEY,
  changeLabel,
  changedKeys,
  readBoardView,
  type AdminSettingsValues,
  type BoardView,
} from "./settingsDraft";
import "./adminSettings.css";

/** SideNav listens for this and re-reads its collapsed state (AdminHome.tsx). */
export const NAV_PREF_EVENT = "bb-admin-nav-change";

// The four sections in the list on the left (a row of tabs on a phone).
const SECTIONS = [
  { id: "profile", label: "Profile", Icon: User },
  { id: "appearance", label: "Appearance", Icon: Palette },
  { id: "notifications", label: "Notifications", Icon: Bell },
  { id: "team", label: "Team", Icon: Users },
] as const;
type SectionId = (typeof SECTIONS)[number]["id"];

// Read from localStorage whether the admin sidebar is set to start collapsed.
// Blocked storage reads as open.
function readNavCollapsed(): boolean {
  try {
    return window.localStorage.getItem(NAV_KEY) === "collapsed";
  } catch {
    return false;
  }
}

// Save one value to localStorage. If the browser blocks storage, do nothing.
function writeLocal(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* a private window: the choice lasts this visit */
  }
}

/* ------------------------------------------------------------------ controls */

// One settings row: a label and a help line on the left, the control on the right.
function Row({ label, help, control, htmlFor }: { label: string; help?: string; control: ReactNode; htmlFor?: string }) {
  const helpId = useId();
  return (
    <div className="as-row">
      <div className="as-row__text">
        {htmlFor ? (
          <label className="as-row__label" htmlFor={htmlFor}>
            {label}
          </label>
        ) : (
          <span className="as-row__label">{label}</span>
        )}
        {help ? (
          <span className="as-row__help" id={helpId}>
            {help}
          </span>
        ) : null}
      </div>
      <div className="as-row__control">{control}</div>
    </div>
  );
}

// An on/off switch. It only reports the flip; the page decides what that means.
function Switch({ on, label, onChange }: { on: boolean; label: string; onChange: (next: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} className="as-switch" onClick={() => onChange(!on)}>
      <span className="as-switch__knob" aria-hidden />
    </button>
  );
}

// A row of buttons where exactly one is chosen (for example Board or Calendar).
function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: readonly { id: T; label: string }[]; onChange: (next: T) => void }) {
  return (
    <div className="as-seg" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.id} type="button" aria-pressed={value === o.id} onClick={() => onChange(o.id)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

// A titled card that holds a few rows.
function Group({ title, lede, children }: { title: string; lede?: string; children: ReactNode }) {
  const id = useId();
  return (
    <section className="as-group" aria-labelledby={id}>
      <header className="as-group__head">
        <h3 id={id}>{title}</h3>
        {lede ? <p>{lede}</p> : null}
      </header>
      <div className="as-group__rows">{children}</div>
    </section>
  );
}

/* ------------------------------------------------------------------ section nav */

// The list of sections. Arrow keys, Home and End move between them.
function SectionNav({ active, onSelect, idBase }: { active: SectionId; onSelect: (id: SectionId) => void; idBase: string }) {
  const listRef = useRef<HTMLDivElement>(null);
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const at = SECTIONS.findIndex((s) => s.id === active);
    let next = -1;
    if (e.key === "ArrowDown" || e.key === "ArrowRight") next = (at + 1) % SECTIONS.length;
    else if (e.key === "ArrowUp" || e.key === "ArrowLeft") next = (at - 1 + SECTIONS.length) % SECTIONS.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = SECTIONS.length - 1;
    if (next < 0) return;
    e.preventDefault();
    onSelect(SECTIONS[next]!.id);
    listRef.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
  };
  return (
    <div ref={listRef} className="as-nav" role="tablist" aria-label="Settings sections" aria-orientation="vertical" onKeyDown={onKey}>
      {SECTIONS.map(({ id, label, Icon }) => (
        <button
          key={id}
          type="button"
          role="tab"
          id={`${idBase}-tab-${id}`}
          aria-selected={active === id}
          aria-controls={`${idBase}-panel`}
          tabIndex={active === id ? 0 : -1}
          className="as-nav__tab"
          onClick={() => onSelect(id)}
        >
          <Icon size={18} aria-hidden />
          <span>{label}</span>
        </button>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ page */

/**
 * The settings page. It holds two copies of the settings: `saved` (what is really stored) and
 * `draft` (what the switches show). The save bar appears while the two differ.
 */
export default function AdminSettings() {
  const { user, role, profileName } = useAuth();
  const idBase = useId();
  const reduced = useReducedMotionPref();
  const [look] = useLook();
  const [usageStats] = useUsageStatsSwitch();
  // The two admin-only preferences live in localStorage; kept in state so Save can refresh them.
  const [local, setLocal] = useState(() => ({ navCollapsed: readNavCollapsed(), boardView: readBoardView() }));

  // The stored values, gathered from their homes: look and stats from sitePrefs, motion from
  // motionPref, and the two admin ones from localStorage.
  const saved: AdminSettingsValues = useMemo(
    () => ({ look, reduceMotion: reduced, navCollapsed: local.navCollapsed, boardView: local.boardView, usageStats }),
    [look, reduced, local, usageStats],
  );
  // The copy the controls edit. Nothing is stored until Save.
  const [draft, setDraft] = useState<AdminSettingsValues>(saved);
  const changed = changedKeys(saved, draft);
  const dirty = changed.length > 0;
  const [section, setSection] = useState<SectionId>("profile");
  const [toast, setToast] = useState<string | null>(null);

  // A clean page follows the stored values when they move elsewhere (the footer's switches,
  // another tab). A dirty page keeps the draft: the save bar is the one place it goes.
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;
  useEffect(() => {
    if (!dirtyRef.current) setDraft(saved);
  }, [saved]);

  // Closing the tab with a change waiting asks first.
  useEffect(() => {
    if (!dirty) return;
    const onLeave = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onLeave);
    return () => window.removeEventListener("beforeunload", onLeave);
  }, [dirty]);

  // The saved message hides itself after 2.6 seconds.
  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Change one setting in the draft.
  const set = <K extends keyof AdminSettingsValues>(key: K, value: AdminSettingsValues[K]) => setDraft((d) => ({ ...d, [key]: value }));

  // Save: write each changed setting to its own home. If the sidebar setting changed, send the
  // NAV_PREF_EVENT event so the sidebar (AdminHome.tsx) updates at once. Then show the message.
  const save = () => {
    if (draft.look !== saved.look) chooseLook(draft.look);
    if (draft.reduceMotion !== saved.reduceMotion) setReducedMotion(draft.reduceMotion);
    if (draft.usageStats !== saved.usageStats) setAnalyticsConsent(draft.usageStats ? "granted" : "declined");
    if (draft.navCollapsed !== saved.navCollapsed) {
      writeLocal(NAV_KEY, draft.navCollapsed ? "collapsed" : "open");
      window.dispatchEvent(new Event(NAV_PREF_EVENT));
    }
    if (draft.boardView !== saved.boardView) writeLocal(BOARD_VIEW_KEY, draft.boardView);
    setLocal({ navCollapsed: draft.navCollapsed, boardView: draft.boardView });
    setToast(changed.length === 1 ? "Setting saved" : "Settings saved");
  };
  // Discard: throw the draft away and show the stored values again.
  const discard = () => setDraft(saved);

  // What the Profile section shows. All of it comes from the sign-in (AuthContext) and is read only.
  const name = profileName ?? user?.user_metadata?.full_name ?? null;
  const email = user?.email ?? null;
  const roleWord = role === "owner" ? "Owner" : role === "admin" ? "Admin" : "Not staff (dev machine)";
  const initial = (name ?? email ?? "?").trim().charAt(0).toUpperCase() || "?";

  // How the save bar comes in: it slides up, or just fades when reduce motion is on.
  const slide = reduced ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } } : { initial: { y: "120%" }, animate: { y: 0 }, exit: { y: "120%" } };

  return (
    <div className={`as${dirty ? " is-dirty" : ""}`}>
      <header className="ah-page-head">
        <h1 className="ah-page-title">Settings</h1>
      </header>
      <p className="as-sub">Your admin preferences on this device. Nothing changes until you press Save.</p>

      <div className="as-layout">
        <SectionNav active={section} onSelect={setSection} idBase={idBase} />

        <div className="as-panel" role="tabpanel" id={`${idBase}-panel`} aria-labelledby={`${idBase}-tab-${section}`} tabIndex={0}>
          {section === "profile" ? (
            <>
              <Group title="Your account" lede="From your sign-in. Change your name or photo with Google.">
                <div className="as-profile">
                  <span className="as-avatar" aria-hidden>
                    {initial}
                  </span>
                  <div className="as-profile__text">
                    <p className="as-profile__name">{name ?? "No name on the account"}</p>
                    <p className="as-profile__email">{email ?? "Not signed in"}</p>
                  </div>
                  <span className="as-chip">{roleWord}</span>
                </div>
              </Group>
              <Group title="The app" lede="Your goals, exam date, language and lesson settings live in the app.">
                <a className="as-row as-row--link" href={hrefForSettingsFromAdmin()}>
                  <span className="as-row__text">
                    <span className="as-row__label">App settings</span>
                    <span className="as-row__help">Goals, language, pKa table, syllabus, reference decks</span>
                  </span>
                  <ChevronRight size={20} aria-hidden className="as-row__chev" />
                </a>
              </Group>
            </>
          ) : null}

          {section === "appearance" ? (
            <>
              <Group title="Look and motion" lede="The same choices as the site footer, for this browser.">
                <Row label="Page look" help="The ground behind every page" control={<Segmented<Look> label="Page look" value={draft.look} options={LOOKS} onChange={(v) => set("look", v)} />} />
                <Row label="Reduce motion" help="Fewer slides and count-ups" control={<Switch label="Reduce motion" on={draft.reduceMotion} onChange={(v) => set("reduceMotion", v)} />} />
              </Group>
              <Group title="Admin layout">
                <Row label="Hide the admin menu" help="Desktop only: the sidebar shows icons alone" control={<Switch label="Hide the admin menu" on={draft.navCollapsed} onChange={(v) => set("navCollapsed", v)} />} />
                <Row
                  label="Tasks open on"
                  help="The view the task board starts in"
                  control={
                    <Segmented<BoardView>
                      label="Tasks open on"
                      value={draft.boardView}
                      options={[
                        { id: "board", label: "Board" },
                        { id: "calendar", label: "Calendar" },
                      ]}
                      onChange={(v) => set("boardView", v)}
                    />
                  }
                />
              </Group>
            </>
          ) : null}

          {section === "notifications" ? (
            <>
              <Group title="Data" lede="What this browser sends.">
                <Row label="Share usage stats" help="First-party only. Off forgets what this device kept" control={<Switch label="Share usage stats" on={draft.usageStats} onChange={(v) => set("usageStats", v)} />} />
              </Group>
              <Group title="Alerts">
                <p className="as-empty">Email and push alerts for staff are not built yet, so there is nothing to switch here.</p>
              </Group>
            </>
          ) : null}

          {section === "team" ? (
            <Group title="Staff" lede="Who can open the admin.">
              <Row label="Your role" help="Read from your profile on the server" control={<span className="as-chip">{roleWord}</span>} />
              <p className="as-empty">
                Owner and admin roles are set on the profile row in Supabase. This page cannot change them, so a role cannot be granted from a browser.
              </p>
            </Group>
          ) : null}
        </div>
      </div>

      <AnimatePresence>
        {dirty ? (
          <motion.div key="bar" className="as-savebar" role="region" aria-label="Unsaved changes" transition={{ type: "spring", stiffness: 520, damping: 40 }} {...slide}>
            <p className="as-savebar__text">{changeLabel(changed.length)}</p>
            <div className="as-savebar__acts">
              <button type="button" className="as-btn as-btn--ghost" onClick={discard}>
                Discard
              </button>
              <button type="button" className="as-btn as-btn--primary" onClick={save}>
                Save
              </button>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <div className="as-toast-slot" role="status" aria-live="polite">
        <AnimatePresence>
          {toast ? (
            <motion.p key={toast} className="as-toast" initial={{ opacity: 0, y: reduced ? 0 : 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
              <Check size={18} aria-hidden /> {toast}
            </motion.p>
          ) : null}
        </AnimatePresence>
      </div>
    </div>
  );
}
