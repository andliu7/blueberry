/**
 * Watch it: one lesson's reaction in the player, over the Path (design: documentation/designs/reaction-lessons.md,
 * sections 3.2 and 3.3; owner, 24 Dec 2026: "just purely play the reaction and see the intermediates as another
 * button").
 *
 * The player is the reaction wheel's MechanismTimeline, unchanged in how it draws. It opens paused. Intermediates
 * swaps it for still drawings of the molecule after each step; a tap on one brings the player back at that moment.
 * The two arrows go to the reaction lesson before or after, in Path order.
 *
 * A native dialog, because the lesson sheet under it is one: anything else would sit beneath it, out of reach.
 * Nothing here is graded or earns anything. Lazy: PathwayTab loads it on the first press of Watch it.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { pressClassName } from "../../app/ui/Press";
import { MechanismTimeline, type PlayerPlace } from "../../cards/wheel/MechanismPlayer";
import { padBox } from "../../cards/wheel/skeletalScene";
import { SkeletalStep } from "../../cards/wheel/SkeletalStep";
import type { WheelMechanism } from "../../cards/wheel/types";
import { markProgress } from "../../sandbox/mechanismProgress";
import { lessonFor, loadPlay, neighbours, stillsFor, teachFor, unitLabel, type LoadedPlay, type ReactionLesson, type Still } from "./playModel";
import "./play-sheet.css";

const ACCENT = { "--rxw-mp-accent": "var(--bb-primary-ink)", "--rxw-mp-fam": "var(--bb-primary-ink)" } as CSSProperties;

export interface PlaySheetProps {
  /** The lesson to open on. */
  readonly node: string;
  readonly reducedMotion: boolean;
  /** Told which lesson the student ended on, so the Path can show that one. */
  readonly onClose: (node: string) => void;
}

export default function PlaySheet({ node: opened, reducedMotion, onClose }: PlaySheetProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const [node, setNode] = useState(opened);
  const lesson = lessonFor(node);
  const { previous, next } = neighbours(node);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog !== null && !dialog.open) dialog.showModal();
    // Focus the sheet, not its first button, so Space plays the reaction.
    dialog?.focus();
  }, []);

  return (
    <dialog
      ref={ref}
      tabIndex={-1}
      className="rxw-mp rlp"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rlp-title"
      style={ACCENT}
      onCancel={(e) => {
        // Escape: the Path decides how the sheet goes, because it owns the history entry.
        e.preventDefault();
        onClose(node);
      }}
    >
      {lesson === null ? null : (
        <LessonPlayer
          key={node}
          lesson={lesson}
          previous={previous}
          next={next}
          reducedMotion={reducedMotion}
          onGo={(to) => {
            setNode(to);
            ref.current?.scrollTo?.(0, 0);
            ref.current?.focus();
          }}
          onClose={() => onClose(node)}
        />
      )}
    </dialog>
  );
}

function LessonPlayer({
  lesson,
  previous,
  next,
  reducedMotion,
  onGo,
  onClose,
}: {
  readonly lesson: ReactionLesson;
  readonly previous: ReactionLesson | null;
  readonly next: ReactionLesson | null;
  readonly reducedMotion: boolean;
  readonly onGo: (node: string) => void;
  readonly onClose: () => void;
}) {
  const [pick, setPick] = useState(0);
  const play = lesson.plays[pick]!;
  const [loaded, setLoaded] = useState<{ readonly id: string; readonly play: LoadedPlay } | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [strip, setStrip] = useState(false);
  // Where the player is, kept while the strip covers it.
  const place = useRef<PlayerPlace>(0);

  useEffect(() => {
    let live = true;
    setFailed(false);
    loadPlay(play).then(
      (got) => live && setLoaded({ id: play.id, play: got }),
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, [play, attempt]);

  const ready = loaded !== null && loaded.id === play.id ? loaded.play : null;
  const mech = ready?.mech ?? null;
  const teach = useMemo(() => (mech === null ? undefined : teachFor(mech)), [mech]);
  const hasR = mech !== null && mech.steps[0]!.from.species.some((sp) => sp.atoms.some((a) => a.el === "*"));
  const onPlay = useCallback(() => {
    if (play.source === "sandbox") markProgress(play.id, "watched");
  }, [play]);

  return (
    <div className="rxw-mp__inner">
      <header className="rxw-mp-head">
        <div className="rxw-mp-head__text">
          <p className="rxw-mp-head__eyebrow">
            {unitLabel(lesson.node)}
            {ready === null ? "" : ` · ${ready.detail}`}
          </p>
          <h2 id="rlp-title" className="rxw-mp-head__title">
            {lesson.title}
          </h2>
        </div>
        <button type="button" className="rxw-mp-close" aria-label="Close the reaction" onClick={onClose}>
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden>
            <path d="M6 6 L18 18 M18 6 L6 18" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
          </svg>
        </button>
      </header>

      <div className="rlp-bar">
        <GoKey to={previous} label="Previous reaction" back onGo={onGo} />
        <GoKey to={next} label="Next reaction" onGo={onGo} />
        <button type="button" className={`${pressClassName({ variant: "secondary", size: "sm" })} rlp-bar__stills`} aria-pressed={strip} disabled={mech === null} onClick={() => setStrip(!strip)}>
          {strip ? "Back to the player" : "Intermediates"}
        </button>
      </div>

      {lesson.plays.length > 1 ? (
        <div className="rxw-mp-conds" role="group" aria-label="Which reaction">
          {lesson.plays.map((p, i) => (
            <button
              key={p.id}
              type="button"
              className="rxw-mp-cond rlp-pick"
              aria-pressed={i === pick}
              onClick={() => {
                if (i === pick) return;
                place.current = 0;
                setPick(i);
              }}
            >
              {p.label}
            </button>
          ))}
        </div>
      ) : null}

      {mech === null ? (
        <div className="rxw-mp-honest" role="status">
          {failed ? (
            <>
              <p className="rlp-line">The reaction did not load.</p>
              <button type="button" className={pressClassName({ variant: "secondary", size: "sm" })} onClick={() => setAttempt(attempt + 1)}>
                Try again
              </button>
            </>
          ) : (
            "Loading the reaction"
          )}
        </div>
      ) : strip ? (
        <Strip
          mech={mech}
          ends={play.ends}
          onPick={(afterStep) => {
            place.current = { afterStep };
            setStrip(false);
          }}
        />
      ) : (
        <MechanismTimeline key={play.id} mech={mech} reducedMotion={reducedMotion} teach={teach} place={place} onPlay={onPlay} video fill />
      )}
      {hasR ? <p className="rlp-line rlp-line--quiet">R stands for the rest of the molecule.</p> : null}
    </div>
  );
}

function GoKey({ to, label, back = false, onGo }: { readonly to: ReactionLesson | null; readonly label: string; readonly back?: boolean; readonly onGo: (node: string) => void }) {
  return (
    <button
      type="button"
      className={`${pressClassName({ variant: "secondary", size: "sm" })} rlp-go`}
      aria-label={to === null ? `${label}: none` : `${label}: ${to.title}`}
      title={to?.title}
      disabled={to === null}
      onClick={() => to !== null && onGo(to.node)}
    >
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden>
        <path d={back ? "M14.5 5.5 L8 12 L14.5 18.5" : "M9.5 5.5 L16 12 L9.5 18.5"} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  );
}

/** One still for the start and one for the end of each step. Side by side and scrolled on a phone, wrapped on a wide screen. */
function Strip({ mech, ends, onPick }: { readonly mech: WheelMechanism; readonly ends: readonly (string | null)[]; readonly onPick: (afterStep: number) => void }) {
  const stills = useMemo(() => stillsFor(mech, ends), [mech, ends]);
  return (
    <section aria-label="Intermediates">
      <p className="rlp-line">{stills.length === 2 ? "This reaction is one step, so it has no intermediate." : "The molecules after each step. Tap one to open it in the player."}</p>
      <ol className="rlp-strip">
        {stills.map((s) => (
          <li key={s.afterStep} className="rlp-strip__item">
            <button type="button" className="rlp-still" onClick={() => onPick(s.afterStep)}>
              <span className="rlp-still__head">
                <span className="rlp-still__title">{s.title}</span>
                <span className="rlp-still__when">{s.afterStep === 0 ? "" : `After step ${s.afterStep}`}</span>
              </span>
              <StillDrawing still={s} />
              {s.name === null ? null : <span className="rlp-still__name">{s.name}</span>}
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Every still is drawn to one scale, up to the widest card, so a bond is the same length from card to card. */
const BOND_PX = 38;
const DRAW_H = 230;

function StillDrawing({ still }: { readonly still: Still }) {
  const box = padBox(still.box, 1);
  const widest = Math.min(typeof window === "undefined" ? 390 : window.innerWidth, 880) - 76;
  const width = Math.round(Math.min(widest, Math.max(200, (box.maxX - box.minX) * BOND_PX)));
  return (
    <SkeletalStep
      scene={still.scene}
      progress={still.progress}
      reducedMotion
      box={box}
      widthPx={width}
      heightPx={DRAW_H}
      maxBondPx={BOND_PX}
      maxFontPx={17}
      label={`${still.title}${still.name === null ? "" : `, ${still.name}`}`}
    />
  );
}
