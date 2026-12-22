import { lazy, Suspense, useEffect } from "react";
import { useStillYou } from "@/lib/useStillYou";
import { useSession } from "@/lib/useSession";
import { chooseGuest } from "@/lib/guest";

// Lazy: almost every visit never sees this, so the card's chunk loads only when asked.
const GlassAuthCard = lazy(() => import("@/components/ui/glass-auth-card"));

/**
 * "Still you?" over any page, after a month away (owner, 17 Dec 2026; the rule is
 * lib/stillYou.ts). Mounted once, beside the router, so it covers the site and
 * the practice app alike.
 *
 * Three ways out: sign in again (Google, password or an emailed code), sign out,
 * or sign out and carry on as a guest on this device.
 */
export function StillYouCheck() {
  const { due, email, confirm } = useStillYou();
  const session = useSession();

  // The page underneath should not scroll while the question is up.
  useEffect(() => {
    if (!due) return;
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = before;
    };
  }, [due]);

  if (!due) return null;

  const signOut = () => session?.signOut();

  return (
    <div className="ga-overlay" role="dialog" aria-modal="true" aria-label="Still you?">
      <Suspense fallback={null}>
        <GlassAuthCard
          initialMode="stillyou"
          email={email ?? undefined}
          onSignedIn={confirm}
          onNotYou={signOut}
          onGuest={() => {
            signOut();
            chooseGuest();
          }}
        />
      </Suspense>
    </div>
  );
}

export default StillYouCheck;
