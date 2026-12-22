/**
 * Me > Account (owner, 17 Dec 2026): who is signed in on this device, the other
 * accounts used here, add another, account settings, and sign out (a hold).
 *
 * Its own lazy chunk so the account switcher, its stylesheet and the hold button
 * are not part of the game's first open.
 */
import { AccountSwitcher } from "@/components/account/AccountSwitcher";
import { useSession } from "@/lib/useSession";
import { rememberReturn } from "@/lib/returnTo";
import { hrefForTab } from "../../app/routes";

export default function AccountPane() {
  const session = useSession();

  if (!session) {
    return (
      <div className="acct">
        <section className="acct-card" data-account-signed-out>
          <h2 className="acct-h2">You are playing as a guest</h2>
          <p className="acct-quiet">
            Lessons save on this device. Sign in to keep them on your account and pick them up anywhere.
          </p>
          <div className="acct-actions" style={{ marginTop: "0.9rem" }}>
            <a href="#/signin" className="acct-btn" onClick={() => rememberReturn(window.location.hash)}>
              Sign in
            </a>
            <a href="#/signup" className="acct-btn acct-btn--ghost" onClick={() => rememberReturn(window.location.hash)}>
              Create an account
            </a>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="acct">
      <a href={hrefForTab("me", "account")} className="acct-row" data-account-settings-link>
        <span className="acct-row-badge" aria-hidden>
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="8.5" r="4" />
            <path d="M4.5 20.5c1.2-3.7 4-5.5 7.5-5.5s6.3 1.8 7.5 5.5" />
          </svg>
        </span>
        <span className="acct-row-text">
          <span className="acct-row-title">Account settings</span>
          <span className="acct-row-sub">Name, picture, school, track and major</span>
        </span>
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9 5l7 7-7 7" />
        </svg>
      </a>
      <AccountSwitcher email={session.email} name={session.name} picture={session.picture} onSignOut={session.signOut} />
    </div>
  );
}
