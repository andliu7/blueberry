/**
 * The reaction wheel screen (PLAN.md piece B): header, the substrate toggle
 * ("(H)": aldehyde or ketone), the ring switch (C=O or α-carbon), the wheel,
 * and beside it (below it on a phone) the path card and the family legend.
 *
 * Generic over the centre group: it reads the group's own variants, rings and
 * families, so the next group (alkenes, acids) is new generated data only.
 *
 * Lazy: CardsTab imports this file on demand and the group's data is its own
 * chunk, loaded by REACTION_TYPES (index.ts), so none of it is in the Cards
 * tab's first load. Piece D wires the route (`reactionId` in, `onReaction`
 * out). Piece C: "Show mechanism" on the path card opens the lazily loaded
 * MechanismPlayer over the wheel; a caller that passes `onMechanism` owns
 * that instead. The button shows only when the spoke has steps to play.
 */
import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";

import { hrefForTab } from "../../app/routes";
import { useReducedMotion } from "../../app/hooks";
import { navigate } from "../../app/useHashRoute";
import { TabSkeleton } from "../../app/ui/Skeleton";
import { MoleculeBody } from "../drill/DrillMolecule";
import type { DrillMol } from "../drill/types";
import { reactionType } from "./index";
import { ReactionWheel } from "./ReactionWheel";
import type { WheelGroup, WheelReaction } from "./types";
import {
  drawable,
  isNone,
  molBox,
  molById,
  nextSelection,
  noneTip,
  NOTHING,
  PATH_FONT,
  PATH_UNIT,
  PRIME_PULL,
  primeRuns,
  ringReactions,
  WIDE_FROM,
  type WheelEvent,
  type WheelSelection,
} from "./wheelModel";
import "./wheel.css";

// Piece C: the player is its own chunk, fetched the first time a student taps "Show mechanism".
const MechanismPlayer = lazy(() => import("./MechanismPlayer"));

/** The phone sheet's tallest share of the screen (wheel.css .rxw-card--path.is-docked max-height: 50vh). */
const SHEET_SHARE = 0.5;

/** The key the mechanism player's history entry carries in history.state. */
export const MECH_STATE = "rxwMech";
export const isMechEntry = (state: unknown): boolean =>
  typeof state === "object" && state !== null && (state as Record<string, unknown>)[MECH_STATE] === true;

const famVar = (id: string) => `var(--rxw-fam-${id}, var(--bb-foreground))`;

export interface WheelScreenProps {
  /** The group's route segment, e.g. "aldehydes-ketones". */
  readonly groupId: string;
  /** The spoke to open highlighted (a linkable path), or null. */
  readonly reactionId?: string | null;
  /** Called when the highlighted spoke changes, so the route can follow. */
  readonly onReaction?: (id: string | null) => void;
  readonly onBack?: () => void;
  /** Piece C: opens the mechanism player for a spoke. Absent = no mechanism button. */
  readonly onMechanism?: (reactionId: string, variant: string) => void;
  readonly reducedMotion?: boolean;
}

export default function WheelScreen(props: WheelScreenProps) {
  const [group, setGroup] = useState<WheelGroup | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    const entry = reactionType(props.groupId);
    if (entry === undefined || entry.view !== "wheel") {
      setFailed(true);
      return;
    }
    setFailed(false);
    entry
      .load()
      .then((g) => live && setGroup(g))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [props.groupId]);
  // The mechanism player opens over the wheel. A caller may own it instead by passing onMechanism.
  const [mech, setMech] = useState<{ readonly id: string; readonly variant: string } | null>(null);
  // The player owns a history entry (same address, a marked state), so a phone's Back gesture or the browser's Back
  // closes it and leaves the student on the wheel with the path still lit. The X and Esc go back through that entry.
  const onMechanism =
    props.onMechanism ??
    ((id: string, variant: string) => {
      window.history.pushState({ ...(window.history.state ?? {}), [MECH_STATE]: true }, "", window.location.href);
      setMech({ id, variant });
    });
  const mechOpen = mech !== null;
  useEffect(() => {
    if (!mechOpen) return;
    const onPop = () => {
      if (isMechEntry(window.history.state)) return;
      setMech(null);
      // Focus goes back to the button that opened the player.
      requestAnimationFrame(() => document.querySelector<HTMLButtonElement>(".rxw-mech")?.focus());
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [mechOpen]);
  const closeMech = () => {
    if (isMechEntry(window.history.state)) {
      window.history.back();
      return;
    }
    setMech(null);
    requestAnimationFrame(() => document.querySelector<HTMLButtonElement>(".rxw-mech")?.focus());
  };
  const osReducedTop = useReducedMotion();
  const back = props.onBack ?? (() => (window.history.length > 1 ? window.history.back() : navigate(hrefForTab("cards"))));
  const title = group?.title ?? reactionType(props.groupId)?.title ?? "Reaction types";
  // While the group's chunk arrives: the page-shaped skeleton CardsTab also shows while this file loads, so the
  // swap to the real screen moves nothing (Skeleton.tsx, variant "wheel").
  if (group === null && !failed) return <TabSkeleton label="the reactions" variant="wheel" />;
  return (
    <div className="rxw">
      <header className="rxw-head">
        <button type="button" className="rxw-back" onClick={back} aria-label="Back to Cards">
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
            <path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <div>
          <p className="rxw-head__eyebrow">Reaction types</p>
          <h1 className="rxw-head__title">{title}</h1>
        </div>
      </header>
      {failed ? (
        <section className="rxw-card">
          <p>This reaction type is not ready yet.</p>
        </section>
      ) : group === null ? null : (
        <Wheel {...props} group={group} onMechanism={onMechanism} />
      )}
      {group !== null && mech !== null && (
        <Suspense fallback={null}>
          <MechanismPlayer
            group={group}
            reactionId={mech.id}
            variantId={mech.variant}
            reducedMotion={props.reducedMotion ?? osReducedTop}
            onClose={closeMech}
          />
        </Suspense>
      )}
    </div>
  );
}

/** The loaded screen. Exported for tests and for piece D's route wiring. */
export function Wheel({
  group,
  reactionId = null,
  onReaction,
  onMechanism,
  reducedMotion,
}: WheelScreenProps & { readonly group: WheelGroup }) {
  const osReduced = useReducedMotion();
  const still = reducedMotion ?? osReduced;
  const start = reactionId === null ? undefined : group.reactions.find((r) => r.id === reactionId);
  const [variant, setVariant] = useState(group.variants[0]?.id ?? "");
  const [ring, setRing] = useState(start?.ring ?? group.rings[0]!.id);
  const [selection, setSelection] = useState<WheelSelection>(start === undefined ? NOTHING : { kind: "spoke", id: start.id });
  const [focusId, setFocusId] = useState<string | null>(start?.id ?? null);

  // The route can change under us (back button, a shared link).
  useEffect(() => {
    const r = reactionId === null ? undefined : group.reactions.find((x) => x.id === reactionId);
    if (r === undefined) {
      setSelection((s) => (s.kind === "spoke" ? NOTHING : s));
      // A reaction id the group does not have (an old or mistyped link) falls back to the group's address.
      if (reactionId !== null) onReaction?.(null);
      return;
    }
    setRing(r.ring);
    setSelection({ kind: "spoke", id: r.id });
  }, [reactionId, group]);

  const send = (ev: WheelEvent) => {
    const next = nextSelection(selection, ev);
    setSelection(next);
    const id = next.kind === "spoke" ? next.id : null;
    const was = selection.kind === "spoke" ? selection.id : null;
    if (id !== was) onReaction?.(id);
  };

  // Esc clears from anywhere on the screen.
  useEffect(() => {
    if (selection.kind === "none") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") send({ type: "clear" });
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });

  // The wheel is a square as wide as its column, and on a desktop no taller than the window allows.
  const stage = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState(0);
  useLayoutEffect(() => {
    const el = stage.current;
    if (el === null) return;
    const measure = () => {
      const w = el.clientWidth;
      const h = window.innerHeight - 150;
      setSize(Math.floor(w >= WIDE_FROM ? Math.max(WIDE_FROM, Math.min(w, h, 820)) : w));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);

  const reactions = useMemo(() => ringReactions(group, ring), [group, ring]);
  const ringFamilies = group.families.filter((f) => reactions.some((r) => r.family === f.id));
  const picked = selection.kind === "spoke" ? reactions.find((r) => r.id === selection.id) : undefined;
  const pickedFamily = selection.kind === "family" ? group.families.find((f) => f.id === selection.id) : undefined;
  const wide = size >= WIDE_FROM;

  const setRingTo = (id: string) => {
    setRing(id);
    setFocusId(null);
    if (selection.kind !== "none") send({ type: "clear" });
  };

  return (
    <div className={`rxw-body${still ? " rxw--still" : ""}`}>
      <div className="rxw-controls">
        {group.variants.length > 1 && (
          <div className="rxw-switch" role="group" aria-label="Starting compound">
            {group.variants.map((v) => (
              <button key={v.id} type="button" aria-pressed={variant === v.id} onClick={() => setVariant(v.id)}>
                {v.label}
                {v.toggleMark !== "" && <span className="rxw-switch__mark"> {v.toggleMark}</span>}
              </button>
            ))}
          </div>
        )}
        {group.rings.length > 1 && (
          <div className="rxw-switch" role="group" aria-label="Where it reacts">
            {group.rings.map((r) => (
              <button key={r.id} type="button" aria-pressed={ring === r.id} onClick={() => setRingTo(r.id)}>
                At {r.label}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="rxw-layout">
        <div
          className="rxw-stage"
          ref={stage}
          onClick={(e) => {
            // A tap on the empty corners around the circle clears, like a tap on the centre.
            const t = e.target as Element;
            if (t === e.currentTarget || t.tagName.toLowerCase() === "svg") send({ type: "clear" });
          }}
        >
          {size > 0 && (
            <ReactionWheel
              group={group}
              ring={ring}
              variant={variant}
              size={size}
              selection={selection}
              onSpoke={(id) => send({ type: "spoke", id })}
              onClear={() => send({ type: "clear" })}
              focusId={focusId}
              onFocusId={setFocusId}
            />
          )}
        </div>
        <aside className="rxw-side">
          {picked !== undefined ? (
            <PathCard
              group={group}
              reaction={picked}
              variant={variant}
              onClose={() => send({ type: "clear" })}
              onRelated={(id) => send({ type: "spoke", id })}
              onMechanism={onMechanism}
              still={still}
            />
          ) : pickedFamily !== undefined ? (
            <section className="rxw-card" style={{ "--fam": famVar(pickedFamily.id) } as CSSProperties} aria-live="polite">
              <CardTop group={group} family={pickedFamily.id} onClose={() => send({ type: "clear" })} />
              <p className="rxw-card__blurb">{pickedFamily.blurb}</p>
              <ul className="rxw-card__list">
                {reactions
                  .filter((r) => r.family === pickedFamily.id)
                  .map((r) => (
                    <li key={r.id}>
                      <button type="button" className="rxw-linkbtn" onClick={() => send({ type: "spoke", id: r.id })}>
                        {r.name}
                      </button>
                    </li>
                  ))}
              </ul>
            </section>
          ) : (
            <p className="rxw-hint">
              {wide ? "Pick an arrow to follow one reaction. Arrow keys work too." : "Tap an arrow to follow one reaction."}
            </p>
          )}
          <div className="rxw-legend" role="group" aria-label="Reaction families">
            {ringFamilies.map((f) => {
              return (
                <button
                  key={f.id}
                  type="button"
                  className="rxw-chip"
                  aria-pressed={selection.kind === "family" && selection.id === f.id}
                  style={{ "--fam": famVar(f.id) } as CSSProperties}
                  onClick={() => send({ type: "family", id: f.id })}
                >
                  <MarkIcon />
                  {f.name}
                </button>
              );
            })}
          </div>
        </aside>
      </div>
    </div>
  );
}

/** The family's dot, as at the tail of each of its arrows on the wheel. */
function MarkIcon() {
  return (
    <svg className="rxw-chip__mark" viewBox="-8 -8 16 16" width="14" height="14" aria-hidden="true">
      <circle className="rxw-dot" r={5.5} />
    </svg>
  );
}

function CardTop({ group, family, onClose }: { readonly group: WheelGroup; readonly family: string; readonly onClose: () => void }) {
  const f = group.families.find((x) => x.id === family);
  return (
    <div className="rxw-card__top">
      <span className="rxw-card__family">
        <MarkIcon />
        {f?.name ?? family}
      </span>
      <button type="button" className="rxw-close" onClick={onClose} aria-label="Clear the highlight">
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
        </svg>
      </button>
    </div>
  );
}

/** One structure at the path card's size (bonds 24 px, labels 14 px). */
function PathMol({ mol, label, small = false }: { readonly mol: DrillMol; readonly label: string; readonly small?: boolean }) {
  const unit = small ? PATH_UNIT * 0.75 : PATH_UNIT;
  const font = small ? PATH_FONT - 1 : PATH_FONT;
  const b = molBox(mol, unit, font);
  const pad = 4;
  return (
    <svg className="rxw-pathmol" viewBox={`${b.x0 - pad} ${b.y0 - pad} ${b.w + pad * 2} ${b.h + pad * 2}`} width={b.w + pad * 2} height={b.h + pad * 2} role="img" aria-label={label}>
      <g className="rxw-mol">
        <MoleculeBody mol={mol} unit={unit} pad={0} font={font} labelClass="rxw-mol__label" />
      </g>
    </svg>
  );
}

function PathCard({
  group,
  reaction,
  variant,
  onClose,
  onRelated,
  onMechanism,
}: {
  readonly group: WheelGroup;
  readonly reaction: WheelReaction;
  readonly variant: string;
  readonly onClose: () => void;
  readonly onRelated: (id: string) => void;
  readonly onMechanism?: (reactionId: string, variant: string) => void;
  readonly still: boolean;
}) {
  const v = reaction.variants[variant];
  // Stacked layout (phone, narrow window): the card sits under the wheel. The page never scrolls on a pick, so the
  // wheel stays still under the finger. Unless the card's place shows at least as much of it as a sheet would, the
  // card rises as a bottom sheet (is-docked) over the wheel's lower rim, with the scheme and Show mechanism on
  // screen, and settles back into its place once the page is scrolled to it. While docked, a marker of the card's
  // own height holds its place in the flow, so docking never changes the page's length or moves the wheel.
  const mark = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLElement>(null);
  const [docked, setDocked] = useState(false);
  const [held, setHeld] = useState(0);
  useLayoutEffect(() => {
    const el = mark.current;
    const c = card.current;
    if (el === null || c === null || window.innerWidth >= 1000) {
      setDocked(false);
      return;
    }
    let h = c.scrollHeight;
    let isDocked = false;
    const check = () => {
      if (window.innerWidth >= 1000) {
        isDocked = false;
        setDocked(false);
        return;
      }
      // scrollHeight is the card's full height whether it sits in place or is clipped as a sheet.
      h = Math.max(c.scrollHeight, isDocked ? h : 0);
      const vh = window.innerHeight;
      const sheet = Math.min(h, SHEET_SHARE * vh);
      const top = el.getBoundingClientRect().top;
      const next = top + sheet > vh - 8;
      if (next !== isDocked) {
        isDocked = next;
        setHeld(next ? h : 0);
        setDocked(next);
      }
    };
    check();
    // A deep link, a reload or Forward opens the card before the lazy wheel above it reaches full height, which
    // pushes the card's place down with no scroll or resize event. Re-check whenever the page or the card resizes.
    const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => check());
    ro?.observe(document.body);
    ro?.observe(c);
    if (el.parentElement !== null) ro?.observe(el.parentElement);
    window.addEventListener("scroll", check, { passive: true });
    window.addEventListener("resize", check);
    return () => {
      ro?.disconnect();
      window.removeEventListener("scroll", check);
      window.removeEventListener("resize", check);
    };
  }, [reaction.id, variant]);
  const family = group.families.find((f) => f.id === reaction.family);
  const ring = group.rings.find((r) => r.id === reaction.ring)!;
  const variantLabel = group.variants.find((x) => x.id === variant)?.label ?? "";
  const startId = v !== undefined && !isNone(v) ? v.reactant : ring.centre[variant]!;
  const start = drawable(molById(group, startId));
  const related = reaction.related.map((id) => group.reactions.find((r) => r.id === id)).filter((r): r is WheelReaction => r !== undefined && r.ring === reaction.ring);
  const hasSteps = v !== undefined && !isNone(v) && "conditions" in v.mechanism;
  return (
    <>
    <div ref={mark} className="rxw-mark-place" aria-hidden="true" style={held > 0 ? { height: held + 12 } : undefined} />
    <section ref={card} className={`rxw-card rxw-card--path${docked ? " is-docked" : ""}`} style={{ "--fam": famVar(reaction.family) } as CSSProperties} aria-live="polite">
      <CardTop group={group} family={reaction.family} onClose={onClose} />
      <h2 className="rxw-card__title">{reaction.name}</h2>
      <div className="rxw-scheme">
        <PathMol mol={start} label={`${variantLabel}, the starting compound`} />
        <div className="rxw-scheme__arrow" aria-label={`Reagents: ${reaction.reagents.join(", ")}`}>
          <span className="rxw-scheme__reagents">
            {reaction.reagents.map((l, k) => (
              <span key={k}>
                {primeRuns(l).map((p, j) =>
                  p.pull ? (
                    <span key={j} style={{ marginLeft: PRIME_PULL }}>
                      {p.t}
                    </span>
                  ) : (
                    p.t
                  ),
                )}
              </span>
            ))}
          </span>
          <svg viewBox="0 0 100 12" preserveAspectRatio="none" className="rxw-scheme__line" aria-hidden="true">
            <line x1="0" y1="6" x2="92" y2="6" />
            <polygon points="100,6 90,1 90,11" />
          </svg>
        </div>
        {v === undefined || isNone(v) ? (
          <span className="rxw-scheme__none">{noneTip(v?.none, true)}</span>
        ) : (
          <span className="rxw-scheme__products">
            <PathMol mol={drawable(molById(group, v.product))} label="Product" />
            {v.byproducts.map((id) => (
              <span key={id} className="rxw-scheme__by">
                <span aria-hidden="true">+</span>
                <PathMol mol={drawable(molById(group, id))} label="Also formed" small />
              </span>
            ))}
          </span>
        )}
      </div>
      {v !== undefined && isNone(v) && <p className="rxw-card__note">{v.none}</p>}
      {v !== undefined && !isNone(v) && v.intermediate !== undefined && (
        <div className="rxw-card__via">
          <span>Step 1 gives</span>
          <PathMol mol={drawable(molById(group, v.intermediate))} label="The compound after step 1" small />
        </div>
      )}
      {/* Right under the scheme, so a phone's sheet shows it without scrolling. */}
      {onMechanism !== undefined && hasSteps && (
        <button type="button" className="ct-btn rxw-mech" onClick={() => onMechanism(reaction.id, variant)}>
          Show mechanism
        </button>
      )}
      {v !== undefined && !isNone(v) && v.note !== undefined && <p className="rxw-card__note">{v.note}</p>}
      {reaction.reverse !== undefined && (
        <p className="rxw-card__note">
          {reaction.reverse.name}: {reaction.reverse.reagents.join(", ")} takes it back to the start.
        </p>
      )}
      {family !== undefined && <p className="rxw-card__blurb">{family.blurb}</p>}
      {related.length > 0 && (
        <p className="rxw-card__related">
          Related:{" "}
          {related.map((r, k) => (
            <span key={r.id}>
              {k > 0 && ", "}
              <button type="button" className="rxw-linkbtn" onClick={() => onRelated(r.id)}>
                {r.name}
              </button>
            </span>
          ))}
        </p>
      )}
    </section>
    </>
  );
}
