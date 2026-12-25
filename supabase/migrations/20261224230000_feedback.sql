-- Feedback from the "Send feedback" panel (site footer and game Settings).
-- Owner asked for it on 24 Dec 2026. Anyone may send, signed in or not;
-- only staff may read. Nobody may edit or delete through the API.

create table public.feedback (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  -- Filled from the caller's session by the default, never from the client.
  user_id uuid default auth.uid() references auth.users (id) on delete set null,
  rating text not null check (rating in ('helpful', 'not-helpful')),
  comment text not null default '' check (char_length(comment) <= 2000),
  -- Which page it was sent from, for context. A hash route, not a full URL.
  page text check (char_length(page) <= 200)
);

alter table public.feedback enable row level security;

-- Sending: anyone. A signed-in sender can only file under their own id
-- (or none); a guest can only file with no id.
create policy "anyone can send feedback"
  on public.feedback for insert
  to anon, authenticated
  with check (user_id is null or user_id = auth.uid());

-- Reading: staff only, through the existing roster check.
create policy "staff read feedback"
  on public.feedback for select
  to authenticated
  using (public.is_staff());

-- Column-level grants: senders may set only these three columns.
revoke all on public.feedback from anon, authenticated;
grant insert (rating, comment, page) on public.feedback to anon, authenticated;
grant select on public.feedback to authenticated;
