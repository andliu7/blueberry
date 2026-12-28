/**
 * The study timer's row in Settings: what it is set to, and a way in.
 *
 * The timer itself is a header tool (tabs/focus/FocusTab.tsx, the same card as
 * the site's) and its settings (focus length, break length, the 20-20-20 eye
 * rest, sound) are changed there, where
 * the clock is, so there is one place to change them. This row is the second
 * door the owner asked for (28 Oct: "one of the tools in the toolbar and
 * settings"): it states the current setup and links to the timer's page.
 */
import { hrefForTab } from "../app/routes";
import { useFocus } from "../tabs/focus/FocusProvider";
import { EYE_OFF } from "@/lib/useFocusTimer";
import { isOpenEnded } from "@/lib/focusSession";

export function FocusSetting() {
  const t = useFocus();
  const { focusMinutes, breakMinutes, eyeEveryMinutes } = t.settings;
  const eye = eyeEveryMinutes < EYE_OFF ? `eye rest every ${eyeEveryMinutes} min` : "eye rest off";
  return (
    <a href={hrefForTab("focus")} className="me-row" data-focus-setting>
      <span className="me-row-text">
        <span className="me-row-title">Focus timer</span>
        <span className="me-row-detail">
          {isOpenEnded(focusMinutes * 60_000) ? "Stopwatch" : `${focusMinutes} min focus`}, {breakMinutes} min break, {eye}
        </span>
      </span>
      {/* The same drawn chevron as every other settings row. A "›" text glyph
          rendered at body size and read as a speck beside them (19 Nov). */}
      <span className="me-row-chevron" aria-hidden>
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden className="me-chev">
          <path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
    </a>
  );
}

export default FocusSetting;
