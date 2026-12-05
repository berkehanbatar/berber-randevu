-- Migration 44: salon başına randevu kuralları (teknik denetim O3, O4).
--
-- O4 min_notice_minutes: müşteri internetten en az bu kadar dakika sonrası için randevu alır
--    (varsayılan 30). slot_grid bu saatleri göstermez; book_appointment ve saat değiştirme
--    TOO_SOON ile reddeder. Panelden eklenen randevu (salonun kendisi) bu kurala bağlı değil.
-- O3 cancel_cutoff_minutes: randevuya bu kadar dakikadan az kaldıysa müşteri internetten iptal
--    edemez ve saat değiştiremez (varsayılan 60); CANCEL_CUTOFF döner, sayfa "salonu arayın" der.
--    get_appointment_by_token.changeable da bu kurala göre hesaplanır (dönüş tipi aynı).
-- İkisi de 0 olabilir (kural yok); en çok 1440 (1 gün). Sahip panelden değiştirir.

alter table public.salons
  add column if not exists min_notice_minutes int not null default 30
    constraint salons_min_notice_check check (min_notice_minutes between 0 and 1440),
  add column if not exists cancel_cutoff_minutes int not null default 60
    constraint salons_cancel_cutoff_check check (cancel_cutoff_minutes between 0 and 1440);

grant select (min_notice_minutes, cancel_cutoff_minutes) on public.salons to anon, authenticated;
grant update (min_notice_minutes, cancel_cutoff_minutes) on public.salons to authenticated; -- RLS: salons_owner_update

-- ------------------------------------------------------------------ O4: randevu alma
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

  select s.salon_id, s.duration_minutes, sa.min_notice_minutes into v_svc
  from public.services s join public.salons sa on sa.id = s.salon_id where s.id = v_ids[1];

  -- O4: salonun istediği en az ön süreden yakın saat alınamaz (ızgara da göstermez; yarış için burada da).
  if p_starts_at < now() + make_interval(mins => v_svc.min_notice_minutes) then
    raise exception 'TOO_SOON' using errcode = 'P0001';
  end if;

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

-- ------------------------------------------------------------------ O4: saat ızgarası
create or replace function public.slot_grid(
  p_service_ids uuid[], p_date date, p_barber_id uuid default null)
returns table (starts_at timestamptz, available boolean)
language plpgsql stable security definer set search_path = ''
as $$
#variable_conflict use_column
declare v uuid[] := public._valid_service_ids(p_service_ids);
begin
  if v is null then return; end if;
  return query
  with svc as (
    select make_interval(mins => s.duration_minutes)    as dur,
           make_interval(mins => sa.slot_step_minutes)  as step,
           sa.timezone                                  as tz,
           sa.booking_horizon_days                      as horizon,
           make_interval(mins => sa.min_notice_minutes) as min_notice,
           s.salon_id
    from public.services s
    join public.salons sa on sa.id = s.salon_id
    where s.id = v[1] and s.active and sa.active
  ),
  calisan as (
    -- O gün çalışan, hizmetlerin hepsini yapan berberlerin aday saatleri
    select distinct gs.t as starts_at
    from svc
    join public.barbers b on b.salon_id = svc.salon_id and b.active
    join public.working_hours wh on wh.barber_id = b.id and wh.weekday = extract(isodow from p_date)
    cross join lateral generate_series(
      (p_date + wh.start_time) at time zone svc.tz,
      ((p_date + wh.end_time) at time zone svc.tz) - svc.dur,
      svc.step) as gs(t)
    where (p_barber_id is null or b.id = p_barber_id)
      and public._offers_all(b.id, v)
      and p_date <= ((now() at time zone svc.tz)::date + svc.horizon)
      and gs.t > now() + svc.min_notice
  ),
  bos as (
    select distinct a.starts_at from public._available_slots_multi(v, p_date, p_barber_id, null) a
  )
  select c.starts_at, exists (select 1 from bos where bos.starts_at = c.starts_at)
  from calisan c
  order by c.starts_at;
end;
$$;

-- ------------------------------------------------------------------ O3: iptal
create or replace function public.cancel_appointment_by_token(p_token text)
returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_id    uuid;
  v_kesim timestamptz;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{64}$' then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  select a.id, a.starts_at - make_interval(mins => sa.cancel_cutoff_minutes) into v_id, v_kesim
  from public.appointments a
  join public.salons sa on sa.id = a.salon_id
  where a.manage_token_hash = sha256(convert_to(p_token, 'UTF8'))
    and a.status = 'confirmed' and a.starts_at > now()
  for update of a;
  if v_id is null then
    raise exception 'NOT_CHANGEABLE' using errcode = 'P0001';
  end if;
  -- O3: kesim süresi içinde internetten iptal yok; müşteri salonu arar (salon panelden iptal eder).
  if now() >= v_kesim then
    raise exception 'CANCEL_CUTOFF' using errcode = 'P0001';
  end if;
  update public.appointments a
     set status = 'cancelled', cancelled_at = now(), cancelled_by = 'customer'
   where a.id = v_id;
  return true;
end;
$$;

-- ------------------------------------------------------------------ O3 + O4: saat değiştirme
create or replace function public.reschedule_appointment_by_token(
  p_token text, p_new_starts_at timestamptz, p_new_barber_id uuid default null)
returns table (appointment_id uuid, assigned_barber_id uuid, starts_at timestamptz,
               ends_at timestamptz, manage_token text)
language plpgsql volatile security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  v_appt   record;
  v_ids    uuid[];
  v_barber uuid;
  v_ends   timestamptz;
  v_token  text;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{64}$' then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;

  select a.id, a.service_id, a.barber_id, a.starts_at, a.ends_at,
         sa.cancel_cutoff_minutes, sa.min_notice_minutes into v_appt
  from public.appointments a
  join public.salons sa on sa.id = a.salon_id
  where a.manage_token_hash = sha256(convert_to(p_token, 'UTF8'))
    and a.status = 'confirmed' and a.starts_at > now()
  for update of a;
  if not found then
    raise exception 'NOT_CHANGEABLE' using errcode = 'P0001';
  end if;
  -- O3: randevuya kesim süresinden az kaldıysa internetten değiştirilemez (salon aranır).
  if v_appt.starts_at <= now() + make_interval(mins => v_appt.cancel_cutoff_minutes) then
    raise exception 'CANCEL_CUTOFF' using errcode = 'P0001';
  end if;
  -- O4: yeni saat de en az ön süreye uyar.
  if p_new_starts_at < now() + make_interval(mins => v_appt.min_notice_minutes) then
    raise exception 'TOO_SOON' using errcode = 'P0001';
  end if;

  select array_agg(x.service_id) into v_ids from public.appointment_services x where x.appointment_id = v_appt.id;
  v_ids := coalesce(v_ids, array[v_appt.service_id]);

  v_barber := public._pick_barber_multi(v_ids, p_new_starts_at, v_appt.barber_id, v_appt.id, v_appt.barber_id);
  if v_barber is null then
    raise exception 'SLOT_TAKEN' using errcode = 'P0001';
  end if;

  v_ends  := p_new_starts_at + (v_appt.ends_at - v_appt.starts_at);
  v_token := encode(extensions.gen_random_bytes(32), 'hex');

  begin
    update public.appointments a
       set starts_at = p_new_starts_at, ends_at = v_ends,
           manage_token_hash = sha256(convert_to(v_token, 'UTF8'))
     where a.id = v_appt.id;
  exception when exclusion_violation then
    raise exception 'SLOT_TAKEN' using errcode = 'P0001';
  end;

  return query select v_appt.id, v_barber, p_new_starts_at, v_ends, v_token;
end;
$$;


-- ------------------------------------------------------------------ O3: değiştirilebilir mi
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
         (a.status = 'confirmed' and a.starts_at > now() + make_interval(mins => sa.cancel_cutoff_minutes)),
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

-- ------------------------------------------------------------------ yetkiler (create or replace korur; açıkça yeniden kurulur)
revoke all on function public.cancel_appointment_by_token(text) from public, anon, authenticated;
grant execute on function public.cancel_appointment_by_token(text) to service_role;
revoke all on function public.reschedule_appointment_by_token(text, timestamptz, uuid) from public, anon, authenticated;
grant execute on function public.reschedule_appointment_by_token(text, timestamptz, uuid) to service_role;
revoke all on function public.get_appointment_by_token(text) from public, anon, authenticated;
grant execute on function public.get_appointment_by_token(text) to service_role;
revoke execute on function public.slot_grid(uuid[], date, uuid) from public;
grant execute on function public.slot_grid(uuid[], date, uuid) to anon, authenticated;
