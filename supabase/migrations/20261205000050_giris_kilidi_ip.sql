-- Migration 50: giriş deneme sınırı e-posta + IP çiftine bağlanır (denetim D4).
--
-- Eski (m14): kilit yalnız e-postaya bağlıydı. Başkası 5 yanlış şifreyle gerçek sahibin hesabını
-- 15 dk kilitleyebiliyordu. Ayrıca kontrol (login_lock_seconds) ile kayıt (login_record) ayrı
-- çağrılardı; eşzamanlı istekler kontrolü birlikte geçip 5 sınırını aşabiliyordu.
--
-- Yeni:
--  * login_begin denemeyi giriş denenmeden ÖNCE sayar (satır kilitli upsert, atomik). Aynı
--    e-posta + IP çiftinden 15 dk içinde 5'ten fazla deneme: o çift 15 dk kilitli.
--  * Dağıtık deneme (çok IP) için e-posta başına gevşek sınır: 15 dk içinde 30'dan fazla
--    deneme, e-posta 15 dk kilitli. Bilinçli ödünleşim: hesap kilitleme hâlâ mümkün ama artık
--    30 ayrı Turnstile çözümü ister; kaba kuvvete karşı koruma korunur.
--  * login_finish: başarılıysa iki sayaç da sıfırlanır (çift satırı silinir, e-posta sayacı 1
--    düşer); 'void' (Turnstile/ağ hatası, şifre denenmedi) sayılmış denemeyi geri alır.
-- E-posta ve IP saklanmaz; anahtar SHA-256 özetidir (önek ayrı: eski m14 satırlarıyla çakışmaz).
-- Eski login_lock_seconds/login_record yeni kod yayınlanana kadar kalır; sonra kaldırılabilir.

create or replace function public._login_key(p_kind text, p_email text, p_ip text)
returns text
language sql immutable set search_path = ''
as $$
  select encode(sha256(convert_to(p_kind || '|' || lower(btrim(p_email)) || '|' || coalesce(btrim(p_ip), ''), 'UTF8')), 'hex');
$$;
revoke all on function public._login_key(text, text, text) from public, anon, authenticated;

-- Sayacı 1 artırır (pencere dolmuşsa sıfırdan başlar); sınır aşılırsa kilitler. Kalan kilit saniyesi.
create or replace function public._login_bump(p_key text, p_limit int)
returns int
language plpgsql set search_path = ''
as $$
declare
  l public.login_attempts;
begin
  insert into public.login_attempts as a (email_hash, failures, window_start)
  values (p_key, 1, now())
  on conflict (email_hash) do update
    set failures = case when a.locked_until > now() then a.failures
                        when a.window_start < now() - interval '15 minutes' then 1 else a.failures + 1 end,
        window_start = case when a.locked_until > now() then a.window_start
                            when a.window_start < now() - interval '15 minutes' then now() else a.window_start end
  returning * into l;
  if l.locked_until > now() then
    return ceil(extract(epoch from (l.locked_until - now())))::int;
  end if;
  if l.failures > p_limit then
    update public.login_attempts set locked_until = now() + interval '15 minutes', failures = 0, window_start = now()
     where email_hash = p_key;
    return 900;
  end if;
  return 0;
end;
$$;
revoke all on function public._login_bump(text, int) from public, anon, authenticated;

create or replace function public.login_begin(p_email text, p_ip text)
returns int
language plpgsql security definer set search_path = ''
as $$
declare
  v_cift int;
  v_eposta int;
begin
  delete from public.login_attempts
   where window_start < now() - interval '1 day'
     and (locked_until is null or locked_until < now());
  v_cift := public._login_bump(public._login_key('ip', p_email, p_ip), 5);
  -- Kilitli çiftten gelen istek şifre denemez; e-posta sayacını şişirmesin.
  if v_cift > 0 then return v_cift; end if;
  v_eposta := public._login_bump(public._login_key('e', p_email, null), 30);
  return greatest(v_cift, v_eposta);
end;
$$;

create or replace function public.login_finish(p_email text, p_ip text, p_result text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_cift text := public._login_key('ip', p_email, p_ip);
  v_eposta text := public._login_key('e', p_email, null);
begin
  if p_result = 'ok' then
    delete from public.login_attempts where email_hash = v_cift;
    update public.login_attempts set failures = greatest(failures - 1, 0)
     where email_hash = v_eposta and locked_until is null;
  elsif p_result = 'void' then
    update public.login_attempts set failures = greatest(failures - 1, 0)
     where email_hash in (v_cift, v_eposta) and locked_until is null;
  end if;
end;
$$;

revoke all on function public.login_begin(text, text) from public, anon, authenticated;
revoke all on function public.login_finish(text, text, text) from public, anon, authenticated;
grant execute on function public.login_begin(text, text) to service_role;
grant execute on function public.login_finish(text, text, text) to service_role;
