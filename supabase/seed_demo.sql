-- Geliştirme için demo salon (gerçek veri değil). Tekrar çalıştırılabilir.
-- Kaldırmak için: update public.salons set active = false where slug = 'demo-berber';
insert into public.salons (id, slug, name, address, phone, city)
values ('d0000000-0000-0000-0000-000000000001', 'demo-berber', 'Demo Berber',
        'Örnek Mah. Deneme Sok. No: 1', '0500 000 00 00', 'Demo')
on conflict (id) do nothing;

insert into public.barbers (id, salon_id, name, sort_order) values
  ('d0000000-0000-0000-0000-0000000000b1', 'd0000000-0000-0000-0000-000000000001', 'Ahmet', 1),
  ('d0000000-0000-0000-0000-0000000000b2', 'd0000000-0000-0000-0000-000000000001', 'Mehmet', 2)
on conflict (id) do nothing;

insert into public.services (id, salon_id, name, duration_minutes, price, sort_order) values
  ('d0000000-0000-0000-0000-0000000000c1', 'd0000000-0000-0000-0000-000000000001', 'Saç kesimi', 30, 300, 1),
  ('d0000000-0000-0000-0000-0000000000c2', 'd0000000-0000-0000-0000-000000000001', 'Sakal tıraşı', 20, 150, 2),
  ('d0000000-0000-0000-0000-0000000000c3', 'd0000000-0000-0000-0000-000000000001', 'Saç + sakal', 45, 400, 3)
on conflict (id) do nothing;

-- Pazartesi-Cumartesi 09:00-13:00 ve 14:00-19:00 (öğle arası)
insert into public.working_hours (barber_id, weekday, start_time, end_time)
select b.id, d, t.s, t.e
from (values ('d0000000-0000-0000-0000-0000000000b1'::uuid),
             ('d0000000-0000-0000-0000-0000000000b2'::uuid)) b(id)
cross join generate_series(1, 6) d
cross join (values (time '09:00', time '13:00'), (time '14:00', time '19:00')) t(s, e)
where not exists (select 1 from public.working_hours w where w.barber_id = b.id);
