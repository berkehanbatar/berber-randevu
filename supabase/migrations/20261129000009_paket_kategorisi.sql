-- "Paket" kategorisi (en üstte) ve paket çakışmaları.
-- Karar (Berke, 2026-11-29): paketler ayrı kategoride ve listenin başında; fiyatı her berber kendisi girer.

insert into public.service_categories (id, name, sort) values (6, 'Paket', 0)
on conflict (id) do nothing;

-- Mevcut birleşik hizmetler ("Saç + sakal") pakete taşınır.
update public.services set category_id = 6 where name like '%+%';

-- Demo salon: paketi görmek için örnek hizmetler (fiyatlar örnektir).
with s as (select id from public.salons where slug = 'demo-berber'),
yeni as (
  insert into public.services (salon_id, name, duration_minutes, category_id)
  select s.id, v.ad, 30, v.kat from s
  cross join (values ('Saç yıkama', 1::smallint), ('Saç + sakal + yıkama', 6::smallint)) as v(ad, kat)
  where not exists (select 1 from public.services x where x.salon_id = s.id and x.name = v.ad)
  returning id, salon_id, name
)
insert into public.barber_services (barber_id, service_id, salon_id, price)
select b.id, y.id, y.salon_id, case y.name when 'Saç yıkama' then 100 else 450 end
from yeni y join public.barbers b on b.salon_id = y.salon_id and b.active;

-- Bilinen çiftler (src/lib/cakisma.ts kurallarıyla aynı sonuç), yalnız tam ad eşleşmesi.
insert into public.service_conflicts (salon_id, service_a, service_b)
select a.salon_id, least(a.id, b.id), greatest(a.id, b.id)
from (values
  ('Saç + sakal', 'Saç kesimi'), ('Saç + sakal', 'Sakal tıraşı'), ('Saç + sakal', 'Ustura tıraş'),
  ('Saç + sakal', 'Çocuk saç kesimi'), ('Saç + sakal', 'Saç + yıkama'), ('Saç + sakal', 'Saç + sakal + yıkama'),
  ('Saç + yıkama', 'Saç kesimi'), ('Saç + yıkama', 'Saç yıkama'), ('Saç + yıkama', 'Çocuk saç kesimi'),
  ('Saç + yıkama', 'Saç + sakal + yıkama'),
  ('Saç + sakal + yıkama', 'Saç kesimi'), ('Saç + sakal + yıkama', 'Sakal tıraşı'),
  ('Saç + sakal + yıkama', 'Saç yıkama'), ('Saç + sakal + yıkama', 'Ustura tıraş'),
  ('Saç + sakal + yıkama', 'Çocuk saç kesimi'),
  ('Saç kesimi', 'Çocuk saç kesimi'), ('Sakal tıraşı', 'Ustura tıraş')
) as k(ad1, ad2)
join public.services a on a.name = k.ad1
join public.services b on b.name = k.ad2 and b.salon_id = a.salon_id
on conflict do nothing;
