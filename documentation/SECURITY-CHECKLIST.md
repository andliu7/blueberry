# Security checklist

Andrew's list of attacks to check Blueberry against (2026-11-13, first written for andliu.dev).
Each item says what the attack is, whether it can reach Blueberry, and where to look. The
results so far are at the end; anything not listed there is still untested.

Blueberry's surface, for reference: a Vite/React app on static hosting, Supabase for auth
(Google OAuth), Postgres with row-level security (`supabase/migrations`, `supabase/rls-tests`),
edge functions (`supabase/functions`) and Apps Script (`apps-script/`).

**Rule for testing:** test against a local Supabase (`supabase start`) or a branch, never the
production project, and never with real students' data.

| # | Attack | What it is | Applies to Blueberry? | Where to look |
|---|---|---|---|---|
| 1 | HTTP/2 rapid reset | Opening and instantly cancelling thousands of streams to overload a server | Handled by the host and Supabase's edge, not app code | Nothing to do in the repo |
| 2 | 52-character username | The 2024 Okta bug: a login cache keyed on bcrypt(user ID + username + password); bcrypt ignores bytes past 72, so a long username meant the password was never checked | Only if any code hashes a combined string with bcrypt. Supabase Auth with Google does not | Grep for `bcrypt` in functions and Apps Script |
| 3 | SAML bypass | Forged or re-wrapped single-sign-on assertions get accepted | Not unless SAML SSO is turned on in Supabase | `supabase/config.toml` |
| 4 | No auth | An endpoint or table anyone can call without signing in | **Yes.** Every edge function and every table reachable with the anon key | Each function's first lines check the user's JWT; every table has RLS enabled |
| 5 | Email spoofing | Mail sent as someone else, or form input that injects mail headers | If any function or Apps Script sends email built from user input | Apps Script `MailApp`/`GmailApp` calls; SPF, DKIM and DMARC on the sending domain |
| 6 | GraphQL aliases | One request with hundreds of aliased operations to dodge rate limits | Only if `pg_graphql` is exposed. Supabase enables it by default | Disable the GraphQL endpoint if unused, or rate-limit it |
| 7 | 2FA cold replay | A used or expired one-time code still works | Only if MFA is turned on | Supabase Auth MFA settings |
| 8 | ReDoS | A regular expression that takes exponential time on crafted input | **Yes**, wherever user text meets a regex (answer checking, SMILES and name parsing, validators) | `packages/validators`, `packages/chem-core`; look for nested quantifiers like `(a+)+` |
| 9 | JWT algorithm confusion | A server trusts the token's own `alg` field, so it accepts an unsigned token or one signed with the public key | Only in code that verifies JWTs by hand | Edge functions should use `supabase.auth.getUser()`, never decode the token themselves |
| 10 | Request smuggling | The front and back servers disagree on where a request ends, so a hidden second request slips through | Handled by the host and Supabase | Nothing to do in the repo |
| 11 | Cache poisoning | A cache stores an attacker's response and serves it to everyone | If a function sets public cache headers on per-user data | `Cache-Control` in `supabase/functions` |
| 12 | Spoofed IP header | A rate limit trusts `X-Forwarded-For`, which the client can fake | If any function rate-limits by IP | Use the platform's real client IP header, not `X-Forwarded-For` |
| 13 | RLS bypass | Row-level security skipped through views (they run as their owner), `security definer` functions, or the service-role key in the browser | **Yes, the most important one here** | Every `create view` needs `security_invoker = true`; every `security definer` function checks `auth.uid()` and sets `search_path`; grep `src/` for `service_role`; run `supabase/rls-tests` |
| 14 | `Math.random` for tokens | It is predictable, so tokens made with it can be guessed | Check it is only used for visuals | `Math.random` appears in `Confetti.tsx`, `heart-burst.tsx`, `particle-button.tsx`, `quiz/simulate.ts`: all look visual or simulation, confirm none makes an ID or code. Use `crypto.randomUUID()` for anything secret |
| 15 | Timing attack | Comparing a secret with `===` returns faster on an early mismatch and leaks it | Only where a function compares a secret (webhook signature, shared key) | Use a constant-time compare |
| 16 | Padding oracle | Different errors for bad encryption padding let an attacker decrypt data | Only if the app encrypts with CBC itself | Grep for `AES-CBC`, `createDecipher` |
| 17 | Prototype pollution | JSON containing `__proto__` gets merged into objects and changes behaviour everywhere | If user JSON (saved progress, authoring content, imports) is deep-merged | Deep-merge helpers, `Object.assign` on parsed input |
| 18 | Template injection | User text interpreted as code or markup | **Yes** for markup: any `dangerouslySetInnerHTML`, SVG built from user text, or HTML email | Grep `dangerouslySetInnerHTML`, `innerHTML`; the molecule SVG renderer if it takes labels from input |
| 19 | XXE file read | An XML parser follows external entities and reads server files | Only if something parses XML (CML or MOL imports) on a server | Import code |
| 20 | WebSocket hijacking | Another site opens a socket using the visitor's session | If Supabase Realtime is used: channels must be authorised, not public | Realtime policies |
| 21 | Unicode usernames (the Spotify bug) | Lookalike Unicode names normalise to an existing account's name | If display names or roster matching compare names | `roster_sync` migration: compare by user ID or lower-cased email, never by display name |

**Start with:** 13 (RLS), 4 (no auth), 18 (injection) and 8 (ReDoS). They are the four that touch
real student data or user input in Blueberry.

## Results, 29 December 2026

Two tests ran on the live database with made-up accounts, each inside one transaction that ends in
an error, so nothing was saved (counts before and after matched).

**Held:** a student could not read, change or delete another student's deck, write a card as
someone else, change their own role, add staff, give themselves Pro, edit the course or upload
files. An admin could not make themselves owner, add staff or read other people's payments.
Signed-out visitors were refused on the private tables. A forged Stripe webhook was refused.

**Found:**

| Finding | Reachable when found? | Fix |
|---|---|---|
| An account with no email could claim a staff address and get the owner role | No. Guest and phone sign-in are off. Never turn them on before the fix | **Fixed live 29 Dec**, `20261229090000_roles_from_real_email.sql` |
| Any signed-in user can read the staff list | Yes | **Fixed live 29 Dec**, same file |
| A student who is not a tutor passes the "is this you" check in three tutoring functions | Yes, but they need the tutor's or booking's long random id. A student knows their own booking's id | **Fixed live 29 Dec**, `20261229100000_tutoring_null_checks.sql`. A cancelled rehearsal showed all three refused, and the tutor, the booking's student and an admin still able to do their part |
| The `chat` function has no limit per person | Found by reading, not tested | None written yet |
| No two-step login on staff accounts; leaked-password check is off | Yes | Settings in Supabase, for the owner |

| `npm audit`: 8 packages with known flaws (7 high), nearly all inside the molecule drawing tool (`ketcher-react`) | Mostly slow-down attacks on a person's own browser; not studied one by one | Update when no build is running, then recheck the drawing tool |
| Evening scan, 29 Dec: `npm audit` now lists 9 packages (7 high, 2 moderate), one more moderate than before. The moderate ones are `fast-uri` and `ua-parser-js`, both pulled in by the drawing tool | `fast-uri` can be tricked by odd web addresses. Whether the drawing tool ever gives it one was not checked | Same package update as the row above |
| Three small functions callable without signing in (`is_staff`, `current_user_role`, `rls_auto_enable`) | Flagged by Supabase's advisor. The first two only answer about the caller | None yet |

No secrets were found in the tracked files. A scan repeats every 4 hours while the Claude session is open.

**Still untested:** regular expressions that hang (8), someone registering a staff email before its
owner does, and the new checks in `rls-tests/tutoring.sql` (they need a local database).
