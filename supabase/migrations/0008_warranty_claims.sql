-- ServiTrust 0008: Service Warranty and Post-Service Complaint Management.
-- Run after 0007. Safe to run once.
--
--  1. Each service has a warranty set by the vendor: any number of days from 0 to 365 (0 = no warranty),
--     plus an optional "what is included" list that pre-fills the job scope on the booking form.
--  2. The warranty period is copied onto the booking when it is paid, and starts when the booking is released.
--  3. During the warranty a customer can open ONE active claim. The vendor has 3 days to respond.
--     Remedy is rework only (no refund in this version; the money has already been released).
--       open -> vendor says 'fixed' -> customer accepts (closed) or says not fixed (escalated to admin)
--       open -> 3 days pass with no response -> 'ignored'  (counts against the vendor)
--       escalated -> admin rules 'upheld' (counts against the vendor) or 'dismissed' (no penalty)
--  4. The Trust Score now includes a warranty record. New weights (total 100):
--       average rating 30, dispute-free jobs 25, warranty record 15, proof photos 10, repeat customers 10, jobs completed 10.
--     A vendor with no warranty jobs is scored on the other five parts only, scaled to 100.

-- ===================== 1. service warranty and inclusions =================
alter table public.vendor_services add column if not exists warranty_days int not null default 0
  check (warranty_days between 0 and 365);
alter table public.vendor_services add column if not exists included text
  check (included is null or length(included) <= 1000);
grant insert (vendor_id, name, starting_price, warranty_days, included),
      update (name, starting_price, warranty_days, included) on public.vendor_services to authenticated;

-- ===================== 2. warranty period on the booking ==================
alter table public.bookings add column if not exists warranty_days int not null default 0;
alter table public.bookings add column if not exists warranty_until timestamptz;

create or replace function private.set_booking_warranty() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status = 'paid' and old.status is distinct from 'paid' then
    new.warranty_days := coalesce((select s.warranty_days from public.vendor_services s
                                    where s.vendor_id = new.vendor_id and lower(s.name) = lower(new.service_name)
                                    limit 1), 0);
  end if;
  if new.status = 'released' and old.status is distinct from 'released' and new.warranty_days > 0 then
    new.warranty_until := now() + make_interval(days => new.warranty_days);
  end if;
  return new;
end $$;
drop trigger if exists bookings_warranty on public.bookings;
create trigger bookings_warranty before update on public.bookings
  for each row execute function private.set_booking_warranty();

-- ===================== 3. warranty claims =================================
create table if not exists public.warranty_claims (
  id uuid primary key default gen_random_uuid(),
  booking_id bigint not null references public.bookings(id),
  customer_id uuid not null references public.profiles(id),
  vendor_id uuid not null references public.vendors(id),
  reason text not null check (reason in ('same_problem','new_fault','incomplete','other')),
  details text not null check (length(trim(details)) between 10 and 2000),
  status text not null default 'open'
    check (status in ('open','fixed','closed','escalated','upheld','dismissed','ignored')),
  respond_by timestamptz not null,
  vendor_response text check (vendor_response is null or length(vendor_response) <= 2000),
  responded_at timestamptz,
  resolved_by uuid references public.profiles(id),
  resolution_note text,
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index if not exists warranty_one_active
  on public.warranty_claims(booking_id) where status in ('open','fixed','escalated');
create index if not exists warranty_vendor_idx on public.warranty_claims(vendor_id, status);

alter table public.warranty_claims enable row level security;
revoke all on public.warranty_claims from anon, authenticated;
grant select on public.warranty_claims to authenticated;
create policy warranty_read on public.warranty_claims for select
  using (customer_id = auth.uid() or vendor_id = auth.uid() or private.is_admin());

-- customer opens a claim inside the warranty period
create or replace function public.open_warranty_claim(p_booking bigint, p_reason text, p_details text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := private.require_active('customer'); b public.bookings; v_id uuid;
begin
  select * into b from public.bookings where id = p_booking for update;
  if not found or b.customer_id <> v_uid then raise exception 'Booking not found'; end if;
  if b.status <> 'released' or b.warranty_until is null then raise exception 'This job has no warranty'; end if;
  if now() > b.warranty_until then raise exception 'The warranty on this job has ended'; end if;
  if exists (select 1 from public.warranty_claims where booking_id = b.id and status in ('open','fixed','escalated')) then
    raise exception 'There is already an active claim on this job';
  end if;
  insert into public.warranty_claims (booking_id, customer_id, vendor_id, reason, details, respond_by)
  values (b.id, v_uid, b.vendor_id, p_reason, trim(p_details), now() + interval '3 days')
  returning id into v_id;
  perform private.sys_msg(b.id, 'The customer opened a warranty claim. The vendor has 3 days to respond.');
  perform private.notify(b.vendor_id, 'Warranty claim on #' || b.id, 'Respond within 3 days. Fix the problem, then mark it fixed.', '/vendor/bookings/' || b.id);
  return v_id;
end $$;

-- vendor says the work has been fixed (or explains what was done)
create or replace function public.vendor_respond_claim(p_claim uuid, p_response text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := private.require_active('vendor'); c public.warranty_claims;
begin
  select * into c from public.warranty_claims where id = p_claim for update;
  if not found or c.vendor_id <> v_uid then raise exception 'Claim not found'; end if;
  if c.status <> 'open' then raise exception 'This claim is no longer waiting for your response'; end if;
  if length(trim(coalesce(p_response, ''))) < 5 then raise exception 'Say what you did to fix the problem'; end if;
  update public.warranty_claims set status = 'fixed', vendor_response = trim(p_response), responded_at = now() where id = c.id;
  perform private.sys_msg(c.booking_id, 'The vendor says the warranty problem is fixed. Please check and confirm.');
  perform private.notify(c.customer_id, 'Warranty claim updated', 'The vendor says it is fixed. Please confirm or tell us it is not.', '/bookings/' || c.booking_id);
end $$;

-- customer confirms the fix, or says it is still not fixed (goes to an admin)
create or replace function public.customer_review_fix(p_claim uuid, p_fixed boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := private.require_active('customer'); c public.warranty_claims;
begin
  select * into c from public.warranty_claims where id = p_claim for update;
  if not found or c.customer_id <> v_uid then raise exception 'Claim not found'; end if;
  if c.status <> 'fixed' then raise exception 'There is no fix to review on this claim'; end if;
  if p_fixed then
    update public.warranty_claims set status = 'closed', resolved_at = now() where id = c.id;
    perform private.notify(c.vendor_id, 'Warranty claim closed', 'The customer confirmed the fix.', '/vendor/bookings/' || c.booking_id);
  else
    update public.warranty_claims set status = 'escalated' where id = c.id;
    perform private.notify_admins('Warranty claim needs review', 'The customer says the fix did not work (booking #' || c.booking_id || ').', '/admin/disputes');
    perform private.notify(c.vendor_id, 'Warranty claim escalated', 'The customer says it is not fixed. An admin will review it.', '/vendor/bookings/' || c.booking_id);
  end if;
end $$;

-- admin rules on an escalated claim. upheld = counts against the vendor; dismissed = no penalty
create or replace function public.admin_resolve_claim(p_claim uuid, p_upheld boolean, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare v_admin uuid := private.require_active('admin'); c public.warranty_claims;
begin
  select * into c from public.warranty_claims where id = p_claim for update;
  if not found then raise exception 'Claim not found'; end if;
  if c.status <> 'escalated' then raise exception 'Only an escalated claim can be ruled on'; end if;
  update public.warranty_claims
     set status = case when p_upheld then 'upheld' else 'dismissed' end,
         resolved_by = v_admin, resolution_note = nullif(trim(p_note), ''), resolved_at = now()
   where id = c.id;
  perform private.notify(c.customer_id, 'Warranty claim decided', case when p_upheld then 'The admin ruled in your favour.' else 'The admin did not uphold the claim.' end, '/bookings/' || c.booking_id);
  perform private.notify(c.vendor_id, 'Warranty claim decided', case when p_upheld then 'The admin ruled for the customer. This affects your Trust Score.' else 'The admin ruled in your favour. No penalty.' end, '/vendor/bookings/' || c.booking_id);
  perform private.log_audit(v_admin, 'warranty_claim_resolved', 'warranty_claim', c.id::text, jsonb_build_object('booking', c.booking_id, 'upheld', p_upheld, 'note', p_note));
end $$;

-- background job: unanswered claims become 'ignored'; fixes nobody disputes within 3 days are closed
create or replace function public.expire_warranty_claims() returns int
language plpgsql security definer set search_path = '' as $$
declare r record; n int := 0;
begin
  for r in select * from public.warranty_claims where status = 'open' and respond_by < now() for update skip locked loop
    update public.warranty_claims set status = 'ignored', resolved_at = now() where id = r.id;
    perform private.notify(r.vendor_id, 'Warranty claim missed', 'You did not respond within 3 days. This affects your Trust Score.', '/vendor/bookings/' || r.booking_id);
    perform private.notify(r.customer_id, 'Warranty claim update', 'The vendor did not respond in time. This has been recorded against them.', '/bookings/' || r.booking_id);
    n := n + 1;
  end loop;
  update public.warranty_claims set status = 'closed', resolved_at = now()
   where status = 'fixed' and responded_at < now() - interval '3 days';
  return n;
end $$;

-- admin list of escalated claims
create or replace function public.admin_open_claims() returns setof public.warranty_claims
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_active('admin');
  return query select * from public.warranty_claims where status = 'escalated' order by created_at;
end $$;

do $do$
begin
  if to_regclass('cron.job') is not null then
    perform cron.schedule('servitrust-expire-claims', '15 * * * *', 'select public.expire_warranty_claims()');
  end if;
end
$do$;

-- ===================== 4. TRUST SCORE with warranty record ================
create or replace function public.vendor_trust(p_vendor uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  finished int; released int; disputed int; with_proof int;
  n_rev int; sum_rev numeric; adj numeric;
  customers int; repeaters int; warr_jobs int; warr_bad int;
  clean_rate numeric; proof_rate numeric; repeat_rate numeric; warr_rate numeric; exp_c numeric; score int; lbl text;
begin
  if not exists (select 1 from public.vendors where id = p_vendor and status = 'approved') then
    return null;
  end if;
  select count(*) filter (where status in ('released','refunded')),
         count(*) filter (where status = 'released')
    into finished, released
    from public.bookings where vendor_id = p_vendor;
  select count(*) into disputed
    from public.bookings b
   where b.vendor_id = p_vendor and b.status in ('released','refunded')
     and exists (select 1 from public.disputes d where d.booking_id = b.id);
  select count(*) into with_proof
    from public.bookings b
   where b.vendor_id = p_vendor and b.status = 'released'
     and exists (select 1 from public.booking_proofs p where p.booking_id = b.id and p.kind = 'after');
  select count(*), coalesce(sum(rating), 0) into n_rev, sum_rev from public.reviews where vendor_id = p_vendor;
  select count(*), count(*) filter (where c >= 2) into customers, repeaters
    from (select customer_id, count(*) c from public.bookings
           where vendor_id = p_vendor and status = 'released' group by customer_id) t;
  -- warranty record: released jobs that carried a warranty, and how many of them ended in a penalised claim
  select count(*) into warr_jobs from public.bookings where vendor_id = p_vendor and status = 'released' and warranty_days > 0;
  select count(distinct booking_id) into warr_bad from public.warranty_claims
   where vendor_id = p_vendor and status in ('ignored','upheld');

  clean_rate  := case when finished > 0 then (finished - disputed)::numeric / finished else null end;
  proof_rate  := case when released > 0 then with_proof::numeric / released else null end;
  repeat_rate := case when customers > 0 then repeaters::numeric / customers else null end;
  warr_rate   := case when warr_jobs > 0 then greatest(warr_jobs - warr_bad, 0)::numeric / warr_jobs else null end;
  adj         := (sum_rev + 3.5 * 3) / (n_rev + 3);          -- ratings are pulled towards 3.5 until there are many reviews
  exp_c       := least(released, 10)::numeric / 10;

  if finished < 3 then
    score := null; lbl := 'New';
  else
    -- the warranty part only counts once the vendor has finished jobs that carried a warranty.
    -- With no warranty jobs (for example the vendor sets 0 days) the other five parts are scaled to 100,
    -- so offering no warranty is neither rewarded nor penalised.
    score := round(100 * (30 * (adj / 5) + 25 * coalesce(clean_rate, 0) + 10 * coalesce(proof_rate, 0)
                          + 10 * coalesce(repeat_rate, 0) + 10 * exp_c + 15 * coalesce(warr_rate, 0))
                   / (case when warr_rate is null then 85 else 100 end));
    lbl := case when score >= 85 then 'Highly trusted' when score >= 70 then 'Trusted' else 'Building' end;
  end if;

  return jsonb_build_object(
    'vendor_id', p_vendor, 'label', lbl, 'score', score,
    'finished_jobs', finished, 'completed_jobs', released,
    'clean_job_percent', case when clean_rate is null then null else round(clean_rate * 100) end,
    'avg_rating', case when n_rev > 0 then round(sum_rev / n_rev, 1) else null end,
    'review_count', n_rev,
    'proof_percent', case when proof_rate is null then null else round(proof_rate * 100) end,
    'repeat_customer_percent', case when repeat_rate is null then null else round(repeat_rate * 100) end,
    'warranty_percent', case when warr_rate is null then null else round(warr_rate * 100) end,
    'warranty_jobs', warr_jobs, 'warranty_failed', least(warr_bad, warr_jobs));
end $$;

-- ===================== privileges =========================================
revoke execute on function
  public.open_warranty_claim(bigint, text, text), public.vendor_respond_claim(uuid, text),
  public.customer_review_fix(uuid, boolean), public.admin_resolve_claim(uuid, boolean, text),
  public.expire_warranty_claims(), public.admin_open_claims(), public.vendor_trust(uuid),
  private.set_booking_warranty()
  from public, anon, authenticated;
grant execute on function
  public.open_warranty_claim(bigint, text, text), public.vendor_respond_claim(uuid, text),
  public.customer_review_fix(uuid, boolean), public.admin_resolve_claim(uuid, boolean, text),
  public.admin_open_claims() to authenticated;
grant execute on function public.expire_warranty_claims() to service_role;
grant execute on function public.vendor_trust(uuid) to anon, authenticated;
