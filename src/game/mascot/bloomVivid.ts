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
 *            the face, the crown and the colour wash turn. Under 64 px only
 *            a reaction marked `smallSpin` turns (lesson complete).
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
  /** Open ovals looking down, the honest beat after a wrong answer. The mouth is flat. */
  | "down"
  /**
   * The wrong-answer face (round 9): open ovals looking down, short brows
   * with their inner ends raised, and a mouth that turns down a little.
   * Round 8 only lowered the eyes over a small smile, and the critic could
   * not tell a miss from a glance at the floor.
   */
  | "sad"
  /**
   * Half-closed open eyes over a flat mouth (round 9): the beat between the
   * cross face and the ordinary one, a breath out. Round 8 cut from angry
   * straight to a smile in one frame (critic).
   */
  | "lidded"
  /**
   * Two crosses. Rounds 4 to 8 drew them for dizzy on a berry under 64 px;
   * round 9 draws a spiral at every size (the critic saw two different
   * glyphs for one reaction), so nothing asks for this now. Kept so the
   * classic face's drawing and the stylesheet's rule still have a name.
   */
  | "cross"
  /**
   * No face at all: the berry has turned its back for the middle of a full
   * turn. Round 4's face broke into scattered arcs at 37 degrees a frame
   * (critic). Only a large berry that is really turning hides its face; on a
   * small berry and under reduced motion the face before it stays.
   */
  | "away";

export const VIVID_EYES: readonly VividEyes[] = Object.freeze(["open", "arch", "shut", "squeeze", "grumpy", "spiral", "down", "sad", "lidded", "cross", "away"]);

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
 * Round 8: the critic measured that as 0.57, the reel's own pill made bigger,
 * not a wider one. `xlarge` is now 9.6 wide by 14.8 tall (0.65), the two
 * centres 17.6 apart so most of an eye's width still sits between them. The
 * happy arches and the content arcs are drawn narrower than before, so there
 * is clear space between the two of them at every size and through a turn.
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
    xlarge: { eyeW: 9.6, eyeH: 14.8, spacing: 17.6, eyeY: 33 },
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
  /**
   * The happy arches and the content arcs: half their width, as a share of
   * the eye's own width plus a little. Round 7's were wide enough that the
   * two nearly touched (1.2 units apart), and at 110 px in a turn they ran
   * together into one squiggle (critic). Now there are about 4 clear units
   * between them.
   */
  arcHalf: { ofEye: 0.5, plus: 0.6 },
  /**
   * The dizzy spirals (round 9). One smooth spiral per eye, wound from its
   * centre outward: `turns` whole turns out to `radius` drawing units, drawn
   * with a line `stroke` thick. Round 8's was three half circles under a 2
   * unit line, so at 96 px the gaps closed and it read as a 9 and a 6, and
   * under 64 px it was swapped for crosses, a different glyph (critic).
   *
   * Now 2.5 turns out to 3.9 units: with the line that is 8.5 units across,
   * 18.5 percent of the body, and the gap between turns (0.81 units) is
   * wider than the line (0.75), so the turns stay apart at 96 px and up.
   * (The critic asked for 14 percent. Drawn at that size the line had to be
   * so thin that each eye was a grey dot at 110 px, so it is a little
   * bigger, the size round 8's was.)
   *
   * `small` is the same spiral for a berry under 64 px, where 2.5 turns
   * cannot fit: there one turn is under a screen pixel. It keeps the centre,
   * the direction and the turning speed, with 1.5 turns out to 4.3 units
   * under a 1.2 unit line: 1.6 px a turn on the 36 px berry.
   *
   * Both turn once every `turnMs`, in step with the body's sway (830 ms).
   *
   * Round 10. The critic measured those lines on screen: 0.75 units is 1.9 px
   * at 160 px but 0.42 px at 36 px, and the small cut's 1.2 units was still
   * only 0.68 px, so in the top bar the eyes were two grey smudges. The line
   * is now heavy enough to be at least 1.2 px wherever a berry is drawn: 2.2
   * units under 64 px (1.24 px at 36 px, 1.9 px on the lesson's 56 px berry)
   * and 1.4 units from 64 px up (3.5 px at 160 px). Both are one and a half
   * turns, so the heavier line does not fill the gaps in: the space between
   * turns is 1.8 units on the small cut (1 px at 36 px) and 1.3 on the full
   * one, about as wide as the line itself.
   *
   * Round 11. At 36 px the small cut still read as letters, "6 G" (critic):
   * a spiral three pixels across is at the mercy of which pixels it lands on,
   * and the two came out different. Under 64 px the dizzy eye is now one clean
   * glyph that cannot do that: a ring (`ring` units to the middle of its
   * line) round a dot (`dot` units across its radius), the same on both eyes
   * from any angle. From 64 px up the two spirals are mirror images of each
   * other, and turn opposite ways, so the pair is always symmetrical.
   */
  spiral: { turns: 1.5, radius: 4.1, stroke: 1.4, turnMs: 830, small: { ring: 4.2, dot: 1.2, stroke: 2.2 } },
  /**
   * The open eye's own look (round 11, the owner: "add like a little
   * reflection in his eyes", "maybe give it like a brown/orange gradient",
   * so it matches the berry already on the site, whose eyes are ovals with a
   * white highlight). A first try drew a brown and orange iris with a pupil
   * over it, and he said the colour filled where white should be and looked
   * wrong. So the eye stays one solid pill, with no white of the eye and no
   * ring round it, and has two things inside it:
   *
   *   glow   the pill is nearly black from the top to `glowFrom` of the way
   *          down, then eases through a warm brown to a thin amber line along
   *          its bottom edge, like light bouncing up into the eye. Most of
   *          the eye stays dark; the warm part is the lower third. `stops`
   *          are how far down the eye each colour sits, 0 to 1.
   *   glint  one crisp white dot in the upper left, toward the light, never
   *          in the middle (a centred glint looks blank): `glintR` of the
   *          eye's width in radius, `glintLeft` of the width and `glintUp` of
   *          the height from the eye's middle. And a second, tiny one lower
   *          right at a third of the size (`glint2Right`, `glint2Down`).
   *          Both belong to the light and not to the pupil: when Bloom looks
   *          at something the pill slides a little inside the face and the
   *          glints do not slide with it. They squash with a blink.
   *
   * Under `plainBelowPx` the glow is dropped, since a third of a 5 px eye is
   * a brown smear: there the eye is the dark pill and the one glint, which is
   * 1.8 px across on the 36 px berry.
   */
  eye: {
    dark: "#0b0b14",
    // The owner, on seeing it: the glow "a bit lighter". So a brighter amber at the foot, still only the lower third.
    stops: [[0, "#0b0907"], [0.64, "#120b08"], [0.8, "#6e3610"], [0.91, "#d9801f"], [1, "#ffc24d"]] as readonly (readonly [number, string])[],
    glowFrom: 0.64,
    glint: "#ffffff",
    glintR: 0.17,
    glintLeft: 0.19,
    glintUp: 0.28,
    glint2R: 0.057,
    glint2Right: 0.2,
    glint2Down: 0.13,
    glint2Opacity: 0.85,
    plainBelowPx: 48,
  },
  /**
   * The brows of the wrong-answer face: how far each reaches either side of
   * its eye's centre, how far above the eye's top it sits, how much higher
   * its inner end is than its outer end, and its line. Drawing units.
   */
  brow: { half: 3.5, above: 2.6, rise: 2.4, stroke: 1.7 },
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
 * One dizzy spiral as a drawn path, centred on `cx`, `cy`: a smooth line
 * wound outward from the centre, `turns` whole turns out to `radius`. It is
 * a run of short straight pieces (24 to a turn), close enough together to
 * look curved at any size a berry is drawn. `mirror` winds it the other way
 * round (its mirror image, left to right), for the second eye.
 */
export function spiralPath(cx: number, cy: number, turns: number, radius: number, mirror = false): string {
  const pieces = Math.round(turns * 24);
  let d = "";
  for (let i = 0; i <= pieces; i++) {
    const along = i / pieces;
    const angle = along * turns * Math.PI * 2;
    const r = radius * along;
    d += `${i === 0 ? "M" : " L"}${(cx + (mirror ? -r : r) * Math.cos(angle)).toFixed(2)} ${(cy + r * Math.sin(angle)).toFixed(2)}`;
  }
  return d;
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
  /**
   * Length and thickness, in drawing units. Round 11: 19 long and 6.2 thick
   * (0.41 and 0.135 of the 46 unit body; it was 14 and 7.4), longer and
   * slimmer so there is enough arm for a bend to show. A capsule twice as
   * long as it is thick can only tilt; this one is three times as long.
   */
  length: 19,
  thick: 6.2,
  /**
   * The bend (round 11, the owner: "the arm needs work, it should be a
   * wavier motion"). The arm was one rigid capsule turning about its
   * shoulder. Now it is three pieces end to end, drawn as one smooth curve,
   * and each piece follows the one before it a moment later and swings a
   * little wider: the shoulder leads, the middle is `midLagMs` behind and
   * swings `midGain` times as far, and the tip is `tipLagMs` behind and
   * swings `tipGain` times as far (all about the middle of the swing). So
   * the stroke travels down the arm like a wave, the hand is still coming up
   * as the shoulder starts back down, and when the swing stops the tip runs
   * on and settles after it. At the 0.42 s swing the tip is 100 degrees of
   * the swing behind the shoulder.
   */
  midLagMs: 58,
  midGain: 1.4,
  tipLagMs: 116,
  tipGain: 2.1,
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
  /**
   * A face change that goes with a colour leaving lands this long after the
   * colour starts to go. Rounds 3 to 9 used the middle of the fade (90 ms),
   * and the critic kept catching the ordinary face back on a body that was
   * still tinted (poke at a tint of 0.36, anger at 0.49, the miss's brows at
   * 0.36). Round 10: the face waits for the whole fade, so the reaction's
   * eyes are up until the tint is gone.
   */
  faceLagMs: 180,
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
  /**
   * Round 8: the body also bumps upward as the badge lands, two frames up and
   * three back down, in body heights. The squash alone was hidden whenever
   * the body was already changing size (the hint swells as its badge lands),
   * and the critic saw no bump at all; the reel lifts two frames.
   */
  lift: [[0, 0], [67, 0.07, "out"], [167, 0, "in"]] as readonly VividKey[],
  /** On a small berry the bump is at least this many screen pixels. */
  liftFloorPx: 2,
  /** The badges that bump the body: the ones that land while it stands still. */
  liftFor: ["think", "hint"] as readonly VividStatus[],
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
  /** The sway: this many degrees each way, once every swayPeriodMs. Round 11: 0.6, was 1.2, so a held pose with its one settle never tilts past 2 degrees. */
  swayDeg: 0.6,
  swayPeriodMs: 2200,
  /** The breath fades in over this long after the body settles, and out over this long before the reaction ends. Round 11: 320, was 220, so the fade itself is never a pop on a small berry. */
  rampMs: 320,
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
 *   ponder  the thinking look: the eyes jump up and to one side, rest there,
 *           jump up and to the other side, rest, and so on. `units` aside
 *           and `up` upward, each jump over `moveMs`. Unlike `look` it is a
 *           quick eye movement and a hold, the way a person looks away to
 *           think, and the eyes stay up between the two sides.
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
  | { readonly kind: "jiggle"; readonly atMs: number; readonly periodMs: number; readonly cycles: number; readonly amp: number; readonly units: number }
  | { readonly kind: "ponder"; readonly atMs: number; readonly periodMs: number; readonly cycles: number; readonly units: number; readonly up: number; readonly moveMs: number };

/** The sizes of the hold beats. Which reaction gets which, and when, is in each reaction below. */
export const VIVID_HOLD_BEAT = Object.freeze({
  /**
   * The one settle after a landing (round 11): 2 degrees one way, a third of
   * that back, and still, in a third of a second. The hop, the hint and
   * lesson complete used to wiggle 3 to 4 degrees for up to 0.6 s after they
   * had landed, with nothing driving it (critic: the hop to 1128 ms, lesson
   * complete past 1.7 s, the hint to 1.4 s).
   */
  settle: { deg: 2, periodMs: 330, cycles: 1 },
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
   * Round 8: thinking looks up and aside from its fourth frame, not after a
   * second at dead centre (critic). 4.5 units aside and 3.5 up, each side
   * held about 1.4 s, each jump 100 ms.
   */
  ponder: { units: 4.5, up: 3.5, periodMs: 2900, moveMs: 100 },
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
   * the body jiggles 5 percent of its size, dying away over four wobbles of
   * 130 ms (round 9: the face is held to 900 ms again, so the jiggle runs to
   * just before the eyes open), and the squeezed eyes tremble 1.6 units.
   * Round 10: no reaction uses it. The critic read it as a buzz under the
   * held face (about 7 Hz for half a second); the reel's poke hits once and
   * holds still. The beat itself is kept for the next thing that needs it.
   */
  jiggle: { amp: 0.05, periodMs: 130, cycles: 4, units: 1.6 },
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
  | "hello"
  | "nod";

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
  /**
   * True when the lean turns the body about its own middle instead of its
   * feet, so it twists on the spot. A lean about the feet swings the middle
   * of the body sideways; at 25 degrees that slid the 36 px berry off its
   * spot and back, which read as a jolt and not a turn (critic, round 7).
   */
  readonly leanAboutMiddle?: boolean;
  /**
   * True when the body stands upright through the reaction (round 9): the
   * lean it had from following the eyes is dropped on the first frame, so
   * the only tilt on screen is the reaction's own. The poke uses
   * it: the critic measured 11 degrees of tilt on a hit that should be a
   * squash and nothing else, and 4 of those were the lean it already had.
   */
  readonly upright?: boolean;
  /**
   * True when the full turn is drawn on a berry under 64 px too (round 10).
   * Lesson complete uses it: the lesson's own berry is 56 px, so with no turn
   * under 64 px the student never saw the spin at all, only a hop (critic).
   * Only the face and crown turn, so it costs the same at any size. The
   * streak spin still plays the twist there instead.
   */
  readonly smallSpin?: boolean;
  /**
   * From this time on the body shrinks about its own middle, not its feet
   * (round 11). Leaving uses it. The berry is drawn about its feet, so a body
   * that shrinks also sinks toward them: half a body by the time it is gone.
   * That was undoing most of the rise on a small berry, and at the very end
   * of a large one's flight the middle was coming back down. With this the
   * height in the table is where the middle of the body is, at every size.
   */
  readonly shrinkAboutMiddleFromMs?: number;
  /** On a berry under 64 px, the biggest lean of the sway, degrees. Dizzy's 6 degrees is about a pixel at 36 px. */
  readonly smallSwayDeg?: number;
  /**
   * Ordinary blinks the reaction asks for at these times, on top of the
   * berry's own blink clock: thinking blinks soon after it settles (round 5
   * went 1.67 s without one, critic). A face change is never hidden behind
   * a blink (round 8): it is one cut, on one frame.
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
 * The dizzy wobble: a full sway every 0.83 s (about 1.2 a second, the reel's
 * rate), from frame 3, over by 2.5 s.
 *
 * Round 11: small and long. It was 6 degrees of body with the face tipping
 * 1.3 times further on top, so the eyes swung 12.6 degrees each way (15.6 on
 * a small berry) and died away; the reel's is about 5 degrees and hardly
 * fades (critic). Now the body leans 2.2 degrees and the face 2.9 more: 5
 * degrees at the eyes, at every size, losing only a third by the end.
 */
const DIZZY_SWAY = decayingSway(f(3), 2500, 2.2, 830, 4200);
/** How much further the face and crown tip than the body in the wobble, and how far the outline leans, per degree of sway. */
const DIZZY_TILT_PER_DEGREE = 1.3;
const DIZZY_SKEW_PER_DEGREE = 0.8;
/** A copy of a sway's keys with every value multiplied, for the parts that move with it. */
const scaledKeys = (keys: readonly VividKey[], k: number): VividKey[] =>
  keys.map(([at, value, ease]): VividKey => (ease === undefined ? [at, Number((value * k).toFixed(3))] : [at, Number((value * k).toFixed(3)), ease]));
/** How far the round body rolls sideways per degree of lean, in body widths (half a width times the angle in radians). */
const DIZZY_ROLL_PER_DEGREE = 0.009;

/** When dizzy is over: the daze to 2500 ms, the colour's fade, then the recovery smile held 450 ms. */
const DIZZY_END_MS = 2500 + VIVID_COLOUR.faceLagMs + 450;

/** The poke's body, shared by the first poke, the second, and the hit that starts dizzy. */
const POKE_BODY = {
  // Frame 1 and 2 squash (12 percent wide, 14 percent short), frame 3 and
  // 4 recover, then a bounce that dies away while the body slides back to
  // centre: 6 percent tall, 2 percent short, rest. Round 1 held one rebound
  // pose for five frames, which read as a pause.
  // Round 8: the squash is the reel's size (about 85 percent of its height;
  // ours was 81), and the body recoiled 7 degrees.
  // Round 9: the reel's poke never tilts, and the critic measured ours at 11
  // degrees. It is a squash now: 2 degrees away on the squash frame, 1 back
  // past upright, and still.
  // Round 10: one hard hit, then still. The critic measured the squash at
  // 1.12 by 0.86 against the reel's 1.2 by 0.75 or so, and then a second
  // wobble that buzzed under the held face for half a second. Now the squash
  // is 1.2 wide and 0.78 tall on frames 1 and 2, it comes back through one
  // small stretch, and it is home and still by frame 7.
  sx: [[0, 1], [f(1), 1.2], [f(2), 1.19, "linear"], [f(3), 1.07], [f(4), 0.98, "inOut"], [f(7), 1, "inOut"]],
  sy: [[0, 1], [f(1), 0.78], [f(2), 0.79, "linear"], [f(3), 0.94], [f(4), 1.03, "inOut"], [f(7), 1, "inOut"]],
  x: [[0, 0], [f(2), -0.08], [f(3), -0.07, "linear"], [f(7), 0, "inOut"]],
  lean: [[0, 0], [f(1), -1.5], [f(2), -2], [f(7), 0, "inOut"]],
} as const satisfies Partial<Record<VividChannel, readonly VividKey[]>>;

/**
 * The second poke's body: everything the first does, harder, so the student
 * sees it getting cross (round 3 copied the first poke's numbers, critic).
 * A knock of 0.13 of a width (15 px on a 160 px berry), then a shudder: the
 * body shakes back and forth three times, each smaller, while it slides
 * home, and the lean shakes with it.
 *
 * Round 8: round 7 squashed it 25 percent, which with the widening read as
 * melting (the critic measured the body at about 55 percent of its shape).
 * Now it goes to 82 percent of its height and 13 percent wider: still harder
 * than the first poke's 86, and inside the reel's 80 to 85. The anger comes
 * from the knock, the shudder, the recoil lean of 9 degrees and the mark.
 */
const POKE2_BODY = {
  // Round 10: the first poke now squashes to 0.78 (the critic's measure of the reel's hit), so the
  // second goes to 0.75 and 1.22 wide to stay the harder of the two, for two frames and no longer.
  sx: [[0, 1], [f(1), 1.2], [f(2), 1.22, "linear"], [f(3), 1.08], [f(4), 0.99], [f(5), 0.96], [f(7), 1.015, "inOut"], [f(10), 1, "inOut"]],
  sy: [[0, 1], [f(1), 0.78], [f(2), 0.75, "linear"], [f(3), 0.92], [f(4), 1.04], [f(5), 1.06], [f(7), 0.985, "inOut"], [f(10), 1, "inOut"]],
  // Round 10: one recoil and one way home. The shudder (back and forth three
  // times while it slid home) measured as a 4.6 px jerk backwards inside 42
  // ms on a 160 px berry, a zig-zag and not anger (critic). Now it is knocked
  // 0.13 of a width, hangs there a frame, and comes home in one soft move
  // that runs a hair past and settles; the lean does the same.
  x: [[0, 0], [f(2), -0.13], [f(3), -0.125, "linear"], [f(9), 0.008, "inOut"], [f(12), 0, "inOut"]],
  lean: [[0, 0], [f(1), -6], [f(2), -9], [f(3), -8.5, "linear"], [f(8), 1.2, "inOut"], [f(12), 0, "inOut"]],
} as const satisfies Partial<Record<VividChannel, readonly VividKey[]>>;

/**
 * The standard held-pose breath (VIVID_HOLD), from when the body settles until
 * the reaction ends (or for ever, with no end).
 */
function held(fromMs: number, untilMs?: number): NonNullable<VividSpec["breath"]> {
  const { depth, swayDeg, swayPeriodMs, periodMs } = VIVID_HOLD;
  // Round 11: always the same slow breath. A short hold used to take one quicker breath that
  // fitted it, and on a 36 px berry that changed its height by half a percent a frame: a pop.
  // A hold shorter than a breath now takes the part of one it has time for, and eases out.
  return untilMs === undefined ? { fromMs, periodMs, depth, swayDeg, swayPeriodMs } : { fromMs, untilMs, periodMs, depth, swayDeg, swayPeriodMs };
}

/** The beats, each built from its row in VIVID_HOLD_BEAT, starting at `atMs`. */
const settleFrom = (atMs: number): HoldBeat => ({ kind: "wobble", atMs, ...VIVID_HOLD_BEAT.settle });
const pulseFrom = (atMs: number): HoldBeat => ({ kind: "pulse", atMs, ...VIVID_HOLD_BEAT.pulse });
const ponderFrom = (atMs: number): HoldBeat => ({ kind: "ponder", atMs, cycles: Infinity, ...VIVID_HOLD_BEAT.ponder });
/** One drift aside and back in a held face, starting at `atMs` (VIVID_HOLD_BEAT.glance). */
const glanceFrom = (atMs: number, periodMs: number = VIVID_HOLD_BEAT.glance.periodMs): HoldBeat => ({ kind: "look", atMs, cycles: 1, ...VIVID_HOLD_BEAT.glance, periodMs });
const nodFrom = (atMs: number, periodMs: number, cycles: number): HoldBeat => ({ kind: "nod", atMs, periodMs, cycles, ...VIVID_HOLD_BEAT.nod });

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
/**
 * Round 9. Each reversal was 50 degrees in three frames, and at 30 frames a
 * second it strobed (critic: 47 degrees inside two frames). Now the body
 * goes out 20 degrees over four frames, swings across to 20 the other way
 * over six, back to 12 over six, and upright over four: the fastest frame
 * of any swing is about 10 degrees, and the dance dies away instead of
 * stopping.
 */
const TWIST_SWING_DEG = 20;
const TWIST_BACK_DEG = 12;
/** One swing from side to side: six frames. */
const TWIST_HALF_SWING_MS = 200;
/** When the first swing reaches its side: four frames. */
const TWIST_FIRST_MS = f(4);
/** When the swings are over and the body is upright again. */
const TWIST_SWUNG_MS = TWIST_FIRST_MS * 2 + TWIST_HALF_SWING_MS * 2;
/** How long the whole twist lasts, the smile and the tick's pulse included. */
const TWIST_END_MS = 1400;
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
const SPIN_OVERSHOOT_DEG = 6;
const SPIN_WOUND_MS = f(3);
const SPIN_STEADY_MS = 440;
/** When the face is within a frame of upright again and the smile lands. */
const SPIN_UPRIGHT_MS = SPIN_WOUND_MS + 70 + SPIN_STEADY_MS;
const SPIN_SETTLED_MS = SPIN_WOUND_MS + 130 + SPIN_STEADY_MS + f(3);
/**
 * Round 11: it is down and home as the turn settles, with no landing squash.
 * It used to hang until 940 ms and then squash, 170 ms after the turn had
 * finished: live that landed at 1130 to 1213 ms and read as a second,
 * unprompted move (critic).
 */
const SPIN_TOUCH_MS = SPIN_SETTLED_MS + f(1);
const SPIN_HOME_MS = SPIN_TOUCH_MS;
const SPIN_END_MS = 1410;

/**
 * The wrong answer's clock (round 9): when the sad face goes up (frame 4),
 * when the eyes start to lift and the brows go (690 ms, half way through the
 * colour's fade, like every face that changes as a colour leaves), when the
 * eyes are up and the small smile is back (790 ms), and when it is over.
 */
/** Round 10: the brows are up on the frame of the impact (frame 1). At frame 4 they came 100 ms after the hit, and live, behind a busy frame, 230 ms after it (critic). */
const FLINCH_SAD_MS = f(1);
const FLINCH_LIFT_MS = 600 + VIVID_COLOUR.faceLagMs;
const FLINCH_UP_MS = FLINCH_LIFT_MS + 100;
const FLINCH_END_MS = 1000;

/**
 * The poke's clock (round 8). The face lands on the frame the squash does
 * (frame 1), not the frame before it: round 7 showed the squeezed eyes on a
 * round body for a frame, and the critic read two events. The squeeze is up
 * for half a second (round 7 held it 1.13 s, a wince that outstayed the
 * hit), then the eyes open in one frame while the colour is still fading.
 */
const POKE_FACE_ON_MS = f(1);
/**
 * Round 9: the squeeze and its glow are held to 900 ms. At half a second the
 * critic called it a flicker beside the reel's poke, which holds its wince
 * 0.6 s or more. The colour is at full strength until 900 ms, the eyes open
 * at 990, half way through the colour's fade.
 */
const POKE_FACE_OFF_MS = 820 + VIVID_COLOUR.faceLagMs;
/** The colour starts to leave a little before the face does, and the poke is over when it has gone. */
const POKE_COLOUR_OFF_MS = POKE_FACE_OFF_MS - VIVID_COLOUR.faceLagMs;
/**
 * Round 11: the eyes open and the mouth eases back to its small smile over
 * five frames before the face is handed back, so the wince does not end on a
 * mouth that jumps.
 */
const POKE_OPEN_MS = f(5);
const POKE_END_MS = POKE_FACE_OFF_MS + POKE_OPEN_MS;
/** The second poke holds its cross face longer: anger is a mood to read, not a wince. Round 10: until its colour has gone (933 ms). */
const POKE2_FACE_OFF_MS = POKE_FACE_ON_MS + 900;
const POKE2_COLOUR_OFF_MS = POKE2_FACE_OFF_MS - VIVID_COLOUR.faceLagMs;
/**
 * Round 9 calmed the cross face down through five frames of half-closed eyes
 * over a flat mouth. Round 11: that deadpan beat was the worst frame set in
 * the round (critic). The eyes now go straight back to open when the colour
 * has gone, and only the mouth takes its time: it eases from the frown to the
 * small smile over these frames, so nothing snaps.
 */
const POKE2_CALM_MS = f(6);
const POKE2_END_MS = POKE2_FACE_OFF_MS + POKE2_CALM_MS;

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
/**
 * The arm growing out more slowly, over five frames, for the hello (round
 * 10). The hello is the first thing a lesson's berry does after the loader's
 * berry lands on it, and the three-frame pop read as the arms appearing on
 * the landing frame (critic). A fifth, a half, most of the way, a little
 * over, full.
 */
function armGrow(atMs: number): VividKey[] {
  return [[0, 0], [atMs, 0, "step"], [atMs + f(1), 0.2, "linear"], [atMs + f(2), 0.5, "linear"], [atMs + f(3), 0.85, "linear"], [atMs + f(4), 1.06, "out"], [atMs + f(5), 1, "inOut"]];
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
  // Round 11: the follow-through takes six frames and starts and ends softly. It took three and
  // set off at full speed, which whipped the bending arm's tip 20 degrees in one frame.
  keys.push([end + f(6), WAVE_LEAF_HIGH + follow, "sine"], [end + f(8), WAVE_LEAF_HIGH + follow * 0.6, "inOut"]);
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

/**
 * The body's bob in the wave (round 9): a small dip with each stroke of the
 * arm down, and back up with each stroke up, in body heights. The body used
 * to slide and lean 20 px to the side with every stroke; the reel's stands
 * where it is while the arm waves (critic), so the life is up and down now.
 */
const WAVE_BOB = 0.025;
function waveBob(): VividKey[] {
  const keys: VividKey[] = [];
  for (let half = 1; half <= 5; half++) keys.push([WAVE_START_MS + WAVE_PERIOD_MS * half * 0.5, half % 2 === 1 ? -WAVE_BOB : 0, "sine"]);
  keys.push([WAVE_END_MS, 0, "sine"]);
  return keys;
}

/**
 * How long leaving says goodbye before the duck starts: the arm out and one
 * wave. Round 10: the duck starts as the wave's last stroke ends, and the arm
 * runs on and tucks away while the body is already going down. It used to
 * wait for the arm to finish first, and the body stood still for 150 ms
 * between the wave and the duck (critic: a static hold at 565 to 711 ms).
 */
const LEAVE_GOODBYE_MS = f(3) + WAVE_PERIOD_MS;
/** When the duck before leaving bottoms out, and the shrink starts. */
const LEAVE_DUCKED_MS = LEAVE_GOODBYE_MS + f(4);
/**
 * How long the shrink takes. Round 3 went from full size to 0.15 in two
 * frames, which read as a pop (critic); it is now about eight frames,
 * slow to start and quick to finish.
 */
const LEAVE_SHRINK_MS = 500;
/**
 * How far leaving travels up toward the top bar while it shrinks, in body
 * heights. Round 5's 0.22 still read as melting in place, and round 6's 0.7
 * in 260 ms still read as shrinking into the floor (critic). Round 7: it
 * flies a body and three quarters up and half a body across to the left,
 * toward the top bar's corner where the small berry lives, along an arc over
 * 560 ms (it swings a little right first, the way a thrown thing curves). On
 * a small berry, which is already in the top bar, the flight is 14 px.
 * Round 11: this is how far the middle of the body rises (it shrinks about
 * its middle now), so 1.3 here is about what 1.75 was when the shrink pulled
 * it back toward its feet.
 */
const LEAVE_RISE = 1.3;
const LEAVE_ACROSS = -0.5;
/**
 * Round 11: one direction until it is gone. Round 10 rose to the top of an
 * arc and then dived 0.63 of a body back down into a slot, rolling 13 degrees
 * (critic: the path reverses; the reel's keeps rising and shrinking into the
 * notch). Now it never comes down and never rolls: up the whole way, fast out
 * of the duck and slowing, sliding steadily to the left, and shrinking faster
 * and faster, so it is a speck at the very top and then nothing. It also no
 * longer dips as it ducks: the squash alone is the anticipation.
 *
 * `leaveKeys` draws those three curves as short straight pieces. `shape`
 * takes how far through the flight it is, 0 to 1, and gives how far through
 * its travel that channel is.
 */
const LEAVE_PIECES = 16;
function leaveKeys(fromValue: number, toValue: number, shape: (along: number) => number): VividKey[] {
  const keys: VividKey[] = [];
  const startMs = LEAVE_DUCKED_MS + f(2);
  const endMs = LEAVE_DUCKED_MS + LEAVE_SHRINK_MS;
  for (let i = 1; i <= LEAVE_PIECES; i++) {
    const along = i / LEAVE_PIECES;
    keys.push([Math.round(startMs + (endMs - startMs) * along), Number((fromValue + (toValue - fromValue) * shape(along)).toFixed(4)), "linear"]);
  }
  return keys;
}
/** Up: quick out of the duck and easing, but still climbing at two thirds of its average speed as it vanishes. */
const leaveUp = (along: number) => 0.35 * (1 - (1 - along) * (1 - along)) + 0.65 * along;
/** Across: slow to start, so the path curves. */
const leaveAcross = (along: number) => Math.pow(along, 1.4);
/** Smaller: hardly at first, then quickly, and easing into nothing so its last frame is a speck. */
const leaveShrink = (along: number) => 1 - Math.pow(1 - along * along, 1.5);
/** How far it has risen two frames out of the duck, when the long rise begins, in body heights. */
const LEAVE_LIFTOFF = 0.16;
/** The size it is drawn at on its last frame: too small to see, and not zero, so nothing divides by it. */
const LEAVE_GONE_SCALE = 0.01;
/** The hello: when its first stroke starts, how long a stroke takes, and when the leaf has gone away again. */
const HELLO_START_MS = f(5);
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
      // Round 10: it grows nearly round. It used to spread sideways first (0.85 wide by 0.49 tall
      // on frame 2), and live that was a pancake, 1.66 times as wide as tall (critic). Now it is
      // never more than 1.22 times as wide as it is tall on the way up.
      sx: [[0, 0.15], [f(2), 0.8, "linear"], [f(4), 1.04, "linear"], [f(6), 1.1, "out"], [f(12), 1, "sine"]],
      sy: [[0, 0.13], [f(2), 0.66, "linear"], [f(4), 0.9, "linear"], [f(6), 1.07, "out"], [f(12), 1, "sine"]],
      // Round 9: it is there on its first drawn frame. It used to fade up from nothing over two
      // frames, so the first frame was a speck at a quarter strength, and whenever the page was
      // busy right after the click (the screen drawing itself) that faint speck sat there, up to
      // a second in the critic's runs, and read as nothing having started. Now the first frame
      // drawn is a third of full size at three quarters strength, and it is solid a frame later.
      opacity: [[0, 0.7], [f(1), 1, "linear"]],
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
        [f(6), -0.13, "linear"], [f(7), -0.07, "linear"], [f(8), -0.03, "linear"], [f(9), 0], [WAVE_START_MS, 0, "linear"],
        // Round 9: a small bob with every stroke of the arm, where the body used to slide sideways.
        ...waveBob(),
        [WAVE_HOP_MS, 0, "linear"], [WAVE_HOP_MS + f(1), 0.03, "linear"], [WAVE_HOP_MS + f(4), 0.11, "out"], [WAVE_HOP_MS + f(5), 0.11, "linear"], [WAVE_HOP_MS + f(8), 0, "in"],
      ],
      // The eyes drop faster than the body, leave the face by frame 3, and come back in from below.
      // Round 9: they come back up with the body, a step on every frame it rises (frames 7 to 9),
      // and settle the frame after it is up. Round 8 kept them at the bottom while the body rose
      // and then jumped them up on one frame (critic).
      // Round 10: they go right off the face. At 0.6 of a body down their tops were still inside
      // the body's outline, and for six frames showed as two black bumps on its bottom edge, like
      // holes or feet (critic). Now they slide 0.76 down, past the edge of the face's own window
      // (which stops a little inside the body's outline, so nothing is ever cut at the silhouette),
      // and the arm does not show until they are gone.
      eyeY: [
        [0, 0], [f(1), 0.1, "in"], [f(2), 0.4, "linear"], [f(3), 0.76, "linear"], [f(6), 0.76, "linear"], [f(7), 0.5, "linear"], [f(8), 0.3, "linear"],
        [f(9), 0.13, "linear"], [f(10), -0.03, "linear"], [WAVE_END_MS, -0.03, "linear"], [WAVE_END_MS + f(2), 0],
      ],
      // They sit a tenth of a body toward the waving leaf: Bloom looks at its own hand.
      // Round 8: they are back in the middle by the time the smile lands, so both arches sit clear of the body's edge.
      // Round 9: they drift to the hand over four frames once they are back on the face, not in one hidden jump.
      eyeX: [[0, 0], [f(9), 0, "linear"], [f(13), 0.1, "sine"], [WAVE_END_MS - f(3), 0.1, "linear"], [WAVE_END_MS, 0, "inOut"]],
      // The arm: it springs out of the body's side over three frames at the
      // bottom of the duck (a stub, an elastic 1.08, full), while the face is
      // still hidden, as in the reel; it runs on past its last stroke and
      // tucks back in over two frames.
      hand: [...armOut(f(4)), [WAVE_SWUNG_MS + f(5), 1, "linear"], ...armIn(WAVE_SWUNG_MS + f(5)).slice(1)],
      // The swing: the reel's 35 to 15 degrees above level, 0.42 s a swing, five
      // half swings, then the follow-through up past the top.
      handDeg: armSwing(WAVE_START_MS, WAVE_PERIOD_MS, 5, 8),
      // Rounds 3 to 8 rocked the body with every stroke: a 5 degree lean, a
      // slide of 0.07 of a width and a 4 degree lean of the outline.
      // Round 9: the body stays where it is while the arm waves, as the reel's
      // does. It was sliding 0.07 of a width and leaning 5 degrees with every
      // stroke, 20 px of drift on a 160 px body (critic). Now a 1.5 degree
      // lean (about 2 px at its middle) and the small bob above.
      lean: waveRock(1.5, 1.2),
    },
    // Round 11: one closed-eye shape for the whole smile. It used to shut the eyes (arcs bowing
    // down) on the last stroke and swap to the happy arches 280 ms later: two different glyphs in
    // a row for one mood (critic). The happy arches land on the last stroke and stay to the end.
    eyes: [[0, "open"], [WAVE_START_MS + Math.round(WAVE_PERIOD_MS * 2.5) - f(2), "arch"], [WAVE_HOP_MS + f(13), null]],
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
    // Round 8: up and aside from the fourth frame, a quick look and a hold, then the other side.
    beats: [ponderFrom(f(4))],
    // One blink once it has settled. Round 11: only the one, and the berry leaves it out if its own
    // blink clock has blinked in the second and a half before (Berry.tsx). There were two of them on
    // top of the clock's, and at 36 px the critic caught two blinks 184 ms apart.
    blinks: [934],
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
    // One small settle, then a look round while the smile holds (round 5 froze 0.53 s, critic).
    // Round 11: the settle is 2 degrees once. It was a 4 degree wiggle that ran to 1128 ms (critic).
    beats: [settleFrom(HOP_DONE_MS), glanceFrom(HOP_DONE_MS + 40, 420)],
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
   *
   * Round 11. Four things the critic marked down. The landing squash is gone:
   * it came after the turn had settled and read as a second move, so the body
   * now floats down as the turn ends and is home a frame after it. The lean
   * into the turn is 12 degrees and the overshoot 6, so the face is never more
   * than 12 degrees past upright as it stops (it reached 23). The eyes are
   * open ovals while the face is well round and the happy arches only once it
   * is upright: arches turned sideways read as hooks. And the colour wash
   * turns with the face (the stylesheet turns it by the same angle).
   */
  spin: {
    trigger: "Right answer on a streak of 3 or more",
    bar: "17 Finished: sparkle and spin",
    durationMs: SPIN_END_MS,
    bodyDoneMs: SPIN_HOME_MS,
    holdEnd: false,
    badgeJolt: true,
    tracks: {
      // The wind-up slide to the left, then a sweep to the right through the turn, and home as it comes down.
      x: [[0, 0], [f(1), 0, "linear"], [f(6), -0.2], [620, 0.06, "inOut"], [SPIN_TOUCH_MS, 0, "inOut"]],
      // Up to its top by 500 ms, then down softly as the turn settles (round 11: no hang and no late landing).
      y: [[0, 0], [f(1), 0, "linear"], [f(6), 0.11], [500, 0.17, "inOut"], [SPIN_TOUCH_MS, 0, "inOut"]],
      // A small crouch under the wind-up and a frame of lift as it lets go.
      // Round 9: the body keeps its own shape through the turn; the reel's is rigid while it turns.
      // Round 11: and it has no landing squash. That squash came after the turn had already settled.
      sx: [[0, 1], [130, 1.05], [220, 0.98, "inOut"], [330, 1, "inOut"]],
      sy: [[0, 1], [130, 0.94], [220, 1.03, "inOut"], [330, 1, "inOut"]],
      // The whole body leans back with the wind-up, then 12 degrees into the turn, and is upright again as the turn ends.
      lean: [[0, 0], [f(1), 0, "linear"], [SPIN_WOUND_MS, -5, "out"], [330, 12, "inOut"], [540, 12, "linear"], [SPIN_UPRIGHT_MS + f(2), 0, "inOut"]],
      // The wind-up tilt (two frames, 14 degrees back), a short pick-up, a
      // steady turn, 6 degrees past upright, and back over three frames.
      spin: [
        [0, 0], [f(1), 0, "linear"], [SPIN_WOUND_MS, -SPIN_WINDUP_DEG, "out"], [SPIN_WOUND_MS + 70, 4, "in"],
        [SPIN_UPRIGHT_MS, 352, "linear"], [SPIN_WOUND_MS + 130 + SPIN_STEADY_MS, 360 + SPIN_OVERSHOOT_DEG, "out"], [SPIN_SETTLED_MS, 360, "inOut"],
      ],
    },
    // Round 11: open eyes through the turn, the smile when it comes upright. The happy arches
    // turned with the face, and sideways and upside down they read as hooks and squiggles, not
    // eyes (critic, on the 160 px sheet from 233 to 533 ms). Two solid ovals turning are a face
    // from any angle; the arches land as it comes round, the reward at the end of the turn.
    eyes: [[0, "open"], [SPIN_UPRIGHT_MS - f(1), "arch"], [SPIN_END_MS - VIVID_COLOUR.outMs + VIVID_COLOUR.faceLagMs, null]],
    status: [[0, "right"], [SPIN_END_MS - VIVID_COLOUR.outMs, "none"]],
    sparkles: { atMs: f(2), count: 6, driftMs: 560 },
    breath: held(SPIN_HOME_MS, SPIN_END_MS),
    // A look round while the smile holds, as after the hop. No wobble: the turn's own settle was its settle.
    beats: [glanceFrom(SPIN_HOME_MS + 60, 420)],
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
   * Round 9: the swings are slower and die away (20 degrees out, 20 across,
   * 12 back, upright, in 670 ms), because 25 degrees every three frames
   * strobed. The clock above has the numbers.
   */
  twist: {
    trigger: "Right answer on a streak of 3 or more, on a berry under 64 px",
    bar: "17 Finished (small berry)",
    durationMs: TWIST_END_MS,
    bodyDoneMs: TWIST_DONE_MS,
    holdEnd: false,
    badgeJolt: true,
    smallLiftPx: 3,
    // Round 8: the swings turn the body about its own middle, so it dances on the spot.
    leanAboutMiddle: true,
    tracks: {
      y: [[0, 0], [f(3), 0.12, "out"], [TWIST_SWUNG_MS - f(2), 0.12, "linear"], [TWIST_DONE_MS, 0, "inOut"]],
      // Out, across, back a little less far, and upright: every swing a soft sine (round 9).
      lean: [
        [0, 0],
        [TWIST_FIRST_MS, TWIST_SWING_DEG, "sine"],
        [TWIST_FIRST_MS + TWIST_HALF_SWING_MS, -TWIST_SWING_DEG, "sine"],
        [TWIST_FIRST_MS + TWIST_HALF_SWING_MS * 2, TWIST_BACK_DEG, "sine"],
        [TWIST_SWUNG_MS, 0, "sine"],
      ],
    },
    eyes: [[0, "arch"], [TWIST_END_MS - VIVID_COLOUR.outMs + VIVID_COLOUR.faceLagMs, null]],
    status: [[0, "right"], [TWIST_END_MS - VIVID_COLOUR.outMs, "none"]],
    breath: held(TWIST_DONE_MS, TWIST_END_MS),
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
    durationMs: FLINCH_END_MS,
    bodyDoneMs: f(10),
    holdEnd: false,
    squashes: true,
    // Round 10: it flinches from upright, like the poke. A lean left over from the last look (up to 6 degrees
    // the other way, measured live) was cancelling the recoil.
    upright: true,
    tracks: {
      // Round 10: a harder flinch. 1.09 by 0.88 with a 6 px knock on a 160 px berry was too
      // slight to read as a recoil (critic); now 1.13 by 0.85 on frame 2 and a knock of 0.08.
      sx: [[0, 1], [f(1), 1.1], [f(2), 1.13, "linear"], [f(3), 1.1, "linear"], [f(6), 0.98], [f(10), 1]],
      sy: [[0, 1], [f(1), 0.88], [f(2), 0.85, "linear"], [f(3), 0.88, "linear"], [f(6), 1.03], [f(10), 1]],
      x: [[0, 0], [f(2), -0.08], [f(10), 0, "inOut"]],
      lean: [[0, 0], [f(2), -4], [f(10), 0, "inOut"]],
      // The whole face drops with the flinch, like a head bowing, holds, and
      // lifts back over 100 ms as the eyes open.
      eyeY: [[0, 0], [f(2), 0.09], [FLINCH_LIFT_MS, 0.09, "linear"], [FLINCH_UP_MS, 0, "sine"]],
    },
    // Round 9: the miss reads as a miss. The eyes drop with the squash, and
    // from frame 4 (133 ms) to 690 ms the face is the sad one: brows with
    // their inner ends up, and a mouth that turns down. At 690 the brows go
    // and the mouth is flat while the eyes lift over three frames; the small
    // smile comes back only when they are up (790 ms). Round 8 smiled at
    // 700 with the eyes still on the floor, two feelings at once (critic).
    // The peach starts to fade at 600 ms and is gone by 780.
    // Round 10: the brows land with the hit (frame 1) and stay until the peach has gone (780 ms).
    eyes: [[0, "down"], [FLINCH_SAD_MS, "sad"], [FLINCH_LIFT_MS, "down"], [FLINCH_UP_MS, "open"], [FLINCH_END_MS, null]],
    status: [[0, "wrong"], [600, "none"]],
    breath: held(f(10), FLINCH_END_MS),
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
    bodyDoneMs: f(19),
    holdEnd: false,
    badgeJolt: true,
    tracks: {
      // Round 8: the badge's bump comes first (VIVID_BADGE_JOLT, frames 0 to 5),
      // and the swell and rise start as it lands, so the two read as bump, then lift.
      sx: [[0, 1], [f(5), 1, "linear"], [f(10), 1.06], [f(12), 1.06, "linear"], [f(19), 1, "inOut"]],
      sy: [[0, 1], [f(5), 1, "linear"], [f(10), 1.06], [f(12), 1.06, "linear"], [f(19), 1, "inOut"]],
      y: [[0, 0], [f(5), 0, "linear"], [f(10), 0.14], [f(12), 0.14, "linear"], [f(19), 0, "inOut"]],
      // It glances up toward the question badge on its shoulder while it asks, then back.
      // (On a small berry the badge is on the other side, and so is the glance: eyesToBadge.)
      eyeX: [[0, 0], [f(3), -0.05], [900, -0.05, "linear"], [1100, 0, "inOut"]],
      eyeY: [[0, 0], [f(3), -0.04], [900, -0.04, "linear"], [1100, 0, "inOut"]],
    },
    eyes: [[0, "open"], [1500 - VIVID_COLOUR.outMs + VIVID_COLOUR.faceLagMs, null]],
    status: [[0, "hint"], [1500 - VIVID_COLOUR.outMs, "none"]],
    eyesToBadge: true,
    // It waits for the student with a slow breath, not dead still (round 3 froze for 1.1 s).
    // Round 11: one small settle as it comes down, and no more. The slow 3.5 degree tilts
    // carried on to 1.4 s with nothing driving them (critic).
    breath: held(f(19), 1500),
    beats: [settleFrom(f(19))],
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
    // Round 10: the turn is drawn at every size, the lesson's own 56 px berry and the top bar's included.
    smallSpin: true,
    tracks: {
      // The crouch holds (trembling) right up to the launch frame: round 4 went
      // round one frame early, so the spring let go before the jump (critic).
      // The landing squash is 1.15/0.85 for two frames, as deep as the crouch
      // (round 4's single 1.13 frame was measured at 1.06 to 1.08 live).
      // Round 8: the crouch keeps sinking for six frames (round 7 was nearly all the way down by
      // frame 2 and then sat there: seven frames the critic could not tell apart), and it shivers
      // sideways for the last three.
      sx: [[0, 1], [f(6), 1.15, "sine"], [f(7), 1.13, "linear"], [f(8), 1.15, "linear"], [f(9), 0.9, "linear"], [f(13), 0.96, "out"], [f(16), 1, "inOut"], [f(18), 1, "linear"], [f(24), 0.93, "in"], [f(25), 1, "linear"], [f(26), 1.15, "linear"], [f(27), 1.14, "linear"], [f(28), 1.08, "linear"], [f(29), 1.04, "linear"], [f(30), 1.01, "linear"], [f(33), 1]],
      sy: [[0, 1], [f(6), 0.865, "sine"], [f(7), 0.885, "linear"], [f(8), 0.865, "linear"], [f(9), 1.16, "linear"], [f(13), 1.06, "out"], [f(16), 1, "inOut"], [f(18), 1, "linear"], [f(24), 1.1, "in"], [f(25), 1, "linear"], [f(26), 0.85, "linear"], [f(27), 0.86, "linear"], [f(28), 0.92, "linear"], [f(29), 0.96, "linear"], [f(30), 0.99, "linear"], [f(33), 1]],
      // Leaving the ground on frame 8 still crouched, up fast, one frame of hang at the top, down faster, then one small second bounce of 0.04.
      y: [[0, 0], [f(7), 0, "linear"], [f(8), 0.03, "linear"], [f(9), 0.2, "linear"], [f(16), 0.85, "out"], [f(17), 0.85, "linear"], [f(25), 0, "in"], [f(28), 0.04, "out"], [f(31), 0, "in"]],
      // A lean into the crouch, eyes pushed to the leading side, let go as it leaves the ground.
      lean: [[0, 0], [f(6), -6, "sine"], [f(7), -6, "linear"], [f(9), 0, "inOut"]],
      x: [[0, 0], [f(5), 0, "linear"], [f(6), -0.02, "linear"], [f(7), 0.02, "linear"], [f(8), -0.015, "linear"], [f(9), 0, "linear"]],
      eyeX: [[0, 0], [f(6), -0.06, "sine"], [f(7), -0.06, "linear"], [f(9), 0, "inOut"]],
      eyeY: [[0, 0], [f(6), 0.04, "sine"], [f(7), 0.04, "linear"], [f(9), 0, "inOut"]],
      // One turn in the air over 500 ms that runs 6 degrees past upright and settles on the landing.
      spin: [[0, 0], [f(9), 0, "linear"], [f(24), 366, "inOut"], [f(26), 360, "inOut"]],
    },
    // The face stays on through the turn, flat as in the spin (round 5 hid it for seven frames, critic).
    // Round 8: once it has landed and wiggled, the smile closes into the content face (eyes shut,
    // arcs bowing down) for the last half second: satisfied, the reel's third closed-eye shape.
    // Round 11: the happy arches the whole way. It closed into a second closed-eye shape for the last
    // half second, and one mood should have one (critic).
    eyes: [[0, "open"], [f(8), "arch"], [1900 - VIVID_COLOUR.outMs + VIVID_COLOUR.faceLagMs, null]],
    status: [[f(8), "right"], [1900 - VIVID_COLOUR.outMs, "none"]],
    sparkles: { atMs: f(9), count: 6, driftMs: 620 },
    breath: held(f(33), 1900),
    // A pleased wiggle once it has landed (round 4 held the smile still), and
    // a look round while it holds the smile (round 5 froze 0.83 s, critic).
    // Round 11: the wiggle is one 2 degree settle. It rocked 3.9 degrees and was still going at 1.7 s (critic).
    beats: [settleFrom(f(33)), glanceFrom(f(33) + 60, 640)],
  },

  /**
   * A tap on the berry. The biggest squash in the set, and the quickest:
   * squash, knock sideways, rebound stretch, slide back. The eyes squeeze on
   * the first frame and stay that way, with the glow, to about 900 ms
   * (round 9). It does not tilt: a squash and nothing else.
   */
  poke: {
    trigger: "Tap the berry",
    bar: "23 Poke (hit)",
    durationMs: POKE_END_MS,
    bodyDoneMs: f(7),
    holdEnd: false,
    squashes: true,
    upright: true,
    tracks: POKE_BODY,
    // The face lands with the squash (frame 1) and is held until the colour has gone (1000 ms), then opens in one frame.
    eyes: [[POKE_FACE_ON_MS, "squeeze"], [POKE_FACE_OFF_MS, "open"], [POKE_END_MS, null]],
    status: [[0, "poke"], [POKE_COLOUR_OFF_MS, "none"]],
    // Round 10: no jiggle under the held face: one hit, then it lets the wince and the colour do
    // the talking, as the reel's poke does.
    // Round 11: but it is not a still picture. One slow breath in runs under the wince (2 percent,
    // no sway and no wobble), so the 770 ms hold reads as holding its breath and not as frozen.
    breath: { fromMs: f(7), untilMs: POKE_END_MS, periodMs: VIVID_HOLD.periodMs, depth: 0.02, swayDeg: 0, swayPeriodMs: VIVID_HOLD.swayPeriodMs },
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
    durationMs: POKE2_END_MS,
    bodyDoneMs: f(12),
    holdEnd: false,
    squashes: true,
    travelFloorPx: 9,
    tracks: POKE2_BODY,
    // The cross face and the anger mark land with the squash (frame 1), as the first poke's face does.
    // Round 11: then straight back to open eyes, while the mouth eases from the frown to its smile.
    eyes: [[POKE_FACE_ON_MS, "grumpy"], [POKE2_FACE_OFF_MS, "open"], [POKE2_FACE_OFF_MS + POKE2_CALM_MS, null]],
    status: [[POKE_FACE_ON_MS, "huff"], [POKE2_COLOUR_OFF_MS, "none"]],
    breath: held(f(12), POKE2_END_MS),
    // The anger marks pulse twice with a small huff of the body (round 4 held them still for 0.8 s, critic).
    beats: [pulseFrom(f(14)), glanceFrom(f(14) + 160, 340)],
  },

  /**
   * The third quick tap. The squash bottoms out and one frame later the face
   * swaps to spirals with a blush while the body springs back to its own
   * size. It stays its own size for the whole daze: round 3 swelled 11
   * percent here, which read as puffing up, and its deflate at the end read
   * as a second reaction (critic). Then it wobbles: a full wobble every
   * 0.83 s (about 1.2 a second), small and long since round 11 (5 degrees at
   * the eyes, hardly fading; see DIZZY_SWAY), and the same at every size.
   * The face and crown tip further than the body and the outline leans
   * with it, because a round body that only rotates looks still (critic,
   * round 2). Then the colour fades and the face smiles half way through the
   * fade. Funny, not sad.
   */
  dizzy: {
    trigger: "Three quick taps on the berry",
    bar: "25 Dizzy, 26 Recover",
    durationMs: DIZZY_END_MS,
    bodyDoneMs: 2500,
    holdEnd: false,
    squashes: true,
    tracks: {
      // Round 10: the third hit is as hard as the second (1.22 by 0.75), now that the first is 1.2 by 0.78.
      sx: [[0, 1], [f(1), 1.2], [f(2), 1.22, "linear"], [f(4), 1, "inOut"]],
      sy: [[0, 1], [f(1), 0.78], [f(2), 0.75, "linear"], [f(4), 1, "inOut"]],
      // The knock from the hit, then the body rolls a little with each sway.
      // Bloom is round, so a lean alone hardly shows: a ball that tips 6
      // degrees also rolls about a twentieth of its width the same way.
      x: [[0, 0], [f(2), -0.08], [f(3), 0, "inOut"], ...DIZZY_SWAY.slice(2).map(([at, lean, ease]): VividKey => [at, Number((lean * DIZZY_ROLL_PER_DEGREE).toFixed(4)), ease])],
      lean: DIZZY_SWAY,
      tilt: scaledKeys(DIZZY_SWAY, DIZZY_TILT_PER_DEGREE),
      skew: scaledKeys(DIZZY_SWAY, DIZZY_SKEW_PER_DEGREE),
    },
    // The cross face lands with the squash; the spirals a frame after it bottoms out. Then one cut to the smile and one to open eyes: no blink between (round 8).
    // Round 9: the colour is dizzy's own from the first frame. It used to be the anger mark's for
    // two frames, and the mark showed as a red speck for one of them before it was taken away (critic).
    // Round 11: the smile after the daze is held 450 ms, long enough to read as getting its wind
    // back. It was up for 250 ms, a stopover between the spirals and the open eyes (critic).
    eyes: [[POKE_FACE_ON_MS, "grumpy"], [f(3), "spiral"], [2500 + VIVID_COLOUR.faceLagMs, "arch"], [DIZZY_END_MS, null]],
    status: [[POKE_FACE_ON_MS, "dizzy"], [2500, "none"]],
    // The smile after the daze: one breath, like getting its wind back, and one nod.
    breath: held(2500, DIZZY_END_MS),
    beats: [nodFrom(2500, 400, 1)],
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
    // Round 8: a deeper breath (8 percent; at 6 the critic saw no change across the whole sheet),
    // a wider and quicker drift of the eyes (5 units each way and a little up, every 4.2 s),
    // and two blinks of its own early on, before the berry's blink clock takes over.
    breath: { fromMs: 500, periodMs: 3200, depth: 0.08, swayDeg: 1.5, swayPeriodMs: 6400 },
    beats: [{ kind: "look", atMs: 500, periodMs: 4200, cycles: Infinity, units: 5, up: 1.5 }],
    blinks: [1300, 3400],
  },

  /**
   * Leaving. It says goodbye first: happy eyes from the first frame, the leaf
   * pops out and gives one flap while the body rocks with it, and tucks away
   * (300 ms in all; round 2 had no goodbye, critic). Then a duck with a
   * squash over four frames (the anticipation), and it shoots up out of the
   * duck toward the top bar where the berry lives, shrinking as it goes.
   * Round 3 shrank in two frames on the spot; round 4 sank into the floor,
   * which read as melting in place; rounds 7 to 9 faded in mid-air; round 10
   * dived back down at the end (critic, each time).
   * Round 11: one direction. Its middle rises 1.3 bodies (14 px on a small
   * berry) and never comes down, it slides half a body to the left, and it
   * shrinks about its own middle to nothing, at full strength until it is
   * too small to see.
   */
  leave: {
    trigger: "The berry leaves a screen",
    bar: "13 Collapse to pill",
    durationMs: LEAVE_DUCKED_MS + LEAVE_SHRINK_MS,
    bodyDoneMs: LEAVE_DUCKED_MS + LEAVE_SHRINK_MS,
    holdEnd: true,
    smallLiftPx: 14,
    // From the moment it lets go it shrinks about its own middle, so the rise below is the body's own.
    shrinkAboutMiddleFromMs: LEAVE_DUCKED_MS + f(2),
    tracks: {
      // The arm springs out, gives one full wave on the reel's period, and tucks in before the duck.
      // Round 10: it tucks in over the second half of the duck, so the body is already moving while it goes.
      hand: [...armOut(0), [LEAVE_GOODBYE_MS + f(2), 1, "linear"], ...armIn(LEAVE_GOODBYE_MS + f(2)).slice(1)],
      handDeg: armSwing(f(3), WAVE_PERIOD_MS, 2, 6),
      // The body rocks once with the stroke, and then stays upright all the way up (round 11: no roll).
      lean: [[0, 0], [f(3), 0, "linear"], [f(3) + WAVE_PERIOD_MS / 2, 4, "inOut"], [f(3) + WAVE_PERIOD_MS, 0, "inOut"]],
      skew: [[0, 0], [f(3), 0, "linear"], [f(3) + WAVE_PERIOD_MS / 2, 3, "inOut"], [f(3) + WAVE_PERIOD_MS, 0, "inOut"]],
      // It looks up to where it is going as it ducks, so the flight up has somewhere to go.
      eyeY: [[0, 0], [LEAVE_GOODBYE_MS, 0, "linear"], [LEAVE_DUCKED_MS, -0.09, "out"]],
      // Out of the duck it stretches for two frames as it lets go, and from there it only gets
      // smaller, a little taller than wide the whole way, until it is nothing at the top.
      sx: [
        [0, 1], [LEAVE_GOODBYE_MS, 1, "linear"], [LEAVE_DUCKED_MS, 1.13], [LEAVE_DUCKED_MS + f(2), 0.9, "out"],
        ...leaveKeys(0.9, LEAVE_GONE_SCALE, leaveShrink),
      ],
      sy: [
        [0, 1], [LEAVE_GOODBYE_MS, 1, "linear"], [LEAVE_DUCKED_MS, 0.9], [LEAVE_DUCKED_MS + f(2), 1.1, "out"],
        ...leaveKeys(1.1, LEAVE_GONE_SCALE, leaveShrink),
      ],
      // Up, and only up: off the ground as it lets go, then the long rise.
      y: [[0, 0], [LEAVE_DUCKED_MS, 0, "linear"], [LEAVE_DUCKED_MS + f(2), LEAVE_LIFTOFF, "in"], ...leaveKeys(LEAVE_LIFTOFF, LEAVE_RISE, leaveUp)],
      // Sideways it only ever goes left, slowly at first, so the path curves: an arc, not a straight line.
      x: [[0, 0], [LEAVE_DUCKED_MS + f(2), 0, "linear"], ...leaveKeys(0, LEAVE_ACROSS, leaveAcross)],
      // At full strength all the way in. Only the last frame, when it is already too small to see, is taken away.
      opacity: [[0, 1], [LEAVE_DUCKED_MS + LEAVE_SHRINK_MS, 0, "step"]],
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
      // Round 10: it grows out over five frames (armGrow), not three.
      hand: [...armGrow(0), [HELLO_END_MS + f(5), 1, "linear"], ...armIn(HELLO_END_MS + f(5)).slice(1)],
      handDeg: armSwing(HELLO_START_MS, HELLO_STROKE_MS, 3, 8),
      // Round 9: the body stays on its spot here too, as in the big wave: 2 degrees toward the arm and
      // 1.5 back with each stroke. It rocked 4 degrees with a 3 degree lean of the outline, and on the
      // lesson's 56 px berry the critic measured the width going 56, 61, 56 for a second after it landed.
      lean: helloRock(2, 1.5),
      // It looks at its own hand while it waves, a tenth of a body toward it and a little up, as the reel does.
      eyeX: [[0, 0], [f(2), 0.1], [HELLO_END_MS, 0.1, "linear"], [HELLO_DONE_MS, 0, "inOut"]],
      eyeY: [[0, 0], [f(2), -0.03], [HELLO_END_MS, -0.03, "linear"], [HELLO_DONE_MS, 0, "inOut"]],
    },
    eyes: [[0, "open"], [HELLO_START_MS + HELLO_STROKE_MS, "arch"], [HELLO_DONE_MS + f(3), null]],
    status: [],
  },

  /**
   * A nod (round 9): the small "got it" when a student locks in a guess that
   * is not graded yet. Round 8 did nothing there (critic). It is small on
   * purpose, because nothing has been judged: no colour and no badge, which
   * belong to a right or wrong answer. The body dips 6 percent for two
   * frames and comes back a touch tall, the face bows with it and lifts, and
   * the eyes smile for eleven frames. Under two thirds of a second in all.
   */
  nod: {
    trigger: "A guess is locked in (not graded yet)",
    bar: "16 Allowed (the acknowledgement, without the colour)",
    durationMs: f(19),
    bodyDoneMs: f(11),
    holdEnd: false,
    tracks: {
      sx: [[0, 1], [f(1), 1.03, "linear"], [f(2), 1.05], [f(3), 1.05, "linear"], [f(7), 0.985, "inOut"], [f(11), 1, "inOut"]],
      sy: [[0, 1], [f(1), 0.96, "linear"], [f(2), 0.94], [f(3), 0.94, "linear"], [f(7), 1.02, "inOut"], [f(11), 1, "inOut"]],
      // The face bows a little further than the body dips, then lifts just past level and settles.
      eyeY: [[0, 0], [f(2), 0.07], [f(3), 0.07, "linear"], [f(7), -0.02, "inOut"], [f(11), 0, "inOut"]],
    },
    eyes: [[0, "open"], [f(4), "arch"], [f(15), null]],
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
  /**
   * Round 8: now and then a blink is a slow one, 150 to 250 ms from the
   * first squashed frame to the first open one, with a squashed frame on the
   * way out as well as on the way in. Every round 7 blink was the same four
   * frames, which is its own kind of metronome (critic).
   */
  slowChance: 0.18,
  slowMinMs: 150,
  slowMaxMs: 250,
  /** A slow blink's squashed frames: going in, and coming out. */
  slowHalfInMs: 40,
  slowHalfOutMs: 34,
  /** How flat the eye is when shut, as a fraction of its open height, on the flat marks that have no dash. */
  shutScale: 0.06,
  /**
   * The gap between blinks, rolled each time: 3 to 6 s, about 13 a minute
   * from the clock, and 15 to 16 with the doubles and the odd blink that
   * comes with a look.
   */
  minGapMs: 3000,
  maxGapMs: 6000,
  /**
   * Round 11: never a second blink straight after the first. The doubles came
   * 160 to 230 ms apart and read as a stutter (critic). Kept at zero so the
   * clock's shape, and anything else that reads it, stays as it was.
   */
  doubleChance: 0,
  /** The pause inside a double blink. */
  doubleGapMs: 160,
  /** The first blink after a berry appears comes this soon: arriving and staring is what reads as switched off. */
  firstMs: 820,
  /**
   * Round 11. Two rules for when a blink may start, both from the critic's
   * collisions (a blink 31 to 34 ms after a spin, a poke, dizzy and the wave
   * ended, one in the middle of a wave, and two 184 ms apart in thinking):
   * no blink starts within `afterReactionMs` of a reaction ending, or while
   * one that comes and goes is playing; and no blink starts within
   * `minApartMs` of the last one ending. A blink that falls due in either
   * window is put off to the end of it plus up to `deferMaxMs` more, rolled
   * each time, so the wait never becomes a rhythm of its own.
   */
  afterReactionMs: 1200,
  minApartMs: 1500,
  deferMaxMs: 1800,
});

/**
 * Where the lids are `tMs` into a blink. An ordinary one (no `slowMs`) is one
 * squashed frame, one shut, then open. A slow one lasts `slowMs` in all:
 * squashed going in, shut, and squashed again for a frame coming out.
 */
export function blinkPhaseAt(tMs: number, slowMs = 0): VividLid {
  if (slowMs > 0) {
    if (tMs < 0 || tMs >= slowMs) return "open";
    return tMs < VIVID_BLINK.slowHalfInMs || tMs >= slowMs - VIVID_BLINK.slowHalfOutMs ? "half" : "shut";
  }
  if (tMs < 0 || tMs >= VIVID_BLINK.halfMs + VIVID_BLINK.shutMs) return "open";
  return tMs < VIVID_BLINK.halfMs ? "half" : "shut";
}

/** How long a slow blink lasts, from a roll in [0, 1): 150 to 250 ms. */
export function slowBlinkMs(roll: number): number {
  return Math.round(VIVID_BLINK.slowMinMs + roll * (VIVID_BLINK.slowMaxMs - VIVID_BLINK.slowMinMs));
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
  /**
   * Round 8: 2.5 percent each way on a large berry (round 7's 1.5 was too
   * small to read on a sphere at 160 px: the critic saw no change across a
   * whole breath).
   */
  breath: 0.025,
  breathSmall: 0.028,
  /** One breath takes about this long, */
  breathMs: 3600,
  /**
   * and never exactly that long: the pace speeds up and slows down by
   * `breathVary` (a fifth) over `breathVaryMs`, so one breath takes anything
   * from 3.0 to 4.5 s, and its depth swells and thins by `depthVary` over
   * `depthVaryMs`. Round 7 breathed every 3.6 s to the tick (critic: a
   * metronome). None of the periods share a small multiple.
   */
  breathVary: 0.2,
  breathVaryMs: 13700,
  depthVary: 0.15,
  depthVaryMs: 9100,
  driftDeg: 0.7,
  driftMs: 5300,
  /**
   * Round 11: written on every frame (0 means no wait between writes). At
   * twenty times a second each write moved the body about a quarter of a
   * percent at once, and a frame that arrived late moved it two or three
   * times that, which is the pop the critic measured in the idle breath
   * (1.8 to 2.8 percent inside one or two frames). One small transform on one
   * layer a frame is cheap. And however late a frame is, one write never
   * changes the size by more than `maxStep` of the body or the lean by more
   * than `maxTurn` degrees: the breath catches up over the next few frames.
   */
  stepMs: 0,
  maxStep: 0.0025,
  maxTurn: 0.08,
  /** The breath and drift ease in from rest over this long when a berry first shows (round 10), so it never starts part way through a breath. */
  easeInMs: 700,
});

/**
 * The breath and drift `ms` into a berry's life: how wide and tall the inner
 * layer is drawn (1 is its own size) and how far it leans, in degrees. Taller
 * means narrower by half as much, so the body keeps its volume.
 */
export function lifeAt(ms: number, small: boolean): { readonly sx: number; readonly sy: number; readonly deg: number } {
  const turn = Math.PI * 2;
  const { breathMs, breathVary, breathVaryMs, depthVary, depthVaryMs } = VIVID_LIFE;
  const depth = (small ? VIVID_LIFE.breathSmall : VIVID_LIFE.breath) * (1 + depthVary * Math.sin((ms / depthVaryMs) * turn + 1.3));
  // How far through its breaths the berry is. The pace is 1 plus or minus
  // `breathVary`, as a slow sine; this is that pace added up over time.
  // (Counted from 0, so a berry at time 0 is exactly at rest.)
  const breaths = (ms + breathVary * (breathVaryMs / turn) * (1 - Math.cos((ms / breathVaryMs) * turn))) / breathMs;
  const breath = Math.sin(breaths * turn);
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
  /** A held breath moves the top of the body at least this far. Round 11: 0.75 px, was 1.5, which on a 36 px berry was over a third of a percent a frame. */
  breathFloorPx: 0.75,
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
  /**
   * Round 10: up and down the eyes travel only this share of what they do
   * sideways. Round 6 made the two equal, and on a 160 px berry the critic
   * measured 14 px up and 10 px down: at the bottom the eyes sat on the mouth
   * line and read as glum, or as staring at the floor. The reel's looks are
   * small and mostly sideways. At 0.37 a full look up is 2.4 units, 6 px on
   * a 160 px berry, and a full look down a little less.
   */
  verticalScale: 0.37,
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
  followOvershoot: 1.15,
  followPeakAt: 0.45,
  /**
   * Round 8: those three are the follow for a full look, and no longer the
   * follow for every look. Round 7 ran a third past and got there in 0.18 s
   * whether the eyes had moved a hair or right across the face (critic: 13
   * of 14 leans identical). Now a small look gets a short, nearly dead-beat
   * follow and a big one a slower follow with more swing in it, and each one
   * is also a little different by a roll:
   *   time       followShortMs for the smallest look, up to followLongMs for
   *              a look right across the face (two full looks apart)
   *   overshoot  followOvershootMin for the smallest, up to followOvershoot
   *              for one full look or more
   *   roll       the time by plus or minus followVary, the overshoot's
   *              excess by plus or minus followVary too
   */
  followShortMs: 560,
  followLongMs: 1800,
  followOvershootMin: 1.04,
  followVary: 0.25,
  /**
   * These follows also start gently (a sine, not a snap), and are at the top
   * of their swing half way through. Round 7 was nine tenths of the way
   * there 0.18 s after the eyes moved, every time; these take a quarter to
   * six tenths of a second, by size and roll.
   */
  followSoftPeakAt: 0.5,
  /**
   * Where the body's lean settles at a full sideways look, degrees.
   * Round 11: 2, was 4.5, with a slower follow and less swing past (the three
   * numbers above). A lean changes how wide and tall the berry measures on
   * screen, and the old follow swung up to half a degree a frame: that was
   * most of the "pops" the critic measured in the idle breath. Now the body
   * turns at most about 0.18 degrees a frame behind the eyes, and the eyes
   * themselves are as quick as before.
   */
  leanDeg: 2,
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
  /**
   * The mouth's height and width (1 is the drawn smile; negative turns it
   * down) and how strongly the blush shows, 0 to 1, eased between one face
   * and the next (faceLookAt). null when the mood decides: no reaction face
   * is up, or motion is reduced and the stylesheet's own whole swaps stand.
   */
  readonly mouth: number | null;
  readonly mouthX: number;
  readonly blush: number;
  /**
   * The angle above level of the arm's middle piece and of its tip, degrees.
   * `handDeg` is the shoulder's. Each follows the shoulder a moment later and
   * swings wider (VIVID_ARM), which is what bends the arm.
   */
  readonly handMid: number;
  readonly handTip: number;
}

/**
 * Where the lids are `tMs` into a reaction: inside a blink it asks for, or
 * open.
 *
 * Round 8: a face change is never hidden behind a blink. Rounds 6 and 7 shut
 * the eyes for two frames and half opened them for one whenever a held face
 * (a smile, a squeeze, spirals) gave way to open eyes, so every reaction
 * ended on the same three or four sleepy frames; the critic called it a tic
 * and a signature. The reel cuts from one face to the next in a single
 * frame, and so does Bloom now. Blinks belong to the blink clock, to a look,
 * and to the few a reaction asks for by time.
 */
export function reactionLidAt(name: VividReaction, tMs: number): VividLid {
  const spec = VIVID[name];
  for (const at of spec.blinks ?? []) {
    const lid = blinkPhaseAt(tMs - at);
    if (lid !== "open") return lid;
  }
  return "open";
}

/**
 * The badge's strength for a colour of `level` that is rising (or holding),
 * or leaving. It comes up twice as fast as the colour, and leaves with it:
 * since round 10 the face stays for the whole fade, so the mark that belongs
 * to the face fades over the whole of it too and the two are gone together.
 */
export function badgeLevel(level: number, leaving: boolean): number {
  return leaving ? Math.max(0, level) : Math.min(1, 2 * level);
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
        // Round 11: but the floor never lifts a rock past 2 degrees, so the one settle is 2 degrees at every size.
        const deg = sizePx === undefined ? beat.deg : Math.max(beat.deg, Math.min(2, (Math.asin(Math.min(1, floor / bodyPx)) * 180) / Math.PI));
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
      case "ponder": {
        // Which side the eyes are on, and how far through the jump to it they are.
        const half = beat.periodMs / 2;
        const leg = Math.floor(since / half);
        const into = Math.min(1, (since - leg * half) / beat.moveMs);
        const eased = 1 - (1 - into) * (1 - into) * (1 - into);
        const side = leg % 2 === 0 ? 1 : -1;
        // The first jump starts from the middle; every later one from the other side.
        const from = leg === 0 ? 0 : -side;
        eyeX += unitsToBody(beat.units) * (from + (side - from) * eased);
        // Up with the first jump, and it stays up.
        eyeY -= unitsToBody(beat.up) * (leg === 0 ? eased : 1);
        break;
      }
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
 * before it.
 */
export function eyesAt(name: VividReaction, tMs: number, small: boolean, turning: boolean): VividEyes | null {
  const swaps = VIVID[name].eyes;
  const shown = turning && !small ? swaps : swaps.filter(([, eyes]) => eyes !== "away");
  // The spirals are spirals at every size (round 9); a small berry draws its own cut of the same one.
  return swapAt<VividEyes | null>(shown, tMs, null);
}

/**
 * The body's jolt when a badge lands (VIVID_BADGE_JOLT), summed over every
 * badge the reaction puts up: the squash to add to the width (and take off the
 * height), and the lean toward the badge. Only reactions marked badgeJolt.
 */
export function badgeJoltAt(name: VividReaction, tMs: number, sizePx?: number): { readonly squash: number; readonly lean: number; readonly lift: number } {
  const spec = VIVID[name];
  if (spec.badgeJolt !== true) return { squash: 0, lean: 0, lift: 0 };
  const small = sizePx !== undefined && sizePx < VIVID_SMALL.belowPx;
  // The bump upward, in body heights: at least the floor in screen pixels on a small berry.
  const liftPeak = peakOf(VIVID_BADGE_JOLT.lift);
  const liftGain = sizePx === undefined || liftPeak === 0 ? 1 : Math.max(1, VIVID_BADGE_JOLT.liftFloorPx / (liftPeak * bodyPxFor(sizePx)));
  let squash = 0;
  let lean = 0;
  let lift = 0;
  // The badge already up before this swap, so a badge that stays up does not jolt twice.
  let showing: StatusLook["badge"] = null;
  for (const [at, status] of spec.status) {
    const badge = STATUS_LOOK[status].badge;
    if (badge !== null && badge !== showing && tMs >= at) {
      // A large berry wears its badge on its left shoulder (the huff on its right); a small one above its right side.
      const toward = small || status === "huff" ? 1 : -1;
      squash += channelAt(VIVID_BADGE_JOLT.squash, tMs - at, 0);
      lean += toward * channelAt(VIVID_BADGE_JOLT.lean, tMs - at, 0);
      // The bump is for a badge that lands on a body standing still (thinking's dots, the hint's
      // question mark). The tick lands in a hop's crouch or a turn's wind-up, which is answer enough.
      if (VIVID_BADGE_JOLT.liftFor.includes(status)) lift += liftGain * channelAt(VIVID_BADGE_JOLT.lift, tMs - at, 0);
    }
    showing = badge;
  }
  return { squash, lean, lift };
}

/**
 * Everything about a reaction at one moment. Pure, so the live berry and a
 * frozen gallery frame agree. Pass the berry's size to get the size-aware
 * version (VIVID_SMALL) the live berry draws; leave it out for the raw table.
 */
/**
 * How far the middle of the body is above the point the berry leans about
 * (its feet), in body widths: the feet are 90 percent of the way down the
 * box and the middle 53.1 percent, and the body is 46 of the box's 64 units.
 */
export const FEET_TO_MIDDLE_BW = (0.9 - 34 / 64) / (46 / 64);
const NO_SLIDE = Object.freeze({ x: 0, y: 0 });

/**
 * The slide (in body widths, positive right) and lift (in body heights,
 * positive up) that put the body's middle back where it was after a lean of
 * `deg` about the feet. With these added, the lean turns the body on the spot.
 */
export function middleHold(deg: number): { readonly x: number; readonly y: number } {
  const rad = (deg * Math.PI) / 180;
  return { x: -Math.sin(rad) * FEET_TO_MIDDLE_BW, y: (1 - Math.cos(rad)) * FEET_TO_MIDDLE_BW };
}

/**
 * The transform that keeps the face square while the body around it is
 * stretched, leaned like a jelly, or both (round 8).
 *
 * The body's squash and its jelly lean are drawn on the whole berry, and the
 * face turns inside that. So a face turning inside a squashed body came out
 * sheared, differently on every frame of a spin, and a face on a body leaning
 * like a jelly came out slanted (critic, round 7: arcs broken in the spin,
 * slanted eyes in every wave). This undoes both for the face alone: it still
 * squashes with the body, along its own up and down, and it still turns and
 * leans with it, but as one rigid piece.
 *
 * `turn` is the angle the face is turned to inside the body (the spin plus
 * its own tilt), `skew` the jelly lean, `sx` and `sy` the body's stretch.
 * null when there is nothing to undo, which is nearly always.
 */
export function faceSquare(turn: number, skew: number, sx: number, sy: number): string | null {
  const stretched = Math.abs(sx - sy) > 0.002;
  const turned = Math.abs(turn) > 0.05;
  if (Math.abs(skew) < 0.02 && !(stretched && turned)) return null;
  if (sx <= 0 || sy <= 0) return null;
  const a = turn.toFixed(2);
  return `rotate(${(-turn).toFixed(2)}deg) scale(${(1 / sx).toFixed(4)}, ${(1 / sy).toFixed(4)}) skewX(${skew.toFixed(2)}deg) rotate(${a}deg) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;
}

/**
 * In a full turn, the face is drawn as its two eyes alone while it is more
 * than this many degrees from upright, either way round (round 8). Round 7
 * kept the mouth and the blush on all the way round, and at 110 px the two
 * arches and the mouth tumbling together read as broken squiggles (critic).
 * The reel's face in its turn is two clean arches and nothing else.
 */
export const TURN_FACE_ALONE_DEG = 24;

/** True when a spin of `spinDeg` (0 to 360) has the face well round, so the mouth and blush are left off. */
export function faceIsTurned(spinDeg: number): boolean {
  const a = ((spinDeg % 360) + 360) % 360;
  return a > TURN_FACE_ALONE_DEG && a < 360 - TURN_FACE_ALONE_DEG;
}

/**
 * How strongly the mouth and the blush show at a spin of `spinDeg`, 0 to 1
 * (round 10). Round 8 switched them off in one frame as the face went round
 * and back on in one frame as it came upright, and the critic saw the mouth
 * pop. Now they fade: full while the face is within `TURN_FACE_ALONE_DEG` of
 * upright, gone by `TURN_FACE_GONE_DEG`, and the same on the way back. At the
 * spin's steady 26 degrees a frame that is two frames out and two frames in.
 */
export const TURN_FACE_GONE_DEG = 76;
export function turnFaceAt(spinDeg: number): number {
  const a = ((spinDeg % 360) + 360) % 360;
  const fromUpright = Math.min(a, 360 - a);
  return Math.max(0, Math.min(1, (TURN_FACE_GONE_DEG - fromUpright) / (TURN_FACE_GONE_DEG - TURN_FACE_ALONE_DEG)));
}

/**
 * The mouth and the blush that go with each eye shape: the mouth's height
 * (1 is the drawn smile, under 1 a smaller one, negative turned down), its
 * width, and how strongly the blush shows. The stylesheet holds the same
 * numbers for reduced motion, where a face is a whole swap.
 */
export const VIVID_FACE_LOOK: Readonly<Record<VividEyes, { readonly mouth: number; readonly mouthX: number; readonly blush: number }>> = Object.freeze({
  open: { mouth: 0.8, mouthX: 1, blush: 0 },
  arch: { mouth: 1.3, mouthX: 1, blush: 0.45 },
  shut: { mouth: 1.3, mouthX: 1, blush: 0.45 },
  squeeze: { mouth: 0.3, mouthX: 1, blush: 0 },
  grumpy: { mouth: -0.45, mouthX: 1, blush: 0 },
  spiral: { mouth: 0.5, mouthX: 0.55, blush: 1 },
  down: { mouth: 0.1, mouthX: 1, blush: 0 },
  sad: { mouth: -0.5, mouthX: 1, blush: 0 },
  lidded: { mouth: 0.1, mouthX: 1, blush: 0 },
  cross: { mouth: 0.5, mouthX: 0.55, blush: 1 },
  away: { mouth: 0.8, mouthX: 1, blush: 0 },
});

/**
 * How long the mouth and the blush take to get from one face's to the next
 * (round 11). The eyes still change in one frame, as the reel's do. But the
 * mouth used to jump with them (a frown to a smile in one frame after a
 * miss) and the blush cut out on the frame a smile ended; the reel never
 * cuts those (critic). 130 ms is four frames at 30 a second.
 */
export const VIVID_FACE_FADE_MS = 130;

/**
 * The mouth and the blush `tMs` into a reaction, eased from each face to the
 * next over VIVID_FACE_FADE_MS, or null while no reaction face is up.
 *
 * - A change of face starts its ease on the frame the eyes change, from
 *   wherever the mouth and blush had got to.
 * - The first face eases in from an ordinary small smile with no blush.
 * - The blush is gone by the time the face is handed back to the mood: it
 *   fades over the last 130 ms the face is up, not on the frame it leaves.
 *
 * Pure, so a contact sheet's frame and the live berry draw the same mouth.
 */
export function faceLookAt(name: VividReaction, tMs: number, small = false): { readonly mouth: number; readonly mouthX: number; readonly blush: number } | null {
  const swaps = VIVID[name].eyes.filter(([, eyes]) => eyes !== "away" || !small);
  let mouth = 1;
  let mouthX = 1;
  let blush = 0;
  let up = false;
  for (let i = 0; i < swaps.length; i++) {
    const swap = swaps[i];
    if (swap === undefined || swap[0] > tMs) break;
    const [at, eyes] = swap;
    if (eyes === null) {
      up = false;
      continue;
    }
    // How far this face's ease has got: to now, or to the moment the next face took over.
    const nextAt = swaps[i + 1]?.[0] ?? Infinity;
    const k = smooth01((Math.min(tMs, nextAt) - at) / VIVID_FACE_FADE_MS);
    const look = VIVID_FACE_LOOK[eyes];
    mouth += (look.mouth - mouth) * k;
    mouthX += (look.mouthX - mouthX) * k;
    blush += (look.blush - blush) * k;
    up = true;
    // Handed back to the mood next: the blush is gone by then.
    if (swaps[i + 1] !== undefined && swaps[i + 1]?.[1] === null && nextAt > tMs) blush *= smooth01((nextAt - tMs) / VIVID_FACE_FADE_MS);
  }
  return up ? { mouth, mouthX, blush } : null;
}

/** The middle of the arm's swing, which a small berry widens about. */
const armMid = (VIVID_ARM.high + VIVID_ARM.low) / 2;

export function sampleVivid(asked: VividReaction, tMs: number, sizePx?: number): VividSample {
  const name = reactionAtSize(asked, sizePx);
  const spec = VIVID[name];
  // No full turn on a small berry unless the reaction is marked for one (lesson complete is, since round 10).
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
  const lean = at("lean") * swayGain + life.lean + jolt.lean + beat.lean;
  // A lean about the middle (the twist): the lean itself still turns the body
  // about its feet, so the body is slid back and lifted by exactly what that
  // moved its middle, and it turns on the spot.
  const pivot = spec.leanAboutMiddle === true ? middleHold(lean) : NO_SLIDE;
  const look = faceLookAt(name, t, small);
  // The arm's bend: where the shoulder's angle was a moment ago, swung wider about the middle of
  // the swing. On a small berry the whole swing is widened as well, as the shoulder's is.
  const armLater = (lagMs: number, gain: number) => {
    const was = channelAt(spec.tracks.handDeg, Math.max(0, t - lagMs), CHANNEL_REST.handDeg);
    return armMid + (was - armMid) * gain * (small ? VIVID_ARM.smallSwingGain : 1);
  };
  // A body that shrinks about its middle (leaving): lifted by what the shrink would otherwise sink it.
  const about = spec.shrinkAboutMiddleFromMs;
  const shrinkLift = about !== undefined && t >= about ? (channelAt(spec.tracks.sy, about, 1) - at("sy")) * FEET_TO_MIDDLE_BW : 0;
  return {
    sx: bodySx - life.grow / 2 + topUp + beat.squash,
    sy: bodySy + life.grow - topUp - beat.squash,
    x: at("x") * gain.x + pivot.x,
    y: at("y") * gain.y + jolt.lift + pivot.y + shrinkLift,
    lean,
    spin: small && spec.smallSpin !== true ? 0 : at("spin") % 360,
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
    lid: reactionLidAt(name, tMs),
    mouth: look === null ? null : look.mouth,
    mouthX: look === null ? 1 : look.mouthX,
    blush: look === null ? 0 : look.blush,
    handMid: armLater(VIVID_ARM.midLagMs, VIVID_ARM.midGain),
    handTip: armLater(VIVID_ARM.tipLagMs, VIVID_ARM.tipGain),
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
    // And the mouth and blush swap whole with the eyes: the stylesheet's own rules draw them.
    mouth: null,
    mouthX: 1,
    blush: 0,
    handMid: 0,
    handTip: 0,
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
    mouth: to.mouth,
    mouthX: to.mouthX,
    blush: to.blush,
    handMid: to.handMid,
    handTip: to.handTip,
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
  /**
   * When a look ends, three times in four the eyes go straight to something
   * else instead of back to the student. Round 8: at a half, the critic
   * counted 37 to 42 percent of all holds as "back to centre" and, on a
   * lesson, a strict away, centre, away, centre. At three in four a return to
   * the student is one hold in five.
   */
  chainChance: 0.75,
  /** And they never come home after a single look: at least this many looks first, so it is never away, centre, away, centre. */
  looksBeforeHome: 2,
  /** Back with the student, they stay for 0.5 to 1.6 s before the next look. */
  homeMinMs: 500,
  homeMaxMs: 1600,
  /**
   * The chance a look brings a blink with it. At most one look in four may
   * (critic, round 5: every look hid behind a blink); about one in eight does.
   */
  blinkWithLook: 0.13,
  /**
   * Round 8: when a look does bring a blink, the blink comes first and the
   * eyes move as the lids open, the way the reel's does (lids down, lids up,
   * then the eyes are somewhere new). The move waits this long after the
   * blink starts: the length of an ordinary blink.
   */
  blinkLeadMs: 64,
  /**
   * The same spot is looked at no more than `spotMax` times in any
   * `spotWindowMs`. Round 7's lesson berry went back to the answer tray six
   * times in thirty seconds (critic). Two looks count as the same spot when
   * they land within `spotGrain` of a full look of each other. And a look at
   * a real thing lands somewhere inside it, not always on its exact middle:
   * up to `spotSpread` of its width and height either side.
   * The window is thirty seconds and a little over the longest look, so that
   * someone timing any thirty seconds never catches a third (a look already
   * under way when they start counts for them too).
   */
  spotMax: 2,
  spotWindowMs: 34000,
  spotGrain: 0.18,
  spotSpread: 0.3,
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
  /** And this long after the boot loader's berry has landed on it, so the landing and the wave are two beats (round 10). */
  helloAfterBootMs: 380,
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
 * One follow's own spring: how long it takes, how far past its target it
 * runs (1 is not at all), when in that time it is at the top of its swing,
 * and whether it sets off gently (`soft`) or at once.
 */
export interface GazeSpring {
  readonly ms: number;
  readonly overshoot: number;
  readonly peakAt: number;
  readonly soft: boolean;
}

/** The follow for one full look with no roll: the numbers every follow had in round 7. The boot loader's berry still uses it. */
const FULL_LOOK_SPRING: GazeSpring = Object.freeze({ ms: VIVID_GAZE.followMs, overshoot: VIVID_GAZE.followOvershoot, peakAt: VIVID_GAZE.followPeakAt, soft: false });

/**
 * The spring for a look that moves the eyes `distance` (in full looks: 0 is
 * no move, 2 is right across the face), with a `roll` in [0, 1) for the
 * difference between one follow and the next (VIVID_GAZE, round 8). A longer
 * move takes longer and swings further past.
 */
export function gazeSpring(distance: number, roll: number): GazeSpring {
  const { followShortMs, followLongMs, followOvershootMin, followOvershoot, followVary } = VIVID_GAZE;
  const far = Math.max(0, Math.min(1, distance / 2));
  const swing = Math.max(0, Math.min(1, distance));
  const vary = 1 + followVary * (roll * 2 - 1);
  // A second number out of the same roll, so the time and the swing do not vary together.
  const vary2 = 1 + followVary * ((((roll * 7.31) % 1) * 2) - 1);
  return {
    ms: Math.round((followShortMs + (followLongMs - followShortMs) * far) * vary),
    overshoot: 1 + (followOvershootMin - 1 + (followOvershoot - followOvershootMin) * swing) * vary2,
    peakAt: VIVID_GAZE.followSoftPeakAt,
    soft: true,
  };
}

/**
 * How far the body has followed the eyes, `ms` after the eyes moved from a
 * look of `from` to a look of `to` (both -1 to 1). It waits
 * `followDelayMs`, then over the spring's time runs past `to` by the
 * spring's overshoot and settles back onto it. With no spring given it is
 * the follow for one full look.
 */
export function gazeFollowAt(from: number, to: number, ms: number, spring: GazeSpring = FULL_LOOK_SPRING): number {
  const t = Math.max(0, Math.min(1, (ms - VIVID_GAZE.followDelayMs) / spring.ms));
  const over = spring.overshoot;
  const peak = spring.peakAt;
  let k: number;
  if (t < peak) {
    // Out to the overshoot, slowing into its top: at once and quick at first, or (soft) setting off gently.
    const u = t / peak;
    k = over * (spring.soft ? 0.5 - 0.5 * Math.cos(Math.PI * u) : 1 - (1 - u) * (1 - u));
  } else {
    // Back from the overshoot to rest on the target, soft at both ends.
    const u = (t - peak) / (1 - peak);
    k = over + (1 - over) * (u * u * (3 - 2 * u));
  }
  return from + (to - from) * k;
}

/**
 * How far the face layer and the eyes slide at a full look, in the drawing's
 * units. The same at every size since round 6: sideways 6.5 units, which is
 * 14 percent of the body, 3.7 px at 36 px and 16 px at 160; up and down 2.4
 * units since round 10, 6 px at 160.
 */
export function gazeUnitsAt(_sizePx: number): { readonly face: number; readonly pupil: number; readonly faceY: number; readonly pupilY: number } {
  const { faceUnits, pupilUnits, verticalScale } = VIVID_GAZE;
  // Up and down is a smaller move than sideways (round 10, VIVID_GAZE.verticalScale).
  return { face: faceUnits, pupil: pupilUnits, faceY: faceUnits * verticalScale, pupilY: pupilUnits * verticalScale };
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
  | "screenOpen"
  | "guessLocked";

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
    case "guessLocked":
      return "nod";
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
