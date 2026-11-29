-- Hizmet kategorileri, berber başına fiyat, randevuda birden çok hizmet.
-- Kararlar (Berke, 2026-11-29):
--  * Randevu kaç hizmet seçilirse seçilsin 30 dakika (tek baloncuk).
--  * Her berber yaptığı her hizmet için kendi fiyatını girer; fiyatı olmayan hizmeti o berber yapmaz.
--  * Kategoriler platformun hazır listesidir.
--  * Bir randevuda en çok 5 hizmet. Fiyat randevu anında kayda geçer (sonraki fiyat değişikliği etkilemez).

-- ---------------------------------------------------------------- tablolar
create table public.service_categories (
  id    smallint primary key,
  name  text not null unique,
  sort  smallint not null
);
insert into public.service_categories (id, name, sort) values
  (1, 'Saç', 1), (2, 'Sakal & Tıraş', 2), (3, 'Bakım', 3), (4, 'Ağda', 4), (5, 'Diğer', 5);

alter table public.services
  add column category_id smallint not null default 5 references public.service_categories (id);
-- Salon fiyatı artık kullanılmıyor (fiyat berber başına).
alter table public.services alter column price drop not null;

update public.services set category_id = case
  when name ilike '%saç%' then 1
  when name ilike '%sakal%' or name ilike '%tıraş%' or name ilike '%tiraş%' then 2
  when name ilike '%ağda%' then 4
  when name ilike '%bakım%' or name ilike '%buhar%' or name ilike '%maske%' then 3
  else 5 end;

create table public.barber_services (
  barber_id   uuid not null,
  service_id  uuid not null,
  salon_id    uuid not null,
  price       numeric(10, 2) not null check (price >= 0 and price <= 1000000),
  primary key (barber_id, service_id),
  foreign key (barber_id, salon_id)  references public.barbers (id, salon_id),
  foreign key (service_id, salon_id) references public.services (id, salon_id)
);
create index barber_services_service_idx on public.barber_services (service_id);

-- Mevcut veri: her berber her hizmeti salonun eski fiyatıyla yapıyor sayılır.
insert into public.barber_services (barber_id, service_id, salon_id, price)
select b.id, s.id, s.salon_id, coalesce(s.price, 0)
from public.barbers b join public.services s on s.salon_id = b.salon_id
on conflict do nothing;

-- Randevudaki hizmetler (ad ve fiyat randevu anındaki haliyle saklanır).
create table public.appointment_services (
  appointment_id  uuid not null references public.appointments (id) on delete restrict,
  service_id      uuid not null references public.services (id),
  name            text not null check (char_length(name) between 1 and 80),
  price           numeric(10, 2) not null check (price >= 0),
  primary key (appointment_id, service_id)
);

insert into public.appointment_services (appointment_id, service_id, name, price)
select a.id, a.service_id, s.name, coalesce(a.price, s.price, 0)
from public.appointments a join public.services s on s.id = a.service_id
on conflict do nothing;

-- ---------------------------------------------------------------- yardımcılar
-- Berber, verilen hizmetlerin hepsini (aktif olarak) yapıyor mu?
create function public._offers_all(p_barber_id uuid, p_service_ids uuid[])
returns boolean
language sql stable security definer set search_path = ''
as $$
  select count(distinct bs.service_id) = cardinality(p_service_ids)
  from public.barber_services bs
  join public.services s on s.id = bs.service_id and s.active
  where bs.barber_id = p_barber_id and bs.service_id = any (p_service_ids);
$$;

-- Hizmet listesini doğrular: 1-5 farklı, aktif, aynı aktif salonda. Tekilleştirilmiş dizi ya da null.
create function public._valid_service_ids(p_service_ids uuid[])
returns uuid[]
language plpgsql stable security definer set search_path = ''
as $$
declare v uuid[];
begin
  select array_agg(distinct x) into v from unnest(p_service_ids) x where x is not null;
  if v is null or cardinality(v) not between 1 and 5 then return null; end if;
  if (select count(*) from public.services s join public.salons sa on sa.id = s.salon_id
      where s.id = any (v) and s.active and sa.active) <> cardinality(v)
     or (select count(distinct s.salon_id) from public.services s where s.id = any (v)) <> 1 then
    return null;
  end if;
  return v;
end;
$$;

create function public._available_slots_multi(
  p_service_ids uuid[], p_date date, p_barber_id uuid, p_ignore_appointment uuid)
returns table (barber_id uuid, starts_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  -- Bütün hizmetler 30 dk olduğu için süre/salon bilgisi ilk hizmetten alınır.
  select sl.barber_id, sl.starts_at
  from public._available_slots(p_service_ids[1], p_date, p_barber_id, p_ignore_appointment) sl
  where public._offers_all(sl.barber_id, p_service_ids);
$$;

-- Berber seçimi: istenen berber, yoksa tercih edilen, yoksa o gün en az işi olan.
create function public._pick_barber_multi(
  p_service_ids uuid[], p_starts_at timestamptz, p_barber_id uuid,
  p_ignore_appointment uuid, p_prefer_barber uuid)
returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_tz text;
  v_day date;
  v_barber uuid;
begin
  select sa.timezone into v_tz
  from public.services s join public.salons sa on sa.id = s.salon_id
  where s.id = p_service_ids[1];
  if v_tz is null then return null; end if;
  v_day := (p_starts_at at time zone v_tz)::date;

  select sl.barber_id into v_barber
  from public._available_slots_multi(p_service_ids, v_day, p_barber_id, p_ignore_appointment) sl
  where sl.starts_at = p_starts_at
  order by
    coalesce(sl.barber_id = p_prefer_barber, false) desc,
    (select count(*) from public.appointments a
      where a.barber_id = sl.barber_id and a.status <> 'cancelled'
        and a.starts_at >= (v_day::timestamp at time zone v_tz)
        and a.starts_at <  ((v_day + 1)::timestamp at time zone v_tz)),
    random()
  limit 1;
  return v_barber;
end;
$$;

-- ---------------------------------------------------------------- müşteri RPC'leri
drop function public.available_slots(uuid, date, uuid);
create function public.available_slots(
  p_service_ids uuid[], p_date date, p_barber_id uuid default null)
returns table (barber_id uuid, starts_at timestamptz)
language plpgsql stable security definer set search_path = ''
as $$
declare v uuid[] := public._valid_service_ids(p_service_ids);
begin
  if v is null then return; end if;
  return query select * from public._available_slots_multi(v, p_date, p_barber_id, null);
end;
$$;

drop function public.book_appointment(uuid, uuid, timestamptz, text, text, text, text, text);
create function public.book_appointment(
  p_service_ids uuid[],
  p_barber_id uuid,              -- null = "fark etmez"
  p_starts_at timestamptz,
  p_customer_name text,
  p_customer_phone text,
  p_customer_email text,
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
  v_email   text := nullif(lower(btrim(p_customer_email)), '');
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
  if v_email is not null and (char_length(v_email) > 254 or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$') then
    raise exception 'INVALID_EMAIL' using errcode = 'P0001';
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
       customer_name, customer_phone, customer_email, manage_token_hash)
    values
      (v_svc.salon_id, v_barber, v_ids[1], p_starts_at, v_ends, 'online', v_price,
       v_name, v_phone, v_email, sha256(convert_to(v_token, 'UTF8')))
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

-- Müşteri saati değiştirirken aynı berberde kalır (fiyat ve hizmetler değişmez).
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

  select a.id, a.service_id, a.barber_id, a.starts_at, a.ends_at into v_appt
  from public.appointments a
  where a.manage_token_hash = sha256(convert_to(p_token, 'UTF8'))
    and a.status = 'confirmed' and a.starts_at > now()
  for update;
  if not found then
    raise exception 'NOT_CHANGEABLE' using errcode = 'P0001';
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

-- service_name: randevudaki hizmetlerin adları (virgülle); barber_id ve toplam fiyat eklendi.
drop function public.get_appointment_by_token(text);
create function public.get_appointment_by_token(p_token text)
returns table (appointment_id uuid, salon_name text, salon_slug text, salon_address text,
               salon_phone text, salon_timezone text, service_id uuid, service_ids uuid[],
               service_name text, barber_id uuid, barber_name text, price numeric,
               starts_at timestamptz, ends_at timestamptz, status public.appointment_status,
               customer_name text, customer_email text, changeable boolean)
language sql stable security definer set search_path = ''
as $$
  select a.id, sa.name, sa.slug, sa.address, sa.phone, sa.timezone, a.service_id,
         coalesce((select array_agg(x.service_id order by x.name) from public.appointment_services x
                   where x.appointment_id = a.id), array[a.service_id]),
         coalesce((select string_agg(x.name, ', ' order by x.name) from public.appointment_services x
                   where x.appointment_id = a.id), sv.name),
         b.id, b.name, a.price,
         a.starts_at, a.ends_at, a.status, a.customer_name, a.customer_email,
         (a.status = 'confirmed' and a.starts_at > now())
  from public.appointments a
  join public.salons sa  on sa.id = a.salon_id
  join public.services sv on sv.id = a.service_id
  join public.barbers b  on b.id = a.barber_id
  where p_token ~ '^[0-9a-f]{64}$'
    and a.manage_token_hash = sha256(convert_to(p_token, 'UTF8'));
$$;

-- ---------------------------------------------------------------- panel RPC'leri
drop function public.panel_add_appointment(uuid, uuid, date, time, text, text, text, text, text);
create function public.panel_add_appointment(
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
  if not found or not public.owns_salon(v_svc.salon_id) then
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

-- Salon berberi değiştirirse yeni berberin bütün hizmetleri yapması gerekir; fiyat yeni berberin fiyatı olur.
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

-- ---------------------------------------------------------------- RLS
alter table public.service_categories   enable row level security;
alter table public.barber_services      enable row level security;
alter table public.appointment_services enable row level security;

create policy service_categories_select on public.service_categories
  for select to anon, authenticated using (true);

create policy barber_services_public_select on public.barber_services
  for select to anon, authenticated
  using (exists (select 1 from public.barbers b join public.salons sa on sa.id = b.salon_id
                 where b.id = barber_id and b.active and sa.active)
         and exists (select 1 from public.services s where s.id = service_id and s.active));
create policy barber_services_owner_all on public.barber_services
  for all to authenticated
  using ((select public.owns_salon(salon_id))) with check ((select public.owns_salon(salon_id)));

create policy appointment_services_owner_select on public.appointment_services
  for select to authenticated
  using (exists (select 1 from public.appointments a
                 where a.id = appointment_id and public.owns_salon(a.salon_id)));

-- ---------------------------------------------------------------- yetkiler
grant select on public.service_categories to anon, authenticated;
grant select (category_id) on public.services to anon;
grant insert (category_id), update (category_id) on public.services to authenticated;
grant select (barber_id, service_id, price) on public.barber_services to anon;
grant select, insert, update, delete on public.barber_services to authenticated;
grant select on public.appointment_services to authenticated;
grant select on public.service_categories, public.barber_services, public.appointment_services to service_role;

revoke execute on function public._offers_all(uuid, uuid[]) from public, anon, authenticated;
revoke execute on function public._valid_service_ids(uuid[]) from public, anon, authenticated;
revoke execute on function public._available_slots_multi(uuid[], date, uuid, uuid) from public, anon, authenticated;
revoke execute on function public._pick_barber_multi(uuid[], timestamptz, uuid, uuid, uuid) from public, anon, authenticated;

revoke execute on function public.available_slots(uuid[], date, uuid) from public;
grant execute on function public.available_slots(uuid[], date, uuid) to anon, authenticated;

revoke execute on function public.book_appointment(uuid[], uuid, timestamptz, text, text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.book_appointment(uuid[], uuid, timestamptz, text, text, text, text, text)
  to service_role;
revoke execute on function public.get_appointment_by_token(text) from public, anon, authenticated;
grant execute on function public.get_appointment_by_token(text) to service_role;

revoke execute on function public.panel_add_appointment(uuid[], uuid, date, time, text, text, text, text, text)
  from public, anon;
grant execute on function public.panel_add_appointment(uuid[], uuid, date, time, text, text, text, text, text)
  to authenticated;
