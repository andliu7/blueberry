# Admin settings, Corbel and Fernly patterns (10 Dec 2026)

Owner, 10 Dec: "I'd like to adapt our admin settings to this" (a 21st.dev sales dashboard,
"Corbel") and "oh this too especially for the app" (a project dashboard, "Fernly"). We take
the PATTERNS only. No code, branding, fonts or colours from either: Blueberry tokens
(primary #2742a5, lavender ground, Nunito / system font), lucide icons, `motion` for the one
slide-up.

## What exists today

- The admin has no settings page of its own. The sidebar's Settings link opens the app's
  Me > Settings (`hrefForSettingsFromAdmin()`, back key returns to the admin; pinned by
  `src/game/test/adminNav.test.ts`). Those settings save the moment you flip them.
- The admin shell is `SideNav` + `AdminShell` in `src/game/admin/AdminHome.tsx`. Desktop
  (900px and up): a collapsible left sidebar. Phone: the same nav becomes a sideways
  scrolling strip pinned to the TOP. There is no bottom tab bar.
- The task board (`TaskBoard.tsx`) has Board and Projects views, drag and drop, keyboard
  moves, and small left/right arrows per card. No calendar, no one-tap "move to" list.

## What changes

1. **New page `#/app/admin/settings`** (`AdminSettings.tsx`, `adminSettings.css`), inside the
   admin shell, so the sidebar stays. Corbel's layout:
   - a section list down the left on desktop, a sideways row of tabs on a phone;
   - each section is grouped cards of rows: label, one help line, the control on the right;
   - switches and segmented choices are DRAFTS. Nothing applies until **Save**;
   - a save bar slides up from the bottom only while the draft differs from what is saved
     (Save / Discard), and a toast says "Settings saved";
   - leaving with unsaved changes asks first (beforeunload).
2. **Only settings that already exist, or pure local preferences.** No server feature invented.
   | Section | Row | Where it is stored |
   |---|---|---|
   | Profile | Name, email, role | read only, from sign-in (`useAuth`) |
   | Profile | App settings (goals, language, lessons) | link to the existing Me > Settings |
   | Appearance | Page look: Clouds / Lavender / Dark | `chooseLook` in `src/lib/sitePrefs.ts` (existing) |
   | Appearance | Reduce motion | `setReducedMotion` (existing) |
   | Appearance | Start with the admin menu hidden | `bb-admin-nav` (the sidebar's existing key) |
   | Appearance | Task board opens on: Board / Calendar | NEW local key `bb-admin-board-view` |
   | Notifications | Share usage stats | `setAnalyticsConsent` (existing) |
   | Notifications | Email / push alerts for staff | not built; said so plainly, no fake switch |
   | Team | Who is staff and how | read only: roles come from `profiles.role` on the server |
   The dirty check is a pure module (`settingsDraft.ts`) so it can be tested alone.
3. **Phone bottom dock (Corbel + Fernly).** Below 900px the top strip is replaced by a dock
   fixed to the bottom: Home, Learners, Tasks, Lessons, and More. More opens a bottom sheet
   with Activity, Bloom, Settings, Open the app. Desktop sidebar unchanged.
   (`AdminDock.tsx`, `adminDock.css`; `SideNav` renders it.)
4. **Task board, two Fernly additions, in NEW files:**
   - `BoardCalendar.tsx`: a third view tab, "Calendar": a month grid with each card on its
     due date, previous / next month, a "No date" tray count, late cards marked. Bucketing is
     pure (`calendarModel.ts`).
   - `MoveToMenu.tsx`: a "Move to" button on each card opening a small menu (To do / Doing /
     Done, current one marked). Arrow keys, Enter, Escape. The keyboard and phone answer to drag.
   `TaskBoard.tsx` gets only: two imports, a `calendar` entry in VIEWS, the view's start value
   read from the new preference, a 6 line wrapper that hands the board's cards to the calendar,
   and one `<MoveToMenu>` line in the card's action row. The store, sync and data shape are not
   touched (another run is editing `boardSync.ts`).

## What stays

- Staff gate exactly as now: the page mounts from `AdminViewer`, which App.tsx renders only
  behind AdminGate.
- Me > Settings, its live-save behaviour, and its "Back to admin" key.
- The board's data, storage, sync, drag and keyboard moves.

## Files

New: `src/game/admin/AdminSettings.tsx`, `adminSettings.css`, `settingsDraft.ts`,
`AdminDock.tsx`, `adminDock.css`, `BoardCalendar.tsx`, `calendarModel.ts`, `MoveToMenu.tsx`,
`boardCalendar.css`, tests `src/game/test/adminSettingsCorbel.test.ts(x)`.
Edited: `AdminViewer.tsx` (one route branch), `AdminHome.tsx` (`SideNav`: Settings now opens
the admin page; renders the dock), `TaskBoard.tsx` (minimal, above),
`src/lib/useDocumentTitle.ts` (one row), `src/game/test/adminNav.test.ts` (the Settings pin
moves to the new page, which links to the app settings).

## Owner decisions

- The sidebar's Settings now opens the admin settings page, and the app settings are one row
  inside it. Keep, or keep Settings pointing at the app settings and add "Admin settings"?
- Notifications has nothing real to switch yet. Build staff email alerts (needs an Edge
  Function), or drop the section?
- Team is read only. Inviting staff from here would need a server function and an RLS-safe
  role write; not built.
