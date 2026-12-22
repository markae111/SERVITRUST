-- ServiTrust 0004: security and payment fixes. Run after 0001, 0002 and 0003.
--
--  A/B. Vendor suspension and account suspension are now two SEPARATE switches:
--         profiles.suspended  = the person's account (set by admin_set_user_suspension)
--         vendors.suspended   = the vendor business (set by admin_set_vendor_suspension)
--       Reinstating one never touches the other. Both are enforced everywhere, including
--       completing jobs, replying to reviews, editing the profile and being found or booked.
--  C.   Payment transaction ids can never be reused: any existing record blocks reuse,
--       the id must belong to the same booking and reference, and a booking is only marked
--       paid after its payment row is inserted.
--  D.   Phone numbers moved to profile_contacts, shared with the other party only once a
--       price is agreed.
--  E.   Real 24-hour windows: respond_by (vendor reply or customer answer) and pay_by
--       (24 hours after the price is agreed). Unpaid agreed bookings now expire.
--  F.   Payout and refund changes follow strict transitions, need a reference, are
--       idempotent, and are audited.
--  G.   Small fixes: naira() search_path, suspended users cannot touch notifications.

-- ===================== A/B. SEPARATE SUSPENSION SWITCHES =================
alter table public.vendors add column if not exists suspended boolean not null default false;
alter table public.vendors add column if not exists suspension_reason text;

-- Legacy rows that used status = 'suspended' (only approved vendors could be suspended).
update public.vendors
   set suspended = true, suspension_reason = rejection_reason, rejection_reason = null, status = 'approved'
 where status = 'suspended';
-- The enum value 'suspended' stays in the type (Postgres cannot drop enum values) but is no longer used.

-- A vendor is active when verified, not suspended as a business, and the account is not suspended.
create or replace function private.vendor_is_active(p_vendor uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.vendors v join public.profiles p on p.id = v.id
    where v.id = p_vendor and v.status = 'approved' and not v.suspended and not p.suspended)
$$;

create or replace function private.is_approved_vendor() returns boolean
language sql stable security definer set search_path = '' as $$
  select private.vendor_is_active(auth.uid())
$$;

-- One enforcement point for every function: account suspended OR vendor suspended = blocked.
create or replace function private.require_active(p_role public.user_role default null) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v public.profiles;
begin
  if v_uid is null then raise exception 'Please sign in'; end if;
  select * into v from public.profiles where id = v_uid;
  if not found then raise exception 'Account not found'; end if;
  if v.suspended then raise exception 'This account is suspended'; end if;
  if v.role = 'vendor' and exists (select 1 from public.vendors where id = v_uid and suspended) then
    raise exception 'Your vendor account is suspended';
  end if;
  if p_role is not null and v.role <> p_role then raise exception 'Not allowed for this account type'; end if;
  return v_uid;
end $$;

create or replace function private.require_approved_vendor() returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := private.require_active('vendor');
begin
  if not private.vendor_is_active(v_uid) then raise exception 'Your vendor account is not approved yet'; end if;
  return v_uid;
end $$;

-- Visibility and write policies use the single definition of "active vendor".
drop policy if exists vendors_read_public on public.vendors;
create policy vendors_read_public on public.vendors for select to anon, authenticated
  using (private.vendor_is_active(id));

drop policy if exists vendors_owner_update on public.vendors;
create policy vendors_owner_update on public.vendors for update
  using (id = auth.uid() and not suspended and not private.is_suspended())
  with check (id = auth.uid() and not suspended and not private.is_suspended());

drop policy if exists vservices_read on public.vendor_services;
create policy vservices_read on public.vendor_services for select
  using (vendor_id = auth.uid() or private.is_admin() or private.vendor_is_active(vendor_id));
drop policy if exists vhours_read on public.vendor_hours;
create policy vhours_read on public.vendor_hours for select
  using (vendor_id = auth.uid() or private.is_admin() or private.vendor_is_active(vendor_id));

grant execute on function private.vendor_is_active(uuid) to anon, authenticated;

create or replace function public.admin_set_vendor_suspension(p_vendor uuid, p_suspend boolean, p_reason text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_admin uuid := private.require_active('admin'); v public.vendors;
begin
  select * into v from public.vendors where id = p_vendor for update;
  if not found then raise exception 'Vendor not found'; end if;
  if p_suspend then
    if v.status <> 'approved' then raise exception 'Only approved vendors can be suspended'; end if;
    if v.suspended then raise exception 'Vendor is already suspended'; end if;
    if length(trim(coalesce(p_reason,''))) < 5 then raise exception 'Give a reason'; end if;
    update public.vendors set suspended = true, suspension_reason = trim(p_reason) where id = p_vendor;
    perform private.notify(p_vendor, 'Account suspended', trim(p_reason), '/vendor');
  else
    if not v.suspended then raise exception 'Vendor is not suspended'; end if;
    update public.vendors set suspended = false, suspension_reason = null where id = p_vendor;
    perform private.notify(p_vendor, 'Account reinstated', 'Your vendor account is active again.', '/vendor');
  end if;
  perform private.log_audit(v_admin, case when p_suspend then 'vendor_suspend' else 'vendor_reinstate' end, 'vendor', p_vendor::text, jsonb_build_object('reason', p_reason));
end $$;

-- Account suspension only touches the account. It never changes the vendor's own state.
create or replace function public.admin_set_user_suspension(p_user uuid, p_suspend boolean, p_reason text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_admin uuid := private.require_active('admin'); p public.profiles;
begin
  select * into p from public.profiles where id = p_user for update;
  if not found then raise exception 'User not found'; end if;
  if p.role = 'admin' then raise exception 'Admins cannot be suspended here'; end if;
  if p_suspend and length(trim(coalesce(p_reason,''))) < 5 then raise exception 'Give a reason'; end if;
  update public.profiles set suspended = p_suspend where id = p_user;
  perform private.log_audit(v_admin, case when p_suspend then 'user_suspend' else 'user_reinstate' end, 'user', p_user::text, jsonb_build_object('reason', p_reason));
end $$;

-- Suspended accounts cannot touch notifications either.
drop policy if exists notif_update_own on public.notifications;
create policy notif_update_own on public.notifications for update
  using (user_id = auth.uid() and not private.is_suspended())
  with check (user_id = auth.uid() and not private.is_suspended());

alter function private.naira(int) set search_path = '';

-- ===================== D. CONTACT PRIVACY ================================
create table if not exists public.profile_contacts (
  id uuid primary key references public.profiles(id) on delete cascade,
  phone text check (phone is null or length(phone) between 7 and 20)
);
insert into public.profile_contacts (id, phone)
  select id, phone from public.profiles where phone is not null and length(phone) between 7 and 20
  on conflict do nothing;
alter table public.profiles drop column if exists phone;

alter table public.profile_contacts enable row level security;
revoke all on public.profile_contacts from anon, authenticated;
grant select on public.profile_contacts to authenticated;
grant insert (id, phone), update (phone) on public.profile_contacts to authenticated;

-- You see your own number. The other party sees it only once a price is agreed. Admins see all.
create policy contacts_read on public.profile_contacts for select using (
  id = auth.uid() or private.is_admin()
  or exists (select 1 from public.bookings b
             where b.status in ('agreed','paid','complete','disputed','released','refunded')
               and ((b.customer_id = profile_contacts.id and b.vendor_id = auth.uid())
                 or (b.vendor_id = profile_contacts.id and b.customer_id = auth.uid())))
);
create policy contacts_insert_own on public.profile_contacts for insert
  with check (id = auth.uid() and not private.is_suspended());
create policy contacts_update_own on public.profile_contacts for update
  using (id = auth.uid() and not private.is_suspended())
  with check (id = auth.uid() and not private.is_suspended());

-- ===================== E. REAL 24-HOUR WINDOWS ===========================
alter table public.bookings add column if not exists respond_by timestamptz;   -- vendor reply, or customer answer to a counter
alter table public.bookings add column if not exists quoted_at timestamptz;
alter table public.bookings add column if not exists agreed_at timestamptz;
alter table public.bookings add column if not exists pay_by timestamptz;       -- agreed_at + 24h

update public.bookings set respond_by = created_at + interval '24 hours'
 where status in ('requested','quoted') and respond_by is null;
update public.bookings set agreed_at = coalesce(agreed_at, now()), pay_by = now() + interval '24 hours'
 where status = 'agreed' and pay_by is null;

create index if not exists bookings_respond_idx on public.bookings(respond_by) where status in ('requested','quoted');
create index if not exists bookings_pay_by_idx on public.bookings(pay_by) where status = 'agreed';

create or replace function public.create_booking(
  p_vendor uuid, p_service text, p_description text, p_address text, p_when timestamptz, p_offer int
) returns bigint language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := private.require_active('customer'); v_id bigint;
begin
  if not private.vendor_is_active(p_vendor) then raise exception 'This vendor is not available'; end if;
  if length(trim(coalesce(p_service,''))) < 2 then raise exception 'Choose a service'; end if;
  if length(trim(coalesce(p_description,''))) < 10 then raise exception 'Describe the problem (at least 10 characters)'; end if;
  if length(trim(coalesce(p_address,''))) < 5 then raise exception 'Enter the address'; end if;
  if p_offer is null or p_offer <= 0 then raise exception 'Enter your offer'; end if;
  if p_when is null or p_when < now() then raise exception 'Pick a date and time in the future'; end if;

  insert into public.bookings (customer_id, vendor_id, service_name, description, address, scheduled_for, offer, respond_by)
  values (v_uid, p_vendor, trim(p_service), trim(p_description), trim(p_address), p_when, p_offer, now() + interval '24 hours')
  returning id into v_id;

  perform private.sys_msg(v_id, 'Request sent. You can chat freely here once you agree on a price.');
  insert into public.messages (booking_id, sender_id, kind, amount, body) values (v_id, v_uid, 'offer', p_offer, trim(p_description));
  perform private.notify(p_vendor, 'New request #' || v_id, 'A customer offered ' || private.naira(p_offer) || ' for ' || trim(p_service) || '. Reply within 24 hours.', '/bookings/' || v_id);
  return v_id;
end $$;

create or replace function public.vendor_accept_offer(p_booking bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := private.require_approved_vendor(); b public.bookings;
begin
  select * into b from public.bookings where id = p_booking for update;
  if not found or b.vendor_id <> v_uid then raise exception 'Booking not found'; end if;
  if b.status <> 'requested' then raise exception 'This request can no longer be accepted'; end if;
  if b.respond_by < now() then raise exception 'This request has expired'; end if;
  update public.bookings set agreed_price = b.offer, fee = private.calc_fee(b.offer), status = 'agreed',
         agreed_at = now(), pay_by = now() + interval '24 hours', respond_by = null where id = b.id;
  perform private.sys_msg(b.id, 'Price agreed at ' || private.naira(b.offer) || '. The customer has 24 hours to pay. Chat is open.');
  perform private.notify(b.customer_id, 'Price agreed for #' || b.id, 'Pay within 24 hours to keep your slot.', '/bookings/' || b.id);
end $$;

create or replace function public.vendor_counter_offer(p_booking bigint, p_quote int, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := private.require_approved_vendor(); b public.bookings;
begin
  select * into b from public.bookings where id = p_booking for update;
  if not found or b.vendor_id <> v_uid then raise exception 'Booking not found'; end if;
  if b.status <> 'requested' then raise exception 'You can only counter once, before the customer replies'; end if;
  if b.respond_by < now() then raise exception 'This request has expired'; end if;
  if p_quote is null or p_quote <= 0 or p_quote = b.offer then raise exception 'Enter a price different from the customer''s offer'; end if;
  update public.bookings set quote = p_quote, quote_note = nullif(trim(p_note),''), status = 'quoted',
         quoted_at = now(), respond_by = now() + interval '24 hours' where id = b.id;
  insert into public.messages (booking_id, sender_id, kind, amount, body) values (b.id, v_uid, 'counter', p_quote, nullif(trim(p_note),''));
  perform private.notify(b.customer_id, 'Counter offer for #' || b.id, 'The vendor suggests ' || private.naira(p_quote) || '. Reply within 24 hours.', '/bookings/' || b.id);
end $$;

create or replace function public.customer_respond_quote(p_booking bigint, p_accept boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := private.require_active('customer'); b public.bookings;
begin
  select * into b from public.bookings where id = p_booking for update;
  if not found or b.customer_id <> v_uid then raise exception 'Booking not found'; end if;
  if b.status <> 'quoted' then raise exception 'There is no counter offer to answer'; end if;
  if b.respond_by < now() then raise exception 'This counter offer has expired'; end if;
  if p_accept then
    if not private.vendor_is_active(b.vendor_id) then raise exception 'This vendor is not available'; end if;
    update public.bookings set agreed_price = b.quote, fee = private.calc_fee(b.quote), status = 'agreed',
           agreed_at = now(), pay_by = now() + interval '24 hours', respond_by = null where id = b.id;
    perform private.sys_msg(b.id, 'Price agreed at ' || private.naira(b.quote) || '. The customer has 24 hours to pay. Chat is open.');
    perform private.notify(b.vendor_id, 'Counter accepted for #' || b.id, 'Waiting for the customer to pay.', '/bookings/' || b.id);
  else
    update public.bookings set status = 'declined', decline_reason = 'Customer declined the counter offer', respond_by = null where id = b.id;
    perform private.sys_msg(b.id, 'The customer declined the counter offer.');
    perform private.notify(b.vendor_id, 'Counter declined for #' || b.id, 'The customer did not accept your price.', '/bookings/' || b.id);
  end if;
end $$;

create or replace function public.prepare_payment(p_booking bigint)
returns table (out_tx_ref text, out_amount int)
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := private.require_active('customer'); b public.bookings; v_ref text;
begin
  select * into b from public.bookings where id = p_booking for update;
  if not found or b.customer_id <> v_uid then raise exception 'Booking not found'; end if;
  if b.status <> 'agreed' then raise exception 'This booking is not ready for payment'; end if;
  if b.pay_by is not null and b.pay_by < now() then raise exception 'The payment window has expired'; end if;
  if not private.vendor_is_active(b.vendor_id) then raise exception 'This vendor is not available'; end if;
  v_ref := coalesce(b.flw_tx_ref, 'ST-' || b.id || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 12));
  update public.bookings set flw_tx_ref = v_ref where id = b.id;
  return query select v_ref, b.agreed_price + b.fee;
end $$;

-- service_role only (run hourly). Three kinds of expiry, each with its own message.
create or replace function public.expire_stale_requests() returns int
language plpgsql security definer set search_path = '' as $$
declare r record; n int := 0;
begin
  for r in select id, customer_id, vendor_id, status from public.bookings
           where (status in ('requested','quoted') and respond_by < now())
              or (status = 'agreed' and pay_by < now())
           for update skip locked loop
    update public.bookings set status = 'expired' where id = r.id;
    if r.status = 'requested' then
      perform private.sys_msg(r.id, 'This request expired because the vendor did not reply within 24 hours.');
      perform private.notify(r.customer_id, 'Request #' || r.id || ' expired', 'The vendor did not reply in time. You can send a new request.', '/bookings/' || r.id);
    elsif r.status = 'quoted' then
      perform private.sys_msg(r.id, 'This request expired because the counter offer was not answered within 24 hours.');
      perform private.notify(r.vendor_id, 'Request #' || r.id || ' expired', 'The customer did not answer your counter offer in time.', '/bookings/' || r.id);
      perform private.notify(r.customer_id, 'Request #' || r.id || ' expired', 'You did not answer the counter offer in time.', '/bookings/' || r.id);
    else
      perform private.sys_msg(r.id, 'This booking expired because payment was not made within 24 hours of agreeing the price.');
      perform private.notify(r.customer_id, 'Booking #' || r.id || ' expired', 'Payment was not made within 24 hours. You can send a new request.', '/bookings/' || r.id);
      perform private.notify(r.vendor_id, 'Booking #' || r.id || ' expired', 'The customer did not pay in time.', '/bookings/' || r.id);
    end if;
    n := n + 1;
  end loop;
  return n;
end $$;

-- ===================== C. PAYMENT IDEMPOTENCY ============================
-- Safe on databases that already hold older payment rows with a missing transaction id.
update public.payments set flw_tx_id = 'legacy-' || id::text where flw_tx_id is null or length(trim(flw_tx_id)) = 0;
alter table public.payments alter column flw_tx_id set not null;
alter table public.payments drop constraint if exists payments_ids_nonblank;
alter table public.payments add constraint payments_ids_nonblank
  check (length(trim(flw_tx_id)) > 0 and length(trim(tx_ref)) > 0);

-- service_role only. Returns one of:
--   paid, already_processed, amount_mismatch, not_payable, duplicate_payment,
--   transaction_reused, previously_rejected, missing_transaction_id, unknown_reference
-- A transaction id is single-use across ALL bookings and ALL statuses.
create or replace function public.record_verified_payment(
  p_tx_ref text, p_flw_tx_id text, p_amount numeric, p_currency text, p_raw jsonb default null
) returns text language plpgsql security definer set search_path = '' as $$
declare b public.bookings; v_expected int; v_old public.payments;
begin
  if coalesce(trim(p_flw_tx_id), '') = '' then return 'missing_transaction_id'; end if;
  if coalesce(trim(p_tx_ref), '') = '' then return 'unknown_reference'; end if;

  select * into b from public.bookings where flw_tx_ref = p_tx_ref for update;
  if not found then return 'unknown_reference'; end if;

  -- Any earlier record of this transaction id, whatever its status.
  select * into v_old from public.payments where flw_tx_id = p_flw_tx_id;
  if found then
    if v_old.booking_id <> b.id or v_old.tx_ref <> p_tx_ref then
      perform private.notify_admins('Payment reference reused', 'Transaction ' || p_flw_tx_id || ' was already used for booking #' || v_old.booking_id || ' and was presented for booking #' || b.id || '.', '/admin/bookings');
      return 'transaction_reused';
    end if;
    return case when v_old.status = 'success' then 'already_processed' else 'previously_rejected' end;
  end if;

  v_expected := coalesce(b.agreed_price, 0) + coalesce(b.fee, 0);
  if upper(coalesce(p_currency, '')) <> 'NGN' or p_amount <> v_expected then
    insert into public.payments (booking_id, tx_ref, flw_tx_id, amount, currency, status, raw)
    values (b.id, p_tx_ref, p_flw_tx_id, p_amount, coalesce(p_currency, '?'), 'rejected', p_raw);
    perform private.notify_admins('Payment amount mismatch', 'Booking #' || b.id || ': received ' || p_amount || ' ' || coalesce(p_currency, '?') || ', expected ' || v_expected || ' NGN.', '/admin/bookings');
    return 'amount_mismatch';
  end if;

  if b.status <> 'agreed' then
    -- Money arrived that the booking cannot accept. Keep a record and let an admin refund it.
    insert into public.payments (booking_id, tx_ref, flw_tx_id, amount, currency, status, raw)
    values (b.id, p_tx_ref, p_flw_tx_id, p_amount, 'NGN', 'needs_review', p_raw);
    perform private.notify_admins('Payment needs review', 'Booking #' || b.id || ' is ' || b.status || ' but a payment arrived. Refund or fix manually.', '/admin/bookings');
    return case when b.status = 'paid' then 'duplicate_payment' else 'not_payable' end;
  end if;

  -- Plain insert (no ON CONFLICT): if it fails, the whole function fails and nothing is marked paid.
  insert into public.payments (booking_id, tx_ref, flw_tx_id, amount, currency, status, raw)
  values (b.id, p_tx_ref, p_flw_tx_id, p_amount, 'NGN', 'success', p_raw);
  update public.bookings set status = 'paid', paid_at = now() where id = b.id;
  perform private.sys_msg(b.id, 'Payment received. ServiTrust is holding it until the job is confirmed.');
  perform private.notify(b.customer_id, 'Payment received for #' || b.id, 'Your payment is held safely until you confirm the job.', '/bookings/' || b.id);
  perform private.notify(b.vendor_id, 'Payment received for #' || b.id, 'You can start the job. Mark it complete when done.', '/bookings/' || b.id);
  return 'paid';
end $$;

-- ===================== F. PAYOUTS AND REFUNDS ============================
alter table public.bookings add column if not exists payout_ref text;
alter table public.bookings add column if not exists payout_at timestamptz;
alter table public.bookings add column if not exists refund_ref text;
alter table public.bookings add column if not exists refund_at timestamptz;

drop function if exists public.mark_payout(bigint, text);
drop function if exists public.mark_refund(bigint, text);

-- service_role only. Idempotent: repeating the same status is a no-op.
-- Allowed: pending -> paid | failed, failed -> pending. 'paid' is final and needs a reference.
create or replace function public.mark_payout(p_booking bigint, p_status text, p_ref text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare b public.bookings;
begin
  if p_status not in ('pending','paid','failed') then raise exception 'Bad payout status'; end if;
  if p_status = 'paid' and coalesce(trim(p_ref), '') = '' then raise exception 'A payout reference is required'; end if;
  select * into b from public.bookings where id = p_booking for update;
  if not found or b.status <> 'released' then raise exception 'Booking is not released'; end if;
  if b.payout_status = p_status then return; end if;
  if not ((b.payout_status = 'pending' and p_status in ('paid','failed')) or (b.payout_status = 'failed' and p_status = 'pending')) then
    raise exception 'Invalid payout change: % to %', b.payout_status, p_status;
  end if;
  update public.bookings set payout_status = p_status, payout_ref = coalesce(nullif(trim(p_ref),''), payout_ref),
         payout_at = case when p_status = 'paid' then now() else payout_at end where id = b.id;
  perform private.log_audit(null, 'payout_' || p_status, 'booking', p_booking::text, jsonb_build_object('reference', p_ref));
  if p_status = 'paid' then
    perform private.notify(b.vendor_id, 'Payout sent for #' || p_booking, 'Your earnings are on their way.', '/vendor/earnings');
  elsif p_status = 'failed' then
    perform private.notify_admins('Payout failed', 'Booking #' || p_booking || ' payout failed. Retry it.', '/admin/bookings');
  end if;
end $$;

create or replace function public.mark_refund(p_booking bigint, p_status text, p_ref text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare b public.bookings;
begin
  if p_status not in ('pending','refunded','failed') then raise exception 'Bad refund status'; end if;
  if p_status = 'refunded' and coalesce(trim(p_ref), '') = '' then raise exception 'A refund reference is required'; end if;
  select * into b from public.bookings where id = p_booking for update;
  if not found or b.status <> 'refunded' then raise exception 'Booking is not refunded'; end if;
  if b.refund_status = p_status then return; end if;
  if not ((b.refund_status = 'pending' and p_status in ('refunded','failed')) or (b.refund_status = 'failed' and p_status = 'pending')) then
    raise exception 'Invalid refund change: % to %', b.refund_status, p_status;
  end if;
  update public.bookings set refund_status = p_status, refund_ref = coalesce(nullif(trim(p_ref),''), refund_ref),
         refund_at = case when p_status = 'refunded' then now() else refund_at end where id = b.id;
  perform private.log_audit(null, 'refund_' || p_status, 'booking', p_booking::text, jsonb_build_object('reference', p_ref));
  if p_status = 'refunded' then
    perform private.notify(b.customer_id, 'Refund sent for #' || p_booking, 'Your refund has been issued.', '/bookings/' || p_booking);
  elsif p_status = 'failed' then
    perform private.notify_admins('Refund failed', 'Booking #' || p_booking || ' refund failed. Retry it.', '/admin/bookings');
  end if;
end $$;

-- Second line of defence: status moves (now including agreed -> expired) and payout/refund moves.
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
  public.admin_resolve_dispute(uuid, text, text)
to authenticated;
grant execute on all functions in schema public to service_role;
