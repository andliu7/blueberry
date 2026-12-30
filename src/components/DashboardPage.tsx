import { useEffect, useRef, useState } from "react";
import {
  DashboardNav,
  viewFromRoute,
  viewHref,
  type DashboardView,
} from "@/components/ui/dashboard-nav";
import { Panel, paneHeading } from "@/components/Dashboard";
import { SITE_CONTAINER } from "@/components/ui/site-nav";
import { PageHeader } from "@/components/ui/page-header";
import { PaneHeader } from "@/components/ui/settings-pane";
import { useDecks } from "@/lib/useDecks";
import "@/game/theme.css";
import "@/game/tabs/me/me.css";
import "@/game/app/ui/press.css";
import "./me-site.css";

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
 *
 * Owner, 29 Dec 2026: "keep the profile page and everything consistent with the app."
 * The card, the tabs and the rows are the game's Me tab and Settings, from the same files.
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
    <main className="me-site relative pb-[calc(2rem+env(safe-area-inset-bottom))] md:pb-16">
      <div className={SITE_CONTAINER}>
        <PageHeader title="Me" className="pb-3 md:pb-6" />
        <div className="me me--panes">
          <div className="me-panes-host">
            <div className="me-panel">
              <DashboardNav activeView={view} />
              <div className="me-pane">
                <div className={view === "subscriptions" ? undefined : "me-site__narrow"}>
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
        </div>
      </div>
    </main>
  );
}

export default DashboardPage;
