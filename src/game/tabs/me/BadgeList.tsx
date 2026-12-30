/**
 * The badges on Me: the three nearest their next step, and the rest behind one
 * tap (documentation/ACHIEVEMENTS.md, "The ladder that ships").
 *
 * One row says one thing: the badge, its three stars, how far to the next step,
 * and the hat the third step gives Bloom. The hat waits in grey, by name, until
 * it is earned. Then Bloom has it on, on a button that puts it on him for good.
 *
 * A row not finished yet is a link to where that badge is earned (badgeLinks.ts).
 *
 * BACK COMES BACK HERE. The open list and the row that was tapped are kept on
 * this page's own history entry, so Back opens the same list at the same row. A
 * new visit is a new entry without it, and starts with the closest three.
 *
 * NEWS LEADS. A badge that gained a star since the last look is at the top, so
 * a new hat and its Wear button are on screen when the student is told of it.
 */
import { Suspense, lazy, useEffect, useRef, useState, type MouseEvent, type Ref } from "react";
import { BlueberryMark } from "../../mascot/BlueberryMark";
import { pickHat, useWornHat } from "../../mascot/bloomHats";
import { HAT_NAMES } from "../../mascot/hats/hatNames";
import { DEVICE_BADGES, STEPS, closestFirst, newSince, stepsEarned, type Badge, type BadgeId, type Best } from "./badgeLadder";

// React.lazy: the same download BlueberryMark makes, so the hats come once.
const HatArt = lazy(() => import("../../mascot/hats/HatArt"));

/** Each badge's white mark, in the art's own 64 unit space. Circles and rounded shapes only. */
function Emblem({ id }: { readonly id: BadgeId }) {
  const line = { fill: "none", stroke: "#ffffff", strokeWidth: 4, strokeLinecap: "round", strokeLinejoin: "round" } as const;
  switch (id) {
    // A blueberry, star crown and all.
    case "fresh":
      return (
        <>
          <circle cx="32" cy="34" r="13" fill="#ffffff" />
          <path d="M32 23.5l1.9 3.7 4.1.6-3 2.9.7 4.1-3.7-1.9-3.7 1.9.7-4.1-3-2.9 4.1-.6z" fill="currentColor" />
        </>
      );
    // An electron pair and the arrow it moves along.
    case "bond":
      return (
        <>
          <circle cx="20" cy="37" r="3.2" fill="#ffffff" />
          <circle cx="20" cy="28" r="3.2" fill="#ffffff" />
          <path d="M26 26c5-8 16-6 17 9M37 31l6 5 5-6" {...line} />
        </>
      );
    case "gold":
      return <path d="M32 16l5 10.4 11.4 1.5-8.3 7.9 2 11.2L32 41.6 21.9 47l2-11.2-8.3-7.9L27 26.4z" fill="#ffffff" />;
    case "flip":
      return (
        <>
          <rect x="21" y="18" width="16" height="22" rx="3" fill="#ffffff" opacity="0.6" transform="rotate(-10 29 29)" />
          <rect x="27" y="19" width="16" height="22" rx="3" fill="#ffffff" transform="rotate(8 35 30)" />
        </>
      );
    // The hill on an energy diagram.
    case "activation":
      return <path d="M15 40h5c6 0 6-20 12-20s6 25 12 25h5" {...line} />;
    case "unboxing":
      return (
        <>
          <rect x="19" y="32" width="26" height="14" rx="3" fill="#ffffff" />
          <rect x="17" y="24" width="30" height="7" rx="2.5" fill="#ffffff" />
          <path d="M32 24c-9 0-9-9-4-8 3 .6 4 5 4 8zm0 0c9 0 9-9 4-8-3 .6-4 5-4 8z" {...line} strokeWidth="3" />
        </>
      );
    // Round again, and right this time.
    case "second":
      return <path d="M43 24a14 14 0 1 0 3 10M45 16v9h-9M26 34l5 5 8-10" {...line} />;
    case "steady":
      return (
        <>
          <rect x="18" y="20" width="28" height="26" rx="5" {...line} />
          <path d="M18 28h28M25 15v7M39 15v7" {...line} />
          <circle cx="32" cy="37" r="3.4" fill="#ffffff" />
        </>
      );
    // The main road, and the way off it.
    case "side":
      return (
        <>
          <path d="M23 47V17M23 38c0-9 6-10 14-10" {...line} />
          <circle cx="42" cy="28" r="5" fill="#ffffff" />
        </>
      );
    default:
      return (
        <>
          <circle cx="32" cy="32" r="7.5" fill="#ffffff" />
          <path d="M32 15v4M32 45v4M15 32h4M45 32h4M20 20l2.8 2.8M41.2 41.2L44 44M20 44l2.8-2.8M41.2 22.8L44 20" {...line} />
        </>
      );
  }
}

const HEX = "M32 4c2 0 3.6.5 5.3 1.5l15.4 8.9c3.3 1.9 5.3 5.4 5.3 9.2v17.8c0 3.8-2 7.3-5.3 9.2L37.3 59.5c-3.3 1.9-7.3 1.9-10.6 0L11.3 50.6C8 48.7 6 45.2 6 41.4V23.6c0-3.8 2-7.3 5.3-9.2l15.4-8.9C28.4 4.5 30 4 32 4z";
const STAR = "M12 1.8l3.1 6.4 7 .9-5.1 4.9 1.3 6.9L12 17.6l-6.3 3.3 1.3-6.9-5.1-4.9 7-.9z";

/** A filled star is solid and an open one is an outline, so the step shows without the colour. */
function Stars({ earned, fresh }: { readonly earned: number; readonly fresh: boolean }) {
  return (
    <span className="me-stars" aria-hidden>
      {Array.from({ length: STEPS }, (_unused, i) => (
        <svg key={i} viewBox="0 0 24 24" className="me-star" data-on={i < earned} data-new={fresh && i === earned - 1 ? "" : undefined}>
          <path d={STAR} />
        </svg>
      ))}
    </span>
  );
}

function Prize({ badge, worn }: { readonly badge: Badge; readonly worn: boolean }) {
  const { name } = HAT_NAMES[badge.hat];
  if (badge.earned < STEPS) {
    return (
      <span className="me-prize">
        {/* The sweatband's knot sticks out to the right, past the box the others share. */}
        <svg viewBox={badge.hat === "sweatband" ? "10 -8 52 38" : "8 -8 46 38"} className="me-prize-hat" aria-hidden focusable="false">
          <Suspense fallback={null}>
            <HatArt hat={badge.hat} loose />
          </Suspense>
        </svg>
        <span className="me-sr">Hat for the third star: </span>
        <span className="me-prize-name">{name}</span>
      </span>
    );
  }
  return (
    <button type="button" className="me-prize me-prize--key" aria-pressed={worn} aria-label={`Wear the ${name.toLowerCase()}`} onClick={() => pickHat(worn ? "none" : badge.hat)}>
      <span className="me-prize-mark" aria-hidden>
        <BlueberryMark eyes mood="happy" hat={badge.hat} />
      </span>
      <span aria-hidden>{worn ? "On" : "Wear"}</span>
    </button>
  );
}

function Row({ badge, href, fresh, worn, ref }: { readonly badge: Badge; readonly href: string; readonly fresh: boolean; readonly worn: boolean; readonly ref?: Ref<HTMLLIElement> | undefined }) {
  const done = badge.earned >= STEPS;
  const started = badge.earned > 0;
  const tint = started ? `var(--ic-${badge.colour})` : "var(--me-locked)";
  const count = `${badge.value.toLocaleString("en-US")}/${badge.target.toLocaleString("en-US")}`;
  const body = (
    <>
      <h3 className="me-badge-title">
        <span>
          {badge.title}
          <span className="me-sr">
            , {badge.earned} of {STEPS} stars
          </span>
        </span>
        {done ? null : (
          <svg viewBox="0 0 12 20" className="me-badge-chevron" aria-hidden focusable="false">
            <path d="M2 2l8 8-8 8" />
          </svg>
        )}
      </h3>
      <div className="me-badge-track">
        <div className="me-meter" data-tone={badge.colour} aria-hidden>
          <span style={{ transform: `scaleX(${badge.value / badge.target})` }} />
        </div>
        {done ? null : <span className="me-badge-count">{count}</span>}
      </div>
      <p className="me-badge-line">{done ? `${HAT_NAMES[badge.hat].name} earned` : badge.line}</p>
    </>
  );
  return (
    <li className="me-badge" data-badge={badge.id} ref={ref} tabIndex={-1}>
      <div className="me-badge-art">
        <svg viewBox="0 0 64 72" aria-hidden style={{ color: tint }}>
          <path d={HEX} fill={started ? `var(--ic-${badge.colour}-lip)` : "var(--me-locked-lip)"} transform="translate(0 6)" />
          <path d={HEX} fill={tint} />
          <Emblem id={badge.id} />
        </svg>
        <Stars earned={badge.earned} fresh={fresh} />
      </div>
      {done ? (
        <div className="me-badge-body">{body}</div>
      ) : (
        <a className="me-badge-body me-badge-go" href={href}>
          {body}
        </a>
      )}
      <Prize badge={badge} worn={worn} />
    </li>
  );
}

/** Where the student was: the list open or not, and the row they left by with how far down the window it sat. */
interface Place {
  readonly all: boolean;
  readonly row?: string | undefined;
  readonly top?: number;
}
const PLACE = "meBadges";
const readPlace = (): Place | undefined => (window.history.state as { [PLACE]?: Place } | null)?.[PLACE];
const keepPlace = (place: Place) => window.history.replaceState({ ...(window.history.state as object | null), [PLACE]: place }, "");

/** "Fresh Picked", "Fresh Picked and Unboxing", "Fresh Picked, Unboxing and 2 more". */
export function namesOf(badges: readonly Badge[]): string {
  const [first, second, ...more] = badges.map((badge) => badge.title);
  if (second === undefined) return first ?? "";
  return more.length === 0 ? `${first} and ${second}` : `${first}, ${second} and ${more.length} more`;
}

/** " Bloom has a new hat.", or nothing when no badge in the news is finished. */
function hatNews(news: readonly Badge[]): string {
  const hats = news.filter((badge) => badge.earned >= STEPS).length;
  return hats === 0 ? "" : hats === 1 ? " Bloom has a new hat." : ` Bloom has ${hats} new hats.`;
}

/** Says which of the rows on screen are counted from this device alone. Empty when none are. */
function deviceNote(shown: readonly Badge[]): string {
  const names = shown.filter((badge) => DEVICE_BADGES.has(badge.id) && badge.earned < STEPS).map((badge) => badge.title);
  if (names.length === 0) return "";
  return names.length === 1 ? ` ${names[0]} counts on this device only.` : ` ${names.slice(0, -1).join(", ")} and ${names.at(-1)} count on this device only.`;
}

export function BadgeList({ badges, links, seen, onSeen }: { readonly badges: readonly Badge[]; readonly links: Readonly<Record<BadgeId, string>>; readonly seen: Best["steps"] | null; readonly onSeen: () => void }) {
  const [place] = useState(readPlace);
  const [all, setAll] = useState(place?.all ?? false);
  const worn = useWornHat();
  // What had been seen when the ladder opened. It holds still, so the news stays up for this look and is gone the next.
  const [before] = useState(seen);
  const news = newSince(badges, before);
  const { closest, rest } = closestFirst(badges, news);
  const stars = stepsEarned(badges);
  // Runs when the ladder is first on screen, and again if a star lands while it is: from then on they are old news.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(onSeen, [stars]);

  const firstMore = useRef<HTMLLIElement>(null);
  const moreKey = useRef<HTMLButtonElement>(null);
  const tapped = useRef(false);
  // The new rows land above the button. Focus goes to the first of them, so Tab walks on through the rows, not past
  // them. On the way back the button has moved up the page, so it is brought into view.
  useEffect(() => {
    if (!tapped.current) return;
    if (all) firstMore.current?.focus();
    else moreKey.current?.scrollIntoView?.({ block: "nearest" });
  }, [all]);

  const list = useRef<HTMLUListElement>(null);
  // Back from a badge. On the next task, because Me and the site both go to the top of the page after this has run.
  // The row is put back where it sat, not the page, as the closest three may have changed places. If a star was won
  // on the trip, the page stays at the top, where the news is.
  useEffect(() => {
    if (place?.row === undefined) return;
    const back = window.setTimeout(() => {
      const left = list.current?.querySelector<HTMLElement>(`[data-badge="${place.row}"]`);
      if (left == null) return;
      if (news.length === 0) window.scrollBy(0, left.getBoundingClientRect().top - (place.top ?? 0));
      (left.querySelector("a") ?? left).focus({ preventScroll: true });
    }, 0);
    return () => window.clearTimeout(back);
    // Once, when the ladder opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  /** Runs before the link is followed, so the place lands on this page's own entry. */
  const leave = (event: MouseEvent) => {
    const left = (event.target as Element).closest("a")?.closest("li");
    if (left != null) keepPlace({ all, row: left.dataset["badge"], top: left.getBoundingClientRect().top });
  };

  const row = (badge: Badge, ref?: Ref<HTMLLIElement>) => <Row key={badge.id} ref={ref} badge={badge} href={links[badge.id]} fresh={news.some((one) => one.id === badge.id)} worn={worn === badge.hat} />;
  return (
    <section className="me-card me-slot-badges" aria-labelledby="me-badges-title">
      <div className="me-badges-head">
        <h2 id="me-badges-title" className="me-h2">
          {all ? "All badges" : news.length > 0 ? "Badges" : "Closest badges"}
        </h2>
        <span className="me-badge-count">
          {stars}/{badges.length * STEPS} stars
        </span>
      </div>
      {news.length > 0 ? (
        <p className="me-badges-new">
          New {news.length === 1 ? "star" : "stars"}: {namesOf(news)}.{hatNews(news)}
        </p>
      ) : null}
      <ul className="me-badges m-0 list-none p-0" id="me-badges-list" ref={list} onClick={leave}>
        {closest.map((badge) => row(badge))}
        {all ? rest.map((badge, i) => row(badge, i === 0 ? firstMore : undefined)) : null}
      </ul>
      <button
        ref={moreKey}
        type="button"
        className="btn3d btn3d--ghost me-badges-more"
        aria-expanded={all}
        aria-controls="me-badges-list"
        onClick={() => {
          tapped.current = true;
          setAll(!all);
          keepPlace({ all: !all });
        }}
      >
        {all ? "Show fewer" : `See all ${badges.length} badges`}
      </button>
      <p className="me-badges-note">
        The third star gives Bloom a hat.{all ? " Stars are yours for good." : ""}
        {deviceNote(all ? badges : closest)}
      </p>
    </section>
  );
}
