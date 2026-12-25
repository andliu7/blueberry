/**
 * Who is looking, and which classes they are in.
 */

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/lib/AuthContext";
import { isGuest } from "@/lib/guest";
import { rememberReturn } from "@/lib/returnTo";
import { hrefForJoin } from "../app/routes";
import { classroomsClient, devScene, type MyClass, type MyClasses, type Why } from "./client";

export type Viewer =
  | { readonly kind: "wait" | "out" | "guest" }
  | { readonly kind: "in"; readonly userId: string; readonly email: string | null };

/** Signed in, playing as a guest, or signed out. "?classes=" on a dev server picks one. */
export function useViewer(): Viewer {
  const { user, loading } = useAuth();
  const scene = devScene();
  if (scene === "guest") return { kind: "guest" };
  if (scene === "signed-out") return { kind: "out" };
  if (scene !== null) return { kind: "in", userId: "me", email: "you@school.edu" };
  if (loading) return { kind: "wait" };
  if (user !== null) return { kind: "in", userId: user.id, email: user.email ?? null };
  return { kind: isGuest() ? "guest" : "out" };
}

/** To sign-in and back to this code. AuthProvider follows the remembered address once there is a session. */
export function signInToJoin(code: string): void {
  rememberReturn(hrefForJoin(code));
  window.location.hash = "#/signin";
}

/* ----------------------------------------------- the last known classes -- */

/**
 * Your class names from last time, so the Feed draws them at once instead of
 * pushing the page down when the server answers. Tied to the account, so the
 * next person to sign in on this device never sees them.
 */
const CACHE_KEY = "blueberry.classes.v1";

function readCache(userId: string): MyClasses | null {
  try {
    const saved = JSON.parse(window.localStorage.getItem(CACHE_KEY) ?? "null") as (MyClasses & { userId?: string }) | null;
    return saved !== null && saved.userId === userId && Array.isArray(saved.classes) ? { classes: saved.classes, canCreate: saved.canCreate === true } : null;
  } catch {
    return null;
  }
}

function writeCache(userId: string, value: MyClasses): void {
  if (devScene() !== null) return;
  try {
    window.localStorage.setItem(CACHE_KEY, JSON.stringify({ userId, ...value }));
  } catch {
    /* storage blocked: the Feed waits for the server each time */
  }
}

export interface MyClassesState {
  /** Null until something is known. */
  readonly classes: readonly MyClass[] | null;
  readonly canCreate: boolean;
  /** Why the last ask failed, or null. */
  readonly why: Why | null;
  readonly reload: () => void;
}

export function useMyClasses(viewer: Viewer): MyClassesState {
  const userId = viewer.kind === "in" ? viewer.userId : null;
  const [known, setKnown] = useState<{ readonly userId: string; readonly value: MyClasses | null; readonly why: Why | null } | null>(null);
  const [turn, setTurn] = useState(0);

  // Ask the server when the account changes or reload is pressed. `live` drops
  // an answer that arrives after the student has moved on or switched account.
  useEffect(() => {
    if (userId === null) return;
    let live = true;
    void classroomsClient()
      .then((client) => client.myClasses())
      .then((result) => {
        if (!live) return;
        if (result.ok) writeCache(userId, result.value);
        setKnown({ userId, value: result.ok ? result.value : readCache(userId), why: result.ok ? null : result.why });
      });
    return () => {
      live = false;
    };
  }, [userId, turn]);

  const reload = useCallback(() => setTurn((n) => n + 1), []);
  const mine = known !== null && known.userId === userId ? known : null;
  const value = mine?.value ?? (userId === null ? null : readCache(userId));
  return { classes: value?.classes ?? null, canCreate: value?.canCreate ?? false, why: mine?.why ?? null, reload };
}
