-- Stars out of five on feedback, and whether we may show the words to other people.
-- Owner asked for stars on 28 Dec 2026. NOT APPLIED until he says so.
-- Until then the app writes the stars at the front of the comment (src/lib/feedback.ts),
-- so nothing sent before this is lost.

alter table public.feedback
  add column if not exists stars smallint check (stars between 1 and 5),
  add column if not exists may_quote boolean not null default false;

-- Senders may set these two as well. Reading stays staff only, and nobody may edit or delete.
grant insert (stars, may_quote) on public.feedback to anon, authenticated;
