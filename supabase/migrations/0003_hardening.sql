-- ServiTrust 0003: hardening. Run after 0001 and 0002.
-- Safe whether or not 0001/0002 were applied earlier: never edit an applied migration,
-- add a new numbered one instead.
--
-- What this does
--  1. Moves internal helper functions to a `private` schema (not exposed through the API)
--     and gives every function an EMPTY search_path with fully qualified names.
--  2. Clients can call only the public.* functions that are meant for them.
--  3. Pending vendors can edit their profile only. Services and hours need approval.
--  4. Suspended accounts cannot write anything. Suspending a vendor's account also hides
--     the vendor and blocks new bookings with them.
--  5. A trigger enforces valid booking status changes and freezes offer, counter and
--     agreed price, as a second line of defence behind the functions.
--  6. Opening hours validation and missing indexes.

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to service_role;

-- 1. Move internal helpers (policies and triggers keep working: they reference by id)
alter function public.fee_percent() set schema private;
alter function public.calc_fee(int) set schema private;
alter function public.naira(int) set schema private;
alter function public.notify(uuid, text, text, text) set schema private;
alter function public.notify_admins(text, text, text) set schema private;
alter function public.log_audit(uuid, text, text, text, jsonb) set schema private;
alter function public.sys_msg(bigint, text) set schema private;
alter function public.require_active(public.user_role) set schema private;
alter function public.require_approved_vendor() set schema private;
alter function public.trg_notify_new_message() set schema private;
alter function public.has_role(public.user_role) set schema private;
alter function public.is_admin() set schema private;
alter function public.is_suspended() set schema private;
alter function public.handle_new_user() set schema private;

-- Hardened helpers used by RLS policies
create or replace function private.has_role(r public.user_role) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = r)
$$;

create or replace function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
$$;

create or replace function private.is_suspended() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select suspended from public.profiles where id = auth.uid()), true)
$$;

create or replace function private.is_approved_vendor() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.vendors where id = auth.uid() and status = 'approved')
$$;

create or replace function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, role, full_name)
  values (
    new.id,
    case when new.raw_user_meta_data->>'role' = 'vendor' then 'vendor'::public.user_role else 'customer'::public.user_role end,
    left(coalesce(new.raw_user_meta_data->>'full_name', ''), 120)
  );
  return new;
end $$;

-- 3 and 4. Policies
drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles for update
  using (id = auth.uid() and not private.is_suspended())
  with check (id = auth.uid() and not private.is_suspended());

drop policy if exists vendors_owner_update on public.vendors;
create policy vendors_owner_update on public.vendors for update
  using (id = auth.uid() and not private.is_suspended())
  with check (id = auth.uid() and not private.is_suspended());

drop policy if exists vservices_owner_ins on public.vendor_services;
drop policy if exists vservices_owner_upd on public.vendor_services;
drop policy if exists vservices_owner_del on public.vendor_services;
create policy vservices_owner_ins on public.vendor_services for insert
  with check (vendor_id = auth.uid() and private.is_approved_vendor() and not private.is_suspended());
create policy vservices_owner_upd on public.vendor_services for update
  using (vendor_id = auth.uid() and private.is_approved_vendor() and not private.is_suspended())
  with check (vendor_id = auth.uid() and private.is_approved_vendor() and not private.is_suspended());
create policy vservices_owner_del on public.vendor_services for delete
  using (vendor_id = auth.uid() and private.is_approved_vendor() and not private.is_suspended());

drop policy if exists vhours_owner_ins on public.vendor_hours;
drop policy if exists vhours_owner_upd on public.vendor_hours;
drop policy if exists vhours_owner_del on public.vendor_hours;
create policy vhours_owner_ins on public.vendor_hours for insert
  with check (vendor_id = auth.uid() and private.is_approved_vendor() and not private.is_suspended());
create policy vhours_owner_upd on public.vendor_hours for update
  using (vendor_id = auth.uid() and private.is_approved_vendor() and not private.is_suspended())
  with check (vendor_id = auth.uid() and private.is_approved_vendor() and not private.is_suspended());
create policy vhours_owner_del on public.vendor_hours for delete
  using (vendor_id = auth.uid() and private.is_approved_vendor() and not private.is_suspended());

-- 6. Validation and indexes
alter table public.vendor_hours drop constraint if exists vendor_hours_valid;
alter table public.vendor_hours add constraint vendor_hours_valid
  check ((opens is null) = (closes is null) and (opens is null or opens < closes));

create index if not exists vendor_services_vendor_idx on public.vendor_services(vendor_id);
create index if not exists vendors_status_category_idx on public.vendors(status, category_id);
create index if not exists reviews_vendor_idx on public.reviews(vendor_id);
create index if not exists reviews_customer_idx on public.reviews(customer_id);
create index if not exists payments_booking_idx on public.payments(booking_id);
create index if not exists disputes_booking_idx on public.disputes(booking_id);
create index if not exists audit_created_idx on public.audit_log(created_at desc);
create index if not exists bookings_due_idx on public.bookings(confirm_by) where status = 'complete';

-- 5. Second line of defence on bookings: only valid status moves; terms are frozen.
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
    or (old.status = 'agreed'    and new.status = 'paid')
    or (old.status = 'paid'      and new.status in ('complete','disputed'))
    or (old.status = 'complete'  and new.status in ('released','disputed'))
    or (old.status = 'disputed'  and new.status in ('released','refunded'))
  ) then
    raise exception 'Invalid booking status change: % to %', old.status, new.status;
  end if;
  return new;
end $$;
drop trigger if exists bookings_guard on public.bookings;
create trigger bookings_guard before update on public.bookings
  for each row execute function private.guard_booking_update();

-- 4. Suspending an account also hides a vendor and blocks bookings with them.
create or replace function public.admin_set_user_suspension(p_user uuid, p_suspend boolean, p_reason text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_admin uuid := private.require_active('admin'); p public.profiles;
begin
  select * into p from public.profiles where id = p_user for update;
  if not found then raise exception 'User not found'; end if;
  if p.role = 'admin' then raise exception 'Admins cannot be suspended here'; end if;
  if p_suspend and length(trim(coalesce(p_reason,''))) < 5 then raise exception 'Give a reason'; end if;
  update public.profiles set suspended = p_suspend where id = p_user;
  if p.role = 'vendor' then
    if p_suspend then
      update public.vendors set status = 'suspended', rejection_reason = trim(p_reason) where id = p_user and status = 'approved';
    else
      update public.vendors set status = 'approved', rejection_reason = null where id = p_user and status = 'suspended';
    end if;
  end if;
  perform private.log_audit(v_admin, case when p_suspend then 'user_suspend' else 'user_reinstate' end, 'user', p_user::text, jsonb_build_object('reason', p_reason));
end $$;

-- 1. Hardened versions of every function from 0002 (empty search_path, qualified names)
create or replace function private.fee_percent() returns int
language sql stable security definer set search_path = '' as $$
  select coalesce((select value::int from public.settings where key = 'service_fee_percent'), 10)
$$;
create or replace function private.calc_fee(p_price int) returns int
language sql stable set search_path = '' as $$
  select round(p_price * private.fee_percent() / 100.0)::int
$$;
create or replace function private.naira(p int) returns text
language sql immutable as $$ select '₦' || to_char(p, 'FM999,999,999') $$;
create or replace function private.notify(p_user uuid, p_title text, p_body text, p_link text default null)
returns void language sql security definer set search_path = '' as $$
  insert into public.notifications (user_id, title, body, link) values (p_user, p_title, p_body, p_link)
$$;
create or replace function private.notify_admins(p_title text, p_body text, p_link text default null)
returns void language sql security definer set search_path = '' as $$
  insert into public.notifications (user_id, title, body, link)
  select id, p_title, p_body, p_link from public.profiles where role = 'admin'
$$;
create or replace function private.log_audit(p_actor uuid, p_action text, p_type text, p_id text, p_detail jsonb default null)
returns void language sql security definer set search_path = '' as $$
  insert into public.audit_log (actor_id, action, target_type, target_id, detail) values (p_actor, p_action, p_type, p_id, p_detail)
$$;
create or replace function private.sys_msg(p_booking bigint, p_text text)
returns void language sql security definer set search_path = '' as $$
  insert into public.messages (booking_id, sender_id, kind, body) values (p_booking, null, 'system', p_text)
$$;
create or replace function private.require_active(p_role public.user_role default null) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v public.profiles;
begin
  if v_uid is null then raise exception 'Please sign in'; end if;
  select * into v from public.profiles where id = v_uid;
  if not found then raise exception 'Account not found'; end if;
  if v.suspended then raise exception 'This account is suspended'; end if;
  if p_role is not null and v.role <> p_role then raise exception 'Not allowed for this account type'; end if;
  return v_uid;
end $$;
create or replace function private.require_approved_vendor() returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := private.require_active('vendor');
begin
  if not exists (select 1 from public.vendors where id = v_uid and status = 'approved') then
    raise exception 'Your vendor account is not approved yet';
  end if;
  return v_uid;
end $$;
create or replace function public.submit_vendor_for_review() returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := private.require_active('vendor'); v public.vendors;
begin
  select * into v from public.vendors where id = v_uid for update;
  if not found then raise exception 'Complete your vendor profile first'; end if;
  if v.status not in ('pending','rejected') then raise exception 'Nothing to submit'; end if;
  if v.category_id is null or coalesce(trim(v.bio),'') = '' or coalesce(trim(v.city),'') = '' then
    raise exception 'Add your category, city and a short bio before submitting';
  end if;
  update public.vendors set status = 'pending', rejection_reason = null, submitted_at = now() where id = v_uid;
  perform private.notify_admins('Vendor awaiting verification', v.business_name || ' submitted their profile.', '/admin/verification');
end $$;
create or replace function public.admin_review_vendor(p_vendor uuid, p_decision text, p_reason text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_admin uuid := private.require_active('admin'); v public.vendors;
begin
  if p_decision not in ('approve','reject') then raise exception 'Decision must be approve or reject'; end if;
  select * into v from public.vendors where id = p_vendor for update;
  if not found then raise exception 'Vendor not found'; end if;
  if v.status not in ('pending','rejected') then raise exception 'This vendor is not waiting for review'; end if;
  if p_decision = 'reject' and length(trim(coalesce(p_reason,''))) < 5 then
    raise exception 'Give the vendor a reason (at least 5 characters)';
  end if;

  if p_decision = 'approve' then
    update public.vendors set status = 'approved', rejection_reason = null, reviewed_at = now(), reviewed_by = v_admin where id = p_vendor;
    perform private.notify(p_vendor, 'You are approved', 'Your vendor account is verified. You can now receive requests.', '/vendor');
  else
    update public.vendors set status = 'rejected', rejection_reason = trim(p_reason), reviewed_at = now(), reviewed_by = v_admin where id = p_vendor;
    perform private.notify(p_vendor, 'Your application needs changes', trim(p_reason), '/vendor/profile');
  end if;
  perform private.log_audit(v_admin, 'vendor_' || p_decision, 'vendor', p_vendor::text, jsonb_build_object('reason', p_reason));
end $$;
create or replace function public.admin_set_vendor_suspension(p_vendor uuid, p_suspend boolean, p_reason text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_admin uuid := private.require_active('admin'); v public.vendors;
begin
  select * into v from public.vendors where id = p_vendor for update;
  if not found then raise exception 'Vendor not found'; end if;
  if p_suspend then
    if v.status <> 'approved' then raise exception 'Only approved vendors can be suspended'; end if;
    if length(trim(coalesce(p_reason,''))) < 5 then raise exception 'Give a reason'; end if;
    update public.vendors set status = 'suspended', rejection_reason = trim(p_reason) where id = p_vendor;
    perform private.notify(p_vendor, 'Account suspended', trim(p_reason), '/vendor');
  else
    if v.status <> 'suspended' then raise exception 'Vendor is not suspended'; end if;
    update public.vendors set status = 'approved', rejection_reason = null where id = p_vendor;
    perform private.notify(p_vendor, 'Account reinstated', 'Your vendor account is active again.', '/vendor');
  end if;
  perform private.log_audit(v_admin, case when p_suspend then 'vendor_suspend' else 'vendor_reinstate' end, 'vendor', p_vendor::text, jsonb_build_object('reason', p_reason));
end $$;
create or replace function public.create_booking(
  p_vendor uuid, p_service text, p_description text, p_address text, p_when timestamptz, p_offer int
) returns bigint language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := private.require_active('customer'); v_id bigint; v_name text;
begin
  select business_name into v_name from public.vendors where id = p_vendor and status = 'approved';
  if not found then raise exception 'This vendor is not available'; end if;
  if length(trim(coalesce(p_service,''))) < 2 then raise exception 'Choose a service'; end if;
  if length(trim(coalesce(p_description,''))) < 10 then raise exception 'Describe the problem (at least 10 characters)'; end if;
  if length(trim(coalesce(p_address,''))) < 5 then raise exception 'Enter the address'; end if;
  if p_offer is null or p_offer <= 0 then raise exception 'Enter your offer'; end if;
  if p_when is null or p_when < now() then raise exception 'Pick a date and time in the future'; end if;

  insert into public.bookings (customer_id, vendor_id, service_name, description, address, scheduled_for, offer)
  values (v_uid, p_vendor, trim(p_service), trim(p_description), trim(p_address), p_when, p_offer)
  returning id into v_id;

  perform private.sys_msg(v_id, 'Request sent. You can chat freely here once you agree on a price.');
  insert into public.messages (booking_id, sender_id, kind, amount, body) values (v_id, v_uid, 'offer', p_offer, trim(p_description));
  perform private.notify(p_vendor, 'New request #' || v_id, 'A customer offered ' || private.naira(p_offer) || ' for ' || trim(p_service) || '.', '/bookings/' || v_id);
  return v_id;
end $$;
create or replace function public.vendor_accept_offer(p_booking bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := private.require_approved_vendor(); b public.bookings;
begin
  select * into b from public.bookings where id = p_booking for update;
  if not found or b.vendor_id <> v_uid then raise exception 'Booking not found'; end if;
  if b.status <> 'requested' then raise exception 'This request can no longer be accepted'; end if;
  update public.bookings set agreed_price = b.offer, fee = private.calc_fee(b.offer), status = 'agreed' where id = b.id;
  perform private.sys_msg(b.id, 'Price agreed at ' || private.naira(b.offer) || '. The customer can now pay. Chat is open.');
  perform private.notify(b.customer_id, 'Price agreed for #' || b.id, 'Pay within 24 hours to keep your slot.', '/bookings/' || b.id);
end $$;
create or replace function public.vendor_counter_offer(p_booking bigint, p_quote int, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := private.require_approved_vendor(); b public.bookings;
begin
  select * into b from public.bookings where id = p_booking for update;
  if not found or b.vendor_id <> v_uid then raise exception 'Booking not found'; end if;
  if b.status <> 'requested' then raise exception 'You can only counter once, before the customer replies'; end if;
  if p_quote is null or p_quote <= 0 or p_quote = b.offer then raise exception 'Enter a price different from the customer''s offer'; end if;
  update public.bookings set quote = p_quote, quote_note = nullif(trim(p_note),''), status = 'quoted' where id = b.id;
  insert into public.messages (booking_id, sender_id, kind, amount, body) values (b.id, v_uid, 'counter', p_quote, nullif(trim(p_note),''));
  perform private.notify(b.customer_id, 'Counter offer for #' || b.id, 'The vendor suggests ' || private.naira(p_quote) || '.', '/bookings/' || b.id);
end $$;
create or replace function public.vendor_decline_request(p_booking bigint, p_reason text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := private.require_active('vendor'); b public.bookings;
begin
  select * into b from public.bookings where id = p_booking for update;
  if not found or b.vendor_id <> v_uid then raise exception 'Booking not found'; end if;
  if b.status <> 'requested' then raise exception 'This request can no longer be declined'; end if;
  update public.bookings set status = 'declined', decline_reason = nullif(trim(p_reason),'') where id = b.id;
  perform private.sys_msg(b.id, 'The vendor declined this request.' || coalesce(' Reason: ' || nullif(trim(p_reason),''), ''));
  perform private.notify(b.customer_id, 'Request #' || b.id || ' declined', coalesce(nullif(trim(p_reason),''), 'The vendor cannot take this job.'), '/bookings/' || b.id);
end $$;
create or replace function public.customer_respond_quote(p_booking bigint, p_accept boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := private.require_active('customer'); b public.bookings;
begin
  select * into b from public.bookings where id = p_booking for update;
  if not found or b.customer_id <> v_uid then raise exception 'Booking not found'; end if;
  if b.status <> 'quoted' then raise exception 'There is no counter offer to answer'; end if;
  if p_accept then
    update public.bookings set agreed_price = b.quote, fee = private.calc_fee(b.quote), status = 'agreed' where id = b.id;
    perform private.sys_msg(b.id, 'Price agreed at ' || private.naira(b.quote) || '. The customer can now pay. Chat is open.');
    perform private.notify(b.vendor_id, 'Counter accepted for #' || b.id, 'Waiting for the customer to pay.', '/bookings/' || b.id);
  else
    update public.bookings set status = 'declined', decline_reason = 'Customer declined the counter offer' where id = b.id;
    perform private.sys_msg(b.id, 'The customer declined the counter offer.');
    perform private.notify(b.vendor_id, 'Counter declined for #' || b.id, 'The customer did not accept your price.', '/bookings/' || b.id);
  end if;
end $$;
create or replace function public.withdraw_booking(p_booking bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := private.require_active('customer'); b public.bookings;
begin
  select * into b from public.bookings where id = p_booking for update;
  if not found or b.customer_id <> v_uid then raise exception 'Booking not found'; end if;
  if b.status <> 'requested' then raise exception 'You can only withdraw before the vendor replies'; end if;
  update public.bookings set status = 'withdrawn' where id = b.id;
  perform private.sys_msg(b.id, 'The customer withdrew this request.');
  perform private.notify(b.vendor_id, 'Request #' || b.id || ' withdrawn', 'The customer withdrew their request.', '/bookings/' || b.id);
end $$;
create or replace function public.prepare_payment(p_booking bigint)
returns table (out_tx_ref text, out_amount int)
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := private.require_active('customer'); b public.bookings; v_ref text;
begin
  select * into b from public.bookings where id = p_booking for update;
  if not found or b.customer_id <> v_uid then raise exception 'Booking not found'; end if;
  if b.status <> 'agreed' then raise exception 'This booking is not ready for payment'; end if;
  v_ref := coalesce(b.flw_tx_ref, 'ST-' || b.id || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 12));
  update public.bookings set flw_tx_ref = v_ref where id = b.id;
  return query select v_ref, b.agreed_price + b.fee;
end $$;
create or replace function public.record_verified_payment(
  p_tx_ref text, p_flw_tx_id text, p_amount numeric, p_currency text, p_raw jsonb default null
) returns text language plpgsql security definer set search_path = '' as $$
declare b public.bookings; v_expected int;
begin
  select * into b from public.bookings where flw_tx_ref = p_tx_ref for update;
  if not found then return 'unknown_reference'; end if;

  if exists (select 1 from public.payments where flw_tx_id = p_flw_tx_id and status = 'success') then
    return 'already_processed';
  end if;

  v_expected := coalesce(b.agreed_price, 0) + coalesce(b.fee, 0);
  if upper(coalesce(p_currency,'')) <> 'NGN' or p_amount <> v_expected then
    insert into public.payments (booking_id, tx_ref, flw_tx_id, amount, currency, status, raw)
    values (b.id, p_tx_ref, p_flw_tx_id, p_amount, coalesce(p_currency,'?'), 'rejected', p_raw)
    on conflict (flw_tx_id) do nothing;
    perform private.notify_admins('Payment amount mismatch', 'Booking #' || b.id || ': received ' || p_amount || ' ' || coalesce(p_currency,'?') || ', expected ' || v_expected || ' NGN.', '/admin/bookings');
    return 'amount_mismatch';
  end if;

  if b.status <> 'agreed' then
    -- Money arrived but the booking can no longer take it (withdrawn, expired, or already paid).
    insert into public.payments (booking_id, tx_ref, flw_tx_id, amount, currency, status, raw)
    values (b.id, p_tx_ref, p_flw_tx_id, p_amount, upper(p_currency), 'needs_review', p_raw)
    on conflict (flw_tx_id) do nothing;
    perform private.notify_admins('Payment needs review', 'Booking #' || b.id || ' is ' || b.status || ' but a payment arrived. Refund or fix manually.', '/admin/bookings');
    return case when b.status = 'paid' then 'already_processed' else 'not_payable' end;
  end if;

  insert into public.payments (booking_id, tx_ref, flw_tx_id, amount, currency, status, raw)
  values (b.id, p_tx_ref, p_flw_tx_id, p_amount, 'NGN', 'success', p_raw)
  on conflict (flw_tx_id) do nothing;
  update public.bookings set status = 'paid', paid_at = now() where id = b.id;
  perform private.sys_msg(b.id, 'Payment received. ServiTrust is holding it until the job is confirmed.');
  perform private.notify(b.customer_id, 'Payment received for #' || b.id, 'Your payment is held safely until you confirm the job.', '/bookings/' || b.id);
  perform private.notify(b.vendor_id, 'Payment received for #' || b.id, 'You can start the job. Mark it complete when done.', '/bookings/' || b.id);
  return 'paid';
end $$;
create or replace function public.mark_payout(p_booking bigint, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_status not in ('pending','paid','failed') then raise exception 'Bad payout status'; end if;
  update public.bookings set payout_status = p_status where id = p_booking and status = 'released';
  if not found then raise exception 'Booking is not released'; end if;
  if p_status = 'paid' then
    perform private.notify((select vendor_id from public.bookings where id = p_booking), 'Payout sent for #' || p_booking, 'Your earnings are on their way.', '/vendor/earnings');
  end if;
end $$;
create or replace function public.mark_refund(p_booking bigint, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_status not in ('pending','refunded','failed') then raise exception 'Bad refund status'; end if;
  update public.bookings set refund_status = p_status where id = p_booking and status = 'refunded';
  if not found then raise exception 'Booking is not refunded'; end if;
  if p_status = 'refunded' then
    perform private.notify((select customer_id from public.bookings where id = p_booking), 'Refund sent for #' || p_booking, 'Your refund has been issued.', '/bookings/' || p_booking);
  end if;
end $$;
create or replace function public.vendor_mark_complete(p_booking bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := private.require_active('vendor'); b public.bookings;
begin
  select * into b from public.bookings where id = p_booking for update;
  if not found or b.vendor_id <> v_uid then raise exception 'Booking not found'; end if;
  if b.status <> 'paid' then raise exception 'Only a paid booking can be marked complete'; end if;
  update public.bookings set status = 'complete', completed_at = now(), confirm_by = now() + interval '24 hours' where id = b.id;
  perform private.sys_msg(b.id, 'The vendor marked the job complete. Please confirm within 24 hours, or report a problem.');
  perform private.notify(b.customer_id, 'Confirm job #' || b.id, 'Confirm within 24 hours or payment is released automatically.', '/bookings/' || b.id);
end $$;
create or replace function public.customer_confirm_job(p_booking bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := private.require_active('customer'); b public.bookings;
begin
  select * into b from public.bookings where id = p_booking for update;
  if not found or b.customer_id <> v_uid then raise exception 'Booking not found'; end if;
  if b.status <> 'complete' then raise exception 'This job is not waiting for confirmation'; end if;
  update public.bookings set status = 'released', released_at = now(), payout_status = 'pending' where id = b.id;
  perform private.sys_msg(b.id, 'Job confirmed. Payment released to the vendor.');
  perform private.notify(b.vendor_id, 'Payment released for #' || b.id, 'The customer confirmed the job. Your payout is being processed.', '/vendor/earnings');
end $$;
create or replace function public.release_due_bookings() returns int
language plpgsql security definer set search_path = '' as $$
declare r record; n int := 0;
begin
  for r in select id, vendor_id, customer_id from public.bookings
           where status = 'complete' and confirm_by < now() for update skip locked loop
    update public.bookings set status = 'released', released_at = now(), payout_status = 'pending' where id = r.id;
    perform private.sys_msg(r.id, 'No response within 24 hours, so payment was released automatically.');
    perform private.notify(r.vendor_id, 'Payment released for #' || r.id, 'Released automatically after 24 hours.', '/vendor/earnings');
    perform private.notify(r.customer_id, 'Payment released for #' || r.id, 'You did not respond within 24 hours, so the payment was released.', '/bookings/' || r.id);
    n := n + 1;
  end loop;
  return n;
end $$;
create or replace function public.expire_stale_requests() returns int
language plpgsql security definer set search_path = '' as $$
declare r record; n int := 0;
begin
  for r in select id, customer_id, vendor_id from public.bookings
           where status in ('requested','quoted') and created_at < now() - interval '24 hours' for update skip locked loop
    update public.bookings set status = 'expired' where id = r.id;
    perform private.sys_msg(r.id, 'This request expired because nobody replied within 24 hours.');
    perform private.notify(r.customer_id, 'Request #' || r.id || ' expired', 'No reply within 24 hours. You can send a new request.', '/bookings/' || r.id);
    n := n + 1;
  end loop;
  return n;
end $$;
create or replace function public.open_dispute(p_booking bigint, p_reason text, p_details text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := private.require_active(); b public.bookings; v_id uuid; v_other uuid;
begin
  select * into b from public.bookings where id = p_booking for update;
  if not found or (b.customer_id <> v_uid and b.vendor_id <> v_uid) then raise exception 'Booking not found'; end if;
  if b.status not in ('paid','complete') then raise exception 'A dispute can only be opened while payment is held'; end if;
  if length(trim(coalesce(p_reason,''))) < 3 then raise exception 'Choose a reason'; end if;

  insert into public.disputes (booking_id, opened_by, reason, details)
  values (b.id, v_uid, trim(p_reason), nullif(trim(p_details),'')) returning id into v_id;
  update public.bookings set status_before_dispute = b.status, status = 'disputed' where id = b.id;

  v_other := case when v_uid = b.customer_id then b.vendor_id else b.customer_id end;
  perform private.sys_msg(b.id, 'A dispute was opened. Payment is on hold while ServiTrust reviews it.');
  perform private.notify(v_other, 'Dispute opened for #' || b.id, 'Payment is on hold while ServiTrust reviews it.', '/bookings/' || b.id);
  perform private.notify_admins('New dispute', 'Booking #' || b.id || ': ' || trim(p_reason), '/admin/disputes');
  return v_id;
end $$;
create or replace function public.admin_resolve_dispute(p_dispute uuid, p_outcome text, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare v_admin uuid := private.require_active('admin'); d public.disputes; b public.bookings;
begin
  if p_outcome not in ('refund_customer','release_vendor') then raise exception 'Outcome must be refund_customer or release_vendor'; end if;
  select * into d from public.disputes where id = p_dispute for update;
  if not found then raise exception 'Dispute not found'; end if;
  if d.resolved_at is not null then raise exception 'Dispute already resolved'; end if;
  select * into b from public.bookings where id = d.booking_id for update;
  if b.status <> 'disputed' then raise exception 'Booking is not in dispute'; end if;

  update public.disputes set outcome = p_outcome, resolution_note = nullif(trim(p_note),''), resolved_by = v_admin, resolved_at = now() where id = d.id;
  if p_outcome = 'release_vendor' then
    update public.bookings set status = 'released', released_at = now(), payout_status = 'pending' where id = b.id;
  else
    update public.bookings set status = 'refunded', refund_status = 'pending' where id = b.id;
  end if;
  perform private.sys_msg(b.id, 'Dispute resolved: ' || case when p_outcome = 'release_vendor' then 'payment released to the vendor.' else 'customer will be refunded.' end);
  perform private.notify(b.customer_id, 'Dispute resolved for #' || b.id, case when p_outcome = 'refund_customer' then 'You will be refunded.' else 'Payment was released to the vendor.' end, '/bookings/' || b.id);
  perform private.notify(b.vendor_id, 'Dispute resolved for #' || b.id, case when p_outcome = 'release_vendor' then 'Payment was released to you.' else 'The customer will be refunded.' end, '/bookings/' || b.id);
  perform private.log_audit(v_admin, 'dispute_resolved', 'dispute', d.id::text, jsonb_build_object('booking', b.id, 'outcome', p_outcome, 'note', p_note));
end $$;
create or replace function public.submit_review(p_booking bigint, p_rating int, p_comment text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := private.require_active('customer'); b public.bookings; v_id uuid;
begin
  select * into b from public.bookings where id = p_booking;
  if not found or b.customer_id <> v_uid then raise exception 'Booking not found'; end if;
  if b.status not in ('complete','released') then raise exception 'You can review a job once it is complete'; end if;
  if p_rating is null or p_rating not between 1 and 5 then raise exception 'Rating must be 1 to 5'; end if;
  if exists (select 1 from public.reviews where booking_id = b.id) then raise exception 'You already reviewed this booking'; end if;
  insert into public.reviews (booking_id, customer_id, vendor_id, rating, comment)
  values (b.id, v_uid, b.vendor_id, p_rating, nullif(trim(p_comment),'')) returning id into v_id;
  perform private.notify(b.vendor_id, 'New ' || p_rating || '-star review', coalesce(nullif(trim(p_comment),''), 'A customer reviewed booking #' || b.id), '/vendor/reviews');
  return v_id;
end $$;
create or replace function public.reply_to_review(p_review uuid, p_reply text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := private.require_active('vendor'); r public.reviews;
begin
  select * into r from public.reviews where id = p_review for update;
  if not found or r.vendor_id <> v_uid then raise exception 'Review not found'; end if;
  if r.vendor_reply is not null then raise exception 'You already replied'; end if;
  if length(trim(coalesce(p_reply,''))) < 2 then raise exception 'Write a reply'; end if;
  update public.reviews set vendor_reply = trim(p_reply) where id = r.id;
  perform private.notify(r.customer_id, 'The vendor replied to your review', null, '/reviews');
end $$;
create or replace function private.trg_notify_new_message() returns trigger
language plpgsql security definer set search_path = '' as $$
declare b public.bookings; v_to uuid; v_link text;
begin
  if new.kind <> 'text' then return new; end if;
  select * into b from public.bookings where id = new.booking_id;
  v_to := case when new.sender_id = b.customer_id then b.vendor_id else b.customer_id end;
  v_link := '/messages/' || b.id;
  if not exists (select 1 from public.notifications where user_id = v_to and link = v_link and read = false) then
    perform private.notify(v_to, 'New message on #' || b.id, left(new.body, 80), v_link);
  end if;
  return new;
end $$;

-- 2. Privileges. Internal helpers are not callable by clients. Only the policy helpers are.
revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.has_role(public.user_role), private.is_admin(),
  private.is_suspended(), private.is_approved_vendor() to anon, authenticated;
grant execute on all functions in schema private to service_role;
-- Re-assert the public API grants (create or replace keeps them, this is belt and braces).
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
