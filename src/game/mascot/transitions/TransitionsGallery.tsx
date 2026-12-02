/**
 * The in-between beats in the moments gallery (development only, lazy):
 *
 *   #/app/gallery/moments?m=t-all          every beat, frozen on its key frame, each over its own screen
 *   #/app/gallery/moments?m=t-lessonStart  one beat, live, over a stand-in of the screen it plays on
 *   ...&at=300                             freeze that beat 300ms in
 *   ...&rm=1                               the reduced-motion frame
 *
 * Round 2: every beat is drawn over a stand-in of the REAL screen it plays on
 * (a lesson part, the path, the sandbox), with the words the app would pass
 * for a real Unit 1 lesson, because what the judges look at is whether Bloom
 * sits in the screen or in front of it. The stand-in's text is the lesson's
 * own (its takeaway and key words), so nothing chemical is made up here.
 */
import { useState, type CSSProperties, type ReactNode } from "react";
import { hashParam } from "../../app/routes";
import { U1_LESSON_PARTS } from "../../content/u1/lessonParts";
import { PATHWAY_UNITS, pathwayNode } from "../../demo/pathwayMap";
import { MOMENT, TRANSITION } from "../bloomMotion";
import { SandboxDrawing2D } from "../../sandbox/SandboxDrawing2D";
import { drawnBonds } from "../../sandbox/sandboxModel";
import { pairFor, reagent, rxSpecies, substrate } from "../../sandbox/reactions";
import "../../sandbox/sandbox.css";
import { BloomTransition } from "./BloomTransition";
import { TRANSITIONS, TRANSITION_IDS, faceAt, type TransitionId } from "./bloomTransitions";
import { partWords, retryWords, ruleHook, startWords, type BeatWords } from "./lessonBeats";

/** The moment each beat is frozen on in the overview: its last face, a little after it lands. */
export function keyFrameMs(id: TransitionId): number {
  const s = TRANSITIONS[id];
  const last = s.faces[s.faces.length - 1];
  // A wait is held just past the point it shows itself.
  if (s.totalMs === null || last === undefined) return TRANSITION.waitShowAfterMs + TRANSITION.outMs;
  // A cue holds on its settled pose, well inside its stay.
  if (s.layout === "cue") return last.atMs + TRANSITION.blendMs + 20;
  // A takeover holds on its last face before the closing fade starts.
  if (s.layout === "takeover") return Math.min(last.atMs + 20, s.totalMs - TRANSITION.outMs - 10);
  return last.atMs + Math.min(60, Math.floor((s.totalMs - last.atMs) / 2));
}

const SAMPLE = "u1-rank-cation";
const parts = U1_LESSON_PARTS[SAMPLE];
const title = pathwayNode(SAMPLE)?.title ?? null;
const unit = PATHWAY_UNITS[1];

/** The words the app passes each beat, for the sample lesson. */
export function sampleWords(id: TransitionId): BeatWords | null {
  if (parts === undefined) return null;
  if (id === "lessonStart") return startWords(parts, parts.order === "learn-first" ? "learn" : "starter", title);
  if (id === "nextPart") return partWords(parts, parts.order === "learn-first" ? "starter" : "learn");
  if (id === "retry") return retryWords(parts, 2);
  if (id === "unitUnlock" && unit !== undefined) {
    const n = unit.nodes.length;
    return { line: `${unit.title.split(" · ")[0] ?? unit.title} is open`, sub: `${unit.title.split(" · ")[1] ?? ""}. ${n} lessons on the path.` };
  }
  if (id === "wait") return { line: "Loading the practice set.", sub: `While it loads: ${ruleHook(parts.takeaway.text) ?? parts.takeaway.text}` };
  if (id === "quit") return { line: "Saved your spot", sub: "You'll pick up at Practice." };
  if (id === "reacting") {
    const fam = SAMPLE_RX.outcome?.familyName;
    return { line: "Running the reaction", sub: fam === undefined ? "Watch the product form below." : `${fam}. Watch the product form below.` };
  }
  return null;
}

const small: CSSProperties = { font: "700 13px var(--font-display)", color: "var(--bb-muted-foreground)", margin: 0 };

/** A lesson part, drawn plainly: the X, the bar and part names, the takeaway card, the footer button. */
function LessonScreen({ part }: { readonly part: string }) {
  const names = parts?.order === "learn-first" ? ["Learn", "Starter", "Practice", "Wrap"] : ["Starter", "Learn", "Practice", "Wrap"];
  const at = names.indexOf(part);
  return (
    <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", padding: "64px 16px 16px", gap: 14 }} aria-hidden>
      <div data-cue-dock style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <span style={{ font: "800 20px var(--font-display)", color: "var(--bb-muted-foreground)" }}>×</span>
        <div style={{ flex: 1, height: 14, borderRadius: 999, background: "var(--bb-muted)", overflow: "hidden" }}>
          <div style={{ width: `${((at + 1) / 4) * 100}%`, height: "100%", background: "var(--bb-primary)" }} />
        </div>
      </div>
      <div data-cue-dock style={{ display: "flex", justifyContent: "space-between", ...small }}>
        {names.map((n, i) => (
          <span key={n} style={{ color: i === at ? "var(--bb-primary-ink)" : undefined, fontWeight: i === at ? 900 : 700 }}>{n}</span>
        ))}
      </div>
      <h2 style={{ margin: "6px 0 0", font: "800 24px var(--font-display)", color: "var(--bb-foreground)" }}>{part}</h2>
      <div style={{ border: "2px solid var(--bb-border)", borderRadius: 16, background: "var(--bb-card)", padding: 16 }}>
        <p style={{ ...small, color: "var(--bb-primary-ink)", textTransform: "uppercase", letterSpacing: "0.04em" }}>The rule</p>
        <p style={{ margin: "6px 0 0", font: "700 17px/1.35 var(--font-display)", color: "var(--bb-foreground)" }}>{parts?.takeaway.text}</p>
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {(parts?.learn.keyWords ?? []).slice(0, 3).map((k) => (
          <span key={k.term} style={{ padding: "6px 12px", borderRadius: 999, border: "2px solid var(--bb-border)", background: "var(--bb-card)", font: "700 14px var(--font-display)" }}>{k.term}</span>
        ))}
      </div>
      <div style={{ flex: 1 }} />
      <div style={{ height: 52, borderRadius: 16, background: "var(--bb-primary)", color: "var(--bb-primary-foreground)", display: "grid", placeItems: "center", font: "800 16px var(--font-display)", letterSpacing: "0.04em" }}>CONTINUE</div>
    </div>
  );
}

/** The path, drawn plainly: a unit band and a column of nodes. */
function PathScreen({ label }: { readonly label: string }) {
  return (
    <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", padding: "64px 16px 16px", gap: 18 }} aria-hidden>
      <div data-cue-dock style={{ width: "100%", borderRadius: 16, background: "var(--bb-primary)", color: "var(--bb-primary-foreground)", padding: "12px 16px", font: "800 16px var(--font-display)" }}>{label}</div>
      {[0, 1, 2, 3].map((i) => (
        <div key={i} style={{ width: 64, height: 58, borderRadius: 999, background: i === 0 ? "var(--bb-primary)" : "var(--bb-muted)", transform: `translateX(${[0, -50, -20, 40][i]}px)`, borderBottom: "6px solid var(--bb-border)" }} />
      ))}
    </div>
  );
}

/**
 * The sandbox's real sample: a pair from the RDKit-generated reaction table
 * (sandbox/reactions.generated.ts), drawn with the sandbox's own skeletal
 * renderer. Nothing chemical is written here; the product is the table's.
 */
const SAMPLE_PAIR = ["bromoethane", "cyanide"] as const;
const SAMPLE_RX = (() => {
  const pair = pairFor(SAMPLE_PAIR[0], SAMPLE_PAIR[1]);
  const outcome = pair?.outcomes.find((o) => o.main) ?? pair?.outcomes[0];
  const sub = substrate(SAMPLE_PAIR[0]);
  return { outcome, sub, reagent: reagent(SAMPLE_PAIR[1]) };
})();
const NO_MARKS = new Map();
const NO_LIT = new Set<string>();
const noop = () => undefined;

function Skeletal({ species, width }: { readonly species: string; readonly width: number }) {
  const mol = rxSpecies(species);
  return (
    <div style={{ pointerEvents: "none", width, maxWidth: "100%" }}>
      <SandboxDrawing2D mol={mol} bonds={drawnBonds(mol, new Map())} marks={NO_MARKS} badges={NO_MARKS} hands={null} wedgeable={null} onAtomTap={noop} onBondTap={noop} litBonds={NO_LIT} />
    </div>
  );
}

/** The sandbox's reaction area: the real reactants, the arrow, and the product forming on the beat's own clock. */
function SandboxScreen({ hold }: { readonly hold?: number }) {
  const { outcome, sub, reagent: rg } = SAMPLE_RX;
  const product = outcome?.products[0];
  const formAt = TRANSITION.reactFormAtMs - (hold ?? 0);
  const forming: CSSProperties = {
    animation: `btx-pop-in ${MOMENT.popMs}ms var(--bb-ease-spring) ${formAt}ms both`,
    animationPlayState: hold === undefined ? "running" : "paused",
  };
  return (
    <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", padding: "64px 16px 16px", gap: 12 }} aria-hidden>
      <div style={{ font: "800 18px var(--font-display)", color: "var(--bb-foreground)" }}>Sandbox · React</div>
      <div data-cue-dock style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 10, flexWrap: "wrap", borderRadius: 16, border: "2px solid var(--bb-border)", background: "var(--bb-card)", padding: "8px 12px" }}>
        {sub === null ? null : <Skeletal species={sub.species} width={120} />}
        <strong style={{ font: "800 18px var(--font-display)" }}>+</strong>
        <strong style={{ font: "800 18px var(--font-display)", color: "var(--bb-primary-ink)" }}>{rg?.label}</strong>
      </div>
      <div style={{ display: "grid", placeItems: "center", minHeight: 150, marginTop: 96, borderRadius: 16, background: "var(--bb-muted)", padding: 8 }}>
        {product === undefined ? null : (
          <div style={forming}>
            <Skeletal species={product.species} width={180} />
          </div>
        )}
      </div>
      <p style={small}>{outcome?.how}</p>
    </div>
  );
}

/** The Train tab's top, drawn plainly with its real entries. */
function TrainBody() {
  // Real titles (Unit 1's first lessons), not made-up ones.
  const rows = (PATHWAY_UNITS[0]?.nodes ?? []).filter((n) => n.title.length > 0).slice(0, 3).map((n) => n.title);
  return (
    <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 10, padding: "14px 16px" }} aria-hidden>
      <div style={{ display: "flex", alignItems: "center", gap: 10, borderRadius: 16, border: "2px solid var(--bb-border)", background: "var(--bb-card)", padding: 10 }}>
        <span style={{ width: 40, height: 40, borderRadius: 12, background: "var(--bb-primary)" }} />
        <span style={{ display: "flex", flexDirection: "column" }}>
          <strong style={{ font: "800 15px var(--font-display)" }}>Sandbox</strong>
          <span style={small}>Build a molecule, turn it in 3-D, find its stereocenters.</span>
        </span>
      </div>
      {rows.map((r) => (
        <div key={r} style={{ borderRadius: 14, border: "2px solid var(--bb-border)", background: "var(--bb-card)", padding: "10px 12px", font: "700 14px var(--font-display)" }}>{r}</div>
      ))}
    </div>
  );
}

function screenFor(id: TransitionId, part: string, hold?: number): ReactNode {
  if (id === "unitUnlock") return <PathScreen label={unit?.title ?? "Unit 2"} />;
  if (id === "quit") return <PathScreen label={PATHWAY_UNITS[0]?.title ?? "Unit 1"} />;
  if (id === "reacting") return <SandboxScreen hold={hold} />;
  return <LessonScreen part={part} />;
}

function partFor(id: TransitionId): string {
  if (id === "nextPart") return parts?.order === "learn-first" ? "Starter" : "Learn";
  if (id === "retry") return "Practice";
  return parts?.order === "learn-first" ? "Learn" : "Starter";
}

function TabBar({ id, dir, hold, reduced, run }: { readonly id: TransitionId; readonly dir: -1 | 1; readonly hold: number | undefined; readonly reduced: boolean; readonly run: number }) {
  return (
    <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column" }}>
      <header style={{ display: "flex", alignItems: "center", gap: 10, padding: "84px 16px 10px", borderBottom: "2px solid var(--bb-border)" }}>
        <BloomTransition key={run} id={id} dir={dir} reducedMotion={reduced} holdAtMs={hold} />
        <strong style={{ font: "800 18px var(--font-display)" }}>Train</strong>
      </header>
      <TrainBody />
      <nav style={{ display: "flex", justifyContent: "space-around", padding: "12px 0 20px", borderTop: "2px solid var(--bb-border)", font: "700 13px var(--font-display)", color: "var(--bb-muted-foreground)" }}>
        {["Path", "Train", "Cards", "Feed", "Me"].map((t) => (
          <span key={t} style={t === "Train" ? { color: "var(--bb-primary)" } : undefined}>{t}</span>
        ))}
      </nav>
    </div>
  );
}

function One({ id, reduced, run, onEnd }: { readonly id: TransitionId; readonly reduced: boolean; readonly run: number; readonly onEnd: () => void }) {
  const at = hashParam("at");
  const hold = at === null || at === "" ? undefined : Number(at);
  const [ended, setEnded] = useState(false);
  const words = sampleWords(id);
  if (id === "tabGlance") return <TabBar id={id} dir={1} hold={hold} reduced={reduced} run={run} />;
  if (id === "wait") {
    return (
      <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", padding: "0 20px" }}>
        <BloomTransition key={run} id="wait" line={words?.line} sub={words?.sub} reducedMotion={reduced} holdAtMs={hold} />
      </div>
    );
  }
  return (
    <>
      {screenFor(id, partFor(id), hold)}
      {ended && hold === undefined ? null : (
        <BloomTransition
          key={run}
          id={id}
          line={words?.line}
          sub={words?.sub}
          badge={words?.badge}
          reducedMotion={reduced}
          holdAtMs={hold}
          onDone={() => {
            setEnded(true);
            onEnd();
          }}
        />
      )}
    </>
  );
}

function All({ reduced }: { readonly reduced: boolean }) {
  return (
    <div style={{ position: "absolute", inset: 0, overflowY: "auto", padding: "68px 12px 24px" }}>
      <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: 12 }}>
        {TRANSITION_IDS.map((id) => {
          const s = TRANSITIONS[id];
          const at = keyFrameMs(id);
          const words = sampleWords(id);
          return (
            <li key={id} data-gallery-transition={id} style={{ background: "var(--bb-card)", border: "2px solid var(--bb-border)", borderRadius: 18, overflow: "hidden" }}>
              {/* Each card is its own little screen: the beat's fixed layer is contained by the transform. */}
              <div style={{ position: "relative", height: 420, overflow: "hidden", background: "var(--bb-background)", transform: "translateZ(0)" }}>
                {id === "tabGlance" ? (
                  <TabBar id={id} dir={1} hold={at} reduced={reduced} run={0} />
                ) : id === "wait" ? (
                  <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center" }}>
                    <BloomTransition id={id} reducedMotion={reduced} holdAtMs={at} line={words?.line} sub={words?.sub} />
                  </div>
                ) : (
                  <>
                    {screenFor(id, partFor(id), at)}
                    <BloomTransition id={id} reducedMotion={reduced} holdAtMs={at} contained line={words?.line} sub={words?.sub} badge={words?.badge} sizePx={s.layout === "takeover" ? 150 : undefined} />
                  </>
                )}
              </div>
              <div style={{ padding: "8px 10px 10px" }}>
                <strong style={{ font: "800 14px var(--font-display)", display: "block" }}>{s.title}</strong>
                <span style={{ font: "600 12px var(--font-display)", color: "var(--bb-muted-foreground)" }}>
                  {s.layout === "takeover" ? `covers the screen ${s.totalMs} ms` : s.layout === "cue" ? "never blocks" : "in place"} · {s.faces.map((f) => f.mood).join(" > ")}
                </span>
                <span style={{ display: "block", font: "600 11px var(--font-display)", color: "var(--bb-muted-foreground)", marginTop: 4 }}>
                  Shown at {at} ms: {faceAt(id, at).mood}
                </span>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export default function TransitionsGallery({ which, reduced, run }: { readonly which: TransitionId | "all"; readonly reduced: boolean; readonly run: number }) {
  const [, setEnds] = useState(0);
  if (which === "all") return <All reduced={reduced} />;
  return <One key={`${which}-${run}`} id={which} reduced={reduced} run={run} onEnd={() => setEnds((n) => n + 1)} />;
}
