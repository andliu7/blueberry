/**
 * A unit's reaction drill, at #/app/cards/drill/<unit> (gauntlet 1 Dec 2026,
 * piece F). Owner, 30 Nov: "there should be an interface based on this [orgo
 * dealer] for each of the units, built in with the flashcards."
 *
 * The loop the bar has, plus the part it lacks:
 *   Reaction bank   the unit's reaction types as chips, all on to start,
 *                   remembered per unit on this device
 *   New problem     a substrate RDKit has already checked, with the reagents
 *                   over the arrow (and a second reactant drawn when there is one)
 *   Answer first    pick one of four drawings, or draw it on the board
 *   Check           grades it, says why a wrong one is wrong, draws the product
 *   Tally           right of tried, the streak, and the level: two right in a
 *                   row moves up a level, a miss moves down one
 *
 * Every structure is a row the build script made (drill.ts says how). This
 * screen is lazy (CardsTab imports it on demand), the unit's data is its own
 * chunk, and the drawing board (Ketcher) loads only when Draw is opened.
 */
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";

import { hrefForSandbox, hrefForTab } from "../../app/routes";
import { navigate } from "../../app/useHashRoute";
import type { DrawReader } from "../../beats/draw/DrawEditor";
import { PATHWAY_UNITS } from "../../demo/pathwayMap";
import { drawCardFor } from "../reactionCard";
import { decks, PERSONAL_DECK_ID } from "../store";
import {
  climb,
  EMPTY_TALLY,
  gradeDraw,
  gradePick,
  inBank,
  loadDrill,
  optionsFor,
  pickNext,
  readBankOff,
  rightLine,
  START_LADDER,
  stereoLine,
  tallyAfter,
  topLevel,
  VERDICT_WORDS,
  whyWrong,
  writeBankOff,
  type DrillItem,
  type DrillUnit,
  type Ladder,
  type Tally,
  type Verdict,
} from "./drill";
import { DrillMolecule } from "./DrillMolecule";
import { loadSandboxPair } from "./sandboxLink";
import "./drill.css";

const DrawEditor = lazy(() => import("../../beats/draw/DrawEditor"));

export function drillTitle(unit: string): string {
  if (unit === "u0") return "Orgo I review";
  const title = PATHWAY_UNITS.find((u) => u.id === unit)?.title;
  return title === undefined ? "Reaction drill" : title.split(" · ")[0]!;
}

export default function DrillScreen({ unit }: { readonly unit: string }) {
  const [data, setData] = useState<DrillUnit | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    const p = loadDrill(unit);
    if (p === null) {
      setFailed(true);
      return;
    }
    p.then((d) => live && setData(d)).catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [unit]);
  const back = () => (window.history.length > 1 ? window.history.back() : navigate(hrefForTab("cards")));
  return (
    <div className="dr">
      <header className="dr-head">
        <button type="button" className="dr-back" onClick={back} aria-label="Back to Cards">
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
            <path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <div className="dr-head__text">
          <p className="dr-head__eyebrow">{drillTitle(unit)}</p>
          <h1 className="dr-head__title">Reaction drill</h1>
        </div>
      </header>
      {failed ? (
        <section className="dr-card dr-empty">
          <p>This unit has no reaction drill yet.</p>
          <a className="ct-btn ct-btn--white" href={hrefForTab("cards")}>
            Back to Cards
          </a>
        </section>
      ) : data === null ? (
        <p className="dr-wait" role="status">
          Loading the reactions
        </p>
      ) : (
        <Drill data={data} />
      )}
    </div>
  );
}

type Mode = "pick" | "draw";

interface Answered {
  readonly verdict: Verdict;
  /** The pick's key, or null for a drawing or "show me". */
  readonly picked: string | null;
  readonly gaveUp: boolean;
}

function Drill({ data }: { readonly data: DrillUnit }) {
  const [off, setOff] = useState<ReadonlySet<string>>(() => readBankOff(data.unit));
  const items = useMemo(() => inBank(data, off), [data, off]);
  const top = useMemo(() => topLevel(items), [items]);
  const [ladder, setLadder] = useState<Ladder>(START_LADDER);
  const [tally, setTally] = useState<Tally>(EMPTY_TALLY);
  const seen = useRef(new Set<string>());
  const rand = useRef(Math.random);
  const [item, setItem] = useState<DrillItem | null>(() => pickNext(items, START_LADDER, seen.current, null, Math.random));
  const [mode, setMode] = useState<Mode>("pick");
  const [choice, setChoice] = useState<string | null>(null);
  const [answered, setAnswered] = useState<Answered | null>(null);
  const [drawing, setDrawing] = useState(false);
  const [saved, setSaved] = useState(false);
  const dock = useRef<HTMLDivElement>(null);

  // A bank change that leaves the current problem out draws a new one.
  useEffect(() => {
    if (item === null || off.has(item.family)) {
      setItem(pickNext(items, ladder, seen.current, null, rand.current));
      setChoice(null);
      setAnswered(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items]);

  const toggle = (family: string) => {
    const next = new Set(off);
    if (next.has(family)) next.delete(family);
    else next.add(family);
    setOff(next);
    writeBankOff(data.unit, next);
  };
  const setAll = (on: boolean) => {
    const next = new Set(on ? [] : data.families.map((f) => f.id));
    setOff(next);
    writeBankOff(data.unit, next);
  };

  const finish = (verdict: Verdict, picked: string | null, gaveUp = false) => {
    if (item === null || answered !== null) return;
    const right = verdict === "right" && !gaveUp;
    setAnswered({ verdict, picked, gaveUp });
    setTally((t) => tallyAfter(t, right));
    setLadder((l) => climb(l, right, top));
    seen.current.add(item.id);
    setSaved(false);
  };

  const next = () => {
    const n = pickNext(items, ladder, seen.current, item?.id ?? null, rand.current);
    if (n !== null && items.every((it) => seen.current.has(it.id))) seen.current.clear();
    setItem(n);
    setChoice(null);
    setAnswered(null);
    setSaved(false);
    window.scrollTo({ top: 0 });
  };

  // After Check: the same reaction in the sandbox, when its table holds this exact pair.
  const [sandboxPair, setSandboxPair] = useState<string | null>(null);
  const isAnswered = answered !== null;
  useEffect(() => {
    setSandboxPair(null);
    if (!isAnswered || item === null) return;
    let live = true;
    void loadSandboxPair(item).then((pair) => live && setSandboxPair(pair));
    return () => {
      live = false;
    };
  }, [isAnswered, item]);

  const fam = item === null ? null : data.families.find((f) => f.id === item.family) ?? null;
  const options = useMemo(() => (item === null ? [] : optionsFor(item)), [item]);
  const right = answered !== null && answered.verdict === "right" && !answered.gaveUp;
  const canSave = answered !== null && !right && item !== null && !item.family.startsWith("sandbox:");

  return (
    <>
      <Tallies tally={tally} ladder={ladder} top={top} />
      <Bank data={data} off={off} onToggle={toggle} onAll={setAll} />
      {item === null || fam === null ? (
        <section className="dr-card dr-empty">
          <p>Your bank is empty. Turn on at least one reaction above.</p>
        </section>
      ) : (
        <>
          <section className="dr-card dr-problem" aria-label="Problem">
            <p className="dr-problem__family">
              {/* The reaction's name waits until Check: naming it first would answer half the question. */}
              {answered === null ? "What forms?" : item.familyName}
              <span className="dr-level" aria-label={`Level ${item.level} of 3`}>
                {[1, 2, 3].map((l) => (
                  <span key={l} className={`dr-level__pip${l <= item.level ? " is-on" : ""}`} />
                ))}
              </span>
            </p>
            <div className="dr-scheme">
              <figure className="dr-scheme__mol">
                <DrillMolecule mol={item.substrate} label={item.substrateName} />
                <figcaption>{item.twice ? `2 × ${item.substrateName}` : item.substrateName}</figcaption>
              </figure>
              {item.partner !== null && (
                <>
                  <span className="dr-scheme__plus" aria-hidden="true">
                    +
                  </span>
                  <figure className="dr-scheme__mol">
                    <DrillMolecule mol={item.partner} label={item.partnerName ?? "second reactant"} size="sm" />
                    <figcaption>{item.partnerName}</figcaption>
                  </figure>
                </>
              )}
              <div className="dr-arrow" aria-label={`Reagents: ${item.reagents.join(", then ")}`}>
                <span className="dr-arrow__over">
                  {item.reagents.map((r) => (
                    <span key={r}>{r}</span>
                  ))}
                </span>
                <svg viewBox="0 0 96 14" width="96" height="14" aria-hidden="true">
                  <path d="M2 7h86M82 2l9 5-9 5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
              {answered === null ? (
                <span className="dr-scheme__q" aria-label="Product: your answer">
                  ?
                </span>
              ) : (
                <figure className="dr-scheme__mol dr-scheme__mol--answer">
                  <DrillMolecule mol={item.products[0]!} label="the product" />
                  <figcaption>{item.products.length > 1 && item.stereo !== "racemic" && item.stereo !== "meso" ? "para (ortho forms too)" : "the product"}</figcaption>
                </figure>
              )}
            </div>
          </section>

          {answered === null ? (
            <section className="dr-card dr-answer" aria-label="Your answer">
              <div className="dr-switch" role="tablist" aria-label="How to answer">
                <button type="button" role="tab" aria-selected={mode === "pick"} onClick={() => setMode("pick")}>
                  Pick
                </button>
                <button type="button" role="tab" aria-selected={mode === "draw"} onClick={() => setMode("draw")}>
                  Draw
                </button>
              </div>
              {mode === "pick" ? (
                <>
                  <p className="dr-ask">Pick the main product.</p>
                  <div className="dr-options" role="radiogroup" aria-label="Choices">
                    {options.map((o, i) => (
                      <button
                        key={o.key}
                        type="button"
                        role="radio"
                        aria-checked={choice === o.key}
                        className={`dr-option${choice === o.key ? " is-chosen" : ""}`}
                        onClick={() => setChoice(o.key)}
                      >
                        <span className="dr-option__tag">{"ABCD"[i]}</span>
                        <DrillMolecule mol={o.mol} label={`Choice ${"ABCD"[i]}`} size="sm" />
                      </button>
                    ))}
                  </div>
                </>
              ) : (
                <div className="dr-draw">
                  <p className="dr-ask">Draw the main product, with wedges where they matter.</p>
                  <button type="button" className="ct-btn ct-btn--white" onClick={() => setDrawing(true)}>
                    Open the drawing board
                  </button>
                </div>
              )}
            </section>
          ) : (
            <Result item={item} answered={answered} options={options} saved={saved} canSave={canSave} sandboxPair={sandboxPair} onSave={() => {
              const card = drawCardFor(item.family, new Date());
              if (card !== null) {
                decks.saveCard(card, PERSONAL_DECK_ID);
                setSaved(true);
              }
            }} />
          )}

          <div className="dr-dock" ref={dock}>
            {answered === null ? (
              <>
                <button type="button" className="ct-btn ct-btn--ghost" onClick={() => finish("wrong", null, true)}>
                  Show me
                </button>
                {mode === "pick" ? (
                  <button type="button" className="ct-btn dr-dock__main" disabled={choice === null} onClick={() => choice !== null && finish(gradePick(item, choice), choice)}>
                    Check
                  </button>
                ) : (
                  <button type="button" className="ct-btn dr-dock__main" onClick={() => setDrawing(true)}>
                    Draw and check
                  </button>
                )}
              </>
            ) : (
              <button type="button" className={`ct-btn dr-dock__main${right ? " ct-btn--good" : ""}`} onClick={next}>
                New problem
              </button>
            )}
          </div>
          {drawing && (
            <DrawSheet
              onClose={() => setDrawing(false)}
              onInchi={(inchi) => {
                setDrawing(false);
                finish(gradeDraw(item, inchi), null);
              }}
            />
          )}
        </>
      )}
    </>
  );
}

function Tallies({ tally, ladder, top }: { readonly tally: Tally; readonly ladder: Ladder; readonly top: number }) {
  return (
    <section className="dr-tally" aria-label="Your run">
      <div className="dr-tally__cell">
        <span className="dr-tally__num">
          {tally.right}
          <span className="dr-tally__of"> / {tally.tried}</span>
        </span>
        <span className="dr-tally__label">right</span>
      </div>
      <div className="dr-tally__cell">
        <span className="dr-tally__num">{tally.streak}</span>
        <span className="dr-tally__label">in a row</span>
      </div>
      <div className="dr-tally__cell">
        <span className="dr-tally__num">
          {ladder.level}
          <span className="dr-tally__of"> / {top}</span>
        </span>
        <span className="dr-tally__label">{ladder.gotIt ? "level · got it" : "level"}</span>
      </div>
    </section>
  );
}

function Bank({ data, off, onToggle, onAll }: { readonly data: DrillUnit; readonly off: ReadonlySet<string>; readonly onToggle: (id: string) => void; readonly onAll: (on: boolean) => void }) {
  const on = data.families.length - data.families.filter((f) => off.has(f.id)).length;
  return (
    <details className="dr-card dr-bank" open={typeof window !== "undefined" && window.matchMedia?.("(min-width: 768px)").matches}>
      <summary className="dr-bank__head">
        <span className="dr-bank__title">Reaction bank</span>
        <span className="dr-bank__count">
          {on} of {data.families.length} on
        </span>
      </summary>
      <div className="dr-bank__all">
        <button type="button" className="dr-link" onClick={() => onAll(true)}>
          All on
        </button>
        <button type="button" className="dr-link" onClick={() => onAll(false)}>
          All off
        </button>
      </div>
      <ul className="dr-bank__list">
        {data.families.map((f) => (
          <li key={f.id}>
            <button type="button" className={`dr-chip${off.has(f.id) ? "" : " is-on"}`} aria-pressed={!off.has(f.id)} onClick={() => onToggle(f.id)}>
              <span className="dr-chip__box" aria-hidden="true">
                {off.has(f.id) ? "" : "✓"}
              </span>
              {f.name}
            </button>
          </li>
        ))}
      </ul>
    </details>
  );
}

export function Result({
  item,
  answered,
  options,
  saved,
  canSave,
  sandboxPair = null,
  onSave,
}: {
  readonly item: DrillItem;
  readonly answered: Answered;
  readonly options: ReturnType<typeof optionsFor>;
  readonly saved: boolean;
  readonly canSave: boolean;
  /** The sandbox pair that is this reaction (sandboxLink.ts), or null to hide the link. */
  readonly sandboxPair?: string | null;
  readonly onSave: () => void;
}) {
  const right = answered.verdict === "right" && !answered.gaveUp;
  const picked = answered.picked === null ? null : (options.find((o) => o.key === answered.picked) ?? null);
  const stereo = stereoLine(item);
  return (
    <section className={`dr-card dr-result ${right ? "is-right" : "is-wrong"}`} aria-live="polite">
      <h2 className="dr-result__title">{answered.gaveUp ? "Here it is." : VERDICT_WORDS[answered.verdict]}</h2>
      {!right && picked !== null && picked.why !== null && <p className="dr-result__why">{whyWrong(item, picked.why, picked.from)}</p>}
      {!right && answered.picked === null && !answered.gaveUp && answered.verdict === "wrong" && <p className="dr-result__why">Look again at which bonds break and form.</p>}
      <p>{rightLine(item)}</p>
      {stereo !== null && <p className="dr-result__stereo">{stereo}</p>}
      {item.products.length > 1 && (
        <div className="dr-result__all" aria-label="Every accepted answer">
          {item.products.map((p, i) => (
            <DrillMolecule key={p.id} mol={p} label={`Accepted answer ${i + 1}`} size="sm" />
          ))}
        </div>
      )}
      {item.minor.length > 0 && (
        <div className="dr-result__minor">
          <p>The minor product:</p>
          {item.minor.map((m) => (
            <DrillMolecule key={m.id} mol={m} label="the minor product" size="sm" />
          ))}
        </div>
      )}
      {(canSave || sandboxPair !== null) && (
        <div className="dr-result__actions">
          {canSave && (
            <button type="button" className="ct-btn ct-btn--white" disabled={saved} onClick={onSave}>
              {saved ? `Saved to your deck` : `Save the ${item.familyName} card`}
            </button>
          )}
          {sandboxPair !== null && (
            <a className="ct-btn ct-btn--white dr-result__sandbox" href={hrefForSandbox("react", sandboxPair)}>
              Open in Sandbox
            </a>
          )}
        </div>
      )}
    </section>
  );
}

function DrawSheet({ onClose, onInchi }: { readonly onClose: () => void; readonly onInchi: (inchi: string) => void }) {
  const reader = useRef<DrawReader | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const use = async () => {
    if (reader.current === null) return;
    setBusy(true);
    setMsg(null);
    const inchi = await reader.current.inchi();
    setBusy(false);
    if (inchi === "") return setMsg("Draw a molecule first.");
    if (inchi === null) return setMsg("I can't read that drawing. Check every atom has the right bonds.");
    onInchi(inchi);
  };
  return (
    <div className="dr-sheet" role="dialog" aria-modal="true" aria-label="Draw the product">
      <div className="dr-sheet__card">
        <div className="dr-sheet__head">
          <h2>Draw the main product</h2>
          <button type="button" className="ct-btn ct-btn--white" onClick={onClose}>
            Close
          </button>
        </div>
        <div className="draw-beat__canvas dr-sheet__board">
          <Suspense fallback={<p className="draw-beat__wait" role="status">Loading the drawing board</p>}>
            <DrawEditor
              stereo
              onReady={(r) => {
                reader.current = r;
                setReady(true);
              }}
            />
          </Suspense>
        </div>
        {msg !== null && (
          <p className="dr-sheet__error" role="alert">
            {msg}
          </p>
        )}
        <button type="button" className="ct-btn dr-dock__main" disabled={!ready || busy} onClick={() => void use()}>
          Check my product
        </button>
      </div>
    </div>
  );
}
