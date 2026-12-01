-- Migration 22: aylık sıralama (salon_monthly_rank, snapshot_monthly_ranking, monthly_podium,
-- salon_cards puan alanları, pg_cron). Tamamını SQL Editor'da tek seferde çalıştır (postgres).
-- Sentetik veri: 15 geçici test salonu (il "M22 Il ..."), her birine bir berber ve bir hizmet;
-- randevu ve puanlar Mart 2021'e (İstanbul, UTC+3) yazılır. Bu ay ve önceki 5 ay gerçek veriden boştur
-- (platform 2026'da açıldı), böylece m (genel ortalama) yalnız test verisinden gelir.
-- Sonuç hata mesajındadır: beklenen "TEST 0 KALDI | hepsi gecti". Sondaki raise exception her şeyi
-- (test salonları, randevular, puanlar, anlık görüntü satırları, geçen ayın görüntüsüne yapılan
-- geçici değişiklik) geri alır.
--
-- Zamanlayıcıları ayrıca elle görmek için (bu dosyanın DO bloğu da aynı koşulları sınar):
--   select jobname, schedule, command, active from cron.job
--    where jobname in ('randevu-anonimlestir', 'aylik-siralama', 'puan-istatistik');
--   select j.jobname, d.status, d.start_time, d.return_message
--     from cron.job_run_details d join cron.job j on j.jobid = d.jobid
--    where j.jobname = 'randevu-anonimlestir' order by d.start_time desc limit 5;

-- Koşul tutmazsa rapora " KALDI <ad>;" ekler.
create or replace function pg_temp.k(p_ad text, p_ok boolean, p_ek text default null)
returns text language sql as $f$
  select case when coalesce(p_ok, false) then ''
              else ' KALDI ' || p_ad || coalesce('=' || p_ek, '') || ';' end;
$f$;

-- Benzersiz geçerli telefon: +9053 + 2 hane salon + 6 hane sıra
create or replace function pg_temp.tel(p_s int, p_i int)
returns text language sql as $f$
  select '+9053' || lpad(p_s::text, 2, '0') || lpad(p_i::text, 6, '0');
$f$;

-- Mart 2021, İstanbul 09:00 + gün + k * 30 dk
create or replace function pg_temp.an(p_gun int, p_k int)
returns timestamptz language sql as $f$
  select timestamptz '2021-03-01 09:00:00+03' + make_interval(days => p_gun) + p_k * interval '30 min';
$f$;

create or replace function pg_temp.salon(p_ad text, p_il text, p_tel text default null)
returns uuid language plpgsql as $f$
declare v uuid;
begin
  insert into public.salons (slug, name, city, phone)
  values ('m22-test-' || lower(p_ad), 'M22 ' || p_ad, p_il, p_tel)
  returning id into v;
  insert into public.barbers (salon_id, name) values (v, 'M22 Berber');
  insert into public.services (salon_id, name, duration_minutes, price) values (v, 'M22 Kesim', 30, 100);
  return v;
end $f$;

-- "Geldi" işaretli online randevu + puan. p_sayilir: bu puanın sıralamada sayılması BEKLENİYOR mu
-- (beklenen küme m22_bek tablosuna yazılır; fonksiyonun süzgeçlerinden bağımsız, test yazarının bilgisi).
create or replace function pg_temp.puanli(p_salon uuid, p_bas timestamptz, p_tel text, p_yildiz int,
  p_puan_at timestamptz default null, p_onceden interval default '1 day', p_sayilir boolean default true)
returns uuid language plpgsql as $f$
declare v_b uuid; v_s uuid; v_id uuid; v_p timestamptz;
begin
  select b.id into v_b from public.barbers b where b.salon_id = p_salon limit 1;
  select s.id into v_s from public.services s where s.salon_id = p_salon limit 1;
  insert into public.appointments (salon_id, barber_id, service_id, starts_at, ends_at, source,
         customer_name, customer_phone, status, attendance_marked_at, created_at)
  values (p_salon, v_b, v_s, p_bas, p_bas + interval '30 min', 'online', 'M22 Test', p_tel,
          'completed', p_bas + interval '35 min', p_bas - p_onceden)
  returning id into v_id;
  v_p := coalesce(p_puan_at, p_bas + interval '90 min');
  insert into public.appointment_ratings (appointment_id, salon_id, stars, created_at, updated_at)
  values (v_id, p_salon, p_yildiz, v_p, v_p);
  if p_sayilir then
    insert into m22_bek (salon_id, stars, puan_at) values (p_salon, p_yildiz, v_p);
  end if;
  return v_id;
end $f$;

-- Puansız randevu: confirmed (işaretsiz), no_show (işaretli) ya da cancelled
create or replace function pg_temp.bos(p_salon uuid, p_bas timestamptz, p_tel text,
  p_durum text default 'confirmed')
returns void language plpgsql as $f$
declare v_b uuid; v_s uuid;
begin
  select b.id into v_b from public.barbers b where b.salon_id = p_salon limit 1;
  select s.id into v_s from public.services s where s.salon_id = p_salon limit 1;
  insert into public.appointments (salon_id, barber_id, service_id, starts_at, ends_at, source,
         customer_name, customer_phone, status, attendance_marked_at, created_at,
         cancelled_at, cancelled_by)
  values (p_salon, v_b, v_s, p_bas, p_bas + interval '30 min', 'online', 'M22 Test', p_tel,
          p_durum::public.appointment_status,
          case when p_durum = 'no_show' then p_bas + interval '35 min' end,
          p_bas - interval '1 day',
          case when p_durum = 'cancelled' then p_bas - interval '2 hours' end,
          case when p_durum = 'cancelled' then 'customer' end);
end $f$;

-- SQL'i verilen rolle çalıştırır: ilk sütunu metin olarak ya da "HATA:<sqlstate>" döndürür.
create or replace function pg_temp.rolle(p_rol text, p_sql text)
returns text language plpgsql as $f$
declare v text;
begin
  execute format('set local role %I', p_rol);
  begin
    execute p_sql into v;
  exception when others then
    v := 'HATA:' || sqlstate;
  end;
  execute 'reset role';
  return v;
end $f$;

do $$
declare
  v_ay    date := date '2021-03-01';
  v_gecen date := (date_trunc('month', now() at time zone 'Europe/Istanbul') - interval '1 month')::date;
  v_bu    date := date_trunc('month', now() at time zone 'Europe/Istanbul')::date;
  sA uuid; sB uuid; sC uuid; sD uuid; sF uuid; sG uuid; sH uuid; sJ uuid; sK uuid; sL uuid; sM uuid;
  sP1 uuid; sP2 uuid; sQ uuid; sR uuid;
  v_ilk_lm uuid; v_son_lm uuid;
  v_yakin timestamptz := date_trunc('hour', now()) - interval '20 days';
  i int;
  v_say int; v_say2 int;
  v_once jsonb; v_sonra jsonb;
  v_m numeric;
  v_r record;
  v_s1 text;
  v_rapor text := '';
  v_kaldi int;
begin
  create temp table if not exists m22_bek (salon_id uuid, stars int, puan_at timestamptz) on commit drop;
  truncate m22_bek;

  -- ------------------------------------------------------------ test salonları
  sA  := pg_temp.salon('A',  'M22 Il Bir');
  sB  := pg_temp.salon('B',  'M22 Il Bir');
  sC  := pg_temp.salon('C',  'M22 Il Bir');
  sD  := pg_temp.salon('D',  'M22 Il Iki');
  sF  := pg_temp.salon('F',  'M22 Il Iki', '0530 500 00 01');   -- normalize: +905305000001 = tel(5,1)
  sG  := pg_temp.salon('G',  'M22 Il Iki');
  sH  := pg_temp.salon('H',  'M22 Il Iki');
  sJ  := pg_temp.salon('J',  'M22 Il Uc');
  sK  := pg_temp.salon('K',  'M22 Il Uc');
  sL  := pg_temp.salon('L',  'M22 Il Uc');
  sM  := pg_temp.salon('M',  'M22 Il Uc');
  sP1 := pg_temp.salon('P1', 'M22 Il Bir');
  sP2 := pg_temp.salon('P2', 'M22 Il Bir');
  sQ  := pg_temp.salon('Q',  'M22 Il Dort');
  sR  := pg_temp.salon('R',  'M22 Il Dort');
  v_ilk_lm := least(sL, sM);
  v_son_lm := greatest(sL, sM);

  -- A: 5 tekil x 5 yıldız (eşik tam 5 girer). İşaret oranı tam %50: 5 completed + 5 confirmed;
  -- 1 iptal sayılmaz (sayılsaydı 5/11 < %50 olurdu).
  for i in 0..4 loop perform pg_temp.puanli(sA, pg_temp.an(2, i), pg_temp.tel(1, i), 5); end loop;
  for i in 5..9 loop perform pg_temp.bos(sA, pg_temp.an(2, i), pg_temp.tel(1, i)); end loop;
  perform pg_temp.bos(sA, pg_temp.an(2, 10), pg_temp.tel(1, 10), 'cancelled');
  -- Ayın son 7 günü (bitişi 25 Mart 00:00 İstanbul ve sonrası) oran hesabına girmez: bu 3
  -- işaretsiz randevu A'nın %50'sini düşürmemeli (sınırın öbür yanı G'de sınanır).
  perform pg_temp.bos(sA, timestamptz '2021-03-25 10:00:00+03', pg_temp.tel(1, 11));
  perform pg_temp.bos(sA, timestamptz '2021-03-28 10:00:00+03', pg_temp.tel(1, 12));
  perform pg_temp.bos(sA, timestamptz '2021-03-31 22:00:00+03', pg_temp.tel(1, 13));

  -- B: 20 tekil, 16 x 5 + 4 x 4 = ort 4.8 (Bayes'te A'nın 5.0'ını geçer). İlk 10 randevunun
  -- "geldi" işareti aynı dakikada: şüpheli (uygunluğu etkilemez).
  for i in 0..19 loop
    perform pg_temp.puanli(sB, pg_temp.an(3, i), pg_temp.tel(2, i), case when i < 16 then 5 else 4 end);
  end loop;
  update public.appointments set attendance_marked_at = timestamptz '2021-03-20 18:00:30+03'
   where salon_id = sB and starts_at < pg_temp.an(3, 10);

  -- C: 4 tekil telefon, ama 6 puan (tel(3,0) üç kez: 1, 2, sonra 4). Yalnız son puan (4) sayılır;
  -- 4 tekil eşiği geçemez.
  perform pg_temp.puanli(sC, pg_temp.an(4, 0), pg_temp.tel(3, 0), 1, p_sayilir => false);
  perform pg_temp.puanli(sC, pg_temp.an(4, 1), pg_temp.tel(3, 0), 2, p_sayilir => false);
  perform pg_temp.puanli(sC, pg_temp.an(4, 2), pg_temp.tel(3, 0), 4);
  for i in 1..3 loop perform pg_temp.puanli(sC, pg_temp.an(4, 2 + i), pg_temp.tel(3, i), 4); end loop;

  -- D: 5 tekil x 3. İşaret oranı: 5 completed + 1 no_show + 6 confirmed = 6/12 = %50 (no_show
  -- işaretli sayılır; sayılmasaydı 5/11 olurdu).
  for i in 0..4 loop perform pg_temp.puanli(sD, pg_temp.an(5, i), pg_temp.tel(4, i), 3); end loop;
  perform pg_temp.bos(sD, pg_temp.an(5, 5), pg_temp.tel(4, 5), 'no_show');
  for i in 6..11 loop perform pg_temp.bos(sD, pg_temp.an(5, i), pg_temp.tel(4, i)); end loop;

  -- F: 5 farklı telefon, biri salonun kendi telefonu (farklı biçimde kayıtlı) -> 4 tekil
  perform pg_temp.puanli(sF, pg_temp.an(6, 0), pg_temp.tel(5, 1), 5, p_sayilir => false);
  for i in 2..5 loop perform pg_temp.puanli(sF, pg_temp.an(6, i), pg_temp.tel(5, i), 4); end loop;

  -- G: 4 normal + 1 tam 1 saat önceden alınmış (sayılır) + 1 59 dk önceden (sayılmaz) -> 5 tekil x 4
  for i in 0..3 loop perform pg_temp.puanli(sG, pg_temp.an(7, i), pg_temp.tel(6, i), 4); end loop;
  perform pg_temp.puanli(sG, pg_temp.an(7, 4), pg_temp.tel(6, 4), 4, p_onceden => interval '1 hour');
  perform pg_temp.puanli(sG, pg_temp.an(7, 5), pg_temp.tel(6, 5), 5,
                         p_onceden => interval '59 minutes', p_sayilir => false);
  -- Oran sınırı: 24 Mart 23:00–23:30 biten işaretsiz randevu (25 Mart 00:00'dan önce) hesaba girer -> 6/7
  perform pg_temp.bos(sG, timestamptz '2021-03-24 23:00:00+03', pg_temp.tel(6, 6));

  -- H: 5 tekil x 5 ama işaret oranı 5/11 < %50 -> uygun değil
  for i in 0..4 loop perform pg_temp.puanli(sH, pg_temp.an(8, i), pg_temp.tel(7, i), 5); end loop;
  for i in 5..10 loop perform pg_temp.bos(sH, pg_temp.an(8, i), pg_temp.tel(7, i)); end loop;

  -- J, K, L, M: aynı Bayes/n/ortalama (5 x 4); J'nin ilk puanı K'den erken; L ve M tamamen eşit
  -- (aynı saatler) -> salon_id sırası. G de aynı değerde ve ilk puanı hepsinden erken.
  for i in 0..4 loop
    perform pg_temp.puanli(sJ, pg_temp.an(9, i),  pg_temp.tel(8, i), 4);
    perform pg_temp.puanli(sK, pg_temp.an(10, i), pg_temp.tel(9, i), 4);
    perform pg_temp.puanli(sL, pg_temp.an(11, i), pg_temp.tel(10, i), 4);
    perform pg_temp.puanli(sM, pg_temp.an(11, i), pg_temp.tel(11, i), 4);
  end loop;

  -- P1: 4 normal + 1 puan 1 Nisan 00:30 İstanbul (= 31 Mart 21:30 UTC) -> Nisan'a düşer, 4 tekil.
  for i in 0..3 loop perform pg_temp.puanli(sP1, pg_temp.an(12, i), pg_temp.tel(12, i), 3); end loop;
  perform pg_temp.puanli(sP1, pg_temp.an(12, 4), pg_temp.tel(12, 4), 3,
                         p_puan_at => timestamptz '2021-04-01 00:30:00+03', p_sayilir => false);
  -- P2: 4 normal + 1 Mart 00:30 İstanbul (= 28 Şubat 21:30 UTC) + 31 Mart 23:30 İstanbul
  -- (= 31 Mart 20:30 UTC) -> ikisi de Mart'a dahil, 6 tekil. (UTC ay sınırıyla 5 olurdu.)
  for i in 0..3 loop perform pg_temp.puanli(sP2, pg_temp.an(13, i), pg_temp.tel(13, i), 3); end loop;
  perform pg_temp.puanli(sP2, timestamptz '2021-02-27 10:00:00+03', pg_temp.tel(13, 4), 3,
                         p_puan_at => timestamptz '2021-03-01 00:30:00+03');
  perform pg_temp.puanli(sP2, pg_temp.an(13, 5), pg_temp.tel(13, 5), 3,
                         p_puan_at => timestamptz '2021-03-31 23:30:00+03');

  -- ------------------------------------------------------------ 1) ay sınırı ve bitmemiş ay
  v_rapor := v_rapor || pg_temp.k('ay siniri: 1 Mart 00:30 Ist = 28 Subat 21:30 UTC',
    timestamptz '2021-03-01 00:30:00+03' = timestamptz '2021-02-28 21:30:00+00');
  begin
    perform public.snapshot_monthly_ranking(v_bu);
    v_rapor := v_rapor || pg_temp.k('bu ay MONTH_NOT_FINISHED', false);
  exception when others then
    v_rapor := v_rapor || pg_temp.k('bu ay MONTH_NOT_FINISHED', sqlerrm = 'MONTH_NOT_FINISHED', sqlerrm);
  end;

  -- ------------------------------------------------------------ 2) anlık görüntü
  v_say := public.snapshot_monthly_ranking(date '2021-03-17');   -- ayın herhangi bir günü -> 1 Mart
  v_rapor := v_rapor || pg_temp.k('13 test salonu satiri (Q, R Mart''ta yok)', v_say = 13, v_say::text);
  v_rapor := v_rapor || pg_temp.k('satirlar ayin 1''ine yazildi',
    (select count(*) from public.salon_monthly_rank where ay = v_ay) = 13);

  -- n_tekil: tekilleştirme, salon telefonu, son dakika, ay sınırı
  select string_agg(s.name || '=' || t.n_tekil, ',' order by s.name) into v_s1
  from public.salon_monthly_rank t join public.salons s on s.id = t.salon_id where t.ay = v_ay;
  v_rapor := v_rapor || pg_temp.k('n_tekil hepsi',
    v_s1 = 'M22 A=5,M22 B=20,M22 C=4,M22 D=5,M22 F=4,M22 G=5,M22 H=5,M22 J=5,M22 K=5,M22 L=5,M22 M=5,M22 P1=4,M22 P2=6',
    v_s1);
  select t.* into v_r from public.salon_monthly_rank t where t.ay = v_ay and t.salon_id = sC;
  v_rapor := v_rapor || pg_temp.k('ayni telefon 3 puan = 1 tekil, son puan sayilir',
    v_r.n_tekil = 4 and v_r.ortalama = 4.000 and not v_r.uygun and v_r.sira_genel is null, v_r.ortalama::text);
  select t.* into v_r from public.salon_monthly_rank t where t.ay = v_ay and t.salon_id = sF;
  v_rapor := v_rapor || pg_temp.k('salon telefonu suzulur (4 tekil, giremez)',
    v_r.n_tekil = 4 and v_r.ortalama = 4.000 and not v_r.uygun);
  select t.* into v_r from public.salon_monthly_rank t where t.ay = v_ay and t.salon_id = sG;
  v_rapor := v_rapor || pg_temp.k('59 dk once alinan sayilmaz, tam 1 saat sayilir',
    v_r.n_tekil = 5 and v_r.ortalama = 4.000 and v_r.uygun);
  v_rapor := v_rapor || pg_temp.k('son 7 gun sinirindan once biten isaretsiz randevu orana girer (6/7)',
    v_r.isaret_orani = 0.857, v_r.isaret_orani::text);
  select t.* into v_r from public.salon_monthly_rank t where t.ay = v_ay and t.salon_id = sP1;
  v_rapor := v_rapor || pg_temp.k('1 Nisan 00:30 Ist Nisan''a duser (4 tekil, giremez)',
    v_r.n_tekil = 4 and not v_r.uygun);
  select t.* into v_r from public.salon_monthly_rank t where t.ay = v_ay and t.salon_id = sP2;
  v_rapor := v_rapor || pg_temp.k('1 Mart 00:30 ve 31 Mart 23:30 Ist Mart''a dahil',
    v_r.n_tekil = 6 and v_r.uygun);

  -- Eşik ve işaret oranı
  select t.* into v_r from public.salon_monthly_rank t where t.ay = v_ay and t.salon_id = sA;
  v_rapor := v_rapor || pg_temp.k('5 tekil girer; oran tam %50 uygun; iptal sayilmaz',
    v_r.uygun and v_r.n_tekil = 5 and v_r.isaret_orani = 0.500, v_r.isaret_orani::text);
  v_rapor := v_rapor || pg_temp.k('son 7 gundeki isaretsiz randevu orani dusurmez (A hala 5/10)',
    v_r.isaret_orani = 0.500 and v_r.sira_genel = 2);
  select t.* into v_r from public.salon_monthly_rank t where t.ay = v_ay and t.salon_id = sD;
  v_rapor := v_rapor || pg_temp.k('no_show isaretli sayilir (6/12)',
    v_r.uygun and v_r.isaret_orani = 0.500, v_r.isaret_orani::text);
  select t.* into v_r from public.salon_monthly_rank t where t.ay = v_ay and t.salon_id = sH;
  v_rapor := v_rapor || pg_temp.k('isaret orani %50 alti giremez',
    not v_r.uygun and v_r.n_tekil = 5 and v_r.isaret_orani = 0.455
    and v_r.sira_genel is null and v_r.sira_il is null, v_r.isaret_orani::text);

  -- Bayes: beklenen m ve toplamlar test verisinden (m22_bek) bağımsız hesaplanır
  select avg(b.stars) into v_m from m22_bek b;
  v_rapor := v_rapor || pg_temp.k('beklenen m 323/78', abs(v_m - 323::numeric / 78) < 0.000000001, v_m::text);
  select string_agg(s.name, ',') into v_s1
  from public.salon_monthly_rank t
  join public.salons s on s.id = t.salon_id
  left join (select b.salon_id, count(*) as n, sum(b.stars) as top from m22_bek b group by b.salon_id) e
    on e.salon_id = t.salon_id
  where t.ay = v_ay
    and (e.salon_id is null
         or t.n_tekil <> e.n
         or abs(t.bayes - (10 * v_m + e.top) / (10 + e.n)) > 0.00005);
  v_rapor := v_rapor || pg_temp.k('bayes = (10m + toplam)/(10 + n)', v_s1 is null, v_s1);

  select t.* into v_r from public.salon_monthly_rank t where t.ay = v_ay and t.salon_id = sB;
  v_rapor := v_rapor || pg_temp.k('20 puan 4.8, 5 puan 5.0''i gecer (Bayes)',
    v_r.sira_genel = 1 and v_r.ortalama = 4.800
    and (select t.sira_genel from public.salon_monthly_rank t where t.ay = v_ay and t.salon_id = sA) = 2);

  -- Sıralar ve deterministik eşitlik bozma
  select string_agg(s.name, ',' order by t.sira_genel) into v_s1
  from public.salon_monthly_rank t join public.salons s on s.id = t.salon_id
  where t.ay = v_ay and t.uygun;
  v_rapor := v_rapor || pg_temp.k('genel sira',
    v_s1 = 'M22 B,M22 A,M22 G,M22 J,M22 K,'
           || (select string_agg(s.name, ',' order by s.id) from public.salons s where s.id in (sL, sM))
           || ',M22 D,M22 P2', v_s1);
  select string_agg(s.name || ':' || t.sira_il, ',' order by t.city, t.sira_il) into v_s1
  from public.salon_monthly_rank t join public.salons s on s.id = t.salon_id
  where t.ay = v_ay and t.uygun;
  v_rapor := v_rapor || pg_temp.k('il sirasi',
    v_s1 = 'M22 B:1,M22 A:2,M22 P2:3,M22 G:1,M22 D:2,M22 J:1,M22 K:2,'
           || (select name from public.salons where id = v_ilk_lm) || ':3,'
           || (select name from public.salons where id = v_son_lm) || ':4', v_s1);
  v_rapor := v_rapor || pg_temp.k('esitlikte ilk puani erken olan once (J > K)',
    (select t.sira_genel from public.salon_monthly_rank t where t.ay = v_ay and t.salon_id = sJ)
    < (select t.sira_genel from public.salon_monthly_rank t where t.ay = v_ay and t.salon_id = sK));
  v_rapor := v_rapor || pg_temp.k('tam esitlikte salon_id sirasi (L/M)',
    (select t.sira_genel from public.salon_monthly_rank t where t.ay = v_ay and t.salon_id = v_ilk_lm) = 6
    and (select t.sira_genel from public.salon_monthly_rank t where t.ay = v_ay and t.salon_id = v_son_lm) = 7);

  -- Şüpheli işaret yığılması (yalnız bayrak)
  select string_agg(s.name, ',' order by s.name) into v_s1
  from public.salon_monthly_rank t join public.salons s on s.id = t.salon_id
  where t.ay = v_ay and t.supheli;
  v_rapor := v_rapor || pg_temp.k('ayni dakikada 10 geldi: yalniz B supheli, siralamada kalir',
    v_s1 = 'M22 B'
    and (select t.uygun from public.salon_monthly_rank t where t.ay = v_ay and t.salon_id = sB), v_s1);

  -- ------------------------------------------------------------ 3) idempotent ikinci çalıştırma
  select jsonb_agg(to_jsonb(t) - 'olusturma' order by t.salon_id) into v_once
  from public.salon_monthly_rank t where t.ay = v_ay;
  -- artık uymayan bir satır (Q'nun Mart'ta verisi yok) ikinci çalıştırmada silinmeli
  insert into public.salon_monthly_rank (ay, salon_id, city, n_tekil, ortalama, bayes, uygun)
  values (v_ay, sQ, 'M22 Il Dort', 0, null, 4.0, false);
  v_say2 := public.snapshot_monthly_ranking(v_ay);
  select jsonb_agg(to_jsonb(t) - 'olusturma' order by t.salon_id) into v_sonra
  from public.salon_monthly_rank t where t.ay = v_ay;
  v_rapor := v_rapor || pg_temp.k('ikinci calistirma ayni satirlar', v_once = v_sonra and v_say2 = v_say);
  v_rapor := v_rapor || pg_temp.k('artik uymayan satir silinir',
    not exists (select 1 from public.salon_monthly_rank t where t.ay = v_ay and t.salon_id = sQ));

  -- ------------------------------------------------------------ 3b) cron sarmalayıcı koruması
  -- (p_simdi ile zaman taklit edilir; geçen ay = Mart 2021)
  v_say2 := public.cron_monthly_ranking(timestamptz '2021-04-02 12:00:00+03');
  v_rapor := v_rapor || pg_temp.k('cron: gorunum varken tekrar hesaplamaz', v_say2 = -1, v_say2::text);
  delete from public.salon_monthly_rank where ay = v_ay;
  v_say2 := public.cron_monthly_ranking(timestamptz '2021-04-04 12:00:00+03');
  v_rapor := v_rapor || pg_temp.k('cron: Istanbul gunu 4 calismaz', v_say2 = -1
    and not exists (select 1 from public.salon_monthly_rank where ay = v_ay), v_say2::text);
  v_say2 := public.cron_monthly_ranking(timestamptz '2021-03-31 21:10:00+00');   -- 1 Nisan 00:10 Ist
  v_rapor := v_rapor || pg_temp.k('cron: 1 Nisan 00:10 Ist gorunumu yazar', v_say2 = v_say, v_say2::text);
  v_say2 := public.cron_monthly_ranking(timestamptz '2021-04-01 01:10:00+03');
  v_rapor := v_rapor || pg_temp.k('cron: ikinci saatlik calistirma tekrarlamaz', v_say2 = -1, v_say2::text);
  select jsonb_agg(to_jsonb(t) - 'olusturma' order by t.salon_id) into v_sonra
  from public.salon_monthly_rank t where t.ay = v_ay;
  v_rapor := v_rapor || pg_temp.k('cron ile yazilan gorunum ayni', v_once = v_sonra);
  v_rapor := v_rapor || pg_temp.k('cron sarmalayici hicbir role acik degil',
    not has_function_privilege('anon', 'public.cron_monthly_ranking(timestamptz)', 'execute')
    and not has_function_privilege('authenticated', 'public.cron_monthly_ranking(timestamptz)', 'execute')
    and not has_function_privilege('service_role', 'public.cron_monthly_ranking(timestamptz)', 'execute'));

  -- ------------------------------------------------------------ 4) monthly_podium (anon)
  -- Mart 2021 görüntüsü geçen aya taşınır (geçen ayın gerçek satırları geçici silinir; sonda geri alınır).
  delete from public.salon_monthly_rank where ay = v_gecen;
  update public.salon_monthly_rank set ay = v_gecen where ay = v_ay;
  v_s1 := pg_temp.rolle('anon',
    'select string_agg(name || '':'' || sira, '','' order by sira) from public.monthly_podium()');
  v_rapor := v_rapor || pg_temp.k('anon podyum tum iller = genel ilk 3', v_s1 = 'M22 B:1,M22 A:2,M22 G:3', v_s1);
  v_s1 := pg_temp.rolle('anon',
    'select string_agg(name || '':'' || sira || '':'' || ortalama || '':'' || n, '','' order by sira)
       from public.monthly_podium(''M22 Il Iki'')');
  v_rapor := v_rapor || pg_temp.k('anon podyum il (3''ten az uygun), ortalama 1 ondalik',
    v_s1 = 'M22 G:1:4.0:5,M22 D:2:3.0:5', v_s1);
  v_s1 := pg_temp.rolle('anon',
    'select string_agg(name, '','' order by sira) from public.monthly_podium(''  M22 Il Uc '')');
  v_rapor := v_rapor || pg_temp.k('anon podyum il ilk 3 (bosluk kirpilir)',
    v_s1 = 'M22 J,M22 K,' || (select name from public.salons where id = v_ilk_lm), v_s1);
  v_s1 := pg_temp.rolle('anon', 'select count(*)::text from public.monthly_podium('''')');
  v_rapor := v_rapor || pg_temp.k('bos il = tum iller', v_s1 = '3', v_s1);
  v_s1 := pg_temp.rolle('anon', 'select count(*)::text from public.monthly_podium(''M22 Il Dort'')');
  v_rapor := v_rapor || pg_temp.k('uygun salonu olmayan il bos', v_s1 = '0', v_s1);
  v_s1 := pg_temp.rolle('anon', 'select string_agg(distinct ay::text, '','') from public.monthly_podium()');
  v_rapor := v_rapor || pg_temp.k('podyum ayi = gecen ay', v_s1 = v_gecen::text, v_s1);
  update public.salons set active = false where id = sA;
  v_s1 := pg_temp.rolle('anon',
    'select string_agg(name || '':'' || sira, '','' order by sira) from public.monthly_podium()');
  v_rapor := v_rapor || pg_temp.k('pasif salon atlanir, sira yeniden numaralanir',
    v_s1 = 'M22 B:1,M22 G:2,M22 J:3', v_s1);
  update public.salons set active = true where id = sA;
  v_s1 := pg_temp.rolle('authenticated', 'select count(*)::text from public.monthly_podium()');
  v_rapor := v_rapor || pg_temp.k('authenticated podyum okur', v_s1 = '3', v_s1);

  -- ------------------------------------------------------------ 5) salon_cards puanı (son 12 ay)
  -- Kart puanı salon_rating_stats'tan gelir (günlük cron); test refresh'i elle çağırır.
  -- Q: 11 puan, 10 tekil (tel(14,0) iki kez: 5 sonra 3) -> (3 + 9*4)/10 = 3.9. R: 9 tekil -> null.
  perform pg_temp.puanli(sQ, v_yakin, pg_temp.tel(14, 0), 5, p_sayilir => false);
  perform pg_temp.puanli(sQ, v_yakin + interval '30 min', pg_temp.tel(14, 0), 3, p_sayilir => false);
  for i in 1..9 loop
    perform pg_temp.puanli(sQ, v_yakin + i * interval '1 hour', pg_temp.tel(14, i), 4, p_sayilir => false);
    perform pg_temp.puanli(sR, v_yakin + i * interval '1 hour', pg_temp.tel(15, i), 5, p_sayilir => false);
  end loop;
  v_s1 := pg_temp.rolle('anon',
    format('select coalesce(avg_stars::text, ''null'') from public.salon_cards() where id = %L', sQ));
  v_rapor := v_rapor || pg_temp.k('kart: refresh oncesi canli tarama yok (null)', v_s1 = 'null', v_s1);
  v_say2 := public.refresh_salon_rating_stats();
  v_rapor := v_rapor || pg_temp.k('refresh satir yazar', v_say2 >= 2, v_say2::text);
  select st.* into v_r from public.salon_rating_stats st where st.salon_id = sQ;
  v_rapor := v_rapor || pg_temp.k('stats Q: 10 tekil, son puan sayilir',
    v_r.n = 10 and v_r.ortalama = 3.900, v_r.n || '|' || v_r.ortalama);
  select st.* into v_r from public.salon_rating_stats st where st.salon_id = sR;
  v_rapor := v_rapor || pg_temp.k('stats R: ham n=9 tutulur', v_r.n = 9 and v_r.ortalama = 5.000);
  v_rapor := v_rapor || pg_temp.k('stats: 12 aydan eski (2021) puan yok',
    not exists (select 1 from public.salon_rating_stats st where st.salon_id = sB));
  v_s1 := pg_temp.rolle('anon',
    format('select avg_stars || ''|'' || n from public.salon_cards() where id = %L', sQ));
  v_rapor := v_rapor || pg_temp.k('kart: 10 tekil -> ortalama ve sayi', v_s1 = '3.9|10', v_s1);
  v_s1 := pg_temp.rolle('anon',
    format('select coalesce(avg_stars::text, ''null'') || ''|'' || coalesce(n::text, ''null'')
              from public.salon_cards() where id = %L', sR));
  v_rapor := v_rapor || pg_temp.k('kart: 9 tekil -> gosterilir (m24 esigi 5)', v_s1 like '%|9', v_s1);
  update public.salons set active = false where id = sQ;
  v_s1 := pg_temp.rolle('anon',
    format('select count(*)::text from public.salon_cards() where id = %L', sQ));
  v_rapor := v_rapor || pg_temp.k('kart: pasif salon listede yok', v_s1 = '0', v_s1);
  update public.salons set active = true where id = sQ;
  v_s1 := pg_temp.rolle('anon',
    format('select coalesce(avg_stars::text, ''null'') from public.salon_cards() where id = %L', sB));
  v_rapor := v_rapor || pg_temp.k('kart: 12 aydan eski puan sayilmaz', v_s1 = 'null', v_s1);
  v_rapor := v_rapor || pg_temp.k('salon_cards donus sutunlari',
    (select p.proargnames from pg_proc p where p.oid = 'public.salon_cards()'::regprocedure)
    = array['id','slug','name','city','address','card_photo_path','avg_stars','n']);
  v_rapor := v_rapor || pg_temp.k('salon_cards m21 foto kosullari korunmus',
    (select p.prosrc ilike '%b.user_id is not null%'
            and p.prosrc ilike '%s.card_consent_version = public._card_consent_version()%'
            and p.prosrc ilike '%b.card_self_consent_version = public._card_consent_version()%'
       from pg_proc p where p.oid = 'public.salon_cards()'::regprocedure));

  -- ------------------------------------------------------------ 6) yetkiler ve kişisel veri
  v_s1 := pg_temp.rolle('anon', 'select count(*)::text from public.salon_monthly_rank');
  v_rapor := v_rapor || pg_temp.k('anon salon_monthly_rank okuyamaz', v_s1 = 'HATA:42501', v_s1);
  v_s1 := pg_temp.rolle('authenticated', 'select count(*)::text from public.salon_monthly_rank');
  v_rapor := v_rapor || pg_temp.k('authenticated salon_monthly_rank okuyamaz', v_s1 = 'HATA:42501', v_s1);
  v_s1 := pg_temp.rolle('anon', 'select public.snapshot_monthly_ranking(date ''2021-03-01'')::text');
  v_rapor := v_rapor || pg_temp.k('anon snapshot calistiramaz', v_s1 = 'HATA:42501', v_s1);
  v_rapor := v_rapor || pg_temp.k('RLS acik',
    (select c.relrowsecurity from pg_class c where c.oid = 'public.salon_monthly_rank'::regclass));
  v_rapor := v_rapor || pg_temp.k('tablo yetkisi yok (anon, authenticated, service_role)',
    not has_table_privilege('anon', 'public.salon_monthly_rank', 'SELECT,INSERT,UPDATE,DELETE')
    and not has_table_privilege('authenticated', 'public.salon_monthly_rank', 'SELECT,INSERT,UPDATE,DELETE')
    and not has_table_privilege('service_role', 'public.salon_monthly_rank', 'SELECT,INSERT,UPDATE,DELETE'));
  v_rapor := v_rapor || pg_temp.k('snapshot yalniz service_role',
    has_function_privilege('service_role', 'public.snapshot_monthly_ranking(date)', 'execute')
    and not has_function_privilege('anon', 'public.snapshot_monthly_ranking(date)', 'execute')
    and not has_function_privilege('authenticated', 'public.snapshot_monthly_ranking(date)', 'execute'));
  v_rapor := v_rapor || pg_temp.k('monthly_podium anon ve authenticated',
    has_function_privilege('anon', 'public.monthly_podium(text)', 'execute')
    and has_function_privilege('authenticated', 'public.monthly_podium(text)', 'execute'));
  v_rapor := v_rapor || pg_temp.k('salon_cards anon ve authenticated',
    has_function_privilege('anon', 'public.salon_cards()', 'execute')
    and has_function_privilege('authenticated', 'public.salon_cards()', 'execute'));
  v_rapor := v_rapor || pg_temp.k('_sayilan_puanlar hicbir role acik degil',
    not has_function_privilege('anon', 'public._sayilan_puanlar(timestamptz, timestamptz)', 'execute')
    and not has_function_privilege('authenticated', 'public._sayilan_puanlar(timestamptz, timestamptz)', 'execute')
    and not has_function_privilege('service_role', 'public._sayilan_puanlar(timestamptz, timestamptz)', 'execute'));
  v_rapor := v_rapor || pg_temp.k('podyum donusunde kisisel veri yok',
    (select p.proargnames from pg_proc p where p.oid = 'public.monthly_podium(text)'::regprocedure)
    = array['p_city','id','slug','name','city','sira','ortalama','n','ay']);
  v_rapor := v_rapor || pg_temp.k('tabloda kisisel veri sutunu yok',
    not exists (select 1 from information_schema.columns c
                where c.table_schema = 'public' and c.table_name = 'salon_monthly_rank'
                  and c.column_name not in ('ay', 'salon_id', 'city', 'n_tekil', 'ortalama', 'bayes',
                                            'sira_il', 'sira_genel', 'isaret_orani', 'uygun',
                                            'supheli', 'olusturma')));

  -- salon_rating_stats: RLS, yetki yok, kişisel veri yok
  v_s1 := pg_temp.rolle('anon', 'select count(*)::text from public.salon_rating_stats');
  v_rapor := v_rapor || pg_temp.k('anon salon_rating_stats okuyamaz', v_s1 = 'HATA:42501', v_s1);
  v_rapor := v_rapor || pg_temp.k('stats RLS acik',
    (select c.relrowsecurity from pg_class c where c.oid = 'public.salon_rating_stats'::regclass));
  v_rapor := v_rapor || pg_temp.k('stats tablo yetkisi yok (anon, authenticated, service_role)',
    not has_table_privilege('anon', 'public.salon_rating_stats', 'SELECT,INSERT,UPDATE,DELETE')
    and not has_table_privilege('authenticated', 'public.salon_rating_stats', 'SELECT,INSERT,UPDATE,DELETE')
    and not has_table_privilege('service_role', 'public.salon_rating_stats', 'SELECT,INSERT,UPDATE,DELETE'));
  v_rapor := v_rapor || pg_temp.k('stats alanlari',
    (select array_agg(c.column_name::text order by c.ordinal_position) from information_schema.columns c
      where c.table_schema = 'public' and c.table_name = 'salon_rating_stats')
    = array['salon_id','n','ortalama','guncelleme']);
  v_rapor := v_rapor || pg_temp.k('refresh yalniz service_role',
    has_function_privilege('service_role', 'public.refresh_salon_rating_stats()', 'execute')
    and not has_function_privilege('anon', 'public.refresh_salon_rating_stats()', 'execute')
    and not has_function_privilege('authenticated', 'public.refresh_salon_rating_stats()', 'execute'));

  -- 'public' sözde rolüne (grantee = 0) hiçbir tablo/fonksiyon yetkisi yok; acl NULL (= varsayılan,
  -- PUBLIC execute) da kabul edilmez.
  v_rapor := v_rapor || pg_temp.k('public sozde rol: fonksiyon execute yok',
    not exists (select 1 from pg_proc p
                where p.oid in ('public.snapshot_monthly_ranking(date)'::regprocedure,
                                'public.monthly_podium(text)'::regprocedure,
                                'public.salon_cards()'::regprocedure,
                                'public.refresh_salon_rating_stats()'::regprocedure,
                                'public.cron_monthly_ranking(timestamptz)'::regprocedure,
                                'public._sayilan_puanlar(timestamptz, timestamptz)'::regprocedure)
                  and (p.proacl is null
                       or exists (select 1 from aclexplode(p.proacl) a where a.grantee = 0))));
  v_rapor := v_rapor || pg_temp.k('public sozde rol: tablo yetkisi yok',
    not exists (select 1 from pg_class c
                where c.oid in ('public.salon_monthly_rank'::regclass, 'public.salon_rating_stats'::regclass)
                  and exists (select 1 from aclexplode(c.relacl) a where a.grantee = 0)));

  -- SECURITY DEFINER + search_path=''; okuma uçlarında statement_timeout=2s
  select string_agg(p.proname, ',') into v_s1
  from pg_proc p
  where p.oid in ('public.snapshot_monthly_ranking(date)'::regprocedure,
                  'public.monthly_podium(text)'::regprocedure,
                  'public.salon_cards()'::regprocedure,
                  'public.refresh_salon_rating_stats()'::regprocedure,
                  'public.cron_monthly_ranking(timestamptz)'::regprocedure)
    and not (p.prosecdef and 'search_path=""' = any (coalesce(p.proconfig, '{}')));
  v_rapor := v_rapor || pg_temp.k('definer + search_path bos', v_s1 is null, v_s1);
  v_rapor := v_rapor || pg_temp.k('_sayilan_puanlar invoker + search_path bos',
    (select not p.prosecdef and 'search_path=""' = any (coalesce(p.proconfig, '{}'))
       from pg_proc p where p.oid = 'public._sayilan_puanlar(timestamptz, timestamptz)'::regprocedure));
  v_rapor := v_rapor || pg_temp.k('okuma uclarinda statement_timeout 2s',
    (select bool_and('statement_timeout=2s' = any (coalesce(p.proconfig, '{}')))
       from pg_proc p where p.oid in ('public.monthly_podium(text)'::regprocedure,
                                      'public.salon_cards()'::regprocedure)));

  -- ------------------------------------------------------------ 7) zamanlayıcılar (pg_cron)
  v_rapor := v_rapor || pg_temp.k('anonimlestirme cron kurulu (randevu-anonimlestir 03:17 UTC)',
    exists (select 1 from cron.job j
            where j.jobname = 'randevu-anonimlestir' and j.active and j.schedule = '17 3 * * *'
              and j.command ilike '%public.anonymize_old_appointments()%'));
  v_rapor := v_rapor || pg_temp.k('aylik-siralama cron tek ve kurulu (1-3/28-31 saatlik)',
    (select count(*) from cron.job j
      where j.jobname = 'aylik-siralama' and j.active and j.schedule = '10 * 1-3,28-31 * *'
        and j.command ilike '%public.cron_monthly_ranking()%') = 1);
  v_rapor := v_rapor || pg_temp.k('puan-istatistik cron tek ve kurulu (00:40 UTC = 03:40 Ist)',
    (select count(*) from cron.job j
      where j.jobname = 'puan-istatistik' and j.active and j.schedule = '40 0 * * *'
        and j.command ilike '%public.refresh_salon_rating_stats()%') = 1);
  v_rapor := v_rapor || pg_temp.k('cron gun alani: ayin son gunu 21:10 UTC Istanbul''da 1''i',
    extract(day from timestamptz '2021-02-28 21:10:00+00' at time zone 'Europe/Istanbul') = 1
    and extract(day from timestamptz '2021-03-03 20:10:00+00' at time zone 'Europe/Istanbul') = 3);

  v_kaldi := (length(v_rapor) - length(replace(v_rapor, ' KALDI ', ''))) / length(' KALDI ');
  raise exception 'TEST % KALDI |%', v_kaldi, case when v_rapor = '' then ' hepsi gecti' else v_rapor end;
end $$;
