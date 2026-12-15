/**
 * The admin task board: To do, In progress, Done. Page: "#/app/admin/tasks"; also a card on the admin home.
 *
 * Built to the Linear board view: quiet columns with a status icon, a name and a count; white
 * cards with an ID, a bold title and one row of small chips (label dot, date) with the owner
 * avatar top right; a "+" on each column to add in place; search; a hairline drop line instead
 * of a loud outline. Speed matters more than chrome, so every action has a key.
 *
 * Seeded from the open items in documentation/STATUS.md. It is the owner's personal notepad: it
 * lives in this browser only (localStorage, try/catch) and never changes the real queue file.
 *
 * Keyboard (the hint line under the board says the same):
 *   Up / Down          next or previous card in the column
 *   Left / Right       jump to the neighbouring column
 *   Shift + Left/Right move the card to another column
 *   Alt + Up / Down    move the card up or down inside its column
 *   1  2  3            set To do, In progress, Done
 *   P                  cycle priority
 *   Enter              rename      D  set a date      Delete  remove
 *   /                  search      C  new card in the focused column
 */
import { lazy, Suspense, useEffect, useId, useMemo, useRef, useState } from "react";
import type { DragEvent, KeyboardEvent } from "react";
import TaskProjects from "./TaskProjects";
import { hrefForAdmin } from "../app/routes";
import "./taskBoard.css";

const Calendar = lazy(() => import("@/components/ui/calendar").then((m) => ({ default: m.Calendar })));

export type Column = "todo" | "doing" | "done";
export interface Task {
  id: string;
  title: string;
  label: string;
  column: Column;
  /** yyyy-mm-dd or null. */
  due: string | null;
  /** Running number shown as BB-n. */
  num?: number;
  /** "Andrew", "Claude" or absent. */
  owner?: string;
  /** 1 urgent, 2 high, 3 medium, 4 low; absent means none. */
  pri?: Priority;
}
export type Priority = 1 | 2 | 3 | 4;
export const PRIORITIES: ReadonlyArray<{ id: Priority | 0; label: string }> = [
  { id: 0, label: "No priority" },
  { id: 1, label: "Urgent" },
  { id: 2, label: "High" },
  { id: 3, label: "Medium" },
  { id: 4, label: "Low" },
];
const priName = (p?: Priority): string => PRIORITIES.find((x) => x.id === (p ?? 0))!.label;
const nextPri = (p?: Priority): Priority | undefined => ((((p ?? 0) + 1) % 5) || undefined) as Priority | undefined;
/** The job to do next: the most urgent card in To do, and the first one among equals. */
export function nextTask(tasks: readonly Task[]): Task | null {
  let best: Task | null = null;
  for (const t of tasks) {
    if (t.column !== "todo") continue;
    if (!best || (t.pri ?? 9) < (best.pri ?? 9)) best = t;
  }
  return best;
}

export const COLUMNS: ReadonlyArray<{ id: Column; label: string }> = [
  { id: "todo", label: "To do" },
  { id: "doing", label: "In progress" },
  { id: "done", label: "Done" },
];

/** Label name to dot colour. A fixed small set keeps the board calm. */
export const LABELS: ReadonlyArray<{ name: string; color: string }> = [
  { name: "Lessons", color: "#2742a5" },
  { name: "Rewards", color: "#d98a00" },
  { name: "Design", color: "#d6457a" },
  { name: "Data", color: "#1c8f6a" },
  { name: "Tests", color: "#c2410c" },
  { name: "Money", color: "#0f7fb0" },
  { name: "Admin", color: "#6b7280" },
  { name: "Mine", color: "#2742a5" },
];
const OWNERS = ["Andrew", "Claude"] as const;
const labelColor = (name: string): string => LABELS.find((l) => l.name === name)?.color ?? "#6b7280";

const KEY = "blueberry.admin.tasks.v2";
const OLD_KEY = "blueberry.admin.tasks.v1";

const seed = (num: number, id: string, title: string, label: string, column: Column, owner?: string, pri?: Priority): Task => ({ id, num, title, label, column, due: null, owner, pri });

export const SEED_TASKS: Task[] = [
  seed(1, "t1", "Unit 1 test-outs, Duolingo style", "Lessons", "doing", "Claude", 2),
  seed(2, "t2", "A 20 question exam for each unit", "Lessons", "todo", "Claude", 3),
  seed(3, "t3", "Onboarding gift chest: start nobody at zero", "Rewards", "todo", "Claude", 2),
  seed(4, "t4", "Apply the entitlements staff-read migration", "Data", "todo", "Andrew", 1),
  seed(5, "t5", "Fix the 5 red game tests", "Tests", "todo", "Claude", 2),
  seed(6, "t6", "Admin home: first look", "Admin", "done", "Claude"),
  seed(7, "t7", "Sign off the Unit 1 items (about 179 placeholders)", "Lessons", "todo", "Andrew", 3),
  seed(8, "t8", "Decide the streak freeze price: 75 or 200 diamonds", "Rewards", "todo", "Andrew", 3),
  seed(9, "t9", "Pathway side tabs down the left edge", "Design", "doing", "Claude", 3),
  seed(10, "t10", "Fix the focus on diamonds, energy and XP, top right", "Design", "doing", "Claude", 3),
  seed(11, "t11", "Lesson and gem popups: one screen, no scroll", "Design", "todo", "Claude", 3),
  seed(12, "t12", "Unit 2 first lesson shows locked: open it", "Lessons", "todo", "Claude", 2),
  seed(13, "t13", "Open chests become an open, empty box", "Rewards", "todo", "Claude", 4),
  seed(14, "t14", "Feedback feature (brief in documentation/designs)", "Admin", "todo", "Claude", 4),
  seed(15, "t15", "Stripe for the shop only", "Money", "todo", "Andrew", 3),
  seed(16, "t16", "A free sign-in access code", "Data", "todo", "Claude", 4),
  seed(17, "t17", "Diels-Alder builder: needs the professor's drawing first", "Lessons", "todo", "Andrew", 4),
  seed(18, "t18", "Focus timer pop-out window", "Design", "todo", "Claude", 4),
  seed(19, "t19", "Admin stats boards (sample data, labelled)", "Admin", "done", "Claude"),
  seed(20, "t20", "Focus timer inside the game", "Design", "done", "Claude"),
  seed(21, "t21", "One look for 404 and not-here screens", "Design", "done", "Claude"),
  seed(22, "t22", "Site audit: pages, text, spacing, hierarchy, motion", "Design", "doing", "Claude", 2),
  seed(23, "t23", "Radical animation: one unstable species, never splits", "Design", "todo", "Claude", 2),
  seed(24, "t24", 'Admin numbers real, or labelled "No data, example"', "Admin", "todo", "Claude", 2),
  seed(25, "t25", "Admin pathway slideshow: questions, cards, videos, algorithms", "Admin", "todo", "Claude", 2),
  seed(26, "t26", "Finish Unit 1: questions, video slots, walk-throughs, context", "Lessons", "todo", "Claude", 2),
  seed(27, "t27", "Units 2 and 3 on the Unit 1 style guide", "Lessons", "todo", "Claude", 2),
  seed(28, "t28", "One lesson per reaction, with why it works", "Lessons", "todo", "Claude", 2),
  seed(29, "t29", "Energy diagrams, Keq and pKa questions", "Lessons", "todo", "Claude", 2),
  seed(30, "t30", "NMR and IR toolbar: range select, own image, zoom", "Lessons", "todo", "Claude", 2),
  seed(31, "t31", "Difficulty rules (easier or harder next), tested", "Lessons", "todo", "Claude", 2),
  // 12 Nov: merged with the Jira board (blueberryapp.atlassian.net, project KAN). Each card's id and
  // title carry its Jira key. KAN-76 to KAN-87 are the owner's own plan, put on Jira the same day.
  seed(32, "kan-76", "KAN-76 Tab rail: Challenges and Shop on one level", "Design", "doing", "Claude", 2),
  seed(33, "kan-77", "KAN-77 Shop polish: lit art wells, two overlaps", "Design", "doing", "Claude", 3),
  seed(34, "kan-78", "KAN-78 Cards tab cleanup: no internal tags, answers fit", "Design", "doing", "Claude", 2),
  seed(35, "kan-79", "KAN-79 Treasure chest is gold only", "Rewards", "done", "Claude"),
  seed(36, "kan-80", "KAN-80 Loader: the 0-100 count on a cold load only", "Design", "doing", "Claude", 3),
  seed(37, "kan-81", "KAN-81 First lesson with no account, sign up after", "Design", "todo", "Claude", 2),
  seed(38, "kan-82", "KAN-82 Lesson text rewrite, Units 0 to 10", "Lessons", "doing", "Claude", 2),
  seed(39, "kan-83", "KAN-83 Curriculum for Units 2 to 10: your sign-off", "Lessons", "doing", "Andrew", 2),
  seed(40, "kan-84", "KAN-84 Unit 1 sign-off (about 179 placeholders)", "Lessons", "todo", "Andrew", 3),
  seed(41, "kan-85", "KAN-85 Flashcards rebuilt per unit from real orgo decks", "Lessons", "todo", "Claude", 3),
  seed(42, "kan-86", "KAN-86 Units re-ordered to the CHEM 241 syllabus", "Lessons", "todo", "Claude", 3),
  seed(43, "kan-87", "KAN-87 Admin: staff see everything unlocked, edit what students see", "Admin", "doing", "Claude", 2),
  // The team plan's own items, taken on while the owner works alone. Milestone M0, ready to build:
  seed(44, "kan-71", "KAN-71 Rewrite the loading-screen test for the new loader rule", "Tests", "todo", "Claude", 2),
  seed(45, "kan-19", "KAN-19 Check builds and tests before merging changes", "Tests", "todo", "Claude", 3),
  seed(46, "kan-22", "KAN-22 Set up the test backend, prove private database access", "Data", "todo", "Claude", 2),
  seed(47, "kan-74", "KAN-74 Publish a safe preview site on the test backend", "Data", "todo", "Claude", 3),
  seed(48, "kan-20", "KAN-20 Agree what the app sends and saves", "Data", "todo", "Andrew", 3),
  seed(49, "kan-21", "KAN-21 Test the trainer and lesson video on phones", "Tests", "todo", "Andrew", 3),
  seed(50, "kan-32", "KAN-32 Pick the pilot mechanisms and their objectives", "Lessons", "todo", "Andrew", 2),
  // Milestone M1, one complete lesson works:
  seed(51, "kan-27", "KAN-27 Bug: record the answer the student actually submitted", "Data", "todo", "Claude", 2),
  seed(52, "kan-28", "KAN-28 Check and save each answer, no duplicate credit", "Data", "todo", "Claude", 3),
  seed(53, "kan-29", "KAN-29 Keep answers safe when the connection drops", "Data", "todo", "Claude", 3),
  seed(54, "kan-31", "KAN-31 Continue the same progress on a second device", "Data", "todo", "Claude", 3),
  seed(55, "kan-25", "KAN-25 Keep student data private, protect staff permissions", "Data", "doing", "Claude", 2),
  seed(56, "kan-33", "KAN-33 Record the first mechanism video and its lesson package", "Lessons", "todo", "Andrew", 3),
  seed(57, "kan-35", "KAN-35 Play the first video and transcript inside the lesson", "Lessons", "todo", "Claude", 3),
  seed(58, "kan-34", "KAN-34 Publish each lesson with a revision number", "Data", "todo", "Claude", 4),
  // Milestone M2, the three that need the owner's word before anything is built:
  seed(59, "kan-38", "KAN-38 Decide: $10 once, or the Pro and semester pass in the code", "Money", "todo", "Andrew", 2),
  seed(60, "kan-72", "KAN-72 Decide whether the pilot includes AI, and cap its cost", "Money", "todo", "Andrew", 3),
  seed(61, "kan-48", "KAN-48 Report a confusing lesson or a technical problem", "Admin", "todo", "Claude", 4),
  // 2 Dec 2026: brought up to date with the 29 Nov to 2 Dec work. Seeds are added once per browser
  // (SEEDED_KEY), so a board that already has a card keeps its own column.
  seed(62, "d1", "Brand colour: violet to blueberry dark blue, site wide", "Design", "done", "Claude"),
  seed(63, "d2", "Tab title just Blueberry (Orgo II when taking it)", "Design", "done", "Claude"),
  seed(64, "d3", "Home-screen icon: Bloom on sky blue", "Design", "done", "Claude"),
  seed(65, "d4", "Loader: Bloom lands on its shadow, count never clipped", "Design", "done", "Claude"),
  seed(66, "d5", "Coin payouts in the site font", "Design", "done", "Claude"),
  seed(67, "d6", "Fuller sound, no more hollow chimes", "Design", "done", "Claude"),
  seed(68, "d7", "Course map names the section you scrolled into", "Design", "done", "Claude"),
  seed(69, "d8", "Coins, energy and streak open popups, no zoom", "Design", "done", "Claude"),
  seed(70, "d9", "Admin screens fit a phone", "Admin", "done", "Claude"),
  seed(71, "d10", "Syllabus import reads the summer McMurry syllabus (112 of 112)", "Data", "done", "Claude"),
  seed(72, "d11", "Text sweep (humanizer v4) on site and game screens", "Lessons", "done", "Claude"),
  seed(73, "d12", "Orgo II units 2-10 and 13: lessons, stage quizzes, order", "Lessons", "doing", "Claude", 1),
  seed(74, "d13", "Gauntlet 3: Focus tab, reaction drill, Cards vs Quizlet, practice ladder", "Design", "done", "Claude"),
  seed(75, "d14", "Sandbox and stereocenter question: finish the report", "Lessons", "done", "Claude"),
  seed(76, "d15", "Loading skeletons match each page", "Design", "done", "Claude"),
  seed(77, "d16", "Native app: Android built, iPhone waits on the Mac build server", "Data", "doing", "Claude", 2),
  seed(78, "d17", "Sandbox bottom right, side menu, focus circle, slide, swipe-down search", "Design", "done", "Claude"),
  seed(79, "d18", "Book picker on the syllabus screen", "Data", "todo", "Claude", 3),
  seed(80, "d19", "Connect app blocking to the Focus tab", "Data", "done", "Claude"),
  seed(81, "d20", "Text sweep on lessons, cards, focus and sandbox", "Lessons", "todo", "Claude", 3),
  seed(82, "d21", "Whole test suite green, merge to main, deploy", "Tests", "done", "Claude"),
  seed(83, "d22", "Decide: push the native branch to the Mac build server", "Data", "todo", "Andrew", 2),
  seed(84, "d23", "Decide: Google sign-in in the app, Play review route, widget face", "Data", "todo", "Andrew", 3),
  seed(85, "d24", "Join the Apple developer program for TestFlight and blocking", "Money", "todo", "Andrew", 3),
  seed(86, "d25", "Save your comments on the loading quotes", "Design", "todo", "Andrew", 4),
  // 3 Dec 2026: the reaction wheel run and the plan after it.
  seed(87, "d26", "Reaction wheel: aldehydes and ketones, tap a path, animated mechanisms", "Lessons", "doing", "Claude", 2),
  seed(88, "d27", "Reaction maps: alkenes, alkynes, SN1/SN2/E1/E2 flowchart, radicals, oxidation, carbonyls", "Lessons", "todo", "Claude", 2),
  seed(89, "d28", "Close the Orgo II gaps: unit exams, worked examples, drawings, typed synthesis", "Lessons", "todo", "Claude", 2),
  seed(90, "d29", "Gauntlet every unit against Chad's Prep", "Lessons", "todo", "Claude", 3),
  seed(91, "d30", "Orgo I skeleton from the Units A to J outline", "Lessons", "todo", "Claude", 3),
  seed(92, "d31", "Tab icon: the loading Bloom", "Design", "done", "Claude"),
  seed(93, "d32", "Re-add the home-screen app to get the Bloom icon", "Design", "todo", "Andrew", 4),
  seed(94, "d33", "Reaction drill: draw the product with a pen, reaction bank as a sortable list", "Lessons", "done", "Claude"),
  // 4 Dec 2026: the team split. Ryan: sound, widgets, social feed. Andrew: curriculum. Claude: the rest of Orgo II.
  seed(95, "d34", "Sound effects", "Design", "doing", "Ryan", 2),
  seed(96, "d35", "Widgets (home screen and lock screen)", "Design", "doing", "Ryan", 2),
  seed(97, "d36", "Social feed bar", "Design", "doing", "Ryan", 2),
  seed(98, "d37", "Curriculum review", "Lessons", "doing", "Andrew", 2),
  seed(99, "d38", "Shared admin board for Andrew and Ryan (saved online, not per browser)", "Admin", "doing", "Claude", 2),
  seed(100, "d39", "Lesson intro: today you will learn, how it works, keep in mind", "Lessons", "doing", "Claude", 2),
  seed(101, "d40", "Stripe test mode: products, price ids, webhook, one test checkout", "Money", "todo", "Andrew", 2),
  // BOARD-SYNC:CARDS-START (written by scripts/board_sync.py from documentation/board-tracker.json; edit the tracker, not these lines)
  seed(102, "d41", "Unit 13: questions asked as questions, carbonyl wording, American spelling", "Lessons", "done", "Claude", 2),
  seed(103, "d42", "Unit 13 drawings: even label spacing, blue carbon numbers", "Lessons", "done", "Claude", 2),
  seed(104, "d43", "Tap the atom: pick the OH or carbon on the molecule itself", "Lessons", "done", "Claude", 2),
  seed(105, "d44", "Number answers as tap chips, no Check button", "Lessons", "done", "Claude", 2),
  seed(106, "d45", "Molecule whiteboard: draw on the question's molecule, save as a tab", "Lessons", "done", "Claude", 2),
  seed(107, "d46", "Ring-closing hint: reworded question, then an animation with all lone pairs", "Lessons", "doing", "Claude", 2),
  seed(108, "d47", "Bloom reactions: open curious eyes that look around, blinks, poke, spin, wave (gauntlet round 6)", "Design", "doing", "Claude", 2),
  seed(109, "d48", "Sandbox: two-finger slide, molecules from your recent lessons", "Design", "done", "Claude", 2),
  seed(110, "d49", "Gift box when you buy something in the shop", "Design", "done", "Claude", 2),
  seed(111, "d50", "Plain labels across the site (titles, status lines, cards)", "Design", "done", "Claude", 2),
  seed(112, "d51", "Resume card redesigned to match the lesson intro; Start over freeze fixed", "Design", "done", "Claude", 2),
  seed(113, "d52", "HCI report: research, personas, 3 heuristic evals, Human-AI, simulated student, security (final PDF)", "Admin", "doing", "Claude", 2),
  seed(114, "d53", "Carry the Unit 13 lesson rules to every unit", "Lessons", "todo", "Claude", 2),
  seed(115, "d54", "Continue as guest on sign in and register", "Design", "todo", "Claude", 2),
  seed(116, "d55", "Email updates: opt-in checkbox at sign up (off by default)", "Admin", "todo", "Claude", 3),
  seed(117, "d56", "Where am I: a placement check and study suggestions per student", "Lessons", "todo", "Claude", 3),
  seed(118, "d57", "Three-star finish; 3D, lone pair and hydrogen toggles", "Lessons", "todo", "Claude", 3),
  seed(119, "d58", "Admin redesign: settings, phone dock, calendar view, move-to menu (your feedback)", "Admin", "doing", "Claude", 2),
  seed(120, "d59", "Unit 12 lessons: draft, needs your review", "Lessons", "doing", "Claude", 3),
  seed(121, "d60", "Units 8-9: fix the NaCN on a secondary bromide question", "Lessons", "todo", "Claude", 2),
  seed(122, "d61", "Units 4-5 contradiction fixed", "Lessons", "done", "Claude", 3),
  seed(123, "d62", "Answer the lesson-shape spec's open questions", "Lessons", "todo", "Andrew", 2),
  seed(124, "d63", "Takeaway card at the end of each lesson", "Lessons", "todo", "Claude", 2),
  seed(125, "d64", "Leaving the app: a done-for-today takeaway card", "Lessons", "todo", "Claude", 3),
  seed(126, "d65", "Vote on the onboarding references, then build onboarding and tutorial mode", "Design", "todo", "Andrew", 2),
  seed(127, "d66", "Marketing research: tutors, tutoring companies, professors", "Admin", "done", "Claude", 3),
  seed(128, "d67", "Research findings and pitch ideas document (with student voice)", "Admin", "done", "Claude", 2),
  seed(129, "d68", "Check Confirm email is on in the live Supabase project", "Admin", "todo", "Andrew", 2),
  seed(130, "d69", "Safe deck HTML cleaner and owner-only admin invites", "Admin", "todo", "Claude", 2),
  seed(131, "d70", "Limit the AI chat per user and cap the spend", "Admin", "todo", "Claude", 2),
  seed(132, "d71", "Delete my account: button and server function", "Admin", "todo", "Claude", 3),
  seed(133, "d72", "Remove staff emails from the public site", "Admin", "todo", "Claude", 3),
  seed(134, "d73", "Plain-English comments through the code", "Tests", "doing", "Claude", 4),
  seed(135, "d74", "Coin, streak and energy counts in one font", "Design", "done", "Claude", 4),
  seed(136, "d75", "Copyright: OpenStax content licence (NC-SA)", "Money", "todo", "Andrew", 2),
  seed(137, "d76", "Apply the shared admin board migration", "Admin", "todo", "Andrew", 3),
  seed(138, "d77", "Energy: stricter for free users, strictest for guests", "Money", "todo", "Claude", 4),
  seed(139, "d78", "Professor tools: join codes, assignments, due dates, gradebook export", "Lessons", "todo", "Claude", 3),
  seed(140, "d79", "Paid plan for professors, a fair price for students", "Money", "todo", "Andrew", 3),
  seed(141, "d80", "Review bubbles with real student quotes, beta chip", "Design", "todo", "Claude", 4),
  seed(142, "d81", "Sign-up page with a live preview card", "Design", "todo", "Claude", 4),
  seed(143, "d82", "Glass checkout look and saved-card folder (with Stripe)", "Money", "todo", "Claude", 4),
  seed(144, "d83", "Whiteboard: arrows over a faint molecule, drag bonds and check", "Lessons", "todo", "Claude", 3),
  seed(145, "d84", "Open a lesson's molecule in the sandbox from the lesson", "Lessons", "todo", "Claude", 3),
  seed(146, "d85", "Real user test: tutorial plus the SUS survey", "Tests", "todo", "Andrew", 2),
  seed(147, "d86", "Mechanism animations: all lone pairs, colour roles, count first", "Lessons", "doing", "Claude", 2),
  seed(148, "d87", "Bloom's eyes much larger and wider, a real arm for the wave (your call, 15 Dec)", "Design", "doing", "Claude", 2),
  seed(149, "d88", "Sandbox: real names for 21 lesson molecules", "Lessons", "todo", "Claude", 4),
  seed(150, "d89", "Coin and energy math: 20,000-day replay fixed (5 ms, numbers unchanged)", "Tests", "done", "Claude", 3),
  seed(151, "d90", "Number answers wait for Check like every other question", "Lessons", "todo", "Claude", 2),
  seed(152, "d91", "Questions that give the answer away (option names, earlier feedback)", "Lessons", "todo", "Claude", 2),
  seed(153, "d92", "Leaving a Unit 1 lesson loses answers and shows a false done tick", "Lessons", "todo", "Claude", 2),
  seed(154, "d93", "Save whiteboard drawings across visits", "Lessons", "todo", "Claude", 3),
  seed(155, "d94", "Mistakes page and My mistakes deck disagree", "Lessons", "todo", "Claude", 2),
  seed(156, "d95", "The question flag button sends nothing", "Lessons", "todo", "Claude", 2),
  seed(157, "d96", "One name for the study limit (Charge vs energy)", "Design", "todo", "Claude", 3),
  seed(158, "d97", "Developer notes showing in Focus quotes", "Design", "todo", "Claude", 2),
  seed(159, "d98", "Shop: no Today only or rarity pressure on learning decks", "Design", "todo", "Andrew", 3),
  seed(160, "d99", "Site and app as one product: names, menus, two Me pages", "Design", "todo", "Claude", 3),
  seed(161, "d100", "Google sign-in shows the supabase.co address: set the app name", "Admin", "todo", "Andrew", 2),
  seed(162, "d101", "Contrast fixes: sign-in code link, dark TEST OUT, answered labels", "Design", "todo", "Claude", 3),
  seed(163, "d102", "Screen-reader text for molecule drawings", "Design", "todo", "Claude", 3),
  seed(164, "d103", "Label the AI chat as AI and give it its own name", "Admin", "todo", "Claude", 2),
  // BOARD-SYNC:CARDS-END
];

/**
 * Status updates from Claude as work lands. Seeds are added once per browser, so a later column
 * change in the seed never reaches a board that already has the card. Each move here is applied
 * once per browser (MOVED_KEY), then the owner's own drags win again.
 */
export const SEED_MOVES: readonly { key: string; id: string; column: Column }[] = [
  // 3 Dec 2026: shipped to main 2-3 Dec.
  { key: "m1", id: "d13", column: "done" },
  { key: "m2", id: "d14", column: "done" },
  { key: "m3", id: "d15", column: "done" },
  { key: "m4", id: "d17", column: "done" },
  { key: "m5", id: "d19", column: "done" },
  { key: "m6", id: "d21", column: "done" },
  // 4 Dec 2026: started.
  { key: "m7", id: "d28", column: "doing" },
  // BOARD-SYNC:MOVES-START (written by scripts/board_sync.py)
  { key: "m8", id: "d51", column: "done" },
  { key: "m9", id: "d67", column: "done" },
  // BOARD-SYNC:MOVES-END
];
const MOVED_KEY = "blueberry.admin.tasks.moved.v1";

/** Apply the moves this browser has not had yet. */
export function withMoves(tasks: Task[], applied: readonly string[]): { tasks: Task[]; applied: string[] } {
  const todo = SEED_MOVES.filter((m) => !applied.includes(m.key));
  let out = tasks;
  for (const m of todo) out = out.map((t) => (t.id === m.id ? { ...t, column: m.column } : t));
  return { tasks: out, applied: SEED_MOVES.map((m) => m.key) };
}

/**
 * Seed cards a Jira card replaced on 12 Nov, so the same job is not on the board twice. They stay
 * in SEED_TASKS (older saved boards and tests name them) but no board shows them any more.
 * t5 red tests -> KAN-71, t7 Unit 1 sign-off -> KAN-84, t9 side tabs -> KAN-76,
 * t14 feedback feature -> KAN-48, t15 Stripe for the shop -> KAN-38, t27 Units 2 and 3 -> KAN-83.
 */
export const RETIRED_SEEDS: ReadonlySet<string> = new Set(["t5", "t7", "t9", "t14", "t15", "t27"]);
const live = (tasks: readonly Task[]): Task[] => tasks.filter((t) => !RETIRED_SEEDS.has(t.id));

const SEEDED_KEY = "blueberry.admin.tasks.seeded.v1";
/** Seed cards that existed before seeded ids were tracked; once deleted they stay deleted. */
const FIRST_SEEDS = 21;

/** Add seed cards this browser has not been given yet, never ones it deleted. New cards take the next free number. */
export function withNewSeeds(tasks: Task[], seeded: readonly string[]): { tasks: Task[]; seeded: string[] } {
  const have = new Set(tasks.map((t) => t.id));
  let n = tasks.reduce((m, t) => Math.max(m, t.num ?? 0), 0);
  const fresh = live(SEED_TASKS).filter((t) => !have.has(t.id) && !seeded.includes(t.id)).map((t) => ({ ...t, num: ++n }));
  return { tasks: [...live(tasks), ...fresh], seeded: SEED_TASKS.map((t) => t.id) };
}
function seedCards(tasks: Task[]): Task[] {
  let seeded: string[] = SEED_TASKS.slice(0, FIRST_SEEDS).map((t) => t.id);
  try {
    const raw = JSON.parse(window.localStorage.getItem(SEEDED_KEY) ?? "null") as unknown;
    if (Array.isArray(raw)) seeded = raw.filter((x): x is string => typeof x === "string");
  } catch {
    /* use the default */
  }
  const out = withNewSeeds(tasks, seeded);
  let applied: string[] = [];
  try {
    const raw = JSON.parse(window.localStorage.getItem(MOVED_KEY) ?? "null") as unknown;
    if (Array.isArray(raw)) applied = raw.filter((x): x is string => typeof x === "string");
  } catch {
    /* none applied yet */
  }
  const moved = withMoves(out.tasks, applied);
  try {
    window.localStorage.setItem(SEEDED_KEY, JSON.stringify(out.seeded));
    window.localStorage.setItem(MOVED_KEY, JSON.stringify(moved.applied));
  } catch {
    /* blocked: the cards still show for this visit */
  }
  return moved.tasks;
}

export function moveTask(tasks: readonly Task[], id: string, to: Column): Task[] {
  return tasks.map((t) => (t.id === id ? { ...t, column: to } : t));
}
export function step(col: Column, dir: -1 | 1): Column {
  const i = COLUMNS.findIndex((c) => c.id === col) + dir;
  return COLUMNS[Math.max(0, Math.min(COLUMNS.length - 1, i))]!.id;
}
/** Put `id` in column `to`, just before `beforeId` (or last in that column when null). */
export function placeTask(tasks: readonly Task[], id: string, to: Column, beforeId: string | null): Task[] {
  const moving = tasks.find((t) => t.id === id);
  if (!moving || id === beforeId) return [...tasks];
  const rest = tasks.filter((t) => t.id !== id);
  const next = { ...moving, column: to };
  const at = beforeId === null ? -1 : rest.findIndex((t) => t.id === beforeId);
  if (at >= 0) return [...rest.slice(0, at), next, ...rest.slice(at)];
  const lastInCol = rest.map((t) => t.column).lastIndexOf(to);
  return lastInCol < 0 ? [...rest, next] : [...rest.slice(0, lastInCol + 1), next, ...rest.slice(lastInCol + 1)];
}
/** Swap a card with its neighbour inside the same column. */
export function nudgeTask(tasks: readonly Task[], id: string, dir: -1 | 1): Task[] {
  const t = tasks.find((x) => x.id === id);
  if (!t) return [...tasks];
  const ids = tasks.filter((x) => x.column === t.column).map((x) => x.id);
  const j = ids.indexOf(id) + dir;
  if (j < 0 || j >= ids.length) return [...tasks];
  return dir < 0 ? placeTask(tasks, id, t.column, ids[j]!) : placeTask(tasks, id, t.column, ids[j + 1] ?? null);
}
export const toKey = (d: Date): string => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const fromKey = (k: string): Date => {
  const [y, m, d] = k.split("-").map(Number);
  return new Date(y!, m! - 1, d!);
};

function valid(parsed: unknown): Task[] | null {
  if (!Array.isArray(parsed)) return null;
  const ok = parsed.filter((t): t is Task => !!t && typeof t === "object" && typeof (t as Task).id === "string" && typeof (t as Task).title === "string" && COLUMNS.some((c) => c.id === (t as Task).column));
  // Cards from the first version have no number; give them one so every card has an ID.
  let n = ok.reduce((m, t) => Math.max(m, t.num ?? 0), 0);
  return ok.map((t) => {
    const withNum = t.num ? t : { ...t, num: ++n };
    const fromSeed = SEED_TASKS.find((x) => x.id === t.id)?.pri;
    return withNum.pri === undefined && fromSeed ? { ...withNum, pri: fromSeed } : withNum;
  });
}
function load(): Task[] {
  try {
    const now = valid(JSON.parse(window.localStorage.getItem(KEY) ?? "null"));
    if (now) return seedCards(now);
    // First open since the redesign: keep what the owner had, if anything.
    const old = valid(JSON.parse(window.localStorage.getItem(OLD_KEY) ?? "null"));
    if (old && old.length > 0) {
      // The first version seeded t1 to t6: take the new seed, keep where he moved those, and keep his own cards.
      const moved = new Map(old.map((t) => [t.id, t]));
      const kept = SEED_TASKS.map((t) => (moved.has(t.id) ? { ...t, column: moved.get(t.id)!.column, due: moved.get(t.id)!.due } : t));
      const mine = old.filter((t) => !SEED_TASKS.some((s) => s.id === t.id));
      let n = SEED_TASKS.length;
      return [...mine.map((t) => ({ ...t, num: ++n, owner: t.owner ?? "Andrew" })), ...live(kept)];
    }
  } catch {
    /* blocked or broken: start from the seed */
  }
  return live(SEED_TASKS);
}

const dueText = (k: string): string => fromKey(k).toLocaleDateString("en-US", { month: "short", day: "numeric" });
const isLate = (t: Task): boolean => !!t.due && t.column !== "done" && t.due < toKey(new Date());

function StatusIcon({ column }: { column: Column }) {
  if (column === "done")
    return (
      <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden>
        <circle cx="8" cy="8" r="7" fill="var(--bb-primary)" />
        <path d="M4.8 8.3 7 10.4l4.2-4.6" fill="none" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  if (column === "doing")
    return (
      <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden>
        <circle cx="8" cy="8" r="6.25" fill="none" stroke="#d98a00" strokeWidth="1.5" />
        <path d="M8 4a4 4 0 0 1 0 8z" fill="#d98a00" />
      </svg>
    );
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden>
      <circle cx="8" cy="8" r="6.25" fill="none" stroke="var(--bb-muted-foreground)" strokeWidth="1.5" strokeDasharray="2.2 2.2" />
    </svg>
  );
}

function PriIcon({ pri }: { pri?: Priority }) {
  if (pri === 1)
    return (
      <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden>
        <rect x="2" y="2" width="12" height="12" rx="3" fill="#d9480f" />
        <path d="M8 4.8v4M8 10.6v.8" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    );
  if (!pri)
    return (
      <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden>
        <path d="M3 8h2M7 8h2M11 8h2" stroke="var(--bb-muted-foreground)" strokeWidth="1.6" strokeLinecap="round" opacity="0.7" />
      </svg>
    );
  const on = 5 - pri; // high 3 bars, medium 2, low 1
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden>
      {[0, 1, 2].map((i) => (
        <rect key={i} x={2.5 + i * 4} y={10 - i * 3} width="3" height={3 + i * 3} rx="0.8" fill="var(--bb-foreground)" opacity={i < on ? 0.8 : 0.2} />
      ))}
    </svg>
  );
}

const Chevron = ({ dir }: { dir: "l" | "r" }) => (
  <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden>
    <path d={dir === "l" ? "M15 5 8 12l7 7" : "M9 5l7 7-7 7"} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

interface Drop {
  col: Column;
  before: string | null;
}

function TaskBoardCards({ embedded = false, onDueDates }: { embedded?: boolean; onDueDates?: (dates: Date[]) => void }) {
  const [tasks, setTasks] = useState<Task[]>(load);
  const [query, setQuery] = useState("");
  const [labelFilter, setLabelFilter] = useState<string | null>(null);
  const [adding, setAdding] = useState<Column | null>(null);
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [drop, setDrop] = useState<Drop | null>(null);
  const [picking, setPicking] = useState<string | null>(null);
  const [said, setSaid] = useState("");
  const [focusId, setFocusId] = useState<string | null>(null);
  const [doneOpen, setDoneOpen] = useState(false);
  const [phoneCol, setPhoneCol] = useState<Column>("todo");
  const uid = useId();
  const root = useRef<HTMLElement>(null);
  const search = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(KEY, JSON.stringify(tasks));
    } catch {
      /* private window: the board still works for this visit */
    }
    onDueDates?.(tasks.filter((t) => t.due && t.column !== "done").map((t) => fromKey(t.due!)));
  }, [tasks, onDueDates]);

  // After a keyboard move the card has a new DOM node: put focus back on it.
  useEffect(() => {
    if (!focusId) return;
    root.current?.querySelector<HTMLElement>(`[data-card="${focusId}"]`)?.focus();
    setFocusId(null);
  }, [focusId, tasks]);

  // "/" jumps to search and "C" starts a new task, like Linear.
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (e.metaKey || e.ctrlKey || e.altKey || el?.closest("input, textarea, select, [contenteditable], button, [data-card]")) return;
      if (!root.current) return;
      if (e.key === "/") {
        e.preventDefault();
        search.current?.focus();
      } else if (e.key === "c" || e.key === "C") {
        e.preventDefault();
        setPhoneCol("todo");
        setAdding("todo");
        setDraft("");
      }
    };
    // The admin home's "New task" button beside the page title opens the same composer.
    const onNew = () => {
      setPhoneCol("todo");
      setAdding("todo");
      setDraft("");
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("bb-admin-new-task", onNew);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("bb-admin-new-task", onNew);
    };
  }, []);

  const q = query.trim().toLowerCase();
  const shown = useMemo(
    () => tasks.filter((t) => (!labelFilter || t.label === labelFilter) && (!q || t.title.toLowerCase().includes(q) || `bb-${t.num}`.includes(q) || (t.owner ?? "").toLowerCase().includes(q))),
    [tasks, q, labelFilter],
  );
  const hidden = tasks.length - shown.length;
  const next = useMemo(() => nextTask(tasks), [tasks]);
  const filtering = q !== "" || labelFilter !== null;
  const colName = (c: Column) => COLUMNS.find((x) => x.id === c)!.label;

  const update = (id: string, patch: Partial<Task>) => setTasks((all) => all.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  const setStatus = (t: Task, to: Column, keepFocus = true) => {
    if (t.column === to) return;
    setTasks((all) => placeTask(all, t.id, to, null));
    setSaid(`${t.title} moved to ${colName(to)}`);
    if (keepFocus) setFocusId(t.id);
  };
  const addCard = (col: Column) => {
    const text = draft.trim();
    if (!text) {
      setAdding(null);
      return;
    }
    const num = tasks.reduce((m, t) => Math.max(m, t.num ?? 0), 0) + 1;
    const t: Task = { id: `t${Date.now()}`, num, title: text, label: labelFilter ?? "Mine", column: col, due: null, owner: "Andrew" };
    // Newest at the top of its column, as in Linear.
    setTasks((all) => placeTask([...all, t], t.id, col, all.find((x) => x.column === col)?.id ?? null));
    setSaid(`Added ${text} to ${colName(col)}`);
    setDraft("");
  };

  const onCardKey = (e: KeyboardEvent<HTMLElement>, t: Task) => {
    if (e.target !== e.currentTarget) return; // keys typed in the rename box or on a button are theirs
    const key = e.key;
    const cards = Array.from(root.current?.querySelectorAll<HTMLElement>(`[data-col="${t.column}"] [data-card]`) ?? []);
    const at = cards.indexOf(e.currentTarget);
    const go = (el?: HTMLElement) => {
      if (el) {
        e.preventDefault();
        el.focus();
      }
    };
    if (e.altKey && (key === "ArrowUp" || key === "ArrowDown")) {
      e.preventDefault();
      setTasks((all) => nudgeTask(all, t.id, key === "ArrowUp" ? -1 : 1));
      setFocusId(t.id);
    } else if (e.shiftKey && (key === "ArrowLeft" || key === "ArrowRight")) {
      e.preventDefault();
      setStatus(t, step(t.column, key === "ArrowLeft" ? -1 : 1));
    } else if (key === "ArrowDown") go(cards[at + 1]);
    else if (key === "ArrowUp") go(cards[at - 1]);
    else if (key === "ArrowLeft" || key === "ArrowRight") {
      const to = step(t.column, key === "ArrowLeft" ? -1 : 1);
      const next = Array.from(root.current?.querySelectorAll<HTMLElement>(`[data-col="${to}"] [data-card]`) ?? []);
      go(next[Math.min(at, next.length - 1)]);
    } else if (key === "1" || key === "2" || key === "3") {
      e.preventDefault();
      setStatus(t, COLUMNS[Number(key) - 1]!.id);
    } else if (key === "Enter") {
      e.preventDefault();
      setEditing(t.id);
    } else if (key === "d" || key === "D") {
      e.preventDefault();
      setPicking(picking === t.id ? null : t.id);
    } else if (key === "p" || key === "P") {
      e.preventDefault();
      update(t.id, { pri: nextPri(t.pri) });
    } else if (key === "c" || key === "C") {
      e.preventDefault();
      setAdding(t.column);
    } else if (key === "Delete" || key === "Backspace") {
      e.preventDefault();
      go(cards[at + 1] ?? cards[at - 1]);
      setTasks((all) => all.filter((x) => x.id !== t.id));
      setSaid(`Removed ${t.title}`);
    }
  };

  const onDragOverCard = (e: DragEvent<HTMLElement>, col: Column, t: Task) => {
    if (!dragId) return;
    e.preventDefault();
    e.stopPropagation();
    const r = e.currentTarget.getBoundingClientRect();
    const items = shown.filter((x) => x.column === col && x.id !== dragId);
    const i = items.findIndex((x) => x.id === t.id);
    const before = e.clientY < r.top + r.height / 2 ? t.id : (items[i + 1]?.id ?? null);
    setDrop((d) => (d && d.col === col && d.before === before ? d : { col, before }));
  };
  const finishDrop = (col: Column) => {
    if (dragId) {
      const t = tasks.find((x) => x.id === dragId);
      const before = drop && drop.col === col ? drop.before : null;
      setTasks((all) => placeTask(all, dragId, col, before));
      if (t && t.column !== col) setSaid(`${t.title} moved to ${colName(col)}`);
    }
    setDragId(null);
    setDrop(null);
  };

  const labelsInUse = LABELS.filter((l) => tasks.some((t) => t.label === l.name));
  const Line = <li className="tb-line" aria-hidden />;

  return (
    <section ref={root} className={`tb${embedded ? " tb--embedded" : ""}`} id="ah-tasks" aria-labelledby={`${uid}-h`}>
      <header className="tb-head">
        {/* As a page the title is the shared page head above the tabs (TaskBoard below); here it only names the region. */}
        <h2 id={`${uid}-h`} className={embedded ? "tb-title" : "tb-sr"}>
          {embedded ? "Tasks" : "Board"}
        </h2>
        <label className="tb-search">
          <span className="tb-sr">Search tasks</span>
          <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden>
            <circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" strokeWidth="2.2" />
            <path d="m16 16 4 4" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
          </svg>
          <input
            ref={search}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                setQuery("");
                e.currentTarget.blur();
              }
            }}
            placeholder="Search"
            maxLength={60}
          />
          <kbd aria-hidden>/</kbd>
        </label>
        <button type="button" className="tb-new-btn" onClick={() => { setPhoneCol("todo"); setAdding("todo"); setDraft(""); }}>
          New task <kbd aria-hidden>C</kbd>
        </button>
        <div className="tb-filters" role="group" aria-label="Filter by label">
          {labelsInUse.map((l) => (
            <button key={l.name} type="button" className="tb-chip" aria-pressed={labelFilter === l.name} onClick={() => setLabelFilter(labelFilter === l.name ? null : l.name)}>
              <i style={{ background: l.color }} />
              {l.name}
            </button>
          ))}
        </div>
        {embedded ? (
          <a className="tb-open" href="#/app/admin/tasks">
            Open board
          </a>
        ) : null}
      </header>

      {next ? (
        <div className="tb-nextbar">
          <span className="tb-nextbar__tag">Next up</span>
          <span className="tb-nextbar__title">
            <span className="tb-id">BB-{next.num}</span> {next.title}
          </span>
          <button type="button" className="tb-start" onClick={() => setStatus(next, "doing", false)}>
            Start
          </button>
        </div>
      ) : null}

      <div className="tb-tabs" role="group" aria-label="Show column">
        {COLUMNS.map((c) => (
          <button key={c.id} type="button" className="tb-tab" aria-pressed={phoneCol === c.id} onClick={() => setPhoneCol(c.id)}>
            {c.label} <span>{tasks.filter((t) => t.column === c.id).length}</span>
          </button>
        ))}
      </div>

      <div className="tb-board">
        {COLUMNS.map((col) => {
          const items = shown.filter((t) => t.column === col.id);
          const fold = col.id === "done" && !doneOpen && !filtering && items.length > 3;
          const visible = fold ? items.slice(-3) : items;
          const total = tasks.filter((t) => t.column === col.id).length;
          const dropHere = drop?.col === col.id && dragId !== null;
          return (
            <div
              key={col.id}
              data-col={col.id}
              className={`tb-col${dropHere ? " is-over" : ""}${phoneCol === col.id ? " is-active" : ""}`}
              role="group"
              aria-label={`${col.label}, ${items.length} tasks`}
              onDragOver={(e) => {
                if (!dragId) return;
                e.preventDefault();
                setDrop((d) => (d && d.col === col.id ? d : { col: col.id, before: null }));
              }}
              onDrop={(e) => {
                e.preventDefault();
                finishDrop(col.id);
              }}
            >
              <div className="tb-col__head">
                <StatusIcon column={col.id} />
                <h3>{col.label}</h3>
                <span className="tb-count">{items.length === total ? total : `${items.length} / ${total}`}</span>
                <button type="button" className="tb-plus" aria-label={`Add a task to ${col.label}`} onClick={() => { setAdding(adding === col.id ? null : col.id); setDraft(""); }}>
                  <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden>
                    <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
                  </svg>
                </button>
              </div>

              {adding === col.id ? (
                <form
                  className="tb-new"
                  onSubmit={(e) => {
                    e.preventDefault();
                    addCard(col.id);
                  }}
                >
                  <input
                    autoFocus
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => e.key === "Escape" && setAdding(null)}
                    onBlur={() => { if (!draft.trim()) setAdding(null); }}
                    placeholder="Task title, then Enter"
                    aria-label={`New task in ${col.label}`}
                    maxLength={120}
                  />
                </form>
              ) : null}

              <ul className="tb-list">
                {fold ? (
                  <li className="tb-li">
                    <button type="button" className="tb-more" onClick={() => setDoneOpen(true)}>
                      Show {items.length - visible.length} more done
                    </button>
                  </li>
                ) : null}
                {visible.map((t) => (
                  <li key={t.id} className="tb-li">
                    {dropHere && drop!.before === t.id && dragId !== t.id ? Line : null}
                    <article
                      data-card={t.id}
                      tabIndex={0}
                      className={`tb-card${dragId === t.id ? " is-drag" : ""}${t.column === "done" ? " is-done" : ""}`}
                      aria-label={`BB-${t.num}, ${t.title}. ${colName(t.column)}${t.pri ? `, ${priName(t.pri)} priority` : ""}${t.owner ? `, ${t.owner}` : ""}${t.due ? `, due ${dueText(t.due)}` : ""}. Press Enter to rename.`}
                      draggable={editing !== t.id}
                      onDragStart={(e) => {
                        e.dataTransfer.effectAllowed = "move";
                        e.dataTransfer.setData("text/plain", t.id);
                        setDragId(t.id);
                      }}
                      onDragEnd={() => {
                        setDragId(null);
                        setDrop(null);
                      }}
                      onDragOver={(e) => onDragOverCard(e, col.id, t)}
                      onKeyDown={(e) => onCardKey(e, t)}
                    >
                      <div className="tb-card__row">
                        <button type="button" className="tb-status" aria-label={`Status ${colName(t.column)}. Move to ${colName(t.column === "done" ? "todo" : step(t.column, 1))}`} onClick={() => setStatus(t, t.column === "done" ? "todo" : step(t.column, 1), false)}>
                          <StatusIcon column={t.column} />
                        </button>
                        {editing === t.id ? (
                          <input
                            autoFocus
                            className="tb-edit"
                            defaultValue={t.title}
                            aria-label="Task title"
                            maxLength={120}
                            onFocus={(e) => e.currentTarget.select()}
                            onKeyDown={(e) => {
                              if (e.key === "Escape") {
                                setEditing(null);
                                setFocusId(t.id);
                              }
                              if (e.key === "Enter") e.currentTarget.blur();
                            }}
                            onBlur={(e) => {
                              const v = e.currentTarget.value.trim();
                              if (v) update(t.id, { title: v });
                              setEditing(null);
                              setFocusId(t.id);
                            }}
                          />
                        ) : (
                          <p className="tb-card__title" onDoubleClick={() => setEditing(t.id)}>
                            {t.title}
                          </p>
                        )}
                        <button type="button" className="tb-pri" aria-label={`Priority ${priName(t.pri)}. Change priority`} title={`${priName(t.pri)} (P to change)`} onClick={() => update(t.id, { pri: nextPri(t.pri) })}>
                          <PriIcon pri={t.pri} />
                        </button>
                      </div>

                      <div className="tb-card__chips">
                        {next?.id === t.id && t.column === "todo" ? <span className="tb-next">Next</span> : null}
                        <span className="tb-id">BB-{t.num}</span>
                        <button
                          type="button"
                          className="tb-meta"
                          aria-label={`Label ${t.label}. Change label`}
                          onClick={() => update(t.id, { label: LABELS[(LABELS.findIndex((l) => l.name === t.label) + 1) % LABELS.length]!.name })}
                        >
                          <i style={{ background: labelColor(t.label) }} />
                          {t.label}
                        </button>
                        {t.due ? (
                          <button type="button" className={`tb-meta tb-meta--date${isLate(t) ? " is-late" : ""}`} aria-expanded={picking === t.id} onClick={() => setPicking(picking === t.id ? null : t.id)}>
                            {dueText(t.due)}
                          </button>
                        ) : null}
                        {t.owner === "Andrew" ? <span className="tb-you">You</span> : null}
                        <span className="tb-acts">
                          <button
                            type="button"
                            className="tb-mini tb-mini--txt"
                            aria-label={`Owner: ${t.owner ?? "nobody"}. Change owner`}
                            title={`Owner: ${t.owner ?? "nobody"}`}
                            onClick={() => {
                              const i = t.owner ? OWNERS.indexOf(t.owner as (typeof OWNERS)[number]) : -1;
                              update(t.id, { owner: i + 1 >= OWNERS.length ? undefined : OWNERS[i + 1] });
                            }}
                          >
                            {t.owner ? t.owner[0] : "?"}
                          </button>
                          {t.due ? null : (
                            <button type="button" className="tb-mini" aria-label={`Set a due date for ${t.title}`} aria-expanded={picking === t.id} onClick={() => setPicking(picking === t.id ? null : t.id)}>
                              <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden>
                                <rect x="4" y="5.5" width="16" height="14" rx="3" fill="none" stroke="currentColor" strokeWidth="2" />
                                <path d="M4 10h16M9 3.5v4M15 3.5v4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                              </svg>
                            </button>
                          )}
                          <button type="button" className="tb-mini" disabled={t.column === "todo"} aria-label={`Move ${t.title} left`} onClick={() => setStatus(t, step(t.column, -1), false)}>
                            <Chevron dir="l" />
                          </button>
                          <button type="button" className="tb-mini" disabled={t.column === "done"} aria-label={`Move ${t.title} right`} onClick={() => setStatus(t, step(t.column, 1), false)}>
                            <Chevron dir="r" />
                          </button>
                          <button type="button" className="tb-mini" aria-label={`Delete ${t.title}`} onClick={() => { setTasks((all) => all.filter((x) => x.id !== t.id)); setSaid(`Removed ${t.title}`); }}>
                            <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden>
                              <path d="M6 6l12 12M18 6 6 18" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
                            </svg>
                          </button>
                        </span>
                      </div>

                      {picking === t.id ? (
                        <div className="tb-pop">
                          <Suspense fallback={<p className="tb-muted">Loading calendar...</p>}>
                            <Calendar
                              mode="single"
                              label={`Due date for ${t.title}`}
                              selected={t.due ? fromKey(t.due) : null}
                              onSelect={(d) => {
                                update(t.id, { due: d ? toKey(d) : null });
                                setPicking(null);
                                setFocusId(t.id);
                              }}
                            />
                          </Suspense>
                        </div>
                      ) : null}
                    </article>
                  </li>
                ))}
                {dropHere && drop!.before === null ? Line : null}
                {col.id === "done" && doneOpen && !filtering && items.length > 3 ? (
                  <li className="tb-li">
                    <button type="button" className="tb-more" onClick={() => setDoneOpen(false)}>
                      Show fewer
                    </button>
                  </li>
                ) : null}
                {items.length === 0 && !dropHere ? <li className="tb-empty">{q || labelFilter ? "No matches." : "Nothing here."}</li> : null}
              </ul>
            </div>
          );
        })}
      </div>

      <footer className="tb-foot">
        <span>{hidden > 0 ? `${hidden} hidden by filters. ` : ""}Saved on this device only.</span>
        <span className="tb-keys">Up/Down pick a card. Shift + Left/Right moves it. 1 2 3 sets status. P sets priority. C adds. Enter renames. D sets a date.</span>
      </footer>
      <p className="tb-sr" role="status" aria-live="polite">
        {said}
      </p>
    </section>
  );
}

/**
 * The few cards the admin home shows (gauntlet, 4 Nov): To do by priority (the Next up card
 * is left out, it has its own strip), In progress in board order, Done newest first.
 */
export function topTasks(tasks: readonly Task[], col: Column, n: number, skip: string | null = null): Task[] {
  const inCol = tasks.filter((t) => t.column === col && t.id !== skip);
  if (col === "todo") return inCol.map((t, i) => ({ t, i })).sort((a, b) => (a.t.pri ?? 9) - (b.t.pri ?? 9) || a.i - b.i).slice(0, n).map((x) => x.t);
  if (col === "done") return inCol.slice(-n).reverse();
  return inCol.slice(0, n);
}

/**
 * The task card on the admin home: the Next up strip, a count tab per column (as Stripe's
 * payments list counts each status) and the top five rows of the chosen one. The full board
 * is its own page; this links there. Same saved cards as the board.
 */
export function TaskSummary({ limit = 5 }: { limit?: number }) {
  const [tasks, setTasks] = useState<Task[]>(load);
  const [tab, setTab] = useState<Column>("todo");
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState("");
  const uid = useId();

  useEffect(() => {
    try {
      window.localStorage.setItem(KEY, JSON.stringify(tasks));
    } catch {
      /* private window: the list still works for this visit */
    }
  }, [tasks]);
  useEffect(() => {
    const onNew = () => {
      setTab("todo");
      setAdding(true);
      setDraft("");
    };
    window.addEventListener("bb-admin-new-task", onNew);
    return () => window.removeEventListener("bb-admin-new-task", onNew);
  }, []);

  const next = useMemo(() => nextTask(tasks), [tasks]);
  const rows = topTasks(tasks, tab, limit, tab === "todo" ? next?.id ?? null : null);
  const count = tasks.filter((t) => t.column === tab).length;
  const total = count - (tab === "todo" && next ? 1 : 0);
  const board = hrefForAdmin("tasks");
  const add = () => {
    const text = draft.trim();
    if (!text) return setAdding(false);
    const num = tasks.reduce((m, t) => Math.max(m, t.num ?? 0), 0) + 1;
    const t: Task = { id: `t${Date.now()}`, num, title: text, label: "Mine", column: "todo", due: null, owner: "Andrew" };
    setTasks((all) => placeTask([...all, t], t.id, "todo", all.find((x) => x.column === "todo")?.id ?? null));
    setDraft("");
    setAdding(false);
  };

  return (
    <section className="ts" id="ah-tasks" aria-labelledby={`${uid}-h`} data-testid="task-summary">
      <header className="ts-head">
        <h2 id={`${uid}-h`} className="ts-title">
          Tasks
        </h2>
        <a className="ts-open" href={board}>
          Open board
          <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden focusable="false">
            <path d="M3 8h9M8.5 4.5 12 8l-3.5 3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </a>
      </header>

      {next ? (
        <div className="ts-next">
          <span className="ts-next__tag">Next up</span>
          <PriIcon pri={next.pri} />
          <span className="ts-next__title">
            <span className="tb-id">BB-{next.num}</span> {next.title}
          </span>
          <span className="ts-next__owner">{next.owner ?? ""}</span>
          <button type="button" className="ts-start" onClick={() => setTasks((all) => moveTask(all, next.id, "doing"))}>
            Start
          </button>
        </div>
      ) : null}

      <div className="ts-tabs" role="group" aria-label="Show column">
        {COLUMNS.map((c) => (
          <button key={c.id} type="button" className="ts-tab" aria-pressed={tab === c.id} onClick={() => setTab(c.id)}>
            {c.label}
            <span className="ts-tab__n">{tasks.filter((t) => t.column === c.id).length}</span>
          </button>
        ))}
      </div>

      {adding ? (
        <form
          className="ts-new"
          onSubmit={(e) => {
            e.preventDefault();
            add();
          }}
        >
          <input
            autoFocus
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && setAdding(false)}
            onBlur={() => { if (!draft.trim()) setAdding(false); }}
            placeholder="Task title, then Enter"
            aria-label="New task in To do"
            maxLength={120}
          />
        </form>
      ) : null}

      <ul className="ts-list" aria-label={`${COLUMNS.find((c) => c.id === tab)!.label}, top ${rows.length}`}>
        {rows.map((t) => (
          <li key={t.id} className={`ts-row${t.column === "done" ? " is-done" : ""}`}>
            <button
              type="button"
              className="tb-status"
              aria-label={`${t.title}: move to ${COLUMNS.find((c) => c.id === (t.column === "done" ? "todo" : step(t.column, 1)))!.label}`}
              onClick={() => setTasks((all) => moveTask(all, t.id, t.column === "done" ? "todo" : step(t.column, 1)))}
            >
              <StatusIcon column={t.column} />
            </button>
            <span className="tb-id ts-row__id">BB-{t.num}</span>
            <span className="ts-row__title">{t.title}</span>
            <span className="ts-row__label">
              <i style={{ background: labelColor(t.label) }} aria-hidden />
              {t.label}
            </span>
            <span className="ts-row__owner">{t.owner ?? ""}</span>
            <span className="ts-row__pri" title={priName(t.pri)}>
              <PriIcon pri={t.pri} />
              <span className="tb-sr">{priName(t.pri)} priority</span>
            </span>
          </li>
        ))}
        {rows.length === 0 ? <li className="ts-empty">Nothing here.</li> : null}
      </ul>

      <footer className="ts-foot">
        <span>Saved on this device only.</span>
        {total > rows.length ? (
          <a className="ts-more" href={board}>
            See all {count} in {COLUMNS.find((c) => c.id === tab)!.label}
          </a>
        ) : null}
      </footer>
    </section>
  );
}

/**
 * The board, plus a Projects view for the gauntlet loops. The card on the admin home stays the board alone.
 * As a page it opens like every other admin page: the title, then a row of underline tabs.
 */
const VIEWS = [
  ["board", "Board"],
  ["projects", "Projects"],
] as const;
type TaskView = (typeof VIEWS)[number][0];

export default function TaskBoard({ embedded = false, onDueDates }: { embedded?: boolean; onDueDates?: (dates: Date[]) => void }) {
  const [view, setView] = useState<TaskView>("board");
  if (embedded) return <TaskBoardCards embedded onDueDates={onDueDates} />;
  return (
    <div className="tb-views">
      <header className="ah-page-head">
        <h1 className="ah-page-title">Tasks</h1>
      </header>
      <div className="ah-tabs" role="tablist" aria-label="Task views">
        {VIEWS.map(([id, label]) => (
          <button key={id} type="button" role="tab" className="ah-tabs__tab" aria-selected={view === id} onClick={() => setView(id)}>
            {label}
          </button>
        ))}
      </div>
      {view === "board" ? <TaskBoardCards onDueDates={onDueDates} /> : <TaskProjects />}
    </div>
  );
}
