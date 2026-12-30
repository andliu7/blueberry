/**
 * The trainer screen's canvas: the molecules, the annotations, the gesture,
 * the records, the replay, and the win's bond change. One SVG, no pan, no
 * zoom, no carry; the screen's job is the five-piece loop, and every gesture
 * this canvas takes goes straight into the interaction machine.
 *
 * WHAT DRAWS WHAT. The canvas never learns the question's kind. It takes two
 * answers, which TrainerScreen resolves once from the kind and the student's
 * drag style setting (settings/arrowStyle.ts): `dragStyle` for what follows
 * the finger, `curvedArrows` for what a committed push rests as.
 *
 *   drag curved    ONE solid tapered arrow, head included, from the grabbed
 *                  electrons to the smoothed finger (engine/drag/smoothing),
 *                  or to the target once the machine snaps. Owner ruling of
 *                  30 Sep 2026: the head shows WHILE dragging; the earlier
 *                  "no head in flight" ruling is retired.
 *   drag dashed    The straight dashed guide WITH a head (owner ruling of
 *                  30 Sep 2026), to the finger or, snapped, to the landing.
 *   record         The arrow the student drew stays, full length, to the atom
 *                  or bond it was dropped on: the tapered curved arrow, or the
 *                  dashed arrow with its head. The WIN plays the bond change.
 *
 * THE FEEL, beat by beat, all presentation over what the machine and the
 * grader already decided (nothing here changes what commits or what grades):
 *   idle      every lone pair is drawn dark and is grabbable from the first
 *             frame; bond ends carry the joint-coloured handle.
 *   dragging  the snapped target gets a filled halo that throbs, and the
 *             arrow lands exactly where the push will.
 *   commit    the new record draws itself in (220 ms) and a ring leaves
 *             the landing. A push the chemistry refuses shakes off in amber.
 *   verdict   `marks`: on a miss the offending arrow turns the sheet's amber
 *             and the atom it hit is ringed, with a calm green halo on where
 *             those electrons belong; on a win every arrow turns green and
 *             holds before the bond change, while each pair travels its arrow.
 * Reduced motion: every beat renders its resting frame and nothing moves; a
 * win holds the green arrows, then cuts to the product (TrainerScreen).
 *
 * Lone pairs and hydrogens both come from engine/annotations/placement, one
 * allocation per atom, so nothing here renders bond-side and the hit target
 * for a lone pair is the dot the student can see.
 *
 * THE PATTERN, NAMED: pointer events are adapted to the machine's
 * PointerInput at this boundary (getScreenCTM keeps pixels and hit geometry
 * in one space), exactly as the trainer's DrawCanvas does; the machine owns
 * every decision about what a press means.
 */

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import type { AtomId, ElectronFlowArrow, MechanismStep } from "@blueberry/chem-core";
import {
  targetAtomId,
  targetKey,
  type InFlightGuide,
  type InteractionEvent,
  type MechanismDraft,
  type Point2,
} from "@blueberry/interaction";
import type { StepScene, SceneAtom } from "../../../render/layout/stepScene";
import { lerp, smoothstep } from "../../../render/layout/vec";
import { AtomSphere, BondCapsule, ChargeBadge, DepthDefs, SHADOW_FILTER_ID } from "../../../render/svg/depth";
import { createHitTester, atomCentre, atomRadius, bondIdFor, bondMidpoint, bowAwayFrom, mix as mixPx, pointerInputFrom, PX, rimPoint, sceneCentroid, toPx, type DrawTarget } from "../hitLayout";
import { TaperedArrow } from "./arrow/TaperedArrowSvg";
import { pairText } from "./pairText";
import { CANVAS_LABEL, KeyboardStops } from "./KeyboardStops";
import "./push.css";
import { createDragSmoother, type DragSmoother, type SmoothedArrow } from "./drag/smoothing";
import { replayArrows, type RecordedStep } from "./screenModel";
import { COMMITTED_MIN_CHORD_PX, committedArrowGeometry, labelled, methylOnMetal, targetAnchorPx, writtenHOnLeft, type AtomAnnotations, type CommittedArrowGeometry } from "./screenLayout";
import { mechanismColorVars } from "../../../render/mechanismColors";
import type { PolarBond, StepStereo, StereoBondMark } from "./question";
import { fillViewBox, medianBondUnits, type StageSize, type ViewRect } from "./stageArrange";

export interface TrainerCanvasProps {
  readonly step: MechanismStep;
  readonly scene: StepScene;
  /** Draw committed pushes as the tapered curved arrow; false is the arrowless record. */
  readonly curvedArrows: boolean;
  /** What follows the finger: the smoothed curved arc, or the straight dashed guide. */
  readonly dragStyle: "curved" | "dashed";
  /** Keep the records drawn over the win (the question kind's own curved record). Defaults to `curvedArrows`. */
  readonly keepRecordsOnWin?: boolean;
  /**
   * The verdict painted on the molecule, in the sheet's own colour: which
   * pushes to mark and how. Null when no verdict is up.
   */
  readonly marks?: CanvasMarks | null;
  /** Counts pushes the machine refused; each increment shakes one off where it was aimed. */
  readonly refusals?: number;
  readonly draft: MechanismDraft;
  readonly guide: InFlightGuide | null;
  readonly targets: readonly DrawTarget[];
  /** Placement-module annotations for the from state (the drawing surface). */
  readonly annotations: ReadonlyMap<AtomId, AtomAnnotations>;
  /** And for the to state, which is what the win rests on. */
  readonly toAnnotations: ReadonlyMap<AtomId, AtomAnnotations>;
  readonly dispatch: (event: InteractionEvent) => void;
  /** False once the stage is won or a replay is open: render only, take nothing. */
  readonly interactive: boolean;
  /** The win's bond change, 0 while drawing, driven once to 1 on completion. */
  readonly winT: number;
  /** Non-null while the replay is open: the canvas shows the recorded history. */
  readonly replay: {
    readonly recorded: readonly RecordedStep[];
    readonly scrub: number;
    /**
     * A look-back: the scrub runs one stretch PAST the record, and that last
     * stretch plays the bond change from the from state (every push drawn)
     * to the settled outcome. So scrub = recorded.length is the pushes, and
     * scrub = recorded.length + 1 is the won picture.
     */
    readonly settledAtEnd?: boolean;
  } | null;
  readonly reducedMotion: boolean;
  /**
   * Draw skeletal structures (lines, element letters only where a chemist
   * writes them, charges and lone pairs in their role colours) instead of
   * balls and capsules. The sandbox trainer sets it (owner rule: skeletal
   * structures everywhere). The hit targets do not change.
   */
  readonly skeletal?: boolean;
  /**
   * Nothing at rest points at the answer: no halos on the reaction centres and
   * no dimming of the lone pairs that are not a source in this step. The
   * sandbox sets it (owner rule: no giveaways).
   */
  readonly fair?: boolean;
  /** Polar bonds to mark with partial charges while drawing (skeletal only). */
  readonly polar?: readonly PolarBond[];
  /** The hint ladder's marks (hintLadder.ts): atoms ringed where the next arrow starts, and that arrow drawn faint. */
  readonly coach?: { readonly atoms: readonly AtomId[]; readonly arrow: ElectronFlowArrow | null } | null;
  /**
   * The sandbox's filled stage, px (stageArrange.ts). Present, the view box fits the atoms on screen now (the
   * start, gliding to the end on a win) at the stage's own shape, with the bond capped; absent, it fits both
   * states at once, as every other trainer always has.
   */
  readonly stage?: StageSize | null;
  /** Wedges and hashes to draw at the step's start and end (skeletal only). */
  readonly stereo?: StepStereo;
  /** What a screen reader says for a drawing that is only looked at. */
  readonly label?: string;
}

/** A verdict on the molecule: `good` is the win's green, `near` the miss sheet's amber (never red). */
export interface CanvasMarks {
  readonly tone: "good" | "near";
  readonly arrowIds: readonly string[];
  /** On a miss: authored arrows whose landing gets a calm halo, "these electrons go here". */
  readonly hints?: readonly ElectronFlowArrow[];
}

const TONE_COLOUR: Record<CanvasMarks["tone"], string> = { good: "var(--good)", near: "var(--not-requested)" };

/** One empty list, so the keyboard layer is not rebuilt on every pointer move. */
const NO_POLAR: readonly PolarBond[] = [];

/** How long a fresh record takes to draw itself in. Under the 250 ms a commit may take to feel instant. */
const COMMIT_MS = 220;

/**
 * Margin around the atoms in the view box. 44 rather than the old 64: the
 * canvas is width-bound on a phone, so every unit here is molecule size
 * lost, and round two measured ours at about a third of the reference's
 * scale. 44 still clears an atom's lone pairs (radius + 7, plus the dot)
 * and its charge badge at the edge; hit circles only grow with the scale.
 */
const PAD = 44;

/**
 * Margin around a bare carbon (no letter, no lone pairs, no charge) on the sandbox's filled stage: room for a
 * line cap and the wide end of a wedge, which is all that is drawn past its point.
 */
const BARE_PAD = 16;
/** And of an atom with a partial charge written beside it. */
const DELTA_PAD = 60;

/** Expose drop sites for the capture script, same family as __blueberryTargets. */
const EXPOSE_TARGETS = new URLSearchParams(window.location.search).get("targets") === "1";

declare global {
  interface Window {
    __pilotTargets?: readonly DrawTarget[];
  }
}

export function TrainerCanvas({
  step,
  scene,
  curvedArrows,
  dragStyle,
  keepRecordsOnWin = curvedArrows,
  marks = null,
  refusals = 0,
  draft,
  guide,
  targets,
  annotations,
  toAnnotations,
  dispatch,
  interactive,
  winT,
  replay,
  reducedMotion,
  skeletal = false,
  fair = false,
  polar = NO_POLAR,
  coach = null,
  stage = null,
  stereo,
  label = "The drawing",
}: TrainerCanvasProps) {
  const curvedDrag = dragStyle === "curved";
  const svgRef = useRef<SVGSVGElement>(null);
  const centroid = useMemo(() => sceneCentroid(scene), [scene]);

  // Replay looks at the from state; the win tween owns t otherwise.
  const t =
    replay !== null
      ? replay.settledAtEnd === true
        ? Math.min(1, Math.max(0, replay.scrub - replay.recorded.length))
        : 0
      : winT;
  const glide = smoothstep(0.15, 0.85, t);

  const posOf = useCallback(
    (atom: SceneAtom): Point2 => toPx(glide <= 0 ? atom.from.pos : lerp(atom.from.pos, atom.to.pos, glide)),
    [glide],
  );
  const atomById = useMemo(() => new Map(scene.atoms.map((atom) => [atom.id, atom])), [scene]);
  const centreOf = useCallback(
    (id: AtomId): Point2 => {
      const atom = atomById.get(id);
      return atom === undefined ? centroid : posOf(atom);
    },
    [atomById, posOf, centroid],
  );

  /* ---------------- pointer adapter ---------------- */

  const toInput = (event: ReactPointerEvent<SVGSVGElement>) => pointerInputFrom(svgRef.current, event);

  /* ---------------- the drag smoother (curved arrows only) ---------------- */

  const smootherRef = useRef<DragSmoother | null>(null);
  const smoothedRef = useRef<SmoothedArrow | null>(null);
  const guideAnchorPx = guide === null ? null : (targetAnchorPx(step, scene, annotations, guide.anchor) ?? guide.from);
  const guideKey = guide === null ? null : targetKey(guide.anchor);
  const smootherKeyRef = useRef<string | null>(null);
  useEffect(() => {
    if (!curvedDrag || guide === null || guideAnchorPx === null) {
      smootherRef.current = null;
      smoothedRef.current = null;
      smootherKeyRef.current = null;
      return;
    }
    if (smootherKeyRef.current !== guideKey || smootherRef.current === null) {
      const smoother = createDragSmoother(guideAnchorPx, centroid);
      smoothedRef.current = smoother.push({ x: guide.to.x, y: guide.to.y, tMs: performance.now() });
      smootherRef.current = smoother;
      smootherKeyRef.current = guideKey;
    }
    // The guide object changes identity every move; the smoother must not.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [curvedDrag, guideKey, guideAnchorPx?.x, guideAnchorPx?.y]);

  // Skeletal only: what the mouse is resting on, and the atom the student asked about by tapping it.
  const [hovered, setHovered] = useState<string | null>(null);
  const [asked, setAsked] = useState<AtomId | null>(null);
  const hitTester = useMemo(() => createHitTester(() => targets), [targets]);
  const targetUnder = (pointer: NonNullable<ReturnType<typeof toInput>>) =>
    hitTester.hitTest({ point: pointer.point, pointerType: pointer.pointerType, armedSource: null }).primary;

  const onPointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    const pointer = toInput(event);
    if (pointer === null) return;
    if (skeletal) {
      const under = draft.armed === null ? targetUnder(pointer) : null;
      setAsked(under !== null && under.kind === "atom" ? (now) => (now === under.atomId ? null : under.atomId) : null);
      setHovered(null);
    }
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Capture is a nicety; the press is not.
    }
    dispatch({ kind: "pointerDown", pointer });
  };
  const onPointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    const pointer = toInput(event);
    if (pointer === null) return;
    if (curvedDrag && smootherRef.current !== null) {
      // Pushed BEFORE the dispatch so the render the dispatch triggers reads
      // this frame's arc, not last frame's.
      smoothedRef.current = smootherRef.current.push({
        x: pointer.point.x,
        y: pointer.point.y,
        tMs: pointer.timestampMs,
      });
    }
    if (skeletal && pointer.pointerType === "mouse") {
      const under = draft.armed === null ? targetUnder(pointer) : null;
      setHovered(under !== null && (under.kind === "lonePair" || under.kind === "bondEndHandle") ? targetKey(under) : null);
    }
    dispatch({ kind: "pointerMove", pointer });
  };
  const onPointerUp = (event: ReactPointerEvent<SVGSVGElement>) => {
    const pointer = toInput(event);
    if (pointer === null) return;
    dispatch({ kind: "pointerUp", pointer });
  };
  const onPointerCancel = (event: ReactPointerEvent<SVGSVGElement>) => {
    const pointer = toInput(event);
    if (pointer === null) return;
    dispatch({ kind: "pointerCancel", pointer });
  };

  useEffect(() => {
    if (EXPOSE_TARGETS) window.__pilotTargets = targets;
  }, [targets]);

  /* ---------------- view box over both endpoints ---------------- */

  const fillBoxes = useMemo(() => {
    if (stage === null) return null;
    // The bond cap is measured on the drawing's own bonds: generated coordinates are not one unit per bond.
    const bondUnits = medianBondUnits(
      scene.bonds
        .filter((b) => b.phase !== "forming")
        .map((b) => {
          const p = atomById.get(b.a);
          const q = atomById.get(b.b);
          return p === undefined || q === undefined ? 0 : Math.hypot(p.from.pos.x - q.from.pos.x, p.from.pos.y - q.from.pos.y) * PX;
        })
        .filter((n) => n > 0),
    );
    const marked = new Set(polar.flatMap((mark) => [mark.pos, mark.neg]));
    const boxOf = (side: "from" | "to"): ViewRect => {
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const atom of scene.atoms) {
        const q = toPx(atom[side].pos);
        // Only an atom with something drawn past its point (a letter, lone pairs, a charge) needs the full
        // margin; a bare carbon is the end of a line. A uniform margin left about two fifths of the phone's
        // width as padding beside the ethyl end of 2-bromobutane.
        const bare =
          atom.element === "C" &&
          !(skeletal && methylOnMetal(scene, atom.id, side)) &&
          (side === "from" ? atom.fromLonePairs === 0 && atom.fromCharge === 0 : atom.toLonePairs === 0 && atom.toCharge === 0);
        // A partial charge is written past the atom, so the frame leaves room for it (29 Dec critic: one touched the edge).
        const pad = side === "from" && marked.has(atom.id) ? DELTA_PAD : bare ? BARE_PAD : PAD;
        minX = Math.min(minX, q.x - pad);
        maxX = Math.max(maxX, q.x + pad);
        minY = Math.min(minY, q.y - pad);
        maxY = Math.max(maxY, q.y + pad);
      }
      return fillViewBox({ x: minX, y: minY, w: maxX - minX, h: maxY - minY }, 0, stage, bondUnits);
    };
    return { from: boxOf("from"), to: boxOf("to") };
  }, [scene, stage, atomById, polar, skeletal]);

  const staticViewBox = useMemo(() => {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const atom of scene.atoms) {
      for (const p of [atom.from.pos, atom.to.pos]) {
        const q = toPx(p);
        minX = Math.min(minX, q.x);
        maxX = Math.max(maxX, q.x);
        minY = Math.min(minY, q.y);
        maxY = Math.max(maxY, q.y);
      }
    }
    return `${minX - PAD} ${minY - PAD} ${maxX - minX + 2 * PAD} ${maxY - minY + 2 * PAD}`;
  }, [scene]);
  // The filled stage's camera rides the same glide as the atoms, so the product arrives centred.
  const viewBox =
    fillBoxes === null
      ? staticViewBox
      : (() => {
          const a = fillBoxes.from;
          const b = fillBoxes.to;
          const k = glide;
          const m = (p: number, q: number) => p + (q - p) * k;
          return `${m(a.x, b.x)} ${m(a.y, b.y)} ${m(a.w, b.w)} ${m(a.h, b.h)}`;
        })();

  /* ---------------- what the records show right now ---------------- */

  const shown = useMemo(() => {
    if (replay !== null) return replayArrows(replay.recorded, Math.min(replay.scrub, replay.recorded.length));
    return { full: draft.arrows, animating: [] as readonly { readonly arrow: ElectronFlowArrow; readonly t: number }[] };
  }, [replay, draft.arrows]);

  const armedTarget = draft.armed?.target;
  const sourcePairAtoms = useMemo(
    () => step.arrows.flatMap((arrow) => (arrow.source.kind === "lonePair" ? [arrow.source.atomId] : [])),
    [step],
  );
  // Which lone pair each committed push actually left from. The arrow names
  // only the atom, so the canvas remembers the pair that was armed at the
  // commit and the record starts where the student's finger did (round four
  // critic: the saved tail jumped 33 px to the pair facing the target).
  // Refs, not state: remembering must not re-render anything.
  const grabbedRef = useRef(new Map<string, number>());
  const lastArmedRef = useRef<typeof armedTarget>(undefined);
  if (armedTarget !== undefined) lastArmedRef.current = armedTarget;
  const geometryOf = (arrow: ElectronFlowArrow) => committedArrowGeometry(step, scene, annotations, arrow, centroid, grabbedRef.current.get(arrow.id), skeletal);

  // What the student is holding, for the skeletal drawing: which bond turns dashed, and where the line to the finger starts.
  const pull: Pull | null = (() => {
    if (!skeletal || !interactive || armedTarget === undefined) return null;
    if (armedTarget.kind === "bondEndHandle") {
      const drawn = scene.bonds.find((b) => b.phase !== "forming" && bondIdFor(step, b.a, b.b) === armedTarget.bondId);
      if (drawn === undefined) return null;
      const near = armedTarget.atomId as AtomId;
      const far = drawn.a === near ? drawn.b : drawn.a;
      return { bond: [near, far], from: rimPoint(centreOf(near), guide?.to ?? centreOf(far), atomById.get(near)?.element === "C" ? 4 : 17), moving: guide !== null };
    }
    return guideAnchorPx === null ? null : { bond: null, from: guideAnchorPx, moving: true };
  })();

  const annotationSide: "from" | "to" | "none" =
    (replay !== null && replay.settledAtEnd !== true) || t < 0.25 ? "from" : t > 0.75 ? "to" : "none";
  const annotationOpacity =
    annotationSide === "from" ? Math.max(0, 1 - t * 4) : annotationSide === "to" ? Math.min(1, (t - 0.75) * 4) : 0;
  const liveAnnotations = annotationSide === "to" ? toAnnotations : annotations;

  // Records are drawn on the FROM geometry. A resonance find barely moves an
  // atom, so its arrows stay over the win; a reaction's atoms travel, and an
  // arrow left behind points into empty space (measured with the curved
  // setting on the SN2: the arrow hung where the bromine had been). So only
  // the kind's own curved record stays; every other record fades as the
  // bond change plays and the travelling pairs carry the consequence.
  const recordFade = curvedArrows && keepRecordsOnWin ? 1 : Math.max(0, 1 - t * 1.6);

  /* ---------------- the commit beat ---------------- */

  // A push that just committed draws itself in over COMMIT_MS instead of
  // appearing whole, and a ring leaves its landing. The set of ids seen so
  // far lives in a ref (a value that survives renders without causing one),
  // so an undo or a fresh document does not replay the beat.
  const [fresh, setFresh] = useState<{ readonly id: string; readonly t: number } | null>(null);
  const [landed, setLanded] = useState<{ readonly id: string; readonly at: Point2 } | null>(null);
  const seenIdsRef = useRef<ReadonlySet<string>>(new Set(draft.arrows.map((arrow) => arrow.id)));
  useEffect(() => {
    const seen = seenIdsRef.current;
    const added = draft.arrows.find((arrow) => !seen.has(arrow.id));
    seenIdsRef.current = new Set(draft.arrows.map((arrow) => arrow.id));
    if (draft.arrows.length === 0) setLanded(null);
    const armedWas = lastArmedRef.current;
    if (added !== undefined && armedWas?.kind === "lonePair" && added.source.kind === "lonePair" && armedWas.atomId === added.source.atomId) {
      grabbedRef.current.set(added.id, armedWas.slotIndex);
    }
    if (added === undefined || !interactive) return;
    setLanded({ id: added.id, at: geometryOf(added).landing });
    if (reducedMotion) return;
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / COMMIT_MS);
      setFresh(progress >= 1 ? null : { id: added.id, t: progress });
      if (progress < 1) raf = requestAnimationFrame(tick);
    };
    setFresh({ id: added.id, t: 0 });
    raf = requestAnimationFrame(tick);
    // A frame loop that never gets frames (a background tab) must not leave
    // the record half drawn, so a timer lands it whatever rAF does.
    const settle = window.setTimeout(() => setFresh(null), COMMIT_MS + 80);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(settle);
      setFresh(null);
    };
    // Only a change in the arrow list is a commit; the geometry inputs are fixed per step.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft.arrows]);

  /* ---------------- the snap, and a refusal where it was aimed ---------------- */

  const snap = guide !== null && guideAnchorPx !== null ? snapPreview(step, scene, guide, guideAnchorPx, centreOf, atomById) : null;
  // Where the last snapped target was, read when the machine refuses a push:
  // the refusal arrives on release, after the guide has already gone.
  const lastSnapRef = useRef<SnapPreview | null>(null);
  if (snap !== null) lastSnapRef.current = snap;
  const [refused, setRefused] = useState<{ readonly n: number; readonly at: SnapPreview } | null>(null);
  useEffect(() => {
    const at = lastSnapRef.current;
    if (refusals === 0 || at === null) return;
    setRefused({ n: refusals, at });
    const clear = window.setTimeout(() => setRefused(null), 600);
    return () => window.clearTimeout(clear);
  }, [refusals]);

  /* ---------------- the win's consequence ---------------- */

  // Each push's pair travels its own arrow while the bond change plays, one
  // after another in draw order. Only on the live win: the replay scrubber
  // already re-performs the gestures its own way.
  const travelling =
    replay === null && winT > 0 && winT < 1 && !reducedMotion
      ? draft.arrows.map((arrow, index) => {
          // Every pair has left by 0.3 and landed by 0.75, before the bonds settle at 0.8.
          const startAt = draft.arrows.length <= 1 ? 0 : (index / (draft.arrows.length - 1)) * 0.3;
          const local = Math.min(1, Math.max(0, (winT - startAt) / 0.45));
          return { arrow, local };
        })
      : [];
  const toneOf = (id: string): CanvasMarks["tone"] | undefined =>
    marks !== null && marks.arrowIds.includes(id) ? marks.tone : undefined;

  /* ---------------- the keyboard and the screen reader ---------------- */

  // What the canvas last did, for the live region below. The count makes a repeated line a new line, so it is read again.
  const [said, setSaid] = useState({ line: "", n: 0 });
  const say = useCallback((line: string) => setSaid((now) => ({ line, n: now.n + 1 })), []);

  /* ---------------- render ---------------- */

  return (
    <>
    <svg
      ref={svgRef}
      data-pilot-canvas
      data-win-t={t.toFixed(2)}
      viewBox={viewBox}
      role={interactive ? "application" : "img"}
      aria-label={interactive ? CANVAS_LABEL : label}
      className={`h-full w-full select-none${skeletal ? " push-skeletal" : ""}`}
      style={skeletal ? { ...SKELETAL_VARS, touchAction: "none" } : { touchAction: "none" }}
      onPointerDown={interactive ? onPointerDown : undefined}
      onPointerMove={interactive ? onPointerMove : undefined}
      onPointerUp={interactive ? onPointerUp : undefined}
      onPointerCancel={interactive ? onPointerCancel : undefined}
    >
      <defs>
        <DepthDefs />
      </defs>

      {skeletal ? <SkeletalBody pull={pull} scene={scene} atomById={atomById} posOf={posOf} t={t} polar={polar} stereo={stereo} annotations={annotations} toAnnotations={toAnnotations} coached={coach?.atoms} /> : null}

      {/* Bonds, with the win's bond change on t. */}
      {skeletal ? null : (
      <g filter={`url(#${SHADOW_FILTER_ID})`}>
        {scene.bonds.map((bond) => {
          const a = centreOf(bond.a);
          const b = centreOf(bond.b);
          const rA = atomRadius(atomById.get(bond.a)?.element ?? "C");
          const rB = atomRadius(atomById.get(bond.b)?.element ?? "C");
          if (bond.phase === "forming") {
            // While drawing, the committed stub record is the only preview.
            if (t <= 0) return null;
            const grow = smoothstep(0.2, 0.8, t);
            return (
              <BondCapsule
                key={bond.key}
                a={a}
                b={b}
                rA={rA}
                rB={rB}
                order={bond.order}
                forming={t < 0.8}
                opacity={Math.min(1, 0.25 + grow)}
              />
            );
          }
          if (bond.phase === "breaking") {
            const opacity = 1 - smoothstep(0.25, 0.8, t);
            if (opacity <= 0.01) return null;
            return <BondCapsule key={bond.key} a={a} b={b} rA={rA} rB={rB} order={bond.order} opacity={opacity} />;
          }
          // Persistent, possibly changing order: rest states draw their own
          // order; mid-tween draws the larger with the pi rod on a fade, the
          // same schedule MoleculeSvg plays.
          const order = t <= 0 ? bond.order : t >= 1 ? bond.toOrder : Math.max(bond.order, bond.toOrder);
          const extraRodOpacity =
            t <= 0 || t >= 1 || bond.order === bond.toOrder
              ? 1
              : bond.toOrder > bond.order
                ? smoothstep(0.25, 0.8, t)
                : 1 - smoothstep(0.25, 0.8, t);
          return (
            <BondCapsule key={bond.key} a={a} b={b} rA={rA} rB={rB} order={order} extraRodOpacity={extraRodOpacity} />
          );
        })}
      </g>
      )}

      {/* The bond under the mouse, or half of it: a soft band that says this can be picked up. */}
      {skeletal && interactive && hovered !== null
        ? targets
            .filter((entry) => entry.along !== undefined && targetKey(entry.target) === hovered)
            .map((entry) => (
              <line key={hovered} className="push-hover" x1={entry.along![0].x} y1={entry.along![0].y} x2={entry.along![1].x} y2={entry.along![1].y} />
            ))
        : null}

      {/* Bond end handles: the grab points for bond electrons (capture x02).
          A joint-coloured ball in the rod's colour ring, the Alchemie
          handle PHASE-6-VERDICT measured us losing to: a grey dot the same
          colour as the rod read as part of the rod, not as a thing to grab.
          The hit circle is the tester's (22 px radius on touch), not this. */}
      {interactive
        ? targets
            .filter((entry) => entry.target.kind === "bondEndHandle")
            .map((entry) => {
              const isArmed = armedTarget !== undefined && targetKey(entry.target) === targetKey(armedTarget);
              // A skeletal drawing has a bond end at every H, so a ball on each would bury the lines.
              // The tap areas stay; only the handle the student has picked up is drawn.
              // Picked up, the bond itself turns dashed (SkeletalBody), so no dot is drawn at all (owner, 28 Dec 2026).
              if (skeletal) return null;
              // Pulse the handles until the first grab (push.css .push-handle-hello).
              const hello = !reducedMotion && draft.arrows.length === 0 && armedTarget === undefined;
              return (
                <circle
                  key={targetKey(entry.target)}
                  className={hello ? "push-handle-hello" : undefined}
                  cx={entry.centre.x}
                  cy={entry.centre.y}
                  r={isArmed ? 8 : 6.5}
                  fill={isArmed ? "var(--bb-primary)" : "var(--bond-joint)"}
                  stroke={isArmed ? "var(--bb-primary)" : "var(--bond-joint-ring)"}
                  strokeWidth={isArmed ? 3 : 2}
                />
              );
            })
        : null}

      {/* Atom bodies. */}
      {skeletal ? null : (
      <g filter={`url(#${SHADOW_FILTER_ID})`}>
        {scene.atoms.map((atom) => {
          const c = posOf(atom);
          const r = atomRadius(atom.element);
          const fromBadge = {
            x: c.x + (r + 1) * Math.cos(-atom.from.badgeAngle),
            y: c.y + (r + 1) * Math.sin(-atom.from.badgeAngle),
          };
          const toBadge = {
            x: c.x + (r + 1) * Math.cos(-atom.to.badgeAngle),
            y: c.y + (r + 1) * Math.sin(-atom.to.badgeAngle),
          };
          const toward = smoothstep(0.35, 0.7, t);
          return (
            <g key={atom.id}>
              <AtomSphere centre={c} r={r} element={atom.element} />
              <ChargeBadge at={fromBadge} charge={atom.fromCharge} opacity={1 - toward} />
              <ChargeBadge at={toBadge} charge={atom.toCharge} opacity={toward} />
            </g>
          );
        })}
      </g>
      )}

      {/* Hydrogens and lone pairs, from the placement module. */}
      {annotationOpacity > 0.01 ? (
        <g opacity={annotationOpacity}>
          {scene.atoms.map((atom) => {
            const entry = liveAnnotations.get(atom.id);
            if (entry === undefined) return null;
            // Every lone pair is drawn, dark and at full contrast, and is
            // grabbable from the first frame: no tap-to-open step. Round two's
            // critic scored the old hidden pairs (and the grey ghost dots that
            // replaced them) as the molecule never saying "drag from here".
            return (
              <g key={`ann-${atom.id}`}>
                {entry.lonePairs.map((slot, slotIndex) => {
                  const isArmed =
                    armedTarget?.kind === "lonePair" &&
                    armedTarget.atomId === atom.id &&
                    armedTarget.slotIndex === slotIndex;
                  const anyArmedHere = armedTarget?.kind === "lonePair" && armedTarget.atomId === atom.id;
                  // Pairs that are no source in this step sit back, so at rest
                  // the molecule points at the move rather than advertising
                  // every pair equally (round four critic: Br's pairs called
                  // as loudly as O's). Still drawn and still grabbable.
                  const quiet = !fair && interactive && !isArmed && !sourcePairAtoms.includes(atom.id);
                  const dimmed = (anyArmedHere && !isArmed) || quiet;
                  const aScr = -slot.angleSceneRad;
                  const ux = -Math.sin(aScr);
                  const uy = Math.cos(aScr);
                  const p = slot.posPx;
                  if (skeletal) {
                    // No ring at rest. In the air the pair is drawn at the finger, so its old place shows two hollow dots.
                    const lifted = isArmed && guide !== null;
                    const bright = isArmed || asked === atom.id || hovered === targetKey({ kind: "lonePair", atomId: atom.id, slotIndex });
                    return (
                      <g key={slotIndex} data-lone-pair data-lifted={lifted ? "" : undefined} className={bright && !lifted ? "push-pair push-pair--bright" : "push-pair"}>
                        {[-1, 1].map((s) => (
                          <circle key={s} cx={p.x + s * ux * 3.8} cy={p.y + s * uy * 3.8} r={bright && !lifted ? 3.8 : 2.8} fill={lifted ? "none" : bright ? "var(--arrow-ink)" : "var(--mech-lone-pair)"} stroke={lifted ? "var(--arrow-ink)" : "none"} strokeWidth={1.2} />
                        ))}
                      </g>
                    );
                  }
                  return (
                    <g key={slotIndex} opacity={dimmed ? 0.35 : 1} data-lone-pair>
                      <circle
                        cx={p.x}
                        cy={p.y}
                        r={PAIR_RING_R}
                        fill={isArmed ? "var(--bb-primary)" : "none"}
                        stroke="var(--bb-primary)"
                        strokeWidth={isArmed ? 2.5 : 1.25}
                        opacity={isArmed ? 0.95 : interactive ? 0.4 : 0}
                      />
                      <circle cx={p.x - ux * 3.4} cy={p.y - uy * 3.4} r={2.8} fill={isArmed ? "#fff" : "var(--bb-foreground)"} />
                      <circle cx={p.x + ux * 3.4} cy={p.y + uy * 3.4} r={2.8} fill={isArmed ? "#fff" : "var(--bb-foreground)"} />
                    </g>
                  );
                })}
              </g>
            );
          })}
        </g>
      ) : null}

      {/* The question's subject, marked at rest: quiet halos on the reaction centres. */}
      {interactive && t <= 0 && !fair
        ? step.identity.reactionCenters.map((atomId) => {
            const centre = centreOf(atomId);
            const r = atomRadius(atomById.get(atomId)?.element ?? "C");
            return (
              <g key={`centre-${atomId}`} style={{ pointerEvents: "none" }}>
                <circle cx={centre.x} cy={centre.y} r={r + 8} fill="none" stroke="var(--arrow-ink)" strokeWidth={2} opacity={0.28} />
                <circle
                  cx={centre.x}
                  cy={centre.y}
                  r={r + 8}
                  fill="none"
                  stroke="var(--arrow-ink)"
                  strokeWidth={2}
                  opacity={0.5}
                  className={reducedMotion ? undefined : "centre-breathe"}
                />
              </g>
            );
          })
        : null}

      {/* The records: full, then any the scrubber is animating in. Two
          passes over the same records, verdict rings first and arrows second,
          so no ring is ever painted over an arrow (round four critic: Br's
          ring buried the leaving-group arrow). */}
      <g style={{ pointerEvents: "none" }} opacity={recordFade}>
        {(["mark", "arrow"] as const).map((layer) =>
          shown.full.map((arrow) => (
            <Record
              key={`${layer}-${arrow.id}`}
              layer={layer}
              geometry={geometryOf(arrow)}
              scene={scene}
              curved={curvedArrows}
              t={fresh !== null && fresh.id === arrow.id ? fresh.t : 1}
              tone={toneOf(arrow.id)}
              reducedMotion={reducedMotion}
            />
          )),
        )}
        {shown.animating.map((entry) => (
          <Record
            key={`anim-${entry.arrow.id}`}
            layer="arrow"
            geometry={geometryOf(entry.arrow)}
            scene={scene}
            curved={curvedArrows}
            t={entry.t}
          />
        ))}
      </g>

      {/* On a miss, where the same electrons should have gone: a calm filled
          halo in the win's green, quieter than the amber ring on what was hit. */}
      {marks !== null && marks.tone === "near"
        ? (marks.hints ?? []).map((hint) => {
            const geometry = geometryOf(hint);
            const at = geometry.targetAtom !== null ? centreOf(geometry.targetAtom) : geometry.landing;
            const r = geometry.targetAtom !== null ? atomRadius(atomById.get(geometry.targetAtom)?.element ?? "C") + 7 : 16;
            return (
              <g key={`hint-${hint.id}`} style={{ pointerEvents: "none" }} data-push-hint>
                <circle cx={at.x} cy={at.y} r={r} fill="var(--good)" opacity={0.16} />
                <circle cx={at.x} cy={at.y} r={r} fill="none" stroke="var(--good)" strokeWidth={2} strokeDasharray="5 4" opacity={0.7} />
              </g>
            );
          })
        : null}

      {/* The hint ladder: a breathing ring on the atom the next arrow leaves, then the arrow itself, faint. */}
      {coach !== null && coach !== undefined ? (
        <g style={{ pointerEvents: "none" }} data-coach>
          {coach.atoms.map((id) => {
            const atom = atomById.get(id);
            if (atom === undefined) return null;
            const at = centreOf(id);
            return (
              <circle
                key={`coach-${id}`}
                cx={at.x}
                cy={at.y}
                r={atomRadius(atom.element) + COACH_GAP}
                fill="none"
                stroke="var(--bb-primary-bright)"
                strokeWidth={3}
                className={reducedMotion ? undefined : "coach-ring"}
                data-coach-atom={id}
              />
            );
          })}
          {coach.arrow !== null ? (
            <g opacity={0.4} data-coach-arrow>
              <Record layer="arrow" geometry={geometryOf(coach.arrow)} scene={scene} curved={curvedArrows} t={1} />
            </g>
          ) : null}
        </g>
      ) : null}

      {/* Implicit-H labels ABOVE the arrows, each on a workbench halo, so an
          arrowhead landing beside an atom never hides its H (round four). */}
      {annotationOpacity > 0.01 && !skeletal ? (
        <g opacity={annotationOpacity} style={{ pointerEvents: "none" }}>
          {scene.atoms.map((atom) => {
            const entry = liveAnnotations.get(atom.id);
            return entry === undefined ? null : <Hydrogens key={`h-${atom.id}`} centre={posOf(atom)} slots={entry.hydrogens} />;
          })}
        </g>
      ) : null}

      {/* The commit's ring, keyed on the push so each commit plays it once. */}
      {landed !== null && interactive && !reducedMotion ? (
        <circle
          key={`land-${landed.id}`}
          cx={landed.at.x}
          cy={landed.at.y}
          r={12}
          fill="none"
          stroke="var(--bb-primary)"
          strokeWidth={3}
          className="push-land-ring"
          style={{ pointerEvents: "none" }}
          data-push-landed
        />
      ) : null}

      {/* The win's consequence: each pair travelling its own arrow. */}
      {travelling.length > 0 ? (
        <g style={{ pointerEvents: "none" }} data-push-travel>
          {travelling.map(({ arrow, local }) => {
            if (local <= 0 || local >= 1) return null;
            const geometry = geometryOf(arrow);
            const eased = local * local * (3 - 2 * local);
            const bend = curvedArrows ? bowAwayFrom(geometry.from, geometry.landing, geometry.away, geometry.bow) : geometry.control;
            const at = bend !== null ? quadAt(geometry.from, bend, geometry.landing, eased) : mixPx(geometry.from, geometry.landing, eased);
            return <ElectronPair key={`travel-${arrow.id}`} at={at} />;
          })}
        </g>
      ) : null}

      {/* A push the chemistry refused, shaken off where it was aimed. */}
      {refused !== null ? (
        <circle
          key={`refused-${refused.n}`}
          cx={refused.at.centre.x}
          cy={refused.at.centre.y}
          r={refused.at.r + 7}
          fill="none"
          stroke="var(--not-requested)"
          strokeWidth={3}
          className={reducedMotion ? undefined : "push-refuse"}
          style={{ pointerEvents: "none" }}
          data-push-refused
        />
      ) : null}

      {/* The gesture in flight. */}
      {interactive && guide !== null && guideAnchorPx !== null ? (
        <g style={{ pointerEvents: "none" }} data-drag-style={dragStyle} data-snapped={snap !== null ? "" : undefined}>
          {snap !== null ? <SnapHalo snap={snap} reducedMotion={reducedMotion} /> : null}
          {skeletal ? (
            <InFlightPair from={pull === null ? guideAnchorPx : pull.from} to={guide.to} snap={snap} bond={pull === null || pull.bond === null ? null : [centreOf(pull.bond[0]), centreOf(pull.bond[1])]} snappedAtom={guide.snappedTo.kind === "atom" || guide.snappedTo.kind === "lonePair" ? guide.snappedTo.atomId : null} ends={pull?.bond ?? null} />
          ) : curvedDrag ? (
            <InFlightCurved from={guideAnchorPx} smoothed={smoothedRef.current} fallbackTo={guide.to} snap={snap} away={centroid} />
          ) : (
            <InFlightArrowless from={guideAnchorPx} to={guide.to} snap={snap} />
          )}
        </g>
      ) : null}

      {/* The answer to a tap on an atom: how many lone pairs it has. */}
      {skeletal && interactive && asked !== null && draft.armed === null && t <= 0 ? <PairTag at={centreOf(asked)} text={pairText(atomById.get(asked)?.element ?? "", annotations.get(asked)?.lonePairs.length ?? 0)} viewBox={viewBox} /> : null}

      {/* The keyboard's stops, last so their ring is never under an atom. */}
      {interactive && t <= 0 ? (
        <KeyboardStops step={step} scene={scene} targets={targets} draft={draft} refusals={refusals} polar={skeletal ? polar : undefined} stereo={skeletal ? stereo?.from : undefined} ringed={coach?.atoms.join(" ") ?? ""} dispatch={dispatch} say={say} />
      ) : null}
    </svg>
    {interactive ? (
      <>
        <p className="sr-only" aria-live="polite" data-canvas-said><span key={said.n}>{said.line}</span></p>
        <p className="push-keytip" aria-hidden>
          Arrow keys or letters move. Enter {draft.armed === null ? "picks up" : "drops"}.{draft.armed === null ? "" : " Esc lets go."}
        </p>
      </>
    ) : null}
    </>
  );
}

/** A small label above the tapped atom, or below it when there is no room, kept inside the drawing. */
function PairTag({ at, text, viewBox }: { readonly at: Point2; readonly text: string; readonly viewBox: string }) {
  const [vx, vy, vw] = viewBox.split(" ").map(Number) as [number, number, number, number];
  const w = text.length * 8.6 + 20;
  const h = 27;
  const x = Math.max(vx + 4, Math.min(vx + vw - w - 4, at.x - w / 2));
  const y = at.y - 40 - h < vy + 4 ? at.y + 36 : at.y - 40 - h;
  return (
    <g className="push-tag" role="status" data-pair-tag>
      <rect x={x} y={y} width={w} height={h} rx={9} />
      <text x={x + w / 2} y={y + h / 2} dy="0.35em" textAnchor="middle">{text}</text>
    </g>
  );
}

/** What is picked up, for the drawing: the bond's two atoms (the held end first), or null for a lone pair. */
interface Pull {
  readonly bond: readonly [AtomId, AtomId] | null;
  readonly from: Point2;
  readonly moving: boolean;
}

/**
 * The pair in the air (owner, 28 Dec 2026): a dashed line from where the electrons were to the finger, with the two
 * electrons at its end. From a bond the line starts at the end that was grabbed, because that atom makes the new bond.
 * Dropping a bond's pair on one of its own atoms makes no new bond, so there the dots alone settle on the atom.
 */
function InFlightPair({ from, to, snap, bond, ends, snappedAtom }: { readonly from: Point2; readonly to: Point2; readonly snap: SnapPreview | null; readonly bond: readonly [Point2, Point2] | null; readonly ends: readonly [AtomId, AtomId] | null; readonly snappedAtom: AtomId | null }) {
  const own = bond === null || ends === null || snappedAtom === null ? -1 : ends.indexOf(snappedAtom);
  const at =
    own >= 0 && bond !== null && snap !== null
      ? rimPoint(bond[own as 0 | 1], { x: 2 * bond[own as 0 | 1].x - bond[own === 0 ? 1 : 0].x, y: 2 * bond[own as 0 | 1].y - bond[own === 0 ? 1 : 0].y }, snap.r + 4)
      : (snap?.landing ?? to);
  const dx = at.x - from.x;
  const dy = at.y - from.y;
  const len = Math.hypot(dx, dy) || 1;
  const px = -dy / len;
  const py = dx / len;
  return (
    <g data-in-flight-pair>
      {own < 0 && len > 12 ? <line className="push-pull" x1={from.x} y1={from.y} x2={at.x - (dx / len) * 9} y2={at.y - (dy / len) * 9} /> : null}
      <circle cx={at.x - px * 5.5} cy={at.y - py * 5.5} r={4.6} className="push-pull__dot" />
      <circle cx={at.x + px * 5.5} cy={at.y + py * 5.5} r={4.6} className="push-pull__dot" />
    </g>
  );
}

/* ------------------------------------------------------------------ */

/** Quiet hydrogen glyphs on the placement ring: a letter over a short tick. */
function Hydrogens({ centre, slots }: { readonly centre: Point2; readonly slots: readonly { readonly posPx: Point2; readonly angleSceneRad: number }[] }) {
  if (slots.length === 0) return null;
  return (
    <g>
      {slots.map((slot, index) => {
        const aScr = -slot.angleSceneRad;
        const arcR = Math.hypot(slot.posPx.x - centre.x, slot.posPx.y - centre.y) - 6;
        const TICK = 0.32;
        const start = { x: centre.x + arcR * Math.cos(aScr - TICK), y: centre.y + arcR * Math.sin(aScr - TICK) };
        const end = { x: centre.x + arcR * Math.cos(aScr + TICK), y: centre.y + arcR * Math.sin(aScr + TICK) };
        return (
          <g key={index}>
            <path
              d={`M ${start.x} ${start.y} A ${arcR} ${arcR} 0 0 1 ${end.x} ${end.y}`}
              fill="none"
              stroke="var(--scene-faint)"
              strokeWidth={1.4}
              strokeLinecap="round"
              opacity={0.6}
            />
            <text
              x={slot.posPx.x}
              y={slot.posPx.y}
              textAnchor="middle"
              dominantBaseline="central"
              fontSize={10.5}
              fontWeight={600}
              fill="var(--scene-faint)"
              stroke="var(--workbench)"
              strokeWidth={3}
              paintOrder="stroke"
            >
              H
            </text>
          </g>
        );
      })}
    </g>
  );
}

/**
 * One committed push, at progress t (1 is fully drawn), in one of two layers:
 * the verdict ring (`mark`) or the arrow itself (`arrow`). The canvas paints
 * every ring before any arrow, so a ring never covers an arrow.
 *
 * The record IS the arrow the student drew, full length, from the pair they
 * grabbed to the surface of the atom or the bond they dropped on: the
 * tapered curved arrow in the curved style, the dashed arrow with a head in
 * the dashed style. screenLayout.committedArrowGeometry owns the shape
 * (leaving-group arc, detour round an atom in the way).
 *
 * A `tone` is the verdict: the arrow takes the colour and the atom it was
 * dropped on is ringed, so the mark points at WHERE.
 */
function Record({
  layer,
  geometry,
  scene,
  curved,
  t,
  tone,
  reducedMotion = true,
}: {
  readonly layer: "mark" | "arrow";
  readonly geometry: CommittedArrowGeometry;
  readonly scene: StepScene;
  readonly curved: boolean;
  readonly t: number;
  readonly tone?: CanvasMarks["tone"];
  readonly reducedMotion?: boolean;
}) {
  const colour = tone === undefined ? "var(--arrow-ink)" : TONE_COLOUR[tone];
  if (layer === "mark") {
    if (tone === undefined || t < 1) return null;
    const target = geometry.targetAtom;
    // An arrow into a bond next door is about as long as this ring is wide, and the ring hid its head. The arrow's own
    // colour says which one it is.
    if (target === null && tone === "near") return null;
    const element = target === null ? null : (scene.atoms.find((atom) => atom.id === target)?.element ?? "C");
    const centre = target === null ? geometry.landing : atomCentre(scene, target);
    return (
      <circle
        // A right answer keeps its rings still: the large check mark is the one thing that moves.
        className={reducedMotion || tone === "good" ? undefined : "push-mark-pop"}
        data-push-mark={tone}
        cx={centre.x}
        cy={centre.y}
        r={element === null ? 15 : atomRadius(element) + 6}
        fill="none"
        stroke={colour}
        strokeWidth={3.5}
      />
    );
  }
  const eased = t >= 1 ? 1 : t * (2 - t);
  if (curved) {
    // Growing in (the commit beat, or the scrubber), a young arrow is a short arrow.
    const tip = t >= 1 ? geometry.to : mixPx(geometry.from, geometry.landing, eased);
    return (
      <g data-push-record="curved">
        <TaperedArrow
          from={geometry.from}
          to={tip}
          away={geometry.away}
          bowMagnitude={geometry.bow}
          sinkRadiusPx={t >= 1 ? geometry.sinkRadiusPx : 0}
          minChordPx={COMMITTED_MIN_CHORD_PX}
          fill={colour}
          glow={t >= 1}
        />
      </g>
    );
  }
  const tip = mixPx(geometry.from, geometry.landing, eased);
  return (
    <g data-push-record="dashed">
      <DashedArrow from={geometry.from} to={tip} control={t >= 1 ? geometry.control : null} colour={colour} />
    </g>
  );
}

/**
 * The dashed arrow with a head: the dashed style's arrow, in flight and at
 * rest. Straight by the owner's ruling, bent only to go round an atom in the
 * way or to give a leaving group room (`control`). The head is a solid
 * triangle aligned with the path's last direction.
 */
function DashedArrow({ from, to, control = null, colour }: { readonly from: Point2; readonly to: Point2; readonly control?: Point2 | null; readonly colour: string }) {
  const tail = control ?? from;
  const dx = to.x - tail.x;
  const dy = to.y - tail.y;
  const length = Math.hypot(dx, dy);
  if (length < 4) return null;
  const ux = dx / length;
  const uy = dy / length;
  const HEAD = 13;
  const base = { x: to.x - ux * HEAD, y: to.y - uy * HEAD };
  const wing = 6.5;
  const head = `M ${to.x} ${to.y} L ${base.x - uy * wing} ${base.y + ux * wing} L ${base.x + uy * wing} ${base.y - ux * wing} Z`;
  const d = control === null ? `M ${from.x} ${from.y} L ${base.x} ${base.y}` : `M ${from.x} ${from.y} Q ${control.x} ${control.y} ${base.x} ${base.y}`;
  return (
    <g>
      {/* Casing blends into the workbench so the dashes read on any rod they cross. */}
      <path d={d} fill="none" stroke="var(--workbench)" strokeWidth={8} strokeLinecap="round" opacity={0.9} />
      <path d={d} fill="none" stroke={colour} strokeWidth={4} strokeDasharray="8 6" strokeLinecap="round" />
      <path d={head} fill={colour} stroke="var(--workbench)" strokeWidth={1.5} strokeLinejoin="round" />
    </g>
  );
}

/** A travelling pair: glow and core, the same glyph the drag and the replay carry. */
function ElectronPair({ at }: { readonly at: Point2 }) {
  return (
    <g>
      <circle cx={at.x} cy={at.y} r={8.5} fill="var(--electron-glow)" opacity={0.85} />
      <circle cx={at.x} cy={at.y} r={5} fill="var(--electron-core)" />
    </g>
  );
}

/** A point on the quadratic from a through control c to b. */
function quadAt(a: Point2, c: Point2, b: Point2, t: number): Point2 {
  const u = 1 - t;
  return { x: u * u * a.x + 2 * u * t * c.x + t * t * b.x, y: u * u * a.y + 2 * u * t * c.y + t * t * b.y };
}

/**
 * Where a release would land, read off the machine's own snap. The machine
 * decides what is snapped (hit test, slop, margin); this only says where it
 * is drawn, so the preview can never promise a landing the release misses.
 */
interface SnapPreview {
  /** The thing to highlight: an atom, a bond's middle, or an open bond site. */
  readonly centre: Point2;
  readonly r: number;
  /** Where the electrons would sit: on the rim facing the source, or on the bond. */
  readonly landing: Point2;
  /** What the committed ribbon would be aimed at, and the trim it lands with. */
  readonly aim: Point2;
  readonly sinkRadiusPx: number;
}

function snapPreview(
  step: MechanismStep,
  scene: StepScene,
  guide: InFlightGuide,
  from: Point2,
  centreOf: (id: AtomId) => Point2,
  atomById: ReadonlyMap<AtomId, SceneAtom>,
): SnapPreview | null {
  const snapped = guide.snappedTo;
  const anchor = guide.anchor;
  if (snapped.kind === "empty" || targetKey(snapped) === targetKey(anchor)) return null;
  // A lone pair onto its own atom is the no-op chem-core names on Check; it
  // is not a landing worth advertising. A bond pair onto one of its own ends
  // IS a landing (every leaving group), so only the lone pair case is skipped.
  if (anchor.kind === "lonePair" && targetAtomId(snapped) === anchor.atomId) return null;
  if (snapped.kind === "atom" || snapped.kind === "lonePair") {
    const centre = centreOf(snapped.atomId);
    const r = atomRadius(atomById.get(snapped.atomId)?.element ?? "C");
    // The head touches the surface, the same 1.5 px the committed record keeps.
    const landing = rimPoint(centre, from, r + 1.5);
    return { centre, r, landing, aim: landing, sinkRadiusPx: 0 };
  }
  if (snapped.kind === "bondEndHandle") {
    // "Into this bond": the landing is the bond's middle, as the record draws it.
    const mid = bondMidpoint(step, scene, snapped.bondId) ?? centreOf(snapped.atomId);
    return { centre: mid, r: 12, landing: mid, aim: mid, sinkRadiusPx: 10 };
  }
  if (snapped.kind === "betweenAtomsSite") {
    const mid = mixPx(centreOf(snapped.atomIds[0]), centreOf(snapped.atomIds[1]), 0.5);
    return { centre: mid, r: 12, landing: mid, aim: mid, sinkRadiusPx: 8 };
  }
  return null;
}

/** The target under the finger: a filled halo and a heavy ring that throbs. */
function SnapHalo({ snap, reducedMotion }: { readonly snap: SnapPreview; readonly reducedMotion: boolean }) {
  return (
    <g className={reducedMotion ? undefined : "push-snap-throb"} data-snap-halo>
      <circle cx={snap.centre.x} cy={snap.centre.y} r={snap.r + 9} fill="var(--arrow-ink)" opacity={0.16} />
      <circle cx={snap.centre.x} cy={snap.centre.y} r={snap.r + 7} fill="none" stroke="var(--arrow-ink)" strokeWidth={3.5} />
    </g>
  );
}

/**
 * The curved drag: ONE solid headed arrow from the grabbed electrons to the
 * smoothed finger, the same tapered arrow the push commits as, so what the
 * student drags is what they keep. Snapped, it lands on the target instead of
 * the finger. Round two's critic read the old dashed line between a source
 * disc and a cursor ring as "a lasso, not an arrow", and the snapped preview
 * (a dashed line inside a pale ribbon) as unfinished. The head shows while
 * dragging by owner ruling of 30 Sep 2026.
 */
function InFlightCurved({
  from,
  smoothed,
  fallbackTo,
  snap,
  away,
}: {
  readonly from: Point2;
  readonly smoothed: SmoothedArrow | null;
  readonly fallbackTo: Point2;
  readonly snap: SnapPreview | null;
  readonly away: Point2;
}) {
  const tip = smoothed?.tip ?? fallbackTo;
  return snap !== null ? (
    <TaperedArrow from={from} to={snap.aim} away={away} sinkRadiusPx={snap.sinkRadiusPx} glow={false} fill="var(--arrow-ink)" />
  ) : (
    <TaperedArrow from={from} to={tip} away={away} glow={false} fill="var(--arrow-ink)" />
  );
}

/**
 * The straight dashed drag: the dashed guide with a head at the finger, or at
 * the landing once snapped. No electron blob rides the tip any more, because
 * on a snap it sat on the target's letter and hid it (round two critic).
 */
function InFlightArrowless({ from, to, snap }: { readonly from: Point2; readonly to: Point2; readonly snap: SnapPreview | null }) {
  return <DashedArrow from={from} to={snap?.landing ?? to} colour="var(--arrow-ink)" />;
}

/* ------------------------------------------------------------------ */
/* Skeletal drawing                                                   */
/* ------------------------------------------------------------------ */

/** The role colours on the canvas root; push.css picks the day or night value. Built once. */
const SKELETAL_VARS = mechanismColorVars() as CSSProperties;

const SKELETAL_FONT = 26;
const SUBSCRIPT = "₀₁₂₃₄₅₆₇₈₉";

/** The hydrogens written beside an atom's letter: "", "H", "H₂". */
function hydrogenText(h: number): string {
  return h <= 0 ? "" : h === 1 ? "H" : `H${SUBSCRIPT[h] ?? h}`;
}

/** The radius of a lone pair's grab ring on the canvas, px. */
const PAIR_RING_R = 11;

/**
 * How far out from `c`, along the scene angle `angle` (y up), a mark of the given clearance starts clear of every
 * point in `rings`: `base`, or further in 1 px steps, at most 30 px further. Pure, so a test reads it.
 */
export function clearRadius(c: Point2, angle: number, base: number, rings: readonly Point2[], need: number): number {
  for (let r = base; r <= base + 30; r += 1) {
    const x = c.x + r * Math.cos(-angle);
    const y = c.y + r * Math.sin(-angle);
    if (rings.every((p) => Math.hypot(p.x - x, p.y - y) >= need)) return r;
  }
  return base + 30;
}

/** How far outside an atom's own radius the hint's ring is drawn, px. */
const COACH_GAP = 9;

/**
 * The spot `r` px from `c` that is furthest from every point in `others`, never within half a radian of an angle in
 * `lines` (bonds, and the arrow still to come). Pure, so a test reads it.
 */
export function clearestSpot(c: Point2, r: number, lines: readonly number[], others: readonly Point2[]): Point2 {
  let best = { x: c.x, y: c.y + r, room: -1 };
  for (let i = 0; i < 48; i += 1) {
    const angle = (i * Math.PI) / 24;
    if (lines.some((a) => Math.abs(Math.atan2(Math.sin(angle - a), Math.cos(angle - a))) < 0.5)) continue;
    const at = { x: c.x + r * Math.cos(-angle), y: c.y + r * Math.sin(-angle) };
    // Past 60 px everything is clear enough; the first such angle is as good as any.
    const room = Math.min(60, ...others.map((p) => Math.hypot(p.x - at.x, p.y - at.y)));
    if (room > best.room + 0.5) best = { ...at, room };
  }
  return { x: best.x, y: best.y };
}

/**
 * The middle of the widest gap between the angles already taken round an atom (bonds, lone pairs, written
 * hydrogens, a charge), and how wide that gap is. Scene angles, y up. With nothing taken, `prefer` and a full turn.
 */
export function freeAngle(taken: readonly number[], prefer: number, away?: number): { readonly angle: number; readonly gap: number } {
  if (taken.length === 0) return { angle: prefer, gap: Math.PI * 2 };
  const TAU = Math.PI * 2;
  const sorted = taken.map((a) => ((a % TAU) + TAU) % TAU).sort((x, y) => x - y);
  let best = { angle: prefer, gap: -1 };
  /** How far a gap's middle is from the direction to keep clear of, 0 to a half turn. */
  const apart = (angle: number): number => (away === undefined ? 0 : Math.abs(Math.atan2(Math.sin(angle - away), Math.cos(angle - away))));
  for (let i = 0; i < sorted.length; i += 1) {
    const lo = sorted[i]!;
    const hi = i + 1 < sorted.length ? sorted[i + 1]! : sorted[0]! + TAU;
    const here = { angle: (lo + hi) / 2, gap: hi - lo };
    const even = Math.abs(here.gap - best.gap) < 0.2;
    if (even ? apart(here.angle) > apart(best.angle) + 0.01 : here.gap > best.gap) best = here;
  }
  return best;
}

function SkeletalBody({
  pull,
  scene,
  atomById,
  posOf,
  t,
  polar,
  stereo,
  annotations,
  toAnnotations,
  coached = [],
}: {
  readonly pull: Pull | null;
  readonly scene: StepScene;
  readonly atomById: ReadonlyMap<AtomId, SceneAtom>;
  readonly posOf: (atom: SceneAtom) => Point2;
  readonly t: number;
  readonly polar: readonly PolarBond[];
  readonly stereo?: StepStereo;
  readonly annotations: ReadonlyMap<AtomId, AtomAnnotations>;
  readonly toAnnotations: ReadonlyMap<AtomId, AtomAnnotations>;
  /** The atoms the hint has ringed: a partial charge is written outside that ring, never under its line. */
  readonly coached?: readonly AtomId[];
}) {
  const side = t < 0.5 ? "from" : "to";
  const degree = (id: AtomId): number =>
    scene.bonds.filter((b) => (b.a === id || b.b === id) && (side === "from" ? b.phase !== "forming" : b.phase !== "breaking")).length;
  const shownLabel = (atom: SceneAtom): boolean =>
    methylOnMetal(scene, atom.id, side) ||
    (side === "from"
      ? labelled(atom.element, atom.fromCharge, atom.fromLonePairs, degree(atom.id))
      : labelled(atom.element, atom.toCharge, atom.toLonePairs, degree(atom.id)));
  // How far a bond stops short of a written letter, so the line never runs through it.
  const trim = (atom: SceneAtom | undefined) => (atom !== undefined && shownLabel(atom) ? SKELETAL_FONT * 0.55 : 0);
  const lines = (a: Point2, b: Point2, ta: number, tb: number, order: number, extra: number, key: string, held = false) => {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;
    const nx = -uy;
    const ny = ux;
    const p = { x: a.x + ux * ta, y: a.y + uy * ta };
    const q = { x: b.x - ux * tb, y: b.y - uy * tb };
    const offs = order >= 3 ? [0, 7, -7] : order === 2 ? [3.5, -3.5] : [0];
    return offs.map((o, i) => (
      <line
        key={`${key}-${i}`}
        x1={p.x + nx * o}
        y1={p.y + ny * o}
        x2={q.x + nx * o}
        y2={q.y + ny * o}
        className={held && i === offs.length - 1 ? "push-held" : undefined}
        opacity={i === 0 || (order === 2 && i === 1 && extra >= 1) ? 1 : extra}
      />
    ));
  };
  const deltaOpacity = Math.max(0, 1 - t * 4);
  const signs = new Map<AtomId, "+" | "-">();
  /** The atom at the other end of each marked bond. */
  const partners = new Map<AtomId, AtomId>();
  for (const mark of polar) {
    partners.set(mark.pos, mark.neg);
    partners.set(mark.neg, mark.pos);
    signs.set(mark.pos, "+");
    signs.set(mark.neg, "-");
  }
  /** The angles already drawn on round an atom: its bonds, its lone pairs and its written hydrogens. */
  const anglesTaken = (atom: SceneAtom, which: "from" | "to"): number[] => {
    const c = posOf(atom);
    const out: number[] = [];
    for (const bond of scene.bonds) {
      if (which === "from" ? bond.phase === "forming" : bond.phase === "breaking") continue;
      const otherId = bond.a === atom.id ? bond.b : bond.b === atom.id ? bond.a : null;
      const other = otherId === null ? undefined : atomById.get(otherId);
      if (other === undefined) continue;
      const q = posOf(other);
      out.push(Math.atan2(-(q.y - c.y), q.x - c.x));
    }
    const bondOnly = [...out];
    for (const slot of (which === "from" ? annotations : toAnnotations).get(atom.id)?.lonePairs ?? []) out.push(slot.angleSceneRad);
    const hs = which === "from" ? atom.fromImplicitH : atom.toImplicitH;
    if (hs > 0 && shownLabel(atom)) out.push(writtenHOnLeft(bondOnly, hs) ? Math.PI : 0);
    return out;
  };
  /** Where an atom's lone pairs are drawn, px. */
  const pairPoints = (id: AtomId, which: "from" | "to"): Point2[] => ((which === "from" ? annotations : toAnnotations).get(id)?.lonePairs ?? []).map((slot) => slot.posPx);
  /**
   * Where each partial charge is written. An atom the hint has ringed is placed last and outside its ring, at the
   * angle furthest from every other atom, lone pair and mark (29 Dec critic: it sat under the ring's line).
   */
  const deltaSpots = new Map<AtomId, Point2>();
  const isCoached = (atom: SceneAtom): boolean => coached.includes(atom.id);
  const signed = scene.atoms.filter((atom) => signs.has(atom.id));
  for (const atom of [...signed.filter((a) => !isCoached(a)), ...signed.filter(isCoached)]) {
    const c = posOf(atom);
    const takenFrom = anglesTaken(atom, "from");
    // The side a new bond comes in from is taken too: the student's arrow lands there, and it used to be drawn
    // straight over the partial charge (owner, 25 Dec).
    const incoming = scene.bonds
      .filter((b) => b.phase === "forming" && (b.a === atom.id || b.b === atom.id))
      .flatMap((b) => {
        const other = atomById.get(b.a === atom.id ? b.b : b.a);
        if (other === undefined) return [];
        const q = posOf(other);
        return [Math.atan2(-(q.y - c.y), q.x - c.x)];
      });
    const deltaTaken = [...takenFrom, ...incoming, ...(atom.fromCharge === 0 ? [] : [freeAngle(takenFrom, atom.from.badgeAngle).angle])];
    // Of equal gaps, the one across from its partner, so the mark is never crowded onto the bond it describes.
    const mate = atomById.get(partners.get(atom.id) ?? "");
    const matePos = mate === undefined ? null : posOf(mate);
    const delta = freeAngle(deltaTaken, atom.from.badgeAngle + Math.PI * 0.45, matePos === null ? undefined : Math.atan2(-(matePos.y - c.y), matePos.x - c.x));
    // A two-letter symbol (Br, Cl) is wider, so its mark stands further out.
    const deltaR = clearRadius(c, delta.angle, (shownLabel(atom) ? (atom.element.length > 1 ? 34 : 24) : 20) + (delta.gap < 1.3 ? 16 : 0), pairPoints(atom.id, "from"), PAIR_RING_R + 10);
    if (!isCoached(atom)) {
      deltaSpots.set(atom.id, { x: c.x + deltaR * Math.cos(-delta.angle), y: c.y + deltaR * Math.sin(-delta.angle) });
      continue;
    }
    const others = [...scene.atoms.filter((a) => a.id !== atom.id).flatMap((a) => [posOf(a), ...pairPoints(a.id, "from")]), ...deltaSpots.values()];
    deltaSpots.set(atom.id, clearestSpot(c, atomRadius(atom.element) + COACH_GAP + 17, [...takenFrom.slice(0, degree(atom.id)), ...incoming], others));
  }
  return (
    <g className="push-skel" style={{ pointerEvents: "none" }}>
      <g className="push-skel__bonds">
        {scene.bonds.map((bond) => {
          const A = atomById.get(bond.a);
          const B = atomById.get(bond.b);
          if (A === undefined || B === undefined) return null;
          const a = posOf(A);
          const b = posOf(B);
          // Picked up: one line of the bond turns dashed, which is the pair in the student's hand.
          if (t <= 0 && pull !== null && pull.bond !== null && pull.bond.includes(bond.a) && pull.bond.includes(bond.b)) {
            return <g key={bond.key} data-held-bond>{lines(a, b, trim(A), trim(B), bond.order, 1, bond.key, true)}</g>;
          }
          if (bond.phase === "forming") {
            if (t <= 0) return null;
            return (
              <g key={bond.key} opacity={Math.min(1, 0.25 + smoothstep(0.2, 0.8, t))} strokeDasharray={t < 0.8 ? "4 4" : undefined}>
                {lines(a, b, trim(A), trim(B), bond.order, 1, bond.key)}
              </g>
            );
          }
          if (bond.phase === "breaking") {
            const opacity = 1 - smoothstep(0.25, 0.8, t);
            if (opacity <= 0.01) return null;
            return (
              <g key={bond.key} opacity={opacity}>
                {lines(a, b, trim(A), trim(B), bond.order, 1, bond.key)}
              </g>
            );
          }
          const order = t <= 0 ? bond.order : t >= 1 ? bond.toOrder : Math.max(bond.order, bond.toOrder);
          const extra =
            t <= 0 || t >= 1 || bond.order === bond.toOrder
              ? 1
              : bond.toOrder > bond.order
                ? smoothstep(0.25, 0.8, t)
                : 1 - smoothstep(0.25, 0.8, t);
          // A stereo bond: the start's wedge or hash gives way to the end's on the same beat as the charges, and the
          // plain line shows only for the share neither mark covers (SN2's methyl turns from wedge to hash).
          const markFrom = stereoFor(stereo?.from, bond.a, bond.b);
          const markTo = stereoFor(stereo?.to, bond.a, bond.b);
          if (order === 1 && (markFrom !== null || markTo !== null)) {
            const k = smoothstep(0.35, 0.7, t);
            const wFrom = markFrom === null ? 0 : 1 - k;
            const wTo = markTo === null ? 0 : k;
            const plain = Math.max(0, 1 - wFrom - wTo);
            const drawMark = (mark: StereoBondMark, opacity: number, key: string) => {
              if (opacity <= 0.01) return null;
              const centreAtom = mark.centre === bond.a ? A : B;
              const otherAtom = mark.centre === bond.a ? B : A;
              const c = posOf(centreAtom);
              const o = posOf(otherAtom);
              const len = Math.hypot(o.x - c.x, o.y - c.y) || 1;
              const cut = trim(otherAtom);
              const end = { x: o.x - ((o.x - c.x) / len) * cut, y: o.y - ((o.y - c.y) / len) * cut };
              return <StereoMarkPath key={key} kind={mark.kind} from={c} to={end} opacity={opacity} />;
            };
            return (
              <g key={bond.key}>
                {plain > 0.01 ? <g opacity={plain}>{lines(a, b, trim(A), trim(B), 1, 1, bond.key)}</g> : null}
                {markFrom !== null ? drawMark(markFrom, wFrom, `${bond.key}-sf`) : null}
                {markTo !== null ? drawMark(markTo, wTo, `${bond.key}-st`) : null}
              </g>
            );
          }
          return <g key={bond.key}>{lines(a, b, trim(A), trim(B), order, extra, bond.key)}</g>;
        })}
      </g>
      {scene.atoms.map((atom) => {
        const c = posOf(atom);
        const toward = smoothstep(0.35, 0.7, t);
        // What is already drawn round this atom, as scene angles (y up): its bonds, its lone pairs, its written
        // hydrogens. The charge sign takes the widest gap left, then the partial charge takes the next, so neither
        // sits on a lone pair (22 Dec critic: delta minus on Br's pairs, ethoxide's minus on a pair ring).
        const takenOn = (which: "from" | "to"): number[] => anglesTaken(atom, which);
        const takenFrom = takenOn("from");
        // Where this atom's pair rings are drawn, px: a sign is set out along its angle until it clears them all.
        const ringsOn = (which: "from" | "to"): Point2[] => pairPoints(atom.id, which);
        const chargeFrom = freeAngle(takenFrom, atom.from.badgeAngle);
        const chargeTo = freeAngle(takenOn("to"), atom.to.badgeAngle);
        const charge = (value: number, spot: { readonly angle: number; readonly gap: number }, opacity: number, key: string) => {
          if (value === 0 || opacity <= 0.01) return null;
          const angle = spot.angle;
          // A tight gap between two lone pairs: the sign steps out past their rings (24 Dec critic: ethoxide's and
          // hydroxide's minus touched two rings even at 90 degrees apart).
          const r = clearRadius(c, angle, (shownLabel(atom) ? SKELETAL_FONT * 0.72 : 13) + (spot.gap < 1.15 ? 14 : 0), ringsOn(key === "qf" ? "from" : "to"), PAIR_RING_R + 8.5 + 1.5);
          const x = c.x + r * Math.cos(-angle);
          const y = c.y + r * Math.sin(-angle);
          const k = 6.5;
          return (
            <g key={key} className="push-skel__charge" data-sign={value > 0 ? "pos" : "neg"} opacity={opacity}>
              <circle cx={x} cy={y} r={k + 2} />
              <path d={value > 0 ? `M ${x - k * 0.6} ${y} H ${x + k * 0.6} M ${x} ${y - k * 0.6} V ${y + k * 0.6}` : `M ${x - k * 0.6} ${y} H ${x + k * 0.6}`} />
            </g>
          );
        };
        const h = side === "from" ? atom.fromImplicitH : atom.toImplicitH;
        const sign = signs.get(atom.id);
        const deltaAt = deltaSpots.get(atom.id);
        // The element's own letter sits on the atom; its hydrogens are written beside it, on the side clear of its bonds.
        const hLeft = writtenHOnLeft(takenOn(side).slice(0, degree(atom.id)), h);
        const letterHalf = SKELETAL_FONT * 0.33 * (atom.element.length > 1 ? 1.7 : 1);
        return (
          <g key={atom.id} data-atom={atom.id}>
            {shownLabel(atom) ? (
              <text x={c.x} y={c.y} dy="0.35em" textAnchor="middle" fontSize={SKELETAL_FONT} className={`push-skel__label push-skel__ink-${atom.element}`}>
                {atom.element}
              </text>
            ) : null}
            {shownLabel(atom) && h > 0 ? (
              <text x={hLeft ? c.x - letterHalf : c.x + letterHalf} y={c.y} dy="0.35em" textAnchor={hLeft ? "end" : "start"} fontSize={SKELETAL_FONT} className={`push-skel__label push-skel__ink-${atom.element}`} data-written-h>
                {hydrogenText(h)}
              </text>
            ) : null}
            {charge(atom.fromCharge, chargeFrom, 1 - toward, "qf")}
            {charge(atom.toCharge, chargeTo, toward, "qt")}
            {sign !== undefined && deltaAt !== undefined && deltaOpacity > 0.01 ? (
              <text
                className="push-skel__delta"
                data-sign={sign === "+" ? "pos" : "neg"}
                x={deltaAt.x}
                y={deltaAt.y}
                dy="0.35em"
                textAnchor="middle"
                fontSize={17}
                opacity={deltaOpacity}
              >
                {sign === "+" ? "δ+" : "δ−"}
              </text>
            ) : null}
          </g>
        );
      })}
    </g>
  );
}

/** The wedge or hash on the bond a-b, either way round, or null. */
function stereoFor(marks: readonly StereoBondMark[] | undefined, a: string, b: string): StereoBondMark | null {
  if (marks === undefined) return null;
  return marks.find((m) => (m.a === a && m.b === b) || (m.a === b && m.b === a)) ?? null;
}

/** Half the wide end of a wedge, canvas units (a bond is 72). */
const WEDGE_HALF = 6.5;

/**
 * A wedge (solid, toward the reader) or hash (rungs, away), narrow at the stereocentre, in the bond ink, the way
 * the mechanism player and a textbook draw them.
 */
function StereoMarkPath({ kind, from, to, opacity }: { readonly kind: "wedge" | "hash"; readonly from: Point2; readonly to: Point2; readonly opacity: number }) {
  const len = Math.hypot(to.x - from.x, to.y - from.y) || 1;
  const nx = -(to.y - from.y) / len;
  const ny = (to.x - from.x) / len;
  if (kind === "wedge") {
    const pts = `${from.x},${from.y} ${to.x + nx * WEDGE_HALF},${to.y + ny * WEDGE_HALF} ${to.x - nx * WEDGE_HALF},${to.y - ny * WEDGE_HALF}`;
    return <polygon className="push-skel__wedge" points={pts} opacity={opacity} data-stereo="wedge" />;
  }
  const n = Math.max(5, Math.round(len / 9));
  const rungs = [];
  for (let i = 1; i <= n; i += 1) {
    const f = i / n;
    const cx = from.x + (to.x - from.x) * f;
    const cy = from.y + (to.y - from.y) * f;
    const h = Math.max(1, WEDGE_HALF * f);
    rungs.push(<line key={i} x1={cx + nx * h} y1={cy + ny * h} x2={cx - nx * h} y2={cy - ny * h} className="push-skel__rung" />);
  }
  return (
    <g opacity={opacity} data-stereo="hash">
      {rungs}
    </g>
  );
}
