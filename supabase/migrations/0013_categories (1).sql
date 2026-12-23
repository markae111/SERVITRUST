-- 0013: the service list from the design, in the design's order.
-- Run once in the Supabase SQL editor. Safe to run again.

alter table public.categories add column if not exists sort_order int not null default 1000;

-- Rename the old names to the design's names (keeps every vendor's category).
update public.categories set name = 'AC & Cooling'       where name = 'AC repair'       and not exists (select 1 from public.categories where name = 'AC & Cooling');
update public.categories set name = 'Solar & Generator'  where name = 'Generator repair' and not exists (select 1 from public.categories where name = 'Solar & Generator');
update public.categories set name = 'Beauty & Wellness'  where name = 'Hair & beauty'   and not exists (select 1 from public.categories where name = 'Beauty & Wellness');
update public.categories set name = 'Moving & Delivery'  where name = 'Moving'          and not exists (select 1 from public.categories where name = 'Moving & Delivery');

insert into public.categories (name, active) values
  ('Plumbing', true), ('Electrical', true), ('Cleaning', true), ('Repairs', true), ('Beauty & Wellness', true),
  ('Painting', true), ('Carpentry', true), ('AC & Cooling', true), ('Pest Control', true), ('Tutoring', true),
  ('Gardening', true), ('Catering', true), ('Auto Mechanic', true), ('Phone & Laptop', true), ('Photography', true),
  ('Moving & Delivery', true), ('Tailoring', true), ('Security & CCTV', true), ('Solar & Generator', true),
  ('Laundry', true), ('Event Planning', true)
on conflict (name) do nothing;

-- Order shown on the home page and in the footer.
update public.categories c set sort_order = o.n
from (values
  ('Plumbing',1),('Electrical',2),('Cleaning',3),('Repairs',4),('Beauty & Wellness',5),('Painting',6),('Carpentry',7),
  ('AC & Cooling',8),('Pest Control',9),('Tutoring',10),('Gardening',11),('Catering',12),('Auto Mechanic',13),
  ('Phone & Laptop',14),('Photography',15),('Moving & Delivery',16),('Tailoring',17),('Security & CCTV',18),
  ('Solar & Generator',19),('Laundry',20),('Event Planning',21)
) as o(name, n) where c.name = o.name;
