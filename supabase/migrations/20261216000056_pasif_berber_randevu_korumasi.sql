-- Migration 56: ileri tarihli randevusu olan kuaför pasife alınamaz (denetim 2026-12-16, Y1).
-- Pasif kuaförün onaylı randevuları takvimde görünmez kalıyordu; müşteri gelince kuaför yoktu.
-- Artık önce randevular başka kuaföre taşınır ya da iptal edilir. Hata: BARBER_HAS_APPOINTMENTS
-- (P0001); panel etkilenen randevuları listeler (src/app/panel/actions.ts berberAktiflik). Tetikleyici
-- hesap silinmeden önce durur: berberAktiflik önce bu güncellemeyi yapar, hata olursa hesaba dokunmaz.
-- Salon silme temizliği (m38/m39) engellenmez: silme isteği ileri tarihli randevuları zaten iptal eder
-- ve temizlik berberleri delete_after doluyken pasife alır.
-- Var olan pasif kuaförlerin randevularına dokunmaz; kontrol sorgusu dosyanın sonunda (yorum).
-- Bilinen sınır: pasife alma ile aynı milisaniyede gelen online randevu (iki işlem birbirini görmez)
-- yine yetim kalabilir; kontrol sorgusu bunu da bulur.

create or replace function public._barbers_deactivate_guard()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if exists (select 1 from public.salons s where s.id = new.salon_id and s.delete_after is not null) then
    return new;
  end if;
  if exists (select 1 from public.appointments a
              where a.barber_id = new.id and a.status = 'confirmed' and a.starts_at > now()) then
    raise exception 'BARBER_HAS_APPOINTMENTS' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke all on function public._barbers_deactivate_guard() from public, anon, authenticated, service_role;

drop trigger if exists barbers_deactivate_guard on public.barbers;
create trigger barbers_deactivate_guard
  before update of active on public.barbers
  for each row
  when (old.active and not new.active)
  execute function public._barbers_deactivate_guard();

-- Kontrol (migration'dan sonra ayrı çalıştır): pasif kuaförde kalmış ileri tarihli onaylı randevu.
-- Sonuç 0 değilse bu randevular panel takviminde görünmez; kuaförü geçici olarak aktif yapıp
-- randevuları taşı ya da iptal et, sonra yeniden pasife al.
--   select s.name as salon, b.name as kuafor, a.starts_at
--     from public.appointments a
--     join public.barbers b on b.id = a.barber_id
--     join public.salons s on s.id = a.salon_id
--    where not b.active and a.status = 'confirmed' and a.starts_at > now()
--    order by a.starts_at;
