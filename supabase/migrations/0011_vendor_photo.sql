-- ServiTrust 0011: vendor display picture.
-- The file itself lives in the public storage bucket 'vendor-photos' (made in 0005), in the vendor's own folder.
-- This column remembers which file is the current display picture.
alter table public.vendors add column if not exists photo_path text;

alter table public.vendors drop constraint if exists vendors_photo_path_check;
alter table public.vendors add constraint vendors_photo_path_check
  check (photo_path is null or (length(photo_path) between 5 and 300 and photo_path like id::text || '/%'));

-- Anyone may read it (it is shown in search and on the profile). Only the vendor writes it, for their own row.
grant select (photo_path) on public.vendors to anon, authenticated;
grant insert (photo_path), update (photo_path) on public.vendors to authenticated;
