-- Migration 62 testi. Migration'dan AYRI çalıştırılır; rollback ile biter, gerçek bildirim gitmez.
-- Beklenen: TEST m62 TAMAM
begin;
do $t$
declare
  sahip uuid := gen_random_uuid(); ot uuid := gen_random_uuid();
  s uuid; b uuid; sv uuid; a uuid; d public.mobile_devices; bas timestamptz := date_trunc('minute', now()) + interval '3 hours';
  k text := repeat('6', 64);
  fark int := 12 - extract(hour from now() at time zone 'UTC')::int;
begin
  insert into auth.users (id, email) values (sahip, 'm62-s@berber.test');
  insert into auth.sessions (id, user_id) values (ot, sahip);
  insert into public.profiles (id, full_name) values (sahip, 'M62 S');
  insert into public.salons (slug, name, city, owner_id, active, timezone)
    values ('m62-a', 'M62 A', 'M62 Il', sahip, true, 'Etc/GMT' || case when fark > 0 then '-' || fark when fark < 0 then '+' || -fark else '' end) returning id into s;
  insert into public.barbers (salon_id, name) values (s, 'M62 B') returning id into b;
  insert into public.services (salon_id, name, duration_minutes, price) values (s, 'Kesim', 30, 300) returning id into sv;
  insert into public.appointments (salon_id, barber_id, service_id, starts_at, ends_at, source, customer_name)
    values (s, b, sv, bas, bas + interval '30 min', 'phone', 'M62') returning id into a;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', sahip, 'role', 'authenticated', 'session_id', ot)::text, true);
  perform public.mobil_cihaz_kaydet(s, k, repeat('a', 64), 'production', 'test', '{"canliOnce": 15}');
  perform public.mobil_canli_bildir(k, 'baslat', repeat('d', 64));

  -- 1) "Şimdi göster": süre 15 dk iken 3 saat önceden açılan sayacı sunucu kapatmaz
  perform public.mobil_canli_bildir(k, 'etkinlik', repeat('e', 64), jsonb_build_object('faz', 'bekliyor', 'id', a, 'bas', (extract(epoch from bas) * 1000)::bigint));
  select * into d from public.mobile_devices where device_key = k;
  if public._mobil_canli_durum(d) is not null then raise exception '1a: test kurgusu bozuk'; end if;
  if public._mobil_canli_eylem(d, null) is not null then raise exception '1b: sayaç kapatılıyor: %', public._mobil_canli_eylem(d, null); end if;

  -- 2) uygulama kapatınca durum silinir; vakti gelince aynı randevu için yeniden başlar
  perform public.mobil_canli_bildir(k, 'bitti', null);
  update public.mobile_devices set live_lead = 120 where device_key = k;
  update public.appointments set starts_at = now() + interval '1 hour', ends_at = now() + interval '90 min' where id = a;
  select * into d from public.mobile_devices where device_key = k;
  if d.live_state is not null or d.live_started_at is not null or d.live_token is not null then raise exception '2a: durum kaldı'; end if;
  if public._mobil_canli_eylem(d, public._mobil_canli_durum(d)) is distinct from 'start' then raise exception '2b: yeniden başlamıyor'; end if;

  -- 3) saati değişen, iptal olan ya da sayacı kapatılan randevunun etkinliği eskisi gibi biter
  perform public.mobil_canli_bildir(k, 'etkinlik', repeat('e', 64), jsonb_build_object('faz', 'bekliyor', 'id', a, 'bas', (extract(epoch from bas) * 1000)::bigint));
  select * into d from public.mobile_devices where device_key = k;
  if public._mobil_canli_eylem(d, null) is distinct from 'end' then raise exception '3a: saati değişen bitmiyor'; end if;
  perform public.mobil_canli_bildir(k, 'etkinlik', repeat('e', 64), (select jsonb_build_object('faz', 'bekliyor', 'id', id, 'bas', (extract(epoch from starts_at) * 1000)::bigint) from public.appointments where id = a));
  select * into d from public.mobile_devices where device_key = k;
  if public._mobil_canli_eylem(d, null) is not null then raise exception '3b: test kurgusu bozuk'; end if;
  d.live_on := false;
  if public._mobil_canli_eylem(d, null) is distinct from 'end' then raise exception '3c: kapalıyken bitmiyor'; end if;
  d.live_on := true;
  update public.appointments set status = 'cancelled' where id = a;
  if public._mobil_canli_eylem(d, null) is distinct from 'end' then raise exception '3d: iptal bitmiyor'; end if;
end
$t$;
select 'TEST m62 TAMAM' as sonuc;
rollback;
