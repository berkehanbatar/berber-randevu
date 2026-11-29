-- Salon vitrini (Rezzim incelemesinden, Berke 2026-11-29): berber unvanı, salondan not,
-- hakkında yazısı ve salon sayfasında haftalık çalışma saatleri.

-- CHECK: yalnız boşluktan oluşan metin girilemez (uygulama boşu NULL'a çevirir).
alter table public.barbers add column title text
  constraint barbers_title_check check (btrim(title) <> '' and char_length(title) <= 40);
alter table public.salons
  add column notice text constraint salons_notice_check check (btrim(notice) <> '' and char_length(notice) <= 200),
  add column about  text constraint salons_about_check check (btrim(about) <> '' and char_length(about) <= 1000);

grant select (title) on public.barbers to anon;
grant update (title) on public.barbers to authenticated;
grant select (notice, about) on public.salons to anon, authenticated;
grant update (notice, about) on public.salons to authenticated;

-- Salonun haftalık açık olduğu saatler: her gün için aktif berberlerin en erken başlangıcı ve
-- en geç bitişi. working_hours herkese kapalı kalır; dışarıya yalnız bu özet çıkar
-- (hangi berberin ne zaman çalıştığı görünmez). Güne özel izinler (time_off) dahil değildir.
create or replace function public.salon_hours(p_salon_id uuid)
returns table (weekday smallint, opens time, closes time)
language sql stable security definer set search_path = ''
as $$
  select w.weekday, min(w.start_time), max(w.end_time)
  from public.working_hours w
  join public.barbers b on b.id = w.barber_id and b.active
  join public.salons s on s.id = b.salon_id and s.active
  where s.id = p_salon_id
  group by w.weekday
  order by w.weekday;
$$;

revoke execute on function public.salon_hours(uuid) from public;
grant execute on function public.salon_hours(uuid) to anon, authenticated;
