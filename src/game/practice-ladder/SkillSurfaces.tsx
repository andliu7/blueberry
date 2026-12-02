/**
 * Where the practice ladder shows up on surfaces that already exist (DESIGN H3):
 * the Cards hero's revisit line and the Path node sheet's mark. Small, so the
 * hosting screens change by one line each. Calm by rule (ECONOMY.md
 * presentation): no red, no decay drawn as loss.
 */
import { hrefForRevisit } from "../app/routes";
import { pressClassName } from "../app/ui/Press";
import { plural } from "@/lib/helpers";
import { backInWords, skillMark, REVISIT_ITEMS } from "./revisit";
import { memoriesNow, useDueSkills, useSkillEvents } from "./skillJournal";
import "./ladder.css";

/** The Cards hero's line under Today's review. Nothing when no skill is due. */
export function RevisitHeroRow({ primary }: { readonly primary: boolean }) {
  const due = useDueSkills();
  if (due.length === 0) return null;
  return (
    <div className="ladder-hero" data-testid="revisit-hero">
      <p className="ladder-hero__text">
        {`${plural(due.length, "skill", "skills")} to revisit`}
        <span className="ladder-hero__sub">{`${REVISIT_ITEMS} questions each`}</span>
      </p>
      <a className={primary ? "ct-btn" : "ct-btn ct-btn--small ct-btn--outline"} href={hrefForRevisit()}>
        Revisit
      </a>
    </div>
  );
}

/** The node sheet's mark: "Got it" with when it comes back, or "Revisit due" with a one-tap start. */
export function SkillMarkRow({ node }: { readonly node: string }) {
  // Subscribed so the mark updates the moment a run journals a got it.
  useSkillEvents();
  const now = Date.now();
  const memory = memoriesNow().get(node);
  const mark = skillMark(memory, now);
  if (mark === "none" || memory === undefined) return null;
  if (mark === "due") {
    return (
      <div className="ladder-sheet-row" data-skill-mark="due">
        <span className="ladder-sheet-row__due">Revisit due</span>
        <a className={pressClassName({ variant: "secondary", size: "sm", block: false })} href={hrefForRevisit(node)}>
          Revisit
        </a>
      </div>
    );
  }
  const back = backInWords(memory, now);
  return (
    <div className="ladder-sheet-row" data-skill-mark="gotIt">
      <span className="ladder-gotit">
        <span className="ladder-gotit__mark" aria-hidden="true">
          <svg viewBox="0 0 20 20" width="16" height="16">
            <path d="M5.5 10.5l3 3 6-6.5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
        Got it
      </span>
      {back === null ? null : <span className="revisit-skill">{`Revisit ${back}`}</span>}
    </div>
  );
}
