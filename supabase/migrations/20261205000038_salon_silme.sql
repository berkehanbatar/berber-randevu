-- Salonu sil (Berke, 2026-12-05).
--
-- Sahip panelden silmeyi ister (salon_delete_request):
--   * salon hemen yayından kalkar (active=false, setup=false; eski değerler saklanır),
--   * gelecekteki onaylı randevular salon tarafından iptal edilir (müşterinin randevu sayfası
--     "iptal edildi" gösterir; sahip bu müşterileri penceredeki listeden arar),
--   * delete_after = şimdi + 7 gün. Bu sürede sahip silmeyi geri alabilir
--     (salon_delete_cancel): salon eski durumuna döner, iptal edilen randevular geri gelmez.
-- 7 gün dolunca gece işi (purge_deleted_salons):
--   * salonun bütün randevularında müşteri adı/telefonu anonimleştirilir,
--   * galeri/logo/kapak/berber fotoğrafı kayıtları silinir; depolamadaki dosyaları
--     /api/salon-dosya-temizle siler (doğrudan storage.objects silmek yasak: Storage API),
--   * sahibin ve berberlerin giriş hesapları (auth.users) ve bildirim abonelikleri silinir,
--   * salon satırı boş bir "silindi" kaydı olarak kalır (slug başkasına geçmez; geçmiş
--     ödeme/onay kayıtlarının yabancı anahtarları bozulmaz). Berber satırları da adı
--     silinmiş pasif kayıt olarak kalır.

alter table public.salons add column if not exists delete_after timestamptz;
alter table public.salons add column if not exists deleted_at timestamptz;
alter table public.salons add column if not exists delete_prev_active boolean;
alter table public.salons add column if not exists delete_prev_setup boolean;

-- Silme bekleyen ya da silinmiş salon yayında olamaz (yönetici ödeme kaydı vb. açamaz).
alter table public.salons drop constraint if exists salons_delete_chk;
alter table public.salons add constraint salons_delete_chk check (
  (delete_after is null and deleted_at is null)
  or (delete_after is not null and not active and not setup)
);

-- Sahip: silmeyi iste. Dönüş: kalıcı silinme zamanı. Yönetici destek erişimiyle çalışmaz
-- (owner_id = auth.uid() şartı). Yalnız yayındaki ya da hazırlıktaki salon (üyeliği dolan
-- salonun sahibi paneli zaten kullanamaz).
create or replace function public.salon_delete_request()
returns timestamptz
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_salon public.salons;
  v_until timestamptz := now() + interval '7 days';
begin
  select * into v_salon from public.salons s
   where s.owner_id = (select auth.uid())
   order by s.created_at limit 1
   for update;
  if not found then raise exception 'NOT_OWNER' using errcode = '42501'; end if;
  if v_salon.delete_after is not null or v_salon.lapsed or not (v_salon.active or v_salon.setup) then
    raise exception 'INVALID_STATE' using errcode = '22023';
  end if;

  update public.salons
     set delete_prev_active = active,
         delete_prev_setup = setup,
         active = false,
         setup = false,
         delete_after = v_until
   where id = v_salon.id;

  update public.appointments
     set status = 'cancelled', cancelled_at = now(), cancelled_by = 'salon'
   where salon_id = v_salon.id and status = 'confirmed' and starts_at > now();

  return v_until;
end;
$$;
revoke execute on function public.salon_delete_request() from public, anon;
grant execute on function public.salon_delete_request() to authenticated;

-- Sahip: silme bekleyen salonu (varsa) ve kalıcı silinme zamanını gösterir.
create or replace function public.panel_deletion()
returns timestamptz
language sql stable security definer set search_path = ''
as $$
  select s.delete_after from public.salons s
   where s.owner_id = (select auth.uid()) and s.delete_after is not null and s.deleted_at is null
   order by s.created_at limit 1;
$$;
revoke execute on function public.panel_deletion() from public, anon;
grant execute on function public.panel_deletion() to authenticated;

-- Sahip: silmeyi geri al (7 gün içinde). Salon eski durumuna döner.
create or replace function public.salon_delete_cancel()
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_id uuid;
begin
  select s.id into v_id from public.salons s
   where s.owner_id = (select auth.uid())
     and s.delete_after is not null and s.deleted_at is null and s.delete_after > now()
   order by s.created_at limit 1
   for update;
  if not found then raise exception 'INVALID_STATE' using errcode = '22023'; end if;

  update public.salons
     set delete_after = null,
         active = coalesce(delete_prev_active, false),
         setup = coalesce(delete_prev_setup, false),
         delete_prev_active = null,
         delete_prev_setup = null
   where id = v_id;
end;
$$;
revoke execute on function public.salon_delete_cancel() from public, anon;
grant execute on function public.salon_delete_cancel() to authenticated;

-- Gece işi: süresi dolan salonları kalıcı siler. Dönüş: işlenen salon sayısı.
create or replace function public.purge_deleted_salons()
returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_salon public.salons;
  v_users uuid[];
  v_n int := 0;
begin
  for v_salon in
    select * from public.salons s
     where s.delete_after is not null and s.deleted_at is null and s.delete_after <= now()
     for update skip locked
  loop
    -- Silinecek hesaplar: sahip + bu salonun berber hesapları. Yönetici hesabı ve başka
    -- (silinmeyen) salonun sahibi olan hesap silinmez.
    select coalesce(array_agg(distinct u), '{}') into v_users
      from (select v_salon.owner_id as u
            union all
            select b.user_id from public.barbers b where b.salon_id = v_salon.id and b.user_id is not null) x
     where u is not null
       and not exists (select 1 from public.profiles p where p.id = x.u and p.role = 'admin')
       and not exists (select 1 from public.salons o
                        where o.owner_id = x.u and o.id <> v_salon.id and o.deleted_at is null);

    update public.appointments
       set customer_name = null, customer_phone = null, manage_token_hash = null, anonymized_at = now()
     where salon_id = v_salon.id and anonymized_at is null;

    delete from public.push_subscriptions where salon_id = v_salon.id or user_id = any (v_users);
    delete from public.salon_photos where salon_id = v_salon.id;

    update public.salons
       set card_barber_id = null, card_consent_version = null, card_consent_at = null, card_consent_by = null
     where id = v_salon.id;

    update public.barbers
       set name = 'Silinmiş berber', title = null, active = false, user_id = null,
           photo_path = null, photo_consent_at = null, photo_consent_version = null, photo_consent_by = null,
           card_self_consent_version = null, card_self_consent_at = null
     where salon_id = v_salon.id;

    update public.salons
       set name = 'Silinmiş salon', address = null, phone = null, about = null, notice = null,
           maps_url = null, logo_path = null, cover_path = null, owner_id = null,
           deleted_at = now()
     where id = v_salon.id;

    delete from auth.users where id = any (v_users);
    v_n := v_n + 1;
  end loop;
  return v_n;
end;
$$;
revoke execute on function public.purge_deleted_salons() from public, anon, authenticated;
grant execute on function public.purge_deleted_salons() to service_role;

-- Silinmiş salonların depolamada kalan dosyaları (salon-photos ve barber-photos kovalarında
-- salonun klasörü). /api/salon-dosya-temizle bunları Storage API ile siler; boş dönünce iş bitmiştir.
create or replace function public.deleted_salon_files()
returns table (bucket_id text, name text)
language sql stable security definer set search_path = ''
as $$
  select o.bucket_id, o.name
    from storage.objects o
    join public.salons s on s.deleted_at is not null and o.name like s.id::text || '/%'
   where o.bucket_id in ('salon-photos', 'barber-photos')
   limit 1000;
$$;
revoke execute on function public.deleted_salon_files() from public, anon, authenticated;
grant execute on function public.deleted_salon_files() to service_role;

create extension if not exists pg_net;

select cron.schedule('salon-sil', '37 3 * * *', $$select public.purge_deleted_salons()$$);
-- Dosya temizliği yalnız bekleyen dosya varken siteyi çağırır.
select cron.schedule(
  'salon-dosya-temizle',
  '47 3 * * *',
  $$select net.http_post(url := 'https://kuaforrandevun.com/api/salon-dosya-temizle')
    where exists (select 1 from public.deleted_salon_files())$$
);
