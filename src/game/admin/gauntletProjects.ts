/**
 * Gauntlet loops as projects on the admin task board. A project is a loop; its nodes are the
 * waves (or phases) you walk through; each node holds the pieces being built and judged.
 *
 * The statuses here are the starting point. The owner can click a piece to change its status and
 * the change lives in this browser only (localStorage, try/catch), like the cards. The run itself
 * writes its results to documentation/OVERNIGHT-LOG.md, which is the record to trust.
 */
export type PieceStatus = "todo" | "doing" | "done" | "stuck";
export const PIECE_STATUSES: readonly PieceStatus[] = ["todo", "doing", "done", "stuck"];
export const STATUS_LABEL: Record<PieceStatus, string> = { todo: "To do", doing: "In progress", done: "Won", stuck: "Open gap" };

export interface Piece {
  id: string;
  title: string;
  goal: string;
  /** What the blind critics compare against. */
  bar: string;
  status: PieceStatus;
  /** Rounds used so far, when known. */
  rounds?: number;
  /** The biggest remaining gap a critic named. */
  gap?: string;
}
export interface ProjectNode {
  id: string;
  title: string;
  detail: string;
  pieces: Piece[];
}
export interface Project {
  id: string;
  title: string;
  summary: string;
  started: string;
  nodes: ProjectNode[];
}

const p = (id: string, title: string, goal: string, bar: string, status: PieceStatus = "todo", extra: Partial<Piece> = {}): Piece => ({ id, title, goal, bar, status, ...extra });

export const PROJECTS: Project[] = [
  {
    id: "builds-dec-17",
    title: "Building now, 17 Dec",
    summary: "Four builders working side by side on separate parts of the app. Each piece is checked in a real browser and by its tests before it ships.",
    started: "2026-12-17",
    nodes: [
      {
        id: "running",
        title: "Running",
        detail: "Started 17 Dec from Andrew's list. Nothing here is on the site until he reviews it.",
        pieces: [
          p("sandbox-trainer", "Sandbox reaction trainer: SN2, SN1, E1, E2", "Draw the arrows step by step, with a player that replays the mechanism at several speeds. Charges always coloured: +, −, δ+, δ−.", "Arrow Pusher and The Organic Chemistry Tutor mechanism videos", "doing"),
          p("stereo-rule", "Wedge and dash at every stereocentre", "H on a dash means the OH goes on the wedge, drawn the way exams draw it, fixed once in the shared drawing code.", "Klein and exam drawings", "doing"),
          p("gift-box", "Chests become gift-box presents", "Rewards open with the 21st.dev gift reveal Andrew chose. What is inside, and how often, stays the same.", "The fancy gift reveal from 21st.dev", "doing"),
          p("focus-page", "Focus on one screen", "No scrolling, no distractions, the timer first, one main button. Room left for app blocking later, like Opal.", "Opal and Structured focus screens on Mobbin", "doing"),
          p("stretch-toggle", "Stretchy sliding toggle", "The knob's leading edge stretches first and the back edge follows, in one smooth flow.", "The toggles in Andrew's UI libraries guide", "doing"),
        ],
      },
    ],
  },
  {
    id: "bloom-motion",
    title: "Bloom's motion",
    summary: "Make Bloom feel alive: open, curious eyes, blinking, waving with a real arm. Judged blind against the notch-app blob reel, twice with the order swapped.",
    started: "2026-12-14",
    nodes: [
      {
        id: "rounds",
        title: "Rounds 1 to 11",
        detail: "Round 11 is on the site (5c2bf0d). Waiting on Andrew's look before the next round.",
        pieces: [
          p("bloom-eyes", "Eyes", "A dark pill with a lighter amber glow at the bottom and a glint up and to the left.", "The notch-app blob reel", "doing", { rounds: 11, gap: "Andrew's call on the glint and the glow" }),
          p("bloom-arm", "Waving arm", "A longer, slimmer arm in three parts that trail each other, so the wave flows.", "The notch-app blob reel", "doing", { rounds: 11, gap: "May bend too much at small sizes" }),
          p("bloom-reactions", "Reactions and hand-offs", "Nod, dizzy, leave and return, with no blink right after a reaction.", "The notch-app blob reel", "done", { rounds: 11 }),
          p("bloom-streak", "Streak line on the end screen", "\"19 of 20 XP today. One more lesson counts today for your streak.\"", "Duolingo's end screen", "done"),
        ],
      },
    ],
  },
  {
    id: "queued-dec-17",
    title: "Queued next",
    summary: "Asked for and waiting their turn, in rough order. Each becomes a builder and critic loop when it starts.",
    started: "2026-12-17",
    nodes: [
      {
        id: "queue",
        title: "Up next",
        detail: "Classrooms starts with a design for Andrew to approve, because it needs server-side rules.",
        pieces: [
          p("classrooms", "Classrooms", "Teachers and tutors add students with a code. Class chat, assigned reactions, pKa values and units with due dates, and closed-book quizzes where the teacher picks what is allowed.", "Google Classroom and Sapling assignments"),
          p("admin-side-panel", "Admin as a side panel on the real site", "Admins see the site as students do, plus a side panel with the stats and extra controls.", "Stripe Dashboard and the Vercel toolbar"),
          p("new-bloom-everywhere", "The new Bloom in the feed and Focus", "Every Bloom and berry with eyes uses the current model.", "Bloom round 11"),
          p("command-bar", "Cmd+K command bar in the app", "Search and jump anywhere from the keyboard.", "Linear's command menu"),
          p("arrow-keys", "Arrow keys through popups", "Menus, answer choices and sheets move with arrow keys, Enter and number keys.", "Linear and Raycast"),
          p("unit13-rules", "Unit 13 rules in every unit", "One question per step, no giveaways, tap the atom, number chips.", "Chad's Prep and Khan Academy"),
          p("three-stars", "Three-star finish and view toggles", "Stars at the end of a lesson; 3-D, lone pair and hydrogen toggles.", "Duolingo lesson end and Brilliant"),
        ],
      },
    ],
  },
  {
    id: "overnight-units",
    title: "Overnight run: Units 1 to 3, admin and spectra",
    summary: "Audit the whole site, then eight pieces, each judged blind by two critics with the order swapped. Ours has to win both.",
    started: "2026-10-29",
    nodes: [
      {
        id: "audit",
        title: "Audit",
        detail: "Five read-only auditors map pages, text, spacing, hierarchy and motion, website and app apart. One synthesis writes the site audit and the unit style guide.",
        pieces: [
          p("a-site", "Website pages", "Every public page: text, heading sizes, spacing, grid, hierarchy, animation.", "The audit itself; no bar", "doing"),
          p("a-app", "App pages (the practice)", "Every tab and screen under src/game, measured the same way.", "The audit itself; no bar", "doing"),
          p("a-grid", "Spacing grid and outliers", "Header-to-text distance, gaps, padding, radii, shadows, type scale, with outliers flagged.", "The dominant value on the site", "doing"),
          p("a-motion", "Motion, including the radical", "Every animation with file, trigger, duration and easing. Why the radical looks like it splits in half.", "Bloom states in bloomBible.ts", "doing"),
          p("a-admin", "Admin numbers and viewer", "Which admin numbers are real, which are sample, and what the staff viewer shows.", "The audit itself; no bar", "doing"),
          p("a-guide", "Site audit and unit style guide", "SITE-AUDIT.md and UNIT-STYLE-GUIDE.md, written from Unit 1 as built.", "Chad's Prep and The Organic Chemistry Tutor sequence"),
        ],
      },
      {
        id: "wave-1",
        title: "Wave 1: look and admin",
        detail: "The radical animation, honest admin numbers, and the pathway slideshow.",
        pieces: [
          p("radical", "Radical animation", "One unstable, jittery species that never cleaves in half or reads as an electron pair.", "Brilliant and Duolingo lesson animations"),
          p("admin-honesty", "Admin numbers, honest", "Real figures with their source, otherwise a labelled \"No data, example\" tile with an example graph. Admin can still open the app.", "Stripe Dashboard home"),
          p("slideshow", "Pathway slideshow per lesson", "Questions, flashcards, explanations, videos, guidelines, challenge and overarching questions, how they are chosen, the algorithms.", "Linear docs and Figma Slides present mode"),
        ],
      },
      {
        id: "wave-2",
        title: "Wave 2: units and reactions",
        detail: "Finish Unit 1 against the style guide, apply it to Units 2 and 3, and build one lesson per reaction.",
        pieces: [
          p("unit-1", "Finish Unit 1", "More questions, video slots, step-by-step walk-throughs, context for newcomers, a help path when a student cannot follow.", "Chad's Prep and The Organic Chemistry Tutor"),
          p("units-2-3", "Units 2 and 3 on the same shape", "Skeletons and real content where lessons are defined; induction, Keq vs pKa, resonance, EWG/EDG, nomenclature priority.", "Khan Academy unit structure and Chad's Prep Orgo II"),
          p("reactions", "One lesson per reaction", "Step by step; why negatives meet positives, bond distance, resonance checks, stereochemistry added step by step.", "The Organic Chemistry Tutor mechanisms; Arrow Pusher"),
        ],
      },
      {
        id: "wave-3",
        title: "Wave 3: energy, spectra, difficulty",
        detail: "Energy diagrams and Keq, the NMR and IR toolbar, and the rules that make questions easier or harder.",
        pieces: [
          p("energy", "Energy diagrams and Keq", "Reversible steps, dead ends, the irreversible step that sets the path, pKa to Keq with your own calculator.", "Khan Academy and Chad's Prep"),
          p("spectra", "NMR and IR toolbar", "Range select, DOU steps, your own image with zoom, hidden in challenges and tests, no calculator, NMR-from-reaction questions.", "nmrdb.org and the periodic table tool here"),
          p("difficulty", "Difficulty rules, tested", "How a student is made easier or harder next, pinned by tests and shown in the slideshow.", "Duolingo skill strength and Brilliant adaptive practice"),
        ],
      },
    ],
  },
  {
    id: "owner-rules-oct-29",
    title: "Owner rules, 29 Oct",
    summary: "The long list of preferences. The shipped part is on the branch; six pieces are still open.",
    started: "2026-10-29",
    nodes: [
      {
        id: "shipped",
        title: "Shipped (854fa89)",
        detail: "On the site since the December pushes.",
        pieces: [
          p("s-admin", "Admin home, task board, calendar", "Behind the staff gate, labelled sample data.", "Stripe Dashboard", "done"),
          p("s-local", "Sign-in skipped on localhost", "The deployed site is unchanged.", "n/a", "done"),
          p("s-elixir", "Elixir energy and Bloom states", "Energy as elixir; Bloom drinks, tires, sleeps.", "Clash of Clans elixir", "done"),
          p("s-mistakes", "Mistakes saved with a why", "Replayed as practice.", "Duolingo mistakes practice", "done"),
          p("s-naming", "Naming and acid-base reference", "Test-useful nomenclature only.", "Chad's Prep nomenclature", "done"),
        ],
      },
      {
        id: "open",
        title: "Still open",
        detail: "Each needs another round with real references fetched.",
        pieces: [
          p("o-popup", "Lesson-start popup", "One screen, no scroll.", "Duolingo lesson intro", "stuck"),
          p("o-chest", "Chest loot realism", "Coins like Clash of Clans.", "Clash of Clans chest opening", "stuck"),
          p("o-bag", "Bloom bag", "Strap, eye and side fixed.", "Bloom bible", "stuck"),
          p("o-tabs", "Pathway Challenges tab and left icons", "Never loaded for a critic; icon tabs unconfirmed.", "Duolingo path tabs", "stuck"),
          p("o-streak", "Streak, start popup and feed", "Calm and decision-light.", "Duolingo streak screens", "stuck"),
          p("o-league", "League celebration", "Pathway completion unlocks, not greens.", "Duolingo league", "stuck"),
        ],
      },
    ],
  },
];

/** A node is done when all its pieces are won, doing once any has started. */
export function nodeStatus(n: ProjectNode, st: (p: Piece) => PieceStatus): PieceStatus {
  const all = n.pieces.map(st);
  if (all.length > 0 && all.every((s) => s === "done")) return "done";
  if (all.some((s) => s === "stuck")) return "stuck";
  if (all.some((s) => s === "doing" || s === "done")) return "doing";
  return "todo";
}
export function projectProgress(proj: Project, st: (p: Piece) => PieceStatus): { done: number; total: number } {
  const all = proj.nodes.flatMap((n) => n.pieces);
  return { done: all.filter((x) => st(x) === "done").length, total: all.length };
}
export const nextStatus = (s: PieceStatus): PieceStatus => PIECE_STATUSES[(PIECE_STATUSES.indexOf(s) + 1) % PIECE_STATUSES.length]!;

const KEY = "blueberry.admin.projects.v1";
export type StatusMap = Record<string, PieceStatus>;
export function loadStatuses(): StatusMap {
  try {
    const raw = JSON.parse(window.localStorage.getItem(KEY) ?? "null") as unknown;
    if (!raw || typeof raw !== "object") return {};
    return Object.fromEntries(Object.entries(raw as Record<string, unknown>).filter((e): e is [string, PieceStatus] => PIECE_STATUSES.includes(e[1] as PieceStatus)));
  } catch {
    return {};
  }
}
export function saveStatuses(m: StatusMap): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(m));
  } catch {
    /* private window: the page still works for this visit */
  }
}
