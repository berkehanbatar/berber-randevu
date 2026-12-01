-- Puan tek sefer (Berke kararı, m25): müşteri salon puanını BİR KEZ verir, sonradan değiştiremez.
-- m20'deki "14 gün içinde en çok 3 değişiklik, iki değişiklik arası 60 sn" kuralı kalkar.
-- Tablo değişmez: appointment_ratings.edit_count sütunu ve 0–3 CHECK'i geriye uyum için kalır
-- (m20 test/şema beklentileri, eski satırlar); artık hiçbir RPC artırmaz, yeni satırlarda hep 0.
-- updated_at de kalır; yeni satırlarda created_at'e eşittir (UPDATE yolu yok).
-- Değişen: rate_appointment_by_token (ALREADY_RATED) ve get_appointment_by_token (can_rate, edits_left).
-- Dönüş imzaları m20'deki ile aynı: sunucu eylemi ve tipler bozulmaz, drop gerekmez.
-- Tekrar çalıştırılabilir (create or replace; yetkiler her çalıştırmada aynı sonuca götürür).

-- ---------------------------------------------------------------- rate_appointment_by_token
-- Jetonla İLK puanı yazar. Dönüş: yazılan yıldız, puan verme penceresinin sonu (editable_until =
-- işaret anı + 14 gün; get_appointment_by_token.rate_until ile aynı değer, arayüz "son gün" için
-- kullanır), edits_left (hep 0: değişiklik hakkı yok), changed (hep true: başarı = yeni satır).
-- Hatalar (P0001):
--   INVALID_INPUT  p_stars 1–5 dışında ya da null
--   NOT_FOUND      jeton biçimsiz/eşleşmiyor, randevu anonimleşmiş, telefon randevusu ya da salon pasif
--   NOT_ATTENDED   durum completed değil (işaretsiz, gelmedi, iptal)
--   ALREADY_RATED  bu randevu zaten puanlanmış (aynı yıldızla tekrar gönderim dahil; ilk puan kalır)
--   WINDOW_CLOSED  puan yok ve işaret anından (attendance_marked_at) itibaren 14 gün geçmiş
-- ALREADY_RATED, WINDOW_CLOSED'dan önce denetlenir: puanlı randevuda doğru bilgi "zaten puanladın"dır.
-- EDIT_LIMIT ve TOO_FAST kalktı: ikinci yazım hiç olmadığı için sayaç ve 60 sn bekleme anlamsız.
-- Çift tık / eşzamanlı iki ilk gönderim: randevu satırı FOR UPDATE kilitlenir, ikinci çağrı ilkinin
-- satırını görüp ALREADY_RATED alır; ayrıca appointment_id PK'sı ikinci INSERT'i engeller.
-- Kilit panel_mark_attendance ile de yarışı önler (m20'deki gibi).
create or replace function public.rate_appointment_by_token(p_token text, p_stars smallint)
returns table (stars smallint, editable_until timestamptz, edits_left smallint, changed boolean)
language plpgsql volatile security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  v_appt  record;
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

  if exists (select 1 from public.appointment_ratings r where r.appointment_id = v_appt.id) then
    raise exception 'ALREADY_RATED' using errcode = 'P0001';
  end if;

  v_until := v_appt.attendance_marked_at + interval '14 days';
  if now() > v_until then
    raise exception 'WINDOW_CLOSED' using errcode = 'P0001';
  end if;

  -- edit_count varsayılanı 0, updated_at = created_at (m20 sütunları; artık değişmez).
  insert into public.appointment_ratings (appointment_id, salon_id, stars)
  values (v_appt.id, v_appt.salon_id, p_stars);

  return query select p_stars, v_until, 0::smallint, true;
end;
$$;

-- ---------------------------------------------------------------- get_appointment_by_token
-- Dönüş tipi m20'deki ile aynı (create or replace yeter). Değişen iki alan:
--   edits_left  değişiklik hakkı artık yok: puanlanabilir randevuda hep 0 (rate_until null ise null).
--   can_rate    pencere açık VE henüz puan yok (puanlıysa false).
-- Diğer alanlar ve sıraları m20 ile aynı.
create or replace function public.get_appointment_by_token(p_token text)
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
         case when p.rate_until is null then null else 0::smallint end,
         coalesce(p.rate_until >= now() and r.appointment_id is null, false)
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

-- ---------------------------------------------------------------- yetkiler
-- m20 kalıbı: önce herkesten al, sonra yalnız eskisi gibi service_role'e ver (sunucu eylemi
-- Turnstile'ı doğrular). create or replace mevcut yetkileri korur; yine de açıkça yeniden kurulur.
revoke all on function public.rate_appointment_by_token(text, smallint)
  from public, anon, authenticated, service_role;
grant execute on function public.rate_appointment_by_token(text, smallint) to service_role;

revoke all on function public.get_appointment_by_token(text)
  from public, anon, authenticated, service_role;
grant execute on function public.get_appointment_by_token(text) to service_role;
