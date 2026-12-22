-- ServiTrust 0002: secure server-side operations.
-- Run after 0001_init.sql.
--
-- Rules
--  * Clients call these with supabase.rpc('function_name', {...}). They cannot
--    change vendor status, booking status, prices, or payment fields any other way.
--  * Every function re-checks who the caller is (auth.uid()) and the booking's
--    current status, and locks the booking row (FOR UPDATE) against double actions.
--  * Functions marked "service_role only" are for the Next.js server (using the
--    Supabase secret key) and are not callable by browsers.
--  * Notifications and audit entries are written here, automatically.

-- Internal helpers (not callable by clients) ------------------------------
create or replace function fee_percent() returns int
language sql stable security definer set search_path = public as $$
  select coalesce((select value::int from settings where key = 'service_fee_percent'), 10)
$$;

create or replace function calc_fee(p_price int) returns int
language sql stable set search_path = public as $$
  select round(p_price * fee_percent() / 100.0)::int
$$;

create or replace function naira(p int) returns text
language sql immutable as $$ select '₦' || to_char(p, 'FM999,999,999') $$;

create or replace function notify(p_user uuid, p_title text, p_body text, p_link text default null)
returns void language sql security definer set search_path = public as $$
  insert into notifications (user_id, title, body, link) values (p_user, p_title, p_body, p_link)
$$;

create or replace function notify_admins(p_title text, p_body text, p_link text default null)
returns void language sql security definer set search_path = public as $$
  insert into notifications (user_id, title, body, link)
  select id, p_title, p_body, p_link from profiles where role = 'admin'
$$;

create or replace function log_audit(p_actor uuid, p_action text, p_type text, p_id text, p_detail jsonb default null)
returns void language sql security definer set search_path = public as $$
  insert into audit_log (actor_id, action, target_type, target_id, detail) values (p_actor, p_action, p_type, p_id, p_detail)
$$;

create or replace function sys_msg(p_booking bigint, p_text text)
returns void language sql security definer set search_path = public as $$
  insert into messages (booking_id, sender_id, kind, body) values (p_booking, null, 'system', p_text)
$$;

-- Signed in, not suspended, and (optionally) the right account type.
create or replace function require_active(p_role user_role default null) returns uuid
language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v profiles;
begin
  if v_uid is null then raise exception 'Please sign in'; end if;
  select * into v from profiles where id = v_uid;
  if not found then raise exception 'Account not found'; end if;
  if v.suspended then raise exception 'This account is suspended'; end if;
  if p_role is not null and v.role <> p_role then raise exception 'Not allowed for this account type'; end if;
  return v_uid;
end $$;

create or replace function require_approved_vendor() returns uuid
language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := require_active('vendor');
begin
  if not exists (select 1 from vendors where id = v_uid and status = 'approved') then
    raise exception 'Your vendor account is not approved yet';
  end if;
  return v_uid;
end $$;

-- ===================== VENDOR VERIFICATION ===============================

-- Vendor submits (or resubmits after rejection) for review.
create or replace function submit_vendor_for_review() returns void
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := require_active('vendor'); v vendors;
begin
  select * into v from vendors where id = v_uid for update;
  if not found then raise exception 'Complete your vendor profile first'; end if;
  if v.status not in ('pending','rejected') then raise exception 'Nothing to submit'; end if;
  if v.category_id is null or coalesce(trim(v.bio),'') = '' or coalesce(trim(v.city),'') = '' then
    raise exception 'Add your category, city and a short bio before submitting';
  end if;
  update vendors set status = 'pending', rejection_reason = null, submitted_at = now() where id = v_uid;
  perform notify_admins('Vendor awaiting verification', v.business_name || ' submitted their profile.', '/admin/verification');
end $$;

-- Admin approves or rejects. Rejection needs a reason, which the vendor sees.
create or replace function admin_review_vendor(p_vendor uuid, p_decision text, p_reason text default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_admin uuid := require_active('admin'); v vendors;
begin
  if p_decision not in ('approve','reject') then raise exception 'Decision must be approve or reject'; end if;
  select * into v from vendors where id = p_vendor for update;
  if not found then raise exception 'Vendor not found'; end if;
  if v.status not in ('pending','rejected') then raise exception 'This vendor is not waiting for review'; end if;
  if p_decision = 'reject' and length(trim(coalesce(p_reason,''))) < 5 then
    raise exception 'Give the vendor a reason (at least 5 characters)';
  end if;

  if p_decision = 'approve' then
    update vendors set status = 'approved', rejection_reason = null, reviewed_at = now(), reviewed_by = v_admin where id = p_vendor;
    perform notify(p_vendor, 'You are approved', 'Your vendor account is verified. You can now receive requests.', '/vendor');
  else
    update vendors set status = 'rejected', rejection_reason = trim(p_reason), reviewed_at = now(), reviewed_by = v_admin where id = p_vendor;
    perform notify(p_vendor, 'Your application needs changes', trim(p_reason), '/vendor/profile');
  end if;
  perform log_audit(v_admin, 'vendor_' || p_decision, 'vendor', p_vendor::text, jsonb_build_object('reason', p_reason));
end $$;

-- Admin suspends or reinstates an approved vendor.
create or replace function admin_set_vendor_suspension(p_vendor uuid, p_suspend boolean, p_reason text default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_admin uuid := require_active('admin'); v vendors;
begin
  select * into v from vendors where id = p_vendor for update;
  if not found then raise exception 'Vendor not found'; end if;
  if p_suspend then
    if v.status <> 'approved' then raise exception 'Only approved vendors can be suspended'; end if;
    if length(trim(coalesce(p_reason,''))) < 5 then raise exception 'Give a reason'; end if;
    update vendors set status = 'suspended', rejection_reason = trim(p_reason) where id = p_vendor;
    perform notify(p_vendor, 'Account suspended', trim(p_reason), '/vendor');
  else
    if v.status <> 'suspended' then raise exception 'Vendor is not suspended'; end if;
    update vendors set status = 'approved', rejection_reason = null where id = p_vendor;
    perform notify(p_vendor, 'Account reinstated', 'Your vendor account is active again.', '/vendor');
  end if;
  perform log_audit(v_admin, case when p_suspend then 'vendor_suspend' else 'vendor_reinstate' end, 'vendor', p_vendor::text, jsonb_build_object('reason', p_reason));
end $$;

-- Admin suspends or reinstates any non-admin account (blocks all actions).
create or replace function admin_set_user_suspension(p_user uuid, p_suspend boolean, p_reason text default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_admin uuid := require_active('admin'); p profiles;
begin
  select * into p from profiles where id = p_user for update;
  if not found then raise exception 'User not found'; end if;
  if p.role = 'admin' then raise exception 'Admins cannot be suspended here'; end if;
  update profiles set suspended = p_suspend where id = p_user;
  perform log_audit(v_admin, case when p_suspend then 'user_suspend' else 'user_reinstate' end, 'user', p_user::text, jsonb_build_object('reason', p_reason));
end $$;

-- ===================== BOOKING STATE MACHINE =============================
-- requested -> quoted -> agreed -> paid -> complete -> released
--   |            |                                  \-> disputed -> released | refunded
--   |-> declined / withdrawn / expired

create or replace function create_booking(
  p_vendor uuid, p_service text, p_description text, p_address text, p_when timestamptz, p_offer int
) returns bigint language plpgsql security definer set search_path = public as $$
declare v_uid uuid := require_active('customer'); v_id bigint; v_name text;
begin
  select business_name into v_name from vendors where id = p_vendor and status = 'approved';
  if not found then raise exception 'This vendor is not available'; end if;
  if length(trim(coalesce(p_service,''))) < 2 then raise exception 'Choose a service'; end if;
  if length(trim(coalesce(p_description,''))) < 10 then raise exception 'Describe the problem (at least 10 characters)'; end if;
  if length(trim(coalesce(p_address,''))) < 5 then raise exception 'Enter the address'; end if;
  if p_offer is null or p_offer <= 0 then raise exception 'Enter your offer'; end if;
  if p_when is null or p_when < now() then raise exception 'Pick a date and time in the future'; end if;

  insert into bookings (customer_id, vendor_id, service_name, description, address, scheduled_for, offer)
  values (v_uid, p_vendor, trim(p_service), trim(p_description), trim(p_address), p_when, p_offer)
  returning id into v_id;

  perform sys_msg(v_id, 'Request sent. You can chat freely here once you agree on a price.');
  insert into messages (booking_id, sender_id, kind, amount, body) values (v_id, v_uid, 'offer', p_offer, trim(p_description));
  perform notify(p_vendor, 'New request #' || v_id, 'A customer offered ' || naira(p_offer) || ' for ' || trim(p_service) || '.', '/bookings/' || v_id);
  return v_id;
end $$;

create or replace function vendor_accept_offer(p_booking bigint) returns void
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := require_approved_vendor(); b bookings;
begin
  select * into b from bookings where id = p_booking for update;
  if not found or b.vendor_id <> v_uid then raise exception 'Booking not found'; end if;
  if b.status <> 'requested' then raise exception 'This request can no longer be accepted'; end if;
  update bookings set agreed_price = b.offer, fee = calc_fee(b.offer), status = 'agreed' where id = b.id;
  perform sys_msg(b.id, 'Price agreed at ' || naira(b.offer) || '. The customer can now pay. Chat is open.');
  perform notify(b.customer_id, 'Price agreed for #' || b.id, 'Pay within 24 hours to keep your slot.', '/bookings/' || b.id);
end $$;

-- Vendor may counter exactly once (status must still be 'requested').
create or replace function vendor_counter_offer(p_booking bigint, p_quote int, p_note text default null) returns void
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := require_approved_vendor(); b bookings;
begin
  select * into b from bookings where id = p_booking for update;
  if not found or b.vendor_id <> v_uid then raise exception 'Booking not found'; end if;
  if b.status <> 'requested' then raise exception 'You can only counter once, before the customer replies'; end if;
  if p_quote is null or p_quote <= 0 or p_quote = b.offer then raise exception 'Enter a price different from the customer''s offer'; end if;
  update bookings set quote = p_quote, quote_note = nullif(trim(p_note),''), status = 'quoted' where id = b.id;
  insert into messages (booking_id, sender_id, kind, amount, body) values (b.id, v_uid, 'counter', p_quote, nullif(trim(p_note),''));
  perform notify(b.customer_id, 'Counter offer for #' || b.id, 'The vendor suggests ' || naira(p_quote) || '.', '/bookings/' || b.id);
end $$;

create or replace function vendor_decline_request(p_booking bigint, p_reason text default null) returns void
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := require_active('vendor'); b bookings;
begin
  select * into b from bookings where id = p_booking for update;
  if not found or b.vendor_id <> v_uid then raise exception 'Booking not found'; end if;
  if b.status <> 'requested' then raise exception 'This request can no longer be declined'; end if;
  update bookings set status = 'declined', decline_reason = nullif(trim(p_reason),'') where id = b.id;
  perform sys_msg(b.id, 'The vendor declined this request.' || coalesce(' Reason: ' || nullif(trim(p_reason),''), ''));
  perform notify(b.customer_id, 'Request #' || b.id || ' declined', coalesce(nullif(trim(p_reason),''), 'The vendor cannot take this job.'), '/bookings/' || b.id);
end $$;

-- Customer accepts or declines the vendor's counter.
create or replace function customer_respond_quote(p_booking bigint, p_accept boolean) returns void
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := require_active('customer'); b bookings;
begin
  select * into b from bookings where id = p_booking for update;
  if not found or b.customer_id <> v_uid then raise exception 'Booking not found'; end if;
  if b.status <> 'quoted' then raise exception 'There is no counter offer to answer'; end if;
  if p_accept then
    update bookings set agreed_price = b.quote, fee = calc_fee(b.quote), status = 'agreed' where id = b.id;
    perform sys_msg(b.id, 'Price agreed at ' || naira(b.quote) || '. The customer can now pay. Chat is open.');
    perform notify(b.vendor_id, 'Counter accepted for #' || b.id, 'Waiting for the customer to pay.', '/bookings/' || b.id);
  else
    update bookings set status = 'declined', decline_reason = 'Customer declined the counter offer' where id = b.id;
    perform sys_msg(b.id, 'The customer declined the counter offer.');
    perform notify(b.vendor_id, 'Counter declined for #' || b.id, 'The customer did not accept your price.', '/bookings/' || b.id);
  end if;
end $$;

-- Customer may withdraw until the vendor has replied.
create or replace function withdraw_booking(p_booking bigint) returns void
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := require_active('customer'); b bookings;
begin
  select * into b from bookings where id = p_booking for update;
  if not found or b.customer_id <> v_uid then raise exception 'Booking not found'; end if;
  if b.status <> 'requested' then raise exception 'You can only withdraw before the vendor replies'; end if;
  update bookings set status = 'withdrawn' where id = b.id;
  perform sys_msg(b.id, 'The customer withdrew this request.');
  perform notify(b.vendor_id, 'Request #' || b.id || ' withdrawn', 'The customer withdrew their request.', '/bookings/' || b.id);
end $$;

-- ===================== PAYMENTS ==========================================
-- Flow:
--  1. Browser (or the server on its behalf) calls prepare_payment(booking).
--     The database decides the amount (price + fee) and the tx_ref. The client
--     never supplies an amount.
--  2. Browser opens Flutterwave Inline with that tx_ref and amount.
--  3. Your Next.js SERVER (webhook route, and the redirect/verify route) calls
--     Flutterwave's verify-transaction API with the SECRET key, checks status,
--     amount, currency and tx_ref, then calls record_verified_payment(...)
--     with the Supabase secret key. Only then does the booking become 'paid'.
--  The database cannot call Flutterwave itself; step 3 lives in application code.

create or replace function prepare_payment(p_booking bigint)
returns table (out_tx_ref text, out_amount int)
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := require_active('customer'); b bookings; v_ref text;
begin
  select * into b from bookings where id = p_booking for update;
  if not found or b.customer_id <> v_uid then raise exception 'Booking not found'; end if;
  if b.status <> 'agreed' then raise exception 'This booking is not ready for payment'; end if;
  v_ref := coalesce(b.flw_tx_ref, 'ST-' || b.id || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 12));
  update bookings set flw_tx_ref = v_ref where id = b.id;
  return query select v_ref, b.agreed_price + b.fee;
end $$;

-- service_role only. Idempotent: safe for duplicate webhooks and retries.
-- Returns: paid | already_processed | amount_mismatch | not_payable | unknown_reference
create or replace function record_verified_payment(
  p_tx_ref text, p_flw_tx_id text, p_amount numeric, p_currency text, p_raw jsonb default null
) returns text language plpgsql security definer set search_path = public as $$
declare b bookings; v_expected int;
begin
  select * into b from bookings where flw_tx_ref = p_tx_ref for update;
  if not found then return 'unknown_reference'; end if;

  if exists (select 1 from payments where flw_tx_id = p_flw_tx_id and status = 'success') then
    return 'already_processed';
  end if;

  v_expected := coalesce(b.agreed_price, 0) + coalesce(b.fee, 0);
  if upper(coalesce(p_currency,'')) <> 'NGN' or p_amount <> v_expected then
    insert into payments (booking_id, tx_ref, flw_tx_id, amount, currency, status, raw)
    values (b.id, p_tx_ref, p_flw_tx_id, p_amount, coalesce(p_currency,'?'), 'rejected', p_raw)
    on conflict (flw_tx_id) do nothing;
    perform notify_admins('Payment amount mismatch', 'Booking #' || b.id || ': received ' || p_amount || ' ' || coalesce(p_currency,'?') || ', expected ' || v_expected || ' NGN.', '/admin/bookings');
    return 'amount_mismatch';
  end if;

  if b.status <> 'agreed' then
    -- Money arrived but the booking can no longer take it (withdrawn, expired, or already paid).
    insert into payments (booking_id, tx_ref, flw_tx_id, amount, currency, status, raw)
    values (b.id, p_tx_ref, p_flw_tx_id, p_amount, upper(p_currency), 'needs_review', p_raw)
    on conflict (flw_tx_id) do nothing;
    perform notify_admins('Payment needs review', 'Booking #' || b.id || ' is ' || b.status || ' but a payment arrived. Refund or fix manually.', '/admin/bookings');
    return case when b.status = 'paid' then 'already_processed' else 'not_payable' end;
  end if;

  insert into payments (booking_id, tx_ref, flw_tx_id, amount, currency, status, raw)
  values (b.id, p_tx_ref, p_flw_tx_id, p_amount, 'NGN', 'success', p_raw)
  on conflict (flw_tx_id) do nothing;
  update bookings set status = 'paid', paid_at = now() where id = b.id;
  perform sys_msg(b.id, 'Payment received. ServiTrust is holding it until the job is confirmed.');
  perform notify(b.customer_id, 'Payment received for #' || b.id, 'Your payment is held safely until you confirm the job.', '/bookings/' || b.id);
  perform notify(b.vendor_id, 'Payment received for #' || b.id, 'You can start the job. Mark it complete when done.', '/bookings/' || b.id);
  return 'paid';
end $$;

-- service_role only: after the server sends a payout or refund via Flutterwave.
create or replace function mark_payout(p_booking bigint, p_status text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_status not in ('pending','paid','failed') then raise exception 'Bad payout status'; end if;
  update bookings set payout_status = p_status where id = p_booking and status = 'released';
  if not found then raise exception 'Booking is not released'; end if;
  if p_status = 'paid' then
    perform notify((select vendor_id from bookings where id = p_booking), 'Payout sent for #' || p_booking, 'Your earnings are on their way.', '/vendor/earnings');
  end if;
end $$;

create or replace function mark_refund(p_booking bigint, p_status text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_status not in ('pending','refunded','failed') then raise exception 'Bad refund status'; end if;
  update bookings set refund_status = p_status where id = p_booking and status = 'refunded';
  if not found then raise exception 'Booking is not refunded'; end if;
  if p_status = 'refunded' then
    perform notify((select customer_id from bookings where id = p_booking), 'Refund sent for #' || p_booking, 'Your refund has been issued.', '/bookings/' || p_booking);
  end if;
end $$;

-- ===================== JOB COMPLETION AND RELEASE ========================

create or replace function vendor_mark_complete(p_booking bigint) returns void
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := require_active('vendor'); b bookings;
begin
  select * into b from bookings where id = p_booking for update;
  if not found or b.vendor_id <> v_uid then raise exception 'Booking not found'; end if;
  if b.status <> 'paid' then raise exception 'Only a paid booking can be marked complete'; end if;
  update bookings set status = 'complete', completed_at = now(), confirm_by = now() + interval '24 hours' where id = b.id;
  perform sys_msg(b.id, 'The vendor marked the job complete. Please confirm within 24 hours, or report a problem.');
  perform notify(b.customer_id, 'Confirm job #' || b.id, 'Confirm within 24 hours or payment is released automatically.', '/bookings/' || b.id);
end $$;

create or replace function customer_confirm_job(p_booking bigint) returns void
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := require_active('customer'); b bookings;
begin
  select * into b from bookings where id = p_booking for update;
  if not found or b.customer_id <> v_uid then raise exception 'Booking not found'; end if;
  if b.status <> 'complete' then raise exception 'This job is not waiting for confirmation'; end if;
  update bookings set status = 'released', released_at = now(), payout_status = 'pending' where id = b.id;
  perform sys_msg(b.id, 'Job confirmed. Payment released to the vendor.');
  perform notify(b.vendor_id, 'Payment released for #' || b.id, 'The customer confirmed the job. Your payout is being processed.', '/vendor/earnings');
end $$;

-- service_role only (run every 15 minutes). Auto-release 24h after completion.
create or replace function release_due_bookings() returns int
language plpgsql security definer set search_path = public as $$
declare r record; n int := 0;
begin
  for r in select id, vendor_id, customer_id from bookings
           where status = 'complete' and confirm_by < now() for update skip locked loop
    update bookings set status = 'released', released_at = now(), payout_status = 'pending' where id = r.id;
    perform sys_msg(r.id, 'No response within 24 hours, so payment was released automatically.');
    perform notify(r.vendor_id, 'Payment released for #' || r.id, 'Released automatically after 24 hours.', '/vendor/earnings');
    perform notify(r.customer_id, 'Payment released for #' || r.id, 'You did not respond within 24 hours, so the payment was released.', '/bookings/' || r.id);
    n := n + 1;
  end loop;
  return n;
end $$;

-- service_role only (run hourly). Requests nobody answered for 24h expire.
create or replace function expire_stale_requests() returns int
language plpgsql security definer set search_path = public as $$
declare r record; n int := 0;
begin
  for r in select id, customer_id, vendor_id from bookings
           where status in ('requested','quoted') and created_at < now() - interval '24 hours' for update skip locked loop
    update bookings set status = 'expired' where id = r.id;
    perform sys_msg(r.id, 'This request expired because nobody replied within 24 hours.');
    perform notify(r.customer_id, 'Request #' || r.id || ' expired', 'No reply within 24 hours. You can send a new request.', '/bookings/' || r.id);
    n := n + 1;
  end loop;
  return n;
end $$;

-- ===================== DISPUTES ==========================================

-- Either party on the booking can open one, while money is held.
create or replace function open_dispute(p_booking bigint, p_reason text, p_details text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := require_active(); b bookings; v_id uuid; v_other uuid;
begin
  select * into b from bookings where id = p_booking for update;
  if not found or (b.customer_id <> v_uid and b.vendor_id <> v_uid) then raise exception 'Booking not found'; end if;
  if b.status not in ('paid','complete') then raise exception 'A dispute can only be opened while payment is held'; end if;
  if length(trim(coalesce(p_reason,''))) < 3 then raise exception 'Choose a reason'; end if;

  insert into disputes (booking_id, opened_by, reason, details)
  values (b.id, v_uid, trim(p_reason), nullif(trim(p_details),'')) returning id into v_id;
  update bookings set status_before_dispute = b.status, status = 'disputed' where id = b.id;

  v_other := case when v_uid = b.customer_id then b.vendor_id else b.customer_id end;
  perform sys_msg(b.id, 'A dispute was opened. Payment is on hold while ServiTrust reviews it.');
  perform notify(v_other, 'Dispute opened for #' || b.id, 'Payment is on hold while ServiTrust reviews it.', '/bookings/' || b.id);
  perform notify_admins('New dispute', 'Booking #' || b.id || ': ' || trim(p_reason), '/admin/disputes');
  return v_id;
end $$;

create or replace function admin_resolve_dispute(p_dispute uuid, p_outcome text, p_note text default null) returns void
language plpgsql security definer set search_path = public as $$
declare v_admin uuid := require_active('admin'); d disputes; b bookings;
begin
  if p_outcome not in ('refund_customer','release_vendor') then raise exception 'Outcome must be refund_customer or release_vendor'; end if;
  select * into d from disputes where id = p_dispute for update;
  if not found then raise exception 'Dispute not found'; end if;
  if d.resolved_at is not null then raise exception 'Dispute already resolved'; end if;
  select * into b from bookings where id = d.booking_id for update;
  if b.status <> 'disputed' then raise exception 'Booking is not in dispute'; end if;

  update disputes set outcome = p_outcome, resolution_note = nullif(trim(p_note),''), resolved_by = v_admin, resolved_at = now() where id = d.id;
  if p_outcome = 'release_vendor' then
    update bookings set status = 'released', released_at = now(), payout_status = 'pending' where id = b.id;
  else
    update bookings set status = 'refunded', refund_status = 'pending' where id = b.id;
  end if;
  perform sys_msg(b.id, 'Dispute resolved: ' || case when p_outcome = 'release_vendor' then 'payment released to the vendor.' else 'customer will be refunded.' end);
  perform notify(b.customer_id, 'Dispute resolved for #' || b.id, case when p_outcome = 'refund_customer' then 'You will be refunded.' else 'Payment was released to the vendor.' end, '/bookings/' || b.id);
  perform notify(b.vendor_id, 'Dispute resolved for #' || b.id, case when p_outcome = 'release_vendor' then 'Payment was released to you.' else 'The customer will be refunded.' end, '/bookings/' || b.id);
  perform log_audit(v_admin, 'dispute_resolved', 'dispute', d.id::text, jsonb_build_object('booking', b.id, 'outcome', p_outcome, 'note', p_note));
end $$;

-- ===================== REVIEWS ===========================================

create or replace function submit_review(p_booking bigint, p_rating int, p_comment text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := require_active('customer'); b bookings; v_id uuid;
begin
  select * into b from bookings where id = p_booking;
  if not found or b.customer_id <> v_uid then raise exception 'Booking not found'; end if;
  if b.status not in ('complete','released') then raise exception 'You can review a job once it is complete'; end if;
  if p_rating is null or p_rating not between 1 and 5 then raise exception 'Rating must be 1 to 5'; end if;
  if exists (select 1 from reviews where booking_id = b.id) then raise exception 'You already reviewed this booking'; end if;
  insert into reviews (booking_id, customer_id, vendor_id, rating, comment)
  values (b.id, v_uid, b.vendor_id, p_rating, nullif(trim(p_comment),'')) returning id into v_id;
  perform notify(b.vendor_id, 'New ' || p_rating || '-star review', coalesce(nullif(trim(p_comment),''), 'A customer reviewed booking #' || b.id), '/vendor/reviews');
  return v_id;
end $$;

create or replace function reply_to_review(p_review uuid, p_reply text) returns void
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := require_active('vendor'); r reviews;
begin
  select * into r from reviews where id = p_review for update;
  if not found or r.vendor_id <> v_uid then raise exception 'Review not found'; end if;
  if r.vendor_reply is not null then raise exception 'You already replied'; end if;
  if length(trim(coalesce(p_reply,''))) < 2 then raise exception 'Write a reply'; end if;
  update reviews set vendor_reply = trim(p_reply) where id = r.id;
  perform notify(r.customer_id, 'The vendor replied to your review', null, '/reviews');
end $$;

-- ===================== CHAT NOTIFICATIONS ================================
-- One unread "new message" notification per booking, so chat does not spam.
create or replace function trg_notify_new_message() returns trigger
language plpgsql security definer set search_path = public as $$
declare b bookings; v_to uuid; v_link text;
begin
  if new.kind <> 'text' then return new; end if;
  select * into b from bookings where id = new.booking_id;
  v_to := case when new.sender_id = b.customer_id then b.vendor_id else b.customer_id end;
  v_link := '/messages/' || b.id;
  if not exists (select 1 from notifications where user_id = v_to and link = v_link and read = false) then
    perform notify(v_to, 'New message on #' || b.id, left(new.body, 80), v_link);
  end if;
  return new;
end $$;
create trigger messages_notify after insert on messages
  for each row execute function trg_notify_new_message();

-- ===================== FUNCTION PRIVILEGES ===============================
-- Functions are executable by everyone by default. Lock them down first.
revoke execute on all functions in schema public from public, anon, authenticated;

-- The server (service_role) can call everything.
grant execute on all functions in schema public to service_role;

-- Safe helpers used by policies (re-granted from 0001 after the blanket revoke)
grant execute on function has_role(user_role), is_admin(), is_suspended() to anon, authenticated;

-- Callable by signed-in users (each function checks the caller's role itself)
grant execute on function
  submit_vendor_for_review(),
  create_booking(uuid, text, text, text, timestamptz, int),
  vendor_accept_offer(bigint),
  vendor_counter_offer(bigint, int, text),
  vendor_decline_request(bigint, text),
  customer_respond_quote(bigint, boolean),
  withdraw_booking(bigint),
  prepare_payment(bigint),
  vendor_mark_complete(bigint),
  customer_confirm_job(bigint),
  open_dispute(bigint, text, text),
  submit_review(bigint, int, text),
  reply_to_review(uuid, text),
  admin_review_vendor(uuid, text, text),
  admin_set_vendor_suspension(uuid, boolean, text),
  admin_set_user_suspension(uuid, boolean, text),
  admin_resolve_dispute(uuid, text, text)
to authenticated;

-- Server only (Next.js using the Supabase secret key). service_role keeps execute
-- because it was never revoked; it is simply not granted to anon or authenticated.
--   record_verified_payment, mark_payout, mark_refund, release_due_bookings, expire_stale_requests

-- Scheduling (Supabase: enable the pg_cron extension, then uncomment):
-- select cron.schedule('release-due-bookings', '*/15 * * * *', $$select release_due_bookings()$$);
-- select cron.schedule('expire-stale-requests', '0 * * * *',    $$select expire_stale_requests()$$);
