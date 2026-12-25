/**
 * The Bloom motion gallery. Development surface, at #/app/gallery/bloom-motion.
 *
 * Every vivid reaction (bloomVivid.ts) with a play button, at the top bar's
 * size and at the large reward size, with a reduced motion switch and a light
 * or dark switch. A reviewer plays a reaction here and holds it beside the
 * reference reel.
 *
 * THE CONTACT SHEETS. Add "?sheet=NAME" to the address and the page becomes a
 * grid of frozen frames 33 ms apart, each stamped with its time, laid out like
 * the reference's own sheets (eight across, four rows a page). The frames are
 * drawn by the same sampler the live berry runs on, so a sheet shows exactly
 * what the loop writes at that moment. Other address options, all optional:
 *   size     the berry's size in px (default 96; 36 is the top bar)
 *   page     which page of frames, from 0
 *   rows     rows of eight on a page (default 4)
 *   step     ms between frames (default 33)
 *   reduced  1 shows the reduced motion version of every frame
 *   eyes     medium, large or xlarge: the eye sizes the owner is choosing between
 *   theme    light or dark page behind the grid's dark cells
 * "?sheet=blink" is the idle berry through one blink.
 *
 * Not a tab and never linked from the app: App.tsx loads it behind a lazy
 * import, so none of it is in the game's first download.
 */

import { useEffect, useState, type ReactNode } from "react";
import { Berry } from "./Berry";
import {
  FRAME_MS,
  VIVID,
  VIVID_BLINK,
  VIVID_FACE,
  VIVID_REACTIONS,
  blinkSheetTimes,
  sheetTimes,
  type EyeSize,
  type VividReaction,
} from "./bloomVivid";
import { useBloomVivid } from "./useBloomVivid";
import { hashParam, hrefForGallery } from "../app/routes";

/** The Hud's berry in the top bar is 36 px; 160 px is the reward moment. */
const SIZES = [36, 160] as const;
/** Frames on one page of a contact sheet: eight across, four down, like the reference's. */
const SHEET_PAGE = 32;

const BUTTON = "press min-h-11 rounded-xl border border-bb-border bg-bb-card px-4 text-scale-sm font-semibold text-bb-foreground";

/** Put the dark theme on or off for as long as this page is open, then put back whatever was there. */
function usePageTheme(dark: boolean | null): void {
  useEffect(() => {
    if (dark === null) return undefined;
    const root = document.documentElement;
    const was = root.classList.contains("dark");
    root.classList.toggle("dark", dark);
    return () => {
      root.classList.toggle("dark", was);
    };
  }, [dark]);
}

/* ------------------------------------------------------------ contact sheet -- */

function ContactSheet({ name, reduced }: { readonly name: string; readonly reduced: boolean }) {
  const size = Number(hashParam("size") ?? "96") || 96;
  const page = Number(hashParam("page") ?? "0") || 0;
  const step = Number(hashParam("step") ?? "0") || 0;
  const isBlink = name === "blink";
  // Which of the eye sizes to draw (VIVID_FACE.sizes), for the owner's side by side; the chosen default otherwise.
  const askedEyes = hashParam("eyes");
  const eyes = askedEyes !== null && askedEyes in VIVID_FACE.sizes ? (askedEyes as EyeSize) : undefined;
  const reaction = (VIVID_REACTIONS as readonly string[]).includes(name) ? (name as VividReaction) : undefined;
  let times: readonly number[] = isBlink ? blinkSheetTimes() : reaction !== undefined ? sheetTimes(reaction) : [];
  if (step > 0 && times.length > 0) {
    const end = times[times.length - 1] ?? 0;
    times = Array.from({ length: Math.floor(end / step) + 1 }, (_, i) => Math.round(i * step));
  }
  const perPage = (Number(hashParam("rows") ?? "0") || SHEET_PAGE / 8) * 8;
  const shown = times.slice(page * perPage, (page + 1) * perPage);
  // Room above the berry for this reaction's own highest jump (the body is 0.72 of the box), and no more.
  const jump = reaction === undefined ? 0 : Math.max(0, ...(VIVID[reaction].tracks.y ?? []).map((key) => key[1]));
  const cellHeight = Math.round(size * (1.3 + jump * 0.72)) + 24;
  return (
    <div data-bloom-sheet={name} style={{ background: "#000", padding: 2, minHeight: "100dvh" }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(8, 1fr)", gap: 2 }}>
        {shown.map((t) => (
          <div
            key={t}
            data-sheet-cell={t}
            style={{ position: "relative", height: cellHeight, background: "#15171e", overflow: "hidden", display: "flex", alignItems: "flex-end", justifyContent: "center", paddingBottom: Math.round(size * 0.22) }}
          >
            <span style={{ position: "absolute", left: 3, top: 1, color: "#ffee00", font: "700 12px/1.2 ui-monospace, Consolas, monospace" }}>
              {(t / 1000).toFixed(3)}
            </span>
            <Berry vivid={reaction} frozenAtMs={t} sizePx={size} reducedMotion={reduced} eyeSize={eyes} />
          </div>
        ))}
      </div>
      {shown.length === 0 ? <p style={{ color: "#fff", padding: 16 }}>No frames: unknown reaction or page past the end.</p> : null}
    </div>
  );
}

/* ----------------------------------------------------------------- the page -- */

function Card({ title, note, children }: { readonly title: string; readonly note: string; readonly children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-bb-border bg-bb-card p-4">
      <h2 className="text-scale-lg font-semibold text-bb-foreground">{title}</h2>
      <p className="mt-1 text-scale-sm text-bb-muted-foreground">{note}</p>
      <div className="mt-3">{children}</div>
    </section>
  );
}

/** The two sizes side by side, standing on one line, with room above for a jump. */
function Stage({ children }: { readonly children: (size: number) => ReactNode }) {
  return (
    <div className="flex h-72 items-end justify-center gap-16 pb-6">
      {SIZES.map((size) => (
        <figure key={size} className="flex flex-col items-center gap-2">
          {children(size)}
          <figcaption className="text-scale-xs text-bb-muted-foreground">{size === 36 ? "36 px, top bar" : `${size} px, large`}</figcaption>
        </figure>
      ))}
    </div>
  );
}

/** One reaction with its own play button, so playing it moves only its own two berries. */
function ReactionCard({ name, reduced }: { readonly name: VividReaction; readonly reduced: boolean }) {
  const spec = VIVID[name];
  const [run, setRun] = useState<{ readonly on: boolean; readonly key: number }>({ on: false, key: 0 });
  return (
    <Card title={name} note={`${spec.trigger}. ${spec.durationMs} ms in all, body still by ${spec.bodyDoneMs} ms.`}>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={BUTTON} data-play={name} onClick={() => setRun((r) => ({ on: true, key: r.key + 1 }))}>
          Play {name}
        </button>
        {spec.holdEnd ? (
          <button type="button" className={BUTTON} data-reset={name} onClick={() => setRun((r) => ({ on: false, key: r.key + 1 }))}>
            Reset
          </button>
        ) : null}
        <a className={`${BUTTON} inline-flex items-center`} href={`${hrefForGallery("bloom-motion")}?sheet=${name}`}>
          Contact sheet
        </a>
      </div>
      <Stage>{(size) => <Berry vivid={run.on ? name : undefined} vividKey={run.key} sizePx={size} reducedMotion={reduced} />}</Stage>
    </Card>
  );
}

/**
 * The poke, on a real button: 44 px at least, reachable by keyboard, with a
 * name a screen reader can say. One tap squashes, a second within a second
 * huffs, a third makes Bloom dizzy for a moment.
 */
function PokeCard({ reduced }: { readonly reduced: boolean }) {
  const small = useBloomVivid();
  const large = useBloomVivid();
  const [said, setSaid] = useState("");
  // Spoken a moment after each tap: what the poke did. The squash itself starts on press (useBloomVivid).
  const tell = (which: typeof small) => () => {
    const played = which.berry.vivid;
    setSaid(played === "dizzy" ? "Too many pokes at once. Bloom needs a second." : "");
  };
  return (
    <Card title="Poke the berry" note="Tap or press Enter on either berry. Three quick taps and it is dizzy, then it recovers with a smile.">
      <Stage>
        {(size) => {
          const which = size === 36 ? small : large;
          return (
            <button
              type="button"
              data-poke={size}
              aria-label="Bloom. Tap to poke"
              {...which.pokeHandlers}
              data-own-tap=""
              onClick={tell(which)}
              className="grid min-h-11 min-w-11 place-items-end justify-items-center rounded-full bg-transparent p-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4"
              style={{ touchAction: "manipulation" }}
            >
              <Berry {...which.berry} sizePx={size} reducedMotion={reduced} />
            </button>
          );
        }}
      </Stage>
      <p role="status" aria-live="polite" className="min-h-6 text-center text-scale-sm text-bb-muted-foreground">
        {said}
      </p>
    </Card>
  );
}

export default function BloomMotionGallery({ reducedMotion }: { readonly reducedMotion: boolean }) {
  const sheet = hashParam("sheet");
  const themeParam = hashParam("theme");
  // Starts at the OS setting (or the address's own flag); the switch overrides it for this page only.
  const [reduced, setReduced] = useState(reducedMotion || hashParam("reduced") === "1");
  const [dark, setDark] = useState<boolean | null>(themeParam === "dark" ? true : themeParam === "light" ? false : null);
  const [thinking, setThinking] = useState(false);
  usePageTheme(dark);

  if (sheet !== null) return <ContactSheet name={sheet} reduced={reduced} />;

  return (
    <div className="min-h-dvh overflow-x-clip bg-bb-background p-4 md:p-8">
      <header className="mx-auto max-w-6xl">
        <h1 className="bb-title-face text-scale-2xl font-semibold text-bb-foreground">Bloom in motion</h1>
        <p className="mt-2 max-w-3xl text-scale-sm text-bb-muted-foreground">
          Every reaction is fired by a real event and is over quickly. Eyes swap in one frame. Between reactions Bloom
          breathes, looks around the page and blinks every {VIVID_BLINK.minGapMs / 1000} to {VIVID_BLINK.maxGapMs / 1000} seconds. One frame
          is {Math.round(FRAME_MS)} ms.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <label className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-bb-border bg-bb-card px-3 text-scale-sm font-semibold text-bb-foreground">
            <input type="checkbox" data-toggle="reduced" checked={reduced} onChange={(event) => setReduced(event.target.checked)} />
            Reduced motion (faces and colours only)
          </label>
          <button type="button" className={BUTTON} data-toggle="theme" onClick={() => setDark((d) => !(d ?? document.documentElement.classList.contains("dark")))}>
            Switch light / dark
          </button>
        </div>
      </header>

      <div className="mx-auto mt-6 grid max-w-6xl grid-cols-1 gap-6 lg:grid-cols-2">
        <Card title="Idle and blink" note="A slow breath, looks around the page in no fixed order, and a blink: one frame squashed, one shut, then open.">
          <div className="flex flex-wrap gap-2">
            <label className="inline-flex min-h-11 items-center gap-2 text-scale-sm text-bb-foreground">
              <input type="checkbox" data-toggle="thinking" checked={thinking} onChange={(event) => setThinking(event.target.checked)} />
              Thinking (student idle on a question)
            </label>
            <a className={`${BUTTON} inline-flex items-center`} href={`${hrefForGallery("bloom-motion")}?sheet=blink`}>
              Blink contact sheet
            </a>
          </div>
          <Stage>{(size) => <Berry mood={thinking ? "thinking" : "curious"} sizePx={size} reducedMotion={reduced} />}</Stage>
        </Card>
        <PokeCard reduced={reduced} />
        {VIVID_REACTIONS.map((name) => (
          <ReactionCard key={name} name={name} reduced={reduced} />
        ))}
      </div>
    </div>
  );
}
