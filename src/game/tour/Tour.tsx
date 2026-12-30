/**
 * What the tour draws: the "Want a 1-minute tour?" ask, and the five coach
 * cards. Lazy (TourHost.tsx loads it), so a student who never sees the tour
 * never downloads it.
 *
 * The spotlight is one box over the real control with a huge shadow around
 * it, so the rest of the screen dims and the control shows through untouched.
 * A clear layer under it catches stray taps, so nothing behind moves while
 * Bloom is talking. The card holds focus: Tab cycles its buttons, Escape
 * leaves, the arrow keys step.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";
import { Berry } from "../mascot/Berry";
import { TOUR_OFFER_BODY, TOUR_OFFER_TITLE, TOUR_STOPS, placeCard, tourKeyAction, tourOnRail, tourStopView, type Box, type CardPlace, type TourStopView } from "./tourModel";
import "./tour.css";

/** Space between the control and the edge of its lit window. */
const HALO = 6;

function sameBox(a: Box | null, b: Box | null): boolean {
  if (a === null || b === null) return a === b;
  return a.top === b.top && a.left === b.left && a.width === b.width && a.height === b.height;
}

function sameBoxes(a: readonly Box[], b: readonly Box[]): boolean {
  return a.length === b.length && a.every((box, i) => sameBox(box, b[i]!));
}

/**
 * The boxes of every control the selector names that is drawn on screen, in page
 * order. Empty when none is drawn (hidden, or not mounted yet).
 */
function measure(selector: string): Box[] {
  const boxes: Box[] = [];
  for (const node of Array.from(document.querySelectorAll(selector))) {
    const rect = node.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) continue;
    // Kept a few px inside the screen, so the ring is never cut off at an edge.
    const inset = 4;
    const top = Math.max(inset, rect.top - HALO);
    const left = Math.max(inset, rect.left - HALO);
    const bottom = Math.min(window.innerHeight - inset, rect.bottom + HALO);
    const right = Math.min(window.innerWidth - inset, rect.right + HALO);
    boxes.push({ top, left, width: right - left, height: bottom - top });
  }
  return boxes;
}

/** Keeps Tab inside the card: from the last button back to the first, and the other way. */
function holdFocus(event: ReactKeyboardEvent<HTMLElement>) {
  if (event.key !== "Tab") return;
  const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLElement>("button:not([disabled])"));
  if (buttons.length === 0) return;
  const first = buttons[0]!;
  const last = buttons[buttons.length - 1]!;
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

/** One stop as TourStops draws it: the app tour's rows, or the path tour's (PathTour.tsx). */
export interface DrawnStop extends TourStopView {
  readonly id: string;
  readonly rail?: TourStopView;
  /** Light only the first match: the path has many lessons, and one is enough. */
  readonly firstOnly?: boolean;
  /** Small drawn copies of what the stop is about, over its sentence. */
  readonly art?: ReactNode;
}

/* -------------------------------------------------------------- the ask -- */

export function TourOffer({
  title = TOUR_OFFER_TITLE,
  body = TOUR_OFFER_BODY,
  decline = "Not now",
  reducedMotion,
  onAccept,
  onDecline,
}: {
  readonly title?: string;
  readonly body?: string;
  readonly decline?: string;
  readonly reducedMotion: boolean;
  readonly onAccept: () => void;
  readonly onDecline: () => void;
}) {
  const yes = useRef<HTMLButtonElement>(null);
  useEffect(() => yes.current?.focus(), []);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onDecline();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onDecline]);

  return (
    <div className="tour-root" data-tour="offer" data-reduced-motion={reducedMotion ? "" : undefined}>
      <div className="tour-scrim" aria-hidden />
      <section className="tour-offer" role="dialog" aria-modal="true" aria-labelledby="tour-offer-title" aria-describedby="tour-offer-body" onKeyDown={holdFocus}>
        <Berry className="tour-offer__berry" mood="happy" behaviour="bounce" reducedMotion={reducedMotion} sizePx={88} />
        <div className="tour-bubble tour-bubble--up">
          <h2 className="tour-title" id="tour-offer-title">
            {title}
          </h2>
          <p className="tour-body" id="tour-offer-body">
            {body}
          </p>
        </div>
        <div className="tour-offer__actions">
          <button ref={yes} type="button" className="btn3d btn3d--primary btn3d--block" onClick={onAccept}>
            Show me
          </button>
          <button type="button" className="tour-link" onClick={onDecline}>
            {decline}
          </button>
        </div>
      </section>
    </div>
  );
}

/* ------------------------------------------------------------- the tour -- */

export function TourStops({
  stops = TOUR_STOPS,
  stop,
  moving = false,
  reducedMotion,
  onStep,
  onSkip,
  onFinish,
}: {
  readonly stops?: readonly DrawnStop[];
  readonly stop: number;
  /** The page is still scrolling to this stop: the card waits at the bottom, and the page shows with nothing lit. */
  readonly moving?: boolean;
  readonly reducedMotion: boolean;
  readonly onStep: (to: number) => void;
  readonly onSkip: () => void;
  readonly onFinish: () => void;
}) {
  const stopRow = stops[stop] ?? stops[0]!;
  // A computer or iPad shows some stops differently (the rail holds Shop and Settings).
  const [onRail, setOnRail] = useState(tourOnRail);
  const current = { id: stopRow.id, ...tourStopView(stopRow, onRail) };
  const firstOnly = stopRow.firstOnly === true;
  const last = stop === stops.length - 1;
  const [targets, setTargets] = useState<readonly Box[]>([]);
  // The card is placed against the first lit control.
  const target = moving ? null : (targets[0] ?? null);
  const [place, setPlace] = useState<CardPlace | null>(null);
  const card = useRef<HTMLElement>(null);
  const next = useRef<HTMLButtonElement>(null);

  const forward = useCallback(() => (last ? onFinish() : onStep(stop + 1)), [last, onFinish, onStep, stop]);
  const back = useCallback(() => {
    if (stop > 0) onStep(stop - 1);
  }, [onStep, stop]);

  // Find the lit control, and keep finding it: the page behind changes under
  // the tour, a rotation moves the bar, and a tab's chunk can still be loading.
  useEffect(() => {
    const update = () => {
      setOnRail(tourOnRail());
      setTargets((was) => {
        const all = measure(current.target);
        const now = firstOnly ? all.slice(0, 1) : all;
        return sameBoxes(was, now) ? was : now;
      });
    };
    update();
    const timer = window.setInterval(update, 250);
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [current.target, firstOnly]);

  // Place the card once its own size is known, so it never covers the control.
  useLayoutEffect(() => {
    const node = card.current;
    if (node === null) return;
    const size = { width: node.offsetWidth, height: node.offsetHeight };
    setPlace(placeCard(target, { width: window.innerWidth, height: window.innerHeight }, size));
  }, [target, stop]);

  // Each new stop puts the keyboard on its main button. Not before the card is
  // placed: it is hidden until then, and a hidden button cannot take focus.
  const placed = place !== null;
  useEffect(() => next.current?.focus(), [stop, placed]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const action = tourKeyAction(event.key);
      if (action === null) return;
      event.preventDefault();
      event.stopPropagation();
      if (action === "skip") onSkip();
      else if (action === "next") forward();
      else back();
    };
    // Capture, so the page behind never also hears the arrow or the Escape.
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [back, forward, onSkip]);

  return (
    <div className="tour-root" data-tour="run" data-tour-stop={current.id} data-moving={moving ? "" : undefined} data-reduced-motion={reducedMotion ? "" : undefined}>
      <div className="tour-catch" aria-hidden />
      {target === null ? (
        <div className="tour-scrim" aria-hidden />
      ) : targets.length === 1 ? (
        <div className="tour-spot" aria-hidden style={{ top: target.top, left: target.left, width: target.width, height: target.height }} />
      ) : (
        // Two or more lit controls: one dimmed sheet with a window cut for each, so
        // neither window darkens the other the way two shadowed spots would.
        <svg className="tour-spots" aria-hidden width="100%" height="100%">
          <defs>
            <mask id="tour-spots-mask">
              <rect width="100%" height="100%" fill="white" />
              {targets.map((box) => (
                <rect key={`${box.top},${box.left}`} x={box.left} y={box.top} width={box.width} height={box.height} rx={18} fill="black" />
              ))}
            </mask>
          </defs>
          <rect className="tour-spots__dim" width="100%" height="100%" mask="url(#tour-spots-mask)" />
          {targets.map((box) => (
            <rect key={`${box.top},${box.left}`} className="tour-spots__ring" x={box.left} y={box.top} width={box.width} height={box.height} rx={18} />
          ))}
        </svg>
      )}
      <section
        ref={card}
        className="tour-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-card-title"
        aria-describedby="tour-card-body"
        data-nub={place?.nub ?? "none"}
        style={place === null ? { visibility: "hidden" } : ({ top: place.top, left: place.left, "--tour-nub": `${place.nubAt}px` } as CSSProperties)}
        onKeyDown={holdFocus}
      >
        <div className="tour-card__head">
          <Berry className="tour-card__berry" mood={last ? "happy" : "curious"} behaviour="bounce" behaviourKey={stop} reducedMotion={reducedMotion} sizePx={56} />
          <div className="tour-card__words">
            <p className="tour-count" aria-live="polite">
              {stop + 1} of {stops.length}
            </p>
            <h2 className="tour-title" id="tour-card-title">
              {current.title}
            </h2>
          </div>
          <button type="button" className="tour-close" aria-label="Skip the tour" onClick={onSkip}>
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden>
              <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
            </svg>
          </button>
        </div>
        {stopRow.art ?? null}
        <p className="tour-body" id="tour-card-body">
          {current.body}
        </p>
        <ol className="tour-dots" aria-hidden>
          {stops.map((one, index) => (
            <li key={one.id} className="tour-dot" data-on={index === stop ? "" : undefined} data-done={index < stop ? "" : undefined} />
          ))}
        </ol>
        <div className="tour-card__actions">
          {last ? null : (
            <button type="button" className="tour-link" onClick={onSkip}>
              Skip tour
            </button>
          )}
          <span className="tour-card__spacer" />
          {stop > 0 ? (
            <button type="button" className="btn3d btn3d--ghost btn3d--sm" onClick={back}>
              Back
            </button>
          ) : null}
          <button ref={next} type="button" className="btn3d btn3d--primary btn3d--sm" onClick={forward}>
            {last ? "Done" : "Next"}
          </button>
        </div>
      </section>
    </div>
  );
}
