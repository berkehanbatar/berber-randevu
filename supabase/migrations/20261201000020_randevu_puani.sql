-- Randevu puanı (plan: reports/degerlendirme/plan.md 1.2, 2.1, 2.3, 2.4/4, 4.1, 4.3).
-- Müşteri, salon "geldi" işaretledikten sonra 14 gün içinde salonu 1–5 yıldızla puanlar; yorum yok.
-- Puan 14 gün içinde en çok 3 kez değiştirilebilir, silinemez; iki değişiklik arası en az 60 sn.
-- Okuma ve yazma yalnız jetonlu RPC'lerle (service_role, sunucu eylemi Turnstile'ı doğrulayıp çağırır).
-- Tabloda telefon, ad, IP, cihaz ya da berber kimliği YOK (plan 4.3: berber bazında puan tutulmaz).
-- Tekrar çalıştırılabilir (if not exists / create or replace / drop if exists).

-- ---------------------------------------------------------------- appointments (id, salon_id)
-- Puan satırının salon_id'si randevununkiyle kaymasın diye bileşik FK hedefi (barbers/services
-- kalıbı). id zaten PK olduğundan bu kısıt yeni bir kural getirmez, yalnız FK'ya hedef olur.
do $$
begin
  if not exists (select 1 from pg_constraint
                 where conrelid = 'public.appointments'::regclass
                   and conname = 'appointments_id_salon_id_key') then
    alter table public.appointments
      add constraint appointments_id_salon_id_key unique (id, salon_id);
  end if;
end $$;

-- ---------------------------------------------------------------- appointment_ratings
-- Silme yok: randevu ve salon silinmez (active=false), FK'lar on delete restrict.
create table if not exists public.appointment_ratings (
  appointment_id uuid primary key,
  salon_id       uuid not null,                                  -- sıralama için, RPC randevudan kopyalar
  stars          smallint not null check (stars between 1 and 5),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),             -- son değişiklik (60 sn sınırı buradan)
  edit_count     smallint not null default 0 check (edit_count between 0 and 3),
  constraint appointment_ratings_time_chk check (updated_at >= created_at),
  constraint appointment_ratings_appointment_fk foreign key (appointment_id, salon_id)
    references public.appointments (id, salon_id) on delete restrict,
  constraint appointment_ratings_salon_fk foreign key (salon_id)
    references public.salons (id) on delete restrict
);

-- Salon ortalaması / aylık sıralama (F6-F7) ve salon_id FK'sı için.
create index if not exists appointment_ratings_salon_created_idx
  on public.appointment_ratings (salon_id, created_at);

-- Hiçbir rol tabloya doğrudan erişemez: RLS açık, politika yok, tablo yetkisi yok.
-- Supabase varsayılan yetkileri public şemadaki yeni tabloya anon/authenticated/service_role
-- tam yetki verir: hepsi geri alınır. Erişim yalnız SECURITY DEFINER RPC'lerle.
alter table public.appointment_ratings enable row level security;
revoke all on table public.appointment_ratings from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------- rate_appointment_by_token
-- Jetonla puan verir ya da değiştirir. Dönüş: güncel yıldız, pencere bitişi, kalan değişiklik hakkı.
-- Hatalar (P0001):
--   INVALID_INPUT  p_stars 1–5 dışında ya da null
--   NOT_FOUND      jeton biçimsiz/eşleşmiyor, randevu anonimleşmiş, telefon randevusu (jetonsuz
--                  olmalı; yine de source kontrol edilir) ya da salon pasif
--   NOT_ATTENDED   durum completed değil (işaretsiz, gelmedi, iptal)
--   WINDOW_CLOSED  işaret anından (attendance_marked_at) itibaren 14 gün geçmiş
--   EDIT_LIMIT     puan 3 kez değiştirilmiş
--   TOO_FAST       son değişiklikten bu yana 60 sn geçmemiş
-- Randevu satırı FOR UPDATE kilitlenir: panel_mark_attendance da aynı satırı kilitler, bu yüzden
-- "geldi -> gelmedi" geçişi ile ilk puan yazımı yarışamaz (biri diğerini bekler ve yeni durumu görür).
-- Aynı yıldızla tekrar gönderim no-op'tur: değişiklik hakkı harcanmaz, 60 sn sınırına takılmaz.
-- changed: true = yeni puan ya da farklı yıldız yazıldı; false = no-op (sunucu eylemi önbelleği
-- yalnız gerçek değişimde temizler).
create or replace function public.rate_appointment_by_token(p_token text, p_stars smallint)
returns table (stars smallint, editable_until timestamptz, edits_left smallint, changed boolean)
language plpgsql volatile security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  v_appt  record;
  v_rate  record;
  v_until timestamptz;
begin
  if p_stars is null or p_stars not between 1 and 5 then
    raise exception 'INVALID_INPUT' using errcode = 'P0001';
  end if;
  if p_token is null or p_token !~ '^[0-9a-f]{64}$' then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;

  select a.id, a.salon_id, a.status, a.source, a.anonymized_at, a.attendance_marked_at,
         sa.active as salon_active
    into v_appt
  from public.appointments a
  join public.salons sa on sa.id = a.salon_id
  where a.manage_token_hash = sha256(convert_to(p_token, 'UTF8'))
  for update of a;
  if not found or v_appt.anonymized_at is not null or v_appt.source <> 'online'
     or not v_appt.salon_active then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  if v_appt.status <> 'completed' or v_appt.attendance_marked_at is null then
    raise exception 'NOT_ATTENDED' using errcode = 'P0001';
  end if;

  v_until := v_appt.attendance_marked_at + interval '14 days';
  if now() > v_until then
    raise exception 'WINDOW_CLOSED' using errcode = 'P0001';
  end if;

  select r.stars, r.updated_at, r.edit_count into v_rate
  from public.appointment_ratings r
  where r.appointment_id = v_appt.id;

  if not found then
    insert into public.appointment_ratings (appointment_id, salon_id, stars)
    values (v_appt.id, v_appt.salon_id, p_stars);
    return query select p_stars, v_until, 3::smallint, true;
    return;
  end if;

  if v_rate.stars = p_stars then
    return query select v_rate.stars, v_until, (3 - v_rate.edit_count)::smallint, false;
    return;
  end if;
  if v_rate.edit_count >= 3 then
    raise exception 'EDIT_LIMIT' using errcode = 'P0001';
  end if;
  if now() < v_rate.updated_at + interval '60 seconds' then
    raise exception 'TOO_FAST' using errcode = 'P0001';
  end if;

  update public.appointment_ratings r
     set stars = p_stars, updated_at = now(), edit_count = r.edit_count + 1
   where r.appointment_id = v_appt.id;

  return query select p_stars, v_until, (3 - v_rate.edit_count - 1)::smallint, true;
end;
$$;

-- ---------------------------------------------------------------- get_appointment_by_token
-- Dönüşe puan durumu eklenir (dönüş tipi değiştiği için drop + create):
--   attendance_marked_at  salonun ilk "geldi/gelmedi" işaret anı
--   my_stars              verilmiş puan (yoksa null); pencere kapansa da döner
--   rate_until            puan penceresinin bitişi; null = bu randevu puanlanamaz
--                         (completed değil, telefon randevusu, salon pasif ya da anonimleşmiş)
--   edits_left            kalan değişiklik hakkı (puan yoksa 3); rate_until null ise null
--   can_rate              şu an puan verilebilir/değiştirilebilir mi (pencere açık ve hak var).
--                         60 sn hız sınırı burada sayılmaz; arayüz TOO_FAST hatasını gösterir.
-- Mevcut sütunlar ve sıraları m17'deki ile aynı; yeniler sona eklendi.
drop function if exists public.get_appointment_by_token(text);
create function public.get_appointment_by_token(p_token text)
returns table (appointment_id uuid, salon_name text, salon_slug text, salon_address text,
               salon_phone text, salon_timezone text, service_id uuid, service_ids uuid[],
               service_name text, barber_id uuid, barber_name text, price numeric,
               starts_at timestamptz, ends_at timestamptz, status public.appointment_status,
               customer_name text, changeable boolean,
               attendance_marked_at timestamptz, my_stars smallint, rate_until timestamptz,
               edits_left smallint, can_rate boolean)
language sql stable security definer set search_path = ''
as $$
  select a.id, sa.name, sa.slug, sa.address, sa.phone, sa.timezone, a.service_id,
         coalesce((select array_agg(x.service_id order by x.name) from public.appointment_services x
                   where x.appointment_id = a.id), array[a.service_id]),
         coalesce((select string_agg(x.name, ', ' order by x.name) from public.appointment_services x
                   where x.appointment_id = a.id), sv.name),
         b.id, b.name, a.price,
         a.starts_at, a.ends_at, a.status, a.customer_name,
         (a.status = 'confirmed' and a.starts_at > now()),
         a.attendance_marked_at,
         r.stars,
         p.rate_until,
         case when p.rate_until is null then null
              else (3 - coalesce(r.edit_count, 0))::smallint end,
         coalesce(p.rate_until >= now() and coalesce(r.edit_count, 0) < 3, false)
  from public.appointments a
  join public.salons sa  on sa.id = a.salon_id
  join public.services sv on sv.id = a.service_id
  join public.barbers b  on b.id = a.barber_id
  left join public.appointment_ratings r on r.appointment_id = a.id
  cross join lateral (
    select case when a.status = 'completed' and a.source = 'online' and sa.active
                     and a.anonymized_at is null and a.attendance_marked_at is not null
                then a.attendance_marked_at + interval '14 days' end as rate_until
  ) p
  where p_token ~ '^[0-9a-f]{64}$'
    and a.manage_token_hash = sha256(convert_to(p_token, 'UTF8'));
$$;

-- ---------------------------------------------------------------- panel_mark_attendance
-- Migration 19'daki ile aynı; tek fark RATED_LOCKED kontrolü (m19'da ayrılan yer): "for update"
-- kilidinden SONRA (puan yazımıyla yarışmasın) ve no-op dönüşünden ÖNCE (puanlı randevuya aynı
-- işaret bile kilit hatası alsın). Puanlanmış randevunun durumu artık değişmez; salon kötü puanı
-- "gelmedi" yaparak silemez (plan 2.2, 2.4/4).
-- BİLİNÇLİ KARAR: RATED_LOCKED hatası salona (sahip ya da berber) "bu randevu puanlandı" bilgisini
-- verir; yıldız sayısı ve puanın kendisi verilmez. Bu bilginin aydınlatma metninde anılıp
-- anılmayacağına Berke karar verecek (plan 4.2, F8).
create or replace function public.panel_mark_attendance(p_appointment_id uuid, p_attended boolean)
returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_appt record;
  v_new  public.appointment_status;
begin
  if p_appointment_id is null or p_attended is null then
    raise exception 'INVALID_INPUT' using errcode = 'P0001';
  end if;

  select a.id, a.status, a.ends_at into v_appt
  from public.appointments a
  where a.id = p_appointment_id
    and (public.owns_salon(a.salon_id) or public.is_my_barber(a.barber_id))
  for update of a;
  if not found or v_appt.status not in ('confirmed', 'completed', 'no_show') then
    raise exception 'NOT_CHANGEABLE' using errcode = 'P0001';
  end if;
  if v_appt.ends_at > now() then
    raise exception 'NOT_STARTED' using errcode = 'P0001';
  end if;
  if v_appt.ends_at <= now() - interval '7 days' then
    raise exception 'TOO_OLD' using errcode = 'P0001';
  end if;

  if exists (select 1 from public.appointment_ratings r where r.appointment_id = v_appt.id) then
    raise exception 'RATED_LOCKED' using errcode = 'P0001';
  end if;

  v_new := case when p_attended then 'completed'::public.appointment_status
                else 'no_show'::public.appointment_status end;
  if v_new = v_appt.status then
    return v_new::text;
  end if;

  update public.appointments a
     set status = v_new,
         attendance_marked_at = coalesce(a.attendance_marked_at, now()),
         attendance_marked_by = (select auth.uid())
   where a.id = v_appt.id;

  return v_new::text;
end;
$$;

-- ---------------------------------------------------------------- anonymize_old_appointments
-- m17'deki son hâliyle aynı; ek olarak attendance_marked_by (işaretleyen çalışanın auth kimliği)
-- da boşaltılır: müşteri verisi anonimleşince randevuya bağlı çalışan izi de kalmasın (KVKK).
-- attendance_marked_at ve durum kalır (istatistik); appointment_ratings satırı silinmez, jeton
-- özeti silindiği için artık hiçbir yoldan değiştirilemez ve anonim istatistik olarak kalır.
create or replace function public.anonymize_old_appointments()
returns int
language sql
security definer
set search_path = ''
as $$
  with g as (
    update public.appointments
       set customer_name = null,
           customer_phone = null,
           manage_token_hash = null,
           attendance_marked_by = null,
           anonymized_at = now()
     where anonymized_at is null
       and starts_at < now() - interval '2 years'
    returning 1
  )
  select count(*)::int from g;
$$;

-- ---------------------------------------------------------------- yetkiler
-- Supabase varsayılan yetkileri yeni fonksiyona anon/authenticated execute verir: geri al.
-- Jetonlu uçlar yalnız service_role'e açık (m2/m17 kalıbı; sunucu eylemi Turnstile'ı doğrular).
revoke all on function public.rate_appointment_by_token(text, smallint)
  from public, anon, authenticated;
grant execute on function public.rate_appointment_by_token(text, smallint) to service_role;

revoke all on function public.get_appointment_by_token(text) from public, anon, authenticated;
grant execute on function public.get_appointment_by_token(text) to service_role;

revoke all on function public.panel_mark_attendance(uuid, boolean)
  from public, anon, authenticated, service_role;
grant execute on function public.panel_mark_attendance(uuid, boolean) to authenticated;

revoke all on function public.anonymize_old_appointments() from public, anon, authenticated;
grant execute on function public.anonymize_old_appointments() to service_role;
