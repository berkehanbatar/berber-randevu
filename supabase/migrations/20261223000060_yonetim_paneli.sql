-- Migration 60: yönetim paneli (Berke, 2026-12-23).
-- Yönetici (profiles.role = 'admin') salonlara gerekçe yazmadan ve süre sınırı olmadan girer; erişim,
-- bitirene ya da başka salona geçene kadar sürer (aynı anda tek salon kuralı aynen kalır).
-- Kayıt KALIR ve sessizdir: her giriş ve her yazma admin_access / admin_access_log'a düşer (içerik
-- değil; zaman, salon, tablo, işlem, satır kimliği), 2 yıl saklanır, yalnız yönetici okur.
-- Aydınlatma metni bu kuralla aynı anda güncellenir (aydinlatma-2026-12-23c).
-- Eski site sürümü de çalışır: admin_access_start gerekçeyi hâlâ kabul eder.

-- 1) Süre üst sınırı (2 saat) kalkar. Kısıtın adı otomatik verildiği için tanımından bulunur.
do $$
declare
  k record;
begin
  for k in select conname from pg_constraint
            where conrelid = 'public.admin_access'::regclass and contype = 'c'
              and pg_get_constraintdef(oid) like '%expires_at <= %' loop
    execute format('alter table public.admin_access drop constraint %I', k.conname);
  end loop;
end
$$;
alter table public.admin_access drop constraint if exists admin_access_sure;
alter table public.admin_access add constraint admin_access_sure check (expires_at > started_at);

-- 2) Gerekçe isteğe bağlı. Verilirse eski kurallar geçerli (telefon numarası yazılamaz).
create or replace function public.admin_access_start(p_salon_id uuid, p_reason text default null)
returns timestamptz
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_reason text := coalesce(nullif(btrim(p_reason), ''), 'Yönetim paneli');
  v_until timestamptz;
begin
  if not public.is_admin() then raise exception 'NOT_ADMIN' using errcode = '42501'; end if;
  if char_length(v_reason) not between 10 and 300
     or regexp_replace(v_reason, '[[:space:]().-]', '', 'g') ~ '[0-9]{7}'
     or not exists (select 1 from public.salons s where s.id = p_salon_id and s.deleted_at is null) then
    raise exception 'INVALID_INPUT' using errcode = '22023';
  end if;
  update public.admin_access set ended_at = least(now(), expires_at)
    where admin_id = (select auth.uid()) and ended_at is null;
  insert into public.admin_access (admin_id, salon_id, reason, expires_at)
    values ((select auth.uid()), p_salon_id, v_reason, now() + interval '10 years') -- pratikte süresiz
    returning expires_at into v_until;
  return v_until;
end;
$$;
revoke execute on function public.admin_access_start(uuid, text) from public, anon;
grant execute on function public.admin_access_start(uuid, text) to authenticated;

-- 3) Güne özel saatler (m45) yazma izinin dışında kalmıştı; diğer tablolarla aynı ize girer.
drop trigger if exists admin_audit on public.hours_overrides;
create trigger admin_audit after insert or update or delete on public.hours_overrides
  for each row execute function public._admin_audit('@barber');

-- 4) Kuaför panel hesabı açma/kapatma service role ile yapılır, tetikleyici görmez: işlemden ÖNCE
-- yöneticinin kendi oturumuyla kaydedilir. Açık erişim ya da kuaför o salonda yoksa hata verir.
create or replace function public.admin_hesap_izi(p_barber_id uuid, p_islem text)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_acc bigint;
  v_salon uuid;
begin
  select x.access_id, x.salon_id into v_acc, v_salon from public._admin_open_access() x;
  if v_acc is null or not exists (select 1 from public.barbers b where b.id = p_barber_id and b.salon_id = v_salon) then
    raise exception 'NOT_ADMIN' using errcode = '42501';
  end if;
  if p_islem is null or p_islem not in ('insert', 'delete') then raise exception 'INVALID_INPUT' using errcode = '22023'; end if;
  insert into public.admin_access_log (access_id, tbl, op, row_id) values (v_acc, 'panel_hesabi', p_islem, p_barber_id::text);
end;
$$;
revoke execute on function public.admin_hesap_izi(uuid, text) from public, anon;
grant execute on function public.admin_hesap_izi(uuid, text) to authenticated;

-- 5) Yönetim ekranı: bütün salonlar (silinenler hariç), tek sorguda.
create or replace function public.admin_salon_listesi()
returns table (id uuid, name text, slug text, city text, phone text, owner_name text, active boolean, setup boolean,
               lapsed boolean, paid_until date, delete_after timestamptz, review_requested_at timestamptz, barbers int, mine boolean)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'NOT_ADMIN' using errcode = '42501'; end if;
  return query
    select s.id, s.name, s.slug, s.city, s.phone, p.full_name, s.active, s.setup, s.lapsed, s.paid_until, s.delete_after,
           s.review_requested_at,
           (select count(*)::int from public.barbers b where b.salon_id = s.id and b.active),
           coalesce(s.owner_id = (select auth.uid()), false)
      from public.salons s left join public.profiles p on p.id = s.owner_id
     where s.deleted_at is null
     order by s.name, s.id;
end;
$$;
revoke execute on function public.admin_salon_listesi() from public, anon;
grant execute on function public.admin_salon_listesi() to authenticated;

-- 6) Sessiz kaydı yalnız yönetici okur: son girişler ve her girişte hangi tür kayıt kaç kez değişti.
create or replace function public.admin_erisim_kayitlari()
returns table (id bigint, salon text, started_at timestamptz, ended_at timestamptz, changes jsonb)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'NOT_ADMIN' using errcode = '42501'; end if;
  return query
    select a.id, s.name, a.started_at,
           coalesce(a.ended_at, case when a.expires_at <= now() then a.expires_at end),
           coalesce((select jsonb_agg(jsonb_build_object('tbl', x.tbl, 'op', x.op, 'n', x.n) order by x.tbl, x.op)
                       from (select l.tbl, l.op, count(*) as n from public.admin_access_log l
                              where l.access_id = a.id group by l.tbl, l.op) x), '[]'::jsonb)
      from public.admin_access a join public.salons s on s.id = a.salon_id
     order by a.started_at desc, a.id desc
     limit 100;
end;
$$;
revoke execute on function public.admin_erisim_kayitlari() from public, anon;
grant execute on function public.admin_erisim_kayitlari() to authenticated;

-- 7) Süresiz erişimin yan etkileri: silinen salona açık kalan erişim geçersizdir; 2 yıllık temizlik
-- izleri kendi tarihine göre siler, 2 yıldır açık unutulan girişi kapatır (yönetici yeniden girer) ve
-- taze izi kalmayan girişi siler. Böylece hiçbir giriş kaydı metindeki 2 yılı gereksiz aşmaz.
create or replace function public._admin_open_access()
returns table (access_id bigint, salon_id uuid, expires_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select a.id, a.salon_id, a.expires_at
  from public.admin_access a
  where a.admin_id = (select auth.uid()) and a.ended_at is null and a.expires_at > now()
    and exists (select 1 from public.salons s where s.id = a.salon_id and s.deleted_at is null)
    and public.is_admin()
  order by a.started_at desc
  limit 1;
$$;
revoke execute on function public._admin_open_access() from public, anon, authenticated;

create or replace function public.purge_admin_access()
returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  n int;
begin
  delete from public.admin_access_log where at < now() - interval '2 years';
  update public.admin_access a set ended_at = least(now(), a.expires_at)
   where a.ended_at is null and a.started_at < now() - interval '2 years';
  delete from public.admin_access a
   where a.started_at < now() - interval '2 years'
     and not exists (select 1 from public.admin_access_log l where l.access_id = a.id);
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke all on function public.purge_admin_access() from public, anon, authenticated, service_role;

notify pgrst, 'reload schema';
