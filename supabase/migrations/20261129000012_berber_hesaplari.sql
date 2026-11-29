-- Berber hesapları (Berke 2026-11-30): her berber panele kendi hesabıyla girer ve yalnız kendi
-- takvimini, randevularını, çalışma saatlerini ve izinlerini görür/düzenler. Diğer berberleri,
-- hizmet/fiyat ve salon ayarlarını yalnız salon sahibi yönetir.
-- Hesabı sahip panelden açar (sunucu, service role ile auth kullanıcısı oluşturur ve user_id'yi yazar).
-- Berber pasife alınınca erişimi hemen kesilir (is_my_barber aktif berber ister); uygulama hesabı da siler.

alter table public.barbers add column user_id uuid unique references auth.users (id) on delete set null;

-- user_id hiçbir oturuma açık değil: tablo düzeyindeki select yetkisi sütun listesine indirilir.
-- Fotoğraf onay kaydı (photo_consent_*) da okunmaz: aktif berber satırları her oturuma açık
-- olduğundan başka salonun berberi görebilirdi. Sahip bu sütunları yalnız yazar (migration 10).
revoke select on public.barbers from authenticated;
grant select (id, salon_id, name, active, sort_order, created_at, photo_path, title)
  on public.barbers to authenticated;
-- Sunucu (service role) berber hesabını açarken/kapatırken user_id'yi okur ve yazar.
grant select, update (user_id) on public.barbers to service_role;

-- Oturumdaki kullanıcının aktif berber kaydı mı? (aktif salonda)
create function public.is_my_barber(p_barber_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.barbers b join public.salons s on s.id = b.salon_id
    where b.id = p_barber_id and b.user_id = (select auth.uid()) and b.active and s.active
  );
$$;
revoke execute on function public.is_my_barber(uuid) from public, anon;
grant execute on function public.is_my_barber(uuid) to authenticated;

-- Panel kimliği: sahipse salonu (rol owner); değilse bağlı olduğu berber kaydı ve salonu (rol barber).
create function public.panel_me()
returns table (id uuid, slug text, name text, timezone text, active boolean, role text, barber_id uuid)
language sql stable security definer set search_path = ''
as $$
  (select s.id, s.slug, s.name, s.timezone, s.active, 'owner'::text, null::uuid
   from public.salons s where s.owner_id = (select auth.uid())
   order by s.created_at limit 1)
  union all
  (select s.id, s.slug, s.name, s.timezone, s.active, 'barber'::text, b.id
   from public.barbers b join public.salons s on s.id = b.salon_id
   where b.user_id = (select auth.uid()) and b.active and s.active
     and not exists (select 1 from public.salons o where o.owner_id = (select auth.uid()))
   limit 1);
$$;
revoke execute on function public.panel_me() from public, anon;
grant execute on function public.panel_me() to authenticated;

-- RLS: berber yalnız kendi satırları
-- Çalışma saati yalnız panel_set_working_hours ile yazılır (30 dk ızgara denetimi orada).
create policy working_hours_barber_select on public.working_hours
  for select to authenticated using ((select public.is_my_barber(barber_id)));
create policy time_off_barber_all on public.time_off
  for all to authenticated
  using ((select public.is_my_barber(barber_id))) with check ((select public.is_my_barber(barber_id)));
create policy appointments_barber_select on public.appointments
  for select to authenticated using ((select public.is_my_barber(barber_id)));
create policy appointment_services_barber_select on public.appointment_services
  for select to authenticated
  using (exists (select 1 from public.appointments a
                 where a.id = appointment_id and public.is_my_barber(a.barber_id)));

-- RPC'ler: sahip ya da randevunun/saatin kendi berberi. Berber randevuyu başka berbere taşıyamaz.

create or replace function public.panel_add_appointment(
  p_service_ids uuid[],
  p_barber_id uuid,
  p_date date,
  p_time time,
  p_customer_name text,
  p_customer_phone text,
  p_customer_email text,
  p_consent_version text,
  p_notice_version text)
returns table (appointment_id uuid, starts_at timestamptz, ends_at timestamptz, manage_token text)
language plpgsql volatile security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  v_ids     uuid[] := public._valid_service_ids(p_service_ids);
  v_name    text := btrim(p_customer_name);
  v_phone   text := public._normalize_tr_phone(p_customer_phone);
  v_email   text := nullif(lower(btrim(p_customer_email)), '');
  v_consent text := nullif(btrim(p_consent_version), '');
  v_notice  text := nullif(btrim(p_notice_version), '');
  v_svc     record;
  v_price   numeric(10, 2);
  v_starts  timestamptz;
  v_ends    timestamptz;
  v_token   text;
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
  select sum(bs.price) into v_price from public.barber_services bs
  where bs.barber_id = p_barber_id and bs.service_id = any (v_ids);

  begin
    insert into public.appointments
      (salon_id, barber_id, service_id, starts_at, ends_at, source, price,
       customer_name, customer_phone, customer_email, manage_token_hash)
    values
      (v_svc.salon_id, p_barber_id, v_ids[1], v_starts, v_ends, 'phone', v_price,
       v_name, v_phone, v_email,
       case when v_token is null then null else sha256(convert_to(v_token, 'UTF8')) end)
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

  return query select v_id, v_starts, v_ends, v_token;
end;
$$;

create or replace function public.panel_reschedule_appointment(
  p_appointment_id uuid, p_barber_id uuid, p_date date, p_time time)
returns table (appointment_id uuid, starts_at timestamptz, ends_at timestamptz, manage_token text)
language plpgsql volatile security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  v_appt   record;
  v_ids    uuid[];
  v_starts timestamptz;
  v_ends   timestamptz;
  v_token  text;
begin
  select a.id, a.salon_id, a.service_id, a.barber_id, a.starts_at, a.ends_at, a.customer_email,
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
  if v_appt.customer_email is not null then
    v_token := encode(extensions.gen_random_bytes(32), 'hex');
  end if;

  begin
    update public.appointments a
       set starts_at = v_starts, ends_at = v_ends, barber_id = p_barber_id,
           manage_token_hash = case when v_token is null then a.manage_token_hash
                                    else sha256(convert_to(v_token, 'UTF8')) end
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

  return query select v_appt.id, v_starts, v_ends, v_token;
end;
$$;

create or replace function public.panel_cancel_appointment(p_appointment_id uuid)
returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare v_id uuid;
begin
  update public.appointments a
     set status = 'cancelled', cancelled_at = now(), cancelled_by = 'salon'
   where a.id = p_appointment_id
     and (public.owns_salon(a.salon_id) or public.is_my_barber(a.barber_id))
     and a.status = 'confirmed' and a.starts_at > now()
  returning a.id into v_id;
  if v_id is null then
    raise exception 'NOT_CHANGEABLE' using errcode = 'P0001';
  end if;
  return true;
end;
$$;

create or replace function public.panel_set_working_hours(p_barber_id uuid, p_ranges jsonb)
returns integer
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_salon uuid;
  v_r     jsonb;
  v_n     integer := 0;
begin
  select b.salon_id into v_salon from public.barbers b where b.id = p_barber_id;
  if v_salon is null or not (public.owns_salon(v_salon) or public.is_my_barber(p_barber_id)) then
    raise exception 'NOT_OWNER' using errcode = 'P0001';
  end if;
  if p_ranges is null or jsonb_typeof(p_ranges) <> 'array' or jsonb_array_length(p_ranges) > 7 * 48 then
    raise exception 'INVALID_INPUT' using errcode = 'P0001';
  end if;

  delete from public.working_hours w where w.barber_id = p_barber_id;

  for v_r in select * from jsonb_array_elements(p_ranges) loop
    -- Eksik alan ya da nesne olmayan eleman da INVALID_INPUT (null karşılaştırma atlanmasın).
    if jsonb_typeof(v_r) <> 'object'
       or coalesce((v_r->>'start') !~ '^([01]\d|2[0-3]):(00|30)$', true)
       or coalesce((v_r->>'end') !~ '^(([01]\d|2[0-3]):(00|30)|24:00)$', true) then
      raise exception 'INVALID_INPUT' using errcode = 'P0001';
    end if;
    insert into public.working_hours (barber_id, weekday, start_time, end_time)
    values (p_barber_id, (v_r->>'weekday')::smallint, (v_r->>'start')::time, (v_r->>'end')::time);
    v_n := v_n + 1;
  end loop;
  return v_n;
exception
  when check_violation or invalid_text_representation or numeric_value_out_of_range or not_null_violation then
    raise exception 'INVALID_INPUT' using errcode = 'P0001';
  when exclusion_violation then
    raise exception 'OVERLAP' using errcode = 'P0001';
end;
$$;

-- KVKK denetimi: müşteri e-postası ve yönetim jetonu özeti hiçbir panel oturumuna açık değil
-- (berber kendi randevularını görür ama e-posta gerekmez; bildirim e-postasını sunucu service role ile okur).
revoke select on public.appointments from authenticated;
grant select (id, salon_id, barber_id, service_id, starts_at, ends_at, status, source, price,
              customer_name, customer_phone, cancelled_at, cancelled_by, anonymized_at, created_at)
  on public.appointments to authenticated;
grant select (id, customer_email) on public.appointments to service_role;