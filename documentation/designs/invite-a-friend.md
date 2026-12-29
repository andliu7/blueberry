# Invite a friend

Status: draft, 29 Dec 2026. Nothing is built. Owner decisions are at the end.

## What the owner asked

"Add an achievement for sending it to a friend. Perhaps a few (5-10) more photo scans."

## What a student sees

1. An eleventh badge on Me, **Study Buddy**, with three steps: 1, 3 and 5 friends joined.
2. Its row opens the phone's own share sheet with the student's link. Where there is no share
   sheet, the link is copied.
3. A friend opens the link, makes an account and finishes one lesson. The friend counts then.
4. The student gets 5 extra photo scans for each of the first two friends: 10 at most.
   Friends three to five still move the badge on, with no scans.

Tapping Share earns nothing, and the row says so: "Counts when your friend finishes a lesson."
The student sees how many friends joined, never who.

## Why the server decides

Each scan is a paid model call, so the browser may not grant one. The same rule the billing and
scan tables follow: the browser reads its own numbers and changes nothing.

## Data

`invite_codes`: `user_id` (primary key), `code` (unique, made by the server).

`invites`: `friend_id` (primary key, so a person is only ever invited once), `inviter_id`,
`claimed_at`, `counted_at` (null until the first lesson). Check: `friend_id <> inviter_id`.

`scan_quota` gains `bonus integer not null default 0 check (bonus between 0 and 10)`. It is kept
apart from `balance`, whose limit of 9 would swallow most of a reward. `scan_spend` uses `balance`
first, then `bonus`. `scan_usage` gains `from_bonus boolean`, so `scan_refund` returns a scan to
the pot it came from.

Both tables have RLS on with no browser grants. Three functions are the only way in:

| Function | Caller | Does |
|---|---|---|
| `my_invite()` | signed in | Returns the caller's code and joined count. Makes the code the first time |
| `claim_invite(code)` | signed in | Links the caller to the inviter. Only for an account under 7 days old with a verified email |
| `count_invite()` | signed in | If the caller has a claimed invite and a `node_cleared` row in `progress_events`, sets `counted_at` and adds 5 to the inviter's `bonus`, up to 10, in one transaction with a row lock |

All three are safe to run twice.

## Ways to cheat, and what stops them

- **Tapping Share again and again:** earns nothing.
- **Inviting yourself with a second email:** possible. It takes a second verified inbox, and the
  most anyone can gain is 10 scans in total, ever.
- **Faking the lesson:** `progress_events` rows are written by the browser, so a skilled person can
  fake one. The verified email and the limit of 10 are the real protection.
- **Guessing codes:** a guessed code only gives a stranger credit.
- **Deleting and rejoining:** the limit is on the inviter, so it gains nothing past 10.

## Order of work

1. The scan tables (`20261222120000_scan_usage.sql`) must go live first. Without them there are no
   scans to give.
2. The migration for this design, with tests in `supabase/rls-tests/`, run on a local database.
3. The badge row, after the badges builder finishes with `badgeLadder.ts`. The count comes from
   `my_invite()`, so it follows the account. Offline, the last known count shows.
4. The `?from=CODE` part of the link, kept through sign-up and dropped once claimed.

## Owner decisions

1. 5 scans a friend, 10 at most. (Recommended)
2. Does the friend get something too? Recommended: 3 extra scans, so the link is a gift and not
   only a favor. This raises the most one invite can cost from 5 scans to 8.
3. The badge name, Study Buddy.
