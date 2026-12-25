/** The "Due for class" card. Draws nothing until a student has real class work (classDue.ts). */

import { dueLabel, hrefForDue, isDone, topDue, type ClassDueItem } from "./classDue";

export function ClassDueCard({ items }: { readonly items: readonly ClassDueItem[] }) {
  if (items.length === 0) return null;
  const now = new Date();
  return (
    <section className="fd-card" aria-labelledby="feed-due-title">
      <h2 id="feed-due-title" className="feed-heading">Due for class</h2>
      <ul className="fd-rows">
        {topDue(items).map((item) => (
          <li key={item.assignmentId}>
            <a href={hrefForDue(item)} className="fd-due press" data-done={isDone(item) ? "true" : "false"}>
              <span className="fd-due-main">
                <span className="fd-due-title">{item.title}</span>
                <span className="fd-quiet">{item.className}</span>
              </span>
              <span className="fd-due-when">{dueLabel(item, now)}</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
