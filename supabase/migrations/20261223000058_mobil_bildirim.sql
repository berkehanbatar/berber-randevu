-- Migration 58: iPhone panel uygulaması için bildirimler (Berke isteği, 2026-12-22).
--   1) Yeni / iptal / saati değişen randevu bildirimi
--   2) Randevudan N dakika önce hatırlatma
--   3) Canlı Etkinlik (kilit ekranı + Dynamic Island): sıradaki randevuya geri sayım, uygulama
--      kapalıyken de sunucudan başlar, randevu değişince güncellenir, gün bitince kapanır
-- Gönderimi supabase/functions/mobil-bildirim yapar (APNs). Burada yalnız "kime, ne gidecek" kararı var.
--
-- KVKK: Apple'a müşterinin adı ve telefonu GİTMEZ (APNs içeriği uçtan uca şifreli değil); işler
-- yalnız saat, hizmet ve kuaför adı taşır. Cihaz anahtarları personelin kendi cihazına aittir, açık
-- rızayla (consent_version) saklanır, cihaz kapatılınca ya da 12 ay sonra silinir.
--
-- Kurulum: Vault'ta 'mobil_bildirim_url' ve 'mobil_bildirim_anahtari' yoksa hiçbir çağrı yapılmaz
-- (migration tek başına uygulanabilir, randevu akışını etkilemez). Adımlar: mobil/YAYIN.md.

create extension if not exists pg_net;

-- ------------------------------------------------------------------ tablolar
create table if not exists public.mobile_devices (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references auth.users (id) on delete cascade,
  salon_id        uuid not null references public.salons (id) on delete cascade,
  session_id      uuid, -- kaydı yapan oturum: oturum kapanınca (çıkış, şifre değişimi) gönderim durur
  device_key      text not null unique check (device_key ~ '^[0-9a-f]{64}$'), -- uygulamanın ürettiği rastgele anahtar
  apns_token      text check (apns_token ~ '^[0-9a-f]{64,200}$'),
  apns_env        text not null default 'production' check (apns_env in ('production', 'sandbox')),
  consent_version text not null check (char_length(consent_version) between 1 and 100),
  notify_new      boolean not null default true,
  notify_cancel   boolean not null default true,
  notify_change   boolean not null default true,
  remind_minutes  int not null default 15 check (remind_minutes in (0, 5, 10, 15, 30, 60)), -- 0 = kapalı
  live_on         boolean not null default true,
  live_lead       int not null default 60 check (live_lead in (15, 30, 60, 90, 120)),
  barber_filter   uuid references public.barbers (id) on delete set null, -- sahip: yalnız bu kuaför
  -- Canlı Etkinlik durumu: cihaz başına en çok bir etkinlik
  start_token     text check (start_token ~ '^[0-9a-f]{64,}$' and char_length(start_token) <= 400),
  live_token      text check (live_token ~ '^[0-9a-f]{64,}$' and char_length(live_token) <= 400),
  live_state      jsonb,        -- en son gönderilen içerik (null = etkinlik yok)
  live_started_at timestamptz,
  consented_at    timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists mobile_devices_salon_idx on public.mobile_devices (salon_id);
create index if not exists mobile_devices_user_idx on public.mobile_devices (user_id);

create table if not exists public.mobile_outbox (
  id             bigint generated always as identity primary key,
  appointment_id uuid not null references public.appointments (id) on delete cascade,
  kind           text not null check (kind in ('yeni', 'iptal', 'degisti')),
  old_barber_id  uuid, -- randevu başka kuaföre geçtiyse eskisi de haber alır
  actor          uuid, -- işlemi yapan personel kendi işleminin bildirimini almaz
  attempts       int not null default 0,
  claimed_at     timestamptz,
  created_at     timestamptz not null default now()
);

create table if not exists public.mobile_reminders (
  device_id      uuid not null references public.mobile_devices (id) on delete cascade,
  appointment_id uuid not null references public.appointments (id) on delete cascade,
  starts_at      timestamptz not null, -- saat değişirse yeni saat için yeniden hatırlatılır
  primary key (device_id, appointment_id, starts_at)
);

alter table public.mobile_devices enable row level security;
alter table public.mobile_outbox enable row level security;
alter table public.mobile_reminders enable row level security;
-- Hiçbir role doğrudan erişim yok; yalnız aşağıdaki RPC'ler.
revoke all on public.mobile_devices, public.mobile_outbox, public.mobile_reminders from public, anon, authenticated, service_role;

-- ------------------------------------------------------------------ kapsam
-- Kullanıcının bildirim alacağı kuaförler: sahip hepsi (ya da seçtiği), kuaför yalnız kendisi.
-- Yönetici destek erişimi (m32) bilerek dışarıda.
create or replace function public._mobil_kapsam(p_user uuid, p_salon uuid, p_filtre uuid)
returns setof uuid
language sql stable security definer set search_path = ''
as $$
  select b.id
    from public.barbers b join public.salons s on s.id = b.salon_id
   where s.id = p_salon and s.active and b.active
     and ((s.owner_id = p_user and (p_filtre is null or b.id = p_filtre)) or b.user_id = p_user);
$$;
-- Kayıp telefonda şifre değişince o cihaza bildirim gitmesin: oturum sunucuda yaşıyor olmalı.
create or replace function public._mobil_oturum_var(p_oturum uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from auth.sessions s where s.id = p_oturum);
$$;
revoke execute on function public._mobil_kapsam(uuid, uuid, uuid), public._mobil_oturum_var(uuid)
  from public, anon, authenticated, service_role;

-- ------------------------------------------------------------------ uygulamanın çağırdığı RPC'ler
create or replace function public.mobil_cihaz_kaydet(
  p_salon_id uuid, p_device_key text, p_apns_token text, p_apns_env text, p_consent_version text, p_ayar jsonb)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid    uuid := (select auth.uid());
  v_oturum uuid := nullif((select auth.jwt()) ->> 'session_id', '')::uuid;
  v_filtre uuid := nullif(p_ayar ->> 'kuafor', '')::uuid;
begin
  if v_uid is null or not public._push_salonum(p_salon_id) then
    raise exception 'NOT_OWNER' using errcode = 'P0001';
  end if;
  if v_filtre is not null and not exists (
    select 1 from public.barbers b where b.id = v_filtre and b.salon_id = p_salon_id
  ) then
    raise exception 'BARBER_NOT_FOUND' using errcode = 'P0001';
  end if;
  -- Aynı APNs adresi tek satırda durur (uygulama silinip yeniden kurulunca anahtar değişir).
  delete from public.mobile_devices where apns_token = p_apns_token and device_key <> p_device_key;
  -- Telefon başka hesaba geçtiyse eski hesabın etkinlik durumu taşınmaz.
  delete from public.mobile_devices where device_key = p_device_key and user_id <> v_uid;
  insert into public.mobile_devices as d
    (user_id, salon_id, session_id, device_key, apns_token, apns_env, consent_version,
     notify_new, notify_cancel, notify_change, remind_minutes, live_on, live_lead, barber_filter)
  values
    (v_uid, p_salon_id, v_oturum, p_device_key, p_apns_token, p_apns_env, p_consent_version,
     coalesce((p_ayar ->> 'yeni')::boolean, true), coalesce((p_ayar ->> 'iptal')::boolean, true),
     coalesce((p_ayar ->> 'degisti')::boolean, true), coalesce((p_ayar ->> 'hatirlat')::int, 15),
     coalesce((p_ayar ->> 'canli')::boolean, true), coalesce((p_ayar ->> 'canliOnce')::int, 60), v_filtre)
  on conflict (device_key) do update
    set salon_id = excluded.salon_id, session_id = excluded.session_id, apns_token = excluded.apns_token, apns_env = excluded.apns_env,
        consented_at = case when d.consent_version = excluded.consent_version then d.consented_at else now() end,
        consent_version = excluded.consent_version,
        notify_new = excluded.notify_new, notify_cancel = excluded.notify_cancel, notify_change = excluded.notify_change,
        remind_minutes = excluded.remind_minutes, live_on = excluded.live_on, live_lead = excluded.live_lead,
        barber_filter = excluded.barber_filter, updated_at = now();
  -- Kişi başına en çok 10 cihaz.
  delete from public.mobile_devices
   where id in (select id from public.mobile_devices where user_id = v_uid order by updated_at desc offset 10);
end;
$$;

-- p_tur: 'baslat' = uzaktan başlatma anahtarı, 'etkinlik' = çalışan etkinliğin anahtarı,
-- 'bitti' = cihazda etkinlik kalmadı (kullanıcı kapattı ya da uygulama bitirdi).
-- p_durum: etkinliği uygulama kendisi başlattıysa/güncellediyse gösterdiği içerik (sunucu aynı
-- içeriği yeniden göndermesin).
create or replace function public.mobil_canli_bildir(p_device_key text, p_tur text, p_token text, p_durum jsonb default null)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if p_tur not in ('baslat', 'etkinlik', 'bitti') or pg_column_size(p_durum) > 4000 then
    raise exception 'INVALID_INPUT' using errcode = 'P0001';
  end if;
  update public.mobile_devices d
     set start_token = case when p_tur = 'baslat' then p_token else d.start_token end,
         live_token = case p_tur when 'etkinlik' then p_token when 'bitti' then null else d.live_token end,
         live_state = case when p_tur = 'etkinlik' and p_durum is not null then p_durum else d.live_state end,
         live_started_at = case when p_tur = 'etkinlik' then coalesce(d.live_started_at, now()) else d.live_started_at end,
         updated_at = now()
   where d.device_key = p_device_key and d.user_id = (select auth.uid());
end;
$$;

create or replace function public.mobil_cihaz_sil(p_device_key text)
returns void
language sql security definer set search_path = ''
as $$
  delete from public.mobile_devices where device_key = p_device_key and user_id = (select auth.uid());
$$;

revoke execute on function public.mobil_cihaz_kaydet(uuid, text, text, text, text, jsonb),
  public.mobil_canli_bildir(text, text, text, jsonb), public.mobil_cihaz_sil(text) from public, anon, service_role;
grant execute on function public.mobil_cihaz_kaydet(uuid, text, text, text, text, jsonb),
  public.mobil_canli_bildir(text, text, text, jsonb), public.mobil_cihaz_sil(text) to authenticated;

-- ------------------------------------------------------------------ canlı etkinlik kararı
-- Cihazda şu an ne görünmeli? null = etkinlik olmamalı. Zamanlar epoch milisaniye.
-- faz 'bekliyor': sıradaki randevuya geri sayım. 'koltukta': süren randevunun bitişine geri sayım
-- (yalnız tek kuaför izleniyorsa; salonun tamamında aynı anda birden çok koltuk dolu olabilir).
create or replace function public._mobil_canli_durum(d public.mobile_devices)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_kapsam uuid[] := array(select public._mobil_kapsam(d.user_id, d.salon_id, d.barber_filter));
  v_tek    boolean := coalesce(array_length(v_kapsam, 1), 0) = 1;
  v_tz     text;
  r        record;
  s        record;
begin
  if not d.live_on or v_kapsam = '{}' or not public._mobil_oturum_var(d.session_id) then return null; end if;
  select sa.timezone into v_tz from public.salons sa where sa.id = d.salon_id;

  select a.id, a.starts_at, a.ends_at, b.name as kuafor into r
    from public.appointments a join public.barbers b on b.id = a.barber_id
   where a.barber_id = any (v_kapsam) and a.status = 'confirmed'
     and a.starts_at <= now() + make_interval(mins => d.live_lead)
     and (a.starts_at > now() or (v_tek and a.ends_at > now()))
   order by a.starts_at, a.id
   limit 1;
  if not found then return null; end if;

  -- Aynı gün içindeki bir sonraki randevu ve kalan sayısı.
  select min(a.starts_at) as bas, count(*)::int as kalan into s
    from public.appointments a
   where a.barber_id = any (v_kapsam) and a.status = 'confirmed' and a.id <> r.id
     and (a.starts_at, a.id) > (r.starts_at, r.id)
     and (a.starts_at at time zone v_tz)::date = (now() at time zone v_tz)::date;

  return jsonb_build_object(
    'faz', case when r.starts_at > now() then 'bekliyor' else 'koltukta' end,
    'id', r.id,
    'bas', (extract(epoch from r.starts_at) * 1000)::bigint,
    'bit', (extract(epoch from r.ends_at) * 1000)::bigint,
    'hizmet', coalesce((select string_agg(x.name, ', ' order by x.name)
                          from public.appointment_services x where x.appointment_id = r.id), ''),
    'kuafor', r.kuafor,
    'sonraki', case when s.bas is null then null else (extract(epoch from s.bas) * 1000)::bigint end,
    'kalan', s.kalan);
end;
$$;

-- Yapılacak iş: 'start' | 'update' | 'end' | 'unut' (yalnız kaydı temizle) | null.
create or replace function public._mobil_canli_eylem(d public.mobile_devices, p_durum jsonb)
returns text
language sql stable security definer set search_path = ''
as $$
  select case
    -- Anahtarı sonradan ulaşan etkinlik de kapatılır (başlatıldı, anahtar gelmeden randevu iptal oldu).
    when p_durum is null then case when d.live_token is not null then 'end' when d.live_state is not null then 'unut' end
    when d.live_state is null and d.live_token is null then case when d.start_token is not null then 'start' end
    -- iOS etkinliği 8 saatte kapatır; dolmadan bitir, sonraki dakikada yenisi başlasın.
    when d.live_token is not null and d.live_started_at < now() - interval '7 hours 45 minutes' then 'end'
    when p_durum = d.live_state then null
    when d.live_token is not null then 'update'
    -- Etkinliğin anahtarı yok (kullanıcı kapattı ya da anahtar ulaşmadı): aynı randevu için ısrar
    -- etme, sıradaki randevu için yenisini başlat.
    when d.start_token is not null and p_durum ->> 'faz' = 'bekliyor'
         and p_durum ->> 'id' is distinct from d.live_state ->> 'id'
         and d.live_started_at < now() - interval '5 minutes' then 'start' -- anahtar yolda olabilir
  end;
$$;

-- Hatırlatma zamanı gelmiş (cihaz, randevu) çiftleri. Hatırlatma penceresi içinde alınan randevu
-- için "yeni randevu" bildirimi zaten yeni gitti; ayrıca hatırlatılmaz.
create or replace function public._mobil_hatirlatmalar()
returns table (device_id uuid, appointment_id uuid, starts_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select d.id, a.id, a.starts_at
    from public.mobile_devices d
    join public.appointments a on a.salon_id = d.salon_id
   where d.remind_minutes > 0 and d.apns_token is not null and public._mobil_oturum_var(d.session_id)
     and a.status = 'confirmed' and a.starts_at > now()
     and a.starts_at <= now() + make_interval(mins => d.remind_minutes)
     and a.created_at < a.starts_at - make_interval(mins => d.remind_minutes)
     and a.barber_id in (select public._mobil_kapsam(d.user_id, d.salon_id, d.barber_filter))
     and not exists (select 1 from public.mobile_reminders m
                      where m.device_id = d.id and m.appointment_id = a.id and m.starts_at = a.starts_at);
$$;
revoke execute on function public._mobil_canli_durum(public.mobile_devices),
  public._mobil_canli_eylem(public.mobile_devices, jsonb), public._mobil_hatirlatmalar()
  from public, anon, authenticated, service_role;

-- ------------------------------------------------------------------ gönderici fonksiyonun RPC'leri
-- İşleri alır ve alındı diye işaretler. Tek seferde tek gönderici (danışma kilidi).
create or replace function public.mobil_isler_al()
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_kutu bigint[];
  v_bildirim jsonb;
  v_hatirlat jsonb;
  v_canli jsonb := '[]'::jsonb;
  d public.mobile_devices;
  v_durum jsonb;
  v_eylem text;
begin
  perform pg_advisory_xact_lock(580058);

  delete from public.mobile_outbox where attempts >= 3 or created_at < now() - interval '1 hour';
  with al as (
    update public.mobile_outbox o set claimed_at = now(), attempts = o.attempts + 1
     where o.id in (select x.id from public.mobile_outbox x
                     where x.claimed_at is null or x.claimed_at < now() - interval '2 minutes'
                     order by x.id limit 100)
    returning o.id
  ) select coalesce(array_agg(al.id), '{}') into v_kutu from al;

  select coalesce(jsonb_agg(jsonb_build_object(
           'kutu', o.id, 'cihaz', dv.id, 'token', dv.apns_token, 'ortam', dv.apns_env, 'tur', o.kind,
           'randevu', a.id, 'bas', a.starts_at, 'tz', s.timezone, 'kuafor', b.name,
           'hizmet', (select string_agg(x.name, ', ' order by x.name)
                        from public.appointment_services x where x.appointment_id = a.id))), '[]'::jsonb)
    into v_bildirim
    from public.mobile_outbox o
    join public.appointments a on a.id = o.appointment_id
    join public.salons s on s.id = a.salon_id
    join public.barbers b on b.id = a.barber_id
    join public.mobile_devices dv on dv.salon_id = a.salon_id and dv.apns_token is not null
   where o.id = any (v_kutu)
     and dv.user_id is distinct from o.actor and public._mobil_oturum_var(dv.session_id)
     and case o.kind when 'yeni' then dv.notify_new when 'iptal' then dv.notify_cancel else dv.notify_change end
     and exists (select 1 from public._mobil_kapsam(dv.user_id, dv.salon_id, dv.barber_filter) k
                  where k in (a.barber_id, o.old_barber_id));

  with yeni as (
    insert into public.mobile_reminders (device_id, appointment_id, starts_at)
    select h.device_id, h.appointment_id, h.starts_at from public._mobil_hatirlatmalar() h
    on conflict do nothing
    returning mobile_reminders.device_id, mobile_reminders.appointment_id
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'cihaz', dv.id, 'token', dv.apns_token, 'ortam', dv.apns_env, 'tur', 'hatirlat',
           'randevu', a.id, 'bas', a.starts_at, 'tz', s.timezone, 'kuafor', b.name,
           'dakika', greatest(1, ceil(extract(epoch from a.starts_at - now()) / 60))::int,
           'hizmet', (select string_agg(x.name, ', ' order by x.name)
                        from public.appointment_services x where x.appointment_id = a.id))), '[]'::jsonb)
    into v_hatirlat
    from yeni y
    join public.mobile_devices dv on dv.id = y.device_id
    join public.appointments a on a.id = y.appointment_id
    join public.salons s on s.id = a.salon_id
    join public.barbers b on b.id = a.barber_id;

  for d in select * from public.mobile_devices x
            where x.start_token is not null or x.live_token is not null or x.live_state is not null
            for update
  loop
    v_durum := public._mobil_canli_durum(d);
    v_eylem := public._mobil_canli_eylem(d, v_durum);
    continue when v_eylem is null;
    if v_eylem <> 'unut' then
      v_canli := v_canli || jsonb_build_object(
        'cihaz', d.id, 'ortam', d.apns_env, 'eylem', v_eylem,
        'token', case when v_eylem = 'start' then d.start_token else d.live_token end,
        'durum', coalesce(v_durum, d.live_state));
    end if;
    update public.mobile_devices x
       set live_state = case when v_eylem in ('end', 'unut') then null else v_durum end,
           live_token = case when v_eylem = 'update' then x.live_token end,
           live_started_at = case v_eylem when 'start' then now() when 'update' then x.live_started_at end
     where x.id = d.id;
  end loop;

  return jsonb_build_object('kutu', to_jsonb(v_kutu), 'bildirimler', v_bildirim || v_hatirlat, 'canli', v_canli);
end;
$$;

-- Sonuç: tamam = teslim edilen kutu satırları; gecersiz = APNs'in artık tanımadığı cihaz adresleri;
-- canli_kapali = kullanıcının kapattığı etkinlikler; baslat_hata = başlatılamayanlar (yeniden
-- denenir); baslat_gecersiz = geçersiz uzaktan başlatma anahtarı; canli_tekrar = geçici hatayla
-- gönderilemeyen güncelleme/bitirme [{cihaz, token}]; hatirlat_tekrar = [{cihaz, randevu}].
create or replace function public.mobil_isler_bitir(p jsonb)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  dizi text := '[]';
begin
  delete from public.mobile_outbox
   where id in (select x::bigint from jsonb_array_elements_text(coalesce(p -> 'tamam', dizi::jsonb)) x);
  update public.mobile_devices set apns_token = null
   where id in (select x::uuid from jsonb_array_elements_text(coalesce(p -> 'gecersiz', dizi::jsonb)) x);
  update public.mobile_devices set live_token = null
   where id in (select x::uuid from jsonb_array_elements_text(coalesce(p -> 'canli_kapali', dizi::jsonb)) x);
  -- Boş durum "ekranda ne olduğu bilinmiyor" demektir: sonraki dakikada güncellenir ya da kapatılır.
  update public.mobile_devices d
     set live_token = coalesce(d.live_token, x ->> 'token'), live_state = '{}'::jsonb, live_started_at = coalesce(d.live_started_at, now())
    from jsonb_array_elements(coalesce(p -> 'canli_tekrar', dizi::jsonb)) x
   where d.id = (x ->> 'cihaz')::uuid and (d.live_token = x ->> 'token' or (d.live_token is null and d.live_state is null));
  delete from public.mobile_reminders m
   using jsonb_array_elements(coalesce(p -> 'hatirlat_tekrar', dizi::jsonb)) x
   where m.device_id = (x ->> 'cihaz')::uuid and m.appointment_id = (x ->> 'randevu')::uuid;
  update public.mobile_devices set live_state = null, live_started_at = null
   where id in (select x::uuid from jsonb_array_elements_text(coalesce(p -> 'baslat_hata', dizi::jsonb)) x);
  update public.mobile_devices set start_token = null, live_state = null, live_started_at = null
   where id in (select x::uuid from jsonb_array_elements_text(coalesce(p -> 'baslat_gecersiz', dizi::jsonb)) x);
end;
$$;
revoke execute on function public.mobil_isler_al(), public.mobil_isler_bitir(jsonb) from public, anon, authenticated;
grant execute on function public.mobil_isler_al(), public.mobil_isler_bitir(jsonb) to service_role;

-- ------------------------------------------------------------------ dürtme (pg_net) ve tetikleyici
create or replace function public._mobil_durt()
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_url text;
  v_key text;
begin
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'mobil_bildirim_url';
  select decrypted_secret into v_key from vault.decrypted_secrets where name = 'mobil_bildirim_anahtari';
  if v_url is null or v_key is null then return; end if;
  perform net.http_post(url := v_url, headers := jsonb_build_object('x-mobil-anahtar', v_key), timeout_milliseconds := 20000);
end;
$$;

-- Her dakika: yalnız iş varsa göndericiyi çağırır (boş dakikada dış istek yok).
create or replace function public._mobil_tik()
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if exists (select 1 from public.mobile_outbox o where o.claimed_at is null or o.claimed_at < now() - interval '2 minutes')
     or exists (select 1 from public._mobil_hatirlatmalar())
     or exists (select 1 from public.mobile_devices d
                 where (d.start_token is not null or d.live_token is not null or d.live_state is not null)
                   and public._mobil_canli_eylem(d, public._mobil_canli_durum(d)) is not null)
  then
    perform public._mobil_durt();
  end if;
end;
$$;

-- Randevu değişince kuyruğa yazar. Bildirim hatası randevu işlemini ASLA bozmaz.
create or replace function public._mobil_randevu_tetik()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_tur text;
begin
  if tg_op = 'INSERT' then
    if new.status = 'confirmed' and new.source <> 'walk_in' and new.starts_at > now() then v_tur := 'yeni'; end if;
  elsif old.status = 'confirmed' and new.status = 'cancelled' and old.starts_at > now() then
    v_tur := 'iptal';
  elsif old.status = 'confirmed' and new.status = 'confirmed'
        and (new.starts_at <> old.starts_at or new.barber_id <> old.barber_id) then
    v_tur := 'degisti';
  end if;
  if v_tur is null and tg_op = 'INSERT' then return null; end if;
  if not exists (select 1 from public.mobile_devices d where d.salon_id = new.salon_id) then return null; end if;
  if v_tur is not null then
    insert into public.mobile_outbox (appointment_id, kind, old_barber_id, actor)
    values (new.id, v_tur,
            case when tg_op = 'UPDATE' and new.barber_id <> old.barber_id then old.barber_id end,
            (select auth.uid()));
  end if;
  perform public._mobil_durt();
  return null;
exception when others then
  raise warning 'mobil bildirim kuyruğu: %', sqlstate;
  return null;
end;
$$;
revoke execute on function public._mobil_durt(), public._mobil_tik(), public._mobil_randevu_tetik()
  from public, anon, authenticated, service_role;

drop trigger if exists appointments_mobil_bildirim on public.appointments;
create trigger appointments_mobil_bildirim
  after insert or update of status, starts_at, barber_id on public.appointments
  for each row execute function public._mobil_randevu_tetik();

-- ------------------------------------------------------------------ saklama
create or replace function public.mobil_temizle()
returns integer
language plpgsql security definer set search_path = ''
as $$
declare n int;
begin
  delete from public.mobile_reminders where starts_at < now() - interval '1 day';
  delete from public.mobile_outbox where created_at < now() - interval '1 day';
  -- Oturumu kapanmış cihaz: çalışan etkinliği kapatmak için 1 gün beklenir.
  delete from public.mobile_devices d
   where d.consented_at < now() - interval '12 months'
      or (d.updated_at < now() - interval '1 day' and not public._mobil_oturum_var(d.session_id));
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke execute on function public.mobil_temizle() from public, anon, authenticated;
grant execute on function public.mobil_temizle() to service_role;

select cron.schedule('mobil-bildirim', '* * * * *', $$select public._mobil_tik()$$);
select cron.schedule('mobil-temizle', '32 3 * * *', $$select public.mobil_temizle()$$);

notify pgrst, 'reload schema';
