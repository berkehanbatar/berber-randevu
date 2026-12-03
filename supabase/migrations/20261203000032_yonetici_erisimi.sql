-- Migration 32: yönetici destek erişimi (süreli, gerekçeli, izli).
-- Yönetici (profiles.role = 'admin') bir salonun panelini yalnız gerekçe yazıp erişim başlatınca
-- açar. Erişim 60 dakika sürer, erken bitirilebilir, aynı anda tek salon. Bu sürede owns_salon o
-- salon için true döner (pasif/kapalı/hazırlıktaki salon dahil), panel_me o salonu sahip rolüyle verir.
-- Erişimdeki her yazma (tablo, işlem, satır kimliği; satır içeriği YOK) kaydedilir. Salon sahibi
-- erişimleri, gerekçeyi ve değişiklik sayısını panelde görür. Kayıtlar 2 yıl tutulur.

create table if not exists public.admin_access (
  id          bigint generated always as identity primary key,
  admin_id    uuid not null references auth.users (id) on delete restrict, -- iz yönetici silinince kaybolmasın
  salon_id    uuid not null references public.salons (id) on delete cascade,
  reason      text not null check (char_length(reason) between 10 and 300),
  started_at  timestamptz not null default now(),
  expires_at  timestamptz not null,
  ended_at    timestamptz,
  check (expires_at > started_at and expires_at <= started_at + interval '2 hours'),
  check (ended_at is null or ended_at >= started_at)
);
create index if not exists admin_access_open_idx on public.admin_access (admin_id) where ended_at is null;
create index if not exists admin_access_salon_idx on public.admin_access (salon_id, started_at desc);
alter table public.admin_access enable row level security;
revoke all on public.admin_access from public, anon, authenticated;

create table if not exists public.admin_access_log (
  id         bigint generated always as identity primary key,
  access_id  bigint not null references public.admin_access (id) on delete cascade,
  at         timestamptz not null default now(),
  tbl        text not null,
  op         text not null,
  row_id     text
);
create index if not exists admin_access_log_access_idx on public.admin_access_log (access_id);
alter table public.admin_access_log enable row level security;
revoke all on public.admin_access_log from public, anon, authenticated;

-- Oturumdaki yöneticinin süresi dolmamış erişimi (yoksa boş).
create or replace function public._admin_open_access()
returns table (access_id bigint, salon_id uuid, expires_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select a.id, a.salon_id, a.expires_at
  from public.admin_access a
  where a.admin_id = (select auth.uid()) and a.ended_at is null and a.expires_at > now()
    and public.is_admin()
  order by a.started_at desc
  limit 1;
$$;
revoke execute on function public._admin_open_access() from public, anon, authenticated;

-- Sahip (aktif ya da hazırlıkta salon, m29) ya da o salona açık erişimi olan yönetici.
create or replace function public.owns_salon(p_salon_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.salons s
    where s.id = p_salon_id and s.owner_id = (select auth.uid()) and (s.active or s.setup)
  ) or exists (
    select 1 from public._admin_open_access() x where x.salon_id = p_salon_id
  );
$$;
revoke execute on function public.owns_salon(uuid) from public, anon;
grant execute on function public.owns_salon(uuid) to authenticated;

-- Dönüş tipi değişiyor (admin_until): drop + create. Tek satır döner: önce yönetici erişimi,
-- sonra sahip, sonra berber (uygulama ilk satırı kullanır).
drop function if exists public.panel_me();
create function public.panel_me()
returns table (id uuid, slug text, name text, timezone text, active boolean, role text, barber_id uuid,
               setup boolean, admin_until timestamptz)
language sql stable security definer set search_path = ''
as $$
  select x.id, x.slug, x.name, x.timezone, x.active, x.role, x.barber_id, x.setup, x.admin_until
  from (
    (select s.id, s.slug, s.name, s.timezone, true as active, 'owner'::text as role, null::uuid as barber_id,
            s.setup, a.expires_at as admin_until, 0 as prio
     from public._admin_open_access() a join public.salons s on s.id = a.salon_id)
    union all
    (select s.id, s.slug, s.name, s.timezone, (s.active or s.setup), 'owner'::text, null::uuid,
            s.setup, null::timestamptz, 1
     from public.salons s where s.owner_id = (select auth.uid())
     order by s.created_at limit 1)
    union all
    (select s.id, s.slug, s.name, s.timezone, (b.active and s.active), 'barber'::text, b.id,
            false, null::timestamptz, 2
     from public.barbers b join public.salons s on s.id = b.salon_id
     where b.user_id = (select auth.uid())
       and not exists (select 1 from public.salons o where o.owner_id = (select auth.uid()))
     limit 1)
  ) x
  order by x.prio
  limit 1;
$$;
revoke execute on function public.panel_me() from public, anon;
grant execute on function public.panel_me() to authenticated;

-- Yönetici: erişim başlat. Açık erişimi kapatır (aynı anda tek salon). Dönüş: bitiş zamanı.
create or replace function public.admin_access_start(p_salon_id uuid, p_reason text)
returns timestamptz
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_reason text := btrim(coalesce(p_reason, ''));
  v_until timestamptz;
begin
  if not public.is_admin() then raise exception 'NOT_ADMIN' using errcode = '42501'; end if;
  -- Gerekçe 2 yıl kalır: telefon numarasına benzeyen 7+ rakam (boşluk/tire arada olsa da) reddedilir.
  if char_length(v_reason) not between 10 and 300
     or regexp_replace(v_reason, '[[:space:]().-]', '', 'g') ~ '[0-9]{7}'
     or not exists (select 1 from public.salons s where s.id = p_salon_id) then
    raise exception 'INVALID_INPUT' using errcode = '22023';
  end if;
  update public.admin_access set ended_at = least(now(), expires_at)
    where admin_id = (select auth.uid()) and ended_at is null;
  insert into public.admin_access (admin_id, salon_id, reason, expires_at)
    values ((select auth.uid()), p_salon_id, v_reason, now() + interval '60 minutes')
    returning expires_at into v_until;
  return v_until;
end;
$$;
revoke execute on function public.admin_access_start(uuid, text) from public, anon;
grant execute on function public.admin_access_start(uuid, text) to authenticated;

-- Yönetici: erişimi bitir (yalnız kendi erişimleri).
create or replace function public.admin_access_end()
returns void
language sql volatile security definer set search_path = ''
as $$
  update public.admin_access set ended_at = least(now(), expires_at)
  where admin_id = (select auth.uid()) and ended_at is null;
$$;
revoke execute on function public.admin_access_end() from public, anon;
grant execute on function public.admin_access_end() to authenticated;

-- Salon sahibi: kendi salonuna yapılan yönetici erişimleri (son 50). Yöneticinin kimliği verilmez,
-- yalnız gerekçe, zaman ve değişiklik sayısı. ended_at null = sürüyor.
create or replace function public.panel_admin_accesses()
returns table (started_at timestamptz, ended_at timestamptz, reason text, changes bigint)
language sql stable security definer set search_path = ''
as $$
  select a.started_at,
         case when a.ended_at is not null then a.ended_at when a.expires_at <= now() then a.expires_at end,
         a.reason,
         (select count(*) from public.admin_access_log l where l.access_id = a.id)
  from public.admin_access a
  where a.salon_id in (select s.id from public.salons s where s.owner_id = (select auth.uid()))
  order by a.started_at desc
  limit 50;
$$;
revoke execute on function public.panel_admin_accesses() from public, anon;
grant execute on function public.panel_admin_accesses() to authenticated;

-- Yazma izi. Argüman: satırın salon sütunu, ya da '@barber' / '@appointment' (salon ilişkiden bulunur). Yalnız açık
-- erişimi olan yöneticinin yazmalarını kaydeder; diğer herkes için ilk satırda çıkar.
create or replace function public._admin_audit()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_acc bigint;
  v_salon uuid;
  v_row jsonb;
begin
  if (select auth.uid()) is null then return null; end if;
  select x.access_id, x.salon_id into v_acc, v_salon from public._admin_open_access() x;
  if v_acc is null then return null; end if;
  v_row := to_jsonb(case when tg_op = 'DELETE' then old else new end);
  -- Salonu satırdan bul: doğrudan sütun, ya da berber/randevu üzerinden. Başka salonun yazması sayılmaz.
  if tg_argv[0] = '@barber' then
    if not exists (select 1 from public.barbers b where b.id = (v_row ->> 'barber_id')::uuid and b.salon_id = v_salon) then
      return null;
    end if;
  elsif tg_argv[0] = '@appointment' then
    if not exists (select 1 from public.appointments p where p.id = (v_row ->> 'appointment_id')::uuid and p.salon_id = v_salon) then
      return null;
    end if;
  elsif (v_row ->> tg_argv[0]) is distinct from v_salon::text then
    return null;
  end if;
  insert into public.admin_access_log (access_id, tbl, op, row_id)
    values (v_acc, tg_table_name, lower(tg_op),
            left(coalesce(v_row ->> 'id', v_row ->> 'appointment_id', v_row ->> 'barber_id'), 64));
  return null;
end;
$$;
revoke execute on function public._admin_audit() from public, anon, authenticated;

do $$
declare
  t record;
begin
  for t in select * from (values
    ('salons', 'id'), ('barbers', 'salon_id'), ('services', 'salon_id'), ('barber_services', 'salon_id'),
    ('service_conflicts', 'salon_id'), ('salon_photos', 'salon_id'), ('appointments', 'salon_id'),
    ('working_hours', '@barber'), ('time_off', '@barber'), ('appointment_services', '@appointment')
  ) v(tbl, col) loop
    execute format('drop trigger if exists admin_audit on public.%I', t.tbl);
    execute format(
      'create trigger admin_audit after insert or update or delete on public.%I for each row execute function public._admin_audit(%s)',
      t.tbl, quote_literal(t.col));
  end loop;
end
$$;

-- 2 yıl saklama. Hiçbir rol çağıramaz, yalnız pg_cron (postgres) çalıştırır. Dönüş: silinen sayı.
create or replace function public.purge_admin_access()
returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  n int;
begin
  delete from public.admin_access where started_at < now() - interval '2 years';
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke all on function public.purge_admin_access() from public, anon, authenticated, service_role;

create extension if not exists pg_cron;
select cron.schedule(
  'yonetici-erisim-temizle',
  '5 1 * * *',
  $$select public.purge_admin_access()$$
);
