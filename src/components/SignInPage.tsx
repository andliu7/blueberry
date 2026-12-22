"use client";

import { useEffect, useState } from "react";
import { ArrowLeft, CalendarDays, CircleCheck, PencilLine, Sparkles, Users } from "lucide-react";
import { BlueberryMark } from "@/components/ui/blueberry-mark";
import { GlassAuthCard } from "@/components/ui/glass-auth-card";
import { HoldToConfirm } from "@/components/ui/hold-to-confirm";
import { StaffSignInNotice } from "@/components/ui/staff-signin-notice";
import { useSession } from "@/lib/useSession";
import { supabaseConfigured } from "@/lib/supabase";
import { consumeReturn, peekReturn } from "@/lib/returnTo";
import { chooseGuest } from "@/lib/guest";
import { clearSwitchTarget, peekSwitchTarget } from "@/lib/knownAccounts";

/**
 * One sign-in page, two modes.
 *
 * It used to be three (sign in, sign up, and a separate staff route with its
 * own narrower card) because two auth systems disagreed about who could write,
 * so staff genuinely had to come in through a different door. One provider
 * removed the reason: everyone signs in the same way and the role is read from
 * `profiles`. `#/staff` still resolves here so old links keep working, but it
 * is the same screen.
 *
 * The card itself is the glass one in ui/glass-auth-card.tsx (owner, 17 Dec
 * 2026), shared with the "Still you?" check.
 *
 * Google is the large button and sits above the email fields, because
 * for almost everyone here the honest answer is that they do not need a
 * password at all. Presenting a form first and Google as an afterthought asks
 * people to invent a credential they will forget, to reach an account they
 * could have had in one click.
 */

/** What signing in is actually for. Concrete, not "unlock your experience". */
const WHAT_YOU_GET = [
  {
    Icon: CalendarDays,
    title: "The course calendar",
    body: "Exams, deadlines and labs for CHEM241 on one calendar.",
  },
  {
    Icon: Users,
    title: "Book office hours",
    body: "Pick a thirty-minute slot with a TA when they are free.",
  },
  {
    Icon: Sparkles,
    title: "Your own saved work",
    body: "Cards you make and mechanisms you have drawn, kept to your account.",
  },
  {
    Icon: PencilLine,
    title: "Editing, if you are staff",
    body: "Lesson pages, reactions and office hours. Your role on the course roster grants it.",
    staffOnly: true,
  },
] as const;

export function SignInPage({ mode = "signin" }: { mode?: "signin" | "signup" | "staff" }) {
  // `staff` is an alias for signing in, kept so existing links do not break.
  const signup = mode === "signup";
  const session = useSession();
  // Where the visitor was headed, if the #/app gate sent them here (AppGate.tsx,
  // owner 23 Oct, G1). Read once, on the first render: React pattern, a lazy
  // useState initializer.
  const [headedTo] = useState(peekReturn);
  const forGame = headedTo?.startsWith("#/app") ?? false;
  const forAdmin = headedTo?.startsWith("#/app/admin") ?? false;
  // Switch account or Add another account sent us here (AccountSwitcher): the
  // email to fill in, "" for a blank card, null for an ordinary visit. Read on
  // the first render and cleared after it (React may run the reader twice in
  // development), so a reload opens the card empty.
  const [switchTo] = useState(peekSwitchTarget);
  useEffect(clearSwitchTarget, []);

  // The page follows the visitor's theme (owner, 2026-10-07). It used to force
  // dark mode and paint a photograph, so a light-mode visitor flipped to a
  // purple-black page and back (audit SI1). It now sits on the one site ground.
  return (
    <main className="relative min-h-dvh overflow-hidden text-foreground">

      <div className="relative mx-auto flex min-h-dvh w-full max-w-5xl flex-col px-4 py-6 sm:px-6">
        <a
          href="#/home"
          className="inline-flex min-h-11 w-fit items-center gap-2 text-sm font-semibold text-muted-foreground transition hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
          Back to Blueberry
        </a>

        <div className="grid flex-1 items-center gap-8 py-6 lg:grid-cols-[1fr_440px] lg:gap-12">
          {/* ---------------------------- what it is for --------------------------- */}
          <div className="order-2 lg:order-1">
            <div className="flex items-center gap-3">
              <BlueberryMark eyes className="size-10 shrink-0" />
              <div>
                <h1 className="page-title text-3xl leading-none sm:text-4xl">Blueberry</h1>
                <p className="text-sm text-muted-foreground">Organic chemistry, University of Maryland</p>
              </div>
            </div>

            <ul className="mt-7 flex flex-col gap-4">
              {WHAT_YOU_GET.map(({ Icon, title, body, ...rest }) => (
                <li key={title} className="flex gap-3">
                  <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl bg-[var(--bb-wash)]">
                    <Icon className="size-4 text-accent-foreground" />
                  </span>
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                      {title}
                      {"staffOnly" in rest && rest.staffOnly && (
                        <span className="rounded-md bg-[var(--bb-wash)] px-1.5 py-0.5 text-[.65rem] font-semibold uppercase tracking-wide text-accent-foreground">
                          Staff
                        </span>
                      )}
                    </p>
                    <p className="mt-0.5 text-sm leading-6 text-muted-foreground">{body}</p>
                  </div>
                </li>
              ))}
            </ul>

            <p className="mt-7 text-sm leading-6 text-muted-foreground">
              {forGame
                ? "Sign in to keep your lessons, streak and XP on your account. As a guest they stay on this device."
                : "Decks and lessons are readable without an account. Signing in is for the things that belong to you."}
            </p>
          </div>

          {/* ------------------------------- the card ------------------------------ */}
          <div className="order-1 lg:order-2">
            {session && switchTo !== null ? (
              /* Switching: the sign-out is on its way, so do not flash the
                 signed-in card for the account being left. */
              <div className="rounded-3xl border-2 border-[var(--site-border)] bg-card p-5 text-sm text-muted-foreground sm:p-6" role="status">
                Signing you out…
              </div>
            ) : session ? (
              <div className="rounded-3xl border-2 border-[var(--site-border)] bg-card p-5 sm:p-6">
                <SignedIn session={session} />
              </div>
            ) : !supabaseConfigured ? (
              <div className="rounded-3xl border-2 border-[var(--site-border)] bg-card p-5 sm:p-6">
                <p className="rounded-xl bg-[var(--bb-warn-wash)] px-4 py-3 text-sm leading-5 text-[var(--bb-warn-ink)]">
                  Sign-in is not configured for this build yet.
                </p>
              </div>
            ) : (
              /* The glass card (owner, 17 Dec 2026), the same one "Still you?" uses.
                 Sign in and create an account are one card with a link between
                 them, so nothing typed is lost by trying the other. Continue as
                 guest is inside it on every visit now, not only on the way into
                 the practice app. */
              <GlassAuthCard
                key={signup ? "signup" : "signin"}
                initialMode={signup ? "signup" : "signin"}
                email={switchTo || undefined}
                onGuest={enterAsGuest}
                note={
                  forAdmin
                    ? "Staff: sign in to open the lesson viewer. Your role comes from the course roster."
                    : undefined
                }
              />
            )}

            {/* A quiet Pro suggestion for someone on their way into the app. No price
                and no feature list: prices come from Stripe, and every promise lives
                on the plans page (subscription-plans.tsx), not in this chunk. */}
            {!session && forGame && (
              <div className="mt-4 rounded-2xl border-2 border-[var(--site-border)] bg-card px-4 py-3">
                <p className="text-sm font-semibold">Blueberry Pro</p>
                <p className="mt-0.5 text-sm leading-6 text-muted-foreground">
                  Pro is there if you want more later.
                </p>
                <a
                  href="#/d/subscriptions"
                  className="mt-1 inline-flex min-h-11 items-center text-sm font-semibold text-accent-foreground transition hover:text-foreground"
                >
                  See Pro
                </a>
              </div>
            )}

            {!session && (
              <p className="mt-4 px-1 text-xs leading-5 text-muted-foreground">
                The server checks your account for staff access. Signing in with a university
                address is enough.
              </p>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}

/**
 * "Continue as guest": remember the choice on this device (guest.ts), then go
 * where the visitor was headed. The game gate lets a guest in from then on.
 * With nowhere remembered, home (owner default, 17 Dec 2026): someone on the
 * plain site sign-in page was not on their way into a lesson.
 */
export function enterAsGuest() {
  chooseGuest();
  if (!consumeReturn()) window.location.hash = "#/home";
}

/** Already signed in: say who, say what that gets you, and get out of the way. */
function SignedIn({ session }: { session: NonNullable<ReturnType<typeof useSession>> }) {
  const staff = session.role === "admin" || session.role === "owner";
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        {session.picture ? (
          <img
            src={session.picture}
            alt=""
            aria-hidden
            className="size-11 shrink-0 rounded-full object-cover"
          />
        ) : (
          <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-[var(--bb-wash)]">
            <CircleCheck className="size-5 text-accent-foreground" />
          </span>
        )}
        <div className="min-w-0">
          <p className="truncate font-semibold">{session.name ?? session.email}</p>
          <p className="truncate text-sm text-muted-foreground">{session.email}</p>
        </div>
      </div>

      <p className="rounded-xl bg-[var(--bb-wash)] px-3 py-2.5 text-sm text-muted-foreground">
        Signed in as{" "}
        <span className="font-semibold text-foreground">
          {staff ? (session.role === "owner" ? "an owner" : "course staff") : "a student"}
        </span>
        {staff && ". Editing controls appear on the lessons, calendar and tutoring pages."}
      </p>

      <StaffSignInNotice session={session} action="Importing a syllabus, the decks and Ask Blueberry" />

      <div className="flex flex-col gap-2">
        <a
          href="#/home"
          className="flex min-h-11 items-center justify-center rounded-xl gradient-button px-4 text-sm font-semibold text-white transition hover:brightness-110"
        >
          Go to Blueberry
        </a>
        {staff && (
          <a
            href="#/lessons"
            className="flex min-h-11 items-center justify-center rounded-xl border-2 border-[var(--site-border)] px-4 text-sm font-semibold text-foreground transition hover:bg-[var(--bb-wash)]"
          >
            Open the lessons editor
          </a>
        )}
        <HoldToConfirm
          onConfirm={session.signOut}
          className="flex min-h-11 cursor-pointer items-center justify-center rounded-xl text-sm text-muted-foreground transition hover:text-foreground"
        >
          Hold to sign out
        </HoldToConfirm>
      </div>
    </div>
  );
}

export default SignInPage;
