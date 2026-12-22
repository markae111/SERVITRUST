-- ServiTrust 0009: Provider Reliability Assessment (new Trust Score) and Digital Service History.
--
--  1. The Trust Score now has five measures, all from recorded platform activity:
--       customer satisfaction (average rating)  30 points
--       booking completion                      20
--       on-time arrivals                        20
--       response rate (reply within 2 hours)    15
--       jobs not cancelled by the vendor        15
--     Warranty terms, proof photos and complaint outcomes are no longer part of the score.
--     They appear in the vendor's work history and warranty details instead.
--  2. New facts are recorded: when the vendor first replied, when the vendor arrived, and vendor cancellations.
--  3. vendor_work_history(): a public list of a vendor's finished jobs (Digital Service History).
-- Never edit this file after it has been applied. Add 0010 for changes.

-- ===================== 1. NEW RECORDED FACTS ==============================
alter table public.bookings add column if not exists vendor_responded_at timestamptz;  -- first vendor reply (accept, counter or decline)
alter table public.bookings add column if not exists arrived_at timestamptz;           -- vendor says they arrived
alter table public.bookings add column if not exists vendor_cancelled_at timestamptz;
alter table public.bookings add column if not exists vendor_cancel_reason text;

-- Existing rows: treat a quote or agreement time as the first reply where one is known.
update public.bookings set vendor_responded_at = coalesce(quoted_at, agreed_at)
 where vendor_responded_at is null and coalesce(quoted_at, agreed_at) is not null;

-- Record the first vendor reply automatically, so no function can forget it.
create or replace function private.track_vendor_response() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.status = 'requested' and new.status in ('quoted','agreed','declined') and new.vendor_responded_at is null then
    new.vendor_responded_at := now();
  end if;
  return new;
end $$;
drop trigger if exists trg_track_vendor_response on public.bookings;
create trigger trg_track_vendor_response before update on public.bookings
  for each row execute function private.track_vendor_response();

-- A vendor cancelling a paid job is refunded to the customer, so allow paid -> refunded.
-- (Clients still cannot write status: only the functions below can.)
create or replace function private.guard_booking_update() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.offer is distinct from old.offer
     or new.customer_id is distinct from old.customer_id
     or new.vendor_id is distinct from old.vendor_id then
    raise exception 'Booking terms cannot be changed';
  end if;
  if old.quote is not null and new.quote is distinct from old.quote then
    raise exception 'The counter offer cannot be changed';
  end if;
  if old.agreed_price is not null
     and (new.agreed_price is distinct from old.agreed_price or new.fee is distinct from old.fee) then
    raise exception 'The agreed price cannot be changed';
  end if;
  if old.payout_status = 'paid' and new.payout_ref is distinct from old.payout_ref then
    raise exception 'A paid payout reference cannot be changed';
  end if;
  if old.refund_status = 'refunded' and new.refund_ref is distinct from old.refund_ref then
    raise exception 'A completed refund reference cannot be changed';
  end if;
  if new.status is distinct from old.status and not (
       (old.status = 'requested' and new.status in ('quoted','agreed','declined','withdrawn','expired'))
    or (old.status = 'quoted'    and new.status in ('agreed','declined','expired'))
    or (old.status = 'agreed'    and new.status in ('paid','expired'))
    or (old.status = 'paid'      and new.status in ('complete','disputed','refunded'))
    or (old.status = 'complete'  and new.status in ('released','disputed'))
    or (old.status = 'disputed'  and new.status in ('released','refunded'))
  ) then
    raise exception 'Invalid booking status change: % to %', old.status, new.status;
  end if;
  if new.payout_status is distinct from old.payout_status and not (
       (old.payout_status = 'none'    and new.payout_status = 'pending')
    or (old.payout_status = 'pending' and new.payout_status in ('paid','failed'))
    or (old.payout_status = 'failed'  and new.payout_status = 'pending')
  ) then
    raise exception 'Invalid payout change: % to %', old.payout_status, new.payout_status;
  end if;
  if new.refund_status is distinct from old.refund_status and not (
       (old.refund_status = 'none'    and new.refund_status = 'pending')
    or (old.refund_status = 'pending' and new.refund_status in ('refunded','failed'))
    or (old.refund_status = 'failed'  and new.refund_status = 'pending')
  ) then
    raise exception 'Invalid refund change: % to %', old.refund_status, new.refund_status;
  end if;
  return new;
end $$;

-- ===================== 2. VENDOR ACTIONS ==================================
-- The vendor says they have arrived. Counts as on time up to 15 minutes after the scheduled time.
create or replace function public.vendor_mark_arrived(p_booking bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := private.require_active('vendor'); b public.bookings;
begin
  select * into b from public.bookings where id = p_booking for update;
  if not found or b.vendor_id <> v_uid then raise exception 'Booking not found'; end if;
  if b.status <> 'paid' then raise exception 'You can record arrival only on a paid booking'; end if;
  if b.arrived_at is not null then raise exception 'Arrival is already recorded'; end if;
  if now() < b.scheduled_for - interval '2 hours' then
    raise exception 'You can record arrival from 2 hours before the scheduled time';
  end if;
  update public.bookings set arrived_at = now() where id = b.id;
  perform private.sys_msg(b.id, 'The vendor has arrived.');
  perform private.notify(b.customer_id, 'Your vendor has arrived', 'Booking #' || b.id, '/bookings/' || b.id);
end $$;

-- The vendor cancels an agreed or paid job. A paid job is refunded to the customer (the server then sends the
-- Flutterwave refund and calls mark_refund). The cancellation is recorded and lowers the vendor's score.
create or replace function public.vendor_cancel_job(p_booking bigint, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := private.require_active('vendor'); b public.bookings; v_reason text := nullif(trim(p_reason), '');
begin
  if v_reason is null or length(v_reason) < 5 then raise exception 'Give a reason of at least 5 characters'; end if;
  select * into b from public.bookings where id = p_booking for update;
  if not found or b.vendor_id <> v_uid then raise exception 'Booking not found'; end if;
  if b.status = 'agreed' then
    update public.bookings set status = 'expired', vendor_cancelled_at = now(), vendor_cancel_reason = v_reason where id = b.id;
    perform private.sys_msg(b.id, 'The vendor cancelled this booking before payment.');
  elsif b.status = 'paid' then
    update public.bookings set status = 'refunded', refund_status = 'pending',
           vendor_cancelled_at = now(), vendor_cancel_reason = v_reason where id = b.id;
    perform private.sys_msg(b.id, 'The vendor cancelled this job. Your payment will be refunded.');
  else
    raise exception 'Only an agreed or paid booking can be cancelled by the vendor';
  end if;
  perform private.notify(b.customer_id, 'Booking #' || b.id || ' was cancelled',
    case when b.status = 'paid' then 'The vendor cancelled. You will be refunded.' else 'The vendor cancelled before payment.' end,
    '/bookings/' || b.id);
  perform private.log_audit(v_uid, 'vendor_cancelled_job', 'booking', b.id::text, jsonb_build_object('reason', v_reason, 'was', b.status));
end $$;

-- ===================== 3. TRUST SCORE (five measures) =====================
create or replace function public.vendor_trust(p_vendor uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  finished int; released int; paid_ended int;
  n_rev int; sum_rev numeric; adj numeric;
  on_time int; replies int; replied_fast int; agreed_n int; cancelled_n int;
  completion_rate numeric; ontime_rate numeric; response_rate numeric; keep_rate numeric;
  score int; lbl text;
begin
  if not exists (select 1 from public.vendors where id = p_vendor and status = 'approved') then
    return null;
  end if;

  -- finished = a paid job that ended in release or refund
  select count(*) filter (where status in ('released','refunded') and paid_at is not null),
         count(*) filter (where status = 'released')
    into finished, released
    from public.bookings where vendor_id = p_vendor;
  paid_ended := finished;

  -- on time = arrival recorded no later than 15 minutes after the scheduled time (jobs with no record count as late)
  select count(*) into on_time from public.bookings
   where vendor_id = p_vendor and status = 'released'
     and arrived_at is not null and arrived_at <= scheduled_for + interval '15 minutes';

  -- response: requests the vendor answered, or let expire unanswered
  select count(*), count(*) filter (where vendor_responded_at is not null and vendor_responded_at <= created_at + interval '2 hours')
    into replies, replied_fast
    from public.bookings
   where vendor_id = p_vendor and (vendor_responded_at is not null or (status = 'expired' and agreed_at is null and quoted_at is null));

  -- cancellations: of the bookings that reached an agreed price
  select count(*), count(*) filter (where vendor_cancelled_at is not null)
    into agreed_n, cancelled_n
    from public.bookings where vendor_id = p_vendor and agreed_at is not null;

  select count(*), coalesce(sum(rating), 0) into n_rev, sum_rev from public.reviews where vendor_id = p_vendor;

  completion_rate := case when paid_ended > 0 then released::numeric / paid_ended else null end;
  ontime_rate     := case when released > 0 then on_time::numeric / released else null end;
  response_rate   := case when replies > 0 then replied_fast::numeric / replies else null end;
  keep_rate       := case when agreed_n > 0 then (agreed_n - cancelled_n)::numeric / agreed_n else null end;
  adj             := (sum_rev + 3.5 * 3) / (n_rev + 3);   -- ratings are pulled towards 3.5 until there are many reviews

  if finished < 3 then
    score := null; lbl := 'New';
  else
    score := round(30 * (adj / 5) + 20 * coalesce(completion_rate, 0) + 20 * coalesce(ontime_rate, 0)
                   + 15 * coalesce(response_rate, 0) + 15 * coalesce(keep_rate, 1));
    lbl := case when score >= 85 then 'Highly trusted' when score >= 70 then 'Trusted' else 'Building' end;
  end if;

  return jsonb_build_object(
    'vendor_id', p_vendor, 'label', lbl, 'score', score,
    'finished_jobs', finished, 'completed_jobs', released,
    'avg_rating', case when n_rev > 0 then round(sum_rev / n_rev, 1) else null end,
    'review_count', n_rev,
    'completion_percent', case when completion_rate is null then null else round(completion_rate * 100) end,
    'on_time_percent', case when ontime_rate is null then null else round(ontime_rate * 100) end,
    'response_percent', case when response_rate is null then null else round(response_rate * 100) end,
    'not_cancelled_percent', case when keep_rate is null then null else round(keep_rate * 100) end);
end $$;

-- ===================== 4. DIGITAL SERVICE HISTORY =========================
-- A public list of a vendor's finished jobs: work done, date, price, number of photos and how it was confirmed.
-- Jobs that went through a dispute are left out. No customer details are shown.
create or replace function public.vendor_work_history(p_vendor uuid, p_limit int default 5) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.vendors where id = p_vendor and status = 'approved') then
    return null;
  end if;
  return coalesce((
    select jsonb_agg(row order by released_at desc) from (
      select b.released_at,
             jsonb_build_object(
               'booking', b.id,
               'service', b.service_name,
               'date', b.released_at,
               'price', b.agreed_price,
               'photos', (select count(*) from public.booking_proofs p where p.booking_id = b.id),
               'confirmed_by', case when b.released_at < b.confirm_by then 'customer' else 'automatic' end) as row
        from public.bookings b
       where b.vendor_id = p_vendor and b.status = 'released'
         and not exists (select 1 from public.disputes d where d.booking_id = b.id)
       order by b.released_at desc
       limit greatest(1, least(coalesce(p_limit, 5), 20))
    ) t), '[]'::jsonb);
end $$;

-- ===================== privileges =========================================
revoke execute on function public.vendor_mark_arrived(bigint), public.vendor_cancel_job(bigint, text),
  public.vendor_work_history(uuid, int), public.vendor_trust(uuid) from public, anon, authenticated;
grant execute on function public.vendor_mark_arrived(bigint), public.vendor_cancel_job(bigint, text) to authenticated;
grant execute on function public.vendor_work_history(uuid, int), public.vendor_trust(uuid) to anon, authenticated;
