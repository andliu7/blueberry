import { useState } from "react";
import { HoldToConfirm } from "@/components/ui/hold-to-confirm";
import {
  accountInitials,
  forgetAccount,
  listKnownAccounts,
  switchToAccount,
  type KnownAccount,
} from "@/lib/knownAccounts";
import "./account.css";

/**
 * Accounts on this device (owner, 17 Dec 2026), after Notion's account sheet:
 * the current account with a tick, the others under it, "Add another account",
 * and sign out last.
 *
 * Where Notion keeps every account signed in at once, this does not: only the
 * email and name of each are remembered (lib/knownAccounts.ts says why), so
 * switching signs this one out and opens the sign-in card with the other's email
 * already typed. One tap on another account opens its row; "Switch" is the
 * second, deliberate tap, because switching ends this session.
 */

export function AccountSwitcher({
  email,
  name,
  picture,
  onSignOut,
}: {
  email: string;
  name: string | null;
  picture: string | null;
  onSignOut: () => void;
}) {
  const me = email.trim().toLowerCase();
  const [others, setOthers] = useState<KnownAccount[]>(() => listKnownAccounts().filter((a) => a.email !== me));
  const [open, setOpen] = useState<string | null>(null);

  return (
    <div className="acct" data-account-switcher>
      <section className="acct-card" aria-labelledby="acct-accounts-title">
        <h2 id="acct-accounts-title" className="acct-h2">
          Accounts
        </h2>
        <ul className="acct-list">
          <li>
            <div className="acct-row" aria-current="true">
              <Badge account={{ email, name }} picture={picture} />
              <span className="acct-row-text">
                <span className="acct-row-title">{name ?? email}</span>
                <span className="acct-row-sub">{name ? email : "Signed in"}</span>
              </span>
              <svg className="acct-row-check" viewBox="0 0 24 24" width="22" height="22" aria-label="Signed in" role="img">
                <path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
          </li>
          {others.map((account) => {
            const expanded = open === account.email;
            return (
              <li key={account.email}>
                <button
                  type="button"
                  className="acct-row"
                  aria-expanded={expanded}
                  onClick={() => setOpen(expanded ? null : account.email)}
                  data-known-account={account.email}
                >
                  <Badge account={account} picture={null} />
                  <span className="acct-row-text">
                    <span className="acct-row-title">{account.name ?? account.email}</span>
                    <span className="acct-row-sub">{account.name ? account.email : "Used on this device"}</span>
                  </span>
                </button>
                {expanded ? (
                  <div className="acct-row-more">
                    <button
                      type="button"
                      className="acct-btn"
                      data-switch-to={account.email}
                      onClick={() => switchToAccount(account.email, onSignOut)}
                    >
                      Switch to {account.name?.split(/\s+/)[0] ?? "this account"}
                    </button>
                    <button
                      type="button"
                      className="acct-link"
                      onClick={() => {
                        setOthers(forgetAccount(account.email).filter((a) => a.email !== me));
                        setOpen(null);
                      }}
                    >
                      Remove from this device
                    </button>
                  </div>
                ) : null}
              </li>
            );
          })}
          <li>
            <button type="button" className="acct-row" data-add-account onClick={() => switchToAccount("", onSignOut)}>
              <span className="acct-row-badge" aria-hidden>
                <svg viewBox="0 0 24 24" width="20" height="20">
                  <path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
                </svg>
              </span>
              <span className="acct-row-text">
                <span className="acct-row-title">Add another account</span>
                <span className="acct-row-sub">Signs you out of this one first</span>
              </span>
            </button>
          </li>
        </ul>
        <p className="acct-quiet" style={{ marginTop: "0.75rem" }}>
          This device remembers only the email and name of accounts used here, never a password.
        </p>
      </section>

      <HoldToConfirm onConfirm={onSignOut} className="acct-signout">
        <span className="flex-1 text-left">Hold to sign out</span>
      </HoldToConfirm>
    </div>
  );
}

function Badge({ account, picture }: { account: { email: string; name: string | null }; picture: string | null }) {
  return (
    <span className="acct-row-badge" aria-hidden>
      {picture ? <img src={picture} alt="" referrerPolicy="no-referrer" /> : accountInitials(account)}
    </span>
  );
}

export default AccountSwitcher;
