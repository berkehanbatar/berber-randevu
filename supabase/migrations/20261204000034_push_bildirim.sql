-- Migration 34: salon paneline "yeni randevu" anlık bildirimi (Web Push, Berke 2026-12-04).
-- Sahip ya da berber paneli açtığı cihazda bildirime izin verir; tarayıcının verdiği abonelik
-- (push servisi adresi + şifreleme anahtarları) burada tutulur. Müşteri randevu alınca/iptal edince/
-- saat değiştirince sunucu (service role) alıcıları okuyup bildirimi gönderir.
-- Alıcı: salon sahibi her randevu için; berber yalnız kendi randevusu için.
-- Kişisel veri: yalnız personelin cihaz aboneliği. Bildirim içeriği şifreli gider (RFC 8291) ve
-- müşterinin adını/telefonunu İÇERMEZ (saat, hizmet, berber adı).
-- Tablo hiçbir oturuma doğrudan açık değil: yazma/silme aşağıdaki RPC'lerle, okuma yalnız service role.

create table if not exists public.push_subscriptions (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references auth.users (id) on delete cascade,
  salon_id    uuid not null references public.salons (id) on delete cascade,
  endpoint    text not null unique check (endpoint ~ '^https://' and char_length(endpoint) <= 1000),
  p256dh      text not null check (char_length(p256dh) between 40 and 200),
  auth        text not null check (char_length(auth) between 10 and 100),
  created_at  timestamptz not null default now()
);
create index if not exists push_subscriptions_salon_idx on public.push_subscriptions (salon_id);
create index if not exists push_subscriptions_user_idx on public.push_subscriptions (user_id);
alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from public, anon, authenticated;
grant select, delete on public.push_subscriptions to service_role;

-- Oturumdaki kullanıcının bildirim alabileceği salon: gerçek sahip ya da aktif berber hesabı,
-- salon yayında ya da hazırlıkta. Yönetici destek erişimi (m32) bilerek dışarıda: yöneticinin
-- cihazına salonun randevu bildirimi gitmez.
create or replace function public._push_salonum(p_salon_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.salons s
    where s.id = p_salon_id and s.owner_id = (select auth.uid()) and (s.active or s.setup)
  ) or exists (
    select 1 from public.barbers b join public.salons s on s.id = b.salon_id
    where b.salon_id = p_salon_id and b.user_id = (select auth.uid()) and b.active and s.active
  );
$$;
revoke execute on function public._push_salonum(uuid) from public, anon, authenticated;

-- Abone ol (aynı cihaz yeniden abone olursa satır güncellenir). Kişi başına en çok 10 cihaz:
-- fazlası en eskiden silinir.
create or replace function public.push_subscribe(p_salon_id uuid, p_endpoint text, p_p256dh text, p_auth text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null or not public._push_salonum(p_salon_id) then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;
  if p_endpoint is null or p_endpoint !~ '^https://' or char_length(p_endpoint) > 1000
     or char_length(coalesce(p_p256dh, '')) not between 40 and 200
     or char_length(coalesce(p_auth, '')) not between 10 and 100 then
    raise exception 'INVALID_INPUT' using errcode = '22023';
  end if;
  insert into public.push_subscriptions (user_id, salon_id, endpoint, p256dh, auth)
    values (v_uid, p_salon_id, p_endpoint, p_p256dh, p_auth)
  on conflict (endpoint) do update
    set user_id = excluded.user_id, salon_id = excluded.salon_id,
        p256dh = excluded.p256dh, auth = excluded.auth, created_at = now();
  delete from public.push_subscriptions
   where id in (select id from public.push_subscriptions where user_id = v_uid
                order by created_at desc offset 10);
end;
$$;
revoke execute on function public.push_subscribe(uuid, text, text, text) from public, anon;
grant execute on function public.push_subscribe(uuid, text, text, text) to authenticated;

-- Aboneliği bırak: yalnız kendi aboneliği.
create or replace function public.push_unsubscribe(p_endpoint text)
returns void
language sql security definer set search_path = ''
as $$
  delete from public.push_subscriptions where endpoint = p_endpoint and user_id = (select auth.uid());
$$;
revoke execute on function public.push_unsubscribe(text) from public, anon;
grant execute on function public.push_unsubscribe(text) to authenticated;

-- Bu cihaz abone mi? (panel düğmesinin durumu)
create or replace function public.push_is_subscribed(p_endpoint text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.push_subscriptions
                 where endpoint = p_endpoint and user_id = (select auth.uid()));
$$;
revoke execute on function public.push_is_subscribed(text) from public, anon;
grant execute on function public.push_is_subscribed(text) to authenticated;

-- Sunucu: bir randevunun bildirim alıcıları ve içeriği (yalnız service role).
-- Sahip her zaman; berber yalnız randevu kendisininse ve hesabı aktifse. Müşteri bilgisi dönmez.
create or replace function public.push_recipients(p_appointment_id uuid)
returns table (endpoint text, p256dh text, auth text, starts_at timestamptz, timezone text,
               barber_name text, service_name text)
language sql stable security definer set search_path = ''
as $$
  select p.endpoint, p.p256dh, p.auth, a.starts_at, s.timezone, b.name,
         (select string_agg(aps.name, ', ' order by aps.name)
            from public.appointment_services aps where aps.appointment_id = a.id)
    from public.appointments a
    join public.salons s on s.id = a.salon_id
    join public.barbers b on b.id = a.barber_id
    join public.push_subscriptions p on p.salon_id = s.id
   where a.id = p_appointment_id
     and (p.user_id = s.owner_id or (b.active and p.user_id = b.user_id));
$$;
revoke execute on function public.push_recipients(uuid) from public, anon, authenticated;
grant execute on function public.push_recipients(uuid) to service_role;
