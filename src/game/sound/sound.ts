/**
 * Blueberry's sound effects, synthesised with WebAudio. No audio files.
 *
 * WHERE THIS CAME FROM. The owner asked (20 Oct 2026) for gem and coin sounds
 * "like Clash of Clans but our own" and a rewarding sound on every correct
 * answer "like Duolingo, not a copy", with a setting to turn sound off. The
 * engine is the portfolio island's sound module (andliu-portfolio/island,
 * src/core/sound.js: init, setOn, tone, sfx), copied here as Blueberry's own
 * file and typed. The island's driving sounds (honk, engine hum and the rest)
 * were left behind because nothing here drives.
 *
 * WHY SYNTHESISED. An mp3 is a network fetch on the game route's budget and a
 * licence to track; an oscillator weighs nothing. The wrong sound in
 * tabs/trainer/feedbackSound.ts was already built this way and now plays
 * through here, so one switch silences every sound the game makes.
 *
 * THE RULES, in the order they are checked:
 *  1. Sound is ON by default (owner), and the student turns it off in the Me
 *     tab. The choice is a `settings` event in the progress journal, so it
 *     travels with the rest of their settings (`soundOnFrom` below).
 *  2. Nothing is created until the student touches the page. Browsers refuse
 *     to start audio before a gesture, so the first pointer or key press
 *     creates (or wakes) the AudioContext. A sound asked for before that is
 *     simply skipped.
 *  3. A muted phone stays muted. Where the browser supports it (Safari 16.4
 *     and later) the page asks for an "ambient" audio session: sounds obey
 *     the silent switch and mix under the student's music instead of
 *     stopping it.
 *  4. Audio is never load-bearing. Every call is wrapped, because a context
 *     can refuse to exist (autoplay policy, headless capture, tests). A
 *     failure to beep must never become a failure to grade.
 */

import type { EconomyEvent } from "@blueberry/economy";

/** The oscillator shapes in use, a subset of WebAudio's OscillatorType. */
export type ToneType = "sine" | "triangle" | "square" | "sawtooth";

/**
 * The slice of AudioContext this file uses. Typed narrowly so a test can hand
 * in a fake and count what would have played. The filter is optional: a fake
 * without one still plays, just without the warm layer.
 */
export type SoundContext = Pick<AudioContext, "currentTime" | "destination" | "state" | "resume" | "suspend" | "createOscillator" | "createGain"> &
  Partial<Pick<AudioContext, "createBiquadFilter">>;

export interface SoundOptions {
  /** Makes the context on the first gesture. Returns null where audio does not exist. */
  readonly makeContext?: () => SoundContext | null;
}

export interface Sound {
  /** Create or wake the context. Call from inside a user gesture. */
  init(): void;
  /** Let the audio hardware go, for a hidden tab. The next `init` wakes it. */
  suspend(): void;
  setOn(on: boolean): void;
  readonly on: boolean;
  /**
   * One note: `freq` in Hz for `dur` seconds, rising or falling to `slide` Hz
   * when given, starting `delay` seconds from now. Silent when sound is off
   * or before the first gesture.
   */
  tone(freq: number, dur: number, type?: ToneType, gain?: number, slide?: number, delay?: number): void;
  readonly sfx: {
    /** A bright sparkly pickup: a gem or a coin landing in the purse. */
    gem(): void;
    /** A short rising two-note chime: a correct answer. */
    correct(): void;
    /** Two soft falling notes: a wrong answer. Quiet on purpose, a tap on the shoulder. */
    wrong(): void;
  };
}

/** The real context, or null where the browser has none. */
function browserContext(): SoundContext | null {
  try {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    return Ctor === undefined ? null : new Ctor();
  } catch {
    return null;
  }
}

export function createSound(options: SoundOptions = {}): Sound {
  const makeContext = options.makeContext ?? browserContext;
  let ctx: SoundContext | null = null;
  let on = true;

  function init(): void {
    // Nothing to wake while the student has sound off; the switch itself is
    // a gesture, so turning it back on creates the context then.
    if (!on) return;
    try {
      if (ctx === null) ctx = makeContext();
      if (ctx !== null && ctx.state === "suspended") void ctx.resume();
    } catch {
      /* never load-bearing */
    }
  }

  function suspend(): void {
    try {
      if (ctx !== null && ctx.state === "running") void ctx.suspend();
    } catch {
      /* never load-bearing */
    }
  }

  function tone(freq: number, dur: number, type: ToneType = "sine", gain = 0.15, slide?: number, delay = 0): void {
    if (!on || ctx === null) return;
    try {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      const t = ctx.currentTime + delay;
      o.type = type;
      o.frequency.setValueAtTime(freq, t);
      if (slide !== undefined) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
      // A 10 ms attack and an exponential fade: no click at either end.
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g);
      g.connect(ctx.destination);
      o.start(t);
      o.stop(t + dur + 0.03);
    } catch {
      /* never load-bearing */
    }
  }

  /**
   * One struck note with body (owner, 30 Nov 2026: "audio sounds a bit hollow").
   * The old notes were lone triangles and sines high in the treble: a triangle
   * carries only odd harmonics, which is the textbook hollow, clarinet-like
   * colour, and nothing sat under them. A voice is now a stack of partials on
   * one envelope: the fundamental, the octave and the twelfth (the even
   * harmonic is what fills the hollow), a quiet octave below for body, and a
   * low-passed sawtooth for warmth. Upper partials die first, as on a struck
   * bar, so the note rings down rather than switching off.
   */
  function voice(freq: number, dur: number, gain: number, delay = 0, body = 0.22, warmth = 0.12): void {
    if (!on || ctx === null) return;
    try {
      const t = ctx.currentTime + delay;
      const out = ctx.createGain();
      out.gain.setValueAtTime(0.0001, t);
      out.gain.exponentialRampToValueAtTime(gain, t + 0.005);
      out.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      out.connect(ctx.destination);
      const partial = (ratio: number, level: number, life: number, type: ToneType = "sine", filter?: BiquadFilterNode) => {
        if (level <= 0 || ctx === null) return;
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = type;
        o.frequency.setValueAtTime(freq * ratio, t);
        g.gain.setValueAtTime(level, t);
        g.gain.exponentialRampToValueAtTime(level * 0.001, t + dur * life);
        o.connect(g);
        if (filter !== undefined) {
          g.connect(filter);
          filter.connect(out);
        } else g.connect(out);
        o.start(t);
        o.stop(t + dur + 0.03);
      };
      partial(1, 1, 1);
      partial(2, 0.32, 0.7);
      partial(3, 0.1, 0.45);
      partial(0.5, body, 1);
      if (warmth > 0 && ctx.createBiquadFilter !== undefined) {
        const lp = ctx.createBiquadFilter();
        lp.type = "lowpass";
        lp.frequency.setValueAtTime(Math.min(freq * 3, 6000), t);
        lp.Q.setValueAtTime(0.5, t);
        partial(1, warmth, 0.8, "sawtooth", lp);
      }
    } catch {
      /* never load-bearing */
    }
  }

  const sfx = {
    gem() {
      // A glassy ping that jumps up a fifth, with a faint high sparkle on
      // top: E6 then B6, about a quarter of a second end to end. Glassy, so
      // no octave-below body, but the octave partial keeps it from sounding thin.
      voice(1318.5, 0.12, 0.07, 0, 0.08, 0.06);
      voice(1975.5, 0.3, 0.08, 0.06, 0.1, 0.06);
      tone(3951, 0.12, "sine", 0.015, undefined, 0.07);
    },
    correct() {
      // G5 up to C6, a fourth, the second note held longer so it rings like
      // a reward rather than a click.
      voice(784, 0.2, 0.09);
      voice(1046.5, 0.45, 0.1, 0.1);
    },
    wrong() {
      // E flat 4 then B flat 3, 190 ms end to end, kept soft. No red, no klaxon.
      voice(311.1, 0.11, 0.07, 0, 0.3, 0.08);
      voice(233.1, 0.14, 0.07, 0.1, 0.3, 0.08);
    },
  };

  function setOn(next: boolean): void {
    on = next;
  }

  return {
    init,
    suspend,
    setOn,
    get on() {
      return on;
    },
    tone,
    sfx,
  };
}

/**
 * The student's choice from the journal: the latest settings event that
 * names `sound` wins, and a journal that never names it means on.
 */
export function soundOnFrom(journal: readonly EconomyEvent[]): boolean {
  let on = true;
  for (const event of journal) {
    if (event.kind === "settings" && event.sound !== undefined) on = event.sound;
  }
  return on;
}
