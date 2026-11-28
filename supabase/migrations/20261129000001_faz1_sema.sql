-- Faz 1: veri modeli, çift rezervasyon engeli, boş saat hesabı, RLS
-- Supabase SQL editöründe bir kez çalıştırılır.
--
-- Tasarım notları:
-- * Müşteri hesapsızdır. Anonim kullanıcı tablolara YAZAMAZ; randevu yalnız
--   book_appointment() ile alınır. İptal/değiştirme tek kullanımlık jetonla.
--   Jetonun yalnız sha256 özeti saklanır.
-- * Çift rezervasyon appointments üzerindeki EXCLUDE kısıtıyla engellenir.
-- * Berber ve salon silinmez: active=false. Silme yetkisi verilmez.
-- * Yönetici (admin) işlemleri sunucuda service_role ile yapılır (Faz 4);
--   bu yüzden admin için RLS politikası yok.
-- * Saatler salonun saat diliminde (varsayılan Europe/Istanbul) yorumlanır.
-- * MVP: her berber salonun her hizmetini yapar (berber-hizmet eşlemesi yok).

create extension if not exists btree_gist with schema extensions;
create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------- tipler
create type public.user_role as enum ('salon_owner', 'admin');
create type public.appointment_status as enum ('confirmed', 'cancelled', 'completed', 'no_show');
create type public.appointment_source as enum ('online', 'phone');

-- ---------------------------------------------------------------- tablolar
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  full_name   text not null check (char_length(full_name) between 2 and 100),
  role        public.user_role not null default 'salon_owner',
  created_at  timestamptz not null default now()
);

create table public.salons (
  id                   uuid primary key default gen_random_uuid(),
  slug                 text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 60),
  name                 text not null check (char_length(name) between 2 and 100),
  address              text check (char_length(address) <= 300),
  phone                text check (char_length(phone) <= 20),
  city                 text not null check (char_length(city) between 2 and 60),
  timezone             text not null default 'Europe/Istanbul',
  slot_step_minutes    int  not null default 15 check (slot_step_minutes in (5, 10, 15, 20, 30, 60)),
  booking_horizon_days int  not null default 30 check (booking_horizon_days between 1 and 90),
  owner_id             uuid references public.profiles (id),
  active               boolean not null default true,
  created_at           timestamptz not null default now()
);
create index salons_owner_idx on public.salons (owner_id);

create table public.barbers (
  id          uuid primary key default gen_random_uuid(),
  salon_id    uuid not null references public.salons (id),
  name        text not null check (char_length(name) between 2 and 60),
  active      boolean not null default true,
  sort_order  int not null default 0,
  created_at  timestamptz not null default now(),
  unique (id, salon_id)
);
create index barbers_salon_idx on public.barbers (salon_id);

create table public.services (
  id                uuid primary key default gen_random_uuid(),
  salon_id          uuid not null references public.salons (id),
  name              text not null check (char_length(name) between 2 and 80),
  duration_minutes  int not null check (duration_minutes between 5 and 480),
  price             numeric(10, 2) not null check (price >= 0),
  active            boolean not null default true,
  sort_order        int not null default 0,
  created_at        timestamptz not null default now(),
  unique (id, salon_id)
);
create index services_salon_idx on public.services (salon_id);

-- weekday: ISO (1 = Pazartesi ... 7 = Pazar). Öğle arası için aynı güne iki satır girilir.
create table public.working_hours (
  id          uuid primary key default gen_random_uuid(),
  barber_id   uuid not null references public.barbers (id),
  weekday     smallint not null check (weekday between 1 and 7),
  start_time  time not null,
  end_time    time not null,
  check (end_time > start_time),
  exclude using gist (
    barber_id with =,
    weekday with =,
    tsrange('2000-01-01'::date + start_time, '2000-01-01'::date + end_time) with &&
  )
);

-- İzin/kapalı zaman. Sebep alanı bilerek yok (sağlık vb. özel nitelikli veri riski).
create table public.time_off (
  id          uuid primary key default gen_random_uuid(),
  barber_id   uuid not null references public.barbers (id),
  period      tstzrange not null check (not isempty(period) and not lower_inf(period) and not upper_inf(period)),
  created_at  timestamptz not null default now()
);
create index time_off_barber_period_idx on public.time_off using gist (barber_id, period);

create table public.appointments (
  id                 uuid primary key default gen_random_uuid(),
  salon_id           uuid not null,
  barber_id          uuid not null,
  service_id         uuid not null,
  starts_at          timestamptz not null,
  ends_at            timestamptz not null,
  status             public.appointment_status not null default 'confirmed',
  source             public.appointment_source not null default 'online',
  price              numeric(10, 2) check (price >= 0),
  customer_name      text check (char_length(customer_name) between 2 and 100),
  customer_phone     text check (customer_phone ~ '^\+90[2-5][0-9]{9}$'),
  customer_email     text check (char_length(customer_email) <= 254 and customer_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  manage_token_hash  bytea unique,
  cancelled_at       timestamptz,
  cancelled_by       text check (cancelled_by in ('customer', 'salon')),
  anonymized_at      timestamptz,
  created_at         timestamptz not null default now(),
  check (ends_at > starts_at),
  check (anonymized_at is not null or (customer_name is not null and customer_phone is not null)),
  foreign key (barber_id, salon_id)  references public.barbers (id, salon_id),
  foreign key (service_id, salon_id) references public.services (id, salon_id),
  -- ÇİFT REZERVASYON ENGELİ
  constraint appointments_no_overlap exclude using gist (
    barber_id with =,
    tstzrange(starts_at, ends_at, '[)') with &&
  ) where (status <> 'cancelled')
);
create index appointments_salon_starts_idx on public.appointments (salon_id, starts_at);
create index appointments_phone_idx on public.appointments (salon_id, customer_phone) where status = 'confirmed';

-- KVKK kaydı: gösterilen aydınlatma metni sürümü + onaylanan açık rıza metni sürümü.
-- method: sitedeki onay kutusu ya da salonun telefonda aldığı sözlü onay.
-- IP / tarayıcı bilgisi bilerek tutulmaz (veri minimizasyonu).
create table public.consents (
  id              uuid primary key default gen_random_uuid(),
  appointment_id  uuid not null unique references public.appointments (id) on delete restrict,
  text_version    text not null check (char_length(text_version) between 1 and 40),
  notice_version  text not null check (char_length(notice_version) between 1 and 40),
  method          text not null check (method in ('online_checkbox', 'verbal_phone')),
  consented_at    timestamptz not null default now(),
  withdrawn_at    timestamptz
);

-- ---------------------------------------------------------------- yardımcılar
create or replace function public.owns_salon(p_salon_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.salons s
    where s.id = p_salon_id and s.owner_id = (select auth.uid())
  );
$$;

-- '0532 123 45 67', '+90 532...', '5321234567' -> '+905321234567'; geçersizse null
create or replace function public._normalize_tr_phone(p text)
returns text
language plpgsql immutable set search_path = ''
as $$
declare d text := regexp_replace(coalesce(p, ''), '\D', '', 'g');
begin
  if char_length(d) = 12 and left(d, 2) = '90' then d := substr(d, 3);
  elsif char_length(d) = 11 and left(d, 1) = '0' then d := substr(d, 2);
  end if;
  if d !~ '^[2-5][0-9]{9}$' then return null; end if;
  return '+90' || d;
end;
$$;

-- Boş saatler (iç fonksiyon). p_ignore_appointment: değiştirmede randevunun kendisi.
create or replace function public._available_slots(
  p_service_id uuid, p_date date, p_barber_id uuid, p_ignore_appointment uuid)
returns table (barber_id uuid, starts_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  with svc as (
    select s.salon_id,
           make_interval(mins => s.duration_minutes)    as dur,
           make_interval(mins => sa.slot_step_minutes)  as step,
           sa.timezone                                  as tz,
           sa.booking_horizon_days                      as horizon
    from public.services s
    join public.salons sa on sa.id = s.salon_id
    where s.id = p_service_id and s.active and sa.active
  ),
  cand as (
    select b.id as barber_id, gs.t as starts_at, gs.t + svc.dur as ends_at
    from svc
    join public.barbers b
      on b.salon_id = svc.salon_id and b.active
    join public.working_hours wh
      on wh.barber_id = b.id and wh.weekday = extract(isodow from p_date)
    cross join lateral generate_series(
      (p_date + wh.start_time) at time zone svc.tz,
      ((p_date + wh.end_time) at time zone svc.tz) - svc.dur,
      svc.step) as gs(t)
    where (p_barber_id is null or b.id = p_barber_id)
      and p_date <= ((now() at time zone svc.tz)::date + svc.horizon)
  )
  select distinct c.barber_id, c.starts_at
  from cand c
  where c.starts_at > now()
    and not exists (
      select 1 from public.time_off t
      where t.barber_id = c.barber_id
        and t.period && tstzrange(c.starts_at, c.ends_at, '[)'))
    and not exists (
      select 1 from public.appointments a
      where a.barber_id = c.barber_id
        and a.status <> 'cancelled'
        and (p_ignore_appointment is null or a.id <> p_ignore_appointment)
        and tstzrange(a.starts_at, a.ends_at, '[)') && tstzrange(c.starts_at, c.ends_at, '[)'))
  order by c.starts_at, c.barber_id;
$$;

-- Bir saat için berber seç: istenen berber, yoksa tercih edilen, yoksa o gün en az işi olan.
create or replace function public._pick_barber(
  p_service_id uuid, p_starts_at timestamptz, p_barber_id uuid,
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
  where s.id = p_service_id;
  if v_tz is null then return null; end if;
  v_day := (p_starts_at at time zone v_tz)::date;

  select sl.barber_id into v_barber
  from public._available_slots(p_service_id, v_day, p_barber_id, p_ignore_appointment) sl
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

-- ---------------------------------------------------------------- herkese açık RPC'ler
-- Hata mesajları kod olarak döner (uygulama Türkçe metne çevirir):
-- INVALID_NAME, INVALID_PHONE, INVALID_EMAIL, CONSENT_REQUIRED, SERVICE_NOT_FOUND,
-- TOO_MANY_APPOINTMENTS, SLOT_TAKEN, NOT_FOUND, NOT_CHANGEABLE

create or replace function public.available_slots(
  p_service_id uuid, p_date date, p_barber_id uuid default null)
returns table (barber_id uuid, starts_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select * from public._available_slots(p_service_id, p_date, p_barber_id, null);
$$;

create or replace function public.book_appointment(
  p_service_id uuid,
  p_barber_id uuid,              -- null = "fark etmez"
  p_starts_at timestamptz,
  p_customer_name text,
  p_customer_phone text,
  p_customer_email text,
  p_consent_version text,        -- onaylanan açık rıza metni sürümü
  p_notice_version text)         -- gösterilen aydınlatma metni sürümü
returns table (appointment_id uuid, assigned_barber_id uuid, starts_at timestamptz,
               ends_at timestamptz, manage_token text)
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
  v_barber  uuid;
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

  select s.salon_id, s.duration_minutes, s.price into v_svc
  from public.services s join public.salons sa on sa.id = s.salon_id
  where s.id = p_service_id and s.active and sa.active;
  if not found then
    raise exception 'SERVICE_NOT_FOUND' using errcode = 'P0001';
  end if;

  -- Kötüye kullanım sınırı: aynı telefonla bir salonda en çok 3 ileri tarihli randevu.
  if (select count(*) from public.appointments a
      where a.salon_id = v_svc.salon_id and a.customer_phone = v_phone
        and a.status = 'confirmed' and a.starts_at > now()) >= 3 then
    raise exception 'TOO_MANY_APPOINTMENTS' using errcode = 'P0001';
  end if;

  v_barber := public._pick_barber(p_service_id, p_starts_at, p_barber_id, null, null);
  if v_barber is null then
    raise exception 'SLOT_TAKEN' using errcode = 'P0001';
  end if;

  v_ends  := p_starts_at + make_interval(mins => v_svc.duration_minutes);
  v_token := encode(extensions.gen_random_bytes(32), 'hex');

  begin
    insert into public.appointments
      (salon_id, barber_id, service_id, starts_at, ends_at, source, price,
       customer_name, customer_phone, customer_email, manage_token_hash)
    values
      (v_svc.salon_id, v_barber, p_service_id, p_starts_at, v_ends, 'online', v_svc.price,
       v_name, v_phone, v_email, sha256(convert_to(v_token, 'UTF8')))
    returning id into v_id;
  exception when exclusion_violation then
    raise exception 'SLOT_TAKEN' using errcode = 'P0001';
  end;

  insert into public.consents (appointment_id, text_version, notice_version, method)
  values (v_id, v_consent, v_notice, 'online_checkbox');

  return query select v_id, v_barber, p_starts_at, v_ends, v_token;
end;
$$;

create or replace function public.get_appointment_by_token(p_token text)
returns table (appointment_id uuid, salon_name text, salon_slug text, service_id uuid,
               service_name text, barber_name text, starts_at timestamptz,
               ends_at timestamptz, status public.appointment_status, customer_name text)
language sql stable security definer set search_path = ''
as $$
  select a.id, sa.name, sa.slug, sv.id, sv.name, b.name, a.starts_at, a.ends_at,
         a.status, a.customer_name
  from public.appointments a
  join public.salons sa  on sa.id = a.salon_id
  join public.services sv on sv.id = a.service_id
  join public.barbers b  on b.id = a.barber_id
  where p_token ~ '^[0-9a-f]{64}$'
    and a.manage_token_hash = sha256(convert_to(p_token, 'UTF8'));
$$;

create or replace function public.cancel_appointment_by_token(p_token text)
returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare v_id uuid;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{64}$' then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;
  update public.appointments a
     set status = 'cancelled', cancelled_at = now(), cancelled_by = 'customer'
   where a.manage_token_hash = sha256(convert_to(p_token, 'UTF8'))
     and a.status = 'confirmed' and a.starts_at > now()
  returning a.id into v_id;
  if v_id is null then
    raise exception 'NOT_CHANGEABLE' using errcode = 'P0001';
  end if;
  return true;
end;
$$;

-- Saat/berber değiştirir (hizmet aynı kalır). Eski jeton geçersiz olur, yenisi döner.
create or replace function public.reschedule_appointment_by_token(
  p_token text, p_new_starts_at timestamptz, p_new_barber_id uuid default null)
returns table (appointment_id uuid, assigned_barber_id uuid, starts_at timestamptz,
               ends_at timestamptz, manage_token text)
language plpgsql volatile security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  v_appt   record;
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

  v_barber := public._pick_barber(v_appt.service_id, p_new_starts_at, p_new_barber_id,
                                  v_appt.id, v_appt.barber_id);
  if v_barber is null then
    raise exception 'SLOT_TAKEN' using errcode = 'P0001';
  end if;

  v_ends  := p_new_starts_at + (v_appt.ends_at - v_appt.starts_at);
  v_token := encode(extensions.gen_random_bytes(32), 'hex');

  begin
    update public.appointments a
       set starts_at = p_new_starts_at, ends_at = v_ends, barber_id = v_barber,
           manage_token_hash = sha256(convert_to(v_token, 'UTF8'))
     where a.id = v_appt.id;
  exception when exclusion_violation then
    raise exception 'SLOT_TAKEN' using errcode = 'P0001';
  end;

  return query select v_appt.id, v_barber, p_new_starts_at, v_ends, v_token;
end;
$$;

-- ---------------------------------------------------------------- RLS
alter table public.profiles      enable row level security;
alter table public.salons        enable row level security;
alter table public.barbers       enable row level security;
alter table public.services      enable row level security;
alter table public.working_hours enable row level security;
alter table public.time_off      enable row level security;
alter table public.appointments  enable row level security;
alter table public.consents      enable row level security;

-- profiles: herkes yalnız kendi satırını görür; rolünü değiştiremez (update yok).
create policy profiles_self_select on public.profiles
  for select to authenticated using (id = (select auth.uid()));

-- salons
create policy salons_public_select on public.salons
  for select to anon, authenticated using (active);
create policy salons_owner_select on public.salons
  for select to authenticated using ((select public.owns_salon(id)));
create policy salons_owner_update on public.salons
  for update to authenticated
  using ((select public.owns_salon(id))) with check ((select public.owns_salon(id)));

-- barbers (pasif salonun berberi/hizmeti de görünmez)
create policy barbers_public_select on public.barbers
  for select to anon, authenticated
  using (active and exists (select 1 from public.salons s where s.id = salon_id and s.active));
create policy barbers_owner_select on public.barbers
  for select to authenticated using ((select public.owns_salon(salon_id)));
create policy barbers_owner_insert on public.barbers
  for insert to authenticated with check ((select public.owns_salon(salon_id)));
create policy barbers_owner_update on public.barbers
  for update to authenticated
  using ((select public.owns_salon(salon_id))) with check ((select public.owns_salon(salon_id)));

-- services
create policy services_public_select on public.services
  for select to anon, authenticated
  using (active and exists (select 1 from public.salons s where s.id = salon_id and s.active));
create policy services_owner_select on public.services
  for select to authenticated using ((select public.owns_salon(salon_id)));
create policy services_owner_insert on public.services
  for insert to authenticated with check ((select public.owns_salon(salon_id)));
create policy services_owner_update on public.services
  for update to authenticated
  using ((select public.owns_salon(salon_id))) with check ((select public.owns_salon(salon_id)));

-- working_hours / time_off: yalnız salon sahibi (müşteri boş saati RPC ile görür)
create policy working_hours_owner_all on public.working_hours
  for all to authenticated
  using (exists (select 1 from public.barbers b where b.id = barber_id and public.owns_salon(b.salon_id)))
  with check (exists (select 1 from public.barbers b where b.id = barber_id and public.owns_salon(b.salon_id)));
create policy time_off_owner_all on public.time_off
  for all to authenticated
  using (exists (select 1 from public.barbers b where b.id = barber_id and public.owns_salon(b.salon_id)))
  with check (exists (select 1 from public.barbers b where b.id = barber_id and public.owns_salon(b.salon_id)));

-- appointments: yalnız salon sahibi; elle ekleme yalnız 'phone' kaynaklı
create policy appointments_owner_select on public.appointments
  for select to authenticated using ((select public.owns_salon(salon_id)));
create policy appointments_owner_insert on public.appointments
  for insert to authenticated
  with check ((select public.owns_salon(salon_id)) and source = 'phone');
create policy appointments_owner_update on public.appointments
  for update to authenticated
  using ((select public.owns_salon(salon_id))) with check ((select public.owns_salon(salon_id)));

-- consents: salon sahibi kendi randevularının kaydını görür; yalnız telefonda alınan
-- sözlü onayı ekleyebilir (online onay yalnız book_appointment içinde yazılır).
create policy consents_owner_select on public.consents
  for select to authenticated
  using (exists (select 1 from public.appointments a where a.id = appointment_id and public.owns_salon(a.salon_id)));
create policy consents_owner_insert on public.consents
  for insert to authenticated
  with check (method = 'verbal_phone'
    and exists (select 1 from public.appointments a
                where a.id = appointment_id and a.source = 'phone' and public.owns_salon(a.salon_id)));

-- ---------------------------------------------------------------- yetkiler
-- Supabase varsayılan geniş yetkilerini sıfırla, sonra tek tek ver.
revoke all on all tables in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;

-- anon: yalnız vitrin sütunları (owner_id vb. görünmez)
grant select (id, slug, name, address, phone, city, timezone, slot_step_minutes, booking_horizon_days, active)
  on public.salons to anon;
grant select (id, salon_id, name, active, sort_order) on public.barbers to anon;
grant select (id, salon_id, name, duration_minutes, price, active, sort_order) on public.services to anon;

-- authenticated (salon sahibi)
grant select on public.profiles to authenticated;
grant select (id, slug, name, address, phone, city, timezone, slot_step_minutes, booking_horizon_days, active, created_at)
  on public.salons to authenticated;
grant update (name, address, phone, slot_step_minutes, booking_horizon_days) on public.salons to authenticated;
grant select on public.barbers to authenticated;
grant insert (salon_id, name, active, sort_order) on public.barbers to authenticated;
grant update (name, active, sort_order) on public.barbers to authenticated;
grant select on public.services to authenticated;
grant insert (salon_id, name, duration_minutes, price, active, sort_order) on public.services to authenticated;
grant update (name, duration_minutes, price, active, sort_order) on public.services to authenticated;
grant select, insert, update, delete on public.working_hours to authenticated;
grant select, insert, update, delete on public.time_off to authenticated;
grant select on public.appointments to authenticated;
grant insert (salon_id, barber_id, service_id, starts_at, ends_at, status, source, price,
              customer_name, customer_phone, customer_email)
  on public.appointments to authenticated;
grant update (barber_id, service_id, starts_at, ends_at, status, price,
              customer_name, customer_phone, customer_email, cancelled_at, cancelled_by)
  on public.appointments to authenticated;
grant select on public.consents to authenticated;
grant insert (appointment_id, text_version, notice_version, method) on public.consents to authenticated;

-- fonksiyonlar
grant execute on function public.owns_salon(uuid) to authenticated;
grant execute on function public.available_slots(uuid, date, uuid) to anon, authenticated;
grant execute on function public.book_appointment(uuid, uuid, timestamptz, text, text, text, text, text) to anon, authenticated;
grant execute on function public.get_appointment_by_token(text) to anon, authenticated;
grant execute on function public.cancel_appointment_by_token(text) to anon, authenticated;
grant execute on function public.reschedule_appointment_by_token(text, timestamptz, uuid) to anon, authenticated;
