/**
 * The Feed's own cards: this week, the timeline of wins, Bloom's pace and the
 * study tip. Every number comes from the student's journal (weekModel.ts,
 * activityModel.ts). The heart is a private "proud of this" mark kept on this
 * device, so nothing here pretends another person acted.
 */

import { useCallback, useState, type ReactNode } from "react";
import { hrefForTab } from "../../app/routes";
import { activityDays, type ActivityItem, type ActivityKind } from "./activityModel";
import { weekLines, type WeekModel } from "./weekModel";

const CHEER_KEY = "blueberry.feed.cheers.v1";

function readCheers(): ReadonlySet<string> {
  try {
    const raw = window.localStorage.getItem(CHEER_KEY);
    const parsed: unknown = raw === null ? [] : JSON.parse(raw);
    return new Set(Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : []);
  } catch {
    return new Set();
  }
}

/** The set of cheered post keys, persisted on this device only. */
function useCheers(): readonly [ReadonlySet<string>, (key: string) => void] {
  const [cheers, setCheers] = useState<ReadonlySet<string>>(readCheers);
  const toggle = useCallback((key: string) => {
    setCheers((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      try {
        window.localStorage.setItem(CHEER_KEY, JSON.stringify([...next]));
      } catch {
        /* storage blocked: the heart still works for this visit */
      }
      return next;
    });
  }, []);
  return [cheers, toggle] as const;
}

/* ----------------------------------------------------------- this week --- */

/** Seven dots, Sunday to Saturday. A quiet day is an empty dot and nothing calls it missed. */
function WeekStrip({ week }: { readonly week: WeekModel }) {
  const active = week.days.filter((day) => day.kind === "active").map((day) => day.name);
  return (
    <div className="fd-week" role="img" aria-label={active.length === 0 ? "No study days yet this week" : `Studied on ${active.join(", ")}`}>
      {week.days.map((day) => (
        <span key={day.date} className="fd-day" data-kind={day.kind} data-today={day.today ? "true" : "false"}>
          <span className="fd-day-letter">{day.name.charAt(0)}</span>
          <span className="fd-day-dot">
            {day.kind === "active" ? (
              <svg viewBox="0 0 24 24" focusable="false">
                <path d="M6 12.5l4 4 8-9" />
              </svg>
            ) : null}
          </span>
        </span>
      ))}
    </div>
  );
}

/** The recap: one big count, the others in a line under it, the days, then what the cards need next. */
export function WeekCard({ week, streak, nextCards }: { readonly week: WeekModel; readonly streak: number; readonly nextCards: string | null }) {
  const [lead, ...rest] = weekLines(week);
  return (
    <section className="fd-card" data-id="week" aria-labelledby="feed-week-title">
      <div className="fd-card-head">
        <h2 id="feed-week-title" className="feed-heading">This week</h2>
        {streak > 0 ? <span className="fd-streak">{streak} day streak</span> : null}
      </div>
      {lead === undefined ? (
        <p className="fd-text">{week.empty ? "A fresh week. Your first win lands here." : "You put study time in this week."}</p>
      ) : (
        <div>
          <p className="fd-lead">
            <b>{lead.n}</b> {lead.label}
          </p>
          {rest.length > 0 ? (
            <ul className="fd-counts">
              {rest.map((line) => (
                <li key={line.id}>
                  <b>{line.n}</b> {line.label}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      )}
      <WeekStrip week={week} />
      {nextCards !== null ? (
        <a href={hrefForTab("cards")} className="fd-link-row press">
          <span>{nextCards}</span>
          <span aria-hidden="true">›</span>
        </a>
      ) : null}
    </section>
  );
}

/* ------------------------------------------------------------ timeline --- */

/** How many wins show before "Show earlier wins". */
const FIRST_WINS = 8;

function Heart({ filled }: { readonly filled: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="size-6" aria-hidden="true" focusable="false">
      <path
        d="M12 20.5C5 15.4 3 12.2 3 9.1 3 6.6 4.9 4.8 7.2 4.8c1.9 0 3.7 1.1 4.8 3 1.1-1.9 2.9-3 4.8-3C19.1 4.8 21 6.6 21 9.1c0 3.1-2 6.3-9 11.4z"
        fill={filled ? "#ff5a7a" : "none"}
        stroke={filled ? "#c42a4d" : "currentColor"}
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** The student's own wins, one card like a notebook page, newest day first. */
export function Timeline({ items, today, artFor }: { readonly items: readonly ActivityItem[]; readonly today: string; readonly artFor: (kind: ActivityKind) => ReactNode }) {
  const [all, setAll] = useState(false);
  const [cheers, toggleCheer] = useCheers();
  if (items.length === 0) return null;
  const days = activityDays(all ? items : items.slice(0, FIRST_WINS), today);
  return (
    <section className="fd-timeline" aria-labelledby="feed-wins-title">
      <h2 id="feed-wins-title" className="feed-heading">Your wins</h2>
      <div className="fd-card fd-card--list">
        {days.map((day) => (
          <div key={day.date} className="fd-dayblock">
            <h3 className="fd-dayname">{day.label}</h3>
            <ul className="fd-wins">
              {day.items.map((item) => {
                const proud = cheers.has(item.key);
                return (
                  <li key={item.key} className="fd-win" data-kind={item.kind}>
                    <span className="fd-win-art" aria-hidden="true">{artFor(item.kind)}</span>
                    <span className="fd-text">{item.text}</span>
                    <button type="button" className="fd-heart press" aria-pressed={proud} aria-label={`Proud of this: ${item.text}`} onClick={() => toggleCheer(item.key)}>
                      <Heart filled={proud} />
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
      {!all && items.length > FIRST_WINS ? (
        <button type="button" className="fd-more press" onClick={() => setAll(true)}>
          Show earlier wins
        </button>
      ) : null}
    </section>
  );
}

/* --------------------------------------------------------- small cards --- */

/** Bloom's daily pace: the one rival every student has. Not a person, so nothing is pretended. */
const BLOOM_PACE_XP = 30;

export function RivalCard({ xpToday, avatar }: { readonly xpToday: number; readonly avatar: ReactNode }) {
  const pct = Math.min(100, Math.round((xpToday / BLOOM_PACE_XP) * 100));
  const ahead = xpToday >= BLOOM_PACE_XP;
  return (
    <section className="fd-card fd-card--small" data-id="rival" data-ahead={ahead ? "true" : "false"} aria-label="Beat Bloom today">
      <div className="fd-rival">
        <span className="fd-rival-avatar" aria-hidden="true">{avatar}</span>
        <div className="min-w-0 flex-1">
          <p className="fd-text">Beat Bloom today</p>
          <p className="fd-quiet">
            {ahead ? "You are ahead. Bloom wants a rematch tomorrow." : `You have ${xpToday} XP. Bloom studies ${BLOOM_PACE_XP} a day.`}
          </p>
        </div>
      </div>
      <div className="fd-race" role="img" aria-label={`You ${xpToday} XP, Bloom ${BLOOM_PACE_XP} XP`}>
        <span className="fd-race-fill" style={{ width: `${pct}%` }} />
      </div>
    </section>
  );
}

/** Study habits, not chemistry: nothing here needs a structure, so nothing is recalled. */
const TIPS: readonly string[] = [
  "Five minutes of cards beats an hour of re-reading.",
  "Say the answer out loud before you flip the card.",
  "Sleep on it. Cards you review tonight stick better by morning.",
  "Do the hard lesson first, while your head is fresh.",
  "Draw the arrow before you look. Wrong guesses teach the most.",
];

export function TipCard({ dayIndex }: { readonly dayIndex: number }) {
  const tip = TIPS[((dayIndex % TIPS.length) + TIPS.length) % TIPS.length] ?? "";
  return (
    <section className="fd-tip" aria-label="Study tip">
      <p className="fd-quiet">Study tip</p>
      <p className="fd-text">{tip}</p>
      <a href={hrefForTab("cards")} className="fd-tip-link">Open your cards</a>
    </section>
  );
}
