-- Telefonla gelen randevuda salon yalnız müşterinin adını yazar (telefon/e-posta istenmez).
-- Veri minimizasyonu: elle girilen randevuda telefon zorunlu değil; online randevuda zorunlu kalır.

do $$
declare v_ad text;
begin
  select c.conname into v_ad
  from pg_constraint c
  where c.conrelid = 'public.appointments'::regclass and c.contype = 'c'
    and pg_get_constraintdef(c.oid) like '%anonymized_at IS NOT NULL%customer_phone IS NOT NULL%';
  if v_ad is null then
    raise exception 'müşteri zorunluluk kısıtı bulunamadı';
  end if;
  execute format('alter table public.appointments drop constraint %I', v_ad);
end;
$$;

alter table public.appointments add constraint appointments_customer_required check (
  anonymized_at is not null
  or (customer_name is not null and (customer_phone is not null or source = 'phone'))
);

create or replace function public.panel_add_appointment(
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
  -- Telefon isteğe bağlı: boş bırakılabilir, yazıldıysa geçerli olmalı.
  if v_phone is null and nullif(btrim(p_customer_phone), '') is not null then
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
