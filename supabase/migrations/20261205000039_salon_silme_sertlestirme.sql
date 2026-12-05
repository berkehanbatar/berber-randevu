-- Salonu sil: KVKK denetimi düzeltmeleri (Berke, 2026-12-05; migration 38'in üstüne).
--
-- 1. purge_deleted_salons: her salon ayrı alt blokta. Bir salonda hata olursa yalnız o salon
--    geri alınır (uyarı loglanır, ertesi gece yeniden denenir); diğerleri silinir.
-- 2. Dosya temizliği çağrısı Vault'taki rastgele bir anahtarla imzalanır; /api/salon-dosya-temizle
--    anahtarı cleanup_token_ok ile veritabanına doğrulatır (anahtar sitede ayrıca tutulmaz).
-- 3. Üyeliği dolan (lapsed) salonun sahibi de silme isteyebilir.
-- 4. Anonimleştirme gelme işaretini koyanı (attendance_marked_by) ve yönetici destek erişiminin
--    serbest metin gerekçesini de temizler.
-- 5. salon_delete_preview: silmeyle iptal olacak randevular (lapsed salonda RLS okumaya izin
--    vermediği için ortak RPC).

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
  if v_salon.delete_after is not null or v_salon.deleted_at is not null
     or not (v_salon.active or v_salon.setup or v_salon.lapsed) then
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

-- Sahip: silme penceresindeki liste (gelecekteki onaylı randevular).
create or replace function public.salon_delete_preview()
returns table (id uuid, starts_at timestamptz, customer_name text, customer_phone text, barber_name text)
language sql stable security definer set search_path = ''
as $$
  select a.id, a.starts_at, a.customer_name, a.customer_phone, b.name
    from public.salons s
    join public.appointments a on a.salon_id = s.id
    left join public.barbers b on b.id = a.barber_id
   where s.id = (select s2.id from public.salons s2 where s2.owner_id = (select auth.uid())
                  order by s2.created_at limit 1)
     and s.delete_after is null
     and a.status = 'confirmed' and a.starts_at > now()
   order by a.starts_at;
$$;
revoke execute on function public.salon_delete_preview() from public, anon;
grant execute on function public.salon_delete_preview() to authenticated;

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
    begin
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
      update public.appointments
         set attendance_marked_by = null
       where salon_id = v_salon.id and attendance_marked_by is not null;

      -- Yönetici destek erişimi izi kalır (kim, ne zaman); serbest metin gerekçe silinir.
      update public.admin_access set reason = 'Salon silindi.' where salon_id = v_salon.id;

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
    exception when others then
      -- Hata mesajı kişisel veri içerebilir: yalnız salon kimliği ve SQLSTATE loglanır.
      raise warning 'purge_deleted_salons: salon % atlandi (SQLSTATE %)', v_salon.id, sqlstate;
    end;
  end loop;
  return v_n;
end;
$$;
revoke execute on function public.purge_deleted_salons() from public, anon, authenticated;
grant execute on function public.purge_deleted_salons() to service_role;

-- Dosya temizliği anahtarı: Vault'ta rastgele üretilir, bir kez.
select vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'salon_temizlik_anahtari',
                           'Cron -> /api/salon-dosya-temizle cagrisinin anahtari (migration 39)')
 where not exists (select 1 from vault.secrets where name = 'salon_temizlik_anahtari');

create or replace function public.cleanup_token_ok(p_token text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(p_token is not null and length(p_token) = 64 and exists (
    select 1 from vault.decrypted_secrets d
     where d.name = 'salon_temizlik_anahtari' and d.decrypted_secret = p_token), false);
$$;
revoke execute on function public.cleanup_token_ok(text) from public, anon, authenticated;
grant execute on function public.cleanup_token_ok(text) to service_role;

-- Not: alan adı değişirse bu URL de güncellenmeli (yoksa dosya temizliği durur).
select cron.unschedule('salon-dosya-temizle')
 where exists (select 1 from cron.job where jobname = 'salon-dosya-temizle');
select cron.schedule(
  'salon-dosya-temizle',
  '47 3 * * *',
  $$select net.http_post(
      url := 'https://kuaforrandevun.com/api/salon-dosya-temizle',
      headers := jsonb_build_object('x-temizlik-anahtari',
        (select d.decrypted_secret from vault.decrypted_secrets d where d.name = 'salon_temizlik_anahtari')))
    where exists (select 1 from public.deleted_salon_files())$$
);
