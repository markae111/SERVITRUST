-- ServiTrust 0010: the work history is private. Only the vendor it belongs to and admins can read it.
-- (0009 first made it public. Customers see the Trust Score and reviews, not the job-by-job history.)
create or replace function public.vendor_work_history(p_vendor uuid, p_limit int default 5) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null or not (v_uid = p_vendor or private.is_admin()) then
    raise exception 'Not allowed';
  end if;
  if not exists (select 1 from public.vendors where id = p_vendor) then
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

revoke execute on function public.vendor_work_history(uuid, int) from public, anon, authenticated;
grant execute on function public.vendor_work_history(uuid, int) to authenticated;
