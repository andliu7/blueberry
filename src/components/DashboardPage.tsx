import { useEffect, useRef, useState } from "react";
import {
  DashboardNav,
  DashboardTabs,
  viewFromRoute,
  viewHref,
  type DashboardView,
} from "@/components/ui/dashboard-nav";
import { Panel, paneHeading } from "@/components/Dashboard";
import { SITE_CONTAINER } from "@/components/ui/site-nav";
import { PageHeader } from "@/components/ui/page-header";
import { PaneHeader } from "@/components/ui/settings-pane";
import { useDecks } from "@/lib/useDecks";
import { cn } from "@/lib/utils";

/**
 * The dashboard, as pages.
 *
 * `#/d` is a page and each section is `#/d/<view>`. The nav is real navigation, the
 * browser's history works, and a section can be as long as it needs to be.
 *
 * Owner, 19 Nov: one surface, the way a settings panel looks. From 768px the section
 * nav is a column on the left of the same card as the pane, split from it by a
 * hairline; the pane has a title and one line, then rows. It was two cards side by
 * side, each with its own boxes inside. On a phone the nav is a row of tabs under the
 * "Me" title that scrolls sideways; it was a Menu button opening a drawer, which hid
 * where you could go behind a tap.
 */
export function DashboardPage({ route }: { route: string }) {
  const view = viewFromRoute(route);
  const { decks } = useDecks();

  const [query, setQuery] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);

  // Every section change starts at the top of the new section rather than
  // halfway down it, since the nav stays put and only the pane changes.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [view]);

  /**
   * The panel still asks for `go` and `onClose`, a modal's vocabulary. As pages
   * they become navigation and going home, so every panel keeps working without
   * being rewritten one by one.
   */
  const go = (next: DashboardView) => {
    window.location.hash = viewHref(next);
  };
  const leave = () => {
    window.location.hash = "#/home";
  };

  const heading = paneHeading(view);

  return (
    // Bottom room on a phone (19 Nov): the "Start somewhere" rows were reported under the
    // fixed bar. The footer is in flow on a phone now with the bar's spacer after it, so
    // the end of the page always clears the bar; this is room for the safe area on top.
    <main className="relative pb-[calc(2rem+env(safe-area-inset-bottom))] text-[var(--bb-deep)] md:pb-16">
      <div className={cn(SITE_CONTAINER, "relative")}>
        <PageHeader title="Me" className="pb-3 md:pb-8" />

        <DashboardTabs activeView={view} className="mb-4 md:hidden" />

        {/* One surface. `md:flex` puts the nav beside the pane; the aside stretches
            to the pane's height and its inside sticks under the header, so Sign in
            stays at the foot of the window while a long pane scrolls. */}
        <div className="rounded-3xl border-2 border-[var(--site-hairline)] bg-[var(--bb-sheet)] md:flex md:min-h-[34rem]">
          <aside className="hidden w-60 shrink-0 border-r border-[var(--site-hairline)] md:block">
            <div className="sticky top-[77px] h-[min(34rem,100%)]">
              <DashboardNav activeView={view} />
            </div>
          </aside>

          <div className="min-w-0 flex-1 px-4 py-6 sm:px-8 sm:py-8">
            <div className="max-w-2xl">
              <PaneHeader title={heading.title} lead={heading.lead} />
              <Panel
                view={view}
                decks={decks}
                query={query}
                onQuery={setQuery}
                searchRef={searchRef}
                go={go}
                onClose={leave}
              />
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}

export default DashboardPage;
