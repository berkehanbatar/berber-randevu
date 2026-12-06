-- Migration 52: giriş deneme anahtarı gizli anahtarlı özet (KVKK denetimi, 2026-12-06).
--
-- m50'de anahtar tuzsuz SHA-256'ydı. IPv4 uzayı küçük: e-postayı bilen biri olası IP'leri
-- deneyerek özeti çözebilirdi. Artık Vault anahtarıyla HMAC-SHA256 (_phone_hash ile aynı anahtar,
-- 'login|' önekiyle ayrı alan). Anahtar olmadan özet eşleştirilemez.
-- Yan etki: geçişte açık sayaçlar ve kilitler sıfırlanır (eski özetler artık eşleşmez); eski
-- satırlar en geç 1 gün sonra silinir.
-- Temizlik: önceden yalnız login_begin çağrılınca yapılıyordu; giriş hiç denenmezse satırlar
-- kalıyordu. Artık her gece de silinir (cron giris-temizle).
create or replace function public._login_key(p_kind text, p_email text, p_ip text)
returns text
language plpgsql stable security definer set search_path = ''
as $$
begin
  return encode(public._phone_hash('login|' || p_kind || '|' || lower(btrim(p_email)) || '|' || coalesce(btrim(p_ip), '')), 'hex');
end;
$$;
revoke all on function public._login_key(text, text, text) from public, anon, authenticated;

select cron.unschedule('giris-temizle')
  where exists (select 1 from cron.job where jobname = 'giris-temizle');
select cron.schedule('giris-temizle', '57 3 * * *',
  $$delete from public.login_attempts where window_start < now() - interval '1 day' and (locked_until is null or locked_until < now())$$);
