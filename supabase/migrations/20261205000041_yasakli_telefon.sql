-- Migration 41: kural ihlali yapan müşterinin telefon numarası yasaklanır (Berke, 2026-12-05).
--
-- Yasaklı numarayla internetten yeni randevu alınamaz (PHONE_BLOCKED). Salonun telefonla aldığı
-- randevular (source <> 'online') etkilenmez; mevcut randevular da dokunulmadan kalır.
-- Veri en aza indirilir: numaranın kendisi tutulmaz, yalnız normalize edilmiş numaranın HMAC-SHA256 özeti ve
-- listede ayırt etmek için son 2 hanesi. Düz SHA-256 olsaydı TR numara uzayı küçük olduğu için tablo sızınca
-- numaralar kaba kuvvetle bulunurdu; HMAC anahtarı Vault'ta (telefon_ozet_anahtari). Özet yine de kişisel
-- veridir (takma ad), aydınlatma metni öyle anlatır. Anahtar değişirse mevcut yasaklar eşleşmez.
-- Gerekçe serbest metin; kişi adı/özel nitelikli veri yazılmaz (ekran uyarır), 7+ ardışık rakam reddedilir.
-- Saklama: yasak 2 yıl sürer; süresi dolan kayıt her gece silinir (cron 'yasak-temizle').
-- Yalnız platform yöneticisi (is_admin) ekler, listeler, kaldırır. Tabloya doğrudan erişim yok.

create table public.blocked_phones (
  id          uuid primary key default gen_random_uuid(),
  phone_hash  bytea not null unique,
  last2       text not null check (last2 ~ '^[0-9]{2}$'),
  reason      text not null check (char_length(reason) between 10 and 300),
  created_at  timestamptz not null default now(),
  created_by  uuid references auth.users (id) on delete set null,
  expires_at  timestamptz not null default now() + interval '2 years'
);
alter table public.blocked_phones enable row level security;
revoke all on public.blocked_phones from public, anon, authenticated;

select vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'telefon_ozet_anahtari',
  'Yasakli telefon HMAC anahtari (migration 41); degisirse mevcut yasaklar eslesmez')
 where not exists (select 1 from vault.secrets where name = 'telefon_ozet_anahtari');

-- Telefon _normalize_tr_phone ile normalize edilmiş biçimde gelir (appointments.customer_phone de öyle).
create function public._phone_hash(p_phone text)
returns bytea
language sql stable security definer set search_path = ''
as $$
  select extensions.hmac(p_phone, d.decrypted_secret, 'sha256')
  from vault.decrypted_secrets d where d.name = 'telefon_ozet_anahtari'
$$;
revoke all on function public._phone_hash(text) from public, anon, authenticated;

create function public._appointments_block_check()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if exists (select 1 from public.blocked_phones b
             where b.phone_hash = public._phone_hash(new.customer_phone) and b.expires_at > now()) then
    raise exception 'PHONE_BLOCKED' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke all on function public._appointments_block_check() from public, anon, authenticated;

create trigger appointments_block_check
  before insert on public.appointments
  for each row when (new.source = 'online')
  execute function public._appointments_block_check();

create function public.admin_block_phone(p_phone text, p_reason text)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_phone  text := public._normalize_tr_phone(p_phone);
  v_reason text := btrim(p_reason);
begin
  if not public.is_admin() then raise exception 'NOT_ADMIN' using errcode = '42501'; end if;
  if v_phone is null then raise exception 'INVALID_PHONE' using errcode = 'P0001'; end if;
  -- 7+ ardışık rakam: gerekçeye telefon numarası yazılmasın.
  if v_reason is null or char_length(v_reason) not between 10 and 300 or v_reason ~ '[0-9]{7,}' then
    raise exception 'INVALID_INPUT' using errcode = 'P0001';
  end if;
  -- Yeniden yasaklamada süre baştan başlar.
  insert into public.blocked_phones (phone_hash, last2, reason, created_by)
  values (public._phone_hash(v_phone), right(v_phone, 2), v_reason, (select auth.uid()))
  on conflict (phone_hash) do update
    set reason = excluded.reason, created_by = excluded.created_by,
        created_at = now(), expires_at = now() + interval '2 years';
end;
$$;

create function public.admin_unblock_phone(p_id uuid)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'NOT_ADMIN' using errcode = '42501'; end if;
  delete from public.blocked_phones where id = p_id;
end;
$$;

create function public.admin_blocked_phones()
returns table (id uuid, last2 text, reason text, created_at timestamptz, expires_at timestamptz)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'NOT_ADMIN' using errcode = '42501'; end if;
  return query
    select b.id, b.last2, b.reason, b.created_at, b.expires_at
    from public.blocked_phones b where b.expires_at > now()
    order by b.created_at desc;
end;
$$;

revoke all on function public.admin_block_phone(text, text) from public, anon;
revoke all on function public.admin_unblock_phone(uuid) from public, anon;
revoke all on function public.admin_blocked_phones() from public, anon;
grant execute on function public.admin_block_phone(text, text) to authenticated;
grant execute on function public.admin_unblock_phone(uuid) to authenticated;
grant execute on function public.admin_blocked_phones() to authenticated;

select cron.schedule('yasak-temizle', '47 3 * * *', $$delete from public.blocked_phones where expires_at <= now()$$);
