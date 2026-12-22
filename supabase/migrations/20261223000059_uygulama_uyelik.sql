-- Migration 59: iPhone uygulamasından salon hesabı açma ve App Store aylık üyeliği (Berke 2026-12-23).
--
-- Akış: sahip uygulamada hesap açar -> salon hazırlık modunda (m29) başlar, müşteriye görünmez ->
-- "yayına alınsın" der -> yönetici onaylar, 3 gün ücretsiz deneme o gün başlar -> aylık üyelik
-- App Store'dan alınır; her ödeme paid_until'e 1 ay ekler. Elle ödeme kaydı (m27/m40) aynen sürer.
--
-- Güven sınırı: makbuzun Apple imzasını web sunucusu doğrular (src/lib/apple-imza.ts) ve sonucu
-- service_role ile uyelik_apple_isle'ye verir. Kullanıcı bu fonksiyonları çağıramaz.
-- TestFlight/inceleme alışverişi (Sandbox) gerçek para değildir: 1 ay EKLEMEZ, süreyi yalnız
-- bugüne çeker (kapalı salon ek süreyle birlikte en çok 4 gün açılır). Bunu yalnız TestFlight'a
-- davet edilen kişiler ve Apple incelemesi yapabilir.

alter table public.salons
  add column if not exists self_registered_at  timestamptz,
  add column if not exists review_requested_at timestamptz,
  add column if not exists trial_started_at    timestamptz;
-- Bu sütunlara anon/authenticated yetkisi verilmez (salons yetkileri sütun bazlı); RPC'ler okur.

create table public.apple_transactions (
  transaction_id          text primary key check (char_length(transaction_id) between 1 and 64),
  original_transaction_id text not null check (char_length(original_transaction_id) between 1 and 64),
  salon_id                uuid not null references public.salons (id),
  product_id              text not null check (char_length(product_id) <= 100),
  environment             text not null check (environment in ('Production', 'Sandbox')),
  expires_at              timestamptz not null,
  revoked_at              timestamptz,
  days_added              int  not null check (days_added >= 0),
  days_removed            int  not null default 0 check (days_removed >= 0), -- iadede gerçekten düşen gün
  payment_id              uuid references public.membership_payments (id),
  created_at              timestamptz not null default now()
);
create index apple_transactions_orijinal_idx on public.apple_transactions (original_transaction_id);
create index apple_transactions_salon_idx on public.apple_transactions (salon_id);
create index apple_transactions_payment_idx on public.apple_transactions (payment_id);
alter table public.apple_transactions enable row level security; -- politika yok: yalnız RPC'ler
revoke all on public.apple_transactions from public, anon, authenticated;

-- Hesap açma sınırı: IP başına günde 3, toplamda günde 50. IP saklanmaz, gizli anahtarlı özeti durur.
create table public.signup_attempts (
  id         bigint generated always as identity primary key,
  ip_key     text not null,
  created_at timestamptz not null default now()
);
create index signup_attempts_zaman_idx on public.signup_attempts (created_at);
alter table public.signup_attempts enable row level security;
revoke all on public.signup_attempts from public, anon, authenticated;

create or replace function public.kayit_basla(p_ip text)
returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare v_key text := public._login_key('kayit', '', p_ip);
begin
  perform pg_advisory_xact_lock(hashtext('kayit_basla')); -- sayım ile ekleme arasında yarış olmasın
  delete from public.signup_attempts where created_at < now() - interval '1 day';
  if (select count(*) from public.signup_attempts where ip_key = v_key) >= 3
     or (select count(*) from public.signup_attempts) >= 50 then
    return false;
  end if;
  insert into public.signup_attempts (ip_key) values (v_key);
  return true;
end;
$$;

-- Yeni sahip + hazırlık modunda salon. Hesabı (auth.users) sunucu açar; hata olursa geri siler.
create or replace function public.kayit_salon_ac(
  p_user uuid, p_ad text, p_salon text, p_slug text, p_sehir text, p_telefon text)
returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_slug text;
  v_id   uuid;
  v_kisit text;
begin
  if exists (select 1 from public.salons where owner_id = p_user)
     or exists (select 1 from public.barbers where user_id = p_user) then
    raise exception 'ACCOUNT_EXISTS';
  end if;
  insert into public.profiles (id, full_name) values (p_user, btrim(p_ad));
  for i in 1..30 loop
    v_slug := case when i = 1 then left(p_slug, 55) else rtrim(left(p_slug, 55), '-') || '-' || i end;
    begin
      insert into public.salons (slug, name, city, phone, owner_id, active, setup, self_registered_at)
      values (v_slug, btrim(p_salon), btrim(p_sehir), p_telefon, p_user, false, true, now())
      returning id into v_id;
      return v_id;
    exception when unique_violation or check_violation then
      get stacked diagnostics v_kisit = constraint_name;
      -- Yalnız adres dolu ya da ayrılmışsa sıradaki dene; başka kural ihlali hatadır.
      if v_kisit not in ('salons_slug_key', 'salons_slug_yasakli') then raise; end if;
    end;
  end loop;
  raise exception 'GENEL';
end;
$$;

-- Sahip: salonum hazır, yayına alınsın. En az bir kuaförün fiyatı ve çalışma saati olmalı.
create or replace function public.panel_yayin_iste()
returns timestamptz
language plpgsql volatile security definer set search_path = ''
as $$
declare v_salon public.salons;
begin
  select * into v_salon from public.salons s
   where s.owner_id = (select auth.uid()) and s.setup
   order by s.created_at limit 1 for update;
  if not found then raise exception 'NOT_OWNER' using errcode = '42501'; end if;
  if not exists (
    select 1 from public.barbers b
     where b.salon_id = v_salon.id and b.active
       and exists (select 1 from public.barber_services bs where bs.barber_id = b.id)
       and exists (select 1 from public.working_hours w where w.barber_id = b.id)
  ) then
    raise exception 'NOT_READY';
  end if;
  update public.salons set review_requested_at = coalesce(review_requested_at, now())
   where id = v_salon.id returning review_requested_at into v_salon.review_requested_at;
  return v_salon.review_requested_at;
end;
$$;

-- Sahip: üyelik ekranı. Kapanmış ve hazırlıktaki salonda da çalışır (panel_membership gibi).
create or replace function public.panel_uyelik()
returns table (salon_id uuid, paid_until date, lapsed boolean, setup boolean, review_requested_at timestamptz,
               on_trial boolean, has_apple boolean)
language sql stable security definer set search_path = ''
as $$
  select s.id, s.paid_until, s.lapsed, s.setup, s.review_requested_at,
         s.trial_started_at is not null and s.paid_until >= (now() at time zone 'Europe/Istanbul')::date
           and not exists (select 1 from public.membership_payments m where m.salon_id = s.id),
         exists (select 1 from public.apple_transactions a
                  where a.salon_id = s.id and a.revoked_at is null and a.expires_at > now())
    from public.salons s
   where s.owner_id = (select auth.uid()) and s.deleted_at is null
   order by s.created_at limit 1;
$$;

-- Yönetici: onay bekleyen salonlar ve onay/geri çevirme.
create or replace function public.admin_yayin_bekleyen()
returns table (id uuid, name text, slug text, city text, phone text, owner_name text, review_requested_at timestamptz)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'NOT_ADMIN' using errcode = '42501'; end if;
  return query
    select s.id, s.name, s.slug, s.city, s.phone, p.full_name, s.review_requested_at
      from public.salons s left join public.profiles p on p.id = s.owner_id
     where s.setup and s.review_requested_at is not null and s.deleted_at is null
     order by s.review_requested_at;
end;
$$;

create or replace function public.admin_yayin_karar(p_salon_id uuid, p_onay boolean)
returns date
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Europe/Istanbul')::date;
  v_salon public.salons;
begin
  if not public.is_admin() then raise exception 'NOT_ADMIN' using errcode = '42501'; end if;
  select * into v_salon from public.salons where id = p_salon_id for update;
  if not found or not v_salon.setup or v_salon.review_requested_at is null then
    raise exception 'INVALID_STATE' using errcode = '22023';
  end if;
  if not coalesce(p_onay, false) then
    -- 90 günlük silme süresi (kayit_temizle) geri çevirmeden sonra baştan sayılır.
    update public.salons
       set review_requested_at = null,
           self_registered_at = case when self_registered_at is not null then now() end
     where id = p_salon_id;
    return null;
  end if;
  update public.salons
     set active = true, -- setup'ı m29 tetikleyicisi kapatır
         review_requested_at = null,
         trial_started_at = coalesce(trial_started_at, now()),
         paid_until = case when v_salon.trial_started_at is null and v_salon.self_registered_at is not null
                           then greatest(paid_until, v_today) + 3 else greatest(paid_until, v_today) end
   where id = p_salon_id
   returning paid_until into v_salon.paid_until;
  return v_salon.paid_until;
end;
$$;

-- Doğrulanmış App Store işlemi. Aynı işlem kaç kez gelirse gelsin bir kez sayılır.
-- p_makbuz_salon: Apple'ın imzaladığı makbuzdaki salon (appAccountToken); p_oturum_salon: isteği
-- yapan sahibin salonu (Apple bildiriminde yok). Apple, aynı Apple hesabının yeni aboneliğinde de
-- eski zincir numarasını (p_orijinal) kullanır; salonunu silip yenisini açan sahip bu yüzden
-- zincirin ilk salonuna değil, silinmemiş salonuna bağlanır.
-- p_geri_yukle: yalnız Apple'ın REFUND_REVERSED bildirimi (iade iptal edildi).
create or replace function public.uyelik_apple_isle(
  p_makbuz_salon uuid, p_oturum_salon uuid, p_islem text, p_orijinal text, p_urun text, p_ortam text, p_bitis timestamptz,
  p_iade timestamptz default null, p_tutar numeric default null, p_geri_yukle boolean default false)
returns date
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Europe/Istanbul')::date;
  v_exp   date := (p_bitis at time zone 'Europe/Istanbul')::date;
  v_id    uuid;
  v_salon public.salons;
  v_kayit public.apple_transactions;
  v_from  date;
  v_to    date;
  v_odeme uuid;
begin
  -- Aynı abonelik zincirinin işlemleri sırayla işlensin (bildirim ve uygulama aynı anda gelebilir).
  perform pg_advisory_xact_lock(hashtextextended('apple|' || p_orijinal, 0));
  select * into v_kayit from public.apple_transactions where transaction_id = p_islem for update;

  -- Silinmemiş ilk aday: işlemin kayıtlı salonu, makbuzdaki salon, zincirin son salonu, oturum.
  select s.id into v_id
    from (select v_kayit.salon_id as id, 1 as sira
          union all select p_makbuz_salon, 2
          union all (select a.salon_id, 3 from public.apple_transactions a
                       join public.salons z on z.id = a.salon_id and z.deleted_at is null
                      where a.original_transaction_id = p_orijinal order by a.created_at desc limit 1)
          union all select p_oturum_salon, 4) x
    join public.salons s on s.id = x.id and s.deleted_at is null
   order by x.sira limit 1;
  if v_id is null then raise exception 'NO_SALON'; end if;
  if p_oturum_salon is not null and v_id <> p_oturum_salon then raise exception 'APPLE_BASKA_SALON'; end if;
  select * into v_salon from public.salons where id = v_id for update;

  -- Sayılmadan iade edilmiş işlemin iadesi iptal oldu: ilk kez geliyormuş gibi sayılır.
  if v_kayit.transaction_id is not null and p_geri_yukle and p_iade is null
     and v_kayit.revoked_at is not null and v_kayit.payment_id is null and p_ortam = 'Production' then
    delete from public.apple_transactions where transaction_id = p_islem;
    v_kayit := null;
  end if;

  if v_kayit.transaction_id is not null then
    if p_iade is not null and v_kayit.revoked_at is null then
      -- İade: eklenen günler geri alınır. Dünün altına inmez; ek süre (3 gün) sonunda salon kapanır.
      v_to := least(v_salon.paid_until, greatest(v_salon.paid_until - v_kayit.days_added, v_today - 1));
      update public.apple_transactions set revoked_at = p_iade, days_removed = v_salon.paid_until - v_to where transaction_id = p_islem;
      update public.membership_payments set note = 'App Store (iade edildi)' where id = v_kayit.payment_id;
      update public.salons set paid_until = v_to where id = v_id;
      return v_to;
    end if;
    if p_iade is null and p_geri_yukle and v_kayit.revoked_at is not null then
      v_to := v_salon.paid_until + v_kayit.days_removed;
      update public.apple_transactions set revoked_at = null, days_removed = 0 where transaction_id = p_islem;
      update public.membership_payments set note = 'App Store' where id = v_kayit.payment_id;
    elsif v_kayit.revoked_at is null and v_kayit.salon_id <> v_id then
      -- Salon silinmiş, abonelik sürüyor: ödenmiş dönemin kalanı sahibin yeni salonuna geçer.
      v_to := greatest(v_salon.paid_until, v_exp);
      update public.apple_transactions set salon_id = v_id, days_added = v_to - v_salon.paid_until where transaction_id = p_islem;
    else
      v_to := v_salon.paid_until;
      -- Süresi geçmiş ya da iade edilmiş makbuz kapalı salonu açmaz.
      if v_kayit.revoked_at is not null or p_bitis <= now() then return v_to; end if;
    end if;
  elsif p_iade is not null then -- hiç sayılmamış işlemin iadesi: gün eklenmez, kayıt düşülür
    insert into public.apple_transactions (transaction_id, original_transaction_id, salon_id, product_id, environment, expires_at, revoked_at, days_added)
    values (p_islem, p_orijinal, v_id, p_urun, p_ortam, p_bitis, p_iade, 0);
    return v_salon.paid_until;
  else
    -- Kapalı kalınan günler sayılmaz. Süre, Apple'ın ödenmiş dönem bitişinden önce bitemez; bu yüzden
    -- m40'taki "ek süre düşülür" kuralı burada uygulanamaz (Apple dönemi ödeme gününde başlatır).
    v_from := case when v_salon.lapsed then greatest(v_salon.paid_until, v_today - 1) else v_salon.paid_until end;
    v_to := case when p_ortam = 'Production' then greatest((v_from + interval '1 month')::date, v_exp)
                 else greatest(v_from, v_exp) end;
    if p_ortam = 'Production' then
      insert into public.membership_payments (salon_id, months, amount, note, period_from, period_to)
      values (v_id, 1, p_tutar, 'App Store', v_from, v_to) returning id into v_odeme;
    end if;
    insert into public.apple_transactions (transaction_id, original_transaction_id, salon_id, product_id, environment, expires_at, days_added, payment_id)
    values (p_islem, p_orijinal, v_id, p_urun, p_ortam, p_bitis, v_to - v_from, v_odeme);
  end if;

  update public.salons
     set paid_until = v_to,
         -- Elle kapatılan salon ödemeyle açılmaz (lapsed değil); silinmeyi bekleyen de açılmaz (salons_delete_chk).
         active = active or (lapsed and v_to >= v_today and delete_after is null),
         lapsed = lapsed and (v_to < v_today or delete_after is not null)
   where id = v_id;
  return v_to;
end;
$$;

-- Uygulamadan açılıp 90 gün yayına alınmayan ve ödemesi olmayan salon hazırlığı, hesabıyla birlikte
-- silinir (KVKK saklama süresi). Asıl silmeyi purge_deleted_salons (m38) yapar.
create or replace function public.kayit_temizle()
returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare n int;
begin
  -- Ödeme kayıtları en çok 10 yıl (aydınlatma metni). Sandbox gerçek ödeme değildir: 90 gün.
  delete from public.apple_transactions
   where created_at < now() - interval '10 years'
      or (environment = 'Sandbox' and created_at < now() - interval '90 days');
  delete from public.membership_payments m
   where m.created_at < now() - interval '10 years'
     and not exists (select 1 from public.apple_transactions a where a.payment_id = m.id);
  update public.salons s
     set setup = false, delete_prev_active = false, delete_prev_setup = true, delete_after = now()
   where s.setup and s.self_registered_at < now() - interval '90 days'
     and s.review_requested_at is null and s.delete_after is null
     and not exists (select 1 from public.membership_payments m where m.salon_id = s.id);
  get diagnostics n = row_count;
  return n;
end;
$$;

revoke all on function public.kayit_basla(text) from public, anon, authenticated;
revoke all on function public.kayit_salon_ac(uuid, text, text, text, text, text) from public, anon, authenticated;
revoke all on function public.uyelik_apple_isle(uuid, uuid, text, text, text, text, timestamptz, timestamptz, numeric, boolean) from public, anon, authenticated;
revoke all on function public.kayit_temizle() from public, anon, authenticated;
revoke all on function public.panel_yayin_iste() from public, anon;
revoke all on function public.panel_uyelik() from public, anon;
revoke all on function public.admin_yayin_bekleyen() from public, anon;
revoke all on function public.admin_yayin_karar(uuid, boolean) from public, anon;
grant execute on function public.kayit_basla(text) to service_role;
grant execute on function public.kayit_salon_ac(uuid, text, text, text, text, text) to service_role;
grant execute on function public.uyelik_apple_isle(uuid, uuid, text, text, text, text, timestamptz, timestamptz, numeric, boolean) to service_role;
grant execute on function public.kayit_temizle() to service_role;
grant execute on function public.panel_yayin_iste() to authenticated;
grant execute on function public.panel_uyelik() to authenticated;
grant execute on function public.admin_yayin_bekleyen() to authenticated;
grant execute on function public.admin_yayin_karar(uuid, boolean) to authenticated;

select cron.schedule('kayit-temizle', '27 3 * * *', $$select public.kayit_temizle()$$);
select cron.schedule('kayit-ip-temizle', '7 * * * *',
  $$delete from public.signup_attempts where created_at < now() - interval '1 day'$$);

notify pgrst, 'reload schema';
