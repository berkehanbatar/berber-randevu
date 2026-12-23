-- Migration 62: canlı sayacın erken kapanması ve bir daha açılmaması (gerçek telefon denemesi, 2026-12-24).
-- 1) Uygulama sayacı kapatınca ('bitti') sunucudaki durum da silinir; yoksa sunucu "aynı randevu zaten
--    gösterildi" sayıp vakti gelince yeniden başlatmıyordu. Kişinin kaydırarak kapatması 'bitti' göndermez,
--    o durumda eskisi gibi ısrar edilmez.
-- 2) "Şimdi göster" ile süresinden önce açılan sayacı sunucu sonraki dakikada kapatmaz.
create or replace function public.mobil_canli_bildir(p_device_key text, p_tur text, p_token text, p_durum jsonb default null)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if p_tur not in ('baslat', 'etkinlik', 'bitti') or pg_column_size(p_durum) > 4000 then
    raise exception 'INVALID_INPUT' using errcode = 'P0001';
  end if;
  update public.mobile_devices d
     set start_token = case when p_tur = 'baslat' then p_token else d.start_token end,
         live_token = case p_tur when 'etkinlik' then p_token when 'bitti' then null else d.live_token end,
         live_state = case when p_tur = 'bitti' then null when p_tur = 'etkinlik' and p_durum is not null then p_durum else d.live_state end,
         live_started_at = case p_tur when 'bitti' then null when 'etkinlik' then coalesce(d.live_started_at, now()) else d.live_started_at end,
         updated_at = now()
   where d.device_key = p_device_key and d.user_id = (select auth.uid());
end;
$$;

create or replace function public._mobil_canli_eylem(d public.mobile_devices, p_durum jsonb)
returns text
language sql stable security definer set search_path = ''
as $$
  select case
    -- "Şimdi göster": süresi gelmeden açılan sayaç, randevusu değişmediği sürece kapatılmaz.
    when p_durum is null and d.live_on and d.live_token is not null and d.live_state ->> 'faz' = 'bekliyor' and exists (
      select 1 from public.appointments a
       where a.id::text = d.live_state ->> 'id' and a.status = 'confirmed' and a.starts_at > now()
         and (extract(epoch from a.starts_at) * 1000)::bigint::text = d.live_state ->> 'bas'
         and a.barber_id in (select public._mobil_kapsam(d.user_id, d.salon_id, d.barber_filter))
    ) and public._mobil_oturum_var(d.session_id) then null
    -- Anahtarı sonradan ulaşan etkinlik de kapatılır (başlatıldı, anahtar gelmeden randevu iptal oldu).
    when p_durum is null then case when d.live_token is not null then 'end' when d.live_state is not null then 'unut' end
    when d.live_state is null and d.live_token is null then case when d.start_token is not null then 'start' end
    -- iOS etkinliği 8 saatte kapatır; dolmadan bitir, sonraki dakikada yenisi başlasın.
    when d.live_token is not null and d.live_started_at < now() - interval '7 hours 45 minutes' then 'end'
    when p_durum = d.live_state then null
    when d.live_token is not null then 'update'
    -- Etkinliğin anahtarı yok (kullanıcı kapattı ya da anahtar ulaşmadı): aynı randevu için ısrar
    -- etme, sıradaki randevu için yenisini başlat.
    when d.start_token is not null and p_durum ->> 'faz' = 'bekliyor'
         and p_durum ->> 'id' is distinct from d.live_state ->> 'id'
         and d.live_started_at < now() - interval '5 minutes' then 'start' -- anahtar yolda olabilir
  end;
$$;

-- create or replace yetkileri korur; açıkça yinelenir.
revoke execute on function public.mobil_canli_bildir(text, text, text, jsonb) from public, anon, service_role;
grant execute on function public.mobil_canli_bildir(text, text, text, jsonb) to authenticated;
revoke execute on function public._mobil_canli_eylem(public.mobile_devices, jsonb) from public, anon, authenticated, service_role;
