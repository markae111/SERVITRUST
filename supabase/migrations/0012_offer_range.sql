-- ServiTrust 0012: offer range.
-- The price a vendor lists for a service is its top price. A customer may offer from 50% of it up to that price.
-- The service must be one the vendor has listed. The 50% is a setting ('min_offer_percent') an admin can change later.
-- Counter offers are not changed here.

insert into public.settings (key, value) values ('min_offer_percent', '50') on conflict (key) do nothing;

create or replace function public.create_booking(
  p_vendor uuid, p_service text, p_description text, p_address text, p_when timestamptz, p_offer int
) returns bigint language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := private.require_active('customer'); v_id bigint; v_min int; v_max int;
        v_price int; v_low int; v_pct int;
begin
  if not private.vendor_is_active(p_vendor) then raise exception 'This vendor is not available'; end if;
  if length(trim(coalesce(p_service,''))) < 2 then raise exception 'Choose a service'; end if;
  if length(trim(coalesce(p_description,''))) < 10 then raise exception 'Describe the problem (at least 10 characters)'; end if;
  if length(trim(coalesce(p_address,''))) < 5 then raise exception 'Enter the address'; end if;
  v_min := private.setting_int('min_offer', 500); v_max := private.setting_int('max_offer', 5000000);
  if p_offer is null or p_offer < v_min or p_offer > v_max then
    raise exception 'Your offer must be between % and %', private.naira(v_min), private.naira(v_max);
  end if;

  -- the vendor's top price for this service, and the lowest offer allowed
  select max(s.starting_price) into v_price from public.vendor_services s
   where s.vendor_id = p_vendor and lower(trim(s.name)) = lower(trim(p_service));
  if v_price is null then raise exception 'Choose one of this vendor''s listed services'; end if;
  v_pct := least(100, greatest(1, private.setting_int('min_offer_percent', 50)));
  v_low := ceil(v_price * v_pct / 100.0)::int;
  if p_offer < v_low or p_offer > v_price then
    raise exception 'Your offer for this service must be between % and %', private.naira(v_low), private.naira(v_price);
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
