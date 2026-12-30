/**
 * The admin task board: To do, In progress, Done. Page: "#/app/admin/tasks"; also a card on the admin home.
 *
 * Built to the Linear board view: quiet columns with a status icon, a name and a count; white
 * cards with an ID, a bold title and one row of small chips (label dot, date) with the owner
 * avatar top right; a "+" on each column to add in place; search; a hairline drop line instead
 * of a loud outline. Speed matters more than chrome, so every action has a key.
 *
 * Seeded from the open items in documentation/STATUS.md. Since 4 Dec it is one board for Andrew,
 * Ryan and Claude, saved in Supabase (boardSync.ts, design in
 * documentation/designs/shared-admin-board.md). Signed out, offline, or before the migration is
 * applied, it is this browser's board in localStorage, as before. It never changes the real queue file.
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
 *
 * Points to: boardSync.ts (the shared store), src/lib/AuthContext.tsx (who is signed in),
 * src/lib/supabase.ts (the database client), settingsDraft.ts (which view to open on),
 * MoveToMenu.tsx, BoardCalendar.tsx, TaskProjects.tsx, ../app/routes.ts, taskBoard.css.
 * Used by: TaskBoardPage.tsx (the page), AdminHome.tsx (the Tasks card, TaskSummary), and
 * boardSync.ts, calendarModel.ts and BoardCalendar.tsx for the card type.
 * Stored in:
 *   localStorage "blueberry.admin.tasks.v2"          this device's board
 *   localStorage "blueberry.admin.tasks.v1"          the first version, read once to carry cards over
 *   localStorage "blueberry.admin.tasks.seeded.v1"   seed cards this browser already got
 *   localStorage "blueberry.admin.tasks.moved.v1"    seed moves this browser already applied
 *   localStorage "blueberry.admin.tasks.renamed.v1"  seed title updates this browser already applied
 *   Supabase table "admin_board_cards"               the shared board, through boardSync.ts
 */
import { lazy, Suspense, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { DragEvent, KeyboardEvent } from "react";
import TaskProjects from "./TaskProjects";
import { MoveToMenu } from "./MoveToMenu";
import { readBoardView } from "./settingsDraft";
import { hrefForAdmin } from "../app/routes";
import { useAuth } from "@/lib/AuthContext";
import { getSupabase } from "@/lib/supabase";
import { createBoardStore, newCardId, ownerFor, type BoardStore, type SeedRename } from "./boardSync";
import "./taskBoard.css";

// The small date picker for a card's due date. Fetched only when first opened.
const Calendar = lazy(() => import("@/components/ui/calendar").then((m) => ({ default: m.Calendar })));
// The month view of due dates (10 Dec, Fernly reference). Its own file; it only reads the cards.
const BoardCalendar = lazy(() => import("./BoardCalendar"));

/** The three columns, then the shape of one card. Other admin files import these types. */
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
  /** "Andrew", "Ryan", "Claude" or absent. */
  owner?: string;
  /** 1 urgent, 2 high, 3 medium, 4 low; absent means none. */
  pri?: Priority;
  /**
   * One line saying what the work is for. Seed cards carry it here; the board shows the seed's
   * line by id (noteFor), so the shared board needs no database column for it.
   */
  note?: string;
}
export type Priority = 1 | 2 | 3 | 4;
/** The priority names, in the order the P key cycles through them. */
export const PRIORITIES: ReadonlyArray<{ id: Priority | 0; label: string }> = [
  { id: 0, label: "No priority" },
  { id: 1, label: "Urgent" },
  { id: 2, label: "High" },
  { id: 3, label: "Medium" },
  { id: 4, label: "Low" },
];
// A priority's name, and the next priority in the cycle (after Low it goes back to none).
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

/** The columns, with the names shown on screen. */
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
// The owners a card cycles through when its owner button is pressed.
const OWNERS = ["Andrew", "Ryan", "Claude"] as const;
/**
 * Each owner's pale card tint, for the legend beside the filters (the card colours themselves
 * live in taskBoard.css, with a darker set for the dark theme). Claude's cards and cards with no
 * owner stay plain white, so the two people's work stands out.
 */
export const OWNER_TINTS: ReadonlyArray<{ owner: (typeof OWNERS)[number]; tint: string }> = [
  { owner: "Andrew", tint: "#eef2fd" },
  { owner: "Ryan", tint: "#ecf7ef" },
  { owner: "Claude", tint: "#ffffff" },
];
/** The class that tints a card for its owner, or none for Claude and unowned cards. */
export const ownerClass = (owner?: string): string => (owner === "Andrew" ? " is-andrew" : owner === "Ryan" ? " is-ryan" : "");
const labelColor = (name: string): string => LABELS.find((l) => l.name === name)?.color ?? "#6b7280";

// The localStorage key for this device's board, and the key the first version used.
const KEY = "blueberry.admin.tasks.v2";
const OLD_KEY = "blueberry.admin.tasks.v1";

// Shorthand for writing one seed card below. The last value is the card's one-line "what for".
const seed = (num: number, id: string, title: string, label: string, column: Column, owner?: string, pri?: Priority, note?: string): Task => ({ id, num, title, label, column, due: null, owner, pri, note });

/**
 * The starting cards. New jobs are added at the end with the next number and a new id.
 * An old id is never reused, because saved boards remember cards by id.
 */
export const SEED_TASKS: Task[] = [
  seed(1, "t1", "Unit 1 test-out quizzes", "Lessons", "doing", "Claude", 2, "A student who already knows Unit 1 can pass a short quiz and skip ahead."),
  seed(2, "t2", "A 20-question exam for each unit", "Lessons", "todo", "Claude", 3, "Students get a full practice exam before the real one, and we see which topics they miss."),
  seed(3, "t3", "Starter gift chest for new players", "Rewards", "todo", "Claude", 2, "New students open a chest of coins on day one, so nobody starts the game with nothing."),
  seed(4, "t4", "Run the staff-read migration on entitlements", "Data", "todo", "Andrew", 1, "Lets staff see who has paid, so admin screens can show real purchase data."),
  seed(5, "t5", "Fix the 5 red game tests", "Tests", "todo", "Claude", 2),
  seed(6, "t6", "First version of the admin home", "Admin", "done", "Claude", undefined, "One page where the team sees tasks, numbers and settings."),
  seed(7, "t7", "Sign off the Unit 1 items (about 179 placeholders)", "Lessons", "todo", "Andrew", 3),
  seed(8, "t8", "Pick the streak freeze price, 75 or 200", "Rewards", "todo", "Andrew", 3, "A freeze saves a student's streak on a missed day, and its coin price sets how often they buy one."),
  seed(9, "t9", "Pathway side tabs down the left edge", "Design", "doing", "Claude", 3),
  seed(10, "t10", "Fix keyboard focus on the top-right counters", "Design", "doing", "Claude", 3, "Keyboard and screen-reader users can reach the coin, energy and XP counters."),
  seed(11, "t11", "Lesson and reward popups fit one screen", "Design", "todo", "Claude", 3, "Students see the whole popup and its button without scrolling, even on a small phone."),
  seed(12, "t12", "Unlock the first lesson of Unit 2", "Lessons", "todo", "Claude", 2, "Students who finish Unit 1 can start Unit 2 instead of hitting a lock by mistake."),
  seed(13, "t13", "Show opened chests as empty boxes", "Rewards", "todo", "Claude", 4, "Students can tell at a glance which chests they already opened."),
  seed(14, "t14", "Feedback feature (brief in documentation/designs)", "Admin", "todo", "Claude", 4),
  seed(15, "t15", "Stripe for the shop only", "Money", "todo", "Andrew", 3),
  seed(16, "t16", "Free access codes at sign-in", "Data", "todo", "Claude", 4, "Lets us give testers and partner classes free access with no payment."),
  seed(17, "t17", "Diels-Alder builder, after the professor's drawing", "Lessons", "todo", "Andrew", 4, "A build-it-yourself Diels-Alder exercise, waiting on the professor's sketch of how it should look."),
  seed(18, "t18", "Pop the focus timer out into a window", "Design", "todo", "Claude", 4, "Students can keep the timer in view while they study in another tab."),
  seed(19, "t19", "Admin stats pages with labelled sample data", "Admin", "done", "Claude", undefined, "Shows the team the layout of the numbers before real data comes in."),
  seed(20, "t20", "Focus timer inside the game", "Design", "done", "Claude", undefined, "Students can time a study session without leaving Blueberry."),
  seed(21, "t21", "One design for 404 and missing pages", "Design", "done", "Claude", undefined, "A wrong link shows a friendly page with a way back instead of a blank screen."),
  seed(22, "t22", "Site audit of text, spacing and motion", "Design", "doing", "Claude", 2, "Finds the pages that look or read wrong, so they get fixed in one pass."),
  seed(23, "t23", "Radical animation shows one species, never split", "Design", "todo", "Claude", 2, "Students see a radical as one unstable molecule, the way textbooks draw it."),
  seed(24, "t24", "Admin numbers real or marked as examples", "Admin", "todo", "Claude", 2, "Nobody on the team mistakes sample numbers for real ones."),
  seed(25, "t25", "Admin slideshow of each pathway's content", "Admin", "todo", "Claude", 2, "Staff can page through a unit's questions, cards, videos and algorithms in one place to review them."),
  seed(26, "t26", "Finish Unit 1 questions, videos and walk-throughs", "Lessons", "todo", "Claude", 2, "Unit 1 is the first unit every student meets, so it has to be complete before launch."),
  seed(27, "t27", "Units 2 and 3 on the Unit 1 style guide", "Lessons", "todo", "Claude", 2),
  seed(28, "t28", "One lesson per reaction, with the reason", "Lessons", "todo", "Claude", 2, "Students learn why each reaction happens, so they can predict ones they have not seen."),
  seed(29, "t29", "Questions on energy diagrams, Keq and pKa", "Lessons", "todo", "Claude", 2, "Covers the acid-base and equilibrium topics that show up on most orgo exams."),
  seed(30, "t30", "NMR and IR toolbar with select and zoom", "Lessons", "todo", "Claude", 2, "Students can mark a peak range, add their own spectrum and zoom in while they work a spectra question."),
  seed(31, "t31", "Next question gets easier or harder, tested", "Lessons", "todo", "Claude", 2, "Keeps a struggling student from getting stuck and a strong one from getting bored."),
  // 12 Nov: merged with the Jira board (blueberryapp.atlassian.net, project KAN). Each card's id and
  // title carry its Jira key. KAN-76 to KAN-87 are the owner's own plan, put on Jira the same day.
  seed(32, "kan-76", "KAN-76 Tab rail with Challenges and Shop level", "Design", "doing", "Claude", 2, "Every tab in the side rail is the same size, so Challenges and Shop are easy to find."),
  seed(33, "kan-77", "KAN-77 Shop art lighting and two overlaps", "Design", "doing", "Claude", 3, "A finished-looking shop, so students trust it with their coins and money."),
  seed(34, "kan-78", "KAN-78 Cards tab hides internal tags, answers fit", "Design", "doing", "Claude", 2, "Students stop seeing code names like epoxide-acidic on review cards, and long answers fit without an inner scroll."),
  seed(35, "kan-79", "KAN-79 Treasure chest shows gold only", "Rewards", "done", "Claude", undefined, "Coins are the one currency, so the chest no longer shows gems we do not use."),
  seed(36, "kan-80", "KAN-80 Loader count plays on a cold load only", "Design", "doing", "Claude", 3, "The 0 to 100 count plays once when the site opens; every other wait uses the quicker Bloom loader."),
  seed(37, "kan-81", "KAN-81 First lesson with no account, sign up after", "Design", "todo", "Claude", 2),
  seed(38, "kan-82", "KAN-82 Rewrite lesson text, Units 0 to 10", "Lessons", "doing", "Claude", 2, "Every stem, hint and feedback line should read like a tutor wrote it."),
  seed(39, "kan-83", "KAN-83 Sign off the Units 2 to 10 plans", "Lessons", "doing", "Andrew", 2, "Andrew checks the unit plans so lessons get built on the right chemistry in the right order."),
  seed(40, "kan-84", "KAN-84 Review the 179 Unit 1 placeholder items", "Lessons", "todo", "Andrew", 3, "Items marked placeholder stay out of spaced review until Andrew signs them off."),
  seed(41, "kan-85", "KAN-85 Rebuild flashcards for each unit", "Lessons", "todo", "Claude", 3, "Decks modelled on the best real orgo decks, so students get cards worth reviewing."),
  seed(42, "kan-86", "KAN-86 Reorder units to the CHEM 241 syllabus", "Lessons", "todo", "Claude", 3, "Students taking CHEM 241 meet topics in the same order as their class."),
  seed(43, "kan-87", "KAN-87 Staff see everything unlocked and can edit", "Admin", "doing", "Claude", 2, "Staff can check any lesson without unlocking it, and fix what students see."),
  // The team plan's own items, taken on while the owner works alone. Milestone M0, ready to build:
  seed(44, "kan-71", "KAN-71 Rewrite the loading-screen test", "Tests", "todo", "Claude", 2, "The test suite goes green again, so new breakages stand out."),
  seed(45, "kan-19", "KAN-19 Run builds and tests before every merge", "Tests", "todo", "Claude", 3, "Catches a broken change before it reaches students."),
  seed(46, "kan-22", "KAN-22 Test backend with private database access", "Data", "todo", "Claude", 2, "A safe copy of the database to build accounts and progress on, with no real student data."),
  seed(47, "kan-74", "KAN-74 Preview site on the test backend", "Data", "todo", "Claude", 3, "The team can review changes online without touching real students or payments."),
  seed(48, "kan-20", "KAN-20 Agree what the app sends and saves", "Data", "todo", "Andrew", 3, "Andrew and Ryan use the same data shapes, so their parts fit together."),
  seed(49, "kan-21", "KAN-21 Test the trainer and videos on phones", "Tests", "todo", "Andrew", 3, "Students can learn on a phone before there is an app-store app."),
  seed(50, "kan-32", "KAN-32 Pick the pilot mechanisms and their goals", "Lessons", "todo", "Andrew", 2, "Chooses the 5 to 10 lessons the pilot covers, so we finish a small set well."),
  // Milestone M1, one complete lesson works:
  seed(51, "kan-27", "KAN-27 Save the answer the student really chose", "Data", "todo", "Claude", 2, "Progress records which questions a student got right, instead of guessing from the score."),
  seed(52, "kan-28", "KAN-28 Save each answer once, no double credit", "Data", "todo", "Claude", 3, "A refresh or a retry never loses an answer or awards XP twice."),
  seed(53, "kan-29", "KAN-29 Keep answers when the connection drops", "Data", "todo", "Claude", 3, "A short Wi-Fi drop does not erase a student's work."),
  seed(54, "kan-31", "KAN-31 Same progress on a second device", "Data", "todo", "Claude", 3, "A student can start on a laptop and carry on on a phone."),
  seed(55, "kan-25", "KAN-25 Keep each student's data private", "Data", "doing", "Claude", 2, "One student can never read or change another's progress, and staff powers stay protected."),
  seed(56, "kan-33", "KAN-33 Record the first mechanism video", "Lessons", "todo", "Andrew", 3, "The first real teaching video and its lesson package for the pilot."),
  seed(57, "kan-35", "KAN-35 Play the first video inside the lesson", "Lessons", "todo", "Claude", 3, "Students watch the lecture and read its transcript without leaving the lesson."),
  seed(58, "kan-34", "KAN-34 Publish lessons with a revision number", "Data", "todo", "Claude", 4, "A lesson can be corrected later without changing what an old answer meant."),
  // Milestone M2, the three that need the owner's word before anything is built:
  seed(59, "kan-38", "KAN-38 Decide $10 once or Pro and semester pass", "Money", "todo", "Andrew", 2, "The checkout and what we promise students have to describe the same product."),
  seed(60, "kan-72", "KAN-72 Decide on pilot AI and its spending cap", "Money", "todo", "Andrew", 3, "Each AI reply costs money while a student pays once, so the pilot needs a spending limit."),
  seed(61, "kan-48", "KAN-48 Report a confusing lesson or a bug", "Admin", "todo", "Claude", 4, "Students get a short way to tell us about wrong chemistry or a broken screen."),
  // 2 Dec 2026: brought up to date with the 29 Nov to 2 Dec work. Seeds are added once per browser
  // (SEEDED_KEY), so a board that already has a card keeps its own column.
  seed(62, "d1", "Brand color changed from violet to dark blue", "Design", "done", "Claude", undefined, "One blueberry blue across the site and the game, so Blueberry looks like one product."),
  seed(63, "d2", "Browser tab title reads Blueberry", "Design", "done", "Claude", undefined, "Tabs read Blueberry, or Orgo II while a student is in that course, so they find the right tab."),
  seed(64, "d3", "Home-screen icon is Bloom on sky blue", "Design", "done", "Claude", undefined, "Students who add Blueberry to their phone's home screen see Bloom."),
  seed(65, "d4", "Loader lands Bloom on its shadow", "Design", "done", "Claude", undefined, "The loading screen looks finished, and the count is never cut off."),
  seed(66, "d5", "Coin payouts use the site font", "Design", "done", "Claude", undefined, "Rewards look like part of the same app as everything else."),
  seed(67, "d6", "Fuller sound effects replace hollow chimes", "Design", "done", "Claude", undefined, "Answers and rewards sound satisfying instead of thin."),
  seed(68, "d7", "Course map names the current section", "Design", "done", "Claude", undefined, "Students always know which part of the course they are scrolling through."),
  seed(69, "d8", "Coin, energy and streak counters open popups", "Design", "done", "Claude", undefined, "Tapping a counter explains it in a popup, and the page no longer zooms."),
  seed(70, "d9", "Admin screens fit a phone", "Admin", "done", "Claude", undefined, "The team can check the board and the stats from a phone."),
  seed(71, "d10", "Syllabus import reads the McMurry syllabus", "Data", "done", "Claude", undefined, "A student can load the summer McMurry syllabus and get all 112 topics matched."),
  seed(72, "d11", "Plain-language pass on site and game text", "Lessons", "done", "Claude", undefined, "Screens read like a person wrote them, which helps students trust the app."),
  seed(73, "d12", "Orgo II lessons for Units 2-10 and 13", "Lessons", "doing", "Claude", 1, "The full Orgo II course, with stage quizzes in syllabus order, is what students pay for."),
  seed(74, "d13", "Gauntlet 3 on Focus, drills, Cards and practice", "Design", "done", "Claude", undefined, "Each piece was tested against a named rival app and rebuilt until it won."),
  seed(75, "d14", "Sandbox and stereocenter report finished", "Lessons", "done", "Claude", undefined, "Records what the sandbox and the stereocenter question need next."),
  seed(76, "d15", "Loading skeletons match each page", "Design", "done", "Claude", undefined, "Pages load without a jump, because each placeholder has the page's real shape."),
  seed(77, "d16", "Native app, Android built, iPhone waiting", "Data", "doing", "Claude", 2, "An installable app for phone widgets and app blocking. iPhone waits on the Mac build server. Same goal as KAN-56."),
  seed(78, "d17", "Sandbox button, side menu and swipe search", "Design", "done", "Claude", undefined, "Quicker ways to reach the sandbox, the menu and search on a phone."),
  seed(79, "d18", "Textbook picker on the syllabus screen", "Data", "todo", "Claude", 3, "Students pick their own textbook, so chapter links match the book they own."),
  seed(80, "d19", "Connect app blocking to the Focus tab", "Data", "done", "Claude", undefined, "A focus session can block distracting apps on the phone."),
  seed(81, "d20", "Plain-language pass on lessons, cards and focus", "Lessons", "todo", "Claude", 3, "Lesson, card, focus and sandbox text reads like a tutor wrote it."),
  seed(82, "d21", "All tests green, merged and deployed", "Tests", "done", "Claude", undefined, "The 2 to 3 Dec work went live with a clean test run."),
  seed(83, "d22", "Decide whether native code goes to Mac builds", "Data", "todo", "Andrew", 2, "The iPhone app cannot be built until the native branch reaches the Mac build server."),
  seed(84, "d23", "Decide Google sign-in, Play review and widget look", "Data", "todo", "Andrew", 3, "Three calls that hold up the Android release."),
  seed(85, "d24", "Join the Apple developer program", "Money", "todo", "Andrew", 3, "Needed for TestFlight testers and for app blocking on iPhone."),
  seed(86, "d25", "Comment on the loading-screen quotes", "Design", "todo", "Andrew", 4, "Andrew's notes decide which quotes students see while the app loads."),
  // 3 Dec 2026: the reaction wheel run and the plan after it.
  seed(87, "d26", "Reaction wheel for aldehydes and ketones", "Lessons", "doing", "Claude", 2, "Students tap a path between two compounds and watch the mechanism, so they see how reactions connect."),
  seed(88, "d27", "Reaction maps for the other reaction families", "Lessons", "todo", "Claude", 2, "Alkenes, alkynes, the SN1/SN2/E1/E2 flowchart, radicals, oxidation and carbonyls, each as a map to study from."),
  seed(89, "d28", "Fill the gaps in the Orgo II course", "Lessons", "doing", "Claude", 2, "Unit exams, worked examples, drawings and typed synthesis, so the course covers what exams test."),
  seed(90, "d29", "Compare every unit against Chad's Prep", "Lessons", "todo", "Claude", 3, "Each unit has to beat the best-known orgo video course before we call it done."),
  seed(91, "d30", "Orgo I outline from Units A to J", "Lessons", "todo", "Claude", 3, "Starts the first-semester course, so Blueberry can serve students before Orgo II."),
  seed(92, "d31", "Browser tab icon is the loading Bloom", "Design", "done", "Claude", undefined, "The tab is easy to spot among a student's open tabs."),
  seed(93, "d32", "Re-add the home-screen app for the new icon", "Design", "todo", "Andrew", 4, "Phones keep the old icon until the app is added again."),
  seed(94, "d33", "Reaction drill with pen drawing and sortable bank", "Lessons", "done", "Claude", undefined, "Students draw the product by hand as on an exam, and can sort the reaction bank."),
  // 4 Dec 2026: the team split. Ryan: sound, widgets, social feed. Andrew: curriculum. Claude: the rest of Orgo II.
  seed(95, "d34", "Sound effects across the app", "Design", "doing", "Ryan", 2, "Ryan's part. Sounds that make answers and rewards feel good."),
  seed(96, "d35", "Home-screen and lock-screen widgets", "Design", "doing", "Ryan", 2, "Ryan's part. A widget that brings students back to study each day."),
  seed(97, "d36", "Social feed bar", "Design", "doing", "Ryan", 2, "Ryan's part. Students see what friends are studying, which keeps them coming back."),
  seed(98, "d37", "Review the curriculum", "Lessons", "doing", "Andrew", 2, "Andrew checks the chemistry and the order of every unit before students see it."),
  seed(99, "d38", "Shared admin board for the team", "Admin", "doing", "Claude", 2, "Andrew, Ryan and Claude see the same board online instead of one copy per browser."),
  seed(100, "d39", "Lesson intro screen before each lesson", "Lessons", "doing", "Claude", 2, "Each lesson opens with what you will learn, how it works and what to keep in mind."),
  seed(101, "d40", "Set up Stripe test mode", "Money", "todo", "Andrew", 2, "Products, price ids, the webhook and one test checkout, so payments can be tried with no real money."),
  // 16 Dec 2026: every other KAN item from the Jira board (blueberryapp.atlassian.net, project KAN),
  // read only. Owner from the Jira owner label; Kai's items have no owner. Epics are left out.
  seed(180, "kan-12", "KAN-12 Milestone M0 check, ready to build together", "Admin", "doing", "Ryan", 3, "Confirms both developers can build, test and preview the same code."),
  seed(181, "kan-13", "KAN-13 Milestone M1 check, one lesson works", "Lessons", "doing", "Andrew", 3, "Proves one full lesson works end to end before we build more."),
  seed(182, "kan-14", "KAN-14 Milestone M2 check, ready for a paid pilot", "Money", "todo", "Ryan", 3, "Confirms accounts, saves and the one-time payment work before students pay."),
  seed(183, "kan-15", "KAN-15 Milestone M3 check, pilot findings reviewed", "Admin", "todo", undefined, 3, "Kai's (team plan). Reviews what the pilot students taught us before the next release."),
  seed(184, "kan-16", "KAN-16 Milestone M4 check, community features", "Admin", "todo", "Ryan", 4, "Later. Confirms the tutor and group features work."),
  seed(185, "kan-17", "KAN-17 Milestone M5 check, first phone app release", "Data", "todo", "Andrew", 4, "Later. Confirms the first app-store release is ready."),
  seed(186, "kan-18", "KAN-18 Run the app on both developer computers", "Tests", "doing", "Andrew", 3, "Both developers start from the same working code."),
  seed(187, "kan-23", "KAN-23 Sign up, sign in and sign out", "Data", "doing", "Andrew", 3, "Students need one account to keep their progress. The full journey still needs a real test."),
  seed(188, "kan-24", "KAN-24 Recover a lost account", "Data", "todo", "Andrew", 3, "Students can get back into the account that holds their progress and purchase."),
  seed(189, "kan-26", "KAN-26 Account switching and account removal rules", "Data", "todo", "Ryan", 3, "Two people on one computer never see each other's work. Related to Delete my account."),
  seed(190, "kan-30", "KAN-30 Carry old browser saves forward", "Data", "todo", "Ryan", 3, "Keeps a student's older progress without calling it a verified answer history."),
  seed(191, "kan-36", "KAN-36 Record the remaining pilot lecture videos", "Lessons", "todo", undefined, 3, "Kai's (team plan). Videos and lessons for the rest of the 5 to 10 pilot topics."),
  seed(192, "kan-37", "KAN-37 Correct a published lesson, keep its history", "Lessons", "todo", undefined, 3, "Kai's (team plan). Fix chemistry or a video without changing what earlier answers meant."),
  seed(193, "kan-39", "KAN-39 Swap subscription offers for one-time checkout", "Money", "doing", "Andrew", 3, "Students see the one-time price and never sign up for a recurring plan by mistake."),
  seed(194, "kan-40", "KAN-40 Unlock the right account after payment", "Money", "doing", "Ryan", 3, "A verified payment unlocks exactly the student who paid."),
  seed(195, "kan-41", "KAN-41 Purchases work on every signed-in device", "Money", "todo", "Andrew", 3, "Paying once unlocks Blueberry on every browser the student signs into."),
  seed(196, "kan-42", "KAN-42 Handle late or repeated payment messages", "Money", "todo", "Ryan", 3, "A delayed or doubled Stripe message never costs a student their purchase."),
  seed(197, "kan-43", "KAN-43 Refunds and purchase ownership problems", "Money", "todo", "Ryan", 3, "Refunds and account mix-ups get a set, predictable answer."),
  seed(198, "kan-44", "KAN-44 Seller account and test-to-live checklist", "Money", "todo", "Ryan", 3, "Keeps test payments apart from real money, and makes sure we are ready to charge."),
  seed(199, "kan-45", "KAN-45 Alerts for failed payments, saves and errors", "Admin", "todo", "Ryan", 3, "We hear about lost progress or a failed purchase before a student has to tell us."),
  seed(200, "kan-46", "KAN-46 Practice restoring data and rolling back", "Data", "todo", "Ryan", 3, "A tested way back if data or a release goes wrong."),
  seed(201, "kan-47", "KAN-47 Load test a classroom of 50 students", "Tests", "todo", "Ryan", 3, "A whole class can use Blueberry at once without losing answers."),
  seed(202, "kan-49", "KAN-49 Track running costs against sales", "Money", "todo", "Ryan", 3, "One-time sales still have to cover database, video and AI bills."),
  seed(203, "kan-50", "KAN-50 Run the pilot and recommend what comes next", "Admin", "todo", undefined, 3, "Kai's (team plan). Real student use decides what we build after the pilot."),
  seed(204, "kan-51", "KAN-51 Rules for tutor approval and groups", "Admin", "todo", "Ryan", 4, "Later. Decides who can publish a tutor profile and who runs each group."),
  seed(205, "kan-52", "KAN-52 Find an approved tutor", "Design", "todo", "Andrew", 4, "Later. Students browse tutors whose profiles are approved and public."),
  seed(206, "kan-53", "KAN-53 Contact a tutor outside Blueberry", "Design", "todo", "Andrew", 4, "Later. Students reach a tutor by email or the tutor's own booking tool."),
  seed(207, "kan-54", "KAN-54 Create a group and manage members", "Data", "todo", "Ryan", 4, "Later. A lecture or department gets its own member group."),
  seed(208, "kan-55", "KAN-55 Join a group and see its members", "Design", "todo", "Andrew", 4, "Later. Students see the people in their group, never their private records."),
  seed(209, "kan-56", "KAN-56 Package the first app-store version", "Data", "todo", "Andrew", 4, "Later. An installable version of the proven web app. Same goal as the native app card."),
  seed(210, "kan-57", "KAN-57 Native sign-in, storage and app lifecycle", "Data", "todo", "Ryan", 4, "Later. The installed app keeps accounts and saves safe through interruptions."),
  seed(211, "kan-58", "KAN-58 Buy or restore access in the phone app", "Money", "todo", "Ryan", 4, "Later. Phone buyers can buy once and restore access on a new phone."),
  seed(212, "kan-59", "KAN-59 Edit safe profile fields", "Data", "todo", "Andrew", 3, "Students change their display details without touching paid access or staff powers."),
  seed(213, "kan-60", "KAN-60 Clear feedback after each answer", "Lessons", "doing", "Andrew", 3, "Students understand a mistake and know what to try next."),
  seed(214, "kan-61", "KAN-61 Usability and accessibility review of the pilot", "Tests", "todo", "Andrew", 3, "Checks that sign-in, lessons, video, drawing and purchase work for real students on phones and computers."),
  seed(215, "kan-62", "KAN-62 Test the phone app on real devices", "Tests", "todo", "Andrew", 4, "Later. Touch, readability and keyboard checks on the installed app."),
  seed(216, "kan-63", "KAN-63 Submit the first app-store release", "Data", "todo", "Andrew", 4, "Later. Ships the phone app once its device and purchase checks pass."),
  seed(217, "kan-64", "KAN-64 Team web plan and meeting guide", "Admin", "doing", undefined, 3, "The October team plan. Start here to see how the milestones fit together."),
  seed(218, "kan-69", "KAN-69 Merge the game into the Blueberry site", "Data", "done", "Andrew", undefined, "The website and the game live in one repo now, with the game at #/app."),
  seed(219, "kan-70", "KAN-70 Interface work from site to lesson", "Design", "doing", "Andrew", 3, "One smooth path from the website into a complete learning session."),
  seed(220, "kan-73", "KAN-73 Fix or retire the old tutoring sign-in", "Data", "todo", "Ryan", 4, "Later. The tutoring screens still depend on the old Google login and do not load."),
  seed(221, "kan-75", "KAN-75 Record the second pilot mechanism video", "Lessons", "todo", undefined, 3, "Kai's (team plan). The next video, if Kai has time after the first lesson."),
  // BOARD-SYNC:CARDS-START (written by scripts/board_sync.py from documentation/board-tracker.json; edit the tracker, not these lines)
  seed(102, "d41", "Unit 13 questions asked as real questions", "Lessons", "done", "Claude", 2, "Stems end in a question, with carbonyl wording and American spelling, so students know what to answer."),
  seed(103, "d42", "Unit 13 drawings with even labels, carbon numbers", "Lessons", "done", "Claude", 2, "Students can count carbons on sugar drawings, which Fischer and Haworth questions need."),
  seed(104, "d43", "Tap the atom on the molecule to answer", "Lessons", "done", "Claude", 2, "Students pick the OH or the carbon on the drawing itself, as they would point on paper."),
  seed(105, "d44", "Number answers as tap chips", "Lessons", "done", "Claude", 2, "Students answer counting questions with one tap."),
  seed(106, "d45", "Whiteboard over the question's molecule", "Lessons", "done", "Claude", 2, "Students sketch on the molecule and save the sketch as a tab to come back to."),
  seed(107, "d46", "Ring-closing hint with a lone-pair animation", "Lessons", "done", "Claude", 2, "A student stuck on ring closing sees the step animated with every lone pair."),
  seed(108, "d47", "Bloom reacts to taps, gauntlet round 7", "Design", "done", "Claude", 2, "Bloom looks around, blinks and reacts when poked, so the mascot feels alive."),
  seed(109, "d48", "Sandbox pan and molecules from recent lessons", "Design", "done", "Claude", 2, "Students move around the sandbox with two fingers and open molecules from their recent lessons."),
  seed(110, "d49", "Gift box after a shop purchase", "Design", "done", "Claude", 2, "Buying something in the shop feels like a reward."),
  seed(111, "d50", "Plain labels across the site", "Design", "done", "Claude", 2, "Titles, status lines and cards say what they are in plain words."),
  seed(112, "d51", "Resume card redesign and Start over freeze fix", "Design", "done", "Claude", 2, "Coming back to a lesson looks like its intro, and Start over no longer freezes the app."),
  seed(113, "d52", "HCI evaluation report", "Admin", "done", "Claude", 2, "Research, personas, three heuristic evaluations, Human-AI checks, a simulated student and security, in one PDF for class."),
  seed(114, "d53", "Carry Unit 13 lesson rules to every unit", "Lessons", "todo", "Claude", 2, "Every unit gets single questions, carbon numbers, tap answers and the other Unit 13 fixes."),
  seed(115, "d54", "KAN-81 Continue as guest, sign up later", "Design", "done", "Claude", 2, "A visitor can try a first lesson with no account and sign up after putting in some work."),
  seed(116, "d55", "Email opt-in checkbox at sign-up", "Admin", "todo", "Claude", 3, "Students choose whether to get update emails, off by default, so we only email people who asked."),
  seed(117, "d56", "Where am I placement check", "Lessons", "todo", "Claude", 3, "A short check places a student in the course and suggests what to study next."),
  seed(118, "d57", "Three-star finish and view toggles", "Lessons", "todo", "Claude", 3, "Lessons end with up to three stars, and students can turn 3-D, lone pairs and hydrogens on or off."),
  seed(119, "d58", "Admin redesign from Andrew's feedback", "Admin", "doing", "Claude", 2, "Settings, a phone dock, a calendar view and a move-to menu make the admin pages quicker to use."),
  seed(120, "d59", "Unit 12 lessons draft for review", "Lessons", "doing", "Claude", 3, "Andrew reviews the draft before students see it."),
  seed(121, "d60", "Fix the NaCN on secondary bromide question", "Lessons", "done", "Claude", 2, "Units 8 and 9 give an unclear answer there, which could teach students the wrong result."),
  seed(122, "d61", "Fix the contradiction between Units 4 and 5", "Lessons", "done", "Claude", 3, "Two units taught opposite rules. They now agree."),
  seed(123, "d62", "Answer the lesson-shape spec's open questions", "Lessons", "todo", "Andrew", 2, "Lesson building waits on Andrew's choices in the spec."),
  seed(124, "d63", "Takeaway card at the end of each lesson", "Lessons", "todo", "Claude", 2, "Students leave each lesson with the one thing to remember."),
  seed(125, "d64", "Done-for-today card when leaving the app", "Lessons", "todo", "Claude", 3, "Students close the app with a summary of what they did, which brings them back tomorrow."),
  seed(126, "d65", "Vote on onboarding references, then build it", "Design", "todo", "Andrew", 2, "Andrew picks the reference apps, then onboarding and tutorial mode get built to match."),
  seed(127, "d66", "Market research on tutors and professors", "Admin", "done", "Claude", 3, "Shows who besides students might pay for Blueberry."),
  seed(128, "d67", "Sources and pitch ideas document", "Admin", "done", "Claude", 2, "Research findings and student quotes to use when we pitch Blueberry."),
  seed(129, "d68", "Turn on Confirm email in live Supabase", "Admin", "todo", "Andrew", 2, "Stops fake sign-ups and makes sure we can reach every account."),
  seed(130, "d69", "Safe deck HTML cleaner and owner-only invites", "Admin", "todo", "Claude", 2, "Blocks harmful code in shared decks, and only the owner can invite admins."),
  seed(131, "d70", "Limit AI chat per user and cap spend", "Admin", "todo", "Claude", 2, "One student cannot run up a large AI bill."),
  seed(132, "d71", "Delete my account button", "Admin", "todo", "Claude", 3, "Students can remove their account and data themselves, as privacy law expects. See KAN-26."),
  seed(133, "d72", "Remove staff emails from the public site", "Admin", "todo", "Claude", 3, "Keeps the team's addresses away from spam and scrapers."),
  seed(134, "d73", "Plain-English comments in the code", "Tests", "doing", "Claude", 4, "Ryan and future helpers can read the code without asking."),
  seed(135, "d74", "Coin, streak and energy counts in one font", "Design", "done", "Claude", 4, "The counters at the top of the game look like one set."),
  seed(136, "d75", "Check the OpenStax licence for our content", "Money", "todo", "Andrew", 2, "OpenStax is NC-SA, which limits charging for content taken from it."),
  seed(137, "d76", "Run the shared admin board migration", "Admin", "todo", "Andrew", 3, "The board stays per browser until this database change is applied."),
  seed(138, "d77", "Stricter energy for free users and guests", "Money", "todo", "Claude", 4, "Free users and guests run out of energy sooner, which gives a reason to sign up or pay."),
  seed(139, "d78", "Professor tools for classes", "Lessons", "todo", "Claude", 3, "Join codes, assignments, due dates and gradebook export, so a professor can run a class on Blueberry."),
  seed(140, "d79", "Business model and professor subscriptions", "Money", "todo", "Andrew", 3, "Decides who pays, with a paid plan for professors and a fair price for students."),
  seed(141, "d80", "Real student quotes and a beta chip", "Design", "todo", "Claude", 4, "Real feedback on the site, and a beta label so visitors expect rough edges."),
  seed(142, "d81", "Sign-up form with a live preview card", "Design", "todo", "Claude", 4, "Students watch their profile card fill in as they type, which makes signing up feel quick."),
  seed(143, "d82", "Glass checkout and saved-card folder", "Money", "todo", "Claude", 4, "A cleaner checkout with saved cards, once Stripe is live."),
  seed(144, "d83", "Whiteboard arrows with bond checking", "Lessons", "todo", "Claude", 3, "Students draw arrows over a faint molecule, drag bonds, and get the mechanism checked."),
  seed(145, "d84", "Open a lesson's molecule in the sandbox", "Lessons", "todo", "Claude", 3, "Students can explore a lesson's molecule in 3-D without hunting for it."),
  seed(146, "d85", "Real user test with the SUS survey", "Tests", "todo", "Andrew", 2, "Real students try the tutorial and rate how easy it is, as the class evaluation needs."),
  seed(147, "d86", "Mechanism animations with all lone pairs", "Lessons", "doing", "Claude", 2, "Every animation shows all lone pairs, colors each role and counts electrons first, so students can follow the arrows."),
  seed(148, "d87", "Bigger Bloom eyes and a real waving arm", "Design", "done", "Claude", 2, "Andrew's 15 Dec call, so Bloom reads as friendly at a glance."),
  seed(149, "d88", "Real names for 21 sandbox molecules", "Lessons", "todo", "Claude", 4, "Students see each molecule's proper name instead of a code."),
  seed(150, "d89", "Faster coin and energy math", "Tests", "done", "Claude", 3, "A 20,000-day replay now takes 5 ms with the same numbers, so the app stays fast for long-time users."),
  seed(151, "d90", "Number answers wait for Check", "Lessons", "done", "Claude", 2, "Every question type submits the same way, so students are never caught out."),
  seed(152, "d91", "Fix questions that give away the answer", "Lessons", "todo", "Claude", 2, "Option names and earlier feedback hint at the answer, so students can guess instead of learn."),
  seed(153, "d92", "Unit 1 lessons lose answers when left", "Lessons", "todo", "Claude", 2, "Leaving mid-lesson drops answers and shows a false done tick, which hides real progress."),
  seed(154, "d93", "Save whiteboard drawings between visits", "Lessons", "todo", "Claude", 3, "A student's sketches are still there when they come back."),
  seed(155, "d94", "Mistakes page and mistakes deck disagree", "Lessons", "todo", "Claude", 2, "Both should list the same mistakes, so review covers everything a student got wrong."),
  seed(156, "d95", "Make the question flag button send reports", "Lessons", "todo", "Claude", 2, "Students who flag a question expect someone to read it. Related to KAN-48."),
  seed(157, "d96", "One name for the study limit", "Design", "todo", "Claude", 3, "The app says Charge in some places and energy in others, which confuses students."),
  seed(158, "d97", "Hide developer notes in Focus quotes", "Design", "todo", "Claude", 2, "Students were seeing internal notes among the Focus quotes."),
  seed(159, "d98", "No sales pressure on learning decks", "Design", "todo", "Andrew", 3, "Today only and rarity labels push students to buy study material, which feels unfair."),
  seed(160, "d99", "Site and app as one product", "Design", "todo", "Claude", 3, "Matching names and menus, and one Me page instead of two."),
  seed(161, "d100", "Show the app name on Google sign-in", "Admin", "todo", "Andrew", 2, "Google's screen shows a supabase.co address, which looks like a scam to students."),
  seed(162, "d101", "Contrast fixes on three screens", "Design", "todo", "Claude", 3, "The sign-in code link, the dark TEST OUT button and answered labels are hard to read."),
  seed(163, "d102", "Screen-reader text for molecule drawings", "Design", "todo", "Claude", 3, "Blind and low-vision students hear what each drawing shows."),
  seed(164, "d103", "Label the AI chat as AI", "Admin", "todo", "Claude", 2, "Students know when they are talking to AI, and the helper gets its own name."),
  seed(165, "d104", "Admin dashboard charts in Corbel", "Admin", "todo", "Claude", 3, "Revenue and usage charts, empty until real data comes in, so the team can track growth."),
  seed(166, "d105", "Side rail reorder with Settings and Train", "Design", "done", "Claude", 2, "New rail order, Settings in the rail on computer and iPad, and Train moved to the menu."),
  seed(167, "d106", "Fix the burger menu slide-out", "Design", "done", "Claude", 2, "The menu slides out with no gap and a soft squish, so it feels solid."),
  seed(168, "d107", "Take Sandbox off the Focus tab", "Design", "done", "Claude", 3, "Focus stays about focusing, and the sandbox has its own place."),
  seed(169, "d108", "Save mistakes in every lesson", "Lessons", "done", "Claude", 2, "Mistakes and streaks update after every lesson, so review decks stay complete."),
  seed(170, "d109", "Pay content creators", "Money", "todo", "Andrew", 4, "Later. A way to pay people who make lessons, so good creators want to work with us."),
  seed(171, "d110", "Message notifications with phone widgets", "Design", "todo", "Ryan", 4, "Later. Friends' messages show on the widget, which brings students back."),
  seed(172, "d111", "Can't reach Blueberry page", "Design", "todo", "Claude", 4, "Later. An offline page with Bloom and a short FAQ instead of a browser error."),
  seed(173, "d112", "Home ring of real student feedback", "Design", "todo", "Claude", 3, "Idea. A bigger Bloom with real feedback that turns as you scroll, so visitors see students like it."),
  seed(174, "d113", "Sandbox form picker for Fischer, Haworth, Newman", "Design", "todo", "Claude", 3, "Students switch a molecule between drawing styles, the way Google Translate switches languages."),
  seed(175, "d114", "Draw stereocenters with wedge and dash", "Lessons", "doing", "Claude", 2, "Show both bonds, H on a dash and OH on a wedge, the way exams draw them."),
  seed(177, "d116", "Sandbox reaction trainer for every Orgo II reaction", "Lessons", "doing", "Claude", 2, "Students draw every mechanism arrow themselves, from negative to positive, one step at a time for reactions like SN1, then replay it at 0.25x to 1.5x. The Sandbox is Blueberry's biggest selling point."),
  seed(178, "d117", "Replace reward chests with gift-box presents", "Rewards", "doing", "Claude", 2, "Andrew prefers the gift box he chose for the shop, so lesson and streak rewards open as presents with the same animation. What is inside, and how often, stays the same."),
  seed(179, "d118", "Classrooms for professors and TAs", "Money", "todo", "Claude", 3, "Teachers and tutors add students with a code. Each class gets a chat, assigned reactions, its own pKa values, units with due dates, and closed-book quizzes where the teacher picks what students may use."),
  seed(222, "d119", "Push the finished work to the website", "Admin", "done", "Claude", 2, "Students get the Unit 13 changes and every fix marked Done, live on the site."),
  seed(223, "d120", "Streak line on the lesson end screen", "Rewards", "done", "Claude", 3, "Shows \"19 of 20 XP today. One more lesson counts today for your streak.\" so students finish the day."),
  seed(224, "d121", "Lesson mistakes row in Cards", "Lessons", "done", "Claude", 3, "Students review every mistake from their lessons in one deck."),
  seed(225, "d122", "Focus on one screen, no scrolling", "Design", "doing", "Claude", 2, "Students start a focus session without distractions: the timer first and one main button, with room for app blocking later."),
  seed(226, "d123", "Stretchy sliding toggle", "Design", "doing", "Claude", 3, "Switches in Focus and Settings slide with a stretch, the leading edge first and the back edge after."),
  seed(227, "d124", "KAN-88 First tap stalls while the click sound starts", "Admin", "todo", "Ryan", 2, "The first press on a fresh page freezes for 98 to 230 ms while the audio starts up, in src/lib/clickSound.ts."),
  seed(228, "d125", "Admin as a side panel on the real site", "Admin", "todo", "Claude", 3, "Admins see the site the way students do, with a side panel for the stats and extra controls."),
  seed(229, "d126", "The new Bloom in the feed and Focus", "Design", "todo", "Claude", 3, "Every Bloom and berry with eyes matches the current model."),
  seed(230, "d127", "Cmd+K command bar in the app", "Design", "todo", "Claude", 3, "Students search and jump anywhere in the app from the keyboard."),
  seed(231, "d128", "Arrow keys through popups", "Design", "todo", "Claude", 3, "Menus, answer choices and sheets work with arrow keys, Enter and number keys."),
  seed(232, "d129", "Reaction lessons you can just watch", "Lessons", "done", "Claude", 2, "Students open one reaction, press play, see each intermediate, then jump to the next reaction."),
  seed(233, "d130", "Rewrite the sandbox's reaction explanations", "Lessons", "done", "Claude", 2, "Every arrow gets a short, clear reason, so students learn why it moves and not only where."),
  seed(234, "d131", "Answer cards with molecules instead of names", "Lessons", "doing", "Claude", 2, "The last word-only questions show the real structures, the way exams do."),
  seed(235, "d132", "Tap the carbons that share the charge", "Lessons", "done", "Claude", 2, "Students answer on the molecule itself, with a reason for every wrong carbon."),
  seed(236, "d133", "Guides for every playable lesson", "Lessons", "done", "Claude", 2, "All 223 lessons have a guide, with one page to review them."),
  seed(237, "d134", "Names on the path, and a path tutorial", "Design", "done", "Claude", 2, "Students can read every lesson's name and learn how the path works in seven steps."),
  seed(238, "d135", "Draw anywhere on a question", "Lessons", "done", "Claude", 2, "A pen panel lets iPad students work a problem on the page."),
  seed(239, "d136", "Study calendar with time estimates", "Design", "done", "Claude", 2, "Students see about how long each lesson and deck takes, and plan their days."),
  seed(240, "d137", "New lesson-cleared celebration", "Rewards", "done", "Claude", 2, "Finishing a lesson feels like an event, led by Bloom."),
  seed(241, "d138", "Join a classroom from the Feed", "Money", "doing", "Claude", 2, "Students enter a teacher's code. Waiting on Andrew's yes for the database step."),
  seed(242, "d139", "Orgo I outline: 12 units, 126 lessons", "Lessons", "todo", "Andrew", 2, "Draft is ready. Read the first page and answer the questions, then Kai checks the chemistry."),
  seed(243, "d140", "13 new reactions for Units 3 to 5", "Lessons", "done", "Claude", 2, "Students draw the arrows for bromination, nitration, benzyne, epoxide opening and more."),
  seed(244, "d141", "Check the new reactions and their lesson links", "Lessons", "todo", "Kai", 2, "74 reactions and the 74 lessons they play in. Each one needs a chemist to confirm it is the right one."),
  seed(245, "d142", "Shorter wrong-answer panel on phones", "Lessons", "done", "Claude", 2, "Students can see the right molecule while they read why theirs was wrong."),
  seed(246, "d143", "35 new reactions to draw, 131 to search", "Lessons", "done", "Claude", 2, "Students draw the arrows for aldols, amines, Grignards and Diels-Alder, and search takes them to the lesson."),
  seed(247, "d144", "Drag the electrons themselves, no dots", "Lessons", "done", "Claude", 2, "Students pull a bond or lone pair straight to where it goes, and see two dots travel."),
  seed(248, "d145", "Meet the molecules before drawing", "Lessons", "done", "Claude", 2, "Pop-ups name each molecule and ask which one gives electrons before the arrows start."),
  seed(249, "d146", "Why this position, for rings with a group", "Lessons", "done", "Claude", 2, "Shows the charge moving round the ring for ortho, meta and para, and how crowded each is."),
  seed(250, "d147", "Radical arrows, one dot at a time", "Lessons", "todo", "Claude", 2, "Lets students draw NBS bromination with single electrons."),
  seed(251, "d148", "Fill the course outline gaps", "Lessons", "todo", "Claude", 2, "Eight subtopics are missing, the synthesis capstone matters most, and 23 path lessons are empty."),
  seed(252, "d149", "Star ratings in the app menu", "Design", "done", "Claude", 2, "Rate Blueberry gives stars out of five and asks before sharing words."),
  seed(253, "d150", "Glossary: search stays on top, more sorting", "Design", "done", "Claude", 2, "Sort by name, match or acid strength, and filter by group and source."),
  seed(254, "d151", "Focus: stopwatch, full screen, typed time, sounds", "Design", "done", "Claude", 2, "Sounds are rain, fire and noise."),
  seed(255, "d152", "Bloom's level sheet and hats he keeps", "Rewards", "done", "Claude", 2, "Five hats, from level 2 to level 10."),
  seed(256, "d153", "Every guidebook complete, lesson cards skippable", "Lessons", "done", "Claude", 2, "A chemist still has to read the reworded key ideas."),
  seed(257, "d154", "Orgo I draft on localhost", "Lessons", "done", "Claude", 2, "Twelve units, only visible in the dev server."),
  seed(258, "d155", "Rewrite the README", "Admin", "done", "Claude", 2, "The developer notes moved to their own page."),
  seed(259, "d156", "Move hosting before charging money", "Money", "todo", "Claude", 2, "GitHub Pages does not allow running an online business."),
  seed(260, "d157", "Reaction of the Day", "Rewards", "done", "Claude", 2, "One a day for everyone, with a result to share that spoils nothing."),
  seed(261, "d158", "Reaction collection, 76 cards", "Rewards", "done", "Claude", 2, "A card fills when drawn clean without help, and turns gold a week later."),
  seed(262, "d159", "Reaction lessons: once with help, once without", "Lessons", "done", "Claude", 2, "The second round has no hints, and any reaction can be drawn again."),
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
  { key: "m10", id: "d46", column: "done" },
  { key: "m11", id: "d52", column: "done" },
  { key: "m12", id: "d54", column: "doing" },
  { key: "m13", id: "d47", column: "done" },
  { key: "m14", id: "d54", column: "done" },
  { key: "m15", id: "d87", column: "done" },
  { key: "m16", id: "d114", column: "doing" },
  { key: "m17", id: "d116", column: "doing" },
  { key: "m18", id: "d117", column: "doing" },
  { key: "m19", id: "d119", column: "done" },
  { key: "m20", id: "d120", column: "done" },
  { key: "m21", id: "d90", column: "done" },
  { key: "m22", id: "d129", column: "done" },
  { key: "m23", id: "d130", column: "done" },
  { key: "m24", id: "d60", column: "done" },
  { key: "m25", id: "d142", column: "done" },
  { key: "m26", id: "d149", column: "done" },
  { key: "m27", id: "d150", column: "done" },
  { key: "m28", id: "d151", column: "done" },
  { key: "m29", id: "d152", column: "done" },
  { key: "m30", id: "d153", column: "done" },
  { key: "m31", id: "d154", column: "done" },
  { key: "m32", id: "d155", column: "done" },
  { key: "m33", id: "d157", column: "done" },
  // BOARD-SYNC:MOVES-END
];
// localStorage key: the seed moves this browser has already applied.
const MOVED_KEY = "blueberry.admin.tasks.moved.v1";

/** Apply the moves this browser has not had yet. */
export function withMoves(tasks: Task[], applied: readonly string[]): { tasks: Task[]; applied: string[] } {
  const todo = SEED_MOVES.filter((m) => !applied.includes(m.key));
  let out = tasks;
  for (const m of todo) out = out.map((t) => (t.id === m.id ? { ...t, column: m.column } : t));
  return { tasks: out, applied: SEED_MOVES.map((m) => m.key) };
}

/**
 * Title updates from Claude. A browser that already has a seed card keeps the title it was given,
 * so a clearer seed title never reaches it on its own. Each entry here is applied once per browser
 * (RENAMED_KEY) and once on the shared board, where its key is kept in the same table as the moves.
 * The card takes its current seed title, but only while its title still reads `from`, a title the
 * seed used to have. A title someone typed by hand is never touched.
 */
export const SEED_RENAMES: readonly SeedRename[] = [
  // 16 Dec 2026: every card retitled so someone who was not in the chat knows what the work is.
  { key: "r1", id: "t1", from: "Unit 1 test-outs, Duolingo style" },
  { key: "r2", id: "t2", from: "A 20 question exam for each unit" },
  { key: "r3", id: "t3", from: "Onboarding gift chest: start nobody at zero" },
  { key: "r4", id: "t4", from: "Apply the entitlements staff-read migration" },
  { key: "r5", id: "t6", from: "Admin home: first look" },
  { key: "r6", id: "t8", from: "Decide the streak freeze price: 75 or 200 diamonds" },
  { key: "r7", id: "t10", from: "Fix the focus on diamonds, energy and XP, top right" },
  { key: "r8", id: "t11", from: "Lesson and gem popups: one screen, no scroll" },
  { key: "r9", id: "t12", from: "Unit 2 first lesson shows locked: open it" },
  { key: "r10", id: "t13", from: "Open chests become an open, empty box" },
  { key: "r11", id: "t16", from: "A free sign-in access code" },
  { key: "r12", id: "t17", from: "Diels-Alder builder: needs the professor's drawing first" },
  { key: "r13", id: "t18", from: "Focus timer pop-out window" },
  { key: "r14", id: "t19", from: "Admin stats boards (sample data, labelled)" },
  { key: "r15", id: "t21", from: "One look for 404 and not-here screens" },
  { key: "r16", id: "t22", from: "Site audit: pages, text, spacing, hierarchy, motion" },
  { key: "r17", id: "t23", from: "Radical animation: one unstable species, never splits" },
  { key: "r18", id: "t24", from: "Admin numbers real, or labelled \"No data, example\"" },
  { key: "r19", id: "t25", from: "Admin pathway slideshow: questions, cards, videos, algorithms" },
  { key: "r20", id: "t26", from: "Finish Unit 1: questions, video slots, walk-throughs, context" },
  { key: "r21", id: "t28", from: "One lesson per reaction, with why it works" },
  { key: "r22", id: "t29", from: "Energy diagrams, Keq and pKa questions" },
  { key: "r23", id: "t30", from: "NMR and IR toolbar: range select, own image, zoom" },
  { key: "r24", id: "t31", from: "Difficulty rules (easier or harder next), tested" },
  { key: "r25", id: "kan-76", from: "KAN-76 Tab rail: Challenges and Shop on one level" },
  { key: "r26", id: "kan-77", from: "KAN-77 Shop polish: lit art wells, two overlaps" },
  { key: "r27", id: "kan-78", from: "KAN-78 Cards tab cleanup: no internal tags, answers fit" },
  { key: "r28", id: "kan-79", from: "KAN-79 Treasure chest is gold only" },
  { key: "r29", id: "kan-80", from: "KAN-80 Loader: the 0-100 count on a cold load only" },
  { key: "r30", id: "kan-82", from: "KAN-82 Lesson text rewrite, Units 0 to 10" },
  { key: "r31", id: "kan-83", from: "KAN-83 Curriculum for Units 2 to 10: your sign-off" },
  { key: "r32", id: "kan-84", from: "KAN-84 Unit 1 sign-off (about 179 placeholders)" },
  { key: "r33", id: "kan-85", from: "KAN-85 Flashcards rebuilt per unit from real orgo decks" },
  { key: "r34", id: "kan-86", from: "KAN-86 Units re-ordered to the CHEM 241 syllabus" },
  { key: "r35", id: "kan-87", from: "KAN-87 Admin: staff see everything unlocked, edit what students see" },
  { key: "r36", id: "kan-71", from: "KAN-71 Rewrite the loading-screen test for the new loader rule" },
  { key: "r37", id: "kan-19", from: "KAN-19 Check builds and tests before merging changes" },
  { key: "r38", id: "kan-22", from: "KAN-22 Set up the test backend, prove private database access" },
  { key: "r39", id: "kan-74", from: "KAN-74 Publish a safe preview site on the test backend" },
  { key: "r40", id: "kan-21", from: "KAN-21 Test the trainer and lesson video on phones" },
  { key: "r41", id: "kan-32", from: "KAN-32 Pick the pilot mechanisms and their objectives" },
  { key: "r42", id: "kan-27", from: "KAN-27 Bug: record the answer the student actually submitted" },
  { key: "r43", id: "kan-28", from: "KAN-28 Check and save each answer, no duplicate credit" },
  { key: "r44", id: "kan-29", from: "KAN-29 Keep answers safe when the connection drops" },
  { key: "r45", id: "kan-31", from: "KAN-31 Continue the same progress on a second device" },
  { key: "r46", id: "kan-25", from: "KAN-25 Keep student data private, protect staff permissions" },
  { key: "r47", id: "kan-33", from: "KAN-33 Record the first mechanism video and its lesson package" },
  { key: "r48", id: "kan-35", from: "KAN-35 Play the first video and transcript inside the lesson" },
  { key: "r49", id: "kan-34", from: "KAN-34 Publish each lesson with a revision number" },
  { key: "r50", id: "kan-38", from: "KAN-38 Decide: $10 once, or the Pro and semester pass in the code" },
  { key: "r51", id: "kan-72", from: "KAN-72 Decide whether the pilot includes AI, and cap its cost" },
  { key: "r52", id: "kan-48", from: "KAN-48 Report a confusing lesson or a technical problem" },
  { key: "r53", id: "d1", from: "Brand colour: violet to blueberry dark blue, site wide" },
  { key: "r54", id: "d2", from: "Tab title just Blueberry (Orgo II when taking it)" },
  { key: "r55", id: "d3", from: "Home-screen icon: Bloom on sky blue" },
  { key: "r56", id: "d4", from: "Loader: Bloom lands on its shadow, count never clipped" },
  { key: "r57", id: "d5", from: "Coin payouts in the site font" },
  { key: "r58", id: "d6", from: "Fuller sound, no more hollow chimes" },
  { key: "r59", id: "d7", from: "Course map names the section you scrolled into" },
  { key: "r60", id: "d8", from: "Coins, energy and streak open popups, no zoom" },
  { key: "r61", id: "d10", from: "Syllabus import reads the summer McMurry syllabus (112 of 112)" },
  { key: "r62", id: "d11", from: "Text sweep (humanizer v4) on site and game screens" },
  { key: "r63", id: "d12", from: "Orgo II units 2-10 and 13: lessons, stage quizzes, order" },
  { key: "r64", id: "d13", from: "Gauntlet 3: Focus tab, reaction drill, Cards vs Quizlet, practice ladder" },
  { key: "r65", id: "d14", from: "Sandbox and stereocenter question: finish the report" },
  { key: "r66", id: "d16", from: "Native app: Android built, iPhone waits on the Mac build server" },
  { key: "r67", id: "d17", from: "Sandbox bottom right, side menu, focus circle, slide, swipe-down search" },
  { key: "r68", id: "d18", from: "Book picker on the syllabus screen" },
  { key: "r69", id: "d20", from: "Text sweep on lessons, cards, focus and sandbox" },
  { key: "r70", id: "d21", from: "Whole test suite green, merge to main, deploy" },
  { key: "r71", id: "d22", from: "Decide: push the native branch to the Mac build server" },
  { key: "r72", id: "d23", from: "Decide: Google sign-in in the app, Play review route, widget face" },
  { key: "r73", id: "d24", from: "Join the Apple developer program for TestFlight and blocking" },
  { key: "r74", id: "d25", from: "Save your comments on the loading quotes" },
  { key: "r75", id: "d26", from: "Reaction wheel: aldehydes and ketones, tap a path, animated mechanisms" },
  { key: "r76", id: "d27", from: "Reaction maps: alkenes, alkynes, SN1/SN2/E1/E2 flowchart, radicals, oxidation, carbonyls" },
  { key: "r77", id: "d28", from: "Close the Orgo II gaps: unit exams, worked examples, drawings, typed synthesis" },
  { key: "r78", id: "d29", from: "Gauntlet every unit against Chad's Prep" },
  { key: "r79", id: "d30", from: "Orgo I skeleton from the Units A to J outline" },
  { key: "r80", id: "d31", from: "Tab icon: the loading Bloom" },
  { key: "r81", id: "d32", from: "Re-add the home-screen app to get the Bloom icon" },
  { key: "r82", id: "d33", from: "Reaction drill: draw the product with a pen, reaction bank as a sortable list" },
  { key: "r83", id: "d34", from: "Sound effects" },
  { key: "r84", id: "d35", from: "Widgets (home screen and lock screen)" },
  { key: "r85", id: "d37", from: "Curriculum review" },
  { key: "r86", id: "d38", from: "Shared admin board for Andrew and Ryan (saved online, not per browser)" },
  { key: "r87", id: "d39", from: "Lesson intro: today you will learn, how it works, keep in mind" },
  { key: "r88", id: "d40", from: "Stripe test mode: products, price ids, webhook, one test checkout" },
  { key: "r89", id: "d41", from: "Unit 13: questions asked as questions, carbonyl wording, American spelling" },
  { key: "r90", id: "d42", from: "Unit 13 drawings: even label spacing, blue carbon numbers" },
  { key: "r91", id: "d43", from: "Tap the atom: pick the OH or carbon on the molecule itself" },
  { key: "r92", id: "d44", from: "Number answers as tap chips, no Check button" },
  { key: "r93", id: "d45", from: "Molecule whiteboard: draw on the question's molecule, save as a tab" },
  { key: "r94", id: "d46", from: "Ring-closing hint: reworded question, then an animation with all lone pairs" },
  { key: "r95", id: "d47", from: "Bloom reactions: open curious eyes that look around, blinks, poke, spin, wave (gauntlet round 6)" },
  { key: "r96", id: "d48", from: "Sandbox: two-finger slide, molecules from your recent lessons" },
  { key: "r97", id: "d49", from: "Gift box when you buy something in the shop" },
  { key: "r98", id: "d50", from: "Plain labels across the site (titles, status lines, cards)" },
  { key: "r99", id: "d51", from: "Resume card redesigned to match the lesson intro; Start over freeze fixed" },
  { key: "r100", id: "d52", from: "HCI report: research, personas, 3 heuristic evals, Human-AI, simulated student, security (final PDF)" },
  { key: "r101", id: "d54", from: "Continue as guest on sign in and register" },
  { key: "r102", id: "d55", from: "Email updates: opt-in checkbox at sign up (off by default)" },
  { key: "r103", id: "d56", from: "Where am I: a placement check and study suggestions per student" },
  { key: "r104", id: "d57", from: "Three-star finish; 3D, lone pair and hydrogen toggles" },
  { key: "r105", id: "d58", from: "Admin redesign: settings, phone dock, calendar view, move-to menu (your feedback)" },
  { key: "r106", id: "d59", from: "Unit 12 lessons: draft, needs your review" },
  { key: "r107", id: "d60", from: "Units 8-9: fix the NaCN on a secondary bromide question" },
  { key: "r108", id: "d61", from: "Units 4-5 contradiction fixed" },
  { key: "r109", id: "d64", from: "Leaving the app: a done-for-today takeaway card" },
  { key: "r110", id: "d65", from: "Vote on the onboarding references, then build onboarding and tutorial mode" },
  { key: "r111", id: "d66", from: "Marketing research: tutors, tutoring companies, professors" },
  { key: "r112", id: "d67", from: "Research findings and pitch ideas document (with student voice)" },
  { key: "r113", id: "d68", from: "Check Confirm email is on in the live Supabase project" },
  { key: "r114", id: "d69", from: "Safe deck HTML cleaner and owner-only admin invites" },
  { key: "r115", id: "d70", from: "Limit the AI chat per user and cap the spend" },
  { key: "r116", id: "d71", from: "Delete my account: button and server function" },
  { key: "r117", id: "d73", from: "Plain-English comments through the code" },
  { key: "r118", id: "d75", from: "Copyright: OpenStax content licence (NC-SA)" },
  { key: "r119", id: "d76", from: "Apply the shared admin board migration" },
  { key: "r120", id: "d77", from: "Energy: stricter for free users, strictest for guests" },
  { key: "r121", id: "d78", from: "Professor tools: join codes, assignments, due dates, gradebook export" },
  { key: "r122", id: "d79", from: "Paid plan for professors, a fair price for students" },
  { key: "r123", id: "d80", from: "Review bubbles with real student quotes, beta chip" },
  { key: "r124", id: "d81", from: "Sign-up page with a live preview card" },
  { key: "r125", id: "d82", from: "Glass checkout look and saved-card folder (with Stripe)" },
  { key: "r126", id: "d83", from: "Whiteboard: arrows over a faint molecule, drag bonds and check" },
  { key: "r127", id: "d84", from: "Open a lesson's molecule in the sandbox from the lesson" },
  { key: "r128", id: "d85", from: "Real user test: tutorial plus the SUS survey" },
  { key: "r129", id: "d86", from: "Mechanism animations: all lone pairs, colour roles, count first" },
  { key: "r130", id: "d87", from: "Bloom's eyes much larger and wider, a real arm for the wave (your call, 15 Dec)" },
  { key: "r131", id: "d88", from: "Sandbox: real names for 21 lesson molecules" },
  { key: "r132", id: "d89", from: "Coin and energy math: 20,000-day replay fixed (5 ms, numbers unchanged)" },
  { key: "r133", id: "d90", from: "Number answers wait for Check like every other question" },
  { key: "r134", id: "d91", from: "Questions that give the answer away (option names, earlier feedback)" },
  { key: "r135", id: "d92", from: "Leaving a Unit 1 lesson loses answers and shows a false done tick" },
  { key: "r136", id: "d93", from: "Save whiteboard drawings across visits" },
  { key: "r137", id: "d94", from: "Mistakes page and My mistakes deck disagree" },
  { key: "r138", id: "d95", from: "The question flag button sends nothing" },
  { key: "r139", id: "d96", from: "One name for the study limit (Charge vs energy)" },
  { key: "r140", id: "d97", from: "Developer notes showing in Focus quotes" },
  { key: "r141", id: "d98", from: "Shop: no Today only or rarity pressure on learning decks" },
  { key: "r142", id: "d99", from: "Site and app as one product: names, menus, two Me pages" },
  { key: "r143", id: "d100", from: "Google sign-in shows the supabase.co address: set the app name" },
  { key: "r144", id: "d101", from: "Contrast fixes: sign-in code link, dark TEST OUT, answered labels" },
  { key: "r145", id: "d103", from: "Label the AI chat as AI and give it its own name" },
  // BOARD-SYNC:RENAMES-START (written by scripts/board_sync.py)
  // BOARD-SYNC:RENAMES-END
];
// localStorage key: the title updates this browser has already applied.
const RENAMED_KEY = "blueberry.admin.tasks.renamed.v1";

/** Apply the title updates this browser has not had yet. */
export function withRenames(tasks: Task[], applied: readonly string[]): { tasks: Task[]; applied: string[] } {
  let out = tasks;
  for (const r of SEED_RENAMES) {
    if (applied.includes(r.key)) continue;
    const to = SEED_TASKS.find((s) => s.id === r.id)?.title;
    if (to) out = out.map((t) => (t.id === r.id && t.title === r.from ? { ...t, title: to } : t));
  }
  return { tasks: out, applied: SEED_RENAMES.map((r) => r.key) };
}

/**
 * Seed cards a Jira card replaced on 12 Nov, so the same job is not on the board twice. They stay
 * in SEED_TASKS (older saved boards and tests name them) but no board shows them any more.
 * t5 red tests -> KAN-71, t7 Unit 1 sign-off -> KAN-84, t9 side tabs -> KAN-76,
 * t14 feedback feature -> KAN-48, t15 Stripe for the shop -> KAN-38, t27 Units 2 and 3 -> KAN-83.
 * 16 Dec: KAN-81 (first lesson with no account) is the same job as d54, Continue as guest, which
 * now carries the KAN-81 key in its title.
 */
export const RETIRED_SEEDS: ReadonlySet<string> = new Set(["t5", "t7", "t9", "t14", "t15", "t27", "kan-81"]);
// The seed cards by id, for their one-line notes.
const SEED_BY_ID = new Map(SEED_TASKS.map((t) => [t.id, t]));
/**
 * The line under a card's title saying what the work is for. A seed card's line comes from the
 * seed by id, so a card saved before the line existed, or read from the shared board (which has
 * no column for it), still shows the current one.
 */
export const noteFor = (t: Pick<Task, "id" | "note">): string | undefined => SEED_BY_ID.get(t.id)?.note ?? t.note;
// A list without the retired seed cards.
const live = (tasks: readonly Task[]): Task[] => tasks.filter((t) => !RETIRED_SEEDS.has(t.id));

// localStorage key: the seed cards this browser has already been given.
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
// Bring a saved device board up to date: add seed cards it has not had, apply the seed moves
// and title updates it has not had, and record all three in localStorage.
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
  let titled: string[] = [];
  try {
    const raw = JSON.parse(window.localStorage.getItem(RENAMED_KEY) ?? "null") as unknown;
    if (Array.isArray(raw)) titled = raw.filter((x): x is string => typeof x === "string");
  } catch {
    /* none applied yet */
  }
  const renamed = withRenames(moved.tasks, titled);
  try {
    window.localStorage.setItem(SEEDED_KEY, JSON.stringify(out.seeded));
    window.localStorage.setItem(MOVED_KEY, JSON.stringify(moved.applied));
    window.localStorage.setItem(RENAMED_KEY, JSON.stringify(renamed.applied));
  } catch {
    /* blocked: the cards still show for this visit */
  }
  return renamed.tasks;
}

/** Change a card's column and leave its place in the list alone. */
export function moveTask(tasks: readonly Task[], id: string, to: Column): Task[] {
  return tasks.map((t) => (t.id === id ? { ...t, column: to } : t));
}
/** The column one step left (-1) or right (1), stopping at the ends. */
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
/** A date as "yyyy-mm-dd", and back again. Local time, so a due date never shifts by a day. */
export const toKey = (d: Date): string => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const fromKey = (k: string): Date => {
  const [y, m, d] = k.split("-").map(Number);
  return new Date(y!, m! - 1, d!);
};

// Check that saved data really is a list of cards, and drop anything that is not.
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
// Read this device's board from localStorage. Falls back to the first version's key, then to
// the seed cards.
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

// Save this device's board to localStorage.
function saveLocal(tasks: Task[]): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(tasks));
  } catch {
    /* private window: the board still works for this visit */
  }
}

/** One store for the board page and the admin home's card, so both show the same cards. */
let store: BoardStore | null = null;
function boardStore(): BoardStore {
  store ??= createBoardStore({ loadLocal: load, saveLocal, seeds: SEED_TASKS, moves: SEED_MOVES, renames: SEED_RENAMES, retired: RETIRED_SEEDS, getClient: getSupabase });
  return store;
}

/** The cards, shared when it can be, and who "You" is. */
function useBoard() {
  const { user, profileName } = useAuth();
  const s = boardStore();
  const userId = user?.id ?? null;
  useEffect(() => {
    void s.connect(userId);
  }, [s, userId]);
  useEffect(() => {
    const onFocus = () => void s.pull();
    // Send what is waiting as the tab hides or closes; anything that misses stays saved and goes next visit.
    const onHide = () => void s.flush();
    const onVisibility = () => {
      if (document.visibilityState === "hidden") onHide();
    };
    window.addEventListener("focus", onFocus);
    window.addEventListener("pagehide", onHide);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("pagehide", onHide);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [s]);
  const snap = useSyncExternalStore(s.subscribe, s.getSnapshot, s.getSnapshot);
  return { ...snap, setTasks: s.setTasks, importLocal: s.importLocal, dismissImport: s.dismissImport, me: ownerFor(profileName, user?.email ?? null) };
}

/** The footer line: where the cards are saved right now. */
const savedWhere = (mode: string, offline: boolean): string =>
  mode === "shared" ? (offline ? "Shared board. Offline, saving when back." : "Shared with the team.") : mode === "connecting" ? "Connecting to the shared board." : "Saved on this device only.";

// A due date as short text such as "Dec 14", and whether an open card is past its date.
const dueText = (k: string): string => fromKey(k).toLocaleDateString("en-US", { month: "short", day: "numeric" });
const isLate = (t: Task): boolean => !!t.due && t.column !== "done" && t.due < toKey(new Date());

// The small circle for a column: dashed for To do, half filled for Doing, a tick for Done.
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

// The priority mark: a red box for urgent, bars for high, medium and low, three dots for none.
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

// A left or right arrow.
const Chevron = ({ dir }: { dir: "l" | "r" }) => (
  <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden>
    <path d={dir === "l" ? "M15 5 8 12l7 7" : "M9 5l7 7-7 7"} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

// Where a dragged card would land: the column, and the card it would sit before (null means the end).
interface Drop {
  col: Column;
  before: string | null;
}

/**
 * The board itself: the header with search and filters, then the three columns and their
 * cards. `embedded` is a smaller form with its own title; `onDueDates` reports the open
 * cards' due dates to whoever passed it in.
 */
function TaskBoardCards({ embedded = false, onDueDates }: { embedded?: boolean; onDueDates?: (dates: Date[]) => void }) {
  const { tasks, setTasks, mode, offline, importable, importLocal, dismissImport, me } = useBoard();
  // Screen state, none of it saved: the search text, the label filter, which column has its
  // new-card box open, which card is being renamed, dragged or given a date, and which column
  // a phone shows.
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

  // The cards that pass the search and the label filter. Search matches the title, the
  // what-for line, the BB number or the owner.
  const q = query.trim().toLowerCase();
  const shown = useMemo(
    () => tasks.filter((t) => (!labelFilter || t.label === labelFilter) && (!q || t.title.toLowerCase().includes(q) || (noteFor(t) ?? "").toLowerCase().includes(q) || `bb-${t.num}`.includes(q) || (t.owner ?? "").toLowerCase().includes(q))),
    [tasks, q, labelFilter],
  );
  const hidden = tasks.length - shown.length;
  const next = useMemo(() => nextTask(tasks), [tasks]);
  const filtering = q !== "" || labelFilter !== null;
  const colName = (c: Column) => COLUMNS.find((x) => x.id === c)!.label;

  // Change some fields of one card.
  const update = (id: string, patch: Partial<Task>) => setTasks((all) => all.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  // Move a card to the end of another column, and announce it for screen readers.
  const setStatus = (t: Task, to: Column, keepFocus = true) => {
    if (t.column === to) return;
    setTasks((all) => placeTask(all, t.id, to, null));
    setSaid(`${t.title} moved to ${colName(to)}`);
    if (keepFocus) setFocusId(t.id);
  };
  // Add the card typed in a column's box. An empty box just closes.
  const addCard = (col: Column) => {
    const text = draft.trim();
    if (!text) {
      setAdding(null);
      return;
    }
    const num = tasks.reduce((m, t) => Math.max(m, t.num ?? 0), 0) + 1;
    const t: Task = { id: newCardId(), num, title: text, label: labelFilter ?? "Mine", column: col, due: null, owner: me ?? undefined };
    // Newest at the top of its column, as in Linear.
    setTasks((all) => placeTask([...all, t], t.id, col, all.find((x) => x.column === col)?.id ?? null));
    setSaid(`Added ${text} to ${colName(col)}`);
    setDraft("");
  };

  // The keyboard shortcuts on a focused card (listed at the top of this file).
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

  // While dragging over a card: work out whether the drop line goes above or below it.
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
  // The card was dropped on a column: put it where the drop line was.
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

  // Only labels that some card has get a filter chip. `Line` is the thin drop line.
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
        {/* What the card tints mean: Andrew's cards pale blue, Ryan's pale green, Claude's white. */}
        <ul className="tb-legend" aria-label="Card colours by owner">
          {OWNER_TINTS.map((o) => (
            <li key={o.owner}>
              <i className={`tb-legend__swatch${ownerClass(o.owner)}`} aria-hidden />
              {o.owner}
            </li>
          ))}
        </ul>
        {embedded ? (
          <a className="tb-open" href="#/app/admin/tasks">
            Open board
          </a>
        ) : null}
      </header>

      {importable > 0 ? (
        <div className="tb-import" role="region" aria-label="Bring your cards">
          <p>
            This device has {importable} {importable === 1 ? "card" : "cards"} the shared board does not have yet.
          </p>
          <button type="button" className="tb-start" onClick={() => void importLocal().then((n) => setSaid(`Brought ${n} cards to the shared board`))}>
            Bring my cards
          </button>
          <button type="button" className="tb-import__no" onClick={dismissImport}>
            No thanks
          </button>
        </div>
      ) : null}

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
                      className={`tb-card${ownerClass(t.owner)}${dragId === t.id ? " is-drag" : ""}${t.column === "done" ? " is-done" : ""}`}
                      aria-label={`BB-${t.num}, ${t.title}.${noteFor(t) ? ` ${noteFor(t)}` : ""} ${colName(t.column)}${t.pri ? `, ${priName(t.pri)} priority` : ""}${t.owner ? `, ${t.owner}` : ""}${t.due ? `, due ${dueText(t.due)}` : ""}. Press Enter to rename.`}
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
                      {/* What the work is for, one quiet line (the screen reader hears it in the card's label). */}
                      {noteFor(t) ? (
                        <p className="tb-card__note" aria-hidden>
                          {noteFor(t)}
                        </p>
                      ) : null}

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
                        {me && t.owner === me ? <span className="tb-you">You</span> : null}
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
                          <MoveToMenu columns={COLUMNS} current={t.column} title={t.title} onMove={(to) => setStatus(t, to, false)} />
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
                          <Suspense fallback={<p className="bb-loading tb-muted">Loading calendar...</p>}>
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
        <span data-testid="tb-saved">{hidden > 0 ? `${hidden} hidden by filters. ` : ""}{savedWhere(mode, offline)}</span>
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
  const { tasks, setTasks, mode, offline, me } = useBoard();
  const [tab, setTab] = useState<Column>("todo");
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState("");
  const uid = useId();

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
  // Add the typed card to the top of To do.
  const add = () => {
    const text = draft.trim();
    if (!text) return setAdding(false);
    const num = tasks.reduce((m, t) => Math.max(m, t.num ?? 0), 0) + 1;
    const t: Task = { id: newCardId(), num, title: text, label: "Mine", column: "todo", due: null, owner: me ?? undefined };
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
          <li key={t.id} className={`ts-row${ownerClass(t.owner)}${t.column === "done" ? " is-done" : ""}`}>
            <button
              type="button"
              className="tb-status"
              aria-label={`${t.title}: move to ${COLUMNS.find((c) => c.id === (t.column === "done" ? "todo" : step(t.column, 1)))!.label}`}
              onClick={() => setTasks((all) => moveTask(all, t.id, t.column === "done" ? "todo" : step(t.column, 1)))}
            >
              <StatusIcon column={t.column} />
            </button>
            <span className="tb-id ts-row__id">BB-{t.num}</span>
            <span className="ts-row__title">
              {t.title}
              {noteFor(t) ? <span className="ts-row__note">{noteFor(t)}</span> : null}
            </span>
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
        <span>{savedWhere(mode, offline)}</span>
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
  ["calendar", "Calendar"],
  ["projects", "Projects"],
] as const;
type TaskView = (typeof VIEWS)[number][0];

/** The Calendar view gets the board's own cards and moves them with the board's own placeTask. */
function CalendarView() {
  const { tasks, setTasks } = useBoard();
  return (
    <Suspense fallback={<p className="bb-loading tb-muted">Loading calendar...</p>}>
      <BoardCalendar tasks={tasks} columns={COLUMNS} onMove={(t, to) => setTasks((all) => placeTask(all, t.id, to, null))} />
    </Suspense>
  );
}

/**
 * The Tasks page: the title, the Board, Calendar and Projects tabs, and the chosen view. It
 * opens on the view saved in admin settings ("bb-admin-board-view"). With `embedded` it is
 * the bare board with no page title or tabs.
 */
export default function TaskBoard({ embedded = false, onDueDates }: { embedded?: boolean; onDueDates?: (dates: Date[]) => void }) {
  const [view, setView] = useState<TaskView>(readBoardView);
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
      {view === "board" ? <TaskBoardCards onDueDates={onDueDates} /> : view === "calendar" ? <CalendarView /> : <TaskProjects />}
    </div>
  );
}
