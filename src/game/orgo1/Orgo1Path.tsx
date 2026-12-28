/**
 * The Orgo I draft's path: one unit per page, drawn with the Orgo II path's own pieces (TrackSlab, RoadLine,
 * SectionDivider). Nothing is locked, because the point of the draft is to look around. A dashed stop has
 * nothing written yet; pressing it says what it will teach.
 */
import { Fragment, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { hrefForLesson, hrefForTab } from "../app/routes";
import { navigate } from "../app/useHashRoute";
import { Press } from "../app/ui/Press";
import { PathStars } from "../tabs/pathway/PathStars";
import { RoadLine, SectionDivider, TrackSlab, type NodeState } from "../tabs/pathway/PathwayTab";
import { revealWords, trackWind } from "../tabs/pathway/pathwayLayout";
import { readDone } from "./done";
import { O1_DRAFT, setO1Open } from "./gate";
import { sectionStops, unitSegment, unitStops, type O1Stop } from "./lessons";
import { O1_UNITS } from "./map.generated";
import { Orgo1Sheet } from "./Orgo1Sheet";

const UNIT_KEY = "blueberry.o1draft.unit";

function lastUnit(): string | null {
  try {
    return window.localStorage.getItem(UNIT_KEY);
  } catch {
    return null;
  }
}

export default function Orgo1Path({ segment, reducedMotion }: { readonly segment: string | undefined; readonly reducedMotion: boolean }) {
  const wanted = segment ?? lastUnit();
  const at = Math.max(0, O1_UNITS.findIndex((unit) => unitSegment(unit) === wanted));
  const unit = O1_UNITS[at]!;
  const [menuOpen, setMenuOpen] = useState(false);
  const [open, setOpen] = useState<O1Stop | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const done = readDone();
  const stops = unitStops(unit);
  const playable = stops.filter((stop) => stop.questions.length > 0);
  const next = playable.find((stop) => !done.has(stop.id))?.id ?? null;
  const cleared = playable.filter((stop) => done.has(stop.id)).length;

  // The unit bar sticks under the app header, whose height is only known once it is on screen.
  useLayoutEffect(() => {
    const header = document.querySelector("[data-app-header]");
    if (header !== null) root.current?.style.setProperty("--path-rail-top", `${Math.round(header.getBoundingClientRect().height)}px`);
    try {
      window.localStorage.setItem(UNIT_KEY, unitSegment(unit));
    } catch {
      // Not remembered, nothing else changes.
    }
  }, [unit]);

  const go = (index: number) => {
    setMenuOpen(false);
    navigate(hrefForTab("pathway", unitSegment(O1_UNITS[index]!)));
    window.scrollTo({ top: 0 });
  };
  const name = `Unit ${unit.letter} · ${unit.title}`;
  let index = -1;

  return (
    <div ref={root} className="relative isolate mx-auto flex max-w-2xl flex-col gap-4 p-4 pb-16 md:p-6 md:pb-6" data-o1-path>
      <PathStars />
      <div className={`path-pager${menuOpen ? " path-pager--menu" : ""}`} role="region" aria-label="Orgo I draft pathway map">
        <div className="path-unitbar">
          <div className="path-unitcard">
            <h2 className="path-unitcard__h">
              <button type="button" className="path-unitbar__pick" aria-controls="path-unitmenu" aria-expanded={menuOpen} aria-label={`${O1_DRAFT?.name}, ${name}. Choose a unit`} onClick={() => setMenuOpen(!menuOpen)}>
                <span className="path-unitbar__lines">
                  <span className="path-unitbar__course">{O1_DRAFT?.name}</span>
                  <span key={unit.letter} className={`path-unitbar__unit path-reveal${reducedMotion ? " path-reveal--still" : ""}`} aria-hidden>
                    {revealWords(name).map((word, w) => (
                      <Fragment key={w}>
                        {w > 0 ? " " : null}
                        <span className="path-reveal__word">
                          {word.map((letter) => (
                            <span key={letter.index} className="path-reveal__clip">
                              <span className="path-reveal__ch" style={{ "--i": letter.index } as CSSProperties}>
                                {letter.text}
                              </span>
                            </span>
                          ))}
                        </span>
                      </Fragment>
                    ))}
                  </span>
                  <span className="path-unitbar__section">{O1_DRAFT?.note}</span>
                </span>
                <svg viewBox="0 0 24 24" className="path-unitbar__caret" aria-hidden>
                  <path d="M6 9.5 12 15.5 18 9.5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
            </h2>
          </div>
          {playable.length === 0 ? null : (
            <div className="path-helprow">
              <div className="path-unitprog" role="progressbar" aria-label={`Unit ${unit.letter} stops done`} aria-valuemin={0} aria-valuemax={playable.length} aria-valuenow={cleared}>
                <span className="path-unitprog__track" aria-hidden>
                  <span className="path-unitprog__fill" style={{ width: `${(100 * cleared) / playable.length}%` }} />
                </span>
                <span className="path-unitprog__count" aria-hidden>
                  {cleared} / {playable.length}
                </span>
              </div>
            </div>
          )}
        </div>
        {menuOpen ? (
          <ul id="path-unitmenu" className="path-unitmenu" aria-label="All units">
            {O1_UNITS.map((entry, i) => {
              const all = unitStops(entry).filter((stop) => stop.kind === "lesson");
              const ready = all.filter((stop) => stop.questions.length > 0).length;
              const here = i === at;
              return (
                <li key={entry.letter} style={{ "--row": i } as CSSProperties}>
                  <a
                    href={hrefForTab("pathway", unitSegment(entry))}
                    className={`path-unitmenu__row path-unitmenu__row--${here ? "current path-unitmenu__row--here" : ready > 0 ? "open" : "locked"} press`}
                    aria-current={here ? "page" : undefined}
                    onClick={(event) => {
                      event.preventDefault();
                      go(i);
                    }}
                  >
                    <span className="path-unitmenu__lines">
                      <span className="path-unitmenu__eyebrow">Unit {entry.letter}</span>
                      <span className="path-unitmenu__name">{entry.title}</span>
                    </span>
                    <span className="path-unitmenu__state">
                      {ready} of {all.length} play
                    </span>
                  </a>
                </li>
              );
            })}
          </ul>
        ) : null}
        <section key={unit.letter} className="path-unit touch-pan-y flex flex-col" aria-label={name} data-unit-id={unitSegment(unit)}>
          <p className="path-unit__reason mx-auto w-full max-w-md">After this unit you can {unit.goal}</p>
          {/* The way back to the real course, for a phone, which has no course chip. */}
          <Press
            variant="ghost"
            size="sm"
            className="mx-auto"
            onClick={() => {
              setO1Open(false);
              navigate(hrefForTab("pathway"));
            }}
          >
            Back to Orgo II
          </Press>
          {unit.sections.map((section) => (
            <div key={section.number} className="path-section mx-auto flex w-full max-w-md flex-col">
              <SectionDivider id={`o1-section-${section.number}`} eyebrow={`Section ${section.number}`} title={section.title} />
              <RoadLine version={`${unit.letter}:${section.number}:${done.size}`} />
              <ol className="path-track flex w-full flex-col">
                {sectionStops(section).map((stop) => {
                  index += 1;
                  const written = stop.questions.length > 0;
                  const state: NodeState = !written ? "locked" : done.has(stop.id) ? "done" : stop.id === next ? "current" : "open";
                  const href = written ? hrefForLesson(stop.id) : null;
                  return (
                    <TrackSlab
                      key={stop.id}
                      state={state}
                      label={stop.title}
                      detail={`${stop.optional ? "Optional. " : ""}${!written ? "Not written yet" : state === "done" ? "Done" : "Open"}`}
                      href={href}
                      wind={trackWind(index)}
                      badge={stop.kind === "check" ? "trophy" : "concept"}
                      dim={false}
                      lane={stop.kind === "check" ? "quiz" : "main"}
                      queued={!written}
                      reducedMotion={reducedMotion}
                      onOpenNode={() => setOpen(stop)}
                      sheetNode={{ id: stop.id, kind: "spine", state, title: stop.title, blurb: stop.skill, practiceHref: href }}
                      gateNode={null}
                    />
                  );
                })}
              </ol>
            </div>
          ))}
          <nav className="mx-auto mt-8 flex w-full max-w-md justify-between gap-3" aria-label="Units">
            {at > 0 ? <Press variant="secondary" onClick={() => go(at - 1)}>Unit {O1_UNITS[at - 1]!.letter}</Press> : <span />}
            {at < O1_UNITS.length - 1 ? <Press variant="secondary" onClick={() => go(at + 1)}>Unit {O1_UNITS[at + 1]!.letter}</Press> : <span />}
          </nav>
        </section>
      </div>
      <Orgo1Sheet stop={open} done={open !== null && done.has(open.id)} onClose={() => setOpen(null)} onStart={(id) => navigate(hrefForLesson(id))} />
    </div>
  );
}
