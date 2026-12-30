/**
 * THE GUIDE, INSIDE THE LESSON (owner, 28 Dec 2026): one small book icon
 * beside the lesson bar, drawn only when this lesson has a section of its own
 * in the unit's guidebook. It opens that section and nothing else, over the
 * question, and closing it returns to the same question untouched.
 *
 * A Unit 1 lesson also has a written help path (content/lessonChain.ts), which
 * used to have its own "?" beside the bar. It lives under the section here, so
 * there is only ever one icon. A lesson with help and no section keeps the "?".
 */
import { Suspense, lazy, useEffect, useRef, useState } from "react";
import { closeOnBackdrop } from "../app/ui/dismiss";
import { CHAIN_LINKS } from "../content/lessonChain";
import { hasGuideSection } from "../guide/lessonGuide";
import { ExitMark } from "./chromeIcons";
import { QuestionHelp } from "./QuestionHelp";
import "./lesson-guide.css";
import { PieceWait } from "@/game/app/ui/Skeleton";

const LessonGuideSection = lazy(() => import("./LessonGuideSection"));
const LessonHelp = lazy(() => import("./LessonHelp"));

export function LessonGuide({ node }: { readonly node: string }) {
  const [open, setOpen] = useState(false);
  const key = useRef<HTMLButtonElement>(null);
  if (!hasGuideSection(node)) return <QuestionHelp node={node} />;
  return (
    <>
      <button ref={key} type="button" className="lesson-guide__key" aria-label="Guide for this lesson" title="Guide" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
          <path d="M12 6.2C10.2 4.9 7.6 4.4 4 4.5v13.4c3.6-.1 6.2.4 8 1.7 1.8-1.3 4.4-1.8 8-1.7V4.5c-3.6-.1-6.2.4-8 1.7Zm0 0v13.4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" />
        </svg>
      </button>
      {open ? (
        <GuideDialog
          node={node}
          onClose={() => {
            setOpen(false);
            key.current?.focus({ preventScroll: true });
          }}
        />
      ) : null}
    </>
  );
}

function GuideDialog({ node, onClose }: { readonly node: string; readonly onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (dialog === null) return undefined;
    if (!dialog.open) dialog.showModal();
    // The question behind listens for number keys and Enter on the window; while the guide is open those keys are the guide's.
    const keep = (event: KeyboardEvent) => event.stopPropagation();
    dialog.addEventListener("keydown", keep);
    return () => dialog.removeEventListener("keydown", keep);
  }, []);
  return (
    <dialog ref={ref} className="lesson-guide" aria-label="Guide for this lesson" onClose={onClose} onClick={closeOnBackdrop(ref, onClose)}>
      <div className="lesson-guide__panel">
        <button type="button" className="lesson-exit lesson-guide__close" aria-label="Close the guide" title="Close the guide" onClick={onClose}>
          <ExitMark />
        </button>
        <Suspense fallback={<PieceWait>Opening the guide.</PieceWait>}>
          <LessonGuideSection node={node} />
        </Suspense>
        {node in CHAIN_LINKS ? (
          <Suspense fallback={null}>
            <LessonHelp node={node} />
          </Suspense>
        ) : null}
      </div>
    </dialog>
  );
}
