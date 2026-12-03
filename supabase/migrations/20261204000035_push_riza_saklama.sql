-- Migration 35: panel bildirim aboneliğine rıza kaydı ve saklama süresi (KVKK denetimi, 2026-12-04).
-- Rıza: hangi metin sürümüne onay verildiği consent_version'da, ne zaman verildiği created_at'te
-- (yeniden abone olunca ikisi de yenilenir). Saklama: son rızadan 12 ay sonra abonelik silinir;
-- personel isterse panelden yeniden açar. Tablo m34'ten beri boş olabilir; dolu ise eski satırlar
-- rıza sürümü bilinmediği için silinir (yeniden açılması gerekir).

delete from public.push_subscriptions;
alter table public.push_subscriptions
  add column if not exists consent_version text not null
    check (char_length(consent_version) between 1 and 100);

drop function if exists public.push_subscribe(uuid, text, text, text);
create or replace function public.push_subscribe(
  p_salon_id uuid, p_endpoint text, p_p256dh text, p_auth text, p_consent_version text)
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
     or char_length(coalesce(p_auth, '')) not between 10 and 100
     or char_length(coalesce(p_consent_version, '')) not between 1 and 100 then
    raise exception 'INVALID_INPUT' using errcode = '22023';
  end if;
  insert into public.push_subscriptions (user_id, salon_id, endpoint, p256dh, auth, consent_version)
    values (v_uid, p_salon_id, p_endpoint, p_p256dh, p_auth, p_consent_version)
  on conflict (endpoint) do update
    set user_id = excluded.user_id, salon_id = excluded.salon_id, p256dh = excluded.p256dh,
        auth = excluded.auth, consent_version = excluded.consent_version, created_at = now();
  delete from public.push_subscriptions
   where id in (select id from public.push_subscriptions where user_id = v_uid
                order by created_at desc offset 10);
end;
$$;
revoke execute on function public.push_subscribe(uuid, text, text, text, text) from public, anon;
grant execute on function public.push_subscribe(uuid, text, text, text, text) to authenticated;

-- Saklama: son rızadan 12 ay geçen abonelikler silinir (her gün 03:27 UTC).
create or replace function public.push_cleanup()
returns integer
language sql security definer set search_path = ''
as $$
  with d as (delete from public.push_subscriptions where created_at < now() - interval '12 months' returning 1)
  select count(*)::int from d;
$$;
revoke execute on function public.push_cleanup() from public, anon, authenticated;
grant execute on function public.push_cleanup() to service_role;

select cron.schedule('bildirim-temizle', '27 3 * * *', $$select public.push_cleanup()$$);
