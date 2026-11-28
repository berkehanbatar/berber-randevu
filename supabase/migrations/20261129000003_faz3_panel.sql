-- Faz 3: salon paneli RPC'leri.
-- Salon sahibi (authenticated) randevuyu doğrudan tabloya yazmaz; bitiş saati, fiyat,
-- rıza kaydı ve yönetim jetonu tutarlı olsun diye bu fonksiyonlar kullanılır.
-- Sahip, çalışma saati dışına da randevu yazabilir (telefonda anlaşmıştır);
-- çakışmayı yine appointments_no_overlap kısıtı engeller.
-- Hata kodları: NOT_OWNER, INVALID_NAME, INVALID_PHONE, INVALID_EMAIL, CONSENT_REQUIRED,
-- SERVICE_NOT_FOUND, BARBER_NOT_FOUND, PAST_TIME, SLOT_TAKEN, NOT_CHANGEABLE

-- MVP: her sahibin tek salonu olur (panel tek salonla çalışır).
create unique index salons_owner_unique on public.salons (owner_id) where owner_id is not null;

-- Doğrudan yazma yetkisini kaldır: randevu ve rıza kaydı yalnız RPC ile değişir.
revoke insert, update on public.appointments from authenticated;
revoke insert on public.consents from authenticated;

-- Oturumdaki sahibin salonları (owner_id sütunu authenticated'a açık değil).
create function public.panel_my_salons()
returns table (id uuid, slug text, name text, timezone text, active boolean)
language sql stable security definer set search_path = ''
as $$
  select s.id, s.slug, s.name, s.timezone, s.active
  from public.salons s
  where s.owner_id = (select auth.uid())
  order by s.created_at;
$$;

-- Telefonla gelen randevu. Saat salonun yerel saatiyle (tarih + saat) verilir.
-- E-posta verilirse yönetim jetonu üretilir (müşteri bağlantıdan iptal edebilsin).
create function public.panel_add_appointment(
  p_service_id uuid,
  p_barber_id uuid,
  p_date date,
  p_time time,
  p_customer_name text,
  p_customer_phone text,
  p_customer_email text,
  p_consent_version text,   -- müşteriye sözlü okunan/iletilen metin sürümü
  p_notice_version text)
returns table (appointment_id uuid, starts_at timestamptz, ends_at timestamptz, manage_token text)
language plpgsql volatile security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  v_name    text := btrim(p_customer_name);
  v_phone   text := public._normalize_tr_phone(p_customer_phone);
  v_email   text := nullif(lower(btrim(p_customer_email)), '');
  v_consent text := nullif(btrim(p_consent_version), '');
  v_notice  text := nullif(btrim(p_notice_version), '');
  v_svc     record;
  v_starts  timestamptz;
  v_ends    timestamptz;
  v_token   text;
  v_id      uuid;
begin
  select s.salon_id, s.duration_minutes, s.price, sa.timezone,
         s.active as hizmet_aktif, sa.active as salon_aktif into v_svc
  from public.services s join public.salons sa on sa.id = s.salon_id
  where s.id = p_service_id;
  -- Yabancı salonun hizmeti için de NOT_OWNER: hizmet id'sinin varlığı sızmasın.
  if not found or not public.owns_salon(v_svc.salon_id) then
    raise exception 'NOT_OWNER' using errcode = 'P0001';
  end if;
  if not v_svc.hizmet_aktif or not v_svc.salon_aktif then
    raise exception 'SERVICE_NOT_FOUND' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.barbers b
                 where b.id = p_barber_id and b.salon_id = v_svc.salon_id and b.active) then
    raise exception 'BARBER_NOT_FOUND' using errcode = 'P0001';
  end if;
  if v_name is null or char_length(v_name) not between 2 and 100 then
    raise exception 'INVALID_NAME' using errcode = 'P0001';
  end if;
  if v_phone is null then
    raise exception 'INVALID_PHONE' using errcode = 'P0001';
  end if;
  if v_email is not null and (char_length(v_email) > 254 or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$') then
    raise exception 'INVALID_EMAIL' using errcode = 'P0001';
  end if;
  if v_consent is null or v_notice is null then
    raise exception 'CONSENT_REQUIRED' using errcode = 'P0001';
  end if;
  if p_date is null or p_time is null then
    raise exception 'PAST_TIME' using errcode = 'P0001';
  end if;

  v_starts := (p_date + p_time) at time zone v_svc.timezone;
  if v_starts <= now() then
    raise exception 'PAST_TIME' using errcode = 'P0001';
  end if;
  v_ends := v_starts + make_interval(mins => v_svc.duration_minutes);
  if v_email is not null then
    v_token := encode(extensions.gen_random_bytes(32), 'hex');
  end if;

  begin
    insert into public.appointments
      (salon_id, barber_id, service_id, starts_at, ends_at, source, price,
       customer_name, customer_phone, customer_email, manage_token_hash)
    values
      (v_svc.salon_id, p_barber_id, p_service_id, v_starts, v_ends, 'phone', v_svc.price,
       v_name, v_phone, v_email,
       case when v_token is null then null else sha256(convert_to(v_token, 'UTF8')) end)
    returning id into v_id;
  exception when exclusion_violation then
    raise exception 'SLOT_TAKEN' using errcode = 'P0001';
  end;

  insert into public.consents (appointment_id, text_version, notice_version, method)
  values (v_id, v_consent, v_notice, 'verbal_phone');

  return query select v_id, v_starts, v_ends, v_token;
end;
$$;

-- Salon iptali. Müşteriye bildirim uygulama tarafında gönderilir.
create function public.panel_cancel_appointment(p_appointment_id uuid)
returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare v_id uuid;
begin
  update public.appointments a
     set status = 'cancelled', cancelled_at = now(), cancelled_by = 'salon'
   where a.id = p_appointment_id
     and public.owns_salon(a.salon_id)
     and a.status = 'confirmed' and a.starts_at > now()
  returning a.id into v_id;
  if v_id is null then
    raise exception 'NOT_CHANGEABLE' using errcode = 'P0001';
  end if;
  return true;
end;
$$;

-- Salon saati/berberi değiştirir (hizmet ve süre aynı kalır). Müşterinin e-postası varsa
-- eski bağlantı geçersiz olur, yeni jeton döner ve e-postayla gönderilir.
create function public.panel_reschedule_appointment(
  p_appointment_id uuid, p_barber_id uuid, p_date date, p_time time)
returns table (appointment_id uuid, starts_at timestamptz, ends_at timestamptz, manage_token text)
language plpgsql volatile security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  v_appt   record;
  v_starts timestamptz;
  v_ends   timestamptz;
  v_token  text;
begin
  select a.id, a.salon_id, a.starts_at, a.ends_at, a.customer_email, sa.timezone into v_appt
  from public.appointments a join public.salons sa on sa.id = a.salon_id
  where a.id = p_appointment_id
    and public.owns_salon(a.salon_id)
    and a.status = 'confirmed' and a.starts_at > now()
  for update of a;
  if not found then
    raise exception 'NOT_CHANGEABLE' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.barbers b
                 where b.id = p_barber_id and b.salon_id = v_appt.salon_id and b.active) then
    raise exception 'BARBER_NOT_FOUND' using errcode = 'P0001';
  end if;
  if p_date is null or p_time is null then
    raise exception 'PAST_TIME' using errcode = 'P0001';
  end if;

  v_starts := (p_date + p_time) at time zone v_appt.timezone;
  if v_starts <= now() then
    raise exception 'PAST_TIME' using errcode = 'P0001';
  end if;
  v_ends := v_starts + (v_appt.ends_at - v_appt.starts_at);
  if v_appt.customer_email is not null then
    v_token := encode(extensions.gen_random_bytes(32), 'hex');
  end if;

  begin
    update public.appointments a
       set starts_at = v_starts, ends_at = v_ends, barber_id = p_barber_id,
           -- e-posta yoksa yeni bağlantı iletilemez: eski jeton korunur
           manage_token_hash = case when v_token is null then a.manage_token_hash
                                    else sha256(convert_to(v_token, 'UTF8')) end
     where a.id = v_appt.id;
  exception when exclusion_violation then
    raise exception 'SLOT_TAKEN' using errcode = 'P0001';
  end;

  return query select v_appt.id, v_starts, v_ends, v_token;
end;
$$;

-- Supabase varsayılan yetkileri anon'a da execute verir: yalnız authenticated kalsın.
revoke execute on function public.panel_add_appointment(uuid, uuid, date, time, text, text, text, text, text)
  from public, anon;
revoke execute on function public.panel_cancel_appointment(uuid) from public, anon;
revoke execute on function public.panel_reschedule_appointment(uuid, uuid, date, time) from public, anon;
revoke execute on function public.panel_my_salons() from public, anon;
grant execute on function public.panel_my_salons() to authenticated;
grant execute on function public.panel_add_appointment(uuid, uuid, date, time, text, text, text, text, text)
  to authenticated;
grant execute on function public.panel_cancel_appointment(uuid) to authenticated;
grant execute on function public.panel_reschedule_appointment(uuid, uuid, date, time) to authenticated;

-- Yönetici işlemleri (sahip hesabı açma, salona bağlama) sunucuda service_role ile yapılır.
-- Yeni Supabase projelerinde service_role'e tablo yetkisi varsayılan gelmiyor.
grant select, insert, update on public.profiles to service_role;
grant select, insert, update on public.salons to service_role;
