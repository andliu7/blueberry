/**
 * The pop-up boxes before a reaction is drawn: one molecule at a time by name, then one question, "which one gives the
 * first pair?", answered by picking a molecule and pressing Check. Skip is always there. What the cards say is in
 * meetModel.ts; this file only draws them.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { AnswerCheck } from "@/components/ui/answer-check";
import { pressClassName } from "../../app/ui/Press";
import { SkeletalStep } from "../../cards/wheel/SkeletalStep";
import { padBox, type SkeletalScene } from "../../cards/wheel/skeletalScene";
import { capital, type Meet } from "./meetModel";
import "./meet.css";

/** Only these atoms of the start drawing, with a box round what is left. */
function only(scene: SkeletalScene, ids: readonly string[]): SkeletalScene {
  const keep = new Set(ids);
  const atoms = scene.atoms.filter((a) => keep.has(a.id));
  const xs = atoms.map((a) => a.x0);
  const ys = atoms.map((a) => a.y0);
  const box = atoms.length === 0 ? scene.box : { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
  return { ...scene, atoms, bonds: scene.bonds.filter((b) => b.order0 > 0 && keep.has(b.a) && keep.has(b.b)), arrows: [], box, focus: box };
}

function Drawing({ scene, w, h, label }: { readonly scene: SkeletalScene; readonly w: number; readonly h: number; readonly label: string }) {
  return <SkeletalStep scene={scene} progress={0} reducedMotion box={padBox(scene.box, 1)} widthPx={w} heightPx={h} maxBondPx={w > 200 ? 58 : 34} maxFontPx={w > 200 ? 26 : 16} label={label} />;
}

export function MeetMolecules({ meet, scenes, onDone, onSkip }: { readonly meet: Meet; readonly scenes: readonly SkeletalScene[]; readonly onDone: () => void; readonly onSkip: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [at, setAt] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [checked, setChecked] = useState<string | null>(null);
  const drawings = useMemo(() => meet.cards.map((c) => only(scenes[c.step]!, c.atomIds)), [meet, scenes]);
  useEffect(() => {
    const el = ref.current;
    if (el !== null && !el.open) el.showModal();
    return () => el?.close();
  }, []);
  // Each box opens on its own heading, so a screen reader reads it and no button looks already chosen.
  useEffect(() => ref.current?.querySelector<HTMLElement>("#meet-title")?.focus(), [at]);
  const total = meet.cards.length + (meet.ask === null ? 0 : 1);
  const card = meet.cards[at];
  const right = meet.ask !== null && checked === meet.ask.giver;
  const next = () => (at + 1 < total ? setAt(at + 1) : onDone());

  return (
    <dialog
      ref={ref}
      className="meet"
      aria-labelledby="meet-title"
      onCancel={(e) => {
        e.preventDefault();
        onSkip();
      }}
    >
      <div className="meet__top">
        <p className="meet__count" aria-live="polite">
          {at + 1} of {total}
        </p>
        <button type="button" className="mch-quiet" onClick={onSkip}>
          Skip
        </button>
      </div>
      {card !== undefined ? (
        <>
          <div className="meet__draw" key={card.speciesId}>
            <Drawing scene={drawings[at]!} w={280} h={190} label={card.name} />
          </div>
          <h2 className="meet__title" id="meet-title" tabIndex={-1}>
            {card.step === 0 ? `This is ${card.name}.` : `In step ${card.step + 1}, ${card.name} joins in.`}
          </h2>
          <ul className="meet__facts">
            {card.facts.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
          <button type="button" className={pressClassName({ variant: "primary" })} onClick={next}>
            {at + 1 < total ? "Got it" : "Draw the arrows"}
          </button>
        </>
      ) : meet.ask !== null ? (
        <>
          <h2 className="meet__title" id="meet-title" tabIndex={-1}>
            Which one gives the first pair of electrons?
          </h2>
          <div className="meet__picks" role="radiogroup" aria-labelledby="meet-title">
            {meet.cards.map((c, i) => c.step > 0 ? null : (
              <button
                key={c.speciesId}
                type="button"
                role="radio"
                aria-checked={picked === c.name}
                className="meet__pick"
                data-verdict={checked === c.name ? (right ? "right" : "wrong") : undefined}
                disabled={right}
                onClick={() => {
                  setPicked(c.name);
                  setChecked(null);
                }}
              >
                <Drawing scene={drawings[i]!} w={130} h={96} label="" />
                <span>{capital(c.name)}</span>
              </button>
            ))}
          </div>
          {checked !== null && right ? <AnswerCheck /> : null}
          <p className="meet__say" role="status" data-verdict={checked === null ? undefined : right ? "right" : "wrong"}>
            {checked === null
              ? ""
              : right
                ? `Yes. ${capital(meet.ask.giver)} gives the first pair, and ${meet.ask.taker} takes it.`
                : "Not this one. Look for a spare pair or a pi pair in one molecule, and an atom short of electrons in the other."}
          </p>
          <button type="button" className={pressClassName({ variant: "primary" })} disabled={picked === null || (checked !== null && !right)} onClick={() => (right ? onDone() : setChecked(picked))}>
            {right ? "Draw the arrows" : "Check"}
          </button>
        </>
      ) : null}
    </dialog>
  );
}
