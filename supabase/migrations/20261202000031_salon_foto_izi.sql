-- Migration 31: salon fotoğrafı beyan izi (kvkk-denetci bulgusu, m30 devamı).
-- Sorun: m30'da fotoğraf silinince satırla birlikte sahibin "kişi onay verdi" beyanı da
-- (consent_at, consent_version, consent_by) kayboluyor; sonradan "rızam olmadan yayınlandı"
-- itirazında hesap verebilirlik kanıtı kalmıyor (KVKK m.12).
-- Çözüm: salon_photos satırı silinince beyan bilgisi salon_photo_log'a kopyalanır. Fotoğrafın
-- kendisi tutulmaz (dosya Storage'dan silinir; yalnız yol metni kalır). Ad/telefon yok.
-- Erişim: m21 card_consent_log kalıbı; hiçbir role tablo yetkisi yok, RLS açık, politika yok.
-- Yalnız SECURITY DEFINER tetikleyici yazar, yalnız pg_cron temizlik işi siler.
-- Saklama: her satır silinme anından (zaman) 2 yıl sonra silinir (Berke kararı; görsel/kişilik
-- hakkı itirazları için makul süre, aydınlatma metninde yazılı).

create table if not exists public.salon_photo_log (
  id               bigint generated always as identity primary key,
  salon_id         uuid not null references public.salons (id),
  path             text not null check (char_length(path) <= 200),
  consent_at       timestamptz not null,
  consent_version  text not null check (char_length(consent_version) between 1 and 60),
  consent_by       uuid references auth.users (id) on delete set null,
  zaman            timestamptz not null default now(),
  yapan            uuid references auth.users (id) on delete set null  -- NULL: service role / yönetici
);
create index if not exists salon_photo_log_salon_idx on public.salon_photo_log (salon_id, zaman);
create index if not exists salon_photo_log_zaman_idx on public.salon_photo_log (zaman);
create index if not exists salon_photo_log_consent_by_idx on public.salon_photo_log (consent_by) where consent_by is not null;
create index if not exists salon_photo_log_yapan_idx on public.salon_photo_log (yapan) where yapan is not null;
alter table public.salon_photo_log enable row level security;
revoke all on public.salon_photo_log from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------- tetikleyici: silinen beyanı sakla
create or replace function public._salon_photos_log_delete()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.salon_photo_log (salon_id, path, consent_at, consent_version, consent_by, yapan)
  values (old.salon_id, old.path, old.consent_at, old.consent_version, old.consent_by, (select auth.uid()));
  return old;
end;
$$;
revoke all on function public._salon_photos_log_delete() from public, anon, authenticated, service_role;

drop trigger if exists salon_photos_log_delete on public.salon_photos;
create trigger salon_photos_log_delete
  after delete on public.salon_photos
  for each row execute function public._salon_photos_log_delete();

-- ---------------------------------------------------------------- saklama: 2 yıl
-- Append-only istisnası yalnız bu fonksiyondur (m23 purge_card_consent_log kalıbı): tablo sahibi
-- yetkisiyle siler, hiçbir rol çağıramaz, yalnız pg_cron (postgres) çalıştırır. Dönüş: silinen sayı.
create or replace function public.purge_salon_photo_log()
returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_n int;
begin
  delete from public.salon_photo_log where zaman < now() - interval '2 years';
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;
revoke all on function public.purge_salon_photo_log() from public, anon, authenticated, service_role;

-- pg_cron: her gün 00:55 UTC (İstanbul 03:55). İdempotent (aynı adlı iş güncellenir).
create extension if not exists pg_cron;
select cron.schedule(
  'salon-foto-iz-temizle',
  '55 0 * * *',
  $$select public.purge_salon_photo_log()$$
);
