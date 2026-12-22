"use client"

// GiftReveal — fancy-ui (https://github.com/RamaHerbin/fancy-ui, react 0.8.0). MIT License, Copyright (c) 2025 RamaHerbin.
import { useCallback, useSyncExternalStore, useEffect, useLayoutEffect, useRef, useInsertionEffect, type RefCallback, useId, forwardRef, useMemo, useState, type CSSProperties, type ReactNode } from "react"
import { cn } from "@/lib/utils"

/**
 * Live `matchMedia` state as a hook.
 *
 * `useSyncExternalStore`, and this file is the archetype for choosing it: a
 * store React does not own, mutated outside React's knowledge, that must not
 * tear across a concurrent render — and whose `getServerSnapshot` returns
 * `fallback` for the server render AND the hydration render, which eliminates
 * the whole mismatch class rather than papering over it. A
 * `useState` + `useEffect` version reaches the same end state with one extra
 * committed frame and a real hydration mismatch the moment someone
 * "optimises" the initializer into a lazy `window.matchMedia` read.
 *
 * The Svelte source's `start()`/`stop()` pair has no counterpart here (D-4): it
 * exists only because that framework has no lifecycle-bound reactive
 * primitive, so the factory had to be constructible during SSR before any
 * effect ran. `useSyncExternalStore` IS that lifecycle, with the hydration
 * guarantee on top. The consuming pattern collapses from three lines to
 * `const reduced = useReducedMotion();`.
 *
 * `getSnapshot` is called by React on every render and again after every store
 * change, so it must not allocate: `window.matchMedia(query)` mints a NEW
 * `MediaQueryList` on each call, and one `useReducedMotion()` in a
 * scroll-driven tree turns that into garbage on every frame. The list is
 * therefore memoised per query, and dropped again on the two events that can
 * make a memoised one wrong:
 *
 * - `window.matchMedia` itself being replaced. The cache is keyed on the
 *   current function as well as the query, which is what keeps the source's
 *   own rationale intact: a test that overrides `matchMedia` wholesale
 *   installs a different function, the key stops matching, and the very next
 *   call resolves against the new implementation.
 * - A `change` event actually firing. A real `MediaQueryList.matches` is live
 *   — the browser updates the object you already hold — but a stub that
 *   captures `matches` at construction is not, and re-resolving once per real
 *   preference change (a rare, user-driven event) costs nothing and makes the
 *   hook correct against both. The subscription itself stays on the list it
 *   was added to, so no listener is stranded.
 *
 * Between those, every render reuses one list. `matches` is a boolean, so
 * snapshot identity is a non-issue either way.
 */


export const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

function canMatchMedia(): boolean {
    return typeof window !== "undefined" && typeof window.matchMedia === "function";
}

/** The `window.matchMedia` the cache below was built against. A different
 *  function means a different implementation, so the cache is dropped. */
let cachedImpl: typeof window.matchMedia | undefined;
let cache = new Map<string, MediaQueryList>();

/**
 * The `MediaQueryList` for `query`, allocated once per (implementation, query)
 * pair. Called through `window.` rather than a saved reference, because
 * `matchMedia` is a `Window` method and an unbound call throws in a real
 * browser; the saved reference is only ever compared, never invoked.
 */
function mediaQueryList(query: string): MediaQueryList {
    if (cachedImpl !== window.matchMedia) {
        cachedImpl = window.matchMedia;
        cache = new Map();
    }

    const existing = cache.get(query);
    if (existing) return existing;

    const mql = window.matchMedia(query);
    cache.set(query, mql);
    return mql;
}

/** Drop one query's memoised list, so the next snapshot resolves a fresh one. */
function invalidate(query: string): void {
    cache.delete(query);
}

/**
 * `true` while `query` matches. `fallback` is the answer on the server, during
 * hydration, and on a host without `matchMedia` at all.
 */
export function useMediaQuery(query: string, fallback = false): boolean {
    const subscribe = useCallback(
        (onStoreChange: () => void) => {
            if (!canMatchMedia()) return () => {};

            const mql = mediaQueryList(query);
            // Invalidate BEFORE waking React, so the snapshot it reads next is
            // resolved against the media state that just changed.
            const handleChange = () => {
                invalidate(query);
                onStoreChange();
            };

            mql.addEventListener("change", handleChange);
            return () => {
                mql.removeEventListener("change", handleChange);
            };
        },
        [query]
    );

    const getSnapshot = useCallback(() => {
        if (!canMatchMedia()) return fallback;
        return mediaQueryList(query).matches;
    }, [query, fallback]);

    const getServerSnapshot = useCallback(() => fallback, [fallback]);

    return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

/** `useMediaQuery(REDUCED_MOTION_QUERY, false)` — reduced motion is never
 * assumed before the browser has actually been asked. */
export function useReducedMotion(): boolean {
    return useMediaQuery(REDUCED_MOTION_QUERY, false);
}

/**
 * `useLayoutEffect` in the browser, `useEffect` on the server. Everything whose
 * absence is visible in the first painted frame — position, focus, scroll lock, a
 * transition leg — runs through this.
 *
 * The branch is taken once at module scope, never in a render path, so it costs
 * nothing per render and cannot desynchronise a hydration.
 */
export const useIsomorphicLayoutEffect: typeof useLayoutEffect =
    typeof document !== "undefined" ? useLayoutEffect : useEffect;

const emptySubscribe = () => () => {};
const getSnapshot = () => true;
const getServerSnapshot = () => false;

/**
 * `false` on the server AND during the hydration render, `true` from the first
 * post-hydration render on. useSyncExternalStore, not useState+useEffect: no extra
 * commit, and tear-free under concurrent rendering.
 */
export function useIsHydrated(): boolean {
    return useSyncExternalStore(emptySubscribe, getSnapshot, getServerSnapshot);
}

/** Nothing a caller can produce is this symbol, so it is a safe "not created yet". */
const UNSET = Symbol("useConstant.unset");

/**
 * Lazily create a per-instance value exactly once. StrictMode-safe only because every
 * `create*` factory in this contract is allocation-only — no listeners, no timers.
 */
export function useConstant<T>(create: () => T): T {
    const ref = useRef<T | typeof UNSET>(UNSET);
    if (ref.current === UNSET) ref.current = create();
    return ref.current as T;
}

/**
 * A read-only ref mirroring `value`, written in `useInsertionEffect` for the same
 * reason as `useEventCallback`. The React counterpart of a Svelte getter for a
 * NON-callback value: a long-lived closure (a document listener, an observer
 * callback, a stack entry) reads `ref.current` and sees the latest render's value
 * without being rebuilt.
 */
export function useLiveRef<T>(value: T): { readonly current: T } {
    const ref = useRef<T>(value);

    useInsertionEffect(() => {
        ref.current = value;
    }, [value]);

    return ref;
}

/**
 * Keeps the `inert` ATTRIBUTE on an element in sync with a boolean, imperatively.
 *
 * Not a JSX prop, because there is no spelling of one that works across this
 * package's peer range: `inert={true}` is dropped with a warning by React 18
 * (which knows no such attribute and refuses to guess), and `inert=""` is
 * rejected by React 19 (which knows it as a boolean). The attribute itself is
 * what `:not([inert])` selectors and assistive technology key on, so it is
 * written straight to the node instead — one mechanism, identical output on 18
 * and 19.
 *
 * The returned callback ref is identity-stable, so React never detaches and
 * reattaches it; it applies the current value the instant a node arrives (which
 * is what covers a node that REMOUNTS while the flag is unchanged), and the
 * layout effect applies every later change to the node already held. Layout, not
 * passive: inertness that lands a frame late is a frame in which a collapsed
 * region is still clickable and still reachable by Tab.
 *
 * Compose it with `useComposedRefs` when the element already has a ref.
 *
 * SSR: an element is never inert in the server HTML — an attribute this hook
 * writes at commit cannot exist before hydration. Divergence from the Svelte
 * source, which SSRs `inert` inline; observable only in the pre-hydration frame.
 */
export function useInertAttribute<T extends Element = HTMLElement>(inert: boolean): RefCallback<T> {
    const nodeRef = useRef<T | null>(null);
    const inertRef = useLiveRef(inert);

    // Block body, never a concise arrow: React 19 reads a returned value as a
    // cleanup function (convention C-3), and `toggleAttribute` returns a boolean.
    const ref = useCallback<RefCallback<T>>(
        (node) => {
            nodeRef.current = node;
            if (node) node.toggleAttribute("inert", inertRef.current);
        },
        [inertRef]
    );

    useIsomorphicLayoutEffect(() => {
        nodeRef.current?.toggleAttribute("inert", inert);
    }, [inert]);

    return ref;
}

// Ids for components that need to wire up aria-labelledby / aria-describedby
// without colliding across instances.
//
// Two generators, and the choice between them is not a matter of taste:
//
// `useFancyId()` is THE id source a component reaches for. It wraps React's
// `useId()`, so the id is identical in the server HTML and in the hydration
// render — the counterpart of the Svelte side's `$props.id()`. Derive every
// sub-id by suffixing one seed (`${id}-description`, `${id}-error`) rather
// than calling it once per id.
//
// `uid()` is the module-scoped counter, kept for an id minted inside an event
// handler or an effect. CLIENT-ONLY, and it throws rather than letting the
// mistake through: the counter is shared by every request on a long-lived
// server while a freshly loaded client bundle always restarts at 1, so an id
// generated during SSR would never match the one the client regenerates on
// hydration.
//
// The output of `useFancyId()` is NOT transformed. React's ids contain
// delimiters (`:r0:` on 18, `«r0»` on 19) which are legal in `id`/`aria-*`
// and in `getElementById`, and illegal in an unescaped `querySelector` — so
// no id from here may ever become a CSS selector.


let n = 0;

/**
 * A unique, SSR-stable id string for the calling component instance, e.g.
 * "fui-«r0»". Stable across the server render and hydration, and stable for
 * the life of the component.
 *
 * Call it once and suffix the result for every id the component needs; a
 * second call is a second seed, not a second id off the same one.
 *
 * @param prefix - Prefix for the generated id (defaults to "fui").
 */
export function useFancyId(prefix = "fui"): string {
    const id = useId();
    return `${prefix}-${id}`;
}

/**
 * Returns a unique, stable id string, e.g. "fui-1", "fui-2", ...
 *
 * Client-only: throws when called on the server, since the id produced
 * there would not match the one the client regenerates on hydration. Call
 * this only from browser-only code paths (effects, event handlers) — use
 * `useFancyId()` for ids that must survive SSR + hydration.
 *
 * @param prefix - Prefix for the generated id (defaults to "fui").
 */
export function uid(prefix = "fui"): string {
    if (typeof window === "undefined") {
        throw new Error(
            "uid() is client-only and must not be called during SSR; use useFancyId() for SSR-stable ids."
        );
    }

    n += 1;
    return `${prefix}-${n}`;
}

/**
 * GiftReveal core: the opening and closing timeline of a wrapped box, and the
 * CSS custom properties the wrappers write on the root so the stylesheet can
 * play it.
 *
 * Framework-free and shared byte-for-byte by the Svelte, React and Vue
 * wrappers (see shared-cores.json). It has no imports and never touches the
 * DOM: every export is a pure function or a constant, safe during SSR.
 *
 * The box is drawn and moved by CSS only (3D transforms, transitions and
 * keyframes). What this file decides is WHEN each part moves. The opening is
 * five overlapping phases:
 *
 *   anticipate  the box squashes and wiggles, as if something inside stirs
 *   untie       the bow loosens and the ribbon slides off
 *   lid         the lid lifts, tilts back and drifts away
 *   burst       warm light rises out of the box and spills around it
 *   reveal      the content rises out and settles; the box sinks back
 *
 * Closing plays a shorter reverse. Each phase becomes a pair of custom
 * properties per direction (`--gr-o-lid-delay`, `--gr-o-lid-dur` for opening,
 * `--gr-c-lid-delay`, `--gr-c-lid-dur` for closing). Both directions are
 * written at once, because a CSS transition takes its timing from the state
 * it is heading TO: the open rule reads the `-o-` set, the closed rule the
 * `-c-` set.
 */

/**
 * The motion tokens this timeline is built from, in milliseconds. Copied from
 * `_internals/motion/tokens.ts` (DURATIONS) because a shared core may not
 * import outside its folder; keep the two in sync by hand.
 */
export const GIFT_REVEAL_TOKENS = {
    micro: 80,
    fast: 150,
    base: 300,
    exit: 200,
    entrance: 600,
} as const;

const T = GIFT_REVEAL_TOKENS;

export type GiftRevealPhaseName = "anticipate" | "untie" | "lid" | "burst" | "reveal";

/** Every phase, in the order it starts when the box opens. */
export const GIFT_REVEAL_PHASE_NAMES: readonly GiftRevealPhaseName[] = [
    "anticipate",
    "untie",
    "lid",
    "burst",
    "reveal",
];

export interface GiftRevealPhase {
    name: GiftRevealPhaseName;
    /** Milliseconds from the start of the sequence. */
    start: number;
    /** Milliseconds. */
    duration: number;
}

export interface GiftRevealTimeline {
    direction: "open" | "close";
    phases: readonly GiftRevealPhase[];
    /** Milliseconds until the last phase ends. */
    total: number;
}

/**
 * Opening at speed 1. Each phase starts a token step before the previous one
 * ends, so the sequence reads as one gesture rather than five.
 */
const OPEN: readonly GiftRevealPhase[] = [
    { name: "anticipate", start: 0, duration: T.base + T.fast },
    // the ribbon gives as the wiggle settles: bow, then the arms on the lid,
    // then the bands down the sides
    { name: "untie", start: T.base, duration: T.entrance },
    // the lid goes once the ribbon is off
    { name: "lid", start: T.base * 3, duration: T.entrance + T.base },
    // light follows the lid out
    { name: "burst", start: T.base * 3 + T.fast, duration: T.entrance + T.base },
    // the content rides the light up
    { name: "reveal", start: T.base * 4, duration: T.entrance + T.base },
];

/**
 * Closing at speed 1: the content goes first, the lid returns, the ribbon
 * ties itself back on. No anticipation on the way back.
 */
const CLOSE: readonly GiftRevealPhase[] = [
    { name: "reveal", start: 0, duration: T.exit },
    { name: "burst", start: 0, duration: T.exit },
    { name: "lid", start: T.fast, duration: T.base + T.fast },
    { name: "untie", start: T.base + T.fast, duration: T.base },
    { name: "anticipate", start: 0, duration: 0 },
];

/**
 * With reduced motion nothing travels: the box and the content cross-fade.
 * Every phase shares one short window so the stylesheet needs no special
 * timing of its own.
 */
const REDUCED: readonly GiftRevealPhase[] = GIFT_REVEAL_PHASE_NAMES.map((name) => ({
    name,
    start: 0,
    duration: T.base,
}));

export const GIFT_REVEAL_DEFAULTS = {
    open: false,
    trigger: "click" as "click" | "manual",
    once: false,
    /** Wrapping paper. A deep ink blue: reads as premium, not seasonal. */
    color: "#26324d",
    /** Ribbon. Champagne, so it catches the light against the dark paper. */
    ribbonColor: "#e9d6ad",
    /** The light that rises out of the box. */
    glowColor: "#ffd28a",
    /** Box width in pixels. */
    size: 160,
    /** Playback speed multiplier. 2 is twice as fast. */
    speed: 1,
    /** Accessible name of the closed box. */
    label: "Open",
} as const;

/** Slowest and fastest speed accepted, so a stray 0 never freezes the box. */
export const GIFT_REVEAL_SPEED_RANGE = { min: 0.1, max: 10 } as const;

/** Clamp a speed multiplier; anything not finite falls back to 1. */
export function clampSpeed(speed: number | undefined): number {
    if (speed === undefined || !Number.isFinite(speed)) return GIFT_REVEAL_DEFAULTS.speed;
    return Math.min(GIFT_REVEAL_SPEED_RANGE.max, Math.max(GIFT_REVEAL_SPEED_RANGE.min, speed));
}

/** The timeline for one direction, scaled by `speed` (phases are rounded to whole ms). */
export function giftRevealTimeline(
    direction: "open" | "close",
    options: { speed?: number; reducedMotion?: boolean } = {}
): GiftRevealTimeline {
    const speed = clampSpeed(options.speed);
    const source = options.reducedMotion ? REDUCED : direction === "open" ? OPEN : CLOSE;
    const phases = source.map((p) => ({
        name: p.name,
        start: Math.round(p.start / speed),
        duration: Math.round(p.duration / speed),
    }));
    const total = phases.reduce((end, p) => Math.max(end, p.start + p.duration), 0);
    return { direction, phases, total };
}

/** `#rgb` or `#rrggbb`, lower-cased and expanded; anything else gives `fallback`. */
export function normalizeHex(value: string | undefined, fallback: string): string {
    if (typeof value !== "string") return fallback;
    const v = value.trim().toLowerCase();
    if (/^#[0-9a-f]{6}$/.test(v)) return v;
    if (/^#[0-9a-f]{3}$/.test(v)) {
        const [, r = "0", g = "0", b = "0"] = v;
        return `#${r}${r}${g}${g}${b}${b}`;
    }
    return fallback;
}

export interface GiftRevealStyleOptions {
    color?: string;
    ribbonColor?: string;
    glowColor?: string;
    size?: number;
    speed?: number;
    reducedMotion?: boolean;
}

/* ---- shades, mixed here rather than in the stylesheet ---------------------------------- */

/** One sRGB channel, 0..1, to linear light. */
function toLinear(c: number): number {
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** Linear light back to one sRGB channel, 0..1. */
function fromLinear(c: number): number {
    return c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055;
}

/** A #rrggbb colour in OKLab (Bjorn Ottosson's matrices, the ones CSS uses). */
function hexToOklab(hex: string): [number, number, number] {
    const n = parseInt(hex.slice(1), 16);
    const r = toLinear(((n >> 16) & 255) / 255);
    const g = toLinear(((n >> 8) & 255) / 255);
    const b = toLinear((n & 255) / 255);
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [
        0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
        1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
        0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
    ];
}

/** An OKLab colour as a plain rgb() the browser treats as an ordinary sRGB colour. */
function oklabToRgb([L, A, B]: readonly [number, number, number]): string {
    const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
    const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
    const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
    const channel = (v: number) => Math.round(Math.min(1, Math.max(0, fromLinear(v))) * 255);
    const r = channel(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s);
    const g = channel(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s);
    const b = channel(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s);
    return `rgb(${r}, ${g}, ${b})`;
}

/**
 * The same colour as `color-mix(in oklab, <hex> <share>, white|black)`, worked
 * out here and handed to the stylesheet as plain rgb().
 *
 * WHY NOT LET CSS DO IT (17 Dec, gift-fixes): a gradient with a color-mix()
 * stop is drawn in the OKLab colour space, and Chrome's GPU needs its own
 * shader program for that kind of gradient. The first time one is drawn on a
 * page, the GPU stops to build that program: that was the 150 to 600 ms freeze
 * about 150 ms after the first tap on a present. Traced with Chrome's
 * profiler, the freeze sat in the GPU thread building the program for an
 * OKLab radial gradient, and a second opening on the same page never froze.
 * A plain rgb() gradient uses a program the page has already built, so the
 * light, the paper and the ribbon draw without that wait.
 */
export function mixOklab(hex: string, share: number, other: "white" | "black"): string {
    const [L, A, B] = hexToOklab(hex);
    const toward = other === "white" ? 1 : 0;
    return oklabToRgb([L * share + toward * (1 - share), A * share, B * share]);
}

/** The same colour as `color-mix(in oklab, <hex> <alpha>, transparent)`: the colour itself, see-through. */
export function fadeHex(hex: string, alpha: number): string {
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

/**
 * Every lighter, darker and see-through shade the stylesheet paints with, from
 * the three base colours (each #rrggbb). Plain rgb() on purpose, see `mixOklab`.
 */
export function giftRevealShades(color: string, ribbon: string, glow: string): Record<string, string> {
    return {
        "--gr-paper-top": mixOklab(color, 0.68, "white"),
        "--gr-paper-hi": mixOklab(color, 0.9, "white"),
        "--gr-paper-lid": mixOklab(color, 0.86, "white"),
        "--gr-paper-lo": mixOklab(color, 0.8, "black"),
        "--gr-paper-deep": mixOklab(color, 0.32, "black"),
        "--gr-ribbon-hi": mixOklab(ribbon, 0.4, "white"),
        "--gr-ribbon-shade": mixOklab(ribbon, 0.84, "black"),
        "--gr-ribbon-lo": mixOklab(ribbon, 0.64, "black"),
        "--gr-ribbon-fold": mixOklab(ribbon, 0.42, "black"),
        "--gr-glow-hot": mixOklab(glow, 0.4, "white"),
        "--gr-glow-soft": fadeHex(glow, 0.55),
        "--gr-glow-faint": fadeHex(glow, 0.18),
    };
}

/**
 * Every custom property the wrappers set on the root: colours, their shades,
 * size and both timelines.
 */
export function giftRevealVars(options: GiftRevealStyleOptions = {}): Record<string, string> {
    const d = GIFT_REVEAL_DEFAULTS;
    const size =
        typeof options.size === "number" && Number.isFinite(options.size) && options.size > 0
            ? options.size
            : d.size;
    const color = normalizeHex(options.color, d.color);
    const ribbon = normalizeHex(options.ribbonColor, d.ribbonColor);
    const glow = normalizeHex(options.glowColor, d.glowColor);
    const vars: Record<string, string> = {
        "--gr-color": color,
        "--gr-ribbon": ribbon,
        "--gr-glow": glow,
        ...giftRevealShades(color, ribbon, glow),
        "--gr-size": `${size}px`,
    };
    for (const direction of ["open", "close"] as const) {
        const key = direction === "open" ? "o" : "c";
        const timeline = giftRevealTimeline(direction, options);
        for (const p of timeline.phases) {
            vars[`--gr-${key}-${p.name}-delay`] = `${p.start}ms`;
            vars[`--gr-${key}-${p.name}-dur`] = `${p.duration}ms`;
        }
        vars[`--gr-${key}-total`] = `${timeline.total}ms`;
    }
    return vars;
}

/** The same properties as one inline `style` string, for wrappers that template it. */
export function giftRevealStyle(options: GiftRevealStyleOptions = {}): string {
    return Object.entries(giftRevealVars(options))
        .map(([k, v]) => `${k}: ${v}`)
        .join("; ");
}

/**
 * What a press of the box does. `null` means nothing changes: the trigger is
 * manual, or the box was opened with `once` and stays open.
 */
export function nextOpenOnPress(
    open: boolean,
    options: { trigger?: "click" | "manual"; once?: boolean } = {}
): boolean | null {
    if ((options.trigger ?? GIFT_REVEAL_DEFAULTS.trigger) === "manual") return null;
    if (open && options.once) return null;
    return !open;
}

const D = GIFT_REVEAL_DEFAULTS;


export type GiftRevealTrigger = "click" | "manual";

export interface GiftRevealProps {
    /**
     * Whether the box is open. Pass it to control the box (pair with
     * `onOpenChange`); leave it out and use `defaultOpen` to let the box keep
     * its own state (the React counterpart of the Svelte source's `bind:open`).
     */
    open?: boolean;
    /** Starting state when `open` is not passed. */
    defaultOpen?: boolean;
    /** Called with the requested state when the box is pressed. */
    onOpenChange?: (open: boolean) => void;
    /**
     * What opens the box. `click` (default): the box is a button (click, tap,
     * Enter or Space). `manual`: only the `open` prop does.
     */
    trigger?: GiftRevealTrigger;
    /** Once opened, a press cannot close it again (the `open` prop still can). */
    once?: boolean;
    /** Wrapping paper colour, `#rgb` or `#rrggbb` */
    color?: string;
    /** Ribbon and bow colour, `#rgb` or `#rrggbb` */
    ribbonColor?: string;
    /** Colour of the light that rises out of the box, `#rgb` or `#rrggbb` */
    glowColor?: string;
    /** Box width in pixels. The component is 1.8 × this wide and 2.1 × tall. */
    size?: number;
    /** Playback speed multiplier: 2 plays twice as fast */
    speed?: number;
    /** Accessible name of the box button */
    label?: string;
    /** Called when the box starts to open, whatever opened it */
    onOpen?: () => void;
    /** Called when the box starts to close, whatever closed it */
    onClose?: () => void;
    /**
     * Blueberry addition (not upstream): the app has its own motion switch in
     * Settings, separate from the operating system's. True forces the cross-fade
     * even when the system setting is off. Passed by src/game/shop/Present.tsx.
     */
    reducedMotion?: boolean;
    /** Additional CSS classes on the root */
    className?: string;
    /** The revealed content */
    children?: ReactNode;
}

const MOTES = [0, 1, 2, 3, 4, 5, 6, 7];
const ARMS = ["n", "s", "w", "e"] as const;

function Wall({ side }: { side: "front" | "right" | "back" | "left" }) {
    return (
        <span className={`gr-wall gr-wall--${side}`}>
            <span className="gr-face gr-face--out">
                <span className="gr-band gr-band--v"></span>
                <span className="gr-shade"></span>
                <span className="gr-sheen"></span>
            </span>
            <span className="gr-face gr-face--in">
                <span className="gr-shade"></span>
                <span className="gr-inlight"></span>
            </span>
        </span>
    );
}

function LidSide({ side }: { side: "front" | "right" | "back" | "left" }) {
    return (
        <span className={`gr-face gr-face--out gr-lid-side gr-lid-side--${side}`}>
            <span className="gr-band gr-band--v"></span>
            <span className="gr-shade"></span>
            <span className="gr-sheen"></span>
        </span>
    );
}

export const GiftReveal = forwardRef<HTMLDivElement, GiftRevealProps>(function GiftReveal(
    {
        open: openProp,
        defaultOpen = false,
        onOpenChange,
        trigger = D.trigger,
        once = D.once,
        color = D.color,
        ribbonColor = D.ribbonColor,
        glowColor = D.glowColor,
        size = D.size,
        speed = D.speed,
        label = D.label,
        onOpen,
        onClose,
        reducedMotion = false,
        className,
        children,
    },
    ref
) {
    const systemReduced = useReducedMotion();
    const reduced = systemReduced || reducedMotion;
    const contentId = `gift-reveal-${useFancyId()}`;

    const controlled = openProp !== undefined;
    const [inner, setInner] = useState(defaultOpen);
    const shown = controlled ? openProp : inner;

    // Set on the first change after mount: a box that mounts open does not
    // replay its opening.
    const [animate, setAnimate] = useState(false);
    const live = useLiveRef({ onOpen, onClose });
    const first = useRef(shown);
    useEffect(() => {
        if (first.current === shown) return;
        first.current = shown;
        setAnimate(true);
        if (shown) live.current.onOpen?.();
        else live.current.onClose?.();
    }, [shown, live]);

    function press() {
        const next = nextOpenOnPress(shown, { trigger, once });
        if (next === null) return;
        if (!controlled) setInner(next);
        onOpenChange?.(next);
    }

    const locked = trigger === "manual" || (once && shown);
    const contentInertRef = useInertAttribute<HTMLDivElement>(!shown);

    const style = useMemo(
        () =>
            giftRevealVars({
                color,
                ribbonColor,
                glowColor,
                size,
                speed,
                reducedMotion: reduced,
            }) as CSSProperties,
        [color, ribbonColor, glowColor, size, speed, reduced]
    );

    // Focus: the box button stays in place and keeps focus after it opens, so
    // a keyboard user is never moved. The revealed content follows it in tab
    // order.
    return (
        <div
            ref={ref}
            className={cn("ft-gift-reveal", className)}
            data-open={shown ? "" : undefined}
            data-animate={animate ? "" : undefined}
            data-motion={reduced ? "reduced" : undefined}
            data-trigger={trigger}
            style={style}
        >
            <span className="gr-spill" aria-hidden="true"></span>
            <button
                type="button"
                className="gr-button"
                aria-expanded={shown}
                aria-controls={contentId}
                aria-label={label}
                aria-disabled={locked ? "true" : undefined}
                onClick={press}
            >
                <span className="gr-groundglow"></span>
                <span className="gr-shadow"></span>
                <span className="gr-box">
                    <span className="gr-camera">
                        <span className="gr-sinker">
                            <span className="gr-wiggle">
                                <span className="gr-body">
                                    <Wall side="back" />
                                    <Wall side="left" />
                                    <span className="gr-face gr-floor">
                                        <span className="gr-inlight"></span>
                                    </span>
                                    <Wall side="right" />
                                    <Wall side="front" />
                                </span>
                                <span className="gr-lid-hint">
                                    <span className="gr-lid-lift">
                                        <span className="gr-lid">
                                            <span className="gr-face gr-lid-under"></span>
                                            <LidSide side="back" />
                                            <LidSide side="left" />
                                            <LidSide side="right" />
                                            <LidSide side="front" />
                                            <span className="gr-face gr-face--out gr-lid-top">
                                                {ARMS.map((arm) => (
                                                    <span key={arm} className={`gr-band gr-band--${arm}`}></span>
                                                ))}
                                                <span className="gr-sheen"></span>
                                            </span>
                                        </span>
                                    </span>
                                </span>
                            </span>
                        </span>
                    </span>
                </span>
                <span className="gr-bow">
                    <span className="gr-bow-wiggle">
                        <span className="gr-bow-hint">
                            <span className="gr-bow-shadow"></span>
                            <span className="gr-tail gr-tail--l"></span>
                            <span className="gr-tail gr-tail--r"></span>
                            <span className="gr-loop gr-loop--l"></span>
                            <span className="gr-loop gr-loop--r"></span>
                            <span className="gr-knot"></span>
                        </span>
                    </span>
                </span>
            </button>
            <span className="gr-burst" aria-hidden="true">
                <span className="gr-column"></span>
                <span className="gr-bloom"></span>
                <span className="gr-flash"></span>
                <span className="gr-motes">
                    {MOTES.map((i) => (
                        <span key={i} className="gr-mote"></span>
                    ))}
                </span>
            </span>
            {/* the content rises out of the box: .gr-emerge hides whatever is below its mouth */}
            <div className="gr-emerge">
                <div
                    ref={contentInertRef}
                    id={contentId}
                    className="gr-content"
                    aria-hidden={shown ? undefined : "true"}
                >
                    {children}
                </div>
            </div>
        </div>
    );
});

// ---- upstream stylesheet (gift-reveal.css), mounted once per document ----
const FANCY_UI_STYLES = `/* gift-reveal.css */
/*
 * GiftReveal: a wrapped box built from real 3D faces, opened by CSS alone.
 *
 * The root carries every number as a custom property (see gift-reveal-core):
 * colours, the box width (--gr-size) and the timing of each phase in both
 * directions (--gr-o-* when opening, --gr-c-* when closing). A transition
 * takes its timing from the state it is heading to, so the [data-open] rules
 * read the -o- set and the resting rules read the -c- set.
 *
 * Attributes on the root:
 *   data-open      the box is open (or opening)
 *   data-animate   the state has changed at least once since mount; the
 *                  one-shot keyframes (wiggle, flare, motes) only run under
 *                  it, so a box that mounts open does not replay its opening
 *   data-motion    "reduced": no travel, a cross-fade only
 *
 * Two kinds of layer:
 *   - the box itself (walls, floor, lid, ribbon) is real 3D under one fixed
 *     camera;
 *   - the bow, the light and the content are flat layers placed over the
 *     box at the points where the camera puts its lid and its mouth
 *     (--gr-top-*, --gr-mouth-*). Flat layers keep crisp, smooth curves,
 *     which a 3D scene does not give rounded shapes.
 *
 * Nothing that holds 3D children gets "opacity" or "filter": either one
 * flattens the 3D context. Fades land on leaf faces or on the 2D wrapper.
 */

.ft-gift-reveal {
    --gr-s: var(--gr-size, 160px);
    /* body: width, height, depth; lid: overhang and height */
    --gr-w: var(--gr-s);
    --gr-h: calc(var(--gr-s) * 0.72);
    --gr-d: var(--gr-s);
    --gr-lw: calc(var(--gr-s) * 1.06);
    --gr-ld: calc(var(--gr-s) * 1.06);
    --gr-lh: calc(var(--gr-s) * 0.2);
    --gr-band: calc(var(--gr-s) * 0.14);

    /* Where the camera puts the box, in box widths from the bottom centre of
       the root. Measured once for the fixed camera below; everything scales
       with --gr-s, so they hold at every size. */
    --gr-top-x: 0;
    --gr-top-y: 0.98;
    --gr-mouth-y: 0.945;
    --gr-mouth-open-y: 0.8;
    --gr-rim-open-y: 1.03;
    --gr-base-y: 0.29;

    /* light from the upper left: the top is lightest, the front (left on
       screen) is mid, the right side darkest. The shades themselves
       (--gr-paper-top, --gr-paper-hi, --gr-glow-soft and the rest) arrive as
       plain rgb() on the root's inline style, mixed by giftRevealShades: a
       gradient through a colour mixed in the stylesheet makes the GPU build a
       new shader on the first tap. */

    position: relative;
    display: inline-block;
    width: calc(var(--gr-s) * 1.8);
    height: calc(var(--gr-s) * 2.1);
    vertical-align: middle;
    isolation: isolate;
}

/* ---- stage layers ------------------------------------------------------------ */

/* The light the open box throws on whatever is around it. */
.gr-spill {
    position: absolute;
    left: 50%;
    bottom: calc(var(--gr-s) * 0.25);
    width: calc(var(--gr-s) * 2.6);
    height: calc(var(--gr-s) * 2.1);
    margin-left: calc(var(--gr-s) * -1.3);
    border-radius: 50%;
    background: radial-gradient(
        closest-side,
        var(--gr-glow-soft),
        var(--gr-glow-faint) 45%,
        transparent
    );
    opacity: 0;
    pointer-events: none;
    z-index: 0;
}

.gr-button {
    all: unset;
    position: absolute;
    left: 50%;
    bottom: 0;
    width: calc(var(--gr-s) * 1.6);
    height: calc(var(--gr-s) * 1.45);
    margin-left: calc(var(--gr-s) * -0.8);
    border-radius: calc(var(--gr-s) * 0.12);
    cursor: pointer;
    z-index: 1;
    -webkit-tap-highlight-color: transparent;
}

.gr-button:focus-visible {
    outline: 2px solid var(--color-ring, #888);
    outline-offset: 4px;
}

.ft-gift-reveal[data-open] .gr-button[aria-disabled="true"],
.ft-gift-reveal[data-trigger="manual"] .gr-button {
    cursor: default;
}

/* Warm light pooled on the floor around an open box. */
.gr-groundglow {
    position: absolute;
    left: 50%;
    bottom: calc(var(--gr-s) * (var(--gr-base-y) - 0.2));
    width: calc(var(--gr-s) * 2);
    height: calc(var(--gr-s) * 0.6);
    margin-left: calc(var(--gr-s) * -1);
    border-radius: 50%;
    background: radial-gradient(
        closest-side,
        var(--gr-glow-soft),
        var(--gr-glow-faint) 55%,
        transparent
    );
    opacity: 0;
    pointer-events: none;
}

/* The soft contact shadow on the table. */
.gr-shadow {
    position: absolute;
    left: 50%;
    bottom: calc(var(--gr-s) * (var(--gr-base-y) - 0.1));
    width: calc(var(--gr-s) * 1.5);
    height: calc(var(--gr-s) * 0.34);
    margin-left: calc(var(--gr-s) * -0.75);
    border-radius: 50%;
    background: radial-gradient(closest-side, rgb(0 0 0 / 0.55), rgb(0 0 0 / 0.2) 55%, transparent);
    pointer-events: none;
}

/* The perspective holder: the one 2D element the whole box can fade on. */
.gr-box {
    position: absolute;
    inset: 0;
    perspective: calc(var(--gr-s) * 4.2);
    perspective-origin: 50% 40%;
    pointer-events: none;
}

/* Every 3D container. */
.gr-camera,
.gr-sinker,
.gr-wiggle,
.gr-body,
.gr-wall,
.gr-lid-hint,
.gr-lid-lift,
.gr-lid {
    position: absolute;
    left: 50%;
    top: 50%;
    width: 0;
    height: 0;
    transform-style: preserve-3d;
}

/* One fixed camera: a little above the box, turned to show its right side. */
.gr-camera {
    top: 58%;
    transform: rotateX(-22deg) rotateY(-32deg);
}

.gr-wiggle {
    /* squash from the table, not the middle */
    transform-origin: 0 calc(var(--gr-h) / 2);
}

/* ---- faces -------------------------------------------------------------------- */

.gr-face {
    position: absolute;
    left: 0;
    top: 0;
    backface-visibility: hidden;
    overflow: hidden;
}

/* the body's walls: front, right, back, left, each with an outer and an inner face */
.gr-wall > .gr-face {
    width: var(--gr-w);
    height: var(--gr-h);
    margin-left: calc(var(--gr-w) / -2);
    margin-top: calc(var(--gr-h) / -2);
}
.gr-wall--right > .gr-face,
.gr-wall--left > .gr-face {
    width: var(--gr-d);
    margin-left: calc(var(--gr-d) / -2);
}

/* the paper's thickness: a thin lit edge along the top of each wall, seen once the lid is off */
.gr-wall > .gr-face--out {
    box-shadow: inset 0 calc(var(--gr-s) * 0.012) 0 var(--gr-paper-top);
}

/* the two walls that meet at the front corner each reach a pixel into it,
   so no light from inside shows through the seam */
.gr-wall--front > .gr-face--out {
    width: calc(var(--gr-w) + 1px);
}
.gr-wall--right > .gr-face--out {
    width: calc(var(--gr-d) + 1px);
    margin-left: calc(var(--gr-d) / -2 - 1px);
}

.gr-wall--front {
    transform: translateZ(calc(var(--gr-d) / 2));
}
.gr-wall--back {
    transform: rotateY(180deg) translateZ(calc(var(--gr-d) / 2));
}
.gr-wall--right {
    transform: rotateY(90deg) translateZ(calc(var(--gr-w) / 2));
}
.gr-wall--left {
    transform: rotateY(-90deg) translateZ(calc(var(--gr-w) / 2));
}
.gr-face--in {
    /* a hair inside the wall, so its light never leaks through a corner seam */
    transform: rotateY(180deg) translateZ(1px);
}

/* the paper: flat colour, a little brighter at the top of each face */
.gr-face--out {
    background: linear-gradient(180deg, var(--gr-paper-hi), var(--gr-color) 60%, var(--gr-paper-lo));
}
.gr-face--in {
    background: linear-gradient(180deg, var(--gr-paper-deep), var(--gr-paper-lo));
}

/* the shade each face takes from where it turns relative to the light */
.gr-shade {
    position: absolute;
    inset: 0;
    pointer-events: none;
}
.gr-wall--right .gr-shade,
.gr-lid-side--right .gr-shade {
    background: linear-gradient(180deg, rgb(0 0 0 / 0.3), rgb(0 0 0 / 0.42));
}
.gr-wall--front .gr-face--out .gr-shade {
    /* the lid's overhang shades the top of the wall a touch */
    background: linear-gradient(180deg, rgb(0 0 0 / 0.22), rgb(0 0 0 / 0) 12%, rgb(0 0 0 / 0.1));
}
.gr-wall--right .gr-face--out .gr-shade {
    background:
        linear-gradient(180deg, rgb(0 0 0 / 0.2), rgb(0 0 0 / 0) 12%),
        linear-gradient(180deg, rgb(0 0 0 / 0.32), rgb(0 0 0 / 0.44));
}
.gr-face--in .gr-shade {
    background: linear-gradient(180deg, rgb(0 0 0 / 0.55), rgb(0 0 0 / 0.15) 60%, rgb(0 0 0 / 0));
}
/* the two far walls seen from inside meet at a corner: one a step darker, so the corner reads */
.gr-wall--back .gr-face--in .gr-shade {
    background: linear-gradient(180deg, rgb(0 0 0 / 0.65), rgb(0 0 0 / 0.3) 60%, rgb(0 0 0 / 0.12));
}

/* A satin sheen that sweeps once across the paper on hover. */
.gr-sheen {
    position: absolute;
    inset: 0;
    pointer-events: none;
    background: linear-gradient(
        105deg,
        transparent 42%,
        rgb(255 255 255 / 0.16) 50%,
        transparent 58%
    );
    background-size: 300% 100%;
    background-position: 0% 0;
}

/* the inside of the box, lit from below by what is in it once the lid is off */
.gr-inlight {
    position: absolute;
    inset: 0;
    /* brightest at the floor, gone well before the rim */
    background: linear-gradient(
        0deg,
        var(--gr-glow-hot),
        var(--gr-glow) 14%,
        var(--gr-glow-soft) 36%,
        transparent 72%
    );
    opacity: 0;
    pointer-events: none;
}
.gr-floor .gr-inlight {
    background: radial-gradient(closest-side, white, var(--gr-glow-hot) 45%, var(--gr-glow));
}

.gr-floor {
    width: var(--gr-w);
    height: var(--gr-d);
    margin-left: calc(var(--gr-w) / -2);
    margin-top: calc(var(--gr-d) / -2);
    transform: rotateX(90deg) translateZ(calc(var(--gr-h) / -2));
    background: var(--gr-paper-deep);
}

/* ---- ribbon ---------------------------------------------------------------------- */

/* A satin band: rounded across its width, with one bright specular streak. */
.gr-band {
    position: absolute;
    background:
        linear-gradient(
            90deg,
            transparent 36%,
            rgb(255 255 255 / 0.5) 45%,
            rgb(255 255 255 / 0.08) 52%,
            transparent 60%
        ),
        linear-gradient(
            90deg,
            var(--gr-ribbon-lo),
            var(--gr-ribbon) 22%,
            var(--gr-ribbon-hi) 46%,
            var(--gr-ribbon) 70%,
            var(--gr-ribbon-lo)
        );
}

/* the vertical band down the middle of each wall and lid side */
.gr-band--v {
    left: 50%;
    top: 0;
    width: var(--gr-band);
    height: 100%;
    margin-left: calc(var(--gr-band) / -2);
    box-shadow: 0 0 2px rgb(0 0 0 / 0.25);
}

/* the cross on the lid top: four arms out from the knot, each anchored at its
   outer end so it can be pulled out from under the knot */
.gr-band--n,
.gr-band--s {
    left: 50%;
    width: var(--gr-band);
    height: 50%;
    margin-left: calc(var(--gr-band) / -2);
}
.gr-band--n {
    top: 0;
    transform-origin: 50% 0;
}
.gr-band--s {
    top: 50%;
    transform-origin: 50% 100%;
}
.gr-band--w,
.gr-band--e {
    top: 50%;
    width: 50%;
    height: var(--gr-band);
    margin-top: calc(var(--gr-band) / -2);
    background:
        linear-gradient(
            180deg,
            transparent 36%,
            rgb(255 255 255 / 0.5) 45%,
            rgb(255 255 255 / 0.08) 52%,
            transparent 60%
        ),
        linear-gradient(
            180deg,
            var(--gr-ribbon-lo),
            var(--gr-ribbon) 22%,
            var(--gr-ribbon-hi) 46%,
            var(--gr-ribbon) 70%,
            var(--gr-ribbon-lo)
        );
}
.gr-band--w {
    left: 0;
    transform-origin: 0 50%;
}
.gr-band--e {
    left: 50%;
    transform-origin: 100% 50%;
}

/* ---- lid ---------------------------------------------------------------------------- */

.gr-lid-hint {
    /* the lid sits over the top of the walls, overlapping them by most of its height */
    top: calc(50% - var(--gr-h) / 2 + var(--gr-lh) * 0.32);
}

.gr-lid-top {
    width: var(--gr-lw);
    height: var(--gr-ld);
    margin-left: calc(var(--gr-lw) / -2);
    margin-top: calc(var(--gr-ld) / -2);
    transform: rotateX(90deg) translateZ(calc(var(--gr-lh) / 2));
    background:
        radial-gradient(130% 100% at 15% 10%, rgb(255 255 255 / 0.16), transparent 60%),
        linear-gradient(135deg, var(--gr-paper-top), var(--gr-paper-lid));
    /* a soft highlight along the rim */
    box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.14);
}
.gr-lid-under {
    width: var(--gr-lw);
    height: var(--gr-ld);
    margin-left: calc(var(--gr-lw) / -2);
    margin-top: calc(var(--gr-ld) / -2);
    transform: rotateX(-90deg) translateZ(calc(var(--gr-lh) / -2));
    background: var(--gr-paper-deep);
}

.gr-lid-side {
    width: var(--gr-lw);
    height: var(--gr-lh);
    margin-left: calc(var(--gr-lw) / -2);
    margin-top: calc(var(--gr-lh) / -2);
}
.gr-lid-side--front {
    transform: translateZ(calc(var(--gr-ld) / 2));
}
.gr-lid-side--back {
    transform: rotateY(180deg) translateZ(calc(var(--gr-ld) / 2));
}
.gr-lid-side--right,
.gr-lid-side--left {
    width: var(--gr-ld);
    margin-left: calc(var(--gr-ld) / -2);
}
.gr-lid-side--right {
    transform: rotateY(90deg) translateZ(calc(var(--gr-lw) / 2));
}
.gr-lid-side--left {
    transform: rotateY(-90deg) translateZ(calc(var(--gr-lw) / 2));
}
/* the lip of the lid catches the light along its top edge and shades its own underside */
.gr-lid-side.gr-face--out {
    background: linear-gradient(180deg, var(--gr-paper-hi), var(--gr-color));
    box-shadow:
        inset 0 1px 0 rgb(255 255 255 / 0.35),
        inset 0 -1px 0 rgb(0 0 0 / 0.3);
}

/* ---- bow (flat layer over the lid) ------------------------------------------------- */

.gr-bow {
    position: absolute;
    left: calc(50% + var(--gr-s) * var(--gr-top-x));
    bottom: calc(var(--gr-s) * (var(--gr-top-y) - 0.08));
    width: calc(var(--gr-s) * 0.56);
    height: calc(var(--gr-s) * 0.32);
    margin-left: calc(var(--gr-s) * -0.28);
    transform-origin: 50% 75%;
    pointer-events: none;
    /* Its own layer from the start (17 Dec, gift-fixes). The bow fades and
       moves as it unties, which lifts it onto a layer of its own on the tap,
       and the first time the GPU drew the loops' soft shadows and the notched
       tails on that new layer it stopped for about 100 ms to build the
       programs for them. Drawn on its own layer from the first frame, those
       programs are built while the box still sits waiting. */
    will-change: transform, opacity;
}

.gr-bow-hint > span {
    position: absolute;
    display: block;
}

/* the bow's soft shadow on the lid */
.gr-bow-shadow {
    left: 8%;
    right: 8%;
    bottom: 4%;
    height: 34%;
    border-radius: 50%;
    background: radial-gradient(closest-side, rgb(0 0 0 / 0.35), transparent);
}

/* Each loop: a bright ridge along its top, darkening into the fold at the knot. */
.gr-loop {
    top: 4%;
    width: 48%;
    height: 64%;
    border-radius: 58% 42% 48% 52% / 62% 58% 42% 38%;
    box-shadow:
        inset 0 calc(var(--gr-s) * 0.012) calc(var(--gr-s) * 0.006) rgb(255 255 255 / 0.45),
        inset 0 calc(var(--gr-s) * -0.03) calc(var(--gr-s) * 0.04) rgb(0 0 0 / 0.25),
        0 calc(var(--gr-s) * 0.008) calc(var(--gr-s) * 0.02) rgb(0 0 0 / 0.3);
}
.gr-loop--l {
    left: 3%;
    transform-origin: 96% 70%;
    transform: rotate(-14deg);
    background:
        /* the fold: the loop turns under itself where it meets the knot */
        radial-gradient(70% 55% at 100% 62%, var(--gr-ribbon-fold), transparent 70%),
        /* the ridge: a bright line along the top of the loop */
        radial-gradient(80% 40% at 42% 18%, rgb(255 255 255 / 0.45), transparent 70%),
        linear-gradient(165deg, var(--gr-ribbon-hi), var(--gr-ribbon) 40%, var(--gr-ribbon-lo) 90%);
}
.gr-loop--r {
    right: 3%;
    border-radius: 42% 58% 52% 48% / 58% 62% 38% 42%;
    transform-origin: 4% 70%;
    transform: rotate(14deg);
    /* the light comes from the left, so this loop sits a step darker */
    background:
        radial-gradient(70% 55% at 0% 62%, var(--gr-ribbon-fold), transparent 70%),
        radial-gradient(80% 40% at 58% 18%, rgb(255 255 255 / 0.3), transparent 70%),
        linear-gradient(
            195deg,
            var(--gr-ribbon),
            var(--gr-ribbon-shade) 40%,
            var(--gr-ribbon-lo) 90%
        );
}

.gr-knot {
    left: 50%;
    top: 30%;
    width: 19%;
    height: 42%;
    margin-left: -9.5%;
    border-radius: 34%;
    background: linear-gradient(
        95deg,
        var(--gr-ribbon-lo),
        var(--gr-ribbon-hi) 38%,
        var(--gr-ribbon) 62%,
        var(--gr-ribbon-lo)
    );
    box-shadow:
        0 calc(var(--gr-s) * 0.006) calc(var(--gr-s) * 0.015) rgb(0 0 0 / 0.35),
        inset 0 calc(var(--gr-s) * 0.008) calc(var(--gr-s) * 0.004) rgb(255 255 255 / 0.35);
}

.gr-tail {
    top: 56%;
    width: 13%;
    height: 52%;
    /* a notched end */
    clip-path: polygon(0 0, 100% 0, 100% 100%, 50% 82%, 0 100%);
    transform-origin: 50% 0;
}
.gr-tail--l {
    left: 38%;
    transform: rotate(28deg);
    background: linear-gradient(
        90deg,
        var(--gr-ribbon-lo),
        var(--gr-ribbon-hi) 45%,
        var(--gr-ribbon-lo)
    );
}
.gr-tail--r {
    left: 49%;
    transform: rotate(-24deg);
    background: linear-gradient(
        90deg,
        var(--gr-ribbon-lo),
        var(--gr-ribbon) 45%,
        var(--gr-ribbon-fold)
    );
}

/* ---- light (flat layers at the mouth of the box) ----------------------------------- */

.gr-burst {
    position: absolute;
    left: 50%;
    bottom: calc(var(--gr-s) * var(--gr-mouth-y));
    width: 0;
    height: 0;
    pointer-events: none;
    z-index: 2;
}

.gr-burst > span {
    position: absolute;
    display: block;
    opacity: 0;
}

/* a brief sliver of light at the seam the moment the lid cracks open */
.gr-flash {
    left: calc(var(--gr-s) * -0.55);
    top: calc(var(--gr-s) * -0.06);
    width: calc(var(--gr-s) * 1.1);
    height: calc(var(--gr-s) * 0.12);
    border-radius: 50%;
    /* light leaking out of the gap as the lid separates */
    background: radial-gradient(
        closest-side,
        var(--gr-glow-hot),
        var(--gr-glow-soft) 55%,
        transparent
    );
    /* No blur filter: the gradient is already soft, and a blur makes the GPU
       build a blur shader on the first tap (see mixOklab). */
}

/* a column of light rising out of the box */
.gr-column {
    left: calc(var(--gr-s) * -0.34);
    bottom: 0;
    width: calc(var(--gr-s) * 0.68);
    height: calc(var(--gr-s) * 1.1);
    border-radius: 50% 50% 40% 40%;
    /* Fades up and out to both sides from the mouth, which is what a blur
       filter did before; the filter cost a new GPU shader on the first tap. */
    background: radial-gradient(
        farthest-side at 50% 100%,
        var(--gr-glow-soft),
        var(--gr-glow-faint) 55%,
        transparent
    );
}

/* the wide, soft bloom around everything */
.gr-bloom {
    left: calc(var(--gr-s) * -0.85);
    bottom: calc(var(--gr-s) * -0.45);
    width: calc(var(--gr-s) * 1.7);
    height: calc(var(--gr-s) * 1.5);
    border-radius: 50%;
    background: radial-gradient(
        closest-side,
        var(--gr-glow-soft),
        var(--gr-glow-faint) 50%,
        transparent
    );
}

/* a handful of specks riding the light up */
.gr-burst > .gr-motes {
    left: 0;
    bottom: 0;
    opacity: 1;
}
.gr-mote {
    position: absolute;
    display: block;
    left: calc(var(--gr-s) * var(--gr-mx));
    bottom: 0;
    width: calc(var(--gr-s) * var(--gr-mr));
    height: calc(var(--gr-s) * var(--gr-mr));
    margin-left: calc(var(--gr-s) * var(--gr-mr) / -2);
    border-radius: 50%;
    background: radial-gradient(
        closest-side,
        white,
        var(--gr-glow-hot) 35%,
        var(--gr-glow-soft) 65%,
        transparent
    );
    opacity: 0;
}
.gr-mote:nth-child(1) {
    --gr-mx: -0.22;
    --gr-mr: 0.07;
    --gr-md: 0;
    --gr-my: 0.95;
    --gr-mdx: -0.08;
    --gr-mo: 0.9;
}
.gr-mote:nth-child(2) {
    --gr-mx: 0.12;
    --gr-mr: 0.045;
    --gr-md: 0.08;
    --gr-my: 1.2;
    --gr-mdx: 0.1;
    --gr-mo: 0.75;
}
.gr-mote:nth-child(3) {
    --gr-mx: -0.04;
    --gr-mr: 0.085;
    --gr-md: 0.15;
    --gr-my: 0.8;
    --gr-mdx: 0.03;
    --gr-mo: 1;
}
.gr-mote:nth-child(4) {
    --gr-mx: 0.26;
    --gr-mr: 0.055;
    --gr-md: 0.2;
    --gr-my: 1.05;
    --gr-mdx: 0.12;
    --gr-mo: 0.6;
}
.gr-mote:nth-child(5) {
    --gr-mx: -0.3;
    --gr-mr: 0.035;
    --gr-md: 0.27;
    --gr-my: 1.3;
    --gr-mdx: -0.14;
    --gr-mo: 0.55;
}
.gr-mote:nth-child(6) {
    --gr-mx: 0.06;
    --gr-mr: 0.04;
    --gr-md: 0.34;
    --gr-my: 1.4;
    --gr-mdx: -0.05;
    --gr-mo: 0.85;
}
.gr-mote:nth-child(7) {
    --gr-mx: -0.14;
    --gr-mr: 0.042;
    --gr-md: 0.42;
    --gr-my: 1.1;
    --gr-mdx: -0.02;
    --gr-mo: 0.7;
}
.gr-mote:nth-child(8) {
    --gr-mx: 0.2;
    --gr-mr: 0.06;
    --gr-md: 0.5;
    --gr-my: 0.9;
    --gr-mdx: 0.06;
    --gr-mo: 0.8;
}

/* ---- content ------------------------------------------------------------------------ */

/* A line at the mouth of the open box: below it, the content is hidden, so
   it seems to rise from inside. clip-path does not change layout. */
.gr-emerge {
    position: absolute;
    left: 50%;
    bottom: calc(var(--gr-s) * var(--gr-mouth-open-y));
    width: 0;
    height: 0;
    z-index: 3;
    clip-path: inset(-100vh -100vw 0 -100vw);
}

.gr-content {
    position: absolute;
    left: 0;
    /* settles with a small gap above the back of the rim */
    bottom: calc(var(--gr-s) * (var(--gr-rim-open-y) - var(--gr-mouth-open-y) + 0.08));
    opacity: 0;
    transform: translateX(-50%)
        translateY(calc(100% + var(--gr-s) * (var(--gr-rim-open-y) - var(--gr-mouth-open-y) + 0.1)))
        scale(0.82);
    transform-origin: 50% 100%;
    pointer-events: none;
}

/* ---- open state ------------------------------------------------------------------- */

.ft-gift-reveal[data-open] .gr-content {
    opacity: 1;
    transform: translateX(-50%);
    pointer-events: auto;
}
.ft-gift-reveal[data-open] .gr-spill {
    opacity: 0.7;
}
.ft-gift-reveal[data-open] .gr-groundglow {
    opacity: 0.8;
}
.ft-gift-reveal[data-open] .gr-column {
    opacity: 0.55;
}
.ft-gift-reveal[data-open] .gr-bloom {
    opacity: 0.6;
}
.ft-gift-reveal[data-open] .gr-inlight {
    opacity: 1;
}
.ft-gift-reveal[data-open] .gr-box {
    opacity: 1;
}
.ft-gift-reveal[data-open] .gr-shadow {
    opacity: 0.7;
}
.ft-gift-reveal[data-open]:not([data-motion="reduced"]) .gr-burst {
    transform: translateY(calc(var(--gr-s) * (var(--gr-mouth-y) - var(--gr-mouth-open-y))));
}
.ft-gift-reveal[data-open]:not([data-motion="reduced"]) .gr-sinker {
    transform: translateY(calc(var(--gr-s) * 0.1)) scale(0.86);
}
/* the ribbon peels away: the arms on the lid pull out from under the knot,
   then the bands down the sides drop off */
.ft-gift-reveal[data-open]:not([data-motion="reduced"]) .gr-band--n,
.ft-gift-reveal[data-open]:not([data-motion="reduced"]) .gr-band--s {
    transform: scaleY(0);
}
.ft-gift-reveal[data-open]:not([data-motion="reduced"]) .gr-band--w,
.ft-gift-reveal[data-open]:not([data-motion="reduced"]) .gr-band--e {
    transform: scaleX(0);
}
.ft-gift-reveal[data-open]:not([data-motion="reduced"]) .gr-band--v {
    transform: translateY(105%);
}
.ft-gift-reveal[data-open]:not([data-motion="reduced"]) .gr-bow {
    transform: translateY(calc(var(--gr-s) * -0.1)) scale(0.8);
    opacity: 0;
}
.ft-gift-reveal[data-open]:not([data-motion="reduced"]) .gr-loop--l {
    transform: rotate(-58deg) scale(0.75, 0.6);
}
.ft-gift-reveal[data-open]:not([data-motion="reduced"]) .gr-loop--r {
    transform: rotate(58deg) scale(0.75, 0.6);
}
.ft-gift-reveal[data-open]:not([data-motion="reduced"]) .gr-tail--l {
    transform: rotate(6deg) scaleY(1.25);
}
.ft-gift-reveal[data-open]:not([data-motion="reduced"]) .gr-tail--r {
    transform: rotate(-4deg) scaleY(1.25);
}
.ft-gift-reveal[data-open]:not([data-motion="reduced"]) .gr-knot {
    transform: scale(0.6);
}
/* the lid comes straight up and tips back... */
.ft-gift-reveal[data-open]:not([data-motion="reduced"]) .gr-lid-lift {
    transform: translateY(calc(var(--gr-s) * -0.32)) rotateX(22deg);
}
/* ...then sails off up and to the right along an arc, fading as it goes */
.ft-gift-reveal[data-open]:not([data-motion="reduced"]) .gr-lid {
    transform: translate3d(
            calc(var(--gr-s) * 0.85),
            calc(var(--gr-s) * -0.55),
            calc(var(--gr-s) * -0.9)
        )
        rotateX(40deg) rotateZ(-16deg) scale(0.9);
}
.ft-gift-reveal[data-open]:not([data-motion="reduced"]) .gr-lid > .gr-face {
    opacity: 0;
}

/* ---- motion ------------------------------------------------------------------------- */

/* Every transition below reads its timing from the root (gift-reveal-core).
   Resting rules carry the closing timeline; [data-open] rules the opening one. */

.gr-content {
    transition:
        opacity var(--gr-c-reveal-dur) var(--ft-ease-in, cubic-bezier(0.7, 0, 0.84, 0))
            var(--gr-c-reveal-delay),
        transform var(--gr-c-reveal-dur) var(--ft-ease-in, cubic-bezier(0.7, 0, 0.84, 0))
            var(--gr-c-reveal-delay);
}
.gr-burst {
    transition: transform var(--gr-c-reveal-dur) var(--ft-ease-inout, cubic-bezier(0.4, 0, 0.2, 1))
        var(--gr-c-reveal-delay);
}
.gr-spill,
.gr-groundglow,
.gr-column,
.gr-bloom,
.gr-inlight,
.gr-box,
.gr-shadow {
    transition: opacity var(--gr-c-burst-dur) var(--ft-ease-inout, cubic-bezier(0.4, 0, 0.2, 1))
        var(--gr-c-burst-delay);
}
.gr-sinker {
    transition: transform var(--gr-c-lid-dur) var(--ft-ease-out, cubic-bezier(0.16, 1, 0.3, 1))
        var(--gr-c-reveal-delay);
}
/* closing ties the ribbon back on: sides first, then the arms, then the bow */
.gr-band--v {
    transition: transform calc(var(--gr-c-untie-dur) * 0.5)
        var(--ft-ease-out, cubic-bezier(0.16, 1, 0.3, 1)) var(--gr-c-untie-delay);
}
.gr-band--n,
.gr-band--s,
.gr-band--w,
.gr-band--e {
    transition: transform calc(var(--gr-c-untie-dur) * 0.5)
        var(--ft-ease-out, cubic-bezier(0.16, 1, 0.3, 1))
        calc(var(--gr-c-untie-delay) + var(--gr-c-untie-dur) * 0.25);
}
.gr-bow,
.gr-loop,
.gr-tail,
.gr-knot {
    transition:
        transform calc(var(--gr-c-untie-dur) * 0.5) var(--ft-ease-out, cubic-bezier(0.16, 1, 0.3, 1))
            calc(var(--gr-c-untie-delay) + var(--gr-c-untie-dur) * 0.5),
        opacity calc(var(--gr-c-untie-dur) * 0.5) var(--ft-ease-out, cubic-bezier(0.16, 1, 0.3, 1))
            calc(var(--gr-c-untie-delay) + var(--gr-c-untie-dur) * 0.5);
}
.gr-lid-lift,
.gr-lid {
    transition: transform var(--gr-c-lid-dur) var(--ft-ease-out, cubic-bezier(0.16, 1, 0.3, 1))
        var(--gr-c-lid-delay);
}
.gr-lid > .gr-face {
    transition: opacity calc(var(--gr-c-lid-dur) * 0.5)
        var(--ft-ease-out, cubic-bezier(0.16, 1, 0.3, 1)) var(--gr-c-lid-delay);
}

.ft-gift-reveal[data-open] .gr-content {
    transition:
        opacity calc(var(--gr-o-reveal-dur) * 0.3) var(--ft-ease-out, cubic-bezier(0.16, 1, 0.3, 1))
            var(--gr-o-reveal-delay),
        transform var(--gr-o-reveal-dur) var(--ft-ease-out, cubic-bezier(0.16, 1, 0.3, 1))
            var(--gr-o-reveal-delay);
}
.ft-gift-reveal[data-open] .gr-burst {
    transition: transform var(--gr-o-reveal-dur) var(--ft-ease-inout, cubic-bezier(0.4, 0, 0.2, 1))
        var(--gr-o-reveal-delay);
}
.ft-gift-reveal[data-open] .gr-spill,
.ft-gift-reveal[data-open] .gr-groundglow,
.ft-gift-reveal[data-open] .gr-column,
.ft-gift-reveal[data-open] .gr-bloom,
.ft-gift-reveal[data-open] .gr-inlight {
    transition: opacity calc(var(--gr-o-burst-dur) * 0.6)
        var(--ft-ease-out, cubic-bezier(0.16, 1, 0.3, 1)) var(--gr-o-burst-delay);
}
.ft-gift-reveal[data-open] .gr-box,
.ft-gift-reveal[data-open] .gr-shadow {
    transition: opacity var(--gr-o-reveal-dur) var(--ft-ease-inout, cubic-bezier(0.4, 0, 0.2, 1))
        var(--gr-o-reveal-delay);
}
.ft-gift-reveal[data-open] .gr-sinker {
    transition: transform var(--gr-o-reveal-dur) var(--ft-ease-inout, cubic-bezier(0.4, 0, 0.2, 1))
        var(--gr-o-reveal-delay);
}
/* opening: the bow gives first, the arms pull out, the sides drop */
.ft-gift-reveal[data-open] .gr-bow,
.ft-gift-reveal[data-open] .gr-loop,
.ft-gift-reveal[data-open] .gr-tail,
.ft-gift-reveal[data-open] .gr-knot {
    transition:
        transform calc(var(--gr-o-untie-dur) * 0.45) var(--ft-ease-out, cubic-bezier(0.16, 1, 0.3, 1))
            var(--gr-o-untie-delay),
        opacity calc(var(--gr-o-untie-dur) * 0.45) var(--ft-ease-in, cubic-bezier(0.7, 0, 0.84, 0))
            var(--gr-o-untie-delay);
}
.ft-gift-reveal[data-open] .gr-band--n,
.ft-gift-reveal[data-open] .gr-band--s,
.ft-gift-reveal[data-open] .gr-band--w,
.ft-gift-reveal[data-open] .gr-band--e {
    transition: transform calc(var(--gr-o-untie-dur) * 0.45)
        var(--ft-ease-inout, cubic-bezier(0.4, 0, 0.2, 1))
        calc(var(--gr-o-untie-delay) + var(--gr-o-untie-dur) * 0.15);
}
.ft-gift-reveal[data-open] .gr-band--v {
    transition: transform calc(var(--gr-o-untie-dur) * 0.55)
        var(--ft-ease-in, cubic-bezier(0.7, 0, 0.84, 0))
        calc(var(--gr-o-untie-delay) + var(--gr-o-untie-dur) * 0.4);
}
/* the lid comes straight up and tips back... */
.ft-gift-reveal[data-open] .gr-lid-lift {
    transition: transform calc(var(--gr-o-lid-dur) * 0.45)
        var(--ft-ease-out, cubic-bezier(0.16, 1, 0.3, 1)) var(--gr-o-lid-delay);
}
/* ...then sails off along an arc and fades out over the second half */
.ft-gift-reveal[data-open] .gr-lid {
    transition: transform calc(var(--gr-o-lid-dur) * 0.8)
        var(--ft-ease-inout, cubic-bezier(0.4, 0, 0.2, 1))
        calc(var(--gr-o-lid-delay) + var(--gr-o-lid-dur) * 0.2);
}
.ft-gift-reveal[data-open] .gr-lid > .gr-face {
    transition: opacity calc(var(--gr-o-lid-dur) * 0.55)
        var(--ft-ease-inout, cubic-bezier(0.4, 0, 0.2, 1))
        calc(var(--gr-o-lid-delay) + var(--gr-o-lid-dur) * 0.45);
}

/* One-shot keyframes: only after a real change, never on mount. */
.ft-gift-reveal[data-animate][data-open]:not([data-motion="reduced"]) .gr-wiggle {
    animation: gr-anticipate var(--gr-o-anticipate-dur)
        var(--ft-ease-inout, cubic-bezier(0.4, 0, 0.2, 1)) var(--gr-o-anticipate-delay) both;
}
.ft-gift-reveal[data-animate][data-open]:not([data-motion="reduced"]) .gr-bow-wiggle {
    animation: gr-anticipate-flat var(--gr-o-anticipate-dur)
        var(--ft-ease-inout, cubic-bezier(0.4, 0, 0.2, 1)) var(--gr-o-anticipate-delay) both;
}
.ft-gift-reveal[data-animate][data-open]:not([data-motion="reduced"]) .gr-flash {
    animation: gr-flash calc(var(--gr-o-lid-dur) * 0.35)
        var(--ft-ease-out, cubic-bezier(0.16, 1, 0.3, 1))
        calc(var(--gr-o-lid-delay) + var(--gr-o-lid-dur) * 0.08) both;
}
.ft-gift-reveal[data-animate][data-open]:not([data-motion="reduced"]) .gr-bloom {
    animation: gr-flare var(--gr-o-burst-dur) var(--ft-ease-out, cubic-bezier(0.16, 1, 0.3, 1))
        var(--gr-o-burst-delay) both;
}
.ft-gift-reveal[data-animate][data-open]:not([data-motion="reduced"]) .gr-mote {
    animation: gr-rise calc(var(--gr-o-burst-dur) * 0.9)
        var(--ft-ease-out, cubic-bezier(0.16, 1, 0.3, 1))
        calc(var(--gr-o-burst-delay) + var(--gr-o-burst-dur) * var(--gr-md)) both;
}

/* Idle hint while closed: the lid gives a small hop and a sheen crosses the paper. */
.ft-gift-reveal:not([data-open], [data-motion="reduced"]) .gr-button:hover .gr-lid-hint,
.ft-gift-reveal:not([data-open], [data-motion="reduced"]) .gr-button:focus-visible .gr-lid-hint,
.ft-gift-reveal:not([data-open], [data-motion="reduced"]) .gr-button:hover .gr-bow-hint,
.ft-gift-reveal:not([data-open], [data-motion="reduced"]) .gr-button:focus-visible .gr-bow-hint {
    animation: gr-hint var(--ft-duration-entrance, 600ms)
        var(--ft-ease-out, cubic-bezier(0.16, 1, 0.3, 1)) both;
}
.ft-gift-reveal:not([data-open], [data-motion="reduced"]) .gr-button:hover .gr-sheen,
.ft-gift-reveal:not([data-open], [data-motion="reduced"]) .gr-button:focus-visible .gr-sheen {
    animation: gr-sweep var(--ft-duration-entrance, 600ms)
        var(--ft-ease-inout, cubic-bezier(0.4, 0, 0.2, 1)) both;
}

/* the flat bow follows the box's squash and hop through its own wrappers */
.gr-bow-wiggle,
.gr-bow-hint {
    position: absolute;
    inset: 0;
    pointer-events: none;
}
.gr-bow-wiggle {
    /* pivots at the base of the box, like the box itself */
    transform-origin: 50% calc(100% - var(--gr-s) * var(--gr-base-y));
}

@keyframes gr-anticipate {
    0% {
        transform: none;
    }
    25% {
        transform: scale(1.05, 0.9);
    }
    45% {
        transform: scale(0.98, 1.04) rotateZ(-3deg);
    }
    62% {
        transform: rotateZ(2.5deg);
    }
    80% {
        transform: rotateZ(-1.2deg);
    }
    100% {
        transform: none;
    }
}

/* the same beat for the flat bow: squash reads as a drop, sway as a sway */
@keyframes gr-anticipate-flat {
    0% {
        transform: none;
    }
    25% {
        transform: translateY(calc(var(--gr-s) * 0.07)) scale(1.04, 0.96);
    }
    45% {
        transform: translateY(calc(var(--gr-s) * -0.03)) rotate(-3deg);
    }
    62% {
        transform: rotate(2.5deg);
    }
    80% {
        transform: rotate(-1.2deg);
    }
    100% {
        transform: none;
    }
}

@keyframes gr-flash {
    0% {
        opacity: 0;
        transform: scale(0.96);
    }
    30% {
        opacity: 0.9;
    }
    100% {
        opacity: 0;
        transform: scale(1.04);
    }
}

@keyframes gr-flare {
    0% {
        opacity: 0;
        transform: scale(0.6);
    }
    30% {
        opacity: 1;
        transform: scale(1.12);
    }
    100% {
        transform: scale(1);
    }
}

@keyframes gr-rise {
    0% {
        opacity: 0;
        transform: translate(0, 0) scale(0.5);
    }
    18% {
        opacity: var(--gr-mo);
    }
    70% {
        opacity: calc(var(--gr-mo) * 0.7);
    }
    100% {
        opacity: 0;
        transform: translate(calc(var(--gr-s) * var(--gr-mdx)), calc(var(--gr-s) * var(--gr-my) * -1))
            scale(1);
    }
}

@keyframes gr-hint {
    0%,
    100% {
        transform: none;
    }
    30% {
        transform: translateY(calc(var(--gr-s) * -0.05)) rotateZ(-1.5deg);
    }
    55% {
        transform: none;
    }
    72% {
        transform: translateY(calc(var(--gr-s) * -0.015));
    }
}

@keyframes gr-sweep {
    from {
        background-position: 0% 0;
    }
    to {
        background-position: 100% 0;
    }
}

/* ---- reduced motion: nothing travels, the box and the content cross-fade ---------------- */

/* The travel rules and the one-shot keyframes above already skip this mode; what is
   left is opacity. */
.ft-gift-reveal[data-motion="reduced"] .gr-content {
    transform: translateX(-50%);
}
.ft-gift-reveal[data-motion="reduced"][data-open] .gr-box,
.ft-gift-reveal[data-motion="reduced"][data-open] .gr-shadow,
.ft-gift-reveal[data-motion="reduced"][data-open] .gr-bow {
    opacity: 0;
}`;

if (typeof document !== "undefined" && !document.getElementById("ft-gift-reveal-styles")) {
    const style = document.createElement("style");
    style.id = "ft-gift-reveal-styles";
    style.textContent = FANCY_UI_STYLES;
    document.head.appendChild(style);
}

export default GiftReveal