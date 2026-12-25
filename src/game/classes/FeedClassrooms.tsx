/**
 * Classrooms in the Feed: a "Join a classroom" card, or your classes once you
 * have one. The only class screen that loads with the Feed. The sheet and the
 * class pages load when they are opened.
 */

import { useEffect, useState } from "react";
import { Press } from "../app/ui/Press";
import { hrefForClasses } from "../app/routes";
import type { MyClass } from "./client";
import { useMyClasses, useViewer } from "./hooks";
import { JoinSheetLoader } from "./JoinSheetLoader";
import { codeInLink, dropCodeFromLink, NOT_OPEN } from "./model";
import "./classes.css";

/** "Not now" on the card. It stays as a small row, so the way in is never lost. */
const SMALL_KEY = "blueberry.feed.joinCard.v1";
const readSmall = (): boolean => {
  try {
    return window.localStorage.getItem(SMALL_KEY) === "small";
  } catch {
    return false;
  }
};

export function FeedClassrooms() {
  const viewer = useViewer();
  const { classes, canCreate, why, reload } = useMyClasses(viewer);
  const [small, setSmall] = useState(readSmall);
  /** The code the sheet opened with, or null while it is closed. */
  const [sheet, setSheet] = useState<string | null>(codeInLink);

  // An invite link pasted while the Feed is already open changes only the hash.
  useEffect(() => {
    const onHash = () => {
      const code = codeInLink();
      if (code !== null) setSheet(code);
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const open = () => setSheet("");
  const close = () => {
    dropCodeFromLink();
    setSheet(null);
  };
  const shrink = () => {
    setSmall(true);
    try {
      window.localStorage.setItem(SMALL_KEY, "small");
    } catch {
      /* storage blocked: it is small for this visit */
    }
  };

  const mine = classes ?? [];
  return (
    <>
      {mine.length > 0 ? (
        <section className="fd-card" aria-labelledby="feed-classes-title">
          <h2 id="feed-classes-title" className="feed-heading">Your classes</h2>
          <ClassRows classes={mine} />
          <div className="cls-actions">
            <button type="button" className="cls-link" onClick={open}>Join another class</button>
            {canCreate ? <a className="cls-link" href={hrefForClasses("new")}>Make a class</a> : null}
          </div>
        </section>
      ) : viewer.kind === "in" && classes !== null && !small ? (
        <section className="fd-card cls-join" aria-labelledby="feed-join-title">
          <div>
            <h2 id="feed-join-title" className="feed-heading">Join a classroom</h2>
            <p className="cls-line">Got a code from your teacher? Enter it to join their class.</p>
          </div>
          <Press variant="secondary" block onClick={open}>Enter a code</Press>
          <div className="cls-actions">
            <button type="button" className="cls-link" onClick={shrink}>Not now</button>
            {canCreate ? <a className="cls-link" href={hrefForClasses("new")}>Make a class</a> : null}
          </div>
        </section>
      ) : viewer.kind === "wait" || (viewer.kind === "in" && classes === null && why === null) ? null : (
        <button type="button" className="cls-row press" onClick={open}>
          <span className="cls-row-main">
            <span className="cls-row-title">Join a classroom</span>
            <span className="cls-row-line">{why === "not_ready" ? NOT_OPEN : "Enter a code from your teacher"}</span>
          </span>
          <span className="cls-chevron" aria-hidden>›</span>
        </button>
      )}
      {sheet === null || viewer.kind === "wait" ? null : (
        <JoinSheetLoader key={sheet} viewer={viewer} code={sheet} notOpen={why === "not_ready"} onClose={close} onJoined={reload} />
      )}
    </>
  );
}

/** One line per class. Shared with the "Your classes" page. */
export function ClassRows({ classes }: { readonly classes: readonly MyClass[] }) {
  return (
    <ul className="cls-list">
      {classes.map((one) => (
        <li key={one.id}>
          <a className="cls-class press" href={hrefForClasses(one.id)}>
            <span className="cls-row-main">
              <span className="cls-row-title">{one.name}</span>
              <span className="cls-row-line">{[one.role === "teacher" ? "You teach this" : one.teacher, one.term].filter(Boolean).join(" · ")}</span>
            </span>
            <span className="cls-chevron" aria-hidden>›</span>
          </a>
        </li>
      ))}
    </ul>
  );
}
