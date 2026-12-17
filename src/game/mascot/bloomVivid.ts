/**
 * Bloom's vivid reactions: the one table of timing numbers, and the pure
 * functions that read it.
 *
 * WHAT THIS IS. Short, decisive reactions tied to real events (an answer
 * graded, a tap on the berry, a lesson finished), measured against a reference
 * reel frame by frame (reports/bloom-motion-dec14/bar/INVENTORY.md). The reel's
 * motion vocabulary is copied; its artwork is not. Bloom keeps its own look.
 *
 * HOW IT IS USED. Berry.tsx runs the clock (its one requestAnimationFrame
 * loop) and asks `sampleVivid(name, ms)` what the body, the eyes and the
 * status colour are at that moment. The gallery asks the same function for a
 * frozen frame, so a contact sheet and the live berry can never disagree.
 * Nothing in this file touches React or the DOM, so a node test holds every
 * number here.
 *
 * UNITS. Times are ms from the start of the reaction. One reel frame is 33 ms.
 *   sx, sy   scale, 1 is rest. Squash is sx above 1 with sy below 1.
 *   x        sideways travel, in body widths. Positive is to the viewer's right.
 *   y        height off the ground, in body heights. Positive is up.
 *   lean     tilt about the feet, degrees. Positive leans to the viewer's right.
 *   spin     a full turn about the body's centre, degrees clockwise. Only
 *            the face and crown turn; never drawn under 64 px.
 *   tilt     a small extra tilt of the face and crown only, degrees, added
 *            to the spin. A round body that leans hardly shows it, so the
 *            face carries the rock.
 *   skew     the body leaning like a jelly about its feet, degrees. Positive
 *            puts the top to the viewer's right. Unlike a lean, this changes
 *            the outline, so a round body visibly rocks.
 *   opacity  0 to 1.
 *   eyeX/Y   how far the eyes slide off centre on their own, in body heights.
 *   hand     the waving arm, 0 tucked away to 1 fully out (a little over 1
 *            for the elastic overshoot as it pops).
 *   handDeg  the waving arm's angle above level, degrees.
 *   mark     the badge's own size, 1 is its normal size. The anger marks and
 *            the tick pulse with it while a face is held.
 *
 * TO RETUNE: change a number in VIVID below. Nothing else needs to move.
 */

/** One frame of the reference reel, the unit most of the beats are counted in. */
export const FRAME_MS = 1000 / 30;
/** n frames, in ms. */
const f = (frames: number) => Math.round(frames * FRAME_MS);

/** The eye shapes. Every change between them is a whole swap in a single frame, never a morph. */
export type VividEyes =
  /** Bloom's normal open ovals. */
  | "open"
  /** Upward arches, the happy face. */
  | "arch"
  /** Downward arcs, content with the eyes closed. */
  | "shut"
  /** Squeezed, the first poke. */
  | "squeeze"
  /** Two slanted lines, the second poke. */
  | "grumpy"
  /** Spirals with a blush underneath, the dizzy face. */
  | "spiral"
  /** Open ovals looking down, the honest beat after a wrong answer. */
  | "down"
  /**
   * Two crosses, the dizzy face on a berry under 64 px. Spirals at 36 px
   * were smudges (critic, round 4); a cross still reads at that size. The
   * sampler swaps it in for the spirals on a small berry.
   */
  | "cross"
  /**
   * No face at all: the berry has turned its back for the middle of a full
   * turn. Round 4's face broke into scattered arcs at 37 degrees a frame
   * (critic). Only a large berry that is really turning hides its face; on a
   * small berry and under reduced motion the face before it stays.
   */
  | "away";

export const VIVID_EYES: readonly VividEyes[] = Object.freeze(["open", "arch", "shut", "squeeze", "grumpy", "spiral", "down", "cross", "away"]);

/**
 * Where the lids are on one frame. "half" is the one frame the eyes are
 * squashed on the way into a blink; "shut" is the two frames they are short
 * flat dashes. The reel's blink is exactly that: shrink one frame, dashes two
 * frames, open again on the next (INVENTORY.md row 8).
 */
export type VividLid = "open" | "half" | "shut";

/** The eye sizes the owner can choose between (round 6). */
export type EyeSize = "medium" | "large" | "xlarge";

/**
 * The face of a game berry (round 6).
 *
 * THE REEL. Its eyes were measured again from the bar frames this round
 * (01-hero-idle at 0.80 and 1.00, 05-agent-working at 9.00, 14-return-idle
 * at 44.47, thresholding the dark eyes inside the white body): each eye is
 * 6.8 to 7.6 percent of the body's width across, 16 to 19 percent of its
 * height tall, the two 28 to 29 percent of the width apart, centred 54 to 56
 * percent of the way down. Kept below as `reel` for the record.
 *
 * THE OWNER, after seeing eyes drawn at the reel's size: "much larger and a
 * bit wider". His word outranks the reel's proportions, so the eyes keep the
 * reel's shape (tall rounded capsules, solid ink, a dash for a blink, ^ ^ for
 * happy) at a bigger size. Three sizes are drawn for him to choose from,
 * against the 3.6 by 8.2 reel-sized eye: `medium` (1.46 times as tall, 1.28
 * as wide), `large` (1.66 and 1.5, the default) and `xlarge` (1.8 and 1.72).
 * Round 7: the critic measured all three as slimmer than the reel's eye (width
 * over height 0.38 to 0.42 against the reel's 0.58), so "a bit wider" was not
 * met. `xlarge` is now 8.2 wide by 14.8 tall (0.55) and is the default at
 * every size; its height is unchanged. At 36 px each eye is 4.6 px across, so
 * it stays a solid shape.
 * Every other eye shape (the arches, the content arcs, the squeeze, grumpy,
 * spirals, crosses and the blink's dash) is drawn from the chosen size, so it
 * scales with it and stays inside the face.
 *
 * Bloom's body is a circle 46 units across (the drawing is 64 wide), centred
 * at 32, 34. The boot loader's berry and the flat marks elsewhere keep the
 * old face; only a game berry draws this one. Distances are drawing units.
 */
export const VIVID_FACE = Object.freeze({
  /** The body circle the percentages are taken against. */
  body: { cx: 32, cy: 34, r: 23 },
  /** The sizes: each eye's width and height, the distance between the two centres, and the height of the centres. */
  sizes: {
    medium: { eyeW: 4.6, eyeH: 12, spacing: 13.6, eyeY: 33.8 },
    large: { eyeW: 5.4, eyeH: 13.6, spacing: 14, eyeY: 33.4 },
    xlarge: { eyeW: 8.2, eyeH: 14.8, spacing: 16, eyeY: 33 },
  } satisfies Record<EyeSize, { eyeW: number; eyeH: number; spacing: number; eyeY: number }>,
  /** The size a game berry draws unless told otherwise. */
  size: "xlarge" as EyeSize,
  /** The reel-sized eye the owner judged too small, which the sizes are scaled from. */
  reelSized: { eyeW: 3.6, eyeH: 8.2 },
  /** How tall the eye is on the one squashed frame going into a blink. */
  halfScale: 0.42,
  /** The smile, narrow and low enough that no eye size lands on it, even looking down. */
  mouth: "M28.4 43.6 Q32 46.4 35.6 43.6",
  /** The top of the smile's line (its ends, less half the stroke), for the tests. */
  mouthTop: 43.6 - 1.1,
  /** The reel's own proportions, measured, for the record. Fractions of the body. */
  reel: { eyeW: 0.07, eyeH: 0.19, spacing: 0.28, eyeY: 0.54 },
});

/** One eye size's geometry: both centres, the centre height, the eye's size, and `k`, how much bigger than the reel-sized eye it is (for the strokes and the other shapes). */
export function eyeGeometry(size: EyeSize = VIVID_FACE.size): { readonly L: number; readonly R: number; readonly Y: number; readonly w: number; readonly h: number; readonly k: number } {
  const g = VIVID_FACE.sizes[size];
  const cx = VIVID_FACE.body.cx;
  return { L: cx - g.spacing / 2, R: cx + g.spacing / 2, Y: g.eyeY, w: g.eyeW, h: g.eyeH, k: g.eyeH / VIVID_FACE.reelSized.eyeH };
}

/**
 * The arm (round 6). The reel waves a separate white capsule about 27 percent
 * of the body's width long, floating just off the body's side, with a small
 * round hand on the other side (17 percent across). Measured from the bar's
 * 01b frames at 1.37 to 1.50 and the 03b and 14b waves: the capsule is 28 to
 * 31 percent of the width long and about 12 percent thick once the glow is
 * taken off, and swings between 35 and 15 degrees above level, 0.40 to 0.43
 * s a swing. It appears as a stub on one frame and is full length two frames
 * later; it goes back into the body over two frames.
 *
 * Bloom's arm is a real vector capsule in the berry's own blue, drawn in the
 * same 64 unit space as the body so it is crisp at 36 px and at 160. It grows
 * out of Bloom's left side (the viewer's right) from a pivot at the body's
 * edge. `hand` in a reaction's table is how far it is out: 0 tucked away, 1
 * full length, a little over 1 for the elastic overshoot as it pops. The leaf
 * stays on top as the crown.
 *
 * Round 7. The critic measured round 6's arm at half the reel's mass: the
 * capsule 7 to 8 percent of the body thick against the reel's 15, the round
 * hand 15 percent against 27, and at 36 px the capsule was a 1.5 px line. The
 * dark lower edge of the old colour was lost against a dark page, which is
 * why it measured thinner than it was drawn. Now the capsule is 16 percent
 * thick and 30 long, the round hand 26 percent across, and both are a lighter
 * blue with a pale rim so the whole width reads. At 36 px the capsule is
 * 4.1 px thick. The pop is unchanged.
 */
export const VIVID_ARM = Object.freeze({
  /** Length and thickness, in drawing units: 0.30 and 0.16 of the 46 unit body. */
  length: 14,
  thick: 7.4,
  /** The pivot, just off the body's right edge (the body ends at 55), a little below the middle. */
  pivotX: 55.8,
  pivotY: 36.5,
  /** The round hand on the other side: 26 percent of the body across, low on the left. */
  farR: 6,
  farX: 5.4,
  farY: 43,
  /** How far the round hand moves out from the body as it pops, and how much it bobs with the swing. */
  farOut: 2,
  farBob: 0.6,
  /** The pop, frame by frame: a stub, an elastic overshoot, then full length. The reel's stub then full in two. */
  pop: [0.35, 1.08, 1] as readonly number[],
  /** The swing, degrees above level, as the reel's. */
  high: 35,
  low: 15,
  /** On a berry under 64 px the swing is widened about its middle by this much, so it still reads in the top bar. */
  smallSwingGain: 1.8,
});

/** The status a reaction shows: a body tint, a glow and (for some) a small badge, all changing together. */
export type VividStatus = "none" | "think" | "right" | "wrong" | "hint" | "poke" | "huff" | "dizzy" | "rest";

export interface StatusLook {
  /** What the badge shows, or null for no badge. */
  readonly badge: "dots" | "check" | "question" | "huff" | null;
  /** True when the body gets a colour tint and glow. */
  readonly tint: boolean;
  /**
   * True when the berry's old idle pose (its sway and its breath) and the
   * ambient glance stop. The reaction's own slow held breath (VIVID_HOLD)
   * still runs, so the pose is calm but never dead.
   */
  readonly still: boolean;
  /** True when blinking continues. Only the faces with no open eyes to blink (a poke, the huff, dizzy) stop it. */
  readonly blinks: boolean;
}

/** What each status draws. The colours themselves live in the stylesheet, keyed by the status name. */
export const STATUS_LOOK: Readonly<Record<VividStatus, StatusLook>> = Object.freeze({
  none: { badge: null, tint: false, still: false, blinks: true },
  // Three dots in a row that pulse in turn. Round 1 drew two dots, and two dots beside two eyes read as a second small face.
  think: { badge: "dots", tint: true, still: true, blinks: true },
  right: { badge: "check", tint: true, still: false, blinks: true },
  wrong: { badge: null, tint: true, still: false, blinks: true },
  hint: { badge: "question", tint: true, still: false, blinks: true },
  poke: { badge: null, tint: true, still: false, blinks: false },
  huff: { badge: "huff", tint: true, still: false, blinks: false },
  dizzy: { badge: null, tint: true, still: false, blinks: false },
  // Resting is calm and awake since round 6: open eyes that still blink.
  rest: { badge: null, tint: false, still: true, blinks: true },
});

/**
 * How the value travels to a key from the one before it. `step` holds the old
 * value and jumps on the key's own frame. `sine` is the softest ease in and
 * out: it starts and ends at rest and its fastest moment is only about one and
 * a half times its average speed, so a fast turn never smears.
 */
export type VividEase = "linear" | "in" | "out" | "inOut" | "sine" | "step";

/** One key on one channel: when, what value, and how it eases in from the previous key (default `out`). */
export type VividKey = readonly [atMs: number, value: number, ease?: VividEase];

export type VividChannel = "sx" | "sy" | "x" | "y" | "lean" | "spin" | "tilt" | "skew" | "opacity" | "eyeX" | "eyeY" | "hand" | "handDeg" | "mark";

export const VIVID_CHANNELS: readonly VividChannel[] = Object.freeze([
  "sx", "sy", "x", "y", "lean", "spin", "tilt", "skew", "opacity", "eyeX", "eyeY", "hand", "handDeg", "mark",
]);

/** Where each channel sits when nothing is happening. */
export const CHANNEL_REST: Readonly<Record<VividChannel, number>> = Object.freeze({
  sx: 1, sy: 1, x: 0, y: 0, lean: 0, spin: 0, tilt: 0, skew: 0, opacity: 1, eyeX: 0, eyeY: 0, hand: 0, handDeg: 0, mark: 1,
});

/**
 * How the status colour (the tint, the glow and the badge) comes and goes.
 * Round 2 faded it in but cut it out in one frame, which read as a glitch.
 * Now a colour that ends fades over `outMs`, and a face that changes at the
 * same moment lands half way through that fade (round 4: at 50 ms the face
 * still beat the colour and the badge out, critic). The badge leaves over the
 * first half of the fade, so the mark and the face it belongs to go together.
 */
export const VIVID_COLOUR = Object.freeze({
  /** A colour comes up over this long. */
  inMs: 200,
  /** And goes away over this long. */
  outMs: 180,
  /** A face change that goes with a colour leaving lands this long after the colour starts to go: the middle of the fade. */
  faceLagMs: 90,
});

/**
 * The small jolt the body gives when a badge lands (thinking's dots, the
 * hint's question mark, the tick): a 4 percent squash with one in-between
 * frame, gone by frame 3, and a 3 degree lean toward the badge that eases back
 * by 400 ms. Round 3's body did nothing when a badge popped (critic). Keys
 * count from the moment the badge lands; the squash value is added to the
 * width and taken off the height. The lean is toward the badge: to the
 * viewer's left on a large berry (the badge is on its left shoulder), to the
 * right on a small one (the badge sits above its right side).
 */
export const VIVID_BADGE_JOLT = Object.freeze({
  squash: [[0, 0], [33, 0.03, "linear"], [67, 0.04, "out"], [100, 0, "inOut"]] as readonly VividKey[],
  lean: [[0, 0], [100, 3, "out"], [200, 3, "linear"], [400, 0, "inOut"]] as readonly VividKey[],
  /** When the jolt is over and the body is back where the reaction puts it. */
  doneMs: 400,
});

/**
 * The slow breath under every held pose: a poke's face held after the body
 * settles, the hint while it waits, thinking, the smile after a hop. Round 3
 * froze dead still for 0.8 to 1.1 s in those holds (critic). It is an inhale
 * only (the body grows 3 percent taller and 1.5 percent narrower, then goes
 * back to its own size, never smaller), with a slow sway of the lean under
 * it, and it eases in and out over `rampMs` so it never starts or stops with
 * a jerk. A berry under 64 px breathes at least `VIVID_SMALL.breathFloorPx`.
 */
export const VIVID_HOLD = Object.freeze({
  /** The height change at the top of a breath, as a fraction of the body. */
  depth: 0.03,
  /** One breath in and out: short enough that even the shortest hold (a hop's smile) gets one whole breath. */
  periodMs: 1200,
  /** The sway: this many degrees each way, once every swayPeriodMs. */
  swayDeg: 1.2,
  swayPeriodMs: 2200,
  /** The breath fades in over this long after the body settles, and out over this long before the reaction ends. */
  rampMs: 220,
});

/**
 * One visible thing that happens while a face is held, on top of the slow
 * breath. Round 4 had the breath alone, and the critic still measured the
 * holds as frozen: poke about 1 s, anger 0.8 s, thinking 1.4 s, the hop's
 * smile 0.6 s, rest 3.2 s. Each hold now gets one of these, each big enough
 * to move at least a pixel on the 36 px berry (VIVID_SMALL.beatFloorPx).
 *
 *   wobble  the body rocks side to side about its feet and dies away, like a
 *           settle after a knock or a pleased little wiggle. `deg` is the
 *           size of the first rock.
 *   pulse   the badge swells to `scale` and back, once per cycle, and the
 *           body gives a small huff squash (`squash`) with it.
 *   look    the eyes drift to one side, rest there, drift to the other side,
 *           rest, and so on: `units` of the drawing (64 wide) each way, and
 *           `up` units upward at the same time when it is given.
 *   nod     the face sinks `units` of the drawing and lifts again, once per
 *           cycle, like a slow sleepy breath or a sigh.
 *   jiggle  the body wobbles like jelly after a knock: wider and shorter,
 *           then taller and thinner, `amp` of its size at first and dying
 *           away to nothing, while the eyes tremble `units` side to side.
 *
 * Every beat starts at `atMs` (the body has settled by then), one cycle lasts
 * `periodMs`, and it runs `cycles` times. A beat on a pose that holds until
 * something replaces it (thinking, resting) runs for ever: `cycles` Infinity.
 */
export type HoldBeat =
  | { readonly kind: "wobble"; readonly atMs: number; readonly periodMs: number; readonly cycles: number; readonly deg: number }
  | { readonly kind: "pulse"; readonly atMs: number; readonly periodMs: number; readonly cycles: number; readonly scale: number; readonly pulseMs: number; readonly squash: number }
  | { readonly kind: "look"; readonly atMs: number; readonly periodMs: number; readonly cycles: number; readonly units: number; readonly up?: number }
  | { readonly kind: "nod"; readonly atMs: number; readonly periodMs: number; readonly cycles: number; readonly units: number }
  | { readonly kind: "jiggle"; readonly atMs: number; readonly periodMs: number; readonly cycles: number; readonly amp: number; readonly units: number };

/** The sizes of the hold beats. Which reaction gets which, and when, is in each reaction below. */
export const VIVID_HOLD_BEAT = Object.freeze({
  /** After a poke: a settle wobble of 3 degrees each way, two and a half rocks, about 0.55 s. */
  settle: { deg: 3, periodMs: 220, cycles: 2.5 },
  /** A pleased wiggle after a landing (the hop, lesson complete): 4 degrees, two rocks. */
  wiggle: { deg: 4, periodMs: 260, cycles: 2 },
  /** The hint's curious head tilt while it waits: 3 degrees, one and a half slow rocks. */
  curious: { deg: 3, periodMs: 400, cycles: 1.5 },
  /** The anger marks (and the streak's tick) pulse: up to 1.3 times their size and back in 120 ms, then 120 ms apart, twice. */
  pulse: { scale: 1.3, pulseMs: 120, periodMs: 240, cycles: 2, squash: 0.03 },
  /**
   * Thinking: the eyes drift up and to one side, rest, then up and to the
   * other side, one round trip every 2.4 s: the classic thinking look (round
   * 5 drifted only sideways, and the critic missed the look up).
   */
  look: { units: 4, up: 3, periodMs: 2400 },
  /**
   * A held face (a poke's squeeze, the hop's smile, the landing after lesson
   * complete, resting): the eyes drift 4 units aside and 1.5 up and come back
   * once over 0.9 s, so a held face is never a still picture (critic, round 5:
   * poke froze 0.94 s, the hop 0.53 s, lesson complete 0.83 s).
   */
  glance: { units: 4, up: 1.5, periodMs: 900 },
  /** Resting, the recovery after dizzy and the wrong-answer sigh: the face sinks 2 units and lifts. */
  nod: { units: 2 },
  /**
   * After a poke (round 7; the critic timed 770 ms with nothing moving once
   * the bounce ended, because a round body's 3 degree rock does not show):
   * the body jiggles 4 percent of its size, dying away over five and a half
   * wobbles of 130 ms, and the squeezed eyes tremble 1.6 units.
   */
  jiggle: { amp: 0.04, periodMs: 130, cycles: 5.5, units: 1.6 },
});

export type VividReaction =
  | "arrive"
  | "wave"
  | "think"
  | "hop"
  | "spin"
  | "twist"
  | "flinch"
  | "hint"
  | "triumph"
  | "poke"
  | "poke2"
  | "dizzy"
  | "rest"
  | "leave"
  | "hello";

export interface VividSpec {
  /** The real event that fires it, in plain words. Shown in the gallery. */
  readonly trigger: string;
  /** The row of the reference inventory this answers, for the notes. */
  readonly bar: string;
  /** How long the whole reaction lasts, the held face and colour included. */
  readonly durationMs: number;
  /** When the body has stopped moving. The face and colour may hold longer. */
  readonly bodyDoneMs: number;
  /** True when it stays on its last frame until something replaces it (thinking, resting, gone). */
  readonly holdEnd: boolean;
  /** The body, one list of keys per channel. A channel not listed stays at rest. */
  readonly tracks: Partial<Readonly<Record<VividChannel, readonly VividKey[]>>>;
  /** The eyes, as whole swaps. null hands the eyes back to the mood. */
  readonly eyes: readonly (readonly [atMs: number, eyes: VividEyes | null])[];
  /** The status colour and badge, as whole swaps. */
  readonly status: readonly (readonly [atMs: number, status: VividStatus])[];
  /** Small four point stars that appear around the body and drift outward. Never drawn under 64 px, where they are specks. */
  readonly sparkles?: { readonly atMs: number; readonly count: number; readonly driftMs: number };
  /**
   * True when the body squashes on a hit or a landing. On a berry under 64 px
   * that squash is deepened until the body is at most 0.80 of its height,
   * because a 6 percent squash on a 36 px berry is one pixel nobody sees.
   */
  readonly squashes?: boolean;
  /**
   * The smallest sideways or up-down move this reaction makes on screen, when
   * it must be bigger than the usual floor (VIVID_SMALL.travelFloorPx). The
   * second poke uses it, so on a 36 px berry it still knocks further than the
   * first one instead of both landing on the same 6 px floor.
   */
  readonly travelFloorPx?: number;
  /** True when the body jolts as its badge lands (VIVID_BADGE_JOLT). */
  readonly badgeJolt?: boolean;
  /**
   * A slow breath and sway under a held pose (VIVID_HOLD), so a held face
   * never sits dead still. It starts at `fromMs` (when the body has settled)
   * and fades out by `untilMs`; with no `untilMs` it runs for as long as the
   * pose is held. `depth` is how much taller the body grows at the top of a
   * breath, as a fraction of the body; `swayDeg` is the lean each way.
   */
  readonly breath?: {
    readonly fromMs: number;
    readonly untilMs?: number;
    readonly periodMs: number;
    readonly depth: number;
    readonly swayDeg: number;
    readonly swayPeriodMs: number;
  };
  /**
   * True when the eyes' sideways slide looks at the badge. A small berry wears
   * its badge on the other side (top right, off the face), so there the slide
   * is mirrored to keep the eyes on it.
   */
  readonly eyesToBadge?: boolean;
  /** The visible things that happen while the face is held (HoldBeat). */
  readonly beats?: readonly HoldBeat[];
  /**
   * On a berry under 64 px, the highest the body goes, in screen pixels,
   * instead of the table's own height. The hop keeps its 6 px in the top bar
   * however high it goes on a large berry; the twist lifts only a little.
   */
  readonly smallLiftPx?: number;
  /** On a berry under 64 px, the biggest lean of the sway, degrees. Dizzy's 6 degrees is about a pixel at 36 px. */
  readonly smallSwayDeg?: number;
  /**
   * Ordinary blinks the reaction asks for at these times, on top of the
   * berry's own blink clock: thinking blinks soon after it settles (round 5
   * went 1.67 s without one, critic). The blinks that hide a face change at
   * the end of a reaction are not listed here; swapBlinks finds those.
   */
  readonly blinks?: readonly number[];
}

/**
 * The dizzy sway: a lean that swings side to side and dies away. One key per
 * quarter swing, each eased in and out, which draws a sine. The swing starts
 * at `fromMs`, has `periodMs` per full sway, and its size halves every
 * `halfLifeMs`.
 */
function decayingSway(fromMs: number, untilMs: number, degrees: number, periodMs: number, halfLifeMs: number): VividKey[] {
  const keys: VividKey[] = [[0, 0], [fromMs, 0, "step"]];
  const quarter = periodMs / 4;
  for (let k = 1; fromMs + k * quarter < untilMs; k++) {
    const at = Math.round(fromMs + k * quarter);
    const size = degrees * Math.pow(0.5, (at - fromMs) / halfLifeMs);
    // Quarter swings go: right peak, centre, left peak, centre.
    const phase = [0, 1, 0, -1][k % 4] ?? 0;
    keys.push([at, Number((size * phase).toFixed(2)), "inOut"]);
  }
  keys.push([untilMs, 0, "inOut"]);
  return keys;
}

/**
 * The dizzy wobble: 6 degrees each way from frame 3, a full sway every 0.83 s
 * (about 1.2 a second, the reel's rate), halving every 1.9 s, over by 2.5 s.
 */
const DIZZY_SWAY = decayingSway(f(3), 2500, 6, 830, 1900);
/** How much further the face and crown tip than the body in the wobble, and how far the outline leans, per degree of sway. */
const DIZZY_TILT_PER_DEGREE = 1.3;
const DIZZY_SKEW_PER_DEGREE = 0.8;
/** A copy of a sway's keys with every value multiplied, for the parts that move with it. */
const scaledKeys = (keys: readonly VividKey[], k: number): VividKey[] =>
  keys.map(([at, value, ease]): VividKey => (ease === undefined ? [at, Number((value * k).toFixed(3))] : [at, Number((value * k).toFixed(3)), ease]));
/** How far the round body rolls sideways per degree of lean, in body widths (half a width times the angle in radians). */
const DIZZY_ROLL_PER_DEGREE = 0.009;

/** The poke's body, shared by the first poke, the second, and the hit that starts dizzy. */
const POKE_BODY = {
  // Frame 1 and 2 squash hard (17 percent wide, 19 percent short), frame 3 and
  // 4 recover, then a bounce that dies away while the body slides back to
  // centre: 6 percent tall, 2 percent short, rest. Round 1 held one rebound
  // pose for five frames, which read as a pause.
  sx: [[0, 1], [f(1), 1.1], [f(2), 1.17], [f(3), 1.08], [f(4), 1.02], [f(5), 0.96], [f(8), 1.015, "inOut"], [f(11), 1, "inOut"]],
  sy: [[0, 1], [f(1), 0.84], [f(2), 0.81], [f(3), 0.94], [f(4), 1.03], [f(5), 1.06], [f(8), 0.98, "inOut"], [f(11), 1, "inOut"]],
  x: [[0, 0], [f(2), -0.08], [f(4), -0.07, "linear"], [f(9), -0.01, "inOut"], [f(11), 0]],
} as const satisfies Partial<Record<VividChannel, readonly VividKey[]>>;

/**
 * The second poke's body: everything the first does, harder, so the student
 * sees it getting cross (round 3 copied the first poke's numbers, critic).
 * A 25 percent wide, 25 percent short squash on frame 2, a knock of 0.13 of
 * a width (15 px on a 160 px berry), then a shudder: the body shakes back and
 * forth three times, each smaller, while it slides home, and the lean shakes
 * with it.
 */
const POKE2_BODY = {
  sx: [[0, 1], [f(1), 1.15], [f(2), 1.25], [f(3), 1.1], [f(4), 0.98], [f(5), 0.94], [f(7), 1.02, "inOut"], [f(10), 1, "inOut"]],
  sy: [[0, 1], [f(1), 0.82], [f(2), 0.75], [f(3), 0.92], [f(4), 1.05], [f(5), 1.08], [f(7), 0.98, "inOut"], [f(10), 1, "inOut"]],
  x: [
    [0, 0], [f(2), -0.13], [f(3), -0.06, "inOut"], [f(4), -0.11, "inOut"], [f(5), -0.04, "inOut"],
    [f(6), -0.08, "inOut"], [f(7), -0.03, "inOut"], [f(8), -0.05, "inOut"], [f(11), 0, "inOut"],
  ],
  lean: [[0, 0], [f(2), -4], [f(3), 3, "inOut"], [f(4), -2.5, "inOut"], [f(5), 1.5, "inOut"], [f(6), -0.8, "inOut"], [f(7), 0, "inOut"]],
} as const satisfies Partial<Record<VividChannel, readonly VividKey[]>>;

/**
 * The standard held-pose breath (VIVID_HOLD), from when the body settles until
 * the reaction ends (or for ever, with no end). A hold shorter than one breath
 * takes one quicker breath that fits it, so it still gets a whole one.
 */
function held(fromMs: number, untilMs?: number): NonNullable<VividSpec["breath"]> {
  const { depth, swayDeg, swayPeriodMs } = VIVID_HOLD;
  if (untilMs === undefined) return { fromMs, periodMs: VIVID_HOLD.periodMs, depth, swayDeg, swayPeriodMs };
  return { fromMs, untilMs, periodMs: Math.min(VIVID_HOLD.periodMs, untilMs - fromMs), depth, swayDeg, swayPeriodMs };
}

/** The beats, each built from its row in VIVID_HOLD_BEAT, starting at `atMs`. */
const settleFrom = (atMs: number): HoldBeat => ({ kind: "wobble", atMs, ...VIVID_HOLD_BEAT.settle });
const wiggleFrom = (atMs: number): HoldBeat => ({ kind: "wobble", atMs, ...VIVID_HOLD_BEAT.wiggle });
const curiousFrom = (atMs: number): HoldBeat => ({ kind: "wobble", atMs, ...VIVID_HOLD_BEAT.curious });
const pulseFrom = (atMs: number): HoldBeat => ({ kind: "pulse", atMs, ...VIVID_HOLD_BEAT.pulse });
const lookFrom = (atMs: number): HoldBeat => ({ kind: "look", atMs, cycles: Infinity, ...VIVID_HOLD_BEAT.look });
/** One drift aside and back in a held face, starting at `atMs` (VIVID_HOLD_BEAT.glance). */
const glanceFrom = (atMs: number, periodMs: number = VIVID_HOLD_BEAT.glance.periodMs): HoldBeat => ({ kind: "look", atMs, cycles: 1, ...VIVID_HOLD_BEAT.glance, periodMs });
const nodFrom = (atMs: number, periodMs: number, cycles: number): HoldBeat => ({ kind: "nod", atMs, periodMs, cycles, ...VIVID_HOLD_BEAT.nod });
const jiggleFrom = (atMs: number): HoldBeat => ({ kind: "jiggle", atMs, ...VIVID_HOLD_BEAT.jiggle });

/** How high the plain hop goes, in body heights: 32 px on a 160 px berry (round 4's 0.11 was 13 px, less than a poke's knock, critic). */
const HOP_PEAK = 0.28;
/** When the hop's body is home: crouch, flight and a three-frame landing. */
const HOP_DONE_MS = f(19);

/**
 * The hop's body. Three frames of crouch (1.06, 1.10, 1.10 wide; round 4 had
 * two, critic), a round frame leaving the ground, a stretch on the way up,
 * round at the top, a stretch on the way down, one round frame as it
 * touches, then a three-frame landing squash of 1.10/0.90 and home. The
 * tick's badge jolt lands inside the crouch.
 */
const HOP_BODY = {
  y: [[0, 0], [f(3), 0, "linear"], [f(4), HOP_PEAK * 0.27, "linear"], [f(8), HOP_PEAK, "out"], [f(9), HOP_PEAK, "linear"], [f(13), 0, "in"]],
  sx: [
    [0, 1], [f(1), 1.06], [f(2), 1.1], [f(3), 1.1, "linear"], [f(4), 1, "linear"], [f(5), 0.96, "linear"], [f(8), 1, "inOut"], [f(9), 1, "linear"],
    [f(12), 0.97, "in"], [f(13), 1, "linear"], [f(14), 1.06, "linear"], [f(15), 1.1], [f(16), 1.08, "linear"], [HOP_DONE_MS, 1, "inOut"],
  ],
  sy: [
    [0, 1], [f(1), 0.94], [f(2), 0.9], [f(3), 0.9, "linear"], [f(4), 1, "linear"], [f(5), 1.05, "linear"], [f(8), 1, "inOut"], [f(9), 1, "linear"],
    [f(12), 1.04, "in"], [f(13), 1, "linear"], [f(14), 0.94, "linear"], [f(15), 0.9], [f(16), 0.92, "linear"], [HOP_DONE_MS, 1, "inOut"],
  ],
} as const satisfies Partial<Record<VividChannel, readonly VividKey[]>>;

/**
 * The small berry's streak twist. Round 4's twist was the hop with a face
 * swing: at 36 px the two were frame for frame the same (crouch, rise,
 * squash), and its two or three frames of face turned against the body read
 * as a glitch (critic). Now it has its own rhythm: no crouch and no squash,
 * a small lift that hangs, and two whole-body swings of 25 degrees each way
 * about the feet (a little dance), with the face riding the body so nothing
 * skews. Each half swing is 100 ms, three frames.
 */
const TWIST_SWING_DEG = 25;
const TWIST_HALF_SWING_MS = 100;
/** When the first swing reaches its side. */
const TWIST_FIRST_MS = 100;
/** When the swings are over and the body is upright again. */
const TWIST_SWUNG_MS = TWIST_FIRST_MS + TWIST_HALF_SWING_MS * 4;
/** When the lift is back down and the body is home. */
const TWIST_DONE_MS = TWIST_SWUNG_MS + f(1);

/**
 * The spin's clock (round 7). The wind-up tilt ends at SPIN_WOUND_MS; the
 * steady part of the turn lasts SPIN_STEADY_MS at about 26 degrees a frame;
 * it is upright again, after its overshoot, at SPIN_SETTLED_MS; it touches
 * the ground at SPIN_TOUCH_MS, is home from the landing squash at
 * SPIN_HOME_MS, and the smile and colour are gone at SPIN_END_MS.
 */
const SPIN_WINDUP_DEG = 14;
const SPIN_OVERSHOOT_DEG = 8;
const SPIN_WOUND_MS = f(3);
const SPIN_STEADY_MS = 440;
const SPIN_SETTLED_MS = SPIN_WOUND_MS + 130 + SPIN_STEADY_MS + f(3);
const SPIN_TOUCH_MS = 940;
const SPIN_HOME_MS = 1140;
const SPIN_END_MS = 1410;

/** How long the poke face holds after the body has settled, before the eyes go back to the mood. */
const POKE_FACE_HOLD_MS = 900;
/** When the poke's colour starts to leave: early enough that it is gone when the reaction ends. */
const POKE_COLOUR_OFF_MS = f(11) + POKE_FACE_HOLD_MS - VIVID_COLOUR.outMs;

/** The wave's swing period. The reel's is 0.40 to 0.43 s. */
const WAVE_PERIOD_MS = 420;
/** When the wave's duck ends and the swings begin. */
const WAVE_START_MS = f(10);
/** The arm's highest and lowest angle above level in the wave, degrees: the reel's 35 and 15 (VIVID_ARM). */
const WAVE_LEAF_HIGH = VIVID_ARM.high;
const WAVE_LEAF_LOW = VIVID_ARM.low;

/**
 * The arm popping out, from `atMs`: a stub on the first frame, an elastic
 * overshoot on the second, full length on the third (VIVID_ARM.pop). Each
 * step eases out, so it grows like something springing from the body rather
 * than appearing.
 */
function armOut(atMs: number): VividKey[] {
  const [stub = 0.35, over = 1.08, full = 1] = VIVID_ARM.pop;
  return [[0, 0], [atMs, 0, "step"], [atMs + f(1), stub, "out"], [atMs + f(2), over, "out"], [atMs + f(3), full, "inOut"]];
}
/** The arm tucking back into the body over two frames from `atMs`, quick at the end. */
function armIn(atMs: number): VividKey[] {
  return [[atMs, 1, "linear"], [atMs + f(1), 0.45, "in"], [atMs + f(2), 0, "in"]];
}

/**
 * The arm's swing: from `startMs`, `halves` half swings of `periodMs / 2`
 * between the high and low angles, each eased in and out, then a
 * follow-through: the last stroke carries on past the high angle by
 * `follow` degrees before the arm tucks away, the way a real wave runs on.
 */
function armSwing(startMs: number, periodMs: number, halves: number, follow: number): VividKey[] {
  const keys: VividKey[] = [[0, WAVE_LEAF_HIGH], [startMs, WAVE_LEAF_HIGH, "linear"]];
  for (let half = 1; half <= halves; half++) keys.push([startMs + Math.round((periodMs * half) / 2), half % 2 === 1 ? WAVE_LEAF_LOW : WAVE_LEAF_HIGH, "inOut"]);
  const end = startMs + Math.round((periodMs * halves) / 2);
  keys.push([end + f(3), WAVE_LEAF_HIGH + follow, "out"], [end + f(5), WAVE_LEAF_HIGH + follow * 0.6, "inOut"]);
  return keys;
}
/** Three swings. */
const WAVE_END_MS = WAVE_START_MS + WAVE_PERIOD_MS * 3;
/** When the arm's fifth and last half swing ends at the bottom, before its follow-through. */
const WAVE_SWUNG_MS = WAVE_START_MS + Math.round(WAVE_PERIOD_MS * 2.5);

/**
 * The body's rock in the wave: one key per half swing, in time with the
 * leaf, so the body swings with every stroke. `toward` is the size of the
 * swing toward the leaf, `away` the swing back.
 */
function waveRock(toward: number, away: number): VividKey[] {
  const keys: VividKey[] = [[0, 0], [WAVE_START_MS, 0, "linear"]];
  for (let half = 1; half <= 5; half++) keys.push([WAVE_START_MS + WAVE_PERIOD_MS * half * 0.5, half % 2 === 1 ? toward : -away, "inOut"]);
  keys.push([WAVE_END_MS, 0, "inOut"]);
  return keys;
}

/** How long leaving says goodbye (happy eyes, the arm out, one wave, its follow-through and back in) before it goes. */
const LEAVE_GOODBYE_MS = f(3) + WAVE_PERIOD_MS + f(3) + f(2);
/** When the duck before leaving bottoms out, and the shrink starts. */
const LEAVE_DUCKED_MS = LEAVE_GOODBYE_MS + f(4);
/**
 * How long the shrink takes. Round 3 went from full size to 0.15 in two
 * frames, which read as a pop (critic); it is now about eight frames,
 * slow to start and quick to finish.
 */
const LEAVE_SHRINK_MS = 560;
/**
 * How far leaving travels up toward the top bar while it shrinks, in body
 * heights. Round 5's 0.22 still read as melting in place, and round 6's 0.7
 * in 260 ms still read as shrinking into the floor (critic). Round 7: it
 * flies a body and three quarters up and half a body across to the left,
 * toward the top bar's corner where the small berry lives, along an arc over
 * 560 ms (it swings a little right first, the way a thrown thing curves), and
 * ends at the top bar berry's own size (0.23) before it fades. On a small
 * berry, which is already in the top bar, the flight is 14 px.
 */
const LEAVE_RISE = 1.75;
const LEAVE_ACROSS = -0.5;
const LEAVE_END_SCALE = 0.23;
/** The hello: when its first stroke starts, how long a stroke takes, and when the leaf has gone away again. */
const HELLO_START_MS = f(3);
/** The hello strokes on the reel's swing period, like the big wave. */
const HELLO_STROKE_MS = 420;
/** Three half strokes: down, up, down, then the follow-through carries the arm back up as it tucks. */
const HELLO_END_MS = HELLO_START_MS + Math.round(HELLO_STROKE_MS * 1.5);
const HELLO_DONE_MS = HELLO_END_MS + f(7);

/**
 * The body's rock in the hello: one key per half stroke, toward the leaf and
 * back, the same shape as the big wave's rock but on the hello's clock.
 */
function helloRock(toward: number, away: number): VividKey[] {
  const keys: VividKey[] = [[0, 0], [HELLO_START_MS, 0, "linear"]];
  for (let half = 1; half <= 3; half++) keys.push([HELLO_START_MS + HELLO_STROKE_MS * half * 0.5, half % 2 === 1 ? toward : -away, "inOut"]);
  keys.push([HELLO_END_MS, 0, "inOut"]);
  return keys;
}

/** When the wave's closing hop leaves the ground. */
const WAVE_HOP_MS = WAVE_END_MS + f(2);

export const VIVID: Readonly<Record<VividReaction, VividSpec>> = Object.freeze({
  /**
   * Pop in. Grows from a speck in three frames, overshoots about 10 percent,
   * and eases home over six frames, then holds a greeting smile. Round 3
   * held the overshoot flat for three frames and then dropped 4 percent in
   * one (critic); now the peak is a single soft turn and the settle has no
   * corner in it.
   */
  arrive: {
    trigger: "The berry appears on a screen",
    bar: "1 Fade and pop in, 3 Greeting smile",
    durationMs: f(18),
    bodyDoneMs: f(12),
    holdEnd: false,
    tracks: {
      sx: [[0, 0.15], [f(2), 0.85, "linear"], [f(4), 1.06, "linear"], [f(6), 1.11, "out"], [f(12), 1, "sine"]],
      sy: [[0, 0.15], [f(2), 0.49, "linear"], [f(4), 0.86, "linear"], [f(6), 1.08, "out"], [f(12), 1, "sine"]],
      opacity: [[0, 0], [f(2), 1, "linear"]],
    },
    // The smile lands on the overshoot (300 ms), not after the body is home,
    // so the pop and the smile read as one event rather than two.
    // Held nine frames (300 ms; round 6's 200 was shorter than the reel's 270, critic).
    eyes: [[0, "open"], [f(9), "arch"], [f(18), null]],
    status: [],
  },

  /**
   * The greeting. A duck first (the anticipation): the body squashes and the
   * eyes slide down off the face faster than the body moves, so the face is
   * blank for four frames. The leaf pops out while the face is hidden. Then
   * three swings with the body leaning against each one, a closed-eye smile on
   * the last, the leaf tucks away, and one small hop that crouches before it
   * leaves the ground and squashes when it lands (round 3's hop had neither).
   */
  wave: {
    trigger: "First open of the day",
    bar: "5 Duck, 6 Arms pop out, 7 Wave, 9 Smile, 10 Arms away and hop",
    durationMs: WAVE_HOP_MS + f(13),
    bodyDoneMs: WAVE_HOP_MS + f(13),
    holdEnd: false,
    squashes: true,
    tracks: {
      // The duck: 6 percent wide and 9 percent short, down in four frames, held two, up in three.
      // Then the closing hop: a 6 percent crouch, round as it leaves the ground, a small stretch up,
      // round at the top, a small stretch down, round as it touches, an 8 percent squash, home.
      sx: [
        [0, 1], [f(4), 1.06], [f(6), 1.06, "linear"], [f(9), 1],
        [WAVE_END_MS, 1, "linear"], [WAVE_HOP_MS, 1.06], [WAVE_HOP_MS + f(1), 1, "linear"], [WAVE_HOP_MS + f(2), 0.97, "linear"],
        [WAVE_HOP_MS + f(4), 1, "inOut"], [WAVE_HOP_MS + f(5), 1, "linear"], [WAVE_HOP_MS + f(7), 0.98, "in"], [WAVE_HOP_MS + f(8), 1, "linear"],
        [WAVE_HOP_MS + f(9), 1.04, "linear"], [WAVE_HOP_MS + f(10), 1.08], [WAVE_HOP_MS + f(13), 1, "inOut"],
      ],
      sy: [
        [0, 1], [f(4), 0.91], [f(6), 0.91, "linear"], [f(9), 1],
        [WAVE_END_MS, 1, "linear"], [WAVE_HOP_MS, 0.93], [WAVE_HOP_MS + f(1), 1, "linear"], [WAVE_HOP_MS + f(2), 1.04, "linear"],
        [WAVE_HOP_MS + f(4), 1, "inOut"], [WAVE_HOP_MS + f(5), 1, "linear"], [WAVE_HOP_MS + f(7), 1.03, "in"], [WAVE_HOP_MS + f(8), 1, "linear"],
        [WAVE_HOP_MS + f(9), 0.96, "linear"], [WAVE_HOP_MS + f(10), 0.92], [WAVE_HOP_MS + f(13), 1, "inOut"],
      ],
      // Down 3, 9, 17 then 20 hundredths (the reel's 0.22, less the part the squash already drops the top by),
      // back up, and at the very end the hop of 0.11.
      y: [
        [0, 0], [f(1), -0.02, "linear"], [f(2), -0.06, "linear"], [f(3), -0.11, "linear"], [f(4), -0.13],
        [f(6), -0.13, "linear"], [f(7), -0.07, "linear"], [f(8), -0.03, "linear"], [f(9), 0],
        [WAVE_HOP_MS, 0, "linear"], [WAVE_HOP_MS + f(1), 0.03, "linear"], [WAVE_HOP_MS + f(4), 0.11, "out"], [WAVE_HOP_MS + f(5), 0.11, "linear"], [WAVE_HOP_MS + f(8), 0, "in"],
      ],
      // The eyes drop faster than the body, leave the face by frame 3, and come back in from below.
      eyeY: [[0, 0], [f(2), 0.3, "in"], [f(3), 0.6, "linear"], [f(7), 0.6, "linear"], [f(8), 0.25, "linear"], [f(10), -0.03], [WAVE_END_MS, -0.03, "linear"], [WAVE_END_MS + f(2), 0]],
      // They sit a tenth of a body toward the waving leaf: Bloom looks at its own hand.
      eyeX: [[0, 0], [f(7), 0, "step"], [f(8), 0.1, "step"], [WAVE_END_MS, 0.1, "linear"], [WAVE_END_MS + f(2), 0]],
      // The arm: it springs out of the body's side over three frames at the
      // bottom of the duck (a stub, an elastic 1.08, full), while the face is
      // still hidden, as in the reel; it runs on past its last stroke and
      // tucks back in over two frames.
      hand: [...armOut(f(4)), [WAVE_SWUNG_MS + f(5), 1, "linear"], ...armIn(WAVE_SWUNG_MS + f(5)).slice(1)],
      // The swing: the reel's 35 to 15 degrees above level, 0.42 s a swing, five
      // half swings, then the follow-through up past the top.
      handDeg: armSwing(WAVE_START_MS, WAVE_PERIOD_MS, 5, 8),
      // The body rocks with every stroke: it leans about 5 degrees and slides
      // 0.07 of a width toward the leaf, then back the other way. A round body
      // that only leans looks the same, so the outline leans too (skew, 4
      // degrees) and the face and crown tip a further 5. Round 2 had the lean
      // alone, and the critic saw a static body.
      lean: waveRock(5, 4),
      tilt: waveRock(5, 5),
      skew: waveRock(4, 3),
      x: waveRock(0.07, 0.06),
    },
    // Shut on the last stroke, then straight to the happy arches: one swap.
    // Round 3 opened the eyes for two frames in between, and the blush under
    // the shut eyes dipped and came back with them (critic: a glitch).
    eyes: [[0, "open"], [WAVE_START_MS + Math.round(WAVE_PERIOD_MS * 2.5) - f(2), "shut"], [WAVE_END_MS, "arch"], [WAVE_HOP_MS + f(13), null]],
    status: [],
  },

  /**
   * Thinking: the student has sat on a question a while. A small badge pops
   * on and the body answers it (a little squash and a lean toward the badge),
   * a tint washes up, and then a slow breath and sway carry the held pose.
   * Round 3 held dead still and the badge landed on a body that did nothing.
   */
  think: {
    trigger: "Student idle on a question (15 s)",
    bar: "14 Working, 22 Thinking",
    // Long enough for the colour to come up and the badge jolt to finish before the pose holds.
    durationMs: VIVID_BADGE_JOLT.doneMs + f(2),
    bodyDoneMs: VIVID_BADGE_JOLT.doneMs,
    holdEnd: true,
    badgeJolt: true,
    tracks: {},
    eyes: [[0, "open"]],
    status: [[0, "think"]],
    breath: held(VIVID_BADGE_JOLT.doneMs),
    // The eyes drift up and to the side while it thinks (round 4 held them
    // still, round 5 only drifted sideways), and it blinks soon after it
    // settles; the berry's own blink clock carries on after that.
    beats: [lookFrom(VIVID_BADGE_JOLT.doneMs)],
    blinks: [700],
  },

  /**
   * A right answer. Everything flips in one frame (smile eyes, colour, badge),
   * then one hop of 0.28 of a body height (HOP_BODY). Round 2 held the
   * stretch all the way through the air and went from stretch to squash in
   * one frame (critic). After the landing it does a pleased little wiggle
   * (round 4 held still for 0.6 s, critic) and the smile stays until the
   * colour goes. In the top bar the hop stays 6 px high.
   */
  hop: {
    trigger: "Right answer",
    bar: "16 Allowed, 10 Hop",
    durationMs: 1200,
    bodyDoneMs: HOP_DONE_MS,
    holdEnd: false,
    squashes: true,
    badgeJolt: true,
    smallLiftPx: 6,
    tracks: HOP_BODY,
    eyes: [[0, "arch"], [1200 - VIVID_COLOUR.outMs + VIVID_COLOUR.faceLagMs, null]],
    status: [[0, "right"], [1200 - VIVID_COLOUR.outMs, "none"]],
    breath: held(HOP_DONE_MS, 1200),
    // A pleased wiggle, then a look round while the smile holds (round 5 froze 0.53 s, critic).
    beats: [wiggleFrom(HOP_DONE_MS), glanceFrom(HOP_DONE_MS + 40, 420)],
  },

  /**
   * A streak of three or more. Smile eyes, colour and badge flip in one frame,
   * stars appear two frames later and drift outward. The body crouches and
   * winds back 14 degrees the wrong way (the anticipation), then one full turn
   * in 540 ms that eases in and out (it starts slow, is fastest in the middle
   * at about 37 degrees a frame, and slows into a 12 degree overshoot), and
   * settles back to upright in 120 ms. Round 3's middle was a constant 1000
   * degrees a second, which the critic called mechanical. The badge turns
   * with the face (Berry.tsx puts it on a layer that reads the same angle).
   * Then it drops from the top of its lift, touches down round, and lands
   * in a 10 percent squash with one frame on the way into it.
   * Only the face, the crown and the badge turn: the light, the shine and the
   * colour wash stay where they are on screen. Under 64 px the small berry
   * plays its own streak reaction instead (twist, see reactionAtSize).
   *
   * Round 5. A round body that only leans 5.6 degrees hides the turn, so the
   * face seemed to slide over a ball that stood still (critic). Now the body
   * leans back 5 degrees in the wind-up and then 15 degrees into the turn, is
   * stretched 1.08 wide and 0.94 tall along it, and sweeps from the left of
   * its spot to the right while it turns. And for the seven frames where the
   * face is sideways, upside down and fastest (about 55 to 295 degrees
   * round), it is hidden: Bloom has its back to us, and the crown and the
   * tick carry the turn round. Round 4 showed scattered arcs there.
   *
   * Round 7. The eased turn did most of its 360 degrees in about 330 ms, 36
   * degrees a frame in the middle, and the smile smeared (critic). The reel
   * turns at a steady 24 degrees a frame. Now: a two frame wind-up tilt of
   * 14 degrees the wrong way, a short pick-up, then a steady 26 degrees a
   * frame, so upright to upright takes about 480 ms; it runs 8 degrees past
   * and settles back over three frames. Everything after the turn (the fall,
   * the landing squash) is 80 ms later than it was.
   */
  spin: {
    trigger: "Right answer on a streak of 3 or more",
    bar: "17 Finished: sparkle and spin",
    durationMs: SPIN_END_MS,
    bodyDoneMs: SPIN_HOME_MS,
    holdEnd: false,
    badgeJolt: true,
    tracks: {
      // The wind-up slide to the left, then a sweep to the right through the turn, and home on the way down.
      x: [[0, 0], [f(1), 0, "linear"], [f(6), -0.2], [640, 0.08, "inOut"], [SPIN_TOUCH_MS, 0, "inOut"]],
      // Up to its top by 520 ms, then one fall that speeds up until it touches.
      y: [[0, 0], [f(1), 0, "linear"], [f(6), 0.11], [520, 0.17, "inOut"], [SPIN_TOUCH_MS, 0, "in"]],
      // A small crouch under the wind-up, a frame of lift as it lets go, then
      // stretched along the turn (1.08 wide, 0.94 tall) from 330 to 560 ms.
      // A slight stretch as it falls, round as it touches, then the landing
      // squash: 1.05/0.95 for one frame, 1.10/0.90 the next, home over four.
      sx: [[0, 1], [130, 1.05], [220, 0.98, "inOut"], [330, 1.08, "inOut"], [640, 1.08, "linear"], [780, 1, "inOut"], [840, 1, "linear"], [910, 0.97, "inOut"], [SPIN_TOUCH_MS, 1, "linear"], [SPIN_TOUCH_MS + f(1), 1.05, "linear"], [SPIN_TOUCH_MS + f(2), 1.1, "out"], [SPIN_HOME_MS, 1, "inOut"]],
      sy: [[0, 1], [130, 0.94], [220, 1.03, "inOut"], [330, 0.94, "inOut"], [640, 0.94, "linear"], [780, 1, "inOut"], [840, 1, "linear"], [910, 1.03, "inOut"], [SPIN_TOUCH_MS, 1, "linear"], [SPIN_TOUCH_MS + f(1), 0.95, "linear"], [SPIN_TOUCH_MS + f(2), 0.9, "out"], [SPIN_HOME_MS, 1, "inOut"]],
      // The whole body leans back with the wind-up, then 15 degrees into the turn, and upright again before it lands.
      lean: [[0, 0], [f(1), 0, "linear"], [SPIN_WOUND_MS, -5, "out"], [330, 15, "inOut"], [640, 15, "linear"], [840, 0, "inOut"]],
      // The wind-up tilt (two frames, 14 degrees back), a short pick-up, a
      // steady turn, 8 degrees past upright, and back over three frames.
      spin: [
        [0, 0], [f(1), 0, "linear"], [SPIN_WOUND_MS, -SPIN_WINDUP_DEG, "out"], [SPIN_WOUND_MS + 70, 4, "in"],
        [SPIN_WOUND_MS + 70 + SPIN_STEADY_MS, 352, "linear"], [SPIN_WOUND_MS + 130 + SPIN_STEADY_MS, 360 + SPIN_OVERSHOOT_DEG, "out"], [SPIN_SETTLED_MS, 360, "inOut"],
      ],
    },
    // Round 6: the face stays on the whole way round. It turns flat, in the
    // plane of the screen, as the reel's does, so the smile is upside down
    // for a moment but never gone. Round 5 hid it for seven frames and the
    // critic saw a plain blue ball.
    eyes: [[0, "arch"], [SPIN_END_MS - VIVID_COLOUR.outMs + VIVID_COLOUR.faceLagMs, null]],
    status: [[0, "right"], [SPIN_END_MS - VIVID_COLOUR.outMs, "none"]],
    sparkles: { atMs: f(2), count: 6, driftMs: 560 },
    breath: held(SPIN_HOME_MS, SPIN_END_MS),
  },

  /**
   * The streak reaction on a berry under 64 px. A full turn there is a smear
   * (critic, round 2), a plain hop tells the student nothing the single
   * right answer did not (critic, round 3), and round 4's hop with a face
   * swing looked the same as the hop (critic). So it is a dance instead:
   * a 3 px lift that hangs while the whole body swings 25 degrees each way,
   * twice, in 400 ms, which also swings the tick. No crouch and no landing
   * squash, so it never shares the hop's rhythm. Then the tick pulses twice
   * while the smile holds. Same green, same tick, same smile as the hop.
   */
  twist: {
    trigger: "Right answer on a streak of 3 or more, on a berry under 64 px",
    bar: "17 Finished (small berry)",
    durationMs: 1200,
    bodyDoneMs: TWIST_DONE_MS,
    holdEnd: false,
    badgeJolt: true,
    smallLiftPx: 3,
    tracks: {
      y: [[0, 0], [f(3), 0.12, "out"], [TWIST_SWUNG_MS - f(2), 0.12, "linear"], [TWIST_DONE_MS, 0, "inOut"]],
      lean: [
        [0, 0],
        [TWIST_FIRST_MS, TWIST_SWING_DEG, "out"],
        [TWIST_FIRST_MS + TWIST_HALF_SWING_MS, -TWIST_SWING_DEG, "inOut"],
        [TWIST_FIRST_MS + TWIST_HALF_SWING_MS * 2, TWIST_SWING_DEG, "inOut"],
        [TWIST_FIRST_MS + TWIST_HALF_SWING_MS * 3, -TWIST_SWING_DEG, "inOut"],
        [TWIST_SWUNG_MS, 0, "inOut"],
      ],
    },
    eyes: [[0, "arch"], [1200 - VIVID_COLOUR.outMs + VIVID_COLOUR.faceLagMs, null]],
    status: [[0, "right"], [1200 - VIVID_COLOUR.outMs, "none"]],
    breath: held(TWIST_DONE_MS, 1200),
    beats: [pulseFrom(TWIST_DONE_MS + f(2))],
  },

  /**
   * A wrong answer. Honest, short, never mocking: a small flinch squash with a
   * knock back, and the eyes drop to look down for 600 ms. Then the face comes
   * back up to plain open eyes with a small smile, and hands back to the mood.
   * Never the closed-eye smile with the blush: after a miss that reads as
   * pleased the student got it wrong (critic, round 1).
   */
  flinch: {
    trigger: "Wrong answer",
    bar: "19 Gulp (the squash), 26 Recover (ends on a smile)",
    durationMs: 900,
    bodyDoneMs: f(10),
    holdEnd: false,
    squashes: true,
    tracks: {
      sx: [[0, 1], [f(2), 1.09], [f(3), 1.08, "linear"], [f(6), 0.98], [f(10), 1]],
      sy: [[0, 1], [f(2), 0.88], [f(3), 0.9, "linear"], [f(6), 1.03], [f(10), 1]],
      x: [[0, 0], [f(2), -0.05], [f(10), 0, "inOut"]],
      lean: [[0, 0], [f(2), -3], [f(10), 0, "inOut"]],
      // The whole face drops with the flinch, like a head bowing, holds, and
      // lifts back over 100 ms as the eyes open.
      eyeY: [[0, 0], [f(2), 0.09], [600 + VIVID_COLOUR.faceLagMs, 0.09, "linear"], [700 + VIVID_COLOUR.faceLagMs, 0, "out"]],
    },
    // The amber starts to fade at 600 ms and is gone by 780; the eyes lift
    // half way through that fade, and the mouth eases back over 120 ms
    // (bloom-vivid.css), so the face never snaps with the colour.
    eyes: [[0, "down"], [600 + VIVID_COLOUR.faceLagMs, "open"], [900, null]],
    status: [[0, "wrong"], [600, "none"]],
    breath: held(f(10), 900),
    // One slow sigh while it looks down: the face sinks a little and lifts.
    beats: [nodFrom(f(10), 500, 1)],
  },

  /**
   * A hint is opened. The body does not deform: it swells evenly by 6 percent
   * and rises, up fast (five frames), a two frame hold, down slow. Colour and
   * a question badge land in one frame.
   */
  hint: {
    trigger: "Hint used, or offered after a second miss",
    bar: "15 Permission request",
    durationMs: 1500,
    bodyDoneMs: f(14),
    holdEnd: false,
    badgeJolt: true,
    tracks: {
      sx: [[0, 1], [f(5), 1.06], [f(7), 1.06, "linear"], [f(14), 1, "inOut"]],
      sy: [[0, 1], [f(5), 1.06], [f(7), 1.06, "linear"], [f(14), 1, "inOut"]],
      y: [[0, 0], [f(5), 0.19], [f(7), 0.19, "linear"], [f(14), 0, "inOut"]],
      // It glances up toward the question badge on its shoulder while it asks, then back.
      // (On a small berry the badge is on the other side, and so is the glance: eyesToBadge.)
      eyeX: [[0, 0], [f(3), -0.05], [900, -0.05, "linear"], [1100, 0, "inOut"]],
      eyeY: [[0, 0], [f(3), -0.04], [900, -0.04, "linear"], [1100, 0, "inOut"]],
    },
    eyes: [[0, "open"], [1500 - VIVID_COLOUR.outMs + VIVID_COLOUR.faceLagMs, null]],
    status: [[0, "hint"], [1500 - VIVID_COLOUR.outMs, "none"]],
    eyesToBadge: true,
    // It waits for the student with a slow breath, not dead still (round 3 froze for 1.1 s),
    // and a slow curious tilt of the head.
    breath: held(f(14), 1500),
    beats: [curiousFrom(f(14))],
  },

  /**
   * Lesson complete, the big one. Crouch over five frames (14 percent wide, 13
   * percent short), tremble two frames at the bottom (round 2 froze dead for
   * five), then leave the ground through one round frame into a stretch (10
   * percent thin, 16 percent tall). The stretch eases back to round by the top
   * of the jump, hangs one frame, stretches again on the way down, goes round
   * for the one frame it touches, then lands with a real squash (13 percent
   * wide, 16 percent short) and a small second bounce. One full turn in the
   * air with stars, over 500 ms (large berries only). The smile holds for the
   * whole flight and well after it.
   */
  triumph: {
    trigger: "Lesson complete",
    bar: "11 Crouch, launch, tumble, land; 19 Gulp (landing squash)",
    durationMs: 1900,
    bodyDoneMs: f(33),
    holdEnd: false,
    squashes: true,
    tracks: {
      // The crouch holds (trembling) right up to the launch frame: round 4 went
      // round one frame early, so the spring let go before the jump (critic).
      // The landing squash is 1.15/0.85 for two frames, as deep as the crouch
      // (round 4's single 1.13 frame was measured at 1.06 to 1.08 live).
      sx: [[0, 1], [f(5), 1.14], [f(6), 1.13, "linear"], [f(7), 1.15, "linear"], [f(8), 1.12, "linear"], [f(9), 0.9, "linear"], [f(13), 0.96, "out"], [f(16), 1, "inOut"], [f(18), 1, "linear"], [f(24), 0.93, "in"], [f(25), 1, "linear"], [f(26), 1.15, "linear"], [f(27), 1.14, "linear"], [f(28), 1.08, "linear"], [f(29), 1.04, "linear"], [f(30), 1.01, "linear"], [f(33), 1]],
      sy: [[0, 1], [f(5), 0.87], [f(6), 0.885, "linear"], [f(7), 0.865, "linear"], [f(8), 0.89, "linear"], [f(9), 1.16, "linear"], [f(13), 1.06, "out"], [f(16), 1, "inOut"], [f(18), 1, "linear"], [f(24), 1.1, "in"], [f(25), 1, "linear"], [f(26), 0.85, "linear"], [f(27), 0.86, "linear"], [f(28), 0.92, "linear"], [f(29), 0.96, "linear"], [f(30), 0.99, "linear"], [f(33), 1]],
      // Leaving the ground on frame 8 still crouched, up fast, one frame of hang at the top, down faster, then one small second bounce of 0.04.
      y: [[0, 0], [f(7), 0, "linear"], [f(8), 0.03, "linear"], [f(9), 0.2, "linear"], [f(16), 0.85, "out"], [f(17), 0.85, "linear"], [f(25), 0, "in"], [f(28), 0.04, "out"], [f(31), 0, "in"]],
      // A lean into the crouch, eyes pushed to the leading side, let go as it leaves the ground.
      lean: [[0, 0], [f(5), -6], [f(7), -6, "linear"], [f(9), 0, "inOut"]],
      eyeX: [[0, 0], [f(5), -0.06], [f(7), -0.06, "linear"], [f(9), 0, "inOut"]],
      eyeY: [[0, 0], [f(5), 0.04], [f(7), 0.04, "linear"], [f(9), 0, "inOut"]],
      // One turn in the air over 500 ms that runs 6 degrees past upright and settles on the landing.
      spin: [[0, 0], [f(9), 0, "linear"], [f(24), 366, "inOut"], [f(26), 360, "inOut"]],
    },
    // The face stays on through the turn, flat as in the spin (round 5 hid it for seven frames, critic).
    eyes: [[0, "open"], [f(8), "arch"], [1900 - VIVID_COLOUR.outMs + VIVID_COLOUR.faceLagMs, null]],
    status: [[f(8), "right"], [1900 - VIVID_COLOUR.outMs, "none"]],
    sparkles: { atMs: f(9), count: 6, driftMs: 620 },
    breath: held(f(33), 1900),
    // A pleased wiggle once it has landed (round 4 held the smile still), and
    // a look round while it holds the smile (round 5 froze 0.83 s, critic).
    beats: [wiggleFrom(f(33)), glanceFrom(f(33) + 60, 640)],
  },

  /**
   * A tap on the berry. The biggest squash in the set, and the quickest:
   * squash, knock sideways, rebound stretch, slide back. The eyes squeeze on
   * the first frame and stay that way a little while.
   */
  poke: {
    trigger: "Tap the berry",
    bar: "23 Poke (hit)",
    durationMs: f(11) + POKE_FACE_HOLD_MS,
    bodyDoneMs: f(11),
    holdEnd: false,
    squashes: true,
    tracks: POKE_BODY,
    eyes: [[0, "squeeze"], [POKE_COLOUR_OFF_MS + VIVID_COLOUR.faceLagMs, null]],
    status: [[0, "poke"], [POKE_COLOUR_OFF_MS, "none"]],
    // The squeezed face is held with a slow breath under it (round 3 held dead still for 0.8 s),
    // and the body settles with a small wobble as soon as it is home (round 4 held 1 s still, critic).
    breath: held(f(11), f(11) + POKE_FACE_HOLD_MS),
    // The squeezed eyes drift as it gets over it, too (round 5 still froze 0.94 s, critic).
    // Round 7: a jelly jiggle from the moment the body is home, so nothing ever holds still (critic: 770 ms frozen).
    beats: [settleFrom(f(11)), jiggleFrom(f(11)), glanceFrom(f(11) + 120, 640)],
  },

  /**
   * The second tap in quick succession: a harder hit than the first (a 25
   * percent squash, a 15 px knock, a three-shake shudder), a grumpier face,
   * and a small huff mark. The mark leaves with the face, half way through
   * the colour's fade (round 3's mark outlived the face by 100 ms, critic).
   */
  poke2: {
    trigger: "Tap the berry again within a second",
    bar: "23 Poke (hit), 24 Anger mark",
    durationMs: f(11) + POKE_FACE_HOLD_MS,
    bodyDoneMs: f(11),
    holdEnd: false,
    squashes: true,
    travelFloorPx: 9,
    tracks: POKE2_BODY,
    eyes: [[0, "grumpy"], [POKE_COLOUR_OFF_MS + VIVID_COLOUR.faceLagMs, null]],
    status: [[0, "huff"], [POKE_COLOUR_OFF_MS, "none"]],
    breath: held(f(11), f(11) + POKE_FACE_HOLD_MS),
    // The anger marks pulse twice with a small huff of the body (round 4 held them still for 0.8 s, critic).
    beats: [pulseFrom(f(13)), glanceFrom(f(13) + 260, 520)],
  },

  /**
   * The third quick tap. The squash bottoms out and one frame later the face
   * swaps to spirals with a blush while the body springs back to its own
   * size. It stays its own size for the whole daze: round 3 swelled 11
   * percent here, which read as puffing up, and its deflate at the end read
   * as a second reaction (critic). Then it wobbles: 6 degrees each way, a
   * full wobble every 0.83 s (about 1.2 a second), dying to about half by the
   * end. The face and crown tip further than the body and the outline leans
   * with it, because a round body that only rotates looks still (critic,
   * round 2). Then the colour fades and the face smiles half way through the
   * fade. Funny, not sad.
   */
  dizzy: {
    trigger: "Three quick taps on the berry",
    bar: "25 Dizzy, 26 Recover",
    durationMs: 2500 + 430,
    bodyDoneMs: 2500,
    holdEnd: false,
    squashes: true,
    tracks: {
      sx: [[0, 1], [f(1), 1.1], [f(2), 1.17], [f(4), 1, "inOut"]],
      sy: [[0, 1], [f(1), 0.84], [f(2), 0.81], [f(4), 1, "inOut"]],
      // The knock from the hit, then the body rolls a little with each sway.
      // Bloom is round, so a lean alone hardly shows: a ball that tips 6
      // degrees also rolls about a twentieth of its width the same way.
      x: [[0, 0], [f(2), -0.08], [f(3), 0, "inOut"], ...DIZZY_SWAY.slice(2).map(([at, lean, ease]): VividKey => [at, Number((lean * DIZZY_ROLL_PER_DEGREE).toFixed(4)), ease])],
      lean: DIZZY_SWAY,
      tilt: scaledKeys(DIZZY_SWAY, DIZZY_TILT_PER_DEGREE),
      skew: scaledKeys(DIZZY_SWAY, DIZZY_SKEW_PER_DEGREE),
    },
    eyes: [[0, "grumpy"], [f(3), "spiral"], [2500 + VIVID_COLOUR.faceLagMs, "arch"], [2500 + 430, null]],
    status: [[0, "huff"], [f(3), "dizzy"], [2500, "none"]],
    // The smile after the daze: one breath, like getting its wind back, and one nod.
    breath: held(2500, 2500 + 430),
    beats: [nodFrom(2500, 400, 1)],
    // At 36 px the 6 degree sway was a pixel; the small berry sways 10 (critic, round 4).
    smallSwayDeg: 10,
  },

  /**
   * Resting after a long quiet spell: calm and awake. One slow settle (3
   * percent shorter), then a slow breath of 6 percent of its height every
   * 3.2 s with a slow 1.5 degree sway, the eyes open, blinking on the
   * berry's own clock and drifting slowly from side to side, until the
   * student is back. Round 5 shut the eyes for good here, and with no
   * breathing the critic could see, it read as asleep or dead: the opposite
   * of the open eyes the owner asked for (round 6).
   */
  rest: {
    trigger: "No input for 20 s on a quiet screen",
    bar: "27 Rest",
    durationMs: 500,
    bodyDoneMs: 500,
    holdEnd: true,
    tracks: {
      sx: [[0, 1], [500, 1.015, "inOut"]],
      sy: [[0, 1], [500, 0.97, "inOut"]],
    },
    eyes: [[0, "open"]],
    status: [[0, "rest"]],
    breath: { fromMs: 500, periodMs: 3200, depth: 0.06, swayDeg: 1.5, swayPeriodMs: 6400 },
    // The eyes drift slowly from one side to the other and back, one round trip every 6.4 s.
    beats: [{ kind: "look", atMs: 500, periodMs: 6400, cycles: Infinity, units: 3 }],
  },

  /**
   * Leaving. It says goodbye first: happy eyes from the first frame, the leaf
   * pops out and gives one flap while the body rocks with it, and tucks away
   * (300 ms in all; round 2 had no goodbye, critic). Then a duck with a
   * squash over four frames (the anticipation), and the body drops down into
   * while it shrinks, then shoots up out of the duck toward the top bar
   * where the berry lives: 0.22 of a body up (25 px on a 160 px berry, 6 px
   * on a 36 px one) while it shrinks to 0.15 of its size over 260 ms, slow to
   * start and quick at the end, fading over the last 150 ms. Round 3 shrank
   * in two frames on the spot; round 4 sank into the floor, which read as
   * melting in place (critic).
   */
  leave: {
    trigger: "The berry leaves a screen",
    bar: "13 Collapse to pill",
    durationMs: LEAVE_DUCKED_MS + LEAVE_SHRINK_MS,
    bodyDoneMs: LEAVE_DUCKED_MS + LEAVE_SHRINK_MS,
    holdEnd: true,
    smallLiftPx: 14,
    tracks: {
      // The arm springs out, gives one full wave on the reel's period, and tucks in before the duck.
      hand: [...armOut(0), [LEAVE_GOODBYE_MS - f(2), 1, "linear"], ...armIn(LEAVE_GOODBYE_MS - f(2)).slice(1)],
      handDeg: armSwing(f(3), WAVE_PERIOD_MS, 2, 6),
      // The body rocks once with the stroke.
      lean: [[0, 0], [f(3), 0, "linear"], [f(3) + WAVE_PERIOD_MS / 2, 4, "inOut"], [f(3) + WAVE_PERIOD_MS, 0, "inOut"]],
      tilt: [[0, 0], [f(3), 0, "linear"], [f(3) + WAVE_PERIOD_MS / 2, 4, "inOut"], [f(3) + WAVE_PERIOD_MS, 0, "inOut"]],
      skew: [[0, 0], [f(3), 0, "linear"], [f(3) + WAVE_PERIOD_MS / 2, 3, "inOut"], [f(3) + WAVE_PERIOD_MS, 0, "inOut"]],
      // It looks up to where it is going as it ducks, so the flight up has somewhere to go.
      eyeY: [[0, 0], [LEAVE_GOODBYE_MS, 0, "linear"], [LEAVE_DUCKED_MS, -0.09, "out"]],
      // Out of the duck it stretches for two frames as it lets go, then shrinks steadily to the top bar berry's size.
      sx: [[0, 1], [LEAVE_GOODBYE_MS, 1, "linear"], [LEAVE_DUCKED_MS, 1.13], [LEAVE_DUCKED_MS + f(2), 0.9, "out"], [LEAVE_DUCKED_MS + LEAVE_SHRINK_MS, LEAVE_END_SCALE, "inOut"]],
      sy: [[0, 1], [LEAVE_GOODBYE_MS, 1, "linear"], [LEAVE_DUCKED_MS, 0.9], [LEAVE_DUCKED_MS + f(2), 1.1, "out"], [LEAVE_DUCKED_MS + LEAVE_SHRINK_MS, LEAVE_END_SCALE, "inOut"]],
      // Up fast and slowing as it arrives, like something thrown to a shelf.
      y: [[0, 0], [LEAVE_GOODBYE_MS, 0, "linear"], [LEAVE_DUCKED_MS, -0.1], [LEAVE_DUCKED_MS + LEAVE_SHRINK_MS, LEAVE_RISE, "out"]],
      // Sideways it starts slowly (a small swing right first), so the path curves: an arc, not a straight line.
      x: [[0, 0], [LEAVE_DUCKED_MS, 0, "linear"], [LEAVE_DUCKED_MS + f(3), 0.05, "out"], [LEAVE_DUCKED_MS + LEAVE_SHRINK_MS, LEAVE_ACROSS, "inOut"]],
      opacity: [[0, 1], [LEAVE_DUCKED_MS + LEAVE_SHRINK_MS - 130, 1, "linear"], [LEAVE_DUCKED_MS + LEAVE_SHRINK_MS, 0, "in"]],
    },
    // Open eyes for the wave down, the smile from the stroke back up (round 7, as the hello).
    eyes: [[0, "open"], [f(3) + WAVE_PERIOD_MS / 2, "arch"]],
    status: [],
  },

  /**
   * Hello: the small wave when a screen opens, once per screen per visit
   * (Berry.tsx keeps the count; the big wave with the duck stays once a
   * day). No duck and no hop, so it never holds up the screen: the leaf pops
   * out in two frames, gives two 45 degree strokes with the body rocking
   * with them, and tucks away. Under a second.
   *
   * Round 7: its eyes are open and on its own hand for the first two
   * strokes, and only smile shut on the last one. Round 6 held the closed
   * smile for the whole second, when the owner had asked for open eyes and
   * the reel greets with them open (critic).
   */
  hello: {
    trigger: "A screen opens (once per screen per visit)",
    bar: "6 Arms pop out, 7 Wave, 9 Smile",
    durationMs: HELLO_DONE_MS + f(6),
    bodyDoneMs: HELLO_DONE_MS,
    holdEnd: false,
    tracks: {
      // The arm springs out over three frames, waves a stroke and a half on
      // the reel's period, runs on past the top, and tucks away over two frames.
      hand: [...armOut(0), [HELLO_END_MS + f(5), 1, "linear"], ...armIn(HELLO_END_MS + f(5)).slice(1)],
      handDeg: armSwing(HELLO_START_MS, HELLO_STROKE_MS, 3, 8),
      // The body rocks 4 degrees toward the leaf and 3 back with each stroke, the outline 3 and 2 with it.
      lean: helloRock(4, 3),
      skew: helloRock(3, 2),
      // It looks at its own hand while it waves, a tenth of a body toward it and a little up, as the reel does.
      eyeX: [[0, 0], [f(2), 0.1], [HELLO_END_MS, 0.1, "linear"], [HELLO_DONE_MS, 0, "inOut"]],
      eyeY: [[0, 0], [f(2), -0.03], [HELLO_END_MS, -0.03, "linear"], [HELLO_DONE_MS, 0, "inOut"]],
    },
    eyes: [[0, "open"], [HELLO_START_MS + HELLO_STROKE_MS, "arch"], [HELLO_DONE_MS + f(3), null]],
    status: [],
  },
});

export const VIVID_REACTIONS = Object.keys(VIVID) as VividReaction[];

/**
 * The blink, as the reel's: the eyes squash for one frame, are short flat
 * dashes for one more, and are open again on the next. 67 ms from the first
 * squashed frame to the first open one, the reel's own length (INVENTORY.md
 * row 8). Round 6 held the dashes two frames (100 ms).
 *
 * Round 5 measured live at 30 to 40 closures a minute, some 175 to 560 ms
 * long, because every look and every return home also blinked (critic). Now
 * the clock alone blinks, 12 to 18 times a minute with an occasional double,
 * and a look brings a blink with it only now and then (VIVID_EXPLORE).
 */
export const VIVID_BLINK = Object.freeze({
  /** The squashed frame going in. */
  halfMs: f(1),
  /**
   * The dashes: one frame. Round 7: the critic timed closures of 100 to 117
   * ms (and one of 267 when a frame stalled) and asked for no more than 120,
   * nearer the reel's 67. It is a hair under two frames (64 ms, not 67) on
   * purpose: the fourth 60-a-second frame lands at 66.7 ms, and with 67 here
   * it was still shut, so every blink ran a frame long (measured live: 83 to
   * 100 ms). At 64 a blink is 67 ms on screen, 83 with a late frame.
   */
  shutMs: 64 - f(1),
  /** From the first squashed frame to the first open one. Kept under the old name for its readers. */
  closeMs: 64,
  /** A blink that hides a face change keeps its dashes for two frames, so the old face is well gone before the new one opens. */
  swapShutMs: f(2),
  /** How flat the eye is when shut, as a fraction of its open height, on the flat marks that have no dash. */
  shutScale: 0.06,
  /**
   * The gap between blinks, rolled each time: 3 to 6 s, about 13 a minute
   * from the clock, and 15 to 16 with the doubles and the odd blink that
   * comes with a look.
   */
  minGapMs: 3000,
  maxGapMs: 6000,
  /** Now and then a second blink straight after the first. */
  doubleChance: 0.14,
  /** The pause inside a double blink. */
  doubleGapMs: 160,
  /** The first blink after a berry appears comes this soon: arriving and staring is what reads as switched off. */
  firstMs: 820,
});

/** Where the lids are `tMs` into an ordinary blink: one squashed frame, one shut, then open. */
export function blinkPhaseAt(tMs: number): VividLid {
  if (tMs < 0 || tMs >= VIVID_BLINK.halfMs + VIVID_BLINK.shutMs) return "open";
  return tMs < VIVID_BLINK.halfMs ? "half" : "shut";
}

/**
 * Where the lids are `tMs` into a blink that hides a face change: shut for
 * two frames from the very frame the face changes (so the old face is never
 * seen next to the new one), then one squashed frame of the new face, then
 * open. The critic's "one-frame face swap at the end of a reaction" is gone.
 */
export function swapLidAt(tMs: number): VividLid {
  if (tMs < 0 || tMs >= VIVID_BLINK.swapShutMs + VIVID_BLINK.halfMs) return "open";
  return tMs < VIVID_BLINK.swapShutMs ? "shut" : "half";
}

/** The open eye's height `tMs` into a blink, 1 open to `shutScale` shut, for the flat marks that squash rather than swap to a dash. */
export function lidAt(tMs: number): number {
  const phase = blinkPhaseAt(tMs);
  return phase === "open" ? 1 : phase === "half" ? VIVID_FACE.halfScale : VIVID_BLINK.shutScale;
}

/** The frame times of a blink's contact sheet: two still frames, the blink, two more. */
export function blinkSheetTimes(): readonly number[] {
  return Array.from({ length: 10 }, (_, i) => Math.round((i - 2) * FRAME_MS));
}

/**
 * Idle. Still. Round 1 kept a quarter of the old lean and a 2.5 percent
 * breath; measured, that was half a pixel at 36 px and two at 160, which the
 * critic called wasted. Both are cut. The life between reactions now comes
 * from the gaze (VIVID_GAZE) and the blink. The boot loader's berry is not
 * part of this and keeps its own breathing.
 */
export const VIVID_IDLE = Object.freeze({
  swayScale: 0,
  breatheScale: 0,
});

/**
 * The life under everything (round 7). The critic measured round 6's body as
 * exactly flat for half of every minute, pinned at exactly 5 degrees for a
 * tenth of it, never changing size, and frozen for up to 3 s at a time: a
 * statue between looks. Now a game berry always breathes and drifts:
 *
 *   breath  taller by `breath` of its height and narrower by half that, then
 *           the other way, one whole breath every `breathMs`. On a berry
 *           under 64 px it is `breathSmall`, so it is still most of a pixel.
 *   drift   a slow lean of `driftDeg` each way about the feet, once every
 *           `driftMs`. The two periods share no small multiple, so the pair
 *           does not repeat for minutes.
 *
 * The berry's one loop writes both onto the layer inside the berry (the body
 * and face, not the badge or the arm), and only every `stepMs`: twenty times
 * a second is smooth for a move this slow (a tenth of a pixel a step on the
 * 160 px berry) and costs a third of the style work of writing it every
 * frame. A looping stylesheet animation was tried first and measured: the
 * browser restyled the layer on every frame the loop ran, 60 times a second.
 * Nothing is written with motion reduced (either switch or the system
 * setting), in a frozen gallery frame, or on the boot loader's berry.
 */
export const VIVID_LIFE = Object.freeze({
  breath: 0.015,
  breathSmall: 0.028,
  breathMs: 3600,
  driftDeg: 0.7,
  driftMs: 5300,
  stepMs: 50,
});

/**
 * The breath and drift `ms` into a berry's life: how wide and tall the inner
 * layer is drawn (1 is its own size) and how far it leans, in degrees. Taller
 * means narrower by half as much, so the body keeps its volume.
 */
export function lifeAt(ms: number, small: boolean): { readonly sx: number; readonly sy: number; readonly deg: number } {
  const depth = small ? VIVID_LIFE.breathSmall : VIVID_LIFE.breath;
  const breath = Math.sin((ms / VIVID_LIFE.breathMs) * Math.PI * 2);
  return {
    sx: 1 - (depth / 2) * breath,
    sy: 1 + depth * breath,
    deg: VIVID_LIFE.driftDeg * Math.sin((ms / VIVID_LIFE.driftMs) * Math.PI * 2),
  };
}

/** How quickly the pose the berry was in melts away when a reaction starts. Two frames. */
export const VIVID_BLEND_MS = f(2);

/**
 * When a reaction starts while another is still moving (two right answers
 * inside a second, a poke during a hop), the body eases from wherever it is
 * to the new reaction over this long, instead of jumping. Round 1 jumped: a
 * spin went from 103 degrees to 0, and a lesson-complete jump from 0.58 of a
 * body in the air to the ground, in one frame.
 */
export const VIVID_RETRIGGER_MS = 80;

/**
 * The small berry. The top bar's berry is 36 px and is on screen for the whole
 * lesson, so every reaction has to read at that size. Distances are in screen
 * pixels of the body.
 */
export const VIVID_SMALL = Object.freeze({
  /** Under this size a berry counts as small. */
  belowPx: 64,
  /** No travel (a hop, a knock, a slide) is ever smaller than this on screen, at any size. */
  travelFloorPx: 6,
  /** A small berry's squash goes at least this far: 0.80 of its height. */
  squashFloor: 0.8,
  /** Stars are drawn only from this size up. Under it they were one or two pixel specks. */
  sparklesFromPx: 64,
  /**
   * The status badge on a small berry: this fraction of the box, never under
   * the floor. Round 7: the old 14 px floor made the tick half the 36 px
   * berry's body, and it dominated (critic). Now it is 8 px there, a third
   * of the body with its thin ring. Matches the stylesheet.
   */
  badgeSmallFraction: 0.22,
  badgeMinPx: 7.5,
  /** A held breath moves the top of the body at least this far. */
  breathFloorPx: 1.5,
  /** Every hold beat (a wobble, a pulse, a look, a nod) moves something at least this far on screen. */
  beatFloorPx: 1.2,
});

/**
 * The gaze: how far the eyes go when Bloom looks at something, and how the
 * body follows. VIVID_EXPLORE decides when and where it looks.
 *
 * Round 6. The critic measured round 5's lesson berry live: the eyes moved at
 * most 1.6 units of the 64 (about 1.4 px), only ever right and a little down,
 * and always behind shut lids. Three causes, measured on the lesson screen at
 * 1600 by 717 with the 56 px berry (ours/round6/NOTES.md): the up and down
 * travel was a fixed 1 and 1.6 units whatever the size; a look toward a
 * corner was shrunk, because the direction was stretched into a square and
 * each side's share was what moved; and a look of 0.8 or more blinked, which
 * every look on that screen was, going out and coming home again. Now every
 * look moves the eyes the same distance in any direction, a circle and not a
 * square: 6.5 units, which is 14 percent of the body's width, at every size,
 * up and down as far as sideways (a little less down, so the eyes never land
 * on the mouth).
 */
export const VIVID_GAZE = Object.freeze({
  /** The whole travel at a full look, drawing units: 14 percent of the 46 unit body. */
  travelUnits: 6.5,
  /**
   * How it splits: the face (eyes, blush and mouth) slides this much, and
   * the eyes the rest inside it, a beat ahead. Mostly the whole face, the way
   * the reel's eyes slide over its body: with the eyes doing most of it, a
   * look down or to a lower corner put an eye on the smile (round 6's first
   * capture).
   */
  faceUnits: 5,
  pupilUnits: 1.5,
  /** A look down goes this fraction of the way, so the eyes stop above the smile. */
  downScale: 0.78,
  /** The eyes travel over this long: a saccade, quick and eased out. */
  moveMs: 80,
  /** The face layer starts this long after the eyes; the eyes go first. */
  faceDelayMs: 25,
  /** The body starts to follow this long after the eyes move: 80 to 150 ms, the critic's window. */
  followDelayMs: 110,
  /**
   * And takes this long to get there and settle. Round 7: it runs past where
   * it is going by a third (`followOvershoot`) in the first `followPeakAt` of
   * that time, then settles back, the way a head overshoots a quick turn.
   * Round 6 eased to exactly 5 degrees and stopped dead (critic).
   */
  followMs: 460,
  followOvershoot: 1.33,
  followPeakAt: 0.45,
  /** Where the body's lean settles at a full sideways look, degrees. With the overshoot it touches 6 on the way. */
  leanDeg: 4.5,
  /** How far it shifts toward a full look, in body widths, held between 1 and 2 screen px. */
  shiftBw: 0.03,
  shiftFloorPx: 1,
  shiftCapPx: 2,
  /** How far it rises toward a full look up (and sinks toward one down), in screen px. */
  liftPx: 1.5,
  /** A pointer that moved within this long is the thing to look at. */
  pointerFreshMs: 2500,
});

/* ---------------------------------------------------------------- sampling -- */

function easeValue(ease: VividEase, t: number): number {
  switch (ease) {
    case "linear":
      return t;
    case "in":
      return t * t;
    case "out":
      return 1 - (1 - t) * (1 - t) * (1 - t);
    case "inOut":
      return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    case "sine":
      return 0.5 - 0.5 * Math.cos(Math.PI * t);
    case "step":
      return t >= 1 ? 1 : 0;
  }
}

/** One channel's value at a time. Before the first key it is the first key's value; after the last, the last. */
export function channelAt(keys: readonly VividKey[] | undefined, tMs: number, rest: number): number {
  if (keys === undefined || keys.length === 0) return rest;
  const first = keys[0];
  if (first === undefined || tMs <= first[0]) return first === undefined ? rest : first[1];
  for (let i = 1; i < keys.length; i++) {
    const a = keys[i - 1];
    const b = keys[i];
    if (a === undefined || b === undefined) continue;
    if (tMs <= b[0]) {
      const span = b[0] - a[0];
      if (span <= 0) return b[1];
      const local = easeValue(b[2] ?? "out", (tMs - a[0]) / span);
      return a[1] + (b[1] - a[1]) * local;
    }
  }
  const last = keys[keys.length - 1];
  return last === undefined ? rest : last[1];
}

/** The last swap at or before a time, or the fallback when none has happened yet. */
function swapAt<T>(swaps: readonly (readonly [number, T])[], tMs: number, fallback: T): T {
  let value = fallback;
  for (const [at, next] of swaps) {
    if (at <= tMs) value = next;
    else break;
  }
  return value;
}

export interface VividSample extends Readonly<Record<VividChannel, number>> {
  /** The eye shape, or null when the mood decides. */
  readonly eyes: VividEyes | null;
  /** The status showing. While a colour fades out this is still that colour, so it has something to fade. */
  readonly status: VividStatus;
  /** How strongly the status colour shows, 0 to 1: it rises over VIVID_COLOUR.inMs and falls over outMs. */
  readonly colour: number;
  /**
   * How strongly the badge shows, 0 to 1. It comes up with the first half of
   * the colour's rise, and leaves over the first half of its fade, so it is
   * gone at the moment the face changes back (VIVID_COLOUR.faceLagMs).
   */
  readonly badge: number;
  /** Where the lids are: a blink the reaction asks for, or the one that hides a face change. "open" otherwise. */
  readonly lid: VividLid;
}

/**
 * True when a change of face from `from` to `to` should happen inside a
 * blink: a held face (a smile, a squeeze, grumpy lines, spirals, crosses)
 * giving way to the open eyes, to the mood's own face, or to the smile after
 * the daze. Round 5 swapped these in one frame (critic). A face that is
 * already closed (the content arcs) has nothing to hide, and a reaction's
 * first face lands at once, as the reel's do.
 */
export function swapBlinks(from: VividEyes | null, to: VividEyes | null): boolean {
  if (from === null || from === "open" || from === "down" || from === "shut" || from === to) return false;
  return to === null || to === "open" || to === "arch";
}

/** Where the lids are `tMs` into a reaction: inside a blink that hides a face change, inside a blink it asks for, or open. */
export function reactionLidAt(name: VividReaction, tMs: number): VividLid {
  const spec = VIVID[name];
  let before: VividEyes | null = null;
  for (const [at, eyes] of spec.eyes) {
    if (swapBlinks(before, eyes)) {
      const lid = swapLidAt(tMs - at);
      if (lid !== "open") return lid;
    }
    before = eyes;
  }
  for (const at of spec.blinks ?? []) {
    const lid = blinkPhaseAt(tMs - at);
    if (lid !== "open") return lid;
  }
  return "open";
}

/** The badge's strength for a colour of `level` that is rising (or holding), or leaving. */
export function badgeLevel(level: number, leaving: boolean): number {
  return leaving ? Math.max(0, 2 * level - 1) : Math.min(1, 2 * level);
}

/** True when a status puts a colour on the body. */
function coloured(status: VividStatus | undefined): boolean {
  return status !== undefined && STATUS_LOOK[status].tint;
}

/**
 * The status colour at a moment: which status shows and how strongly. A
 * coloured status rises from nothing over `inMs`, counted from the start of
 * an unbroken run of coloured statuses (so huff then dizzy is one rise, not
 * two). When the run ends, the last colour stays named and falls to nothing
 * over `outMs`: that is the fade out, and why a reaction's colour must end
 * at least `outMs` before the reaction does.
 */
export function colourAt(name: VividReaction, tMs: number): { readonly status: VividStatus; readonly level: number; readonly leaving: boolean } {
  const swaps = VIVID[name].status;
  let index = -1;
  for (let i = 0; i < swaps.length; i++) if ((swaps[i]?.[0] ?? Infinity) <= tMs) index = i;
  const current = swaps[index];
  if (current === undefined) return { status: "none", level: 0, leaving: false };
  const [at, status] = current;
  if (!coloured(status)) {
    const before = swaps[index - 1]?.[1];
    const since = tMs - at;
    if (before !== undefined && coloured(before) && since < VIVID_COLOUR.outMs) {
      return { status: before, level: 1 - since / VIVID_COLOUR.outMs, leaving: true };
    }
    return { status, level: 0, leaving: false };
  }
  let runStart = at;
  for (let i = index - 1; i >= 0 && coloured(swaps[i]?.[1]); i--) runStart = swaps[i]?.[0] ?? runStart;
  return { status, level: Math.min(1, Math.max(0, (tMs - runStart) / VIVID_COLOUR.inMs)), leaving: false };
}

/**
 * The reaction a berry of this size actually plays. Under 64 px a spin is the
 * twist, a higher hop with the face rocking 28 degrees and back, with the same
 * success colour: a turning 36 px face is a smudge (critic, round 2), and a
 * plain hop tells the student nothing new (critic, round 3).
 */
export function reactionAtSize(name: VividReaction, sizePx: number | undefined): VividReaction {
  if (sizePx !== undefined && sizePx < VIVID_SMALL.belowPx && name === "spin") return "twist";
  return name;
}

/** The body's width on screen for a berry of a given box size: 46 of the drawing's 64 units. */
export function bodyPxFor(sizePx: number): number {
  return (sizePx * 46) / 64;
}

/** The largest distance from zero a channel reaches anywhere in its keys. */
function peakOf(keys: readonly VividKey[] | undefined): number {
  return keys === undefined ? 0 : Math.max(0, ...keys.map((k) => Math.abs(k[1])));
}

/**
 * How much a reaction is scaled up at a given size so it still reads (see
 * VIVID_SMALL). `x` and `y` multiply the sideways and up-down travel so the
 * biggest move is at least 6 px on screen; `squash` multiplies how far the
 * body squashes and stretches away from its own shape, so a small berry's
 * deepest squash reaches 0.80 of its height. 1 means unchanged.
 */
export function smallGains(name: VividReaction, sizePx: number): { readonly x: number; readonly y: number; readonly squash: number } {
  const spec = VIVID[name];
  const body = bodyPxFor(sizePx);
  const floorPx = Math.max(VIVID_SMALL.travelFloorPx, spec.travelFloorPx ?? 0);
  const travel = (keys: readonly VividKey[] | undefined) => {
    const peakPx = peakOf(keys) * body;
    return peakPx > 0 && peakPx < floorPx ? floorPx / peakPx : 1;
  };
  let squash = 1;
  if (spec.squashes === true && sizePx < VIVID_SMALL.belowPx) {
    const lowest = Math.min(1, ...(spec.tracks.sy ?? []).map((k) => k[1]));
    if (lowest < 1 && lowest > VIVID_SMALL.squashFloor) squash = (1 - VIVID_SMALL.squashFloor) / (1 - lowest);
  }
  // A reaction with its own small-berry height (the hop, the twist) goes exactly that high under 64 px.
  const liftPx = peakOf(spec.tracks.y) * body;
  const y = spec.smallLiftPx !== undefined && sizePx < VIVID_SMALL.belowPx && liftPx > 0 ? spec.smallLiftPx / liftPx : travel(spec.tracks.y);
  return { x: travel(spec.tracks.x), y, squash };
}

/** A held breath's depth at a size: the table's fraction of the body, or the floor in pixels if that is more. */
export function breathDepthAt(name: VividReaction, sizePx: number | undefined): number {
  const breath = VIVID[name].breath;
  if (breath === undefined) return 0;
  if (sizePx === undefined) return breath.depth;
  return Math.max(breath.depth, VIVID_SMALL.breathFloorPx / bodyPxFor(sizePx));
}

/** 0 to 1 with a soft start and a soft finish: the envelope a held breath fades in and out by. */
function smooth01(v: number): number {
  const t = Math.max(0, Math.min(1, v));
  return t * t * (3 - 2 * t);
}

/**
 * The held breath and sway at a moment (VIVID_HOLD and the spec's breath):
 * how much taller the body is, as a fraction, and how far it leans. It runs
 * on the unclamped time, so a held pose (thinking, resting) keeps breathing
 * for as long as it lasts. The breath is an inhale only, so it never squashes
 * the body below its own height.
 */
export function heldLifeAt(name: VividReaction, tMs: number, sizePx?: number): { readonly grow: number; readonly lean: number } {
  const breath = VIVID[name].breath;
  if (breath === undefined || tMs <= breath.fromMs) return { grow: 0, lean: 0 };
  const since = tMs - breath.fromMs;
  let envelope = smooth01(since / VIVID_HOLD.rampMs);
  if (breath.untilMs !== undefined) envelope = Math.min(envelope, smooth01((breath.untilMs - tMs) / VIVID_HOLD.rampMs));
  const inhale = (1 - Math.cos((since / breath.periodMs) * Math.PI * 2)) / 2;
  return {
    grow: breathDepthAt(name, sizePx) * inhale * envelope,
    lean: breath.swayDeg * Math.sin((since / breath.swayPeriodMs) * Math.PI * 2) * envelope,
  };
}

/** What the hold beats add at one moment: a lean in degrees, an eye slide in body heights, the badge's size, and a huff squash. */
export interface BeatSample {
  readonly lean: number;
  readonly eyeX: number;
  readonly eyeY: number;
  readonly mark: number;
  readonly squash: number;
}

const NO_BEAT: BeatSample = Object.freeze({ lean: 0, eyeX: 0, eyeY: 0, mark: 1, squash: 0 });

/** The size of the badge on screen at a berry size: 21 percent of the box, or on a small berry 22 percent and never under 7.5 px. Matches the stylesheet. */
export function badgePxFor(sizePx: number): number {
  if (sizePx >= VIVID_SMALL.belowPx) return Math.max(14, sizePx * 0.21);
  return Math.max(VIVID_SMALL.badgeMinPx, sizePx * VIVID_SMALL.badgeSmallFraction);
}

/**
 * The hold beats (HoldBeat) at a moment, summed. Runs on the unclamped time,
 * so a pose that holds for ever (thinking, resting) keeps its beat going. On
 * a small berry each beat is grown, if it has to be, until it moves at least
 * VIVID_SMALL.beatFloorPx on screen.
 */
export function holdBeatAt(name: VividReaction, tMs: number, sizePx?: number): BeatSample {
  const beats = VIVID[name].beats;
  if (beats === undefined) return NO_BEAT;
  const floor = sizePx === undefined ? 0 : VIVID_SMALL.beatFloorPx;
  const bodyPx = sizePx === undefined ? 0 : bodyPxFor(sizePx);
  // A slide of the eyes in drawing units, grown to the floor, as body heights.
  const unitsToBody = (units: number) => (sizePx === undefined ? units : Math.max(units, (floor * 64) / sizePx)) / 46;
  let lean = 0;
  let eyeX = 0;
  let eyeY = 0;
  let mark = 1;
  let squash = 0;
  for (const beat of beats) {
    const since = tMs - beat.atMs;
    const length = beat.periodMs * beat.cycles;
    if (since <= 0 || since >= length) continue;
    const turn = (since / beat.periodMs) * Math.PI * 2;
    switch (beat.kind) {
      case "wobble": {
        // A rock that dies away to nothing by the end; the first rock is `deg`.
        // On a small berry it is at least the angle that moves the top of the body the floor's distance.
        const deg = sizePx === undefined ? beat.deg : Math.max(beat.deg, (Math.asin(Math.min(1, floor / bodyPx)) * 180) / Math.PI);
        const size = deg / (1 - 1 / (4 * beat.cycles));
        lean += size * Math.sin(turn) * (1 - since / length);
        break;
      }
      case "pulse": {
        const local = since % beat.periodMs;
        if (local < beat.pulseMs) {
          const bump = Math.sin((Math.PI * local) / beat.pulseMs);
          const scale = sizePx === undefined ? beat.scale : Math.max(beat.scale, 1 + floor / badgePxFor(sizePx));
          mark *= 1 + (scale - 1) * bump;
          squash += beat.squash * bump;
        }
        break;
      }
      case "look": {
        // A sine pushed past its top and clipped: it drifts across, rests at the side, and drifts back.
        const v = Math.max(-1, Math.min(1, 1.6 * Math.sin(turn)));
        // It fades in over the hold breath's ramp, so it never starts with a jump.
        const fade = smooth01(since / VIVID_HOLD.rampMs);
        eyeX += unitsToBody(beat.units) * v * fade;
        // The look up rises with either side and comes down between them (eyes up is negative).
        if (beat.up !== undefined) eyeY -= unitsToBody(beat.up) * Math.abs(v) * fade;
        break;
      }
      case "nod":
        eyeY += unitsToBody(beat.units) * ((1 - Math.cos(turn)) / 2);
        break;
      case "jiggle": {
        // Wider and shorter, then taller and thinner, dying away; the eyes tremble a little faster than the body.
        const fade = 1 - since / length;
        // On a small berry the wobble is at least the floor's distance at the top of the body.
        const amp = sizePx === undefined ? beat.amp : Math.max(beat.amp, floor / bodyPx);
        squash += amp * Math.sin(turn) * fade;
        eyeX += unitsToBody(beat.units) * Math.sin(turn * 1.5) * fade;
        break;
      }
    }
  }
  return { lean, eyeX, eyeY, mark, squash };
}

/**
 * The eye shape at a moment. `turning` is false where nothing turns (a small
 * berry, reduced motion): there the face never goes "away" but keeps the face
 * before it. On a small berry the dizzy spirals are crosses.
 */
export function eyesAt(name: VividReaction, tMs: number, small: boolean, turning: boolean): VividEyes | null {
  const swaps = VIVID[name].eyes;
  const shown = turning && !small ? swaps : swaps.filter(([, eyes]) => eyes !== "away");
  const eyes = swapAt<VividEyes | null>(shown, tMs, null);
  return small && eyes === "spiral" ? "cross" : eyes;
}

/**
 * The body's jolt when a badge lands (VIVID_BADGE_JOLT), summed over every
 * badge the reaction puts up: the squash to add to the width (and take off the
 * height), and the lean toward the badge. Only reactions marked badgeJolt.
 */
export function badgeJoltAt(name: VividReaction, tMs: number, sizePx?: number): { readonly squash: number; readonly lean: number } {
  const spec = VIVID[name];
  if (spec.badgeJolt !== true) return { squash: 0, lean: 0 };
  const small = sizePx !== undefined && sizePx < VIVID_SMALL.belowPx;
  let squash = 0;
  let lean = 0;
  // The badge already up before this swap, so a badge that stays up does not jolt twice.
  let showing: StatusLook["badge"] = null;
  for (const [at, status] of spec.status) {
    const badge = STATUS_LOOK[status].badge;
    if (badge !== null && badge !== showing && tMs >= at) {
      // A large berry wears its badge on its left shoulder (the huff on its right); a small one above its right side.
      const toward = small || status === "huff" ? 1 : -1;
      squash += channelAt(VIVID_BADGE_JOLT.squash, tMs - at, 0);
      lean += toward * channelAt(VIVID_BADGE_JOLT.lean, tMs - at, 0);
    }
    showing = badge;
  }
  return { squash, lean };
}

/**
 * Everything about a reaction at one moment. Pure, so the live berry and a
 * frozen gallery frame agree. Pass the berry's size to get the size-aware
 * version (VIVID_SMALL) the live berry draws; leave it out for the raw table.
 */
/** The middle of the arm's swing, which a small berry widens about. */
const armMid = (VIVID_ARM.high + VIVID_ARM.low) / 2;

export function sampleVivid(asked: VividReaction, tMs: number, sizePx?: number): VividSample {
  const name = reactionAtSize(asked, sizePx);
  const spec = VIVID[name];
  // No full turn on a small berry, whatever asks for one (the lesson-complete jump included).
  const small = sizePx !== undefined && sizePx < VIVID_SMALL.belowPx;
  const t = Math.max(0, Math.min(tMs, spec.durationMs));
  const at = (channel: VividChannel) => channelAt(spec.tracks[channel], t, CHANNEL_REST[channel]);
  const gain = sizePx === undefined ? { x: 1, y: 1, squash: 1 } : smallGains(name, sizePx);
  const colour = colourAt(name, t);
  // The held breath and the badge's jolt ride on top of the table's body.
  // The jolt only tops the squash up to its own 4 percent: a body already
  // squashing harder (a hop's crouch) is answer enough, and adding the two
  // flattened a 36 px berry to a pancake.
  const life = heldLifeAt(name, tMs, sizePx);
  const jolt = badgeJoltAt(name, t, sizePx);
  // The visible thing a held face does (a wobble, a pulse, a look, a nod), also on the unclamped time.
  const beat = holdBeatAt(name, tMs, sizePx);
  const bodySx = 1 + (at("sx") - 1) * gain.squash;
  const bodySy = 1 + (at("sy") - 1) * gain.squash;
  const topUp = Math.max(0, jolt.squash - Math.max(0, bodySx - 1));
  // A sway too small to see at 36 px (dizzy) is grown to its own small-berry size.
  const swayPeak = peakOf(spec.tracks.lean);
  const swayGain = small && spec.smallSwayDeg !== undefined && swayPeak > 0 ? spec.smallSwayDeg / swayPeak : 1;
  return {
    sx: bodySx - life.grow / 2 + topUp + beat.squash,
    sy: bodySy + life.grow - topUp - beat.squash,
    x: at("x") * gain.x,
    y: at("y") * gain.y,
    lean: at("lean") * swayGain + life.lean + jolt.lean + beat.lean,
    spin: small ? 0 : at("spin") % 360,
    tilt: at("tilt"),
    skew: at("skew"),
    opacity: at("opacity"),
    eyeX: (small && spec.eyesToBadge === true ? -at("eyeX") : at("eyeX")) + beat.eyeX,
    eyeY: at("eyeY") + beat.eyeY,
    hand: at("hand"),
    // On a small berry the arm's swing is widened about its middle so it still reads in the top bar.
    handDeg: small ? armMid + (at("handDeg") - armMid) * VIVID_ARM.smallSwingGain : at("handDeg"),
    mark: at("mark") * beat.mark,
    eyes: eyesAt(name, t, small, true),
    status: colour.status,
    colour: colour.level,
    badge: badgeLevel(colour.level, colour.leaving),
    // On the unclamped time, so a blink that hides the last face change finishes after the reaction's end.
    lid: reactionLidAt(name, tMs),
  };
}

/**
 * What survives reduced motion: the eye swaps and the status colours, on the
 * same clock, and nothing that travels (no scale, slide, lift, lean, tilt,
 * skew or spin). The colour is either fully on or fully off; the stylesheet's
 * short opacity fade under the still switches does the in-between, so while a
 * colour is leaving the status stays named with its colour at 0.
 */
export function sampleVividStill(asked: VividReaction, tMs: number, sizePx?: number): VividSample {
  const name = reactionAtSize(asked, sizePx);
  const small = sizePx !== undefined && sizePx < VIVID_SMALL.belowPx;
  const full = sampleVivid(name, tMs);
  const t = Math.max(0, Math.min(tMs, VIVID[name].durationMs));
  const leaving = coloured(full.status) && swapAt<VividStatus>(VIVID[name].status, t, "none") !== full.status;
  return {
    ...CHANNEL_REST,
    // A berry that has left is still gone, and one arriving is simply there.
    opacity: name === "leave" && tMs >= VIVID.leave.durationMs ? 0 : 1,
    // Nothing turns here, so the face never goes round the back.
    eyes: eyesAt(name, t, small, false),
    status: full.status,
    colour: coloured(full.status) && !leaving ? 1 : 0,
    // Fully on or off like the colour; the stylesheet's short fade does the in-between.
    badge: coloured(full.status) && !leaving ? 1 : 0,
    // No blinks with motion reduced: the face holds one expression and swaps.
    lid: "open",
  };
}

/** The angle from `from` to `to` the short way round, in degrees. */
function shortTurn(from: number, to: number): number {
  return ((((to - from) % 360) + 540) % 360) - 180;
}

/**
 * The body part way from one pose to another, for a reaction that starts
 * while another is still moving. `t` runs 0 to 1 over VIVID_RETRIGGER_MS and
 * is eased so it leaves fast and lands soft. The spin takes the short way
 * round. The face and the colour are the new reaction's from the first frame:
 * only the body blends.
 */
export function blendVivid(from: VividSample, to: VividSample, t: number): VividSample {
  const k = 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 2);
  const mix = (channel: VividChannel) => from[channel] + (to[channel] - from[channel]) * k;
  return {
    sx: mix("sx"),
    sy: mix("sy"),
    x: mix("x"),
    y: mix("y"),
    lean: mix("lean"),
    spin: from.spin + shortTurn(from.spin, to.spin) * k,
    tilt: mix("tilt"),
    skew: mix("skew"),
    opacity: mix("opacity"),
    eyeX: mix("eyeX"),
    eyeY: mix("eyeY"),
    hand: mix("hand"),
    handDeg: mix("handDeg"),
    mark: mix("mark"),
    eyes: to.eyes,
    status: to.status,
    colour: to.colour,
    badge: to.badge,
    lid: to.lid,
  };
}

/**
 * Exploring. Between reactions the berry looks around the page on its own,
 * the way the reel's character does: open eyes, an uneven curious rhythm,
 * and its look landing on real things (the question, the options, the Check
 * button, the progress bar, the answer tray, the pointer, and anything that
 * has just appeared). It blinks as its eyes make a big jump, it looks where
 * the student is about to act, and it goes still while the student types or
 * draws. The eyes carry it; the body only follows a few degrees, so it never
 * pulls attention from the question. Berry.tsx runs it; the boot loader
 * keeps its own older glance.
 */
export const VIVID_EXPLORE = Object.freeze({
  /**
   * Round 7. The critic watched round 6 for a minute and saw a metronome:
   * every look went out and straight back to the student, the same eight
   * moves came round every 9.5 s (only four at 160 px), and the eyes were at
   * dead centre for 60 percent of the time. Two causes. The rule "look in a
   * direction not used in the last three looks" left exactly one of four
   * directions each time, so the order was fixed whatever the dice said; and
   * the dice were the same every run. Now there are eight directions, the
   * live berry's dice start somewhere new each time, and a look can lead
   * straight to another look.
   *
   * After a reaction, or when the berry first appears, the first look comes
   * this soon.
   */
  gapMinMs: 500,
  gapMaxMs: 1300,
  /** The eyes travel over this long (VIVID_GAZE.moveMs): 60 to 100 ms asked for. */
  moveMs: 80,
  /**
   * They rest on the thing they found for 0.4 to 2.5 s, rolled each time.
   * Short rests are commoner than long ones (`holdSkew` bends the roll), so
   * the usual look is about a second and a long gaze is an event.
   */
  holdMs: 400,
  holdMaxMs: 2500,
  holdSkew: 1.7,
  /** When a look ends, about half the time the eyes go straight to something else instead of back to the student. */
  chainChance: 0.5,
  /** Back with the student, they stay for 0.5 to 1.6 s before the next look. */
  homeMinMs: 500,
  homeMaxMs: 1600,
  /**
   * The chance a look brings a blink with it. At most one look in four may
   * (critic, round 5: every look hid behind a blink); a fifth is plenty.
   */
  blinkWithLook: 0.15,
  /**
   * The things on a page worth a look. `weight` is how often each is chosen
   * when several are on screen.
   */
  places: [
    { name: "marked", selector: "[data-bloom-look]", weight: 3 },
    { name: "question", selector: "main h1, [role='main'] h1, .mcq-sheet h1, .beat-prompt, [data-beat-prompt]", weight: 3 },
    { name: "options", selector: ".option-card, .option-tile, [role='radio'], [role='option']", weight: 3 },
    { name: "tray", selector: "[data-answer-tray]", weight: 3 },
    { name: "check", selector: ".beat-action-bar button", weight: 1.5 },
    { name: "progress", selector: "[role='progressbar']", weight: 1.5 },
    { name: "bar", selector: "header button, header a, nav button", weight: 1 },
  ] as const,
  /** Something on screen the berry has not looked at yet (it just appeared) is looked at first. */
  newFirst: true,
  /**
   * Directions. A berry at the left of the page finds everything to its right
   * and below, so round 5 only ever looked right (critic). So the next look
   * goes in a direction it has not looked in for its last `dirMemory` looks
   * whenever there is one. There are eight directions (round 7), so five are
   * always open and the dice choose among them.
   * When no real place lies in a direction, it glances off that way anyway
   * (an aside, the look a person gives the empty side of a room while
   * thinking), with weight `asideWeight`, lighter than any real place.
   */
  dirMemory: 3,
  asideWeight: 1,
  /**
   * The aside looks, one per direction, in full looks. Eight since round 7,
   * the four corners included. None is dead level or dead upright, because
   * nobody glances along a ruler.
   */
  asides: {
    left: { x: -0.98, y: -0.12 },
    right: { x: 0.98, y: -0.1 },
    up: { x: 0.14, y: -0.98 },
    down: { x: -0.16, y: 0.77 },
    "up-left": { x: -0.72, y: -0.68 },
    "up-right": { x: 0.74, y: -0.66 },
    "down-left": { x: -0.76, y: 0.5 },
    "down-right": { x: 0.75, y: 0.52 },
  },
  /** An aside goes this fraction of a full look at least, rolled up to a whole one, so the eyes do not always stop at the rim. */
  asideReachMin: 0.6,
  /** The pointer, when it moved lately, is one more place to look at, and a likely one. Round 6 looked at nothing else while it moved. */
  pointerWeight: 6,
  /** Where an option is when the student points at it or presses it: the eyes go there within a frame. */
  options: ".option-card, .option-tile, [role='radio'], [role='option']",
  /** And the Check button, which the eyes go to this long after an option is picked. */
  check: ".beat-action-bar button",
  pickToCheckMs: 250,
  /** A look the student caused (pointing, picking) is held this long. */
  cueHoldMs: 900,
  /** Pressing Check: the body leans in this many degrees toward it, over `leanInMs`, until the grade arrives (at most `leanInMaxMs`). */
  leanInDeg: 3,
  leanInMs: 120,
  leanInMaxMs: 1500,
  /** Typing or drawing: no looks for this long after the last key or stroke, and the eyes come home. */
  quietMs: 2500,
  /** What counts as typing or drawing. */
  quietOn: "input, textarea, [contenteditable], canvas, [data-bloom-quiet]",
  /** The hello wave waits this long after the berry first draws, so it lands after the screen has settled. */
  helloDelayMs: 600,
  /** Where the screens that have had their hello this visit are remembered. */
  helloStorageKey: "bloom.hello.screens",
});

/** The screen a hello belongs to: the address without its options, so each screen waves once per visit. */
export function helloScreenKey(hash: string): string {
  return hash.split("?")[0] ?? hash;
}

/** True when this screen has not had its hello yet this visit. `done` is the list already greeted. */
export function needsHello(done: readonly string[], screen: string): boolean {
  return !done.includes(screen);
}

/** A place worth a look, as the explorer sees it: which kind it is, its weight, whether the berry has looked at it before, and which way it lies. */
export interface ExploreCandidate {
  readonly place: string;
  readonly weight: number;
  readonly seen: boolean;
  readonly dir?: GazeOctant;
}

/**
 * Which candidate to look at next, from a roll in [0, 1). Something new on
 * the page comes first (VIVID_EXPLORE.newFirst); otherwise a weighted pick
 * that never repeats the last place when there is any other, among the
 * places in a direction (one of eight) not looked in lately (`recent`,
 * newest last) when there are any. -1 for none.
 */
export function pickExplore(candidates: readonly ExploreCandidate[], roll: number, lastPlace: string | null, recent: readonly GazeOctant[] = []): number {
  if (candidates.length === 0) return -1;
  if (VIVID_EXPLORE.newFirst) {
    const fresh = candidates.findIndex((c) => !c.seen);
    if (fresh >= 0) return fresh;
  }
  const lately = recent.slice(-VIVID_EXPLORE.dirMemory);
  const weightOf = (c: ExploreCandidate) => c.weight;
  let pool = candidates.map((c, i) => ({ c, i })).filter(({ c }) => candidates.length === 1 || c.place !== lastPlace);
  // A direction not looked in lately comes first, when there is one.
  const fresh = pool.filter(({ c }) => c.dir !== undefined && !lately.includes(c.dir));
  if (fresh.length > 0) pool = fresh;
  const total = pool.reduce((sum, { c }) => sum + weightOf(c), 0);
  let left = roll * total;
  for (const { c, i } of pool) {
    left -= weightOf(c);
    if (left < 0) return i;
  }
  return pool[pool.length - 1]?.i ?? -1;
}

/**
 * The asides to add to the page's places: one look off in each direction that
 * no real place lies in and that the berry has not looked in lately. A berry
 * at the left of a lesson gets a look left (and up, when nothing is above it).
 */
export function asideCandidates(placeDirs: readonly GazeOctant[], recent: readonly GazeOctant[]): readonly { readonly dir: GazeOctant; readonly look: { readonly x: number; readonly y: number } }[] {
  const lately = recent.slice(-VIVID_EXPLORE.dirMemory);
  return GAZE_OCTANTS.filter((d) => !placeDirs.includes(d) && !lately.includes(d)).map((dir) => ({ dir, look: VIVID_EXPLORE.asides[dir] }));
}

/** The body's lean in toward the Check button, 0 to 1, `ms` after it was pressed: eased in over leanInMs, held, and gone after leanInMaxMs. */
export function leanInAt(ms: number): number {
  if (ms < 0 || ms >= VIVID_EXPLORE.leanInMaxMs) return 0;
  const t = Math.min(1, ms / VIVID_EXPLORE.leanInMs);
  return 1 - (1 - t) * (1 - t);
}

/* -------------------------------------------------------------------- gaze -- */

/**
 * Where the eyes point to look at something `dx`, `dy` screen pixels away from
 * the berry's centre (down is positive), in the units the stylesheet reads: a
 * full look is length 1 in whatever direction, so a corner gets the same
 * travel as a side (round 5 shrank corners). A look down is shortened by
 * VIVID_GAZE.downScale. null when the thing is right on top of the berry.
 */
export function gazeToward(dx: number, dy: number): { readonly x: number; readonly y: number } | null {
  const length = Math.hypot(dx, dy);
  if (length < 1) return null;
  const ux = dx / length;
  const uy = dy / length;
  return { x: ux, y: uy > 0 ? uy * VIVID_GAZE.downScale : uy };
}

/** Which way a look goes, by its larger part: left, right, up or down. */
export type GazeDirection = "left" | "right" | "up" | "down";

export function directionOf(look: { readonly x: number; readonly y: number }): GazeDirection {
  if (Math.abs(look.x) >= Math.abs(look.y)) return look.x < 0 ? "left" : "right";
  return look.y < 0 ? "up" : "down";
}

/**
 * Which of eight ways a look goes: the four sides and the four corners, each
 * a 45 degree slice. The explorer remembers these so it keeps finding a new
 * way to look (round 7; with only four, the order of looks was forced).
 */
export type GazeOctant = GazeDirection | "up-left" | "up-right" | "down-left" | "down-right";

export const GAZE_OCTANTS: readonly GazeOctant[] = Object.freeze(["right", "down-right", "down", "down-left", "left", "up-left", "up", "up-right"]);

export function octantOf(look: { readonly x: number; readonly y: number }): GazeOctant {
  // A look down is drawn shorter (VIVID_GAZE.downScale); undo that so the slices are even.
  const y = look.y > 0 ? look.y / VIVID_GAZE.downScale : look.y;
  const slice = Math.round(Math.atan2(y, look.x) / (Math.PI / 4));
  return GAZE_OCTANTS[((slice % 8) + 8) % 8] ?? "right";
}

/**
 * How far the body has followed the eyes, `ms` after the eyes moved from a
 * look of `from` to a look of `to` (both -1 to 1). It waits
 * `followDelayMs`, then over `followMs` runs a third past `to` and settles
 * back onto it.
 */
export function gazeFollowAt(from: number, to: number, ms: number): number {
  const t = Math.max(0, Math.min(1, (ms - VIVID_GAZE.followDelayMs) / VIVID_GAZE.followMs));
  const { followOvershoot: over, followPeakAt: peak } = VIVID_GAZE;
  let k: number;
  if (t < peak) {
    // Out to the overshoot, quick at first and slowing into its top.
    const u = t / peak;
    k = over * (1 - (1 - u) * (1 - u));
  } else {
    // Back from the overshoot to rest on the target, soft at both ends.
    const u = (t - peak) / (1 - peak);
    k = over + (1 - over) * (u * u * (3 - 2 * u));
  }
  return from + (to - from) * k;
}

/**
 * How far the face layer and the eyes slide at a full look, in the drawing's
 * units, sideways and up or down alike. The same at every size since round 6:
 * 6.5 units is 14 percent of the body, 3.7 px at 36 px and 16 px at 160.
 */
export function gazeUnitsAt(_sizePx: number): { readonly face: number; readonly pupil: number } {
  return { face: VIVID_GAZE.faceUnits, pupil: VIVID_GAZE.pupilUnits };
}

/**
 * The body's follow for a look of `x`, `y` (-1 to 1 each) on a berry of
 * `sizePx`: a lean in degrees toward the side, a sideways shift and a rise or
 * sink, both in screen px.
 */
export function gazeBody(x: number, sizePx: number, y = 0): { readonly leanDeg: number; readonly xPx: number; readonly yPx: number } {
  const shift = Math.min(VIVID_GAZE.shiftCapPx, Math.max(VIVID_GAZE.shiftBw * bodyPxFor(sizePx), VIVID_GAZE.shiftFloorPx));
  return { leanDeg: x * VIVID_GAZE.leanDeg, xPx: x * shift, yPx: y * VIVID_GAZE.liftPx };
}

/** The times at which a reaction's eyes or status change, in order. The reduced motion clock only wakes on these. */
export function swapTimes(name: VividReaction): readonly number[] {
  const spec = VIVID[name];
  const times = new Set<number>();
  for (const [at] of spec.eyes) times.add(at);
  for (const [at] of spec.status) times.add(at);
  // The frame a fading colour is finally gone, so the still clock can take its name away.
  spec.status.forEach(([at, status], i) => {
    if (!coloured(status) && coloured(spec.status[i - 1]?.[1])) times.add(at + VIVID_COLOUR.outMs);
  });
  times.add(spec.durationMs);
  return [...times].sort((a, b) => a - b);
}

/* ------------------------------------------------------- events to reactions -- */

/** The real things that happen to Bloom. Each one fires on the frame the event happens. */
export type BloomEvent =
  | "arrive"
  | "firstOpenToday"
  | "idleOnQuestion"
  | "answerRight"
  | "answerWrong"
  | "hintUsed"
  | "lessonComplete"
  | "poke"
  | "longIdle"
  | "leave"
  | "screenOpen";

/** A streak this long turns the hop into the spin with stars. */
export const SPIN_STREAK = 3;

export interface EventContext {
  /** Right answers in a row, this one included. */
  readonly correctRun?: number;
  /** Which quick tap this is: 1, 2 or 3. */
  readonly pokeCount?: number;
}

/** The one mapping from an event to the reaction it plays. */
export function vividForEvent(event: BloomEvent, context: EventContext = {}): VividReaction {
  switch (event) {
    case "arrive":
      return "arrive";
    case "firstOpenToday":
      return "wave";
    case "idleOnQuestion":
      return "think";
    case "answerRight":
      return (context.correctRun ?? 1) >= SPIN_STREAK ? "spin" : "hop";
    case "answerWrong":
      return "flinch";
    case "hintUsed":
      return "hint";
    case "lessonComplete":
      return "triumph";
    case "poke": {
      const count = context.pokeCount ?? 1;
      return count >= 3 ? "dizzy" : count === 2 ? "poke2" : "poke";
    }
    case "longIdle":
      return "rest";
    case "leave":
      return "leave";
    case "screenOpen":
      return "hello";
  }
}

/**
 * The reaction for a graded answer, in the vocabulary berryReaction.ts already
 * uses. A near miss returns null: the lean-in it already has is the right
 * response and a hop would be a lie. A second miss on the same item is the
 * hint offer.
 */
export function vividForOutcome(
  outcome: "correct" | "wrong" | "nearMiss" | "wrongAgain",
  run: { readonly correctRun: number; readonly missRun: number },
): VividReaction | null {
  switch (outcome) {
    case "correct":
      return vividForEvent("answerRight", { correctRun: run.correctRun });
    case "wrong":
      return vividForEvent("answerWrong");
    case "wrongAgain":
      // Three misses in a row is the toasted beat, which flinches like any miss.
      return run.missRun >= 3 ? vividForEvent("answerWrong") : vividForEvent("hintUsed");
    case "nearMiss":
      return null;
  }
}

/**
 * Screens all over the app already ask the berry for a behaviour by name
 * ("bounce", "celebrate", "wave"). This is how those existing requests reach
 * the new reactions without each screen being rewritten. null means the
 * behaviour keeps its old pose track.
 */
export function vividForBehaviour(behaviour: string, mood: string | undefined): VividReaction | null {
  switch (behaviour) {
    case "bounce":
      return "hop";
    case "celebrate":
      return "triumph";
    case "wave":
      return "wave";
    case "peek":
      return "arrive";
    case "sigh":
      return "rest";
    case "squash":
      // A squash asked for with a sad face is a wrong answer. With any other
      // face it is the dip before a hop, which keeps its old track.
      return mood === "sad" ? "flinch" : null;
    default:
      return null;
  }
}

/** The status a mood carries on its own, with no reaction playing. Thinking is the only one. */
export function statusForMood(mood: string): VividStatus {
  return mood === "thinking" ? "think" : "none";
}

/* -------------------------------------------------------------------- poke -- */

export const POKE = Object.freeze({
  /** Taps closer together than this count as one run. The reel's hits are 0.6 s apart. */
  runGapMs: 1000,
  /** The tap that tips it over. */
  dizzyAt: 3,
  /** While dizzy, taps do nothing: it needs a second. */
  cooldownMs: VIVID.dizzy.durationMs,
});

export interface PokeState {
  /** How many quick taps in the current run. */
  readonly count: number;
  /** When the last tap landed, ms on any steady clock. */
  readonly lastAt: number;
  /** Taps are ignored until this time. */
  readonly lockedUntil: number;
}

export const POKE_START: PokeState = Object.freeze({ count: 0, lastAt: -Infinity, lockedUntil: -Infinity });

/** One tap. Returns the reaction to play (null while dizzy) and the state to keep for the next tap. */
export function pokeStep(state: PokeState, nowMs: number): { readonly reaction: VividReaction | null; readonly state: PokeState } {
  if (nowMs < state.lockedUntil) return { reaction: null, state };
  const count = nowMs - state.lastAt <= POKE.runGapMs ? state.count + 1 : 1;
  const reaction = vividForEvent("poke", { pokeCount: count });
  if (count >= POKE.dizzyAt) {
    return { reaction, state: { count: 0, lastAt: -Infinity, lockedUntil: nowMs + POKE.cooldownMs } };
  }
  return { reaction, state: { count, lastAt: nowMs, lockedUntil: state.lockedUntil } };
}

/* ---------------------------------------------------------- first open today -- */

/** The local calendar day of a time, as a string that sorts and compares. */
export function dayKey(nowMs: number): string {
  const d = new Date(nowMs);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** True when Bloom has not greeted the student yet today. `lastGreeted` is the stored day key, or null. */
export function isFirstOpenToday(lastGreeted: string | null, nowMs: number): boolean {
  return lastGreeted !== dayKey(nowMs);
}

/** Where the last greeting day is remembered, in this browser. */
export const GREETED_STORAGE_KEY = "bloom.greeted.day";

/* ------------------------------------------------------------- contact sheet -- */

/** The frame times a contact sheet shows for a reaction: every 33 ms from 0 to just past the end. */
export function sheetTimes(name: VividReaction, tailFrames = 2): readonly number[] {
  const spec = VIVID[name];
  // A held pose (thinking, resting) shows one whole breath after it settles.
  const end = spec.holdEnd && spec.breath !== undefined ? Math.max(spec.durationMs, spec.breath.fromMs + spec.breath.periodMs) : spec.durationMs;
  const frames = Math.ceil(end / FRAME_MS) + tailFrames;
  return Array.from({ length: frames + 1 }, (_, i) => Math.round(i * FRAME_MS));
}
