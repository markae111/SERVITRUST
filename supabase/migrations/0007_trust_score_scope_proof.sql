-- ServiTrust 0007: Vendor Trust Score, Agreed Job Scope, Proof of Work.
-- Run after 0006. Safe to run once.
--
--  1. Agreed Scope: a short checklist of what the job includes. Either side of a booking can add
--     items while the request is still open (status 'requested'). It locks as soon as the vendor
--     accepts or counters, so the scope cannot change after the price is agreed.
--  2. Proof of Work: the vendor uploads before and after photos while the job is paid. Photos
--     cannot be edited or deleted. Admins use them, with the scope, when resolving disputes.
--     Setting 'require_completion_proof' = 'true' makes one "after" photo compulsory.
--  3. Trust Score: a 0 to 100 score built only from recorded platform activity, with a visible
--     breakdown. Vendors with fewer than 3 finished jobs show as 'New' (no score).

insert into public.settings values ('require_completion_proof', 'false') on conflict (key) do nothing;

-- ===================== helper =============================================
create or replace function private.is_booking_party(p_booking bigint) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.bookings b
                 where b.id = p_booking and (b.customer_id = auth.uid() or b.vendor_id = auth.uid()))
$$;

-- ===================== 1. AGREED SCOPE ====================================
create table if not exists public.booking_scope_items (
  id uuid primary key default gen_random_uuid(),
  booking_id bigint not null references public.bookings(id) on delete cascade,
  added_by uuid not null references public.profiles(id),
  item text not null check (length(trim(item)) between 3 and 200),
  created_at timestamptz not null default now()
);
create index if not exists scope_items_booking_idx on public.booking_scope_items(booking_id);
alter table public.booking_scope_items enable row level security;
revoke all on public.booking_scope_items from anon, authenticated;
grant select on public.booking_scope_items to authenticated;
create policy scope_read on public.booking_scope_items for select
  using (private.is_booking_party(booking_id) or private.is_admin());

create or replace function public.add_scope_item(p_booking bigint, p_item text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := private.require_active(); b public.bookings; v_id uuid; v_other uuid;
begin
  select * into b from public.bookings where id = p_booking for update;
  if not found or v_uid not in (b.customer_id, b.vendor_id) then raise exception 'Booking not found'; end if;
  if b.status <> 'requested' then raise exception 'The scope can only be changed while the request is open'; end if;
  if (select count(*) from public.booking_scope_items where booking_id = b.id) >= 10 then
    raise exception 'A job scope can have at most 10 items';
  end if;
  insert into public.booking_scope_items (booking_id, added_by, item) values (b.id, v_uid, trim(p_item)) returning id into v_id;
  v_other := case when v_uid = b.customer_id then b.vendor_id else b.customer_id end;
  perform private.notify(v_other, 'Scope updated for #' || b.id, 'A new item was added to the job scope.', '/bookings/' || b.id);
  return v_id;
end $$;

create or replace function public.remove_scope_item(p_item uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := private.require_active(); s public.booking_scope_items; b public.bookings;
begin
  select * into s from public.booking_scope_items where id = p_item;
  if not found or s.added_by <> v_uid then raise exception 'Scope item not found'; end if;
  select * into b from public.bookings where id = s.booking_id for update;
  if b.status <> 'requested' then raise exception 'The scope can only be changed while the request is open'; end if;
  delete from public.booking_scope_items where id = s.id;
end $$;

-- ===================== 2. PROOF OF WORK ===================================
create table if not exists public.booking_proofs (
  id uuid primary key default gen_random_uuid(),
  booking_id bigint not null references public.bookings(id) on delete cascade,
  kind text not null check (kind in ('before','after')),
  path text not null check (length(path) between 5 and 300),
  uploaded_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  unique (booking_id, path),
  check (path like uploaded_by::text || '/' || booking_id::text || '/%')   -- files live in the vendor's own job folder
);
create index if not exists proofs_booking_idx on public.booking_proofs(booking_id);
alter table public.booking_proofs enable row level security;
revoke all on public.booking_proofs from anon, authenticated;
grant select on public.booking_proofs to authenticated;
create policy proofs_read on public.booking_proofs for select
  using (private.is_booking_party(booking_id) or private.is_admin());
-- no insert/update/delete grants: evidence is written by add_job_proof() only and never edited.

create or replace function public.add_job_proof(p_booking bigint, p_kind text, p_path text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := private.require_active('vendor'); b public.bookings; v_id uuid;
begin
  select * into b from public.bookings where id = p_booking for update;
  if not found or b.vendor_id <> v_uid then raise exception 'Booking not found'; end if;
  if p_kind not in ('before','after') then raise exception 'Photo type must be before or after'; end if;
  if p_kind = 'before' and b.status <> 'paid' then raise exception 'Before photos can be added while the job is paid and in progress'; end if;
  if p_kind = 'after' and b.status not in ('paid','complete') then raise exception 'After photos can be added once the job is paid, up to confirmation'; end if;
  if (select count(*) from public.booking_proofs where booking_id = b.id and kind = p_kind) >= 6 then
    raise exception 'You can add at most 6 % photos', p_kind;
  end if;
  insert into public.booking_proofs (booking_id, kind, path, uploaded_by) values (b.id, p_kind, p_path, v_uid) returning id into v_id;
  return v_id;
end $$;

-- completion can require at least one "after" photo (setting require_completion_proof = 'true')
create or replace function public.vendor_mark_complete(p_booking bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := private.require_active('vendor'); b public.bookings;
begin
  select * into b from public.bookings where id = p_booking for update;
  if not found or b.vendor_id <> v_uid then raise exception 'Booking not found'; end if;
  if b.status <> 'paid' then raise exception 'Only a paid booking can be marked complete'; end if;
  if now() < b.scheduled_for then raise exception 'You can mark the job complete once its scheduled time has started'; end if;
  if coalesce((select value from public.settings where key = 'require_completion_proof'), 'false') = 'true'
     and not exists (select 1 from public.booking_proofs where booking_id = b.id and kind = 'after') then
    raise exception 'Add at least one after-job photo before marking the job complete';
  end if;
  update public.bookings set status = 'complete', completed_at = now(), confirm_by = now() + interval '24 hours' where id = b.id;
  perform private.sys_msg(b.id, 'The vendor marked the job complete. Please confirm within 24 hours, or report a problem.');
  perform private.notify(b.customer_id, 'Confirm job #' || b.id, 'Confirm within 24 hours or payment is released automatically.', '/bookings/' || b.id);
end $$;

-- admin view of the evidence for a booking (scope + proofs), used when resolving disputes
create or replace function public.admin_booking_evidence(p_booking bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_active('admin');
  return jsonb_build_object(
    'scope', coalesce((select jsonb_agg(jsonb_build_object('item', item, 'added_by', added_by) order by created_at)
                       from public.booking_scope_items where booking_id = p_booking), '[]'::jsonb),
    'proofs', coalesce((select jsonb_agg(jsonb_build_object('kind', kind, 'path', path, 'at', created_at) order by created_at)
                        from public.booking_proofs where booking_id = p_booking), '[]'::jsonb));
end $$;

-- ===================== 3. TRUST SCORE =====================================
-- Inputs are recorded activity only. 'Finished' = a paid job that ended in release or refund.
create or replace function public.vendor_trust(p_vendor uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  finished int; released int; disputed int; with_proof int;
  n_rev int; sum_rev numeric; adj numeric;
  customers int; repeaters int;
  clean_rate numeric; proof_rate numeric; repeat_rate numeric; exp_c numeric; score int; lbl text;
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

  clean_rate  := case when finished > 0 then (finished - disputed)::numeric / finished else null end;
  proof_rate  := case when released > 0 then with_proof::numeric / released else null end;
  repeat_rate := case when customers > 0 then repeaters::numeric / customers else null end;
  adj         := (sum_rev + 3.5 * 3) / (n_rev + 3);          -- ratings are pulled towards 3.5 until there are many reviews
  exp_c       := least(released, 10)::numeric / 10;

  if finished < 3 then
    score := null; lbl := 'New';
  else
    score := round(35 * (adj / 5) + 30 * coalesce(clean_rate, 0) + 15 * coalesce(proof_rate, 0)
                   + 10 * coalesce(repeat_rate, 0) + 10 * exp_c);
    lbl := case when score >= 85 then 'Highly trusted' when score >= 70 then 'Trusted' else 'Building' end;
  end if;

  return jsonb_build_object(
    'vendor_id', p_vendor, 'label', lbl, 'score', score,
    'finished_jobs', finished, 'completed_jobs', released,
    'clean_job_percent', case when clean_rate is null then null else round(clean_rate * 100) end,
    'avg_rating', case when n_rev > 0 then round(sum_rev / n_rev, 1) else null end,
    'review_count', n_rev,
    'proof_percent', case when proof_rate is null then null else round(proof_rate * 100) end,
    'repeat_customer_percent', case when repeat_rate is null then null else round(repeat_rate * 100) end);
end $$;

-- ===================== storage: job-proofs ================================
do $do$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('job-proofs', 'job-proofs', false, 5242880, array['image/jpeg','image/png','image/webp'])
    on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

    -- path: <vendor id>/<booking id>/<file>. Only the booking's vendor uploads; no update or delete policy.
    execute $p$create policy jproofs_obj_insert on storage.objects for insert to authenticated
      with check (bucket_id = 'job-proofs' and (storage.foldername(name))[1] = auth.uid()::text
                  and (storage.foldername(name))[2] ~ '^[0-9]+$'
                  and exists (select 1 from public.bookings b
                              where b.id::text = (storage.foldername(name))[2] and b.vendor_id = auth.uid())
                  and private.has_role('vendor') and not private.is_suspended())$p$;
    execute $p$create policy jproofs_obj_read on storage.objects for select to authenticated
      using (bucket_id = 'job-proofs' and (private.is_admin()
             or (storage.foldername(name))[1] = auth.uid()::text
             or ((storage.foldername(name))[2] ~ '^[0-9]+$'
                 and exists (select 1 from public.bookings b
                             where b.id::text = (storage.foldername(name))[2] and b.customer_id = auth.uid()))))$p$;
  end if;
end
$do$;

-- ===================== privileges =========================================
revoke execute on function private.is_booking_party(bigint) from public, anon, authenticated;
grant execute on function private.is_booking_party(bigint) to authenticated, service_role;

revoke execute on function
  public.add_scope_item(bigint, text), public.remove_scope_item(uuid),
  public.add_job_proof(bigint, text, text), public.admin_booking_evidence(bigint),
  public.vendor_trust(uuid), public.vendor_mark_complete(bigint)
  from public, anon, authenticated;
grant execute on function
  public.add_scope_item(bigint, text), public.remove_scope_item(uuid),
  public.add_job_proof(bigint, text, text), public.admin_booking_evidence(bigint),
  public.vendor_mark_complete(bigint) to authenticated;
grant execute on function public.vendor_trust(uuid) to anon, authenticated;
