/**
 * "Join a classroom": type the code, see who will read which of your names,
 * then join.
 *
 * Measured against Google Classroom's join box and Duolingo for Schools' code
 * screen (Mobbin, 25 Dec 2026). Classroom shows which account is joining but
 * not what the teacher will call you. Duolingo joins on the first press. Here
 * the class, the teacher and both names are on screen before anything is
 * written, and a code with an O in it is caught before it is sent.
 */

import { useState, type FormEvent } from "react";
import { useReducedMotionPref } from "@/lib/motionPref";
import { Press } from "../app/ui/Press";
import { hrefForClasses, hrefForJoin, hrefForTab } from "../app/routes";
import { Berry } from "../mascot/Berry";
import { classroomsClient, type JoinPreview, type JoinResult, type Why } from "./client";
import { signInToJoin, type Viewer } from "./hooks";
import { badCharNote, badCodeChar, classmatesSee, cleanCode, CODE_LENGTH, isWholeCode, JOIN_NOTE, NOT_OPEN, taughtBy, teacherSees, WHY_NOTE } from "./model";
import { Sheet } from "./Sheet";

type Step =
  | { readonly at: "code" }
  | { readonly at: "confirm"; readonly preview: JoinPreview }
  | { readonly at: "in"; readonly classId: string; readonly name: string; readonly already: boolean }
  | { readonly at: "not-open" };

export interface JoinSheetProps {
  readonly viewer: Viewer;
  /** The code from an invite link, already cleaned. */
  readonly code: string;
  /** True when the Feed already knows the database is not there. */
  readonly notOpen?: boolean;
  readonly onClose: () => void;
  readonly onJoined: () => void;
}

export default function JoinSheet({ viewer, code: linked, notOpen = false, onClose, onJoined }: JoinSheetProps) {
  const [step, setStep] = useState<Step>({ at: notOpen ? "not-open" : "code" });
  const [code, setCode] = useState(linked);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const signedIn = viewer.kind === "in";

  /** Handle anything that is not a class: the words go under the code, which stays typed in. */
  function refuse(why: Why | null, reply: Pick<JoinResult, "status"> | null): void {
    if (why === "not_ready") return setStep({ at: "not-open" });
    setStep({ at: "code" });
    if (why !== null) setNote(WHY_NOTE[why]);
    else if (reply !== null && reply.status !== "ok" && reply.status !== "already_member") setNote(JOIN_NOTE[reply.status]);
    else setNote(WHY_NOTE.failed);
  }

  async function look(): Promise<void> {
    setBusy(true);
    const result = await (await classroomsClient()).preview(code);
    setBusy(false);
    if (!result.ok) return refuse(result.why, null);
    const { status, classId, name } = result.value;
    if (classId === null) return refuse(null, result.value);
    if (status === "already_member") setStep({ at: "in", classId, name, already: true });
    else setStep({ at: "confirm", preview: result.value });
  }

  async function join(preview: JoinPreview): Promise<void> {
    setBusy(true);
    const result = await (await classroomsClient()).join(code);
    setBusy(false);
    if (!result.ok) return refuse(result.why, null);
    if (result.value.classId === null) return refuse(null, result.value);
    onJoined();
    setStep({ at: "in", classId: result.value.classId, name: preview.name, already: false });
  }

  if (step.at === "not-open") {
    return (
      <Sheet label="Join a classroom" onClose={onClose}>
        <h2 className="bb-title-face charge-headline">{NOT_OPEN}</h2>
        <p className="cls-line">When they open, you can join your teacher's class from the Feed.</p>
        <Press block size="lg" onClick={onClose}>Okay</Press>
      </Sheet>
    );
  }
  if (step.at === "in") return <InStep step={step} onClose={onClose} />;
  if (step.at === "confirm") {
    return (
      <Confirm
        preview={step.preview}
        code={code}
        email={viewer.kind === "in" ? viewer.email : null}
        busy={busy}
        onJoin={() => void join(step.preview)}
        onBack={() => setStep({ at: "code" })}
        onClose={onClose}
      />
    );
  }

  const bad = badCodeChar(code);
  const said = bad === null ? note : badCharNote(bad);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!signedIn) signInToJoin(code);
    else if (isWholeCode(code) && !busy) void look();
  };

  return (
    <Sheet label="Join a classroom" onClose={onClose}>
      <h2 className="bb-title-face charge-headline">Join a classroom</h2>
      <p className="cls-line">Type the code from your teacher, or paste the link they sent.</p>
      <form className="cls-form" onSubmit={submit}>
        <CodeField code={code} wrong={said !== null} onChange={(next) => { setCode(next); setNote(null); }} />
        <p className="cls-note" role="alert" data-shown={said !== null}>{said}</p>
        {signedIn ? (
          <Press type="submit" block size="lg" busy={busy} disabled={!isWholeCode(code)}>{busy ? "Checking" : "Continue"}</Press>
        ) : (
          <>
            <p className="cls-line">
              {viewer.kind === "guest" ? "You are playing as a guest. " : ""}A class needs an account, so your teacher knows who you are. Your code will still be here when you get back.
            </p>
            <Press type="submit" block size="lg">Sign in to join</Press>
          </>
        )}
      </form>
      <Press block variant="ghost" onClick={onClose}>Not now</Press>
    </Sheet>
  );
}

/**
 * Seven boxes drawn over ONE text field. One field, so paste, delete, dictation
 * and a screen reader all work as they do anywhere else.
 *
 * The field's own caret is hidden behind the boxes, so it always sits at the
 * end, where the lit box is. A paste replaces what is there: joined onto a full
 * wrong code it would be cut off, and the wrong code would stay.
 */
function CodeField({ code, wrong, onChange }: { readonly code: string; readonly wrong: boolean; readonly onChange: (code: string) => void }) {
  return (
    <div className="cls-code" data-wrong={wrong}>
      <input
        className="cls-code-input"
        aria-label="Class code, 7 letters and numbers"
        value={code}
        onChange={(event) => onChange(cleanCode(event.target.value))}
        onPaste={(event) => {
          event.preventDefault();
          onChange(cleanCode(event.clipboardData.getData("text")));
        }}
        onSelect={(event) => {
          const field = event.currentTarget;
          const end = field.value.length;
          const everything = field.selectionStart === 0 && field.selectionEnd === end;
          if (!everything && field.selectionStart !== end) field.setSelectionRange(end, end);
        }}
        autoFocus
        autoCapitalize="characters"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="go"
      />
      <span className="cls-code-boxes" aria-hidden>
        {Array.from({ length: CODE_LENGTH }, (_, i) => (
          <span key={i} className="cls-code-box" data-next={i === Math.min(code.length, CODE_LENGTH - 1)}>{code[i] ?? ""}</span>
        ))}
      </span>
    </div>
  );
}

/** Write the code into this page's address, so the Back button returns to the sheet with it typed in. */
function keepCodeInHistory(code: string): void {
  window.history.replaceState(window.history.state, "", hrefForJoin(code));
}

function Confirm({ preview, code, email, busy, onJoin, onBack, onClose }: {
  readonly preview: JoinPreview;
  readonly code: string;
  readonly email: string | null;
  readonly busy: boolean;
  readonly onJoin: () => void;
  readonly onBack: () => void;
  readonly onClose: () => void;
}) {
  const teacher = teacherSees(preview);
  const classmates = classmatesSee(preview);
  return (
    <Sheet label={`Join ${preview.name}`} onClose={onClose}>
      <h2 className="bb-title-face charge-headline cls-wrap">{preview.name}</h2>
      <p className="cls-line">
        {preview.term === "" ? null : `${preview.term}. `}
        {taughtBy(preview.teacher)}.
      </p>
      <dl className="cls-sees">
        <div>
          <dt>{preview.teacher ?? "Your teacher"} sees</dt>
          <dd><b>{teacher.name}</b><span>{teacher.note}</span></dd>
        </div>
        <div>
          <dt>Classmates see</dt>
          <dd><b>{classmates.name}</b><span>{classmates.note}</span></dd>
        </div>
      </dl>
      <p className="cls-line">Your teacher can also see which questions the class misses most. That list has no names.</p>
      <p className="cls-line">
        {email === null ? null : <>Joining as {email}. </>}
        <a className="cls-link" href={hrefForTab("me", "account")} onClick={() => keepCodeInHistory(code)}>Change your names</a>
      </p>
      <Press block size="lg" busy={busy} onClick={onJoin}>{busy ? "Joining" : "Join class"}</Press>
      <Press block variant="ghost" onClick={onBack} disabled={busy}>Use another code</Press>
    </Sheet>
  );
}

function InStep({ step, onClose }: { readonly step: Extract<Step, { at: "in" }>; readonly onClose: () => void }) {
  const reducedMotion = useReducedMotionPref();
  return (
    <Sheet label={step.already ? "Already in this class" : "You joined"} onClose={onClose}>
      <span aria-hidden><Berry mood="happy" behaviour={step.already ? "idle" : "bounce"} sizePx={84} reducedMotion={reducedMotion} /></span>
      <h2 className="bb-title-face charge-headline cls-wrap" role="status">
        {step.already ? `You are already in ${step.name}` : `You're in ${step.name}`}
      </h2>
      <a className="btn3d btn3d--primary btn3d--lg btn3d--block" href={hrefForClasses(step.classId)}>See your class</a>
      <Press block variant="ghost" onClick={onClose}>Back to the Feed</Press>
    </Sheet>
  );
}
