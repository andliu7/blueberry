/**
 * The flat berry. Imported from the sibling repo's blueberry-mark.tsx per
 * docs/INHERITED-DECISIONS.md D4: the mascot is imported, never rebuilt.
 *
 * Three edits from the original, all mechanical: the `cn` helper is replaced by
 * string concatenation because this app does not carry clsx, the `loved` hearts
 * variant is dropped because nothing in this shell presses the mark, and the
 * three internal SVG ids are now per instance instead of document global. The
 * third is a bug fix and CostumeDefs below records what it fixes and how it was
 * measured. The art and the mood CSS contract (`.bb-eyes[data-mood]` in
 * mascot.css) are unchanged, so a student sees the same character.
 *
 * COSTUMES, added 2026-08-27 for docs/MASCOT.md's fourth axis. Everything the
 * costume draws is additive: no existing path moved, and with no `costume` prop
 * the emitted SVG is byte for byte what it was. Two layers, because half of
 * them are worn and half are carried: `CostumeBehind` renders before the body
 * circle (a pack, a cape) and `CostumeFront` after the face (goggles, a bow, a
 * loupe, stripes, a cap). Nothing is drawn inside x 17..47 by y 28..47, which
 * is the face, because a costume that covers the eyes has deleted the mood.
 *
 * WHY THE ART IS LITERAL HEX AND NOT THEME TOKENS. The berry itself is a fixed
 * blue gradient in both themes, because it is an illustration of a character
 * rather than a piece of chrome; a lab coat that went dark in dark mode would
 * be a different character at night. Contrast tokens govern text and interface
 * marks, and the badge in Berry.tsx is exactly that, so the badge uses them and
 * the clothes do not. Each colour below is picked to clear roughly 3:1 against
 * the berry's own blue so the silhouette survives at 40px.
 *
 * THE WIGGLE. A costume CHANGE tilts the costume layer 0, 4, -3, 0 degrees
 * over 300ms about the berry's centre (bloom-costumes.css, COSTUME_WIGGLE in
 * bloomMotion.ts); the body and face hold still, so the mood never moves.
 * The two layers are wrapped in a `<g>` only when a costume is worn, so the
 * no-costume SVG is still byte for byte the original.
 *
 * SIZE BUDGET. Each costume is under fifteen drawn elements and every stroke is
 * at least 1.5 viewBox units, which is about one device pixel at the 40px size
 * the tab rail and the notification thumbnail use.
 */

import { lazy, Suspense, useId, useState, type ReactNode } from "react";
import type { BerryCostume } from "./berryCostume";
import type { BerryMood } from "./berryMood";
import type { BloomHat } from "./bloomHats";
import { VIVID_FACE, eyeGeometry, spiralPath, type EyeSize } from "./bloomVivid";
import "./bloom-costumes.css";

// React.lazy: the hat drawings download the first time a berry wears one.
const HatArt = lazy(() => import("./hats/HatArt"));

const LOBE =
  "M0 -11 C2.8 -6.7 3.7 -2.8 2.6 0 C1.6 2.2 -1.6 2.2 -2.6 0 C-3.7 -2.8 -2.8 -6.7 0 -11 Z";

/* The wardrobe palette. Warm and light against the berry's cool blue. */
const CLOTH = "#f4f2ec";
const CLOTH_SHADE = "#d8d3c8";
const INK = "#241f7a";
const TWEED = "#a97d3e";
const TAN = "#cba36a";
const PACK = "#b45309";
const WHISTLE = "#f0a02a";
const CAP = "#7c3aed";

/**
 * One clip path, stopping a costume at the berry's edge.
 *
 * THE IDS ARE PER INSTANCE NOW, and this is a bug fix rather than a tidy up.
 * The imported original emitted `bb-berry`, `bb-calyx` and `bb-body-clip` as
 * document global ids, on the reasoning that several marks on one page emit the
 * same id and the browser resolves every reference to the first, which is
 * harmless while all copies are identical.
 *
 * It is not harmless when the FIRST copy is inside a `display: none` subtree.
 * Chrome does not build a paint server for a resource in a subtree that is not
 * rendered, so `fill={`url(#${berryId})`}` resolves to nothing and the shape paints
 * nothing. The shell has exactly that arrangement: the left rail's mark is
 * `hidden md:flex`, so on any viewport under 768px the first `bb-berry` in the
 * document is hidden and EVERY berry in the app renders as a bodyless face.
 * Measured on a two SVG reduction in the same headless Chrome the captures use,
 * and visible in the phone frames of the P3 capture, where Bloom in the header
 * and Bloom on the pathway were both hollow.
 *
 * `useId` gives each instance its own suffix, so no mark can depend on whether
 * another one happens to be visible. React's own hook rather than a counter,
 * because a counter differs between the server render and the client one.
 */
function CostumeDefs({ clipId }: { readonly clipId: string }) {
  return (
    <clipPath id={clipId}>
      <circle cx="32" cy="34" r="23" />
    </clipPath>
  );
}

/**
 * The window a vivid berry's face is seen through (round 10): a circle a
 * little inside the body's outline. The eyes slide right off the face in the
 * wave's duck, and cut at the outline itself they showed as black notches in
 * the silhouette (critic: holes, or feet). Cut two units inside it, they go
 * out of sight behind a rim of the body's own blue and the outline is never
 * touched. Nothing on the face reaches this far in any ordinary look.
 */
const FACE_WINDOW_R = 21;
function FaceWindow({ clipId }: { readonly clipId: string }) {
  return (
    <clipPath id={clipId}>
      <circle cx="32" cy="34" r={FACE_WINDOW_R} />
    </clipPath>
  );
}

/** Worn behind the berry. Rendered before the body so the body occludes it. */
function CostumeBehind({ costume }: { readonly costume: BerryCostume }) {
  switch (costume) {
    case "backpack":
      return null;
    case "cape":
      return (
        <g className="bb-costume">
          <path
            d="M13 25 Q3 44 10 61 Q32 53 54 61 Q61 44 51 25 Q32 34 13 25 Z"
            fill={CAP}
          />
          <path d="M13 25 Q32 34 51 25 Q32 30 13 25 Z" fill="#5b21b6" />
        </g>
      );
    default:
      return null;
  }
}

export type Goggles = "up" | "down";

/**
 * Goggles DOWN: worn over the eyes as two clear rims, so the eyes still show
 * through and the mood survives. The rims sit around the eye ellipses (23.5,33)
 * and (40.5,33) with a bridge and a strap, and the lens fill is nearly
 * transparent on purpose: a goggle that tints the eye deletes the mood, which
 * is the one rule the costume layer has.
 */
function GogglesDown() {
  return (
    <g>
      <path d="M11 33 Q10 28 16.5 27.5 M53 33 Q54 28 47.5 27.5" fill="none" stroke={INK} strokeWidth="2" strokeLinecap="round" />
      <ellipse cx="23.5" cy="33.5" rx="7" ry="7.4" fill="#bdefff" opacity="0.18" />
      <ellipse cx="40.5" cy="33.5" rx="7" ry="7.4" fill="#bdefff" opacity="0.18" />
      <ellipse cx="23.5" cy="33.5" rx="7" ry="7.4" fill="none" stroke={INK} strokeWidth="1.9" />
      <ellipse cx="40.5" cy="33.5" rx="7" ry="7.4" fill="none" stroke={INK} strokeWidth="1.9" />
      <path d="M30.5 33.5 H33.5" stroke={INK} strokeWidth="1.9" strokeLinecap="round" />
    </g>
  );
}

/** Worn in front. Rendered after the face, so it never hides the eyes. */
function CostumeFront({ costume, goggles, clipId }: { readonly costume: BerryCostume; readonly goggles: Goggles; readonly clipId: string }) {
  switch (costume) {
    case "labcoat":
      return (
        <g className="bb-costume">
          {/* The coat, a hem with a V opening, cut to the berry's outline. */}
          <g clipPath={`url(#${clipId})`}>
            <path d="M6 50 H26 L32 56 L38 50 H58 V62 H6 Z" fill={CLOTH} />
          </g>
          {goggles === "down" ? <GogglesDown /> : null}
          <path
            d="M26 50 L32 56 L38 50"
            fill="none"
            stroke={CLOTH_SHADE}
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          {/* Goggles, pushed up onto the forehead. Idle, not working. */}
          {goggles === "up" ? (
            <g>
              <path
                d="M12 27 Q13 22 18.5 21.5 M52 27 Q51 22 45.5 21.5"
                fill="none"
                stroke={INK}
                strokeWidth="2"
                strokeLinecap="round"
              />
              <ellipse cx="24" cy="23.5" rx="5.4" ry="3.9" fill="#bdefff" opacity="0.85" stroke={INK} strokeWidth="1.8" />
              <ellipse cx="40" cy="23.5" rx="5.4" ry="3.9" fill="#bdefff" opacity="0.85" stroke={INK} strokeWidth="1.8" />
              <path d="M29.4 23.5 H34.6" stroke={INK} strokeWidth="1.8" strokeLinecap="round" />
            </g>
          ) : null}
        </g>
      );
    case "tweed":
      return (
        <g className="bb-costume">
          <path d="M32 51 L23.5 46.5 L23.5 55.5 Z" fill={TWEED} />
          <path d="M32 51 L40.5 46.5 L40.5 55.5 Z" fill={TWEED} />
          <circle cx="32" cy="51" r="2.4" fill="#7a5626" />
          {/* The pointer, held out to the side and away from the face. */}
          <path d="M47 48 L61 27" stroke="#5b4327" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="61" cy="26.5" r="1.9" fill={CLOTH} />
        </g>
      );
    case "trench":
      return (
        <g className="bb-costume">
          <g clipPath={`url(#${clipId})`}>
            <rect x="6" y="49" width="52" height="4.6" fill={TAN} />
          </g>
          <rect x="29" y="48.4" width="6" height="5.8" rx="1.2" fill="#8a6a3f" />
          <path d="M14 45 L24.5 43 L20.5 54 Z" fill={TAN} />
          <path d="M50 45 L39.5 43 L43.5 54 Z" fill={TAN} />
          {/* The loupe, held clear of the berry so the ring reads as a ring. */}
          <circle cx="50" cy="24" r="6.2" fill="#e8f6ff" opacity="0.9" stroke={INK} strokeWidth="2.2" />
          <path d="M54.6 28.6 L59.5 34" stroke={INK} strokeWidth="2.6" strokeLinecap="round" />
        </g>
      );
    case "backpack":
      // A waist bag on the viewer's right hip (Bloom's left). A thin dark
      // belt crosses the belly low, clipped to the body, and runs into a whole
      // pouch drawn on top and NOT clipped, so the pouch hangs off the body
      // edge like a sticker mascot's bag. Everything is at or below y 50
      // (the smile ends by y 47), so no eye or smile is ever covered.
      return (
        <g className="bb-costume">
          <g clipPath={`url(#${clipId})`}>
            {/* The strap: a pale band with a dark edge, sagging low across the belly to the pouch on the right. */}
            <path d="M4 50.5 Q22 61 46 56" fill="none" stroke="#3b1d06" strokeWidth="7.4" strokeLinecap="butt" />
            <path d="M4 50.5 Q22 61 46 56" fill="none" stroke="#e8c38a" strokeWidth="5" strokeLinecap="butt" />
            <path d="M4 49.3 Q22 59.6 46 54.6" fill="none" stroke="#fff3d6" strokeWidth="0.9" opacity="0.8" />
            <path d="M4 52 Q22 62.4 46 57.4" fill="none" stroke="#8a4a14" strokeWidth="0.9" strokeDasharray="2 1.6" />
          </g>
          <path d="M38 53 Q38 50.4 41 50.4 H55 Q58 50.4 58 53 V60 Q58 63.4 54.6 63.4 H41.4 Q38 63.4 38 60 Z" fill={PACK} stroke="#3b1d06" strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M39 53 Q39 51.4 41 51.4 H55 Q57 51.4 57 53 V55.4 Q48 59 39 55.4 Z" fill="#d9792a" />
          <path d="M39 55.4 Q48 59 57 55.4" fill="none" stroke="#3b1d06" strokeWidth="1.3" strokeLinecap="round" />
          <rect x="45" y="56.2" width="6" height="5" rx="1.2" fill={WHISTLE} stroke="#3b1d06" strokeWidth="1" />
          <circle cx="48" cy="58.7" r="0.9" fill="#3b1d06" />
        </g>
      );
    case "referee":
      return (
        <g className="bb-costume">
          <g clipPath={`url(#${clipId})`}>
            <rect x="6" y="46" width="52" height="16" fill={CLOTH} />
            <rect x="17" y="46" width="5" height="16" fill="#2a2724" />
            <rect x="29.5" y="46" width="5" height="16" fill="#2a2724" />
            <rect x="42" y="46" width="5" height="16" fill="#2a2724" />
          </g>
          {/* The whistle hangs off to the side. Neutral: it does not cheer. */}
          <path d="M40 44 Q47 44 49.5 47.5" fill="none" stroke={CLOTH_SHADE} strokeWidth="1.6" />
          <circle cx="51" cy="50" r="3.8" fill={WHISTLE} />
          <rect x="53.6" y="48.4" width="4.6" height="3.2" rx="1.4" fill={WHISTLE} />
        </g>
      );
    case "nightcap":
      return (
        <g className="bb-costume">
          <path d="M16 21 Q20 5 33 5 Q47 5 48 15 Q42 21 32 21.5 Q22 22 16 21 Z" fill={CAP} />
          <path d="M47.5 12 Q58 15 55.5 24" fill="none" stroke={CAP} strokeWidth="4" strokeLinecap="round" />
          <circle cx="55" cy="26" r="3.6" fill={CLOTH} />
          <path d="M15 18 Q32 26 49 13 L50.5 18 Q32 32 14.5 23 Z" fill={CLOTH} />
        </g>
      );
    case "cape":
      // Nothing in front. Two tries at a collar both failed a zoomed read: a
      // band across the brow became a headband, and shoulder ties beside the
      // eyes became ears. The cape behind the body already reads as a cape,
      // and the cheapest fix for a mark that reads wrong is to not draw it.
      return null;
    default: {
      const unreachable: never = costume;
      return <>{unreachable}</>;
    }
  }
}

/**
 * The game berry's face since round 6, drawn from VIVID_FACE (bloomVivid.ts):
 * tall rounded capsule eyes in the size asked for (the owner chose larger than
 * the reel's), and every other eye shape built from the same size on the same
 * two centres, plus the short dash the eyes become mid blink. The class names
 * are the same as the classic face's, so every mood and reaction rule in the
 * stylesheets still picks the right group; only the drawing differs. The boot
 * loader's berry wears these too (owner, 29 Dec 2026); the flat marks keep the classic face below.
 */
function ReelEyes({ size, irisId }: { readonly size: EyeSize; readonly irisId: string }) {
  const { L, R, Y, w, h, k } = eyeGeometry(size);
  // Strokes thicken with the eye, a little less than in step, so a big face is not heavy.
  const stroke = (base: number) => +(base * Math.sqrt(k)).toFixed(2);
  // The open eye (round 11): one solid pill, dark with a warm glow along its bottom edge, and a
  // white glint top left with a tiny second one lower right (VIVID_FACE.eye). No white of the eye.
  const look = VIVID_FACE.eye;
  const eye = (cx: number) => <rect x={cx - w / 2} y={Y - h / 2} width={w} height={h} rx={w / 2} fill={`url(#${irisId})`} />;
  const glint = (cx: number) => <circle className="bb-eye-glint" cx={cx - w * look.glintLeft} cy={Y - h * look.glintUp} r={w * look.glintR} fill={look.glint} />;
  const glint2 = (cx: number) => (
    <circle className="bb-eye-glint bb-eye-glint--small" cx={cx + w * look.glint2Right} cy={Y + h * look.glint2Down} r={w * look.glint2R} fill={look.glint} opacity={look.glint2Opacity} />
  );
  // The squeeze and the grumpy lines reach this far either side of an eye's centre.
  const half = w * 0.45 + 1.4;
  // The happy arches and the content arcs are narrower (round 8), so there is clear space between the two of them.
  const arcHalf = w * VIVID_FACE.arcHalf.ofEye + VIVID_FACE.arcHalf.plus;
  // An arc on one eye: from its left end, bowing through the middle, to its right end.
  const arc = (cx: number, endDy: number, midDy: number) => `M${cx - arcHalf} ${Y + endDy} Q${cx} ${Y + midDy} ${cx + arcHalf} ${Y + endDy}`;
  // The dizzy spiral: one smooth line wound out from the eye's centre (round 9). The same spiral at
  // every size; a berry under 64 px shows the cut of it with fewer turns, since 2.5 cannot fit there.
  const { spiral: swirl } = VIVID_FACE;
  // The brows of the wrong-answer face: a short line over each eye, its inner end the higher one.
  const { brow } = VIVID_FACE;
  const browY = Y - h / 2 - brow.above;
  const browPath = (cx: number, inner: 1 | -1) => `M${cx - inner * brow.half} ${browY + brow.rise / 2} L${cx + inner * brow.half} ${browY - brow.rise / 2}`;
  // The blink's dash: a little wider than the open eye.
  const dash = w + 1.8;
  // Squeeze, grumpy and cross reach as far as the open eye does.
  const reach = h * 0.37;
  const cross = h * 0.32;
  return (
    <>
      <g className="bb-eye-open">
        {eye(L)}
        {eye(R)}
        {glint(L)}
        {glint(R)}
        {glint2(L)}
        {glint2(R)}
      </g>
      <g className="bb-eye-kind" fill="none" stroke="#0b0b14" strokeWidth={stroke(2.2)} strokeLinecap="round">
        <path d={arc(L, h * 0.2, -h * 0.44)} />
        <path d={arc(R, h * 0.2, -h * 0.44)} />
      </g>
      <g fill="none" stroke="#0b0b14" strokeWidth={stroke(2.2)} strokeLinecap="round" strokeLinejoin="round">
        {/* The blink's dash, shown only on the two shut frames of a blink. */}
        <g className="bb-eye-dash" opacity="0" strokeWidth={stroke(1.9)}>
          <path d={`M${L - dash / 2} ${Y} H${L + dash / 2}`} />
          <path d={`M${R - dash / 2} ${Y} H${R + dash / 2}`} />
        </g>
        {/* Content: downward arcs, eyes closed. */}
        <g className="bb-eye-shut" opacity="0">
          <path d={arc(L, -h * 0.17, h * 0.44)} />
          <path d={arc(R, -h * 0.17, h * 0.44)} />
        </g>
        {/* Squeezed shut, the first poke: a > and a <. */}
        <g className="bb-eye-squeeze" opacity="0">
          <path d={`M${L - half * 0.85} ${Y - reach} L${L + half * 0.8} ${Y} L${L - half * 0.85} ${Y + reach}`} />
          <path d={`M${R + half * 0.85} ${Y - reach} L${R - half * 0.8} ${Y} L${R + half * 0.85} ${Y + reach}`} />
        </g>
        {/* Two slanted lines, the second poke. */}
        <g className="bb-eye-grumpy" opacity="0">
          <path d={`M${L - half} ${Y - reach * 0.85} L${L + half} ${Y + reach * 0.35}`} />
          <path d={`M${R + half} ${Y - reach * 0.85} L${R - half} ${Y + reach * 0.35}`} />
        </g>
        {/* Spirals, the dizzy face, each turning about its own eye's centre. One and a half turns under a
            line heavy enough to be 1.2 px or more at any size a berry is drawn (round 10); it does not
            thicken with the eye size like the other shapes. */}
        <g className="bb-eye-spiral bb-eye-spiral--full" opacity="0" strokeWidth={swirl.stroke}>
          <path d={spiralPath(L, Y, swirl.turns, swirl.radius)} style={{ transformOrigin: `${L}px ${Y}px` }} />
          {/* The second eye's is the mirror image of the first, so the pair is symmetrical (round 11). */}
          <path d={spiralPath(R, Y, swirl.turns, swirl.radius, true)} style={{ transformOrigin: `${R}px ${Y}px` }} />
        </g>
        {/* Under 64 px the dizzy eye is one clean glyph, a ring round a dot (round 11). A spiral three
            pixels across came out as two different letters, "6 G"; this is the same on both eyes. */}
        <g className="bb-eye-spiral bb-eye-spiral--small" opacity="0" strokeWidth={swirl.small.stroke}>
          <circle cx={L} cy={Y} r={swirl.small.ring} />
          <circle cx={R} cy={Y} r={swirl.small.ring} />
          <circle cx={L} cy={Y} r={swirl.small.dot} fill="#0b0b14" stroke="none" />
          <circle cx={R} cy={Y} r={swirl.small.dot} fill="#0b0b14" stroke="none" />
        </g>
        {/* The brows of the wrong-answer face, inner ends up. */}
        <g className="bb-eye-brow" opacity="0" strokeWidth={brow.stroke}>
          <path d={browPath(L, 1)} />
          <path d={browPath(R, -1)} />
        </g>
        {/* Crosses, the dizzy face on a small berry. */}
        <g className="bb-eye-cross" opacity="0" strokeWidth={stroke(2.6)}>
          <path d={`M${L - cross} ${Y - cross} L${L + cross} ${Y + cross} M${L + cross} ${Y - cross} L${L - cross} ${Y + cross}`} />
          <path d={`M${R - cross} ${Y - cross} L${R + cross} ${Y + cross} M${R + cross} ${Y - cross} L${R - cross} ${Y + cross}`} />
        </g>
      </g>
    </>
  );
}

/**
 * The part of a vivid berry that turns in a spin: the crown, the face and the
 * costume, turned about the body's centre by the angle the berry writes. A
 * plain mark gets no wrapper at all, so its drawing is unchanged.
 */
function TurnLayer({ on, children }: { readonly on: boolean; readonly children: ReactNode }) {
  return on ? <g className="bb-turn">{children}</g> : <>{children}</>;
}

/**
 * The layer that keeps a vivid berry's face square (round 8). The berry writes
 * a transform here, on the few frames it is needed, that undoes the body's
 * stretch and jelly lean for the face alone, so a face turning inside a
 * stretched body is never sheared and a face on a leaning body never goes
 * slanted (bloomVivid.ts, faceSquare). A plain mark gets no wrapper.
 */
function SquareFace({ on, children }: { readonly on: boolean; readonly children: ReactNode }) {
  return on ? <g className="bb-face-square">{children}</g> : <>{children}</>;
}

export function BlueberryMark({
  className = "",
  eyes = false,
  mood,
  costume,
  hat,
  goggles = "up",
  vivid = false,
  face = "classic",
  eyeSize = VIVID_FACE.size,
  pursed = false,
}: {
  readonly className?: string;
  readonly eyes?: boolean;
  readonly mood?: BerryMood;
  /** Cosmetic only. See berryCostume.ts: it never touches mood, behaviour or state. */
  readonly costume?: BerryCostume | undefined;
  /** The hat on its head. The caller has already asked hatFits (bloomHats.ts). */
  readonly hat?: BloomHat | undefined;
  /** Lab coat only: down over the eyes while working, up on the forehead when idle. */
  readonly goggles?: Goggles;
  /**
   * Draw the extra eye shapes the vivid reactions swap between (bloomVivid.ts)
   * and cut the eyes off at the body's edge, so they can slide off the face
   * during a duck. Only Berry.tsx passes it; every other mark is unchanged.
   */
  readonly vivid?: boolean;
  /**
   * Which face to draw. "reel" is the game berry's face since round 6 (small
   * tall capsule eyes, the blink's dash); only a vivid berry draws it. The
   * flat marks keep "classic", byte for byte.
   */
  readonly face?: "classic" | "reel";
  /** The game face's eye size (VIVID_FACE.sizes). Only the gallery asks for another; the default is the chosen one. */
  readonly eyeSize?: EyeSize;
  /** Lips pursed, for a whistle: a small round mouth in place of the smile. */
  readonly pursed?: boolean;
}) {
  const reel = vivid && face === "reel";
  // Per instance ids. See CostumeDefs above for the bug this fixes.
  const uid = useId();
  const berryId = `bb-berry${uid}`;
  const calyxId = `bb-calyx${uid}`;
  const clipId = `bb-body-clip${uid}`;
  const faceClipId = `bb-face-clip${uid}`;
  const tintId = `bb-tint${uid}`;
  const irisId = `bb-iris${uid}`;

  // THE COSTUME CHANGE WIGGLE (BLOOM-STATES-SPEC.md section 1E). React's
  // "adjust state while rendering" pattern: comparing the prop to the last one
  // seen during render, instead of in an effect, so the wiggle class is on the
  // very first frame of the new costume rather than one frame late. The first
  // costume a mark mounts with never wiggles; only a change does.
  const [worn, setWorn] = useState(costume);
  const [changes, setChanges] = useState(0);
  if (costume !== worn) {
    setWorn(costume);
    setChanges(changes + 1);
  }
  // A key that changes with `changes` remounts the costume layer so the animation replays on each change.
  const costumeLayer = changes > 0 ? "bb-costume-wiggle" : undefined;

  return (
    <svg viewBox="0 0 64 64" role="img" aria-label="Blueberry" className={`block ${className}`} style={hat === undefined ? undefined : { overflow: "visible" }} data-face={reel ? "reel" : undefined}>
      <defs>
        <radialGradient id={berryId} cx="33%" cy="27%" r="84%">
          <stop offset="0%" stopColor="#a8c6ff" />
          <stop offset="28%" stopColor="#3a66e0" />
          <stop offset="66%" stopColor="#1c3c9e" />
          <stop offset="100%" stopColor="#0a1a4f" />
        </radialGradient>
        <linearGradient id={calyxId} x1="0.3" y1="0" x2="0.7" y2="1">
          <stop offset="0%" stopColor="#2f5ad4" />
          <stop offset="100%" stopColor="#0f2462" />
        </linearGradient>
        {costume !== undefined ? <CostumeDefs clipId={clipId} /> : null}
        {vivid ? <FaceWindow clipId={faceClipId} /> : null}
        {reel ? (
          // The open eye's fill: dark for most of its height, a warm glow along the bottom edge (VIVID_FACE.eye).
          <linearGradient id={irisId} x1="0" y1="0" x2="0" y2="1">
            {VIVID_FACE.eye.stops.map(([at, colour]) => (
              <stop key={at} offset={`${at * 100}%`} stopColor={colour} />
            ))}
          </linearGradient>
        ) : null}
        {vivid ? (
          // The status tint's wash: the status colour at the body's foot, gone by a little over a third of the way up.
          <linearGradient id={tintId} x1="0" y1="1" x2="0" y2="0">
            <stop offset="0%" style={{ stopColor: "var(--vivid-hue)" }} stopOpacity="1" />
            <stop offset="16%" style={{ stopColor: "var(--vivid-hue)" }} stopOpacity="0.5" />
            <stop offset="38%" style={{ stopColor: "var(--vivid-hue)" }} stopOpacity="0" />
          </linearGradient>
        ) : null}
      </defs>

      {costume !== undefined ? (
        <TurnLayer on={vivid}>
          <g key={`behind${changes}`} className={costumeLayer}>
            <CostumeBehind costume={costume} />
          </g>
        </TurnLayer>
      ) : null}

      {/* The body and its shine never turn. In a vivid berry only the group
          after them (the crown, the face, the costume) turns in a spin, so
          the light stays on the top left the whole way round. */}
      <circle cx="32" cy="34" r="23" fill={`url(#${berryId})`} />
      <ellipse cx="19" cy="26" rx="6" ry="4.1" fill="#ffffff" opacity="0.26" transform="rotate(-30 19 26)" />

      {/* The status tint (round 8): a wash of the status colour over the body's
          bottom third, drawn here, straight after the body, so the crown, the
          eyes, the blush and the mouth are all on top of it. Round 7 laid it
          over the whole berry and it washed out the lower half of the eyes
          and the mouth. Round 11: it turns with the face in a spin (the
          stylesheet turns it by the same angle), so the colour stays under
          the chin all the way round; it used to stay at the bottom of the
          screen while the face went round above it. Invisible until the
          berry's stylesheet shows it for a status. */}
      {vivid ? <circle className="berry-vivid-tint" cx="32" cy="34" r="23" fill={`url(#${tintId})`} opacity="0" /> : null}

      <TurnLayer on={vivid}>
      <g fill={`url(#${calyxId})`} transform="translate(32 15.5) scale(1 0.62)">
        <path d={LOBE} />
        <path d={LOBE} transform="rotate(72)" />
        <path d={LOBE} transform="rotate(144)" />
        <path d={LOBE} transform="rotate(216)" />
        <path d={LOBE} transform="rotate(288)" />
        <circle r="3.6" fill="#14266e" />
      </g>

      {eyes ? (
        // The outer group never moves, so its clip stays on the body while the eyes inside it slide.
        <g clipPath={vivid ? `url(#${faceClipId})` : undefined}>
        <SquareFace on={vivid}>
        <g className="bb-eyes" data-mood={mood}>
          <g className="bb-blush" fill="#fb7185">
            <ellipse cx={reel ? 18.2 : 19.5} cy={reel ? 42.6 : 40} rx={reel ? 3.6 : 4.2} ry={reel ? 2.2 : 2.6} opacity="0.5" />
            <ellipse cx={reel ? 45.8 : 44.5} cy={reel ? 42.6 : 40} rx={reel ? 3.6 : 4.2} ry={reel ? 2.2 : 2.6} opacity="0.5" />
          </g>
          {reel ? <ReelEyes size={eyeSize} irisId={irisId} /> : null}
          {reel ? null : <>
          <g className="bb-eye-open">
            <ellipse cx="23.5" cy="33" rx="3.2" ry="5.7" fill="#0b0b14" />
            <ellipse cx="40.5" cy="33" rx="3.2" ry="5.7" fill="#0b0b14" />
            <ellipse cx="22.4" cy="30.4" rx="1" ry="1.5" fill="#ffffff" opacity="0.9" />
            <ellipse cx="39.4" cy="30.4" rx="1" ry="1.5" fill="#ffffff" opacity="0.9" />
          </g>
          <g className="bb-eye-kind" fill="none" stroke="#0b0b14" strokeWidth="2.5" strokeLinecap="round">
            <path d="M19.2 34.6 Q23.5 29.5 27.8 34.6" />
            <path d="M36.2 34.6 Q40.5 29.5 44.8 34.6" />
          </g>
          {vivid ? (
            // The five extra eye shapes. Each is invisible (opacity 0 on the
            // group itself) until the berry's stylesheet shows the one a
            // reaction asks for, so a swap is one frame and never a morph.
            <g fill="none" stroke="#0b0b14" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              {/* Content: downward arcs, eyes closed. */}
              <g className="bb-eye-shut" opacity="0">
                <path d="M19.2 31.8 Q23.5 36.9 27.8 31.8" />
                <path d="M36.2 31.8 Q40.5 36.9 44.8 31.8" />
              </g>
              {/* Squeezed shut, the first poke. */}
              <g className="bb-eye-squeeze" opacity="0">
                <path d="M20.4 29.4 L26.8 33 L20.4 36.6" />
                <path d="M43.6 29.4 L37.2 33 L43.6 36.6" />
              </g>
              {/* Two slanted lines, the second poke. */}
              <g className="bb-eye-grumpy" opacity="0">
                <path d="M19.4 30.4 L27.8 34.8" />
                <path d="M44.6 30.4 L36.2 34.8" />
              </g>
              {/* Spirals, the dizzy face: half circles of growing size joined end to end. */}
              <g className="bb-eye-spiral" opacity="0" strokeWidth="1.7">
                <path d="M23.5 33 a1.2 1.2 0 0 1 2.4 0 a2.4 2.4 0 0 1 -4.8 0 a3.6 3.6 0 0 1 7.2 0 a4.8 4.8 0 0 1 -9.6 0" />
                <path d="M40.5 33 a1.2 1.2 0 0 1 2.4 0 a2.4 2.4 0 0 1 -4.8 0 a3.6 3.6 0 0 1 7.2 0 a4.8 4.8 0 0 1 -9.6 0" />
              </g>
              {/* Crosses, the dizzy face on a small berry, where spirals blur: thick, and as wide as an open eye is tall. */}
              <g className="bb-eye-cross" opacity="0" strokeWidth="3">
                <path d="M19.7 29.2 L27.3 36.8 M27.3 29.2 L19.7 36.8" />
                <path d="M36.7 29.2 L44.3 36.8 M44.3 29.2 L36.7 36.8" />
              </g>
            </g>
          ) : null}
          </>}
          {pursed ? (
            // Pursed, whistling: a small round mouth where the smile was. In the face group, so it moves with the eyes.
            <ellipse className="bb-lips" cx="32" cy="45" rx="2.7" ry="3" fill="#0b0b14" />
          ) : (
            <path
              className="bb-smile"
              d={reel ? VIVID_FACE.mouth : "M26.5 42.4 Q32 46.2 37.5 42.4"}
              fill="none"
              stroke="#0b0b14"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
          )}
        </g>
        </SquareFace>
        </g>
      ) : null}

      {costume !== undefined ? (
        <g key={`front${changes}`} className={costumeLayer}>
          <CostumeFront costume={costume} goggles={goggles} clipId={clipId} />
        </g>
      ) : null}
      {/* A tall hat stands above the drawing's own square, which is why the svg lets it show. */}
      {hat !== undefined ? (
        <g className="bb-hat">
          <Suspense fallback={null}>
            <HatArt hat={hat} />
          </Suspense>
        </g>
      ) : null}
      </TurnLayer>
    </svg>
  );
}
