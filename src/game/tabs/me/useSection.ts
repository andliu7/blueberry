/**
 * Which pane of Me or Settings is open, kept in the address as ?section=<id>,
 * so Back, a reload and a copied link all open the pane the student was on.
 *
 * Picking a pane REPLACES the address, so one Back still leaves Me instead of
 * stepping through every pane. replaceState sends no hashchange event, so the
 * choice is also held in state. A link followed while the screen is already
 * open (the streak popup's ?section=progress) does send one, and moves the pane.
 */
import { useEffect, useRef, useState } from "react";
import { hashParam } from "../../app/routes";

const pathOf = (hash: string): string => hash.split("?")[0]!;

/** `ids[0]` opens when the address names no pane. The calendar's CHANGE GOAL sends ?focus=goal. */
export function useSection(ids: readonly string[]): readonly [string, (id: string) => void] {
  const read = () => {
    const asked = hashParam("focus") === "goal" ? "goals" : hashParam("section");
    return asked !== null && ids.includes(asked) ? asked : ids[0]!;
  };
  const [section, setSection] = useState(read);
  // This screen's own path. Leaving also changes the hash, and must not flash the first pane on the way out.
  const [path] = useState(() => pathOf(window.location.hash));

  // One listener for the life of the screen, reading the newest render through this ref. MeTab listens for the same
  // event and re-renders partway through it, so a listener swapped on every render would be removed before its turn.
  const latest = useRef({ read, section });
  useEffect(() => {
    latest.current = { read, section };
  });
  useEffect(() => {
    const follow = () => {
      if (pathOf(window.location.hash) !== path) return;
      const next = latest.current.read();
      if (next === latest.current.section) return;
      setSection(next);
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", follow);
    return () => window.removeEventListener("hashchange", follow);
  }, [path]);

  const pick = (id: string) => {
    setSection(id);
    const params = new URLSearchParams(window.location.hash.split("?")[1] ?? "");
    params.delete("focus");
    params.set("section", id);
    // A null state drops the place BadgeList.tsx left there: it belonged to the pane being closed.
    window.history.replaceState(null, "", `${path}?${params.toString()}`);
  };
  return [section, pick];
}
