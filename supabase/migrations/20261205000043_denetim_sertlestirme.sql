-- Migration 43: teknik denetim (2026-12-05) veritabanı sertleştirmeleri.
--
-- O1  book_appointment salon başına kilitlenir (pg_advisory_xact_lock): "telefon başına 3 yaklaşan
--     randevu" sayımı eşzamanlı isteklerle aşılamaz. Salon başına son 1 saatte en çok 30 internet
--     randevusu (SLOW_DOWN): Turnstile'ı geçen bir saldırgan salonun takvimini dolduramaz.
-- D11 "Fark etmez" seçiminde, seçilen berber aynı anda başkasına verilirse (exclusion_violation)
--     uygun başka berber 3 kez denenir; ancak hepsi doluysa SLOT_TAKEN.
-- O12 Hiçbir randevu 400 günden ileri bir tarihe yazılamaz (TOO_FAR); panelden ekleme/taşıma dahil.
-- D2  working_hours yalnız panel_set_working_hours (security definer) ile değişir; tabloya doğrudan
--     yazma yetkisi kalkar. slot_step_minutes panelden değiştirilemez (ızgara 30 dk baloncuğa göre).
-- D3  push_subscribe yalnız bilinen tarayıcı push servislerinin adresini kabul eder (SSRF: bildirimi
--     gönderen sunucu bu adrese istek atar; RPC PostgREST'ten doğrudan çağrılabildiği için DB'de de).
-- D5  _phone_hash Vault anahtarı yoksa NULL döndürmez, CONFIG hatası verir (yasak sessizce atlanmaz).
-- D6  salon_photos rıza sütunları (consent_by/at/version) oturum açmış kullanıcıya okunmaz; yalnız iz.

-- ------------------------------------------------------------------ O1 + D11: book_appointment
create index if not exists appointments_online_created_idx
  on public.appointments (salon_id, created_at) where source = 'online';

create or replace function public.book_appointment(
  p_service_ids uuid[],
  p_barber_id uuid,              -- null = "fark etmez"
  p_starts_at timestamptz,
  p_customer_name text,
  p_customer_phone text,
  p_consent_version text,
  p_notice_version text)
returns table (appointment_id uuid, assigned_barber_id uuid, starts_at timestamptz,
               ends_at timestamptz, manage_token text)
language plpgsql volatile security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  v_ids     uuid[] := public._valid_service_ids(p_service_ids);
  v_name    text := btrim(p_customer_name);
  v_phone   text := public._normalize_tr_phone(p_customer_phone);
  v_consent text := nullif(btrim(p_consent_version), '');
  v_notice  text := nullif(btrim(p_notice_version), '');
  v_svc     record;
  v_barber  uuid;
  v_price   numeric(10, 2);
  v_ends    timestamptz;
  v_token   text;
  v_id      uuid;
  v_deneme  int := 0;
begin
  if v_name is null or char_length(v_name) not between 2 and 100 then
    raise exception 'INVALID_NAME' using errcode = 'P0001';
  end if;
  if v_phone is null then
    raise exception 'INVALID_PHONE' using errcode = 'P0001';
  end if;
  if v_consent is null or v_notice is null then
    raise exception 'CONSENT_REQUIRED' using errcode = 'P0001';
  end if;
  if v_ids is null then
    raise exception 'SERVICE_NOT_FOUND' using errcode = 'P0001';
  end if;

  select s.salon_id, s.duration_minutes into v_svc from public.services s where s.id = v_ids[1];

  -- Aynı salona gelen internet randevuları sırayla işlenir (işlem bitince kilit kalkar): aşağıdaki
  -- iki sayım eşzamanlı isteklerle aşılamaz. Kilit yalnız bu salonun book_appointment çağrılarını bekletir.
  perform pg_advisory_xact_lock(hashtextextended('book_appointment:' || v_svc.salon_id::text, 0));

  if (select count(*) from public.appointments a
      where a.salon_id = v_svc.salon_id and a.customer_phone = v_phone
        and a.status = 'confirmed' and a.starts_at > now()) >= 3 then
    raise exception 'TOO_MANY_APPOINTMENTS' using errcode = 'P0001';
  end if;

  if (select count(*) from public.appointments a
      where a.salon_id = v_svc.salon_id and a.source = 'online'
        and a.created_at > now() - interval '1 hour') >= 30 then
    raise exception 'SLOW_DOWN' using errcode = 'P0001';
  end if;

  v_ends  := p_starts_at + make_interval(mins => v_svc.duration_minutes);
  v_token := encode(extensions.gen_random_bytes(32), 'hex');

  loop
    v_barber := public._pick_barber_multi(v_ids, p_starts_at, p_barber_id, null, null);
    if v_barber is null then
      raise exception 'SLOT_TAKEN' using errcode = 'P0001';
    end if;

    select sum(bs.price) into v_price from public.barber_services bs
    where bs.barber_id = v_barber and bs.service_id = any (v_ids);

    begin
      insert into public.appointments
        (salon_id, barber_id, service_id, starts_at, ends_at, source, price,
         customer_name, customer_phone, manage_token_hash)
      values
        (v_svc.salon_id, v_barber, v_ids[1], p_starts_at, v_ends, 'online', v_price,
         v_name, v_phone, sha256(convert_to(v_token, 'UTF8')))
      returning id into v_id;
      exit;
    exception when exclusion_violation then
      -- Seçilen berber az önce (başka salon kanalından, ör. panel) doldu: "fark etmez"de bir sonraki
      -- uygun berber denenir. Belirli berber seçildiyse yeniden seçim aynı sonucu verir: SLOT_TAKEN.
      v_deneme := v_deneme + 1;
      if p_barber_id is not null or v_deneme >= 3 then
        raise exception 'SLOT_TAKEN' using errcode = 'P0001';
      end if;
    end;
  end loop;

  insert into public.appointment_services (appointment_id, service_id, name, price)
  select v_id, s.id, s.name, bs.price
  from public.services s join public.barber_services bs on bs.service_id = s.id and bs.barber_id = v_barber
  where s.id = any (v_ids);

  insert into public.consents (appointment_id, text_version, notice_version, method)
  values (v_id, v_consent, v_notice, 'online_checkbox');

  return query select v_id, v_barber, p_starts_at, v_ends, v_token;
end;
$$;

-- ------------------------------------------------------------------ O12: en ileri tarih
create or replace function public._appointments_horizon_check()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.starts_at > now() + interval '400 days' then
    raise exception 'TOO_FAR' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke all on function public._appointments_horizon_check() from public, anon, authenticated;

drop trigger if exists appointments_horizon_check on public.appointments;
create trigger appointments_horizon_check
  before insert or update of starts_at on public.appointments
  for each row execute function public._appointments_horizon_check();

-- ------------------------------------------------------------------ D2: doğrudan yazma yok
revoke insert, update, delete on public.working_hours from authenticated;
revoke update (slot_step_minutes) on public.salons from authenticated;

-- ------------------------------------------------------------------ D3: push adresi
create or replace function public.push_subscribe(
  p_salon_id uuid, p_endpoint text, p_p256dh text, p_auth text, p_consent_version text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null or not public._push_salonum(p_salon_id) then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;
  -- Ana makineden hemen sonra "/" gelir: port ve kullanıcı bilgisi (user@host) yazılamaz.
  if p_endpoint is null or char_length(p_endpoint) > 1000
     or p_endpoint !~ '^https://(fcm\.googleapis\.com|[a-z0-9.-]+\.push\.services\.mozilla\.com|[a-z0-9.-]+\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com)/'
     or char_length(coalesce(p_p256dh, '')) not between 40 and 200
     or char_length(coalesce(p_auth, '')) not between 10 and 100
     or char_length(coalesce(p_consent_version, '')) not between 1 and 100 then
    raise exception 'INVALID_INPUT' using errcode = '22023';
  end if;
  -- Aynı adres başka kullanıcıdaysa yeni girene geçer: ortak cihazda (sahip çıkış yapıp berber
  -- girdiğinde) bildirim yeni oturuma gelir. Adres tarayıcının tuttuğu tahmin edilemez bir değerdir.
  insert into public.push_subscriptions (user_id, salon_id, endpoint, p256dh, auth, consent_version)
    values (v_uid, p_salon_id, p_endpoint, p_p256dh, p_auth, p_consent_version)
  on conflict (endpoint) do update
    set user_id = excluded.user_id, salon_id = excluded.salon_id, p256dh = excluded.p256dh,
        auth = excluded.auth, consent_version = excluded.consent_version, created_at = now();
  delete from public.push_subscriptions
   where id in (select id from public.push_subscriptions where user_id = v_uid
                order by created_at desc offset 10);
end;
$$;

-- ------------------------------------------------------------------ D5: anahtar yoksa dur
create or replace function public._phone_hash(p_phone text)
returns bytea
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_key text;
begin
  select d.decrypted_secret into v_key from vault.decrypted_secrets d where d.name = 'telefon_ozet_anahtari';
  if v_key is null then
    raise exception 'CONFIG' using errcode = 'P0001';
  end if;
  return extensions.hmac(p_phone, v_key, 'sha256');
end;
$$;
revoke all on function public._phone_hash(text) from public, anon, authenticated;

-- ------------------------------------------------------------------ D6: rıza izi okunmaz
revoke select (consent_at, consent_version, consent_by) on public.salon_photos from authenticated;
