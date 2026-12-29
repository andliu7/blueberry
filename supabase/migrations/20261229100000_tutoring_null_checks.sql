-- Applied to the live project 29 Dec 2026, after the owner's yes.
--
-- current_tutor_id() is null for anyone who is not a tutor. "x = null" is null,
-- "not null" is null, and "if null then raise" does not raise. So these three
-- checks let an ordinary signed-in student through: they could read a tutor's
-- pay status, cancel a booking that is not theirs, or close a session, as long
-- as they knew the id. "is not true" treats null as no.
--
-- Found 29 Dec 2026 by a test that rolled itself back. Only the check changes.

create or replace function public.tutor_rate_status(p_tutor uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if (public.is_staff() or p_tutor = public.current_tutor_id()) is not true then
    raise exception 'Only staff or that tutor can see this.' using errcode = '42501';
  end if;
  return public.tutor_rate_basis(p_tutor, now()) || jsonb_build_object(
    'started_at',   (select t.started_at from public.tutors t where t.id = p_tutor),
    'unpaid_cents', (select coalesce(sum(l.amount_cents), 0) from public.tutor_ledger l
                      where l.tutor_id = p_tutor and l.paid_at is null),
    'unpaid_count', (select count(*) from public.tutor_ledger l
                      where l.tutor_id = p_tutor and l.paid_at is null)
  );
end;
$$;

create or replace function public.cancel_tutor_booking(p_booking uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  b public.tutor_bookings;
begin
  select * into b from public.tutor_bookings x where x.id = p_booking;
  if not found or (
    b.student_id = auth.uid()
    or b.tutor_id = public.current_tutor_id()
    or public.is_staff()
  ) is not true then
    raise exception 'That booking is not yours to cancel.' using errcode = '42501';
  end if;
  if b.status <> 'booked' then
    raise exception 'That session is already %.', replace(b.status, '_', '-');
  end if;
  if b.starts_at <= now() then
    raise exception 'That session has started, so it cannot be cancelled here.';
  end if;
  update public.tutor_bookings x
  set status = 'cancelled', cancelled_at = now()
  where x.id = p_booking;
end;
$$;

create or replace function public.complete_tutor_session(p_booking uuid, p_outcome text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  b public.tutor_bookings;
begin
  if p_outcome not in ('completed', 'no_show') then
    raise exception 'Mark a session done or a no-show.';
  end if;
  select * into b from public.tutor_bookings x where x.id = p_booking;
  if not found or (b.tutor_id = public.current_tutor_id() or public.is_staff()) is not true then
    raise exception 'Only that session''s tutor can close it.' using errcode = '42501';
  end if;
  if b.status <> 'booked' then
    raise exception 'That session is already %.', replace(b.status, '_', '-');
  end if;
  if now() < b.ends_at then
    raise exception 'A session can be closed once it has ended.';
  end if;
  update public.tutor_bookings x
  set status = p_outcome, completed_at = now(), completed_by = auth.uid()
  where x.id = p_booking;
end;
$$;
