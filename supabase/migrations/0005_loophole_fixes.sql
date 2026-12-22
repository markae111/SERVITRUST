-- ServiTrust 0005: loophole fixes from the full audit. Run after 0001 to 0004.
--
--  1. A vendor can only mark a job complete once its scheduled time has started.
--  2. Jobs whose time has passed cannot be accepted, answered or paid.
--  3. Offer limits, a booking horizon, and caps on open requests (anti-spam).
--  4. Chat rate limit, and phone numbers / emails / links are blocked in chat until payment
--     (stops customers and vendors agreeing a price here, then paying cash to skip the fee).
--  5. Phone numbers are shared only once payment is made, must be unique and in +234 format.
--  6. Internal vendor columns (rejection and suspension reasons, reviewer) are no longer
--     readable by customers or the public.
--  7. Verification documents (private storage) are required before a vendor can submit.
--  8. Vendor bank accounts: verified by the server, and payouts are held for 24 hours after
--     any change (stops "hijack the account, change the bank details, take the payout").
--  9. Length limits on free-text fields. Stale paid jobs are flagged. Old notifications purged.

-- ===================== SETTINGS AND HELPERS ==============================
insert into public.settings (key, value) values
  ('min_offer', '500'),
  ('max_offer', '5000000'),
  ('max_open_bookings', '10'),
  ('max_open_per_vendor', '3'),
  ('max_days_ahead', '90')
on conflict (key) do nothing;

create or replace function private.setting_int(p_key text, p_default int) returns int
language sql stable security definer set search_path = '' as $$
  select coalesce((select value::int from public.settings where key = p_key), p_default)
$$;

create or replace function private.looks_like_contact_info(p_text text) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(
       p_text ~* '[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}'
    or p_text ~* '(https?://|www\.|[a-z0-9-]+\.(com|ng|net|org|co|io|me)\y)'
    or p_text ~* '(whatsapp|whats app|telegram|instagram|facebook|snapchat|tiktok)'
    or length(regexp_replace(coalesce(p_text, ''), '[^0-9]', '', 'g')) >= 9,
    false)
$$;

-- ===================== 1 and 2. SCHEDULE RULES ===========================
create or replace function public.vendor_mark_complete(p_booking bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := private.require_active('vendor'); b public.bookings;
begin
  select * into b from public.bookings where id = p_booking for update;
  if not found or b.vendor_id <> v_uid then raise exception 'Booking not found'; end if;
  if b.status <> 'paid' then raise exception 'Only a paid booking can be marked complete'; end if;
  if now() < b.scheduled_for then raise exception 'You can mark the job complete once its scheduled time has started'; end if;
  update public.bookings set status = 'complete', completed_at = now(), confirm_by = now() + interval '24 hours' where id = b.id;
  perform private.sys_msg(b.id, 'The vendor marked the job complete. Please confirm within 24 hours, or report a problem.');
  perform private.notify(b.customer_id, 'Confirm job #' || b.id, 'Confirm within 24 hours or payment is released automatically.', '/bookings/' || b.id);
end $$;

create or replace function public.vendor_accept_offer(p_booking bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := private.require_approved_vendor(); b public.bookings;
begin
  select * into b from public.bookings where id = p_booking for update;
  if not found or b.vendor_id <> v_uid then raise exception 'Booking not found'; end if;
  if b.status <> 'requested' then raise exception 'This request can no longer be accepted'; end if;
  if b.respond_by < now() then raise exception 'This request has expired'; end if;
  if b.scheduled_for < now() then raise exception 'The scheduled time has passed. Ask the customer to send a new request'; end if;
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
  if b.scheduled_for < now() then raise exception 'The scheduled time has passed. Ask the customer to send a new request'; end if;
  if p_quote is null or p_quote <= 0 or p_quote = b.offer then raise exception 'Enter a price different from the customer''s offer'; end if;
  if p_quote < private.setting_int('min_offer', 500) or p_quote > private.setting_int('max_offer', 5000000) then
    raise exception 'Prices must be between % and %', private.naira(private.setting_int('min_offer', 500)), private.naira(private.setting_int('max_offer', 5000000));
  end if;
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
    if b.scheduled_for < now() then raise exception 'The scheduled time has passed. Send a new request'; end if;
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
  if b.scheduled_for < now() then raise exception 'The scheduled time has passed. Send a new request'; end if;
  if not private.vendor_is_active(b.vendor_id) then raise exception 'This vendor is not available'; end if;
  v_ref := coalesce(b.flw_tx_ref, 'ST-' || b.id || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 12));
  update public.bookings set flw_tx_ref = v_ref where id = b.id;
  return query select v_ref, b.agreed_price + b.fee;
end $$;

-- ===================== 3. OFFER LIMITS AND SPAM CAPS =====================
create or replace function public.create_booking(
  p_vendor uuid, p_service text, p_description text, p_address text, p_when timestamptz, p_offer int
) returns bigint language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := private.require_active('customer'); v_id bigint; v_min int; v_max int;
begin
  if not private.vendor_is_active(p_vendor) then raise exception 'This vendor is not available'; end if;
  if length(trim(coalesce(p_service,''))) < 2 then raise exception 'Choose a service'; end if;
  if length(trim(coalesce(p_description,''))) < 10 then raise exception 'Describe the problem (at least 10 characters)'; end if;
  if length(trim(coalesce(p_address,''))) < 5 then raise exception 'Enter the address'; end if;
  v_min := private.setting_int('min_offer', 500); v_max := private.setting_int('max_offer', 5000000);
  if p_offer is null or p_offer < v_min or p_offer > v_max then
    raise exception 'Your offer must be between % and %', private.naira(v_min), private.naira(v_max);
  end if;
  if p_when is null or p_when < now() then raise exception 'Pick a date and time in the future'; end if;
  if p_when > now() + make_interval(days => private.setting_int('max_days_ahead', 90)) then
    raise exception 'Pick a date within the next % days', private.setting_int('max_days_ahead', 90);
  end if;
  if (select count(*) from public.bookings where customer_id = v_uid and status in ('requested','quoted','agreed'))
       >= private.setting_int('max_open_bookings', 10) then
    raise exception 'You have too many open requests. Finish or withdraw some first';
  end if;
  if (select count(*) from public.bookings where customer_id = v_uid and vendor_id = p_vendor and status in ('requested','quoted','agreed'))
       >= private.setting_int('max_open_per_vendor', 3) then
    raise exception 'You already have several open requests with this vendor';
  end if;

  insert into public.bookings (customer_id, vendor_id, service_name, description, address, scheduled_for, offer, respond_by)
  values (v_uid, p_vendor, trim(p_service), trim(p_description), trim(p_address), p_when, p_offer, now() + interval '24 hours')
  returning id into v_id;

  perform private.sys_msg(v_id, 'Request sent. You can chat freely here once you agree on a price.');
  insert into public.messages (booking_id, sender_id, kind, amount, body) values (v_id, v_uid, 'offer', p_offer, trim(p_description));
  perform private.notify(p_vendor, 'New request #' || v_id, 'A customer offered ' || private.naira(p_offer) || ' for ' || trim(p_service) || '. Reply within 24 hours.', '/bookings/' || v_id);
  return v_id;
end $$;

-- ===================== 4. CHAT PROTECTION ================================
create or replace function private.guard_message_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_status public.booking_status;
begin
  if new.kind <> 'text' then return new; end if;
  if (select count(*) from public.messages where sender_id = new.sender_id and kind = 'text'
        and created_at > now() - interval '1 minute') >= 20 then
    raise exception 'You are sending messages too fast. Wait a moment';
  end if;
  select status into v_status from public.bookings where id = new.booking_id;
  if v_status = 'agreed' and private.looks_like_contact_info(new.body) then
    raise exception 'For your protection, phone numbers, emails and links can be shared after payment';
  end if;
  return new;
end $$;
drop trigger if exists messages_guard on public.messages;
create trigger messages_guard before insert on public.messages
  for each row execute function private.guard_message_insert();

-- ===================== 5. CONTACT NUMBERS ================================
drop policy if exists contacts_read on public.profile_contacts;
create policy contacts_read on public.profile_contacts for select using (
  id = auth.uid() or private.is_admin()
  or exists (select 1 from public.bookings b
             where b.status in ('paid','complete','disputed','released','refunded')
               and ((b.customer_id = profile_contacts.id and b.vendor_id = auth.uid())
                 or (b.vendor_id = profile_contacts.id and b.customer_id = auth.uid())))
);
alter table public.profile_contacts drop constraint if exists profile_contacts_phone_check;
alter table public.profile_contacts drop constraint if exists profile_contacts_e164;
alter table public.profile_contacts add constraint profile_contacts_e164
  check (phone is null or phone ~ '^\+[1-9][0-9]{7,14}$') not valid;     -- new rows only
create unique index if not exists profile_contacts_phone_uniq on public.profile_contacts(phone) where phone is not null;

-- ===================== 6. PRIVATE VENDOR COLUMNS =========================
revoke select on public.vendors from anon, authenticated;
grant select (id, business_name, category_id, bio, city, starting_price, status, suspended, created_at)
  on public.vendors to anon, authenticated;
-- NOTE for the app: never `select *` on vendors from the browser. Use the column list above.

create or replace function public.my_vendor_private()
returns table (status public.vendor_status, suspended boolean, rejection_reason text, suspension_reason text,
               submitted_at timestamptz, reviewed_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_active();
  return query select v.status, v.suspended, v.rejection_reason, v.suspension_reason, v.submitted_at, v.reviewed_at
               from public.vendors v where v.id = auth.uid();
end $$;

create or replace function public.admin_list_vendors(p_status public.vendor_status default null)
returns setof public.vendors
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_active('admin');
  return query select * from public.vendors v where p_status is null or v.status = p_status order by v.created_at desc;
end $$;

-- ===================== 7. VERIFICATION DOCUMENTS =========================
create table if not exists public.vendor_documents (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references public.vendors(id) on delete cascade,
  kind text not null check (kind in ('id','business_registration','address_proof')),
  path text not null check (length(path) between 5 and 300),
  created_at timestamptz not null default now(),
  unique (vendor_id, path),
  check (path like vendor_id::text || '/%')            -- files live in the vendor's own folder
);
create index if not exists vendor_documents_vendor_idx on public.vendor_documents(vendor_id);
alter table public.vendor_documents enable row level security;
revoke all on public.vendor_documents from anon, authenticated;
grant select on public.vendor_documents to authenticated;
grant insert (vendor_id, kind, path), delete on public.vendor_documents to authenticated;
create policy vdocs_read on public.vendor_documents for select using (vendor_id = auth.uid() or private.is_admin());
create policy vdocs_insert on public.vendor_documents for insert
  with check (vendor_id = auth.uid() and private.has_role('vendor') and not private.is_suspended());
-- evidence cannot be removed once the vendor is approved
create policy vdocs_delete on public.vendor_documents for delete
  using (vendor_id = auth.uid() and not private.is_suspended()
         and exists (select 1 from public.vendors v where v.id = vendor_id and v.status in ('pending','rejected')));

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
  if not exists (select 1 from public.vendor_documents where vendor_id = v_uid and kind = 'id') then
    raise exception 'Upload a photo of your ID before submitting';
  end if;
  update public.vendors set status = 'pending', rejection_reason = null, submitted_at = now() where id = v_uid;
  perform private.notify_admins('Vendor awaiting verification', v.business_name || ' submitted their profile.', '/admin/verification');
end $$;

-- Storage buckets and policies (Supabase only; skipped where the storage schema is absent)
do $do$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
      ('vendor-documents', 'vendor-documents', false, 5242880, array['image/jpeg','image/png','application/pdf']),
      ('vendor-photos',    'vendor-photos',    true,  5242880, array['image/jpeg','image/png','image/webp']),
      ('review-photos',    'review-photos',    true,  5242880, array['image/jpeg','image/png','image/webp'])
    on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

    -- vendor-documents: PRIVATE. Owner uploads and reads own folder, admins read everything.
    execute $p$create policy vdocs_obj_insert on storage.objects for insert to authenticated
      with check (bucket_id = 'vendor-documents' and (storage.foldername(name))[1] = auth.uid()::text
                  and private.has_role('vendor') and not private.is_suspended())$p$;
    execute $p$create policy vdocs_obj_read on storage.objects for select to authenticated
      using (bucket_id = 'vendor-documents' and ((storage.foldername(name))[1] = auth.uid()::text or private.is_admin()))$p$;
    execute $p$create policy vdocs_obj_delete on storage.objects for delete to authenticated
      using (bucket_id = 'vendor-documents' and (storage.foldername(name))[1] = auth.uid()::text
             and exists (select 1 from public.vendors v where v.id = auth.uid() and v.status in ('pending','rejected')))$p$;

    -- vendor-photos: public read, only the approved-or-pending vendor writes their own folder.
    execute $p$create policy vphotos_obj_insert on storage.objects for insert to authenticated
      with check (bucket_id = 'vendor-photos' and (storage.foldername(name))[1] = auth.uid()::text
                  and private.has_role('vendor') and not private.is_suspended())$p$;
    execute $p$create policy vphotos_obj_delete on storage.objects for delete to authenticated
      using (bucket_id = 'vendor-photos' and (storage.foldername(name))[1] = auth.uid()::text)$p$;

    -- review-photos: customers write their own folder.
    execute $p$create policy rphotos_obj_insert on storage.objects for insert to authenticated
      with check (bucket_id = 'review-photos' and (storage.foldername(name))[1] = auth.uid()::text
                  and private.has_role('customer') and not private.is_suspended())$p$;
    execute $p$create policy rphotos_obj_delete on storage.objects for delete to authenticated
      using (bucket_id = 'review-photos' and (storage.foldername(name))[1] = auth.uid()::text)$p$;
  end if;
end
$do$;

-- ===================== 8. BANK ACCOUNTS AND PAYOUT HOLD ==================
create table if not exists public.vendor_bank_accounts (
  vendor_id uuid primary key references public.vendors(id) on delete cascade,
  bank_code text not null check (bank_code ~ '^[0-9]{3,6}$'),
  account_number text not null check (account_number ~ '^[0-9]{10}$'),
  account_name text not null check (length(trim(account_name)) > 1),
  verified boolean not null default false,
  changed_at timestamptz not null default now()
);
alter table public.vendor_bank_accounts enable row level security;
revoke all on public.vendor_bank_accounts from anon, authenticated;
grant select on public.vendor_bank_accounts to authenticated;
create policy bank_read on public.vendor_bank_accounts for select using (vendor_id = auth.uid() or private.is_admin());
-- No client writes: the server resolves the account name with Flutterwave first.

-- service_role only. The Next.js server calls this AFTER confirming the signed-in vendor and
-- resolving the account name via Flutterwave. Any change starts a 24 hour payout hold.
create or replace function public.set_vendor_bank_account(p_vendor uuid, p_bank_code text, p_account_number text, p_account_name text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_old public.vendor_bank_accounts;
begin
  if not exists (select 1 from public.vendors where id = p_vendor) then raise exception 'Vendor not found'; end if;
  select * into v_old from public.vendor_bank_accounts where vendor_id = p_vendor for update;
  if found and v_old.bank_code = p_bank_code and v_old.account_number = p_account_number then return; end if;
  insert into public.vendor_bank_accounts (vendor_id, bank_code, account_number, account_name, verified, changed_at)
  values (p_vendor, p_bank_code, p_account_number, trim(p_account_name), true, now())
  on conflict (vendor_id) do update set bank_code = excluded.bank_code, account_number = excluded.account_number,
    account_name = excluded.account_name, verified = true, changed_at = now();
  perform private.log_audit(p_vendor, case when found then 'bank_changed' else 'bank_added' end, 'vendor', p_vendor::text,
          jsonb_build_object('bank_code', p_bank_code, 'last4', right(p_account_number, 4)));
  perform private.notify(p_vendor, 'Bank details ' || case when found then 'changed' else 'added' end,
          'Payouts to ' || right(p_account_number, 4) || ' start 24 hours after a change. If this was not you, contact support now.', '/vendor/profile');
end $$;

-- service_role only. The server asks where to send a payout. Never raises, so notifications persist.
-- out_status: ready | not_due | no_bank_account | on_hold
create or replace function public.get_payout_target(p_booking bigint)
returns table (out_status text, out_bank_code text, out_account_number text, out_account_name text, out_amount int)
language plpgsql security definer set search_path = '' as $$
declare b public.bookings; a public.vendor_bank_accounts;
begin
  select * into b from public.bookings where id = p_booking;
  if not found or b.status <> 'released' or b.payout_status not in ('pending','failed') then
    return query select 'not_due'::text, null::text, null::text, null::text, null::int; return;
  end if;
  select * into a from public.vendor_bank_accounts where vendor_id = b.vendor_id;
  if not found or not a.verified then
    if not exists (select 1 from public.notifications where user_id = b.vendor_id and read = false and title = 'Add your bank account') then
      perform private.notify(b.vendor_id, 'Add your bank account', 'Your payout for #' || b.id || ' is waiting. Add a bank account to receive it.', '/vendor/profile');
    end if;
    return query select 'no_bank_account'::text, null::text, null::text, null::text, null::int; return;
  end if;
  if a.changed_at > now() - interval '24 hours' then
    return query select 'on_hold'::text, null::text, null::text, null::text, null::int; return;
  end if;
  return query select 'ready'::text, a.bank_code, a.account_number, a.account_name, b.agreed_price;
end $$;

-- ===================== 9. LIMITS, STALE JOBS, CLEANUP ====================
alter table public.profiles       add constraint profiles_name_len      check (length(full_name) <= 120) not valid;
alter table public.vendors        add constraint vendors_name_len       check (length(business_name) <= 100) not valid;
alter table public.vendors        add constraint vendors_bio_len        check (bio is null or length(bio) <= 2000) not valid;
alter table public.vendors        add constraint vendors_city_len       check (city is null or length(city) <= 80) not valid;
alter table public.vendor_services add constraint vservices_name_len    check (length(name) <= 100) not valid;
alter table public.bookings       add constraint bookings_text_len      check (length(description) <= 2000 and length(address) <= 300 and length(service_name) <= 100
                                          and (quote_note is null or length(quote_note) <= 500) and (decline_reason is null or length(decline_reason) <= 500)) not valid;
alter table public.disputes       add constraint disputes_text_len      check (length(reason) <= 200 and (details is null or length(details) <= 2000)
                                          and (resolution_note is null or length(resolution_note) <= 2000)) not valid;

alter table public.bookings add column if not exists stale_flagged_at timestamptz;

-- service_role only (run daily). Paid jobs nobody finished or disputed for 3 days after the scheduled time.
create or replace function public.flag_stale_paid_bookings() returns int
language plpgsql security definer set search_path = '' as $$
declare r record; n int := 0;
begin
  for r in select id, customer_id, vendor_id from public.bookings
           where status = 'paid' and scheduled_for < now() - interval '3 days' and stale_flagged_at is null
           for update skip locked loop
    update public.bookings set stale_flagged_at = now() where id = r.id;
    perform private.notify(r.customer_id, 'Booking #' || r.id || ' needs attention', 'The job was due 3 days ago and has not been marked complete. If it did not happen, report a problem.', '/bookings/' || r.id);
    perform private.notify(r.vendor_id, 'Booking #' || r.id || ' needs attention', 'This paid job has not been marked complete. Mark it complete or contact support.', '/bookings/' || r.id);
    perform private.notify_admins('Stale paid booking', 'Booking #' || r.id || ' is paid but unfinished 3 days after its time.', '/admin/bookings');
    n := n + 1;
  end loop;
  return n;
end $$;

-- service_role only (run daily). The app promises notifications are kept 60 days.
create or replace function public.purge_old_notifications() returns int
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  delete from public.notifications where created_at < now() - interval '60 days';
  get diagnostics n = row_count;
  return n;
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
  public.admin_resolve_dispute(uuid, text, text),
  public.my_vendor_private(),
  public.admin_list_vendors(public.vendor_status)
to authenticated;
grant execute on all functions in schema public to service_role;
