/** The sheet a draft stop opens: what it teaches, the mistake it works on, and Start when it has questions. */
import { useEffect, useRef } from "react";
import { closeOnBackdrop } from "../app/ui/dismiss";
import { Press } from "../app/ui/Press";
import { MoleculeGlyph } from "../pathway-sheet/MoleculeGlyph";
import "../pathway-sheet/pathway-sheet.css";
import { plural } from "@/lib/helpers";
import { O1_DRAFT } from "./gate";
import type { O1Stop } from "./lessons";

export function Orgo1Sheet({ stop, done, onClose, onStart }: { readonly stop: O1Stop | null; readonly done: boolean; readonly onClose: () => void; readonly onStart: (id: string) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  // showModal cannot be written in JSX, so an effect opens and closes the element to match the prop.
  useEffect(() => {
    const dialog = ref.current;
    if (dialog === null) return;
    if (stop !== null && !dialog.open) dialog.showModal();
    if (stop === null && dialog.open) dialog.close();
  }, [stop]);
  const written = stop !== null && stop.questions.length > 0;
  return (
    <dialog
      ref={ref}
      className="ns-sheet"
      role={stop === null ? undefined : "dialog"}
      aria-modal={stop === null ? undefined : "true"}
      aria-label={stop?.title ?? "Lesson"}
      data-o1-sheet={stop?.id}
      onClose={onClose}
      onClick={closeOnBackdrop(ref, onClose)}
    >
      {stop === null ? null : (
        <div className="ns-panel">
          <span className="ns-grabber" aria-hidden />
          <header className="ns-head">
            <span className="ns-badge" aria-hidden>
              <MoleculeGlyph />
            </span>
            <h2 className="ns-head__title bb-h2">{stop.title}</h2>
          </header>
          <section className="ns-card" aria-label={written ? "This lesson" : "Not written yet"}>
            <h3 className="bb-h3">{written ? (stop.kind === "check" ? "What it checks" : "What you will learn") : "Not written yet"}</h3>
            <p className="ns-note text-scale-base">
              {written ? "" : stop.kind === "check" ? "It will check: " : "It will teach: "}
              {stop.skill}
              {/[.?!]$/.test(stop.skill) ? "" : "."}
            </p>
            {stop.mistake === null ? null : <p className="ns-note text-scale-base">Common mistake: {stop.mistake}.</p>}
            {written ? (
              <>
                <p className="ns-note text-scale-sm">
                  {plural(stop.questions.length, "question", "questions")}
                  {stop.kind === "lesson" && stop.questions.length === 1 ? " so far" : ""}
                  {done ? ". You finished it once." : ""}
                </p>
                <Press variant="primary" size="lg" block onClick={() => onStart(stop.id)}>
                  {done ? "Play again" : "Start"}
                </Press>
              </>
            ) : (
              <Press variant="secondary" size="lg" block onClick={onClose}>
                Close
              </Press>
            )}
          </section>
          <p className="ns-note text-scale-xs">{O1_DRAFT?.note}</p>
        </div>
      )}
    </dialog>
  );
}
