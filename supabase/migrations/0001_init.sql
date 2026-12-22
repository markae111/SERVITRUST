-- ServiTrust 0001: tables, helpers, grants, Row Level Security.
-- Run this first, then 0002_functions.sql.
--
-- Security model
--  * Clients (anon / authenticated) get the MINIMUM table privileges, by column.
--    Sensitive columns (role, vendor status, booking status, prices, payment fields)
--    cannot be written by clients at all.
--  * Every state change goes through a SECURITY DEFINER function in 0002.
--  * RLS policies never query their own table (no recursion). Role checks use
--    SECURITY DEFINER helpers instead.
-- Money is stored in whole Naira (integers).

create type user_role as enum ('customer', 'vendor', 'admin');
create type vendor_status as enum ('pending', 'approved', 'rejected', 'suspended');
create type booking_status as enum
  ('requested','quoted','agreed','paid','complete','declined','withdrawn','expired',
   'disputed','released','refunded');

-- Tables ----------------------------------------------------------------
create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role user_role not null default 'customer',
  full_name text not null default '',
  phone text,
  suspended boolean not null default false,
  created_at timestamptz not null default now()
);

create table categories (
  id serial primary key,
  name text not null unique,
  active boolean not null default true
);

create table vendors (
  id uuid primary key references profiles(id) on delete cascade,
  business_name text not null check (length(trim(business_name)) > 1),
  category_id int references categories(id),
  bio text,
  city text,
  starting_price int check (starting_price >= 0),
  status vendor_status not null default 'pending',
  rejection_reason text,
  submitted_at timestamptz,
  reviewed_at timestamptz,
  reviewed_by uuid references profiles(id),
  created_at timestamptz not null default now()
);

create table vendor_services (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references vendors(id) on delete cascade,
  name text not null check (length(trim(name)) > 1),
  starting_price int not null check (starting_price >= 0)
);

create table vendor_hours (
  vendor_id uuid not null references vendors(id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6),
  opens time,
  closes time,
  primary key (vendor_id, weekday)
);

create table bookings (
  id bigint generated always as identity (start with 1050) primary key,
  customer_id uuid not null references profiles(id),
  vendor_id uuid not null references vendors(id),
  service_name text not null,
  description text not null check (length(trim(description)) >= 10),
  address text not null,
  scheduled_for timestamptz not null,
  offer int not null check (offer > 0),
  quote int check (quote > 0),                 -- vendor counter, once only
  quote_note text,
  agreed_price int check (agreed_price > 0),
  fee int check (fee >= 0),                    -- computed by the database
  status booking_status not null default 'requested',
  status_before_dispute booking_status,
  decline_reason text,
  flw_tx_ref text unique,                      -- set by prepare_payment()
  paid_at timestamptz,
  completed_at timestamptz,
  confirm_by timestamptz,                      -- completed_at + 24h
  released_at timestamptz,
  payout_status text not null default 'none' check (payout_status in ('none','pending','paid','failed')),
  refund_status text not null default 'none' check (refund_status in ('none','pending','refunded','failed')),
  created_at timestamptz not null default now()
);
create index bookings_customer_idx on bookings(customer_id);
create index bookings_vendor_idx on bookings(vendor_id);
create index bookings_status_idx on bookings(status);

create table messages (
  id uuid primary key default gen_random_uuid(),
  booking_id bigint not null references bookings(id) on delete cascade,
  sender_id uuid default auth.uid() references profiles(id),  -- null = system
  kind text not null default 'text' check (kind in ('text','offer','counter','system')),
  body text check (body is null or length(body) <= 2000),
  amount int,
  created_at timestamptz not null default now(),
  check (kind <> 'text' or length(trim(coalesce(body,''))) > 0)
);
create index messages_booking_idx on messages(booking_id, created_at);

create table payments (
  id uuid primary key default gen_random_uuid(),
  booking_id bigint not null references bookings(id),
  tx_ref text not null,
  flw_tx_id text unique,
  amount numeric(12,2) not null,
  currency text not null,
  status text not null check (status in ('success','rejected','needs_review')),
  raw jsonb,
  created_at timestamptz not null default now()
);

create table reviews (
  id uuid primary key default gen_random_uuid(),
  booking_id bigint not null unique references bookings(id),
  customer_id uuid not null references profiles(id),
  vendor_id uuid not null references vendors(id),
  rating smallint not null check (rating between 1 and 5),
  comment text check (comment is null or length(comment) <= 2000),
  vendor_reply text check (vendor_reply is null or length(vendor_reply) <= 2000),
  created_at timestamptz not null default now()
);

create table disputes (
  id uuid primary key default gen_random_uuid(),
  booking_id bigint not null references bookings(id),
  opened_by uuid not null references profiles(id),
  reason text not null check (length(trim(reason)) > 2),
  details text,
  outcome text check (outcome in ('refund_customer','release_vendor')),
  resolution_note text,
  resolved_by uuid references profiles(id),
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);
-- only one open dispute per booking
create unique index disputes_one_open on disputes(booking_id) where resolved_at is null;

create table notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  title text not null,
  body text,
  link text,
  read boolean not null default false,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on notifications(user_id, created_at desc);

create table audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references profiles(id),
  action text not null,
  target_type text,
  target_id text,
  detail jsonb,
  created_at timestamptz not null default now()
);

create table settings (
  key text primary key,
  value text not null
);
insert into settings values ('service_fee_percent', '10');

create view vendor_ratings with (security_invoker = true) as
  select vendor_id, round(avg(rating)::numeric, 1) as avg_rating, count(*)::int as review_count
  from reviews group by vendor_id;

-- Helpers (SECURITY DEFINER, so policies can call them without recursion) -
create or replace function has_role(r user_role) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = r)
$$;

create or replace function is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'admin')
$$;

create or replace function is_suspended() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select suspended from profiles where id = auth.uid()), true)
$$;

-- Auto-create a profile on sign up. Role comes from sign-up metadata but can
-- never be 'admin' this way. Promote admins manually (see bottom of file).
create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, role, full_name)
  values (
    new.id,
    case when new.raw_user_meta_data->>'role' = 'vendor' then 'vendor'::user_role else 'customer'::user_role end,
    left(coalesce(new.raw_user_meta_data->>'full_name', ''), 120)
  );
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function handle_new_user();

-- Table privileges: start from nothing, grant by column -------------------
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

grant select on categories, settings, vendors, vendor_services, vendor_hours, reviews, vendor_ratings to anon, authenticated;
grant select on profiles, bookings, messages, disputes, notifications, audit_log, payments to authenticated;

grant update (full_name, phone) on profiles to authenticated;                       -- never role or suspended
grant insert (id, business_name, category_id, bio, city, starting_price) on vendors to authenticated;
grant update (business_name, category_id, bio, city, starting_price) on vendors to authenticated;  -- never status
grant insert (vendor_id, name, starting_price), update (name, starting_price), delete on vendor_services to authenticated;
grant insert (vendor_id, weekday, opens, closes), update (opens, closes), delete on vendor_hours to authenticated;
grant insert (booking_id, body) on messages to authenticated;                       -- free text only
grant update (read) on notifications to authenticated;
grant update (value) on settings to authenticated;                                  -- admin only via policy
grant insert (name), update (name, active), delete on categories to authenticated;  -- admin only via policy

grant execute on function has_role(user_role), is_admin(), is_suspended() to anon, authenticated;

-- Row Level Security ------------------------------------------------------
alter table profiles enable row level security;
alter table categories enable row level security;
alter table vendors enable row level security;
alter table vendor_services enable row level security;
alter table vendor_hours enable row level security;
alter table bookings enable row level security;
alter table messages enable row level security;
alter table payments enable row level security;
alter table reviews enable row level security;
alter table disputes enable row level security;
alter table notifications enable row level security;
alter table audit_log enable row level security;
alter table settings enable row level security;

-- profiles: your own row, admin all, and the other party of one of your bookings
-- (so a vendor can see the customer's name). Note: that includes phone.
create policy profiles_read on profiles for select using (
  id = auth.uid() or is_admin()
  or exists (select 1 from bookings b
             where (b.customer_id = profiles.id and b.vendor_id = auth.uid())
                or (b.vendor_id = profiles.id and b.customer_id = auth.uid()))
);
create policy profiles_update_own on profiles for update
  using (id = auth.uid()) with check (id = auth.uid());

create policy categories_read on categories for select using (true);
create policy categories_admin_ins on categories for insert with check (is_admin());
create policy categories_admin_upd on categories for update using (is_admin()) with check (is_admin());
create policy categories_admin_del on categories for delete using (is_admin());

create policy settings_read on settings for select using (true);
create policy settings_admin_upd on settings for update using (is_admin()) with check (is_admin());

-- vendors: everyone (including anon) sees approved vendors. Signed-in users also see
-- their own row, and vendors they booked. Separate policies so anon never evaluates
-- the bookings subquery (anon has no access to bookings).
create policy vendors_read_public on vendors for select to anon, authenticated
  using (status = 'approved');
create policy vendors_read_related on vendors for select to authenticated using (
  id = auth.uid() or is_admin()
  or exists (select 1 from bookings b where b.vendor_id = vendors.id and b.customer_id = auth.uid())
);
create policy vendors_owner_insert on vendors for insert
  with check (id = auth.uid() and has_role('vendor') and not is_suspended());
create policy vendors_owner_update on vendors for update
  using (id = auth.uid()) with check (id = auth.uid());
-- Status changes: only through submit_vendor_for_review / admin_review_vendor (0002).

create policy vservices_read on vendor_services for select using (
  vendor_id = auth.uid() or is_admin()
  or exists (select 1 from vendors v where v.id = vendor_services.vendor_id and v.status = 'approved')
);
create policy vservices_owner_ins on vendor_services for insert with check (vendor_id = auth.uid());
create policy vservices_owner_upd on vendor_services for update using (vendor_id = auth.uid()) with check (vendor_id = auth.uid());
create policy vservices_owner_del on vendor_services for delete using (vendor_id = auth.uid());

create policy vhours_read on vendor_hours for select using (
  vendor_id = auth.uid() or is_admin()
  or exists (select 1 from vendors v where v.id = vendor_hours.vendor_id and v.status = 'approved')
);
create policy vhours_owner_ins on vendor_hours for insert with check (vendor_id = auth.uid());
create policy vhours_owner_upd on vendor_hours for update using (vendor_id = auth.uid()) with check (vendor_id = auth.uid());
create policy vhours_owner_del on vendor_hours for delete using (vendor_id = auth.uid());

-- bookings: read-only for clients. All writes go through functions.
create policy bookings_read on bookings for select
  using (customer_id = auth.uid() or vendor_id = auth.uid() or is_admin());

-- messages: readable if you can read the booking; free text only once a price is agreed
create policy messages_read on messages for select
  using (exists (select 1 from bookings b where b.id = messages.booking_id));
create policy messages_insert_text on messages for insert with check (
  sender_id = auth.uid() and kind = 'text' and not is_suspended()
  and exists (select 1 from bookings b
              where b.id = messages.booking_id
                and (b.customer_id = auth.uid() or b.vendor_id = auth.uid())
                and b.status in ('agreed','paid','complete','disputed'))
);

create policy payments_admin_read on payments for select using (is_admin());

create policy reviews_read on reviews for select using (true);
-- reviews are written through submit_review / reply_to_review

-- disputes: visible to the two parties on the booking and admins. Opened via open_dispute().
create policy disputes_read on disputes for select
  using (is_admin() or exists (select 1 from bookings b where b.id = disputes.booking_id));

create policy notif_read_own on notifications for select using (user_id = auth.uid());
create policy notif_update_own on notifications for update using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy audit_admin_read on audit_log for select using (is_admin());

-- Realtime (Supabase only) -------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table bookings, messages, notifications;
  end if;
end $$;

-- Seed ----------------------------------------------------------------------
insert into categories (name) values
  ('Plumbing'),('Electrical'),('Cleaning'),('Painting'),('Carpentry'),
  ('AC repair'),('Generator repair'),('Hair & beauty'),('Moving'),('Tutoring')
on conflict do nothing;

-- To make yourself admin: sign up in the app, then run this in the SQL editor
-- with your email:
-- update profiles set role = 'admin' where id = (select id from auth.users where email = 'you@example.com');
