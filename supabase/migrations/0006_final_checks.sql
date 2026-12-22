-- ServiTrust 0006: final checks. Run after 0001 to 0005.
--
--  1. Concurrent payment verification: a webhook and the app's own verification can arrive at the
--     same moment with the same Flutterwave transaction id. They are now serialised, and a lost race
--     returns 'transaction_reused' instead of a raw database error.
--  2. Payout and refund references: a final (paid / refunded) booking accepts a retry only with the
--     SAME reference. A different reference is refused. A reference can belong to one booking only.
--  3. pg_cron schedules for the four background jobs, plus admin_cron_status() to check they run.

-- ===================== 1. RACE-SAFE PAYMENT RECORDING ====================
create or replace function public.record_verified_payment(
  p_tx_ref text, p_flw_tx_id text, p_amount numeric, p_currency text, p_raw jsonb default null
) returns text language plpgsql security definer set search_path = '' as $$
declare b public.bookings; v_expected int; v_old public.payments;
begin
  if coalesce(trim(p_flw_tx_id), '') = '' then return 'missing_transaction_id'; end if;
  if coalesce(trim(p_tx_ref), '') = '' then return 'unknown_reference'; end if;

  -- One transaction id is processed by one caller at a time. A second caller waits here,
  -- then sees the first caller's record and gets a controlled answer.
  perform pg_advisory_xact_lock(hashtext('flw:' || p_flw_tx_id));

  select * into b from public.bookings where flw_tx_ref = p_tx_ref for update;
  if not found then return 'unknown_reference'; end if;

  select * into v_old from public.payments where flw_tx_id = p_flw_tx_id;
  if found then
    if v_old.booking_id <> b.id or v_old.tx_ref <> p_tx_ref then
      perform private.notify_admins('Payment reference reused', 'Transaction ' || p_flw_tx_id || ' was already used for booking #' || v_old.booking_id || ' and was presented for booking #' || b.id || '.', '/admin/bookings');
      return 'transaction_reused';
    end if;
    return case when v_old.status = 'success' then 'already_processed' else 'previously_rejected' end;
  end if;

  v_expected := coalesce(b.agreed_price, 0) + coalesce(b.fee, 0);

  begin
    if upper(coalesce(p_currency, '')) <> 'NGN' or p_amount <> v_expected then
      insert into public.payments (booking_id, tx_ref, flw_tx_id, amount, currency, status, raw)
      values (b.id, p_tx_ref, p_flw_tx_id, p_amount, coalesce(p_currency, '?'), 'rejected', p_raw);
      perform private.notify_admins('Payment amount mismatch', 'Booking #' || b.id || ': received ' || p_amount || ' ' || coalesce(p_currency, '?') || ', expected ' || v_expected || ' NGN.', '/admin/bookings');
      return 'amount_mismatch';
    end if;

    if b.status <> 'agreed' then
      insert into public.payments (booking_id, tx_ref, flw_tx_id, amount, currency, status, raw)
      values (b.id, p_tx_ref, p_flw_tx_id, p_amount, 'NGN', 'needs_review', p_raw);
      perform private.notify_admins('Payment needs review', 'Booking #' || b.id || ' is ' || b.status || ' but a payment arrived. Refund or fix manually.', '/admin/bookings');
      return case when b.status = 'paid' then 'duplicate_payment' else 'not_payable' end;
    end if;

    insert into public.payments (booking_id, tx_ref, flw_tx_id, amount, currency, status, raw)
    values (b.id, p_tx_ref, p_flw_tx_id, p_amount, 'NGN', 'success', p_raw);
    update public.bookings set status = 'paid', paid_at = now() where id = b.id;
    perform private.sys_msg(b.id, 'Payment received. ServiTrust is holding it until the job is confirmed.');
    perform private.notify(b.customer_id, 'Payment received for #' || b.id, 'Your payment is held safely until you confirm the job.', '/bookings/' || b.id);
    perform private.notify(b.vendor_id, 'Payment received for #' || b.id, 'You can start the job. Mark it complete when done.', '/bookings/' || b.id);
    return 'paid';
  exception when unique_violation then
    -- Lost a race on the unique transaction id. Everything in this block is rolled back.
    perform private.notify_admins('Payment reference reused', 'Transaction ' || p_flw_tx_id || ' was presented for booking #' || b.id || ' while another request was using it.', '/admin/bookings');
    return 'transaction_reused';
  end;
end $$;

-- ===================== 2. PAYOUT AND REFUND REFERENCES ===================
create unique index if not exists bookings_payout_ref_uniq on public.bookings(payout_ref) where payout_ref is not null;
create unique index if not exists bookings_refund_ref_uniq on public.bookings(refund_ref) where refund_ref is not null;

create or replace function public.mark_payout(p_booking bigint, p_status text, p_ref text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare b public.bookings; v_ref text := nullif(trim(coalesce(p_ref, '')), '');
begin
  if p_status not in ('pending','paid','failed') then raise exception 'Bad payout status'; end if;
  if p_status = 'paid' and v_ref is null then raise exception 'A payout reference is required'; end if;
  select * into b from public.bookings where id = p_booking for update;
  if not found or b.status <> 'released' then raise exception 'Booking is not released'; end if;

  if b.payout_status = 'paid' then                       -- final: same reference is a harmless retry
    if p_status = 'paid' and v_ref = b.payout_ref then return; end if;
    if p_status = 'paid' then raise exception 'Conflicting payout reference: this booking was already paid with a different reference'; end if;
    raise exception 'Invalid payout change: % to %', b.payout_status, p_status;
  end if;
  if b.payout_status = p_status then return; end if;
  if not ((b.payout_status = 'pending' and p_status in ('paid','failed')) or (b.payout_status = 'failed' and p_status = 'pending')) then
    raise exception 'Invalid payout change: % to %', b.payout_status, p_status;
  end if;

  begin
    update public.bookings set payout_status = p_status, payout_ref = coalesce(v_ref, payout_ref),
           payout_at = case when p_status = 'paid' then now() else payout_at end where id = b.id;
  exception when unique_violation then
    raise exception 'This transfer reference is already used for another booking';
  end;
  perform private.log_audit(null, 'payout_' || p_status, 'booking', p_booking::text, jsonb_build_object('reference', v_ref));
  if p_status = 'paid' then
    perform private.notify(b.vendor_id, 'Payout sent for #' || p_booking, 'Your earnings are on their way.', '/vendor/earnings');
  elsif p_status = 'failed' then
    perform private.notify_admins('Payout failed', 'Booking #' || p_booking || ' payout failed. Retry it.', '/admin/bookings');
  end if;
end $$;

create or replace function public.mark_refund(p_booking bigint, p_status text, p_ref text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare b public.bookings; v_ref text := nullif(trim(coalesce(p_ref, '')), '');
begin
  if p_status not in ('pending','refunded','failed') then raise exception 'Bad refund status'; end if;
  if p_status = 'refunded' and v_ref is null then raise exception 'A refund reference is required'; end if;
  select * into b from public.bookings where id = p_booking for update;
  if not found or b.status <> 'refunded' then raise exception 'Booking is not refunded'; end if;

  if b.refund_status = 'refunded' then
    if p_status = 'refunded' and v_ref = b.refund_ref then return; end if;
    if p_status = 'refunded' then raise exception 'Conflicting refund reference: this booking was already refunded with a different reference'; end if;
    raise exception 'Invalid refund change: % to %', b.refund_status, p_status;
  end if;
  if b.refund_status = p_status then return; end if;
  if not ((b.refund_status = 'pending' and p_status in ('refunded','failed')) or (b.refund_status = 'failed' and p_status = 'pending')) then
    raise exception 'Invalid refund change: % to %', b.refund_status, p_status;
  end if;

  begin
    update public.bookings set refund_status = p_status, refund_ref = coalesce(v_ref, refund_ref),
           refund_at = case when p_status = 'refunded' then now() else refund_at end where id = b.id;
  exception when unique_violation then
    raise exception 'This refund reference is already used for another booking';
  end;
  perform private.log_audit(null, 'refund_' || p_status, 'booking', p_booking::text, jsonb_build_object('reference', v_ref));
  if p_status = 'refunded' then
    perform private.notify(b.customer_id, 'Refund sent for #' || p_booking, 'Your refund has been issued.', '/bookings/' || p_booking);
  elsif p_status = 'failed' then
    perform private.notify_admins('Refund failed', 'Booking #' || p_booking || ' refund failed. Retry it.', '/admin/bookings');
  end if;
end $$;

-- A recorded payout or refund reference can never be edited afterwards, even by direct SQL.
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
    or (old.status = 'paid'      and new.status in ('complete','disputed'))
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

-- ===================== 3. BACKGROUND JOBS ================================
-- Admins can check that the jobs exist and ran. Returns nothing where pg_cron is not installed.
create or replace function public.admin_cron_status()
returns table (job text, schedule text, last_status text, last_run timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_active('admin');
  if to_regclass('cron.job') is null then return; end if;
  return query execute $q$
    select j.jobname::text, j.schedule::text, d.status::text, d.start_time
    from cron.job j
    left join lateral (select r.status, r.start_time from cron.job_run_details r
                       where r.jobid = j.jobid order by r.start_time desc limit 1) d on true
    where j.jobname like 'servitrust-%' order by j.jobname$q$;
end $$;

-- Schedule the jobs when pg_cron is available (Supabase: Database > Extensions > pg_cron).
-- If it is not, this notice tells you, and SETUP.md explains the Vercel Cron fallback.
do $do$
begin
  begin
    create extension if not exists pg_cron with schema pg_catalog;
  exception when others then
    raise notice 'pg_cron could not be enabled here: %', sqlerrm;
  end;
  if to_regclass('cron.job') is not null then
    perform cron.schedule('servitrust-release-due',   '*/15 * * * *', 'select public.release_due_bookings()');
    perform cron.schedule('servitrust-expire-stale',  '0 * * * *',    'select public.expire_stale_requests()');
    perform cron.schedule('servitrust-flag-stale',    '0 6 * * *',    'select public.flag_stale_paid_bookings()');
    perform cron.schedule('servitrust-purge-notices', '30 3 * * *',   'select public.purge_old_notifications()');
    raise notice 'ServiTrust background jobs scheduled.';
  else
    raise notice 'pg_cron is not available. Schedule the four jobs another way (see SETUP.md).';
  end if;
end
$do$;

-- ===================== PRIVILEGES ========================================
revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.has_role(public.user_role), private.is_admin(),
  private.is_suspended(), private.is_approved_vendor(), private.vendor_is_active(uuid) to anon, authenticated;
grant execute on all functions in schema private to service_role;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function
  public.submit_vendor_for_review(),
  public.create_booking(uuid, text, text, text, timestamptz, int),
  public.vendor_accept_offer(bigint),
  public.vendor_counter_offer(bigint, int, text),
  public.vendor_decline_request(bigint, text),
  public.customer_respond_quote(bigint, boolean),
  public.withdraw_booking(bigint),
  public.prepare_payment(bigint),
  public.vendor_mark_complete(bigint),
  public.customer_confirm_job(bigint),
  public.open_dispute(bigint, text, text),
  public.submit_review(bigint, int, text),
  public.reply_to_review(uuid, text),
  public.admin_review_vendor(uuid, text, text),
  public.admin_set_vendor_suspension(uuid, boolean, text),
  public.admin_set_user_suspension(uuid, boolean, text),
  public.admin_resolve_dispute(uuid, text, text),
  public.my_vendor_private(),
  public.admin_list_vendors(public.vendor_status),
  public.admin_cron_status()
to authenticated;
grant execute on all functions in schema public to service_role;
