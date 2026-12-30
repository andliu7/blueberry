/**
 * A unit's reaction drill, at #/app/cards/drill/<unit> (gauntlet 1 Dec 2026,
 * piece F). Owner, 30 Nov: "there should be an interface based on this [orgo
 * dealer] for each of the units, built in with the flashcards."
 *
 * The loop the bar has, plus the part it lacks:
 *   Reaction bank   the unit's reaction types as one sortable list (course
 *                   order, A to Z, most missed, most problems), all on to
 *                   start, remembered per unit on this device
 *   New problem     a substrate RDKit has already checked, with the reagents
 *                   over the arrow (and a second reactant drawn when there is one)
 *   Answer first    pick one of four drawings, sketch it with a pen ("Draw it",
 *                   Andrew 3 Dec: compare with the real product, mark it
 *                   yourself, and the mark counts like a pick), or draw it on
 *                   the board. The way chosen is remembered on this device
 *   Check           grades it, says why a wrong one is wrong, draws the product
 *   Tally           right of tried, the streak, and the level: two right in a
 *                   row moves up a level, a miss moves down one
 *
 * Every structure is a row the build script made (drill.ts says how). This
 * screen is lazy (CardsTab imports it on demand), the unit's data is its own
 * chunk, and the drawing board (Ketcher) loads only when Draw is opened.
 *
 * Points to: drill.ts (all the rules, and the localStorage reads and writes),
 * DrillMolecule.tsx (draws a structure), SketchPad.tsx and sketch.ts (the pen),
 * sandboxLink.ts (the "Open in Sandbox" link), ../reactionCard.ts and ../store.ts (saving
 * a card to the student's deck), ../../beats/draw/DrawEditor.tsx (the drawing board),
 * ../../demo/pathwayMap.ts (unit names), ../../app/routes.ts (links), drill.css (the look).
 * Used by: src/game/tabs/cards/CardsTab.tsx, which shows it when the address is
 * #/app/cards/drill/<unit>. The tests drillPenAndBank and cardsChoices also use parts of it.
 * Stored in: localStorage, through drill.ts (its header lists the key names). The score is
 * memory only. "Save the card" writes to the student's own deck through ../store.ts.
 */
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";

import { AnswerCheck } from "@/components/ui/answer-check";
import { hrefForSandbox, hrefForTab } from "../../app/routes";
import { navigate } from "../../app/useHashRoute";
import type { DrawReader } from "../../beats/draw/DrawEditor";
import { useTapGuard } from "../../beats/tapGuard";
import { PATHWAY_UNITS } from "../../demo/pathwayMap";
import { drawCardFor } from "../reactionCard";
import { decks, PERSONAL_DECK_ID } from "../store";
import {
  BANK_SORTS,
  EMPTY_TALLY,
  gradeDraw,
  gradePick,
  inBank,
  loadDrill,
  missedAfter,
  optionsFor,
  pickNext,
  readBankOff,
  readMissed,
  readMode,
  readSort,
  rightLine,
  scoreAnswer,
  SELF_WORDS,
  selfVerdict,
  sortFamilies,
  START_LADDER,
  stereoLine,
  topLevel,
  VERDICT_WORDS,
  whyWrong,
  writeBankOff,
  writeMissed,
  writeMode,
  writeSort,
  type AnswerMode,
  type BankSort,
  type DrillItem,
  type DrillUnit,
  type Ladder,
  type Missed,
  type Score,
  type Tally,
  type Verdict,
} from "./drill";
import { DrillMolecule } from "./DrillMolecule";
import { loadSandboxPair } from "./sandboxLink";
import type { InkStroke } from "./sketch";
import { SketchPad, SketchView } from "./SketchPad";
import "./drill.css";

// The drawing board is large, so it is fetched only when the student opens it.
const DrawEditor = lazy(() => import("../../beats/draw/DrawEditor"));

/**
 * The small heading over "Reaction drill": the unit's name from the course map
 * (pathwayMap.ts), or "Orgo I review" for unit 0.
 */
export function drillTitle(unit: string): string {
  if (unit === "u0") return "Orgo I review";
  const title = PATHWAY_UNITS.find((u) => u.id === unit)?.title;
  return title === undefined ? "Reaction drill" : title.split(" · ")[0]!;
}

/**
 * The page. `unit` comes from the address (CardsTab.tsx reads it). It loads that unit's data,
 * then shows the drill, a loading line, or a "no drill yet" card.
 */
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
  // Back goes to where the student came from, or to the Cards tab if this page was opened directly.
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

// The three tabs over the answer area.
const MODE_TABS: readonly { readonly id: AnswerMode; readonly label: string }[] = [
  { id: "pick", label: "Pick" },
  { id: "pen", label: "Draw it" },
  { id: "board", label: "Board" },
];

// What the student did on the current problem, once they have answered.
interface Answered {
  readonly verdict: Verdict;
  /** The pick's key, or null for a drawing, a sketch or "show me". */
  readonly picked: string | null;
  readonly gaveUp: boolean;
  /** A sketch the student marked "Got it" or "Not yet" themselves. */
  readonly self?: boolean;
}

/**
 * The drill itself, once the data is loaded. It holds everything for one sitting: the bank,
 * the score, the current problem and the answer in progress.
 */
function Drill({ data }: { readonly data: DrillUnit }) {
  // `off` is the set of reaction types switched off in the bank. `items` are the problems still
  // in play, and `top` is the highest level among them.
  const [off, setOff] = useState<ReadonlySet<string>>(() => readBankOff(data.unit));
  const items = useMemo(() => inBank(data, off), [data, off]);
  const top = useMemo(() => topLevel(items), [items]);
  const [score, setScore] = useState<Score>({ tally: EMPTY_TALLY, ladder: START_LADDER });
  const { tally, ladder } = score;
  const [missed, setMissed] = useState<Missed>(() => readMissed(data.unit));
  const [sort, setSortState] = useState<BankSort>(readSort);
  // Problems already shown this sitting, so none repeats until the bank runs out.
  const seen = useRef(new Set<string>());
  const rand = useRef(Math.random);
  const [item, setItem] = useState<DrillItem | null>(() => pickNext(items, START_LADDER, seen.current, null, Math.random));
  const [mode, setModeState] = useState<AnswerMode>(readMode);
  const [answered, setAnswered] = useState<Answered | null>(null);
  const [drawing, setDrawing] = useState(false);
  /** The choice tapped but not checked yet. */
  const [choice, setChoice] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [strokes, setStrokes] = useState<readonly InkStroke[]>([]);
  const [comparing, setComparing] = useState(false);
  const dock = useRef<HTMLDivElement>(null);
  // A scroll that ends on a choice must not pick it.
  const tapGuard = useTapGuard();

  // These two change the screen and also save the choice to localStorage (through drill.ts).
  const setMode = (m: AnswerMode) => {
    setModeState(m);
    writeMode(m);
  };
  const setSort = (s: BankSort) => {
    setSortState(s);
    writeSort(s);
  };
  // Clear the answer area for a new problem.
  const resetAnswer = () => {
    setAnswered(null);
    setChoice(null);
    setStrokes([]);
    setComparing(false);
  };

  // A bank change that leaves the current problem out draws a new one.
  useEffect(() => {
    if (item === null || off.has(item.family)) {
      setItem(pickNext(items, ladder, seen.current, null, rand.current));
      resetAnswer();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items]);

  // Switch one reaction type on or off in the bank, and save it.
  const toggle = (family: string) => {
    const next = new Set(off);
    if (next.has(family)) next.delete(family);
    else next.add(family);
    setOff(next);
    writeBankOff(data.unit, next);
  };
  // The All on and All off links.
  const setAll = (on: boolean) => {
    const next = new Set(on ? [] : data.families.map((f) => f.id));
    setOff(next);
    writeBankOff(data.unit, next);
  };

  // An answer is in, however it was given. Record it, update the score and the miss counts,
  // and show the result. It runs once per problem.
  const finish = (verdict: Verdict, picked: string | null, gaveUp = false, self = false) => {
    if (item === null || answered !== null) return;
    const right = verdict === "right" && !gaveUp;
    setAnswered({ verdict, picked, gaveUp, self });
    setScore((s) => scoreAnswer(s, verdict, gaveUp, top));
    const m = missedAfter(missed, item.family, right);
    if (m !== missed) {
      setMissed(m);
      writeMissed(data.unit, m);
    }
    setComparing(false);
    seen.current.add(item.id);
    setSaved(false);
  };

  // New problem: pick one, clear the answer area, and scroll to the top.
  const next = () => {
    const n = pickNext(items, ladder, seen.current, item?.id ?? null, rand.current);
    if (n !== null && items.every((it) => seen.current.has(it.id))) seen.current.clear();
    setItem(n);
    resetAnswer();
    setSaved(false);
    window.scrollTo({ top: 0 });
  };

  // Once answered: the same reaction in the sandbox, when its table holds this exact pair.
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

  // Values worked out for drawing: the current reaction type, the four choices, whether the
  // answer was right, and whether a card can be saved (only after a miss, and not for the
  // reaction types that come from the sandbox).
  const fam = item === null ? null : data.families.find((f) => f.id === item.family) ?? null;
  const options = useMemo(() => (item === null ? [] : optionsFor(item)), [item]);
  const right = answered !== null && answered.verdict === "right" && !answered.gaveUp;
  const canSave = answered !== null && !right && item !== null && !item.family.startsWith("sandbox:");

  return (
    <>
      <Tallies tally={tally} ladder={ladder} top={top} />
      <Bank data={data} off={off} missed={missed} sort={sort} onSort={setSort} onToggle={toggle} onAll={setAll} />
      {item === null || fam === null ? (
        <section className="dr-card dr-empty">
          <p>Turn on at least one reaction above.</p>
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
              {!comparing && (
                <div className="dr-switch" role="tablist" aria-label="How to answer">
                  {MODE_TABS.map((t) => (
                    <button key={t.id} type="button" role="tab" aria-selected={mode === t.id} onClick={() => setMode(t.id)}>
                      {t.label}
                    </button>
                  ))}
                </div>
              )}
              {mode === "pen" ? (
                comparing ? (
                  <>
                    <p className="dr-ask">Does yours match? It counts like a pick.</p>
                    <SketchCompare item={item} strokes={strokes} />
                  </>
                ) : (
                  <>
                    <p className="dr-ask">Sketch the main product, then check it.</p>
                    <SketchPad strokes={strokes} onStrokes={setStrokes} />
                  </>
                )
              ) : mode === "pick" ? (
                <>
                  <p className="dr-ask">Pick the main product.</p>
                  <div className="dr-options" role="group" aria-label="Choices" {...tapGuard}>
                    {options.map((o, i) => (
                      <button
                        key={o.key}
                        type="button"
                        className="dr-option"
                        aria-pressed={choice === o.key}
                        onClick={() => setChoice(choice === o.key ? null : o.key)}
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
            <Result item={item} answered={answered} options={options} saved={saved} canSave={canSave} sandboxPair={sandboxPair} sketch={answered.self ? strokes : undefined} onSave={() => {
              const card = drawCardFor(item.family, new Date());
              if (card !== null) {
                decks.saveCard(card, PERSONAL_DECK_ID);
                setSaved(true);
              }
            }} />
          )}

          <div className="dr-dock" ref={dock}>
            {answered === null && mode === "pen" && comparing ? (
              <>
                <button type="button" className="ct-btn ct-btn--white dr-dock__half" onClick={() => finish(selfVerdict(false), null, false, true)}>
                  Not yet
                </button>
                <button type="button" className="ct-btn ct-btn--good dr-dock__half" onClick={() => finish(selfVerdict(true), null, false, true)}>
                  Got it
                </button>
              </>
            ) : answered === null ? (
              <>
                <button type="button" className="ct-btn ct-btn--ghost" onClick={() => finish("wrong", null, true)}>
                  Show me
                </button>
                {mode === "pen" ? (
                  <button type="button" className="ct-btn dr-dock__main" disabled={strokes.length === 0} onClick={() => setComparing(true)}>
                    Check
                  </button>
                ) : mode === "pick" ? (
                  <button
                    type="button"
                    className="ct-btn dr-dock__main"
                    disabled={choice === null}
                    onClick={() => {
                      if (choice !== null) finish(gradePick(item, choice), choice);
                    }}
                  >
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

/** The three numbers at the top: right of tried, the streak, and the level. */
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

/** The sketch and the real product side by side, for the student to mark. */
function SketchCompare({ item, strokes }: { readonly item: DrillItem; readonly strokes: readonly InkStroke[] }) {
  return (
    <div className="dr-compare">
      <figure className="dr-compare__cell">
        <SketchView strokes={strokes} />
        <figcaption>Yours</figcaption>
      </figure>
      <figure className="dr-compare__cell dr-compare__cell--answer">
        <DrillMolecule mol={item.products[0]!} label="the product" />
        <figcaption>The product</figcaption>
      </figure>
    </div>
  );
}

/**
 * The reaction bank: a fold-out list of the unit's reaction types, each with an on/off
 * switch. Exported so a test can draw it alone.
 */
export function Bank({
  data,
  off,
  missed,
  sort,
  onSort,
  onToggle,
  onAll,
  open,
}: {
  readonly data: DrillUnit;
  readonly off: ReadonlySet<string>;
  readonly missed: Missed;
  readonly sort: BankSort;
  readonly onSort: (s: BankSort) => void;
  readonly onToggle: (id: string) => void;
  readonly onAll: (on: boolean) => void;
  /** Start open; by default it opens on a wide screen and stays folded on a phone. */
  readonly open?: boolean;
}) {
  const on = data.families.length - data.families.filter((f) => off.has(f.id)).length;
  const rows = sortFamilies(data.families, sort, missed);
  return (
    <details className="dr-card dr-bank" open={open ?? (typeof window !== "undefined" && window.matchMedia?.("(min-width: 768px)").matches)}>
      <summary className="dr-bank__head">
        <span className="dr-bank__title">Reaction bank</span>
        <span className="dr-bank__count">
          {on} of {data.families.length} on
        </span>
      </summary>
      <div className="dr-bank__bar">
        <div className="dr-bank__all">
          <button type="button" className="dr-link" onClick={() => onAll(true)}>
            All on
          </button>
          <button type="button" className="dr-link" onClick={() => onAll(false)}>
            All off
          </button>
        </div>
        <label className="dr-bank__sort">
          <span>Sort</span>
          <select value={sort} onChange={(e) => onSort(e.target.value as BankSort)}>
            {BANK_SORTS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <ul className="dr-bank__list" aria-label="Reaction types">
        {rows.map((f) => {
          const isOn = !off.has(f.id);
          const miss = missed[f.id] ?? 0;
          return (
            <li key={f.id}>
              <button type="button" className={`dr-row${isOn ? " is-on" : ""}`} aria-pressed={isOn} onClick={() => onToggle(f.id)}>
                <span className="dr-row__text">
                  <span className="dr-row__name">{f.name}</span>
                  <span className="dr-row__meta">
                    {f.count} {f.count === 1 ? "problem" : "problems"}
                    {miss > 0 && ` · missed ${miss}`}
                  </span>
                </span>
                <span className="dr-row__switch" aria-hidden="true" />
              </button>
            </li>
          );
        })}
      </ul>
    </details>
  );
}

/**
 * The card shown after an answer: the headline, why a wrong pick was wrong, the product, and
 * the Save and Sandbox buttons. Exported for the tests.
 */
export function Result({
  item,
  answered,
  options,
  saved,
  canSave,
  sandboxPair = null,
  sketch,
  onSave,
}: {
  /** The student's sketch, shown small beside the verdict after a self-marked "Draw it". */
  readonly sketch?: readonly InkStroke[];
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
      {right ? <AnswerCheck /> : null}
      <h2 className="dr-result__title">{answered.gaveUp ? "Here it is." : answered.self === true ? SELF_WORDS[right ? "right" : "wrong"] : VERDICT_WORDS[answered.verdict]}</h2>
      {!right && picked !== null && picked.why !== null && <p className="dr-result__why">{whyWrong(item, picked.why, picked.from)}</p>}
      {!right && answered.picked === null && !answered.gaveUp && answered.verdict === "wrong" && answered.self !== true && <p className="dr-result__why">Look again at which bonds break and form.</p>}
      {sketch !== undefined && sketch.length > 0 && (
        <div className="dr-result__sketch">
          <SketchView strokes={sketch} />
          <span>Your sketch</span>
        </div>
      )}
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

/**
 * The full-screen drawing board. "Check my product" reads the drawing as an InChI (a text
 * code for a molecule) and hands it back to be graded.
 */
function DrawSheet({ onClose, onInchi }: { readonly onClose: () => void; readonly onInchi: (inchi: string) => void }) {
  const reader = useRef<DrawReader | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  // Read the drawing. An empty board or an unreadable drawing gets a message, not a grade.
  const use = async () => {
    if (reader.current === null) return;
    setBusy(true);
    setMsg(null);
    const inchi = await reader.current.inchi();
    setBusy(false);
    if (inchi === "") return setMsg("Draw a molecule first.");
    if (inchi === null) return setMsg("Could not read that drawing. Check every atom has the right bonds.");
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
          <Suspense fallback={<p className="bb-loading draw-beat__wait" role="status">Loading the drawing board</p>}>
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
