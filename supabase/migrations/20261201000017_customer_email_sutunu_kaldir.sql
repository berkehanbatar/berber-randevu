-- Müşteriden e-posta alınmıyor (migration 13 eski kayıtları NULL yaptı). Şimdi sütun ve
-- RPC parametreleri tamamen kalkıyor. plpgsql/sql gövdeleri sütuna bağımlılık kaydı tutmadığı
-- için sütunu kullanan tüm fonksiyonlar önce yeniden tanımlanır, sonra sütun düşürülür.
-- Panelden eklenen/değiştirilen randevularda yönetim jetonu artık hiç üretilmez
-- (jeton yalnız e-postayla müşteriye gidiyordu).

-- ---------------------------------------------------------------- book_appointment
drop function public.book_appointment(uuid[], uuid, timestamptz, text, text, text, text, text);
create function public.book_appointment(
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

  if (select count(*) from public.appointments a
      where a.salon_id = v_svc.salon_id and a.customer_phone = v_phone
        and a.status = 'confirmed' and a.starts_at > now()) >= 3 then
    raise exception 'TOO_MANY_APPOINTMENTS' using errcode = 'P0001';
  end if;

  v_barber := public._pick_barber_multi(v_ids, p_starts_at, p_barber_id, null, null);
  if v_barber is null then
    raise exception 'SLOT_TAKEN' using errcode = 'P0001';
  end if;

  select sum(bs.price) into v_price from public.barber_services bs
  where bs.barber_id = v_barber and bs.service_id = any (v_ids);
  v_ends  := p_starts_at + make_interval(mins => v_svc.duration_minutes);
  v_token := encode(extensions.gen_random_bytes(32), 'hex');

  begin
    insert into public.appointments
      (salon_id, barber_id, service_id, starts_at, ends_at, source, price,
       customer_name, customer_phone, manage_token_hash)
    values
      (v_svc.salon_id, v_barber, v_ids[1], p_starts_at, v_ends, 'online', v_price,
       v_name, v_phone, sha256(convert_to(v_token, 'UTF8')))
    returning id into v_id;
  exception when exclusion_violation then
    raise exception 'SLOT_TAKEN' using errcode = 'P0001';
  end;

  insert into public.appointment_services (appointment_id, service_id, name, price)
  select v_id, s.id, s.name, bs.price
  from public.services s join public.barber_services bs on bs.service_id = s.id and bs.barber_id = v_barber
  where s.id = any (v_ids);

  insert into public.consents (appointment_id, text_version, notice_version, method)
  values (v_id, v_consent, v_notice, 'online_checkbox');

  return query select v_id, v_barber, p_starts_at, v_ends, v_token;
end;
$$;

-- ---------------------------------------------------------------- get_appointment_by_token
drop function public.get_appointment_by_token(text);
create function public.get_appointment_by_token(p_token text)
returns table (appointment_id uuid, salon_name text, salon_slug text, salon_address text,
               salon_phone text, salon_timezone text, service_id uuid, service_ids uuid[],
               service_name text, barber_id uuid, barber_name text, price numeric,
               starts_at timestamptz, ends_at timestamptz, status public.appointment_status,
               customer_name text, changeable boolean)
language sql stable security definer set search_path = ''
as $$
  select a.id, sa.name, sa.slug, sa.address, sa.phone, sa.timezone, a.service_id,
         coalesce((select array_agg(x.service_id order by x.name) from public.appointment_services x
                   where x.appointment_id = a.id), array[a.service_id]),
         coalesce((select string_agg(x.name, ', ' order by x.name) from public.appointment_services x
                   where x.appointment_id = a.id), sv.name),
         b.id, b.name, a.price,
         a.starts_at, a.ends_at, a.status, a.customer_name,
         (a.status = 'confirmed' and a.starts_at > now())
  from public.appointments a
  join public.salons sa  on sa.id = a.salon_id
  join public.services sv on sv.id = a.service_id
  join public.barbers b  on b.id = a.barber_id
  where p_token ~ '^[0-9a-f]{64}$'
    and a.manage_token_hash = sha256(convert_to(p_token, 'UTF8'));
$$;

-- ---------------------------------------------------------------- panel_add_appointment
drop function public.panel_add_appointment(uuid[], uuid, date, time, text, text, text, text, text);
create function public.panel_add_appointment(
  p_service_ids uuid[],
  p_barber_id uuid,
  p_date date,
  p_time time,
  p_customer_name text,
  p_customer_phone text,
  p_consent_version text,
  p_notice_version text)
returns table (appointment_id uuid, starts_at timestamptz, ends_at timestamptz)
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
  v_price   numeric(10, 2);
  v_starts  timestamptz;
  v_ends    timestamptz;
  v_id      uuid;
begin
  -- Sahiplik önce: yabancı salonun hizmeti için hep NOT_OWNER.
  select s.salon_id, s.duration_minutes, sa.timezone into v_svc
  from public.services s join public.salons sa on sa.id = s.salon_id
  where s.id = p_service_ids[1];
  if not found or not (public.owns_salon(v_svc.salon_id) or public.is_my_barber(p_barber_id)) then
    raise exception 'NOT_OWNER' using errcode = 'P0001';
  end if;
  if v_ids is null then
    raise exception 'SERVICE_NOT_FOUND' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.barbers b
                 where b.id = p_barber_id and b.salon_id = v_svc.salon_id and b.active) then
    raise exception 'BARBER_NOT_FOUND' using errcode = 'P0001';
  end if;
  if not public._offers_all(p_barber_id, v_ids) then
    raise exception 'BARBER_NOT_OFFERING' using errcode = 'P0001';
  end if;
  if v_name is null or char_length(v_name) not between 2 and 100 then
    raise exception 'INVALID_NAME' using errcode = 'P0001';
  end if;
  if v_phone is null and nullif(btrim(p_customer_phone), '') is not null then
    raise exception 'INVALID_PHONE' using errcode = 'P0001';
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
  select sum(bs.price) into v_price from public.barber_services bs
  where bs.barber_id = p_barber_id and bs.service_id = any (v_ids);

  begin
    insert into public.appointments
      (salon_id, barber_id, service_id, starts_at, ends_at, source, price,
       customer_name, customer_phone)
    values
      (v_svc.salon_id, p_barber_id, v_ids[1], v_starts, v_ends, 'phone', v_price,
       v_name, v_phone)
    returning id into v_id;
  exception when exclusion_violation then
    raise exception 'SLOT_TAKEN' using errcode = 'P0001';
  end;

  insert into public.appointment_services (appointment_id, service_id, name, price)
  select v_id, s.id, s.name, bs.price
  from public.services s join public.barber_services bs on bs.service_id = s.id and bs.barber_id = p_barber_id
  where s.id = any (v_ids);

  insert into public.consents (appointment_id, text_version, notice_version, method)
  values (v_id, v_consent, v_notice, 'verbal_phone');

  return query select v_id, v_starts, v_ends;
end;
$$;

-- ---------------------------------------------------------------- panel_reschedule_appointment
-- Jeton değişmez: online randevuda müşterinin cihazındaki bağlantı geçerli kalır.
drop function public.panel_reschedule_appointment(uuid, uuid, date, time);
create function public.panel_reschedule_appointment(
  p_appointment_id uuid, p_barber_id uuid, p_date date, p_time time)
returns table (appointment_id uuid, starts_at timestamptz, ends_at timestamptz)
language plpgsql volatile security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  v_appt   record;
  v_ids    uuid[];
  v_starts timestamptz;
  v_ends   timestamptz;
begin
  select a.id, a.salon_id, a.service_id, a.barber_id, a.starts_at, a.ends_at,
         sa.timezone into v_appt
  from public.appointments a join public.salons sa on sa.id = a.salon_id
  where a.id = p_appointment_id
    and (public.owns_salon(a.salon_id) or public.is_my_barber(a.barber_id))
    and a.status = 'confirmed' and a.starts_at > now()
  for update of a;
  if not found then
    raise exception 'NOT_CHANGEABLE' using errcode = 'P0001';
  end if;
  if p_barber_id <> v_appt.barber_id and not public.owns_salon(v_appt.salon_id) then
    raise exception 'NOT_OWNER' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.barbers b
                 where b.id = p_barber_id and b.salon_id = v_appt.salon_id and b.active) then
    raise exception 'BARBER_NOT_FOUND' using errcode = 'P0001';
  end if;
  select array_agg(x.service_id) into v_ids from public.appointment_services x where x.appointment_id = v_appt.id;
  v_ids := coalesce(v_ids, array[v_appt.service_id]);
  if p_barber_id <> v_appt.barber_id and not public._offers_all(p_barber_id, v_ids) then
    raise exception 'BARBER_NOT_OFFERING' using errcode = 'P0001';
  end if;
  if p_date is null or p_time is null then
    raise exception 'PAST_TIME' using errcode = 'P0001';
  end if;

  v_starts := (p_date + p_time) at time zone v_appt.timezone;
  if v_starts <= now() then
    raise exception 'PAST_TIME' using errcode = 'P0001';
  end if;
  v_ends := v_starts + (v_appt.ends_at - v_appt.starts_at);

  begin
    update public.appointments a
       set starts_at = v_starts, ends_at = v_ends, barber_id = p_barber_id
     where a.id = v_appt.id;
  exception when exclusion_violation then
    raise exception 'SLOT_TAKEN' using errcode = 'P0001';
  end;

  if p_barber_id <> v_appt.barber_id then
    update public.appointment_services x
       set price = bs.price
      from public.barber_services bs
     where x.appointment_id = v_appt.id and bs.barber_id = p_barber_id and bs.service_id = x.service_id;
    update public.appointments a
       set price = (select sum(x.price) from public.appointment_services x where x.appointment_id = a.id)
     where a.id = v_appt.id;
  end if;

  return query select v_appt.id, v_starts, v_ends;
end;
$$;

-- ---------------------------------------------------------------- anonimleştirme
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
           anonymized_at = now()
     where anonymized_at is null
       and starts_at < now() - interval '2 years'
    returning 1
  )
  select count(*)::int from g;
$$;

-- ---------------------------------------------------------------- sütun
-- Sütun yetkileri (authenticated insert/update, service_role select) sütunla birlikte düşer.
alter table public.appointments drop column customer_email;

-- ---------------------------------------------------------------- yetkiler
-- Supabase varsayılan yetkileri yeni fonksiyonlara anon/authenticated execute verir: geri al.
revoke execute on function public.book_appointment(uuid[], uuid, timestamptz, text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.book_appointment(uuid[], uuid, timestamptz, text, text, text, text)
  to service_role;

revoke execute on function public.get_appointment_by_token(text) from public, anon, authenticated;
grant execute on function public.get_appointment_by_token(text) to service_role;

revoke execute on function public.panel_add_appointment(uuid[], uuid, date, time, text, text, text, text)
  from public, anon;
grant execute on function public.panel_add_appointment(uuid[], uuid, date, time, text, text, text, text)
  to authenticated;

revoke execute on function public.panel_reschedule_appointment(uuid, uuid, date, time) from public, anon;
grant execute on function public.panel_reschedule_appointment(uuid, uuid, date, time) to authenticated;

revoke execute on function public.anonymize_old_appointments() from public, anon, authenticated;
grant execute on function public.anonymize_old_appointments() to service_role;
