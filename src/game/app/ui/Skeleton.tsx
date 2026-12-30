/**
 * Loading states. A blank rectangle is never a loading state, per CLAUDE.md, so
 * every lazy tab and every slow panel renders one of these instead.
 *
 * PAGE-SHAPED, owner 1 Dec 2026: "make the skeleton loading page actually match
 * where the text boxes are on the page that's loading." So each variant below
 * is drawn from the real page's own containers (its max-width, padding, gaps,
 * line heights and card radii), and the swap to the real page should move
 * nothing. The layout rules live in skeleton.css, which ships with this file in
 * the entry chunk; the real pages' CSS arrives WITH their lazy chunk, so it
 * cannot be borrowed here. When a page's layout changes, change its variant.
 *
 * THE PAGE SLIDES IN (owner, 29 Dec 2026, from Wonder's launch video): each box
 * slides down into its place, bottom edge first, fast and then slow, and a blue
 * light runs clockwise around it until the real page arrives the same way
 * (reveal.ts). It runs top to bottom. Under reduced motion everything is simply there. Every block is aria-hidden; the one thing a screen
 * reader hears is "Loading <label>" from the status region.
 */

import { useLayoutEffect, useRef, type CSSProperties, type ReactNode } from "react";
import type { Route } from "../routes";
import { revealPage } from "./reveal";
import "./skeleton.css";

/** Which page a skeleton stands in for. NOTES: reports/skeletons-dec01/NOTES.md. */
export type SkeletonVariant =
  | "page"
  | "path"
  | "path-shop"
  | "shop"
  | "lesson"
  | "quiz"
  | "feed"
  | "me"
  | "glossary"
  | "spectra"
  | "periodic"
  | "admin"
  | "wheel"
  | "cards"
  | "sandbox";

/* ------------------------------------------------------------------ parts */

/** A shimmer block of a given size. */
function Bone({ className = "", style }: { readonly className?: string; readonly style?: CSSProperties }) {
  return <span aria-hidden className={`skeleton sk-block ${className}`} style={style} />;
}

/**
 * One line of text: a box the line's real height, with a cap-height bar in it.
 * `fs` and `lh` are the real text's font size and line height in px.
 */
function Line({ fs, lh, w, className = "" }: { readonly fs: number; readonly lh: number; readonly w: string; readonly className?: string }) {
  return (
    <span aria-hidden className={`sk-line ${className}`} style={{ "--sk-fs": `${fs}px`, "--sk-lh": `${lh}px`, width: w } as CSSProperties}>
      <span className="skeleton" />
    </span>
  );
}

/* ------------------------------------------------------------------ the Path */

/** The wind of the first stops on the map, as measured at 390 (pathway.css .path-row). */
const PATH_WIND = [1.7, -0.85, -1.7, 0.85, 1.7, -0.85];

/** The phone-only side rail of the Path screen (pathSideTabs.css .psec__rail). */
function PathRail({ row = false }: { readonly row?: boolean }) {
  return (
    <div className={`sk-path__rail${row ? " sk-path__rail--row" : ""}`}>
      <Bone className="sk-path__tab" />
      <Bone className="sk-path__tab" />
      <Bone className="sk-path__tab" />
    </div>
  );
}

/** Measured at 390 and 1280, 29 Dec: the unit card, the section's name and its flashcards key, then the stops. */
function PathSkeleton() {
  return (
    <div className="sk-path sk-path--road">
      <div className="mx-auto w-full max-w-2xl p-4 pb-16 md:p-6 md:pb-6">
        <div className="sk-path__bar">
          <Bone className="sk-path__card" />
          <Bone className="sk-path__track" />
        </div>
        <div className="sk-path__section">
          <div className="sk-path__divider">
            <Line fs={20} lh={26} w="11rem" />
            <Bone className="sk-path__cards" />
          </div>
          {PATH_WIND.map((wind, index) => (
            <div key={index} className="sk-path__row">
              <Bone className="sk-path__node" style={{ "--wind": wind } as CSSProperties} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ the shop */

/** One shelf: a ribbon, its sub line, and a band of tiles (shop.css). */
function ShopShelf({ tiles, cols }: { readonly tiles: number; readonly cols: 2 | 3 }) {
  return (
    <div>
      <div className="sk-shop__ribbon-wrap">
        <Bone className="sk-shop__ribbon" />
        <Line fs={15} lh={23} w="min(80%, 22rem)" />
      </div>
      <div className={`sk-shop__shelf sk-shop__shelf--${cols}`}>
        {Array.from({ length: tiles }, (_, index) => (
          /* .shop-tile: rarity chip, a two-line name, the framed art, the price key. */
          <div key={index} className="sk-shop__tile sk-panel">
            <Bone className="sk-shop__rarity" />
            <div className="flex flex-col items-center">
              <Line fs={16} lh={18.4} w="80%" />
              <Line fs={16} lh={18.4} w="45%" />
            </div>
            <Bone className="sk-shop__art" />
            <Bone className="sk-shop__price" />
          </div>
        ))}
      </div>
    </div>
  );
}

function ShopMain() {
  return (
    <div className="sk-shop__main">
      <ShopShelf tiles={3} cols={3} />
      <ShopShelf tiles={3} cols={3} />
      <ShopShelf tiles={2} cols={2} />
    </div>
  );
}

/** The shop as a section of the Path screen (#/app/shop): the rail lies in a row above it on a phone. */
function PathShopSkeleton() {
  return (
    <div className="sk-path sk-path--shop">
      <PathRail row />
      <ShopMain />
    </div>
  );
}

/** The shop on its own, with its own close / title / balance header. */
function ShopSkeleton() {
  return (
    <div className="min-h-dvh bg-bb-background">
      <div className="sk-shop__header">
        <Bone className="h-11 w-11 rounded-[0.875rem]" />
        <Line fs={22} lh={28} w="5rem" className="mx-auto" />
        <Bone className="h-7 w-24 rounded-full" />
      </div>
      <ShopMain />
    </div>
  );
}

/* ------------------------------------------------------------------ a lesson */

/** BeatRunner's LessonHeader: the quiet 44px exit, then the parts bar (16px track over its part names). */
function LessonHeaderBones() {
  return (
    <div className="mx-auto flex w-full max-w-xl shrink-0 items-center gap-3 px-4 pt-3 pb-1 md:px-6">
      <Bone className="h-11 w-11 rounded-[0.875rem]" />
      <div className="flex min-w-0 flex-1 flex-col gap-[5px]">
        <Bone className="h-4 w-full rounded-full" />
        <div className="flex justify-between">
          {["2.7rem", "3.1rem", "3.4rem", "2.6rem"].map((w, index) => (
            <Line key={index} fs={12} lh={13} w={w} />
          ))}
        </div>
      </div>
    </div>
  );
}

/** The action bar every lesson screen ends on: a top rule and one full-width key (86px tall). */
function LessonFootBones() {
  return (
    <div className="shrink-0 border-t-2 border-bb-border bg-bb-card px-4 pt-3 pb-5 md:px-6">
      <Bone className="mx-auto h-[3.25rem] w-full max-w-[33rem] rounded-2xl" />
    </div>
  );
}

/**
 * A lesson opens on its first Learn card (lesson preview, measured 2 Dec at
 * 1280): the header, "Learn, card 1 of 5", the takeaway card, the figure card,
 * and Next in the action bar.
 */
function LessonSkeleton() {
  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <LessonHeaderBones />
      <div className="mx-auto flex min-h-0 w-full max-w-xl flex-1 flex-col px-4 pt-2 md:px-6">
        <Line fs={13.6} lh={20.4} w="9rem" />
        <div className="mt-4 flex flex-col gap-3">
          {/* The takeaway: 103px where it fits two lines, 127px where a phone wraps it to three. */}
          <div className="flex h-[127px] flex-col gap-1 rounded-2xl border-2 border-bb-border bg-bb-card px-4 py-3.5 md:h-[103px]">
            <Line fs={13} lh={18} w="8rem" />
            <Line fs={18} lh={24} w="95%" />
            <Line fs={18} lh={24} w="90%" className="md:hidden" />
            <Line fs={18} lh={24} w="45%" />
          </div>
          <Bone className="mx-auto h-[108px] w-[230px] rounded-2xl" />
        </div>
      </div>
      <LessonFootBones />
    </div>
  );
}

/** A review checkpoint or test-out opens on a question: the MCQ sheet (beats/mcq/McqBeatView.tsx). */
function QuizSkeleton() {
  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <LessonHeaderBones />
      <div className="mx-auto flex min-h-0 w-full max-w-xl flex-1 flex-col">
        <div className="flex min-h-0 flex-1 flex-col gap-3 px-4 pb-3 md:px-6">
          {/* The stem: bb-h2, 20px on a 25px line, usually two lines. */}
          <div>
            <Line fs={20} lh={25} w="92%" />
            <Line fs={20} lh={25} w="58%" />
          </div>
          <Bone className="h-44 w-full rounded-2xl" />
          <div className="flex flex-1 flex-col gap-2">
            {[0, 1, 2, 3].map((index) => (
              <Bone key={index} className="max-h-36 min-h-14 w-full flex-1 rounded-2xl" />
            ))}
          </div>
        </div>
      </div>
      <LessonFootBones />
    </div>
  );
}

/* ------------------------------------------------------------------ the Feed */

/** The day's three quests: a heading, then a row each. Beside the column from 1024, under it before that. */
function FeedQuests() {
  return (
    <div className="flex flex-col">
      <Line fs={22} lh={25} w="7.8rem" className="mb-4" />
      <div className="flex flex-col gap-3">
        {[0, 1, 2].map((index) => (
          <Bone key={index} className="h-[86px] w-full rounded-[18px]" />
        ))}
      </div>
    </div>
  );
}

/** feed/FeedTab.tsx in social.css's grid. Measured at 390 and 1280, 29 Dec. */
function FeedSkeleton() {
  return (
    <div className="sk-feed">
      <div className="sk-feed__main">
        {/* The phone-only "Feed" title (md:sr-only on the real page). */}
        <div className="-mb-1 md:hidden">
          <Line fs={28} lh={42} w="5rem" />
        </div>
        {/* The first card: Bloom, a heading, two lines, the full-width key. */}
        <div className="sk-feed__welcome sk-panel">
          <Bone className="h-14 w-14 rounded-full" />
          <Line fs={24} lh={30} w="13rem" className="mt-6" />
          <Line fs={16} lh={24} w="70%" />
          <Line fs={16} lh={24} w="6rem" />
          <Bone className="mt-auto h-[52px] w-full rounded-2xl" />
        </div>
        <Bone className="h-[61px] w-full rounded-[22px]" />
        <div className="h-[111px] px-1 md:h-[88px]">
          <Line fs={14} lh={21} w="4.5rem" />
          <Line fs={16} lh={23} w="85%" />
          <div className="md:hidden">
            <Line fs={16} lh={23} w="20%" />
          </div>
          <Line fs={15} lh={44} w="7rem" />
        </div>
        <div className="lg:hidden">
          <FeedQuests />
        </div>
      </div>
      <div className="sk-feed__rail">
        <FeedQuests />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ Cards and the Sandbox */

/** tabs/cards/CardsTab.tsx: today's review with its week, then the shelves. Measured at 390 and 1280, 29 Dec. */
function CardsSkeleton() {
  return (
    <div className="sk-shelf">
      <div className="sk-shelf__hero sk-panel">
        <div className="flex h-[88px] justify-between gap-4 md:h-[72px]">
          <div className="flex flex-1 flex-col">
            <Line fs={14} lh={20} w="7rem" />
            <Line fs={16} lh={23} w="95%" />
            <Line fs={16} lh={23} w="60%" />
          </div>
          <Bone className="h-16 w-16 rounded-full" />
        </div>
        <div className="mt-3.5 flex h-[91px] items-end gap-2">
          {[0, 1, 2, 3, 4, 5, 6].map((index) => (
            <Bone key={index} className="h-10 min-w-0 flex-1 rounded-lg" />
          ))}
        </div>
      </div>
      <div className="mt-6 flex h-[47px] items-center justify-between">
        <Line fs={20} lh={25} w="6.2rem" />
        <Bone className="h-[47px] w-[8.6rem] rounded-2xl" />
      </div>
      <Bone className="mt-2.5 h-[86px] w-full rounded-[18px]" />
      <Bone className="mt-2.5 h-[86px] w-full rounded-[18px]" />
      <Line fs={20} lh={25} w="9rem" className="mt-6" />
      <Line fs={15} lh={20} w="17rem" className="mt-2.5" />
      <Bone className="mt-2.5 h-[95px] w-full rounded-[18px] md:h-[78px]" />
      <Line fs={20} lh={25} w="14rem" className="mt-6" />
    </div>
  );
}

/** sandbox/SandboxPage.tsx: the modes, the name bar, the two views of the molecule, the tools. Measured 29 Dec. */
function SandboxSkeleton() {
  return (
    <div className="sk-sbx">
      <div className="sk-sbx__head">
        <div className="flex items-center gap-2.5">
          <Bone className="h-10 w-10 rounded-xl" />
          <Line fs={24} lh={36} w="6.5rem" />
        </div>
        <Bone className="sk-sbx__modes" />
      </div>
      <div className="sk-sbx__bar sk-panel">
        <Bone className="h-11 w-full rounded-xl" />
        <div className="mt-3 flex gap-1.5 overflow-hidden">
          {[107, 107, 190, 76, 131, 135].map((px, index) => (
            <Bone key={index} className="h-[37px] rounded-full" style={{ width: px }} />
          ))}
        </div>
      </div>
      <Bone className="sk-sbx__switch" />
      <div className="sk-sbx__stage">
        <Bone className="sk-sbx__flat" />
        <Bone className="sk-sbx__solid" />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ Me */

/** tabs/me/SectionPanes.tsx: a tab strip (a row on a phone, a column inside one card when wide) and the pane. */
function MeSkeleton() {
  return (
    <div className="sk-me">
      <div className="sk-me__host">
        <div className="sk-me__panel">
          <div className="sk-me__nav">
            {[6, 5.5, 7.5, 4.5].map((rem, index) => (
              <div key={index} className="sk-me__item">
                <Bone className="h-5 w-5 rounded-md" />
                <Line fs={15} lh={20} w={`${rem}rem`} />
              </div>
            ))}
          </div>
          <div className="sk-me__pane sk-panel">
            {/* The identity band (10.5rem, full bleed), then the name row (47px) and the joined line. Measured 2 Dec. */}
            <div className="flex flex-col">
              <Bone className="sk-me__hero" />
              <div className="mt-3.5 flex h-[47px] items-center justify-between gap-2">
                <Line fs={28} lh={34} w="11rem" />
                <Bone className="h-11 w-11 rounded-xl" />
              </div>
              <Line fs={14} lh={21} w="18rem" className="mt-1" />
            </div>
            {/* Saved chests: heading, the chest and its line, two keys. */}
            <div className="sk-me__slot">
              <Line fs={20} lh={24} w="5rem" />
              <div className="mt-3 flex h-[62px] items-center gap-3.5">
                <Bone className="h-[62px] w-[72px] rounded-xl" />
                <Line fs={16} lh={24} w="7.5rem" />
              </div>
              {/* Stacked on a phone, side by side once the pane is wide. */}
              <div className="mt-3.5 grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-2">
                <Bone className="h-12 w-full rounded-2xl" />
                <Bone className="h-12 w-full rounded-2xl" />
              </div>
            </div>
            <div className="sk-me__slot flex flex-col gap-3">
              <Line fs={20} lh={24} w="7rem" />
              <div className="sk-me__stats">
                {[0, 1, 2, 3].map((index) => (
                  <Bone key={index} className="h-16 w-full rounded-2xl sm:h-[4.5rem]" />
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ Glossary */

/** glossary/GlossaryPage.tsx: a sticky bar, search, chips, the family picker, then entry cards. */
function GlossarySkeleton() {
  return (
    <div className="min-h-dvh bg-bb-background">
      {/* The bar that stays put: back, search, sort. */}
      <div className="border-b-2 border-bb-border">
        <div className="mx-auto flex h-[60px] max-w-[44rem] items-center gap-2 px-2">
          <Bone className="h-11 w-11 rounded-full" />
          <Bone className="h-12 min-w-0 flex-1 rounded-[0.875rem]" />
          <Bone className="h-12 w-[50px] rounded-[0.875rem] sm:w-[87px]" />
        </div>
      </div>
      <div className="mx-auto max-w-[44rem] px-4 pt-4 pb-16">
        <div className="flex h-11 items-center justify-between">
          <Line fs={28} lh={42} w="7.2rem" />
          <Line fs={15} lh={44} w="6rem" />
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {[53, 137, 112, 82, 133].map((px, index) => (
            <Bone key={index} className="h-11 rounded-full" style={{ width: px }} />
          ))}
        </div>
        <Line fs={14} lh={21} w="5rem" className="mt-4" />
        {/* The first section's heading, then its entry cards: a small drawing centred in the art column, a title, two lines. */}
        <Line fs={22} lh={33} w="8.5rem" className="mt-6 mb-2.5" />
        {[0, 1, 2, 3].map((index) => (
          <div key={index} className="sk-gl__card sk-panel">
            <div className="sk-gl__art">
              <Bone className="h-14 w-14 rounded-xl" />
            </div>
            <div className="flex min-w-0 flex-col">
              <Line fs={18} lh={27} w="40%" />
              <Line fs={16} lh={24} w="55%" />
              <Line fs={16} lh={24} w="95%" />
              {/* The narrow text column of a phone wraps the description once more. */}
              <div className="sm:hidden">
                <Line fs={16} lh={24} w="70%" />
                <Line fs={16} lh={24} w="40%" />
              </div>
              <Line fs={14} lh={20} w="80%" />
              <Line fs={14} lh={20} w="45%" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ Spectra and the periodic table */

/** tabs/spectra/SpectraTab.tsx: title and sub over a toolbar, then the range chart. */
function SpectraSkeleton() {
  return (
    <div className="sk-sp">
      {/* .rc-top: title and sub on the left, the IR / NMR switch and the compound key on the right. */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-0.5">
          <Line fs={20} lh={24} w="21rem" />
          <Line fs={14} lh={19} w="18rem" />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Bone className="h-[57px] w-[196px] rounded-xl" />
          <Bone className="h-11 w-[183px] rounded-xl" />
        </div>
      </div>
      {/* .rc-layout: the range chart, and beside it from 60rem the 23rem side panel. */}
      <div className="sk-sp__layout">
        <Bone className="sk-sp__graph" />
        <div className="sk-sp__side">
          <Bone className="sk-sp__panel" />
        </div>
      </div>
    </div>
  );
}

/** tabs/periodic/PeriodicTab.tsx: a toolbar, the 18-column table, and the element card under it. */
function PeriodicSkeleton() {
  return (
    <div className="flex flex-col gap-3 p-4">
      {/* .pt-toolbar: the colouring switch, then Filters, zoom out, zoom in, Fit. */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Bone className="h-[57px] w-[277px] rounded-xl" />
        <div className="flex gap-1.5">
          <Bone className="h-11 w-24 rounded-xl" />
          <Bone className="h-11 w-11 rounded-xl" />
          <Bone className="h-11 w-11 rounded-xl" />
          <Bone className="h-11 w-[53px] rounded-xl" />
        </div>
      </div>
      {/* .pt-slot: the legend strip. */}
      <Bone className="sk-pt__legend" />
      {/* .pt-viewport: the table, with the picked element's card in the gap over the transition metals. */}
      <div className="sk-pt__viewport sk-panel">
        <div className="sk-pt__table" aria-hidden>
          {PERIODIC_CELLS.map(([column, row]) => (
            <span key={`${column}-${row}`} className="skeleton sk-pt__cell" style={{ gridColumn: column, gridRow: row }} />
          ))}
          <span className="skeleton sk-pt__picked" />
        </div>
      </div>
      <div className="flex flex-col">
        <Line fs={14} lh={20} w="16rem" />
        <div className="md:hidden">
          <Line fs={14} lh={19} w="10rem" />
        </div>
      </div>
      <Bone className="sk-pt__detail" />
    </div>
  );
}

/** Where the tiles sit: [column, row] on the 18 by 7 grid (57-71 and 89-103 hold column 3), plus the f-block rows. */
const PERIODIC_CELLS: readonly (readonly [number, number])[] = (() => {
  const cells: [number, number][] = [
    [1, 1],
    [18, 1],
  ];
  for (const row of [2, 3]) for (const column of [1, 2, 13, 14, 15, 16, 17, 18]) cells.push([column, row]);
  for (const row of [4, 5, 6, 7]) for (let column = 1; column <= 18; column += 1) cells.push([column, row]);
  for (const row of [9, 10]) for (let column = 4; column <= 18; column += 1) cells.push([column, row]);
  return cells;
})();

/* ------------------------------------------------------------------ the staff pages */

/**
 * The staff home (#/app/admin lands on admin/home, adminHome.css): a menu (a
 * sideways strip on a phone, a 232px column from 900px), the greeting, then the
 * task board and the figures note side by side from 1100px. Measured 2 Dec at 1280.
 */
function AdminSkeleton() {
  return (
    <div className="sk-ah">
      <div className="sk-ah__nav">
        <div className="sk-ah__brand">
          <Bone className="h-9 w-9 rounded-lg" />
          <Line fs={14} lh={21} w="7rem" />
        </div>
        <Line fs={12} lh={18} w="4.5rem" className="sk-ah__label" />
        {[5.5, 6.5, 5.5, 5.5, 4].map((rem, index) => (
          <div key={index} className="sk-ah__item">
            <Bone className="sk-ah__icon h-5 w-5 rounded-md" />
            <Line fs={14} lh={21} w={`${rem}rem`} />
          </div>
        ))}
      </div>
      <div className="sk-ah__main">
        <div className="flex flex-wrap items-center justify-between gap-2 md:gap-3">
          <div className="flex flex-col">
            <Line fs={28} lh={32} w="12rem" />
            <Line fs={14} lh={21} w="min(25rem, 80vw)" />
            {/* The sub line wraps on a phone, and the New task key drops under it at 44px. */}
            <Line fs={14} lh={21} w="40%" className="md:hidden" />
          </div>
          <Bone className="h-11 w-[111px] rounded-lg md:h-[34px]" />
        </div>
        <div className="sk-ah__desk">
          <div className="sk-ah__card sk-ah__tasks">
            <Line fs={20} lh={28} w="4rem" />
            <Bone className="h-12 w-full rounded-lg" />
            <Line fs={14} lh={30} w="12rem" className="mt-2" />
            {/* Five task rows, 48px each, as the board draws them. */}
            <div className="flex flex-col">
              {[0, 1, 2, 3, 4].map((index) => (
                <Line key={index} fs={14} lh={48} w={`${62 + ((index * 17) % 30)}%`} />
              ))}
            </div>
          </div>
          <div className="sk-ah__card sk-ah__note">
            <Bone className="h-8 w-8 rounded-lg" />
            <Line fs={16} lh={22} w="75%" />
            <Line fs={14} lh={21} w="95%" />
            <Line fs={14} lh={21} w="85%" />
            <Bone className="h-[34px] w-40 rounded-lg" />
          </div>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ the reaction wheel */

/**
 * cards/wheel/WheelScreen.tsx (wheel.css): the back key and two-line header, the
 * two pill switches, the wheel (a square as wide as the column on a phone, as tall
 * as the window allows from 560px), then the hint and the family chips (beside the
 * wheel in a 340px column from 1000px). Shown while the screen's chunk and then its
 * group's data load, so both swaps move nothing.
 */
function WheelSkeleton() {
  return (
    <div className="sk-wheel">
      <div className="sk-wheel__head">
        <Bone className="h-11 w-11 rounded-xl" />
        <div className="flex flex-col">
          <Line fs={13.6} lh={20.4} w="7rem" />
          <Line fs={24} lh={27.6} w="14rem" />
        </div>
      </div>
      <div className="sk-wheel__controls">
        <Bone className="sk-wheel__switch" style={{ width: "13.5rem" }} />
        <Bone className="sk-wheel__switch" style={{ width: "13rem" }} />
      </div>
      <div className="sk-wheel__layout">
        <div className="sk-wheel__stage">
          <Bone className="sk-wheel__disc" />
        </div>
        <div className="sk-wheel__side">
          {/* The hint: one line, two in the 340px column (its desktop wording is longer). */}
          <div className="flex flex-col">
            <Line fs={16} lh={24} w="16rem" />
            <Line fs={16} lh={24} w="9rem" className="sk-wheel__wrap" />
          </div>
          <div className="sk-wheel__legend">
            {[8.5, 9, 9.5, 7.5, 9.5, 7].map((rem, index) => (
              <Bone key={index} className="sk-wheel__chip" style={{ width: `${rem}rem` }} />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ the fallback */

/** Anything else: a title, a card and a line, in the shape of most single-column pages. */
function PageSkeleton() {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 p-4 md:p-6">
      <Line fs={24} lh={29} w="50%" />
      <Bone className="h-40 w-full rounded-2xl" />
      <Line fs={16} lh={24} w="66%" />
    </div>
  );
}

const VARIANTS: Record<SkeletonVariant, () => ReactNode> = {
  page: PageSkeleton,
  path: PathSkeleton,
  "path-shop": PathShopSkeleton,
  shop: ShopSkeleton,
  lesson: LessonSkeleton,
  quiz: QuizSkeleton,
  feed: FeedSkeleton,
  cards: CardsSkeleton,
  sandbox: SandboxSkeleton,
  me: MeSkeleton,
  glossary: GlossarySkeleton,
  spectra: SpectraSkeleton,
  periodic: PeriodicSkeleton,
  admin: AdminSkeleton,
  wheel: WheelSkeleton,
};

/**
 * The variant for a route the Shell draws, so its one Suspense fallback can
 * stand in for whichever tab is loading. Pages being rebuilt (Cards, Focus,
 * the sandbox) get the plain page until their layouts settle.
 */
export function skeletonVariantFor(route: Route): SkeletonVariant {
  if (route.kind === "lesson") return "lesson";
  if (route.kind === "glossary") return "glossary";
  if (route.kind === "admin") return "admin";
  if (route.kind === "shop") return "shop";
  if (route.kind === "sandbox") return "sandbox";
  if (route.kind !== "tab") return "page";
  switch (route.tab) {
    case "pathway":
      return route.rest[0] === "shop" ? "path-shop" : route.rest.length === 0 ? "path" : "page";
    case "feed":
      return "feed";
    case "me":
      return "me";
    case "spectra":
      return "spectra";
    case "periodic":
      return "periodic";
    case "cards":
      // A reaction type's wheel is #/app/cards/wheel/<group>[/<id>]; the picker is still the plain page.
      if (route.rest.length === 0) return "cards";
      return route.rest[0] === "wheel" && route.rest[1] !== undefined ? "wheel" : "page";
    default:
      return "page";
  }
}

/** The time between the first box at the top of the screen and the last one at the bottom. */
const DRAW_SPREAD_MS = 420;

/** Give each block its turn, from where it sits on the screen, and its move, from its size. */
function useDrawOrder() {
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (root.current === null) return;
    const blocks = [...root.current.querySelectorAll<HTMLElement>(".skeleton, .sk-panel")];
    // Every read comes before every write, so the browser lays the page out once.
    const boxes = blocks.map((block) => block.getBoundingClientRect());
    const high = Math.max(1, window.innerHeight);
    blocks.forEach((block, at) => {
      const { top, left, width, height } = boxes[at]!;
      const turn = Math.min(1, Math.max(0, top / high)) * DRAW_SPREAD_MS + Math.min(1, Math.max(0, left / Math.max(1, window.innerWidth))) * 90;
      block.style.setProperty("--sk-at", `${Math.round(turn)}ms`);
      block.dataset.draw = height >= 40 && width >= 120 ? "box" : Math.abs(width - height) < 12 ? "dot" : "bar";
    });
    const place = root.current.parentElement;
    // Runs as these boxes leave. The real page is in by the end of this task, before the browser paints it. When
    // another loading screen took over, there is no page to show yet.
    return () =>
      queueMicrotask(() => {
        if (place !== null && place.querySelector("[data-skeleton]") === null) revealPage(place);
      });
  }, []);
  return root;
}

export function TabSkeleton({ label, variant = "page" }: { readonly label: string; readonly variant?: SkeletonVariant }) {
  const Body = VARIANTS[variant];
  const root = useDrawOrder();
  return (
    <div ref={root} className="sk" role="status" aria-live="polite" aria-busy="true" data-skeleton={variant}>
      <span className="sr-only">Loading {label}</span>
      <Body />
    </div>
  );
}

/**
 * One piece of a page on its way: a guide, the next question, a drawing. The words are for reading, so light slides
 * through them, and the boxes under them move like a page's do.
 */
export function PieceWait({ children }: { readonly children: string }) {
  const root = useDrawOrder();
  return (
    <div ref={root} className="sk sk-piece" data-skeleton="piece">
      <p role="status" className="bb-loading">
        {children}
      </p>
      <Line fs={16} lh={24} w="88%" />
      <Line fs={16} lh={24} w="64%" />
      <Bone className="sk-piece__box" />
    </div>
  );
}
