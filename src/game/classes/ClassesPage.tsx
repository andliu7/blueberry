/** Classrooms' own pages: your classes, one class, and the make-a-class form. Inside the shell, Feed lit. */

import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { useAuth } from "@/lib/AuthContext";
import { rememberReturn } from "@/lib/returnTo";
import { Press } from "../app/ui/Press";
import { hrefForClasses, hrefForTab } from "../app/routes";
import { BloomAvatar } from "../tabs/social/BloomAvatar";
import { classroomsClient, devScene, type ClassPageData, type Member, type Why } from "./client";
import { ClassRows } from "./FeedClassrooms";
import { useMyClasses, useViewer, type Viewer } from "./hooks";
import { JoinSheetLoader } from "./JoinSheetLoader";
import { MostMissed } from "./MostMissed";
import { inviteLink, NOT_OPEN, rosterRows, secondName, shownName, taughtBy, WHY_NOTE } from "./model";
import { Sheet } from "./Sheet";
import "./classes.css";

export default function ClassesPage({ view, classId }: { readonly view: "list" | "new" | "class"; readonly classId: string | null }) {
  const viewer = useViewer();
  if (viewer.kind === "wait") return <Frame back={hrefForTab("feed")} backLabel="Feed"><Loading /></Frame>;
  if (viewer.kind !== "in") return <SignedOut />;
  if (view === "new") return <NewClass viewer={viewer} />;
  // The key makes a different class a fresh page, so one class's members never show under another's name.
  if (view === "class" && classId !== null) return <OneClass key={classId} id={classId} me={viewer.userId} />;
  return <List viewer={viewer} />;
}

/* ------------------------------------------------------------- the frame -- */

function Frame({ back, backLabel, children }: { readonly back: string; readonly backLabel: string; readonly children: ReactNode }) {
  return (
    <div className="cls-page">
      <a className="cls-back" href={back}><span aria-hidden>‹</span> {backLabel}</a>
      {children}
    </div>
  );
}

function Loading() {
  return (
    <div className="cls-loading" role="status">
      <span className="sr-only">Loading</span>
      <span /><span /><span />
    </div>
  );
}

/** One sentence and one way on, for every state that has nothing to show. */
function Plain({ title, line, children }: { readonly title: string; readonly line: string; readonly children?: ReactNode }) {
  return (
    <section className="cls-card">
      <h1 className="cls-title">{title}</h1>
      <p className="cls-line">{line}</p>
      {children}
    </section>
  );
}

function Trouble({ why, retry }: { readonly why: Why; readonly retry: () => void }) {
  if (why === "not_ready") return <Plain title={NOT_OPEN} line="When they open, your classes show here." />;
  return <Plain title="This page did not load" line={WHY_NOTE[why]}><Press variant="secondary" onClick={retry}>Try again</Press></Plain>;
}

function SignedOut() {
  return (
    <Frame back={hrefForTab("feed")} backLabel="Feed">
      <Plain title="Sign in to see your classes" line="A class belongs to your account, so it is there on every device you use.">
        <a className="btn3d btn3d--primary" href="#/signin" onClick={() => rememberReturn(hrefForClasses())}>Sign in</a>
      </Plain>
    </Frame>
  );
}

/* -------------------------------------------------------------- the list -- */

function List({ viewer }: { readonly viewer: Viewer }) {
  const { classes, canCreate, why, reload } = useMyClasses(viewer);
  const [joining, setJoining] = useState(false);
  return (
    <Frame back={hrefForTab("feed")} backLabel="Feed">
      {classes === null ? (why === null ? <Loading /> : <Trouble why={why} retry={reload} />) : (
        <>
          <h1 className="cls-title">Your classes</h1>
          {classes.length === 0 ? <p className="cls-line">You are not in a class yet.</p> : <section className="cls-card"><ClassRows classes={classes} /></section>}
          <div className="cls-buttons">
            <Press onClick={() => setJoining(true)}>Join a classroom</Press>
            {canCreate ? <a className="btn3d btn3d--secondary" href={hrefForClasses("new")}>Make a class</a> : null}
          </div>
        </>
      )}
      {joining ? (
        <JoinSheetLoader viewer={viewer} code="" onClose={() => setJoining(false)} onJoined={reload} />
      ) : null}
    </Frame>
  );
}

/* ---------------------------------------------------------- make a class -- */

function NewClass({ viewer }: { readonly viewer: Viewer }) {
  const { classes, canCreate, why, reload } = useMyClasses(viewer);
  const { profileDisplayName } = useAuth();
  const shown = devScene() === null ? profileDisplayName : "Dr Lee";
  const [name, setName] = useState("");
  const [term, setTerm] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault();
    if (name.trim() === "") return setNote("Give the class a name first.");
    setBusy(true);
    const result = await (await classroomsClient()).createClass(name.trim(), term.trim());
    setBusy(false);
    if (result.ok) window.location.hash = hrefForClasses(result.value);
    else setNote(WHY_NOTE[result.why]);
  }

  return (
    <Frame back={hrefForTab("feed")} backLabel="Feed">
      {classes === null ? (why === null ? <Loading /> : <Trouble why={why} retry={reload} />) : !canCreate ? (
        <Plain title="Making a class is for teachers" line="Your account is not set up to teach yet. If you teach, email us from Contact and we will add you.">
          <a className="btn3d btn3d--secondary" href="#/about">Contact us</a>
        </Plain>
      ) : (
        <form className="cls-card" onSubmit={(event) => void submit(event)}>
          <h1 className="cls-title">Make a class</h1>
          <label className="cls-field">
            <span>Class name</span>
            <input value={name} maxLength={80} placeholder="Organic Chemistry II" autoComplete="off" onChange={(e) => { setName(e.target.value); setNote(null); }} />
          </label>
          <label className="cls-field">
            <span>Term</span>
            <input value={term} maxLength={40} placeholder="Spring 2027" autoComplete="off" onChange={(e) => setTerm(e.target.value)} />
          </label>
          <p className="cls-line">
            {shown === null ? "Students see no name for you until you pick a display name. " : <>Students see your name as <b>{shown}</b>. </>}
            <a className="cls-link" href={hrefForTab("me", "account")}>{shown === null ? "Pick one" : "Change it"}</a>
          </p>
          <p className="cls-note" role="alert" data-shown={note !== null}>{note}</p>
          <Press type="submit" size="lg" block busy={busy}>{busy ? "Making it" : "Make class"}</Press>
        </form>
      )}
    </Frame>
  );
}

/* ------------------------------------------------------------- one class -- */

function OneClass({ id, me }: { readonly id: string; readonly me: string }) {
  /** Undefined while loading; null when there is no such class for this person. */
  const [page, setPage] = useState<ClassPageData | null | undefined>(undefined);
  const [why, setWhy] = useState<Why | null>(null);
  const [turn, setTurn] = useState(0);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    let live = true;
    void classroomsClient().then((client) => client.classPage(id)).then((result) => {
      if (!live) return;
      if (result.ok) setPage(result.value);
      setWhy(result.ok ? null : result.why);
    });
    return () => {
      live = false;
    };
  }, [id, turn]);

  const change = useCallback((next: Partial<ClassPageData>) => setPage((now) => (now ? { ...now, ...next } : now)), []);
  const retry = () => {
    setWhy(null);
    setTurn((n) => n + 1);
  };

  return (
    <Frame back={hrefForTab("feed")} backLabel="Feed">
      {why !== null ? <Trouble why={why} retry={retry} /> : page === undefined ? <Loading /> : page === null ? (
        <Plain title="You are not in this class" line="It may have closed, or this link belongs to someone else. If you have a code, join from the Feed.">
          <a className="btn3d btn3d--secondary" href={hrefForTab("feed")}>Go to the Feed</a>
        </Plain>
      ) : (
        <>
          <header className="cls-head">
            <h1 className="cls-title">{page.name}</h1>
            <p className="cls-line">{[page.term, page.iOwn ? "You teach this class" : taughtBy(page.teacher)].filter(Boolean).join(" · ")}</p>
          </header>
          {page.iTeach && page.code !== null ? <CodeCard page={page} code={page.code} change={change} /> : null}
          {page.iTeach ? <MostMissed classId={page.id} /> : null}
          <Members page={page} me={me} />
          {page.iOwn ? null : (
            <Press variant="ghost" className="cls-leave" onClick={() => setLeaving(true)}>Leave class</Press>
          )}
          {leaving ? <Leave page={page} onClose={() => setLeaving(false)} /> : null}
        </>
      )}
    </Frame>
  );
}

function CodeCard({ page, code, change }: { readonly page: ClassPageData; readonly code: string; readonly change: (next: Partial<ClassPageData>) => void }) {
  const [said, setSaid] = useState("");
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState<"code" | "join" | null>(null);

  async function copy(what: string, done: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(what);
      setSaid(done);
    } catch {
      // The browser refused the clipboard, so show the text to copy by hand.
      setSaid(`Copy this: ${what}`);
    }
  }
  async function newCode(): Promise<void> {
    setBusy("code");
    const result = await (await classroomsClient()).newCode(page.id);
    setBusy(null);
    setAsking(false);
    if (result.ok) change({ code: result.value });
    setSaid(result.ok ? "New code saved. The old one no longer works." : WHY_NOTE[result.why]);
  }
  async function setJoining(on: boolean): Promise<void> {
    setBusy("join");
    const result = await (await classroomsClient()).setJoining(page.id, on);
    setBusy(null);
    if (result.ok) change({ joinOn: on });
    setSaid(result.ok ? (on ? "Joining is on." : "Joining is off. The code does nothing until you turn it back on.") : WHY_NOTE[result.why]);
  }

  return (
    <section className="cls-card" aria-labelledby="cls-code-title">
      <h2 id="cls-code-title" className="cls-heading">Class code</h2>
      <p className="cls-big-code" data-off={!page.joinOn}>
        <span aria-hidden>{code}</span>
        <span className="sr-only">{[...code].join(" ")}</span>
      </p>
      <div className="cls-buttons">
        <Press disabled={!page.joinOn} onClick={() => void copy(inviteLink(code), "Link copied. Students who open it get the code filled in.")}>Copy link</Press>
        <Press variant="secondary" disabled={!page.joinOn} onClick={() => void copy(code, "Code copied.")}>Copy code</Press>
        <Press variant="ghost" onClick={() => setAsking(true)}>New code</Press>
      </div>
      <label className="cls-switch">
        <span>New students can join</span>
        <input type="checkbox" role="switch" checked={page.joinOn} disabled={busy === "join"} onChange={(e) => void setJoining(e.target.checked)} />
      </label>
      <p className="cls-line cls-said" role="status">{said}</p>
      {asking ? (
        <Sheet label="Make a new code" onClose={() => setAsking(false)}>
          <h2 className="bb-title-face charge-headline">Make a new code?</h2>
          <p className="cls-line">The old code and link stop working right away. Everyone already in the class stays in.</p>
          <Press block size="lg" busy={busy === "code"} onClick={() => void newCode()}>Make a new code</Press>
          <Press block variant="ghost" onClick={() => setAsking(false)}>Keep this one</Press>
        </Sheet>
      ) : null}
    </section>
  );
}

function Members({ page, me }: { readonly page: ClassPageData; readonly me: string }) {
  const students = page.members.filter((member) => member.role === "student").length;
  return (
    <section className="cls-card" aria-labelledby="cls-members-title">
      <h2 id="cls-members-title" className="cls-heading">Members <span className="cls-count">{page.members.length}</span></h2>
      {page.iTeach ? <p className="cls-line">You see real names because you teach this class. Students see display names.</p> : null}
      <ul className="cls-list">
        {rosterRows(page).map((row) =>
          row.kind === "bloom" ? (
            <li key="bloom" className="cls-member">
              <BloomAvatar />
              <span className="cls-row-main"><span className="cls-row-title">Bloom</span></span>
              <span className="cls-role">Study buddy</span>
            </li>
          ) : (
            <li key={row.member.userId} className="cls-member">
              <Face member={row.member} />
              <span className="cls-row-main">
                <span className="cls-row-title">{shownName(row.member)}{row.member.userId === me ? <span className="cls-you"> (you)</span> : null}</span>
                {secondName(row.member) === null ? null : <span className="cls-row-line">{secondName(row.member)}</span>}
              </span>
              {row.label === "" ? null : <span className="cls-role">{row.label}</span>}
            </li>
          ),
        )}
      </ul>
      {students === 0 ? <p className="cls-line">No students yet. Share the code and they show up here.</p> : null}
    </section>
  );
}

/** A member's picture, or the first letter of the name on their row. */
function Face({ member }: { readonly member: Member }) {
  if (member.avatarUrl !== null) return <img className="cls-face" src={member.avatarUrl} alt="" loading="lazy" />;
  return <span className="cls-face" aria-hidden>{shownName(member).slice(0, 1).toUpperCase()}</span>;
}

function Leave({ page, onClose }: { readonly page: ClassPageData; readonly onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  async function leave(): Promise<void> {
    setBusy(true);
    const result = await (await classroomsClient()).leave(page.id);
    setBusy(false);
    if (result.ok) window.location.hash = hrefForTab("feed");
    else setNote(WHY_NOTE[result.why]);
  }
  return (
    <Sheet label={`Leave ${page.name}`} onClose={onClose}>
      <h2 className="bb-title-face charge-headline cls-wrap">Leave {page.name}?</h2>
      <p className="cls-line">You come off the class list. Your own progress stays yours, and you can join again with the code.</p>
      <p className="cls-note" role="alert" data-shown={note !== null}>{note}</p>
      <Press block size="lg" onClick={onClose}>Stay in class</Press>
      <Press block variant="ghost" className="cls-leave" busy={busy} onClick={() => void leave()}>Leave class</Press>
    </Sheet>
  );
}
