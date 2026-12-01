-- Aylık sıralama (podyum) ve salon kartı puan ortalaması (plan: reports/degerlendirme/plan.md 1.4,
-- 2.4, 2.5, 3.1, 3.2, 4.4; "Berke'nin kararları" 2, 4, 5; "Denetim notları" F6; db-guvenlik m22).
--
-- Podyum = GEÇEN takvim ayı (Europe/Istanbul), dondurulmuş anlık görüntü (salon_monthly_rank).
-- Sayılan puan kümesi (_sayilan_puanlar, puan şişirmeye karşı):
--   * puanın verildiği an (appointment_ratings.created_at) dönem içinde,
--   * randevu online ve completed (derinlemesine savunma; puan zaten yalnız bunlara verilir),
--   * randevu en az 1 saat önceden alınmış (starts_at - created_at >= 1 saat),
--   * müşteri telefonu salonun kendi telefonuyla (salons.phone, normalize edilerek) eşleşmiyor.
--     appointments.customer_phone zaten normalize biçimdedir: m1 CHECK '^\+90[2-5][0-9]{9}$'
--     yalnız _normalize_tr_phone çıktısı biçimini kabul eder ve bütün yazan RPC'ler (m1, m3, m5,
--     m6, m12, m17) _normalize_tr_phone kullanır; bu yüzden yalnız salon tarafı normalize edilir.
--   * aynı salonda aynı telefondan dönem içinde yalnız SON puan sayılır (tekil telefon).
--     Tekilleştirme SORGU İÇİNDE, anonimleşmemiş appointments.customer_phone üzerinden yapılır;
--     telefon ya da özeti HİÇBİR tabloya yazılmaz. Erken anonimleşmiş (telefonu boşalmış) randevunun
--     puanı ayrı bir tekil sayılır (plan 4.4).
-- Uygunluk: salon aktif, ayda en az 5 tekil puan ve işaret oranı >= %50. İşaret oranı: ay içinde
-- bitmiş, iptal edilmemiş randevulardan "geldi/gelmedi" işaretlenmiş olanların oranı; ayın SON 7
-- GÜNÜ hariç (ends_at < ay sonu - 7 gün), çünkü işaret penceresi 7 gündür ve görüntü ayın 1'inde
-- alınır (Berke kararı c). Hesaba giren randevu yoksa uygun değil.
-- Bayes: bayes = (C*m + toplam_yildiz) / (C + n), C = 10; m = platform geneli ortalama (sıralanan ay
-- dahil son 6 takvim ayı, aynı süzgeçlerle; veri yoksa 4.0).
-- Eşitlik bozma (deterministik): bayes desc, n desc, ortalama desc, ilk sayılan puan erken, salon_id.
-- Şüpheli (yalnız yönetici raporu, arayüze ve uygunluğa yansımaz): ay içinde aynı salonda aynı
-- dakikaya 10 ya da daha çok "geldi" işareti yığılmış.
-- Salon kartı puanı canlı taranmaz: salon_rating_stats günlük cron ile yenilenir (DoS önlemi).
-- Tablolar kişisel veri içermez (ad, telefon, özet, randevu kimliği yok) ve süresiz tutulabilir.
-- Tekrar çalıştırılabilir (if not exists / create or replace / drop if exists / unschedule).

-- ---------------------------------------------------------------- indeks
-- Dönem taraması (tüm salonlar, created_at aralığı).
create index if not exists appointment_ratings_created_idx
  on public.appointment_ratings (created_at);

-- ---------------------------------------------------------------- salon_monthly_rank
create table if not exists public.salon_monthly_rank (
  ay           date not null check (ay = date_trunc('month', ay::timestamp)::date), -- ayın 1'i (İstanbul)
  salon_id     uuid not null references public.salons (id) on delete restrict,
  city         text not null,                     -- anlık görüntü anındaki il (dondurulur)
  n_tekil      int  not null check (n_tekil >= 0),
  ortalama     numeric(4,3) check (ortalama between 1 and 5),   -- n_tekil = 0 ise null
  bayes        numeric(6,4) not null,
  sira_il      smallint check (sira_il >= 1),     -- yalnız uygun salonlarda dolu
  sira_genel   smallint check (sira_genel >= 1),  -- yalnız uygun salonlarda dolu
  isaret_orani numeric(4,3) check (isaret_orani between 0 and 1), -- hesaba giren randevu yoksa null
  uygun        boolean not null,
  supheli      boolean not null default false,
  olusturma    timestamptz not null default now(),
  primary key (ay, salon_id),
  constraint salon_monthly_rank_sira_chk check (
    uygun = (sira_genel is not null) and uygun = (sira_il is not null)
    and (not uygun or (n_tekil >= 5 and ortalama is not null)))
);
create index if not exists salon_monthly_rank_genel_idx
  on public.salon_monthly_rank (ay, sira_genel) where uygun;
create index if not exists salon_monthly_rank_il_idx
  on public.salon_monthly_rank (ay, city, sira_il) where uygun;
create index if not exists salon_monthly_rank_salon_idx
  on public.salon_monthly_rank (salon_id);

-- Hiçbir rol tabloya doğrudan erişemez: RLS açık, politika yok, tablo yetkisi yok.
-- Okuma yalnız monthly_podium ile; yazma yalnız snapshot_monthly_ranking ile.
alter table public.salon_monthly_rank enable row level security;
revoke all on table public.salon_monthly_rank from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------- salon_rating_stats
-- Son 12 ayın salon puanı (tekil telefon, aynı süzgeçler). Yalnız refresh_salon_rating_stats
-- yazar (günlük cron); salon_cards okur ve eşiği (n >= 10) uygular. Ham n burada tutulur.
create table if not exists public.salon_rating_stats (
  salon_id   uuid primary key references public.salons (id) on delete restrict,
  n          int not null check (n >= 1),
  ortalama   numeric(4,3) not null check (ortalama between 1 and 5),
  guncelleme timestamptz not null default now()
);
alter table public.salon_rating_stats enable row level security;
revoke all on table public.salon_rating_stats from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------- _sayilan_puanlar (iç)
-- [p_bas, p_son) aralığında verilmiş, süzgeçlerden geçen ve (salon, telefon) başına son puan.
-- Dönüşte telefon YOK. Yalnız SECURITY DEFINER çağıranlar (sahip: postgres) kullanır.
create or replace function public._sayilan_puanlar(p_bas timestamptz, p_son timestamptz)
returns table (salon_id uuid, stars smallint, puan_at timestamptz)
language sql stable set search_path = ''
as $$
  select distinct on (r.salon_id, coalesce(a.customer_phone, 'anonim:' || a.id::text))
         r.salon_id, r.stars, r.created_at
  from public.appointment_ratings r
  join public.appointments a on a.id = r.appointment_id and a.salon_id = r.salon_id
  join public.salons s on s.id = r.salon_id
  where r.created_at >= p_bas
    and r.created_at <  p_son
    and a.status = 'completed'
    and a.source = 'online'
    and a.starts_at - a.created_at >= interval '1 hour'
    and (a.customer_phone is null
         or public._normalize_tr_phone(s.phone) is null
         or a.customer_phone <> public._normalize_tr_phone(s.phone))
  order by r.salon_id, coalesce(a.customer_phone, 'anonim:' || a.id::text),
           r.created_at desc, r.appointment_id desc;
$$;

-- ---------------------------------------------------------------- snapshot_monthly_ranking
-- p_ay: sıralanacak ay (herhangi bir günü verilebilir, ayın 1'ine yuvarlanır). NULL = geçen ay
-- (İstanbul takvimi). Bitmemiş (bu ay ya da ileri) ay reddedilir: MONTH_NOT_FINISHED (P0001).
-- Ay sınırları İstanbul yerel gece yarısıdır: timestamp 'YYYY-MM-01 00:00' at time zone
-- 'Europe/Istanbul' (UTC+3 iken önceki gün 21:00 UTC; ileride kural değişirse tz veritabanı
-- doğru kaymayı verir).
-- İdempotent: aynı ay için tekrar çalışınca satırlar upsert edilir, artık uymayan salonun satırı
-- silinir; veri değişmediyse sonuç aynıdır (olusturma = son hesaplanma anı). Eşzamanlı iki
-- çalıştırma danışma kilidiyle sıraya girer. Dönüş: o ay için yazılan satır sayısı.
create or replace function public.snapshot_monthly_ranking(p_ay date default null)
returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_simdi_ay date := date_trunc('month', now() at time zone 'Europe/Istanbul')::date;
  v_ay   date := coalesce(date_trunc('month', p_ay::timestamp)::date,
                          (v_simdi_ay - interval '1 month')::date);
  v_bas  timestamptz := v_ay::timestamp at time zone 'Europe/Istanbul';
  v_son  timestamptz := (v_ay + interval '1 month') at time zone 'Europe/Istanbul';
  v_mbas timestamptz := (v_ay - interval '5 months') at time zone 'Europe/Istanbul';
  v_m    numeric;
  v_ids  uuid[];
begin
  if v_ay >= v_simdi_ay then
    raise exception 'MONTH_NOT_FINISHED' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtext('snapshot_monthly_ranking'), (v_ay - date '2000-01-01'));

  -- m: sıralanan ay dahil son 6 takvim ayının platform geneli ortalaması (aynı süzgeçler)
  select avg(x.stars) into v_m from public._sayilan_puanlar(v_mbas, v_son) x;
  v_m := coalesce(v_m, 4.0);

  with p as (
    select x.salon_id, count(*)::int as n, avg(x.stars) as ort, sum(x.stars) as toplam,
           min(x.puan_at) as ilk
    from public._sayilan_puanlar(v_bas, v_son) x
    group by x.salon_id
  ),
  ra as (   -- ay içinde bitmiş (son 7 gün hariç), iptal edilmemiş randevular ve işaretlenenler
    select a.salon_id, count(*)::int as toplam,
           count(*) filter (where a.status in ('completed', 'no_show'))::int as isaretli
    from public.appointments a
    where a.ends_at >= v_bas and a.ends_at < v_son - interval '7 days'
      and a.status <> 'cancelled'
    group by a.salon_id
  ),
  sp as (   -- aynı dakikaya >= 10 "geldi" yığılması
    select distinct y.salon_id
    from (select a.salon_id
          from public.appointments a
          where a.status = 'completed'
            and a.attendance_marked_at >= v_bas and a.attendance_marked_at < v_son
          group by a.salon_id, date_trunc('minute', a.attendance_marked_at)
          having count(*) >= 10) y
  ),
  h as (
    select s.id as salon_id, s.city, s.active,
           coalesce(p.n, 0) as n, p.ort, p.ilk,
           (10 * v_m + coalesce(p.toplam, 0)) / (10 + coalesce(p.n, 0)) as bayes,
           case when ra.toplam > 0 then ra.isaretli::numeric / ra.toplam end as oran,
           (sp.salon_id is not null) as supheli
    from public.salons s
    left join p  on p.salon_id = s.id
    left join ra on ra.salon_id = s.id
    left join sp on sp.salon_id = s.id
    where p.salon_id is not null or ra.salon_id is not null
  ),
  u as (
    select h.*, (h.active and h.n >= 5 and coalesce(h.oran, 0) >= 0.5) as uygun from h
  ),
  r as (
    select u.*,
           case when u.uygun then row_number() over (
             partition by u.uygun
             order by u.bayes desc, u.n desc, u.ort desc, u.ilk asc, u.salon_id asc) end as sg,
           case when u.uygun then row_number() over (
             partition by u.uygun, u.city
             order by u.bayes desc, u.n desc, u.ort desc, u.ilk asc, u.salon_id asc) end as si
    from u
  ),
  yaz as (
    insert into public.salon_monthly_rank as t
      (ay, salon_id, city, n_tekil, ortalama, bayes, sira_il, sira_genel, isaret_orani,
       uygun, supheli, olusturma)
    select v_ay, r.salon_id, r.city, r.n, round(r.ort, 3), round(r.bayes, 4),
           r.si::smallint, r.sg::smallint, round(r.oran, 3), r.uygun, r.supheli, now()
    from r
    on conflict (ay, salon_id) do update
      set city = excluded.city, n_tekil = excluded.n_tekil, ortalama = excluded.ortalama,
          bayes = excluded.bayes, sira_il = excluded.sira_il, sira_genel = excluded.sira_genel,
          isaret_orani = excluded.isaret_orani, uygun = excluded.uygun,
          supheli = excluded.supheli, olusturma = excluded.olusturma
    returning t.salon_id
  )
  select coalesce(array_agg(yaz.salon_id), '{}') into v_ids from yaz;

  delete from public.salon_monthly_rank t
   where t.ay = v_ay and not (t.salon_id = any (v_ids));

  return coalesce(array_length(v_ids, 1), 0);
end;
$$;

-- ---------------------------------------------------------------- cron_monthly_ranking (cron sarmalayıcı)
-- Cron saatlik çağırır. Yalnız İstanbul günü 1–3 iken ve geçen ayın görüntüsü HENÜZ YOKSA
-- snapshot_monthly_ranking(geçen ay) çalışır; yoksa -1 döner (görüntü bir kez yazılır, dondurulur).
-- Tek tetiğin kaçması (bakım, kesinti) 3 gün boyunca saatlik yeniden denemeyle telafi edilir.
-- Uygun salon olmayan ayda hiç satır yazılmazsa 3 gün saatlik yeniden çalışır (ucuz, kabul).
-- p_simdi yalnız test içindir; hiçbir role açık değil (cron sahip olarak çalışır).
create or replace function public.cron_monthly_ranking(p_simdi timestamptz default now())
returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_yerel timestamp := p_simdi at time zone 'Europe/Istanbul';
  v_gecen date := (date_trunc('month', v_yerel) - interval '1 month')::date;
begin
  if extract(day from v_yerel) not between 1 and 3 then
    return -1;
  end if;
  if exists (select 1 from public.salon_monthly_rank t where t.ay = v_gecen) then
    return -1;
  end if;
  return public.snapshot_monthly_ranking(v_gecen);
end;
$$;

-- ---------------------------------------------------------------- refresh_salon_rating_stats
-- Son 12 ayın salon puanını yeniden hesaplar (tam yeniden yazım, tek işlem: okuyan eskiyi görür
-- ta ki işlem bitene dek). Günlük cron ve service_role. Dönüş: yazılan satır sayısı.
create or replace function public.refresh_salon_rating_stats()
returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare v_n int;
begin
  perform pg_advisory_xact_lock(hashtext('refresh_salon_rating_stats'));
  delete from public.salon_rating_stats where true;
  insert into public.salon_rating_stats (salon_id, n, ortalama, guncelleme)
  select x.salon_id, count(*)::int, round(avg(x.stars), 3), now()
  from public._sayilan_puanlar(now() - interval '12 months', 'infinity'::timestamptz) x
  group by x.salon_id;
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;

-- ---------------------------------------------------------------- monthly_podium (anon okuma ucu)
-- Geçen ayın (İstanbul) dondurulmuş sıralamasından, BUGÜN aktif olan salonların ilk 3'ü.
-- p_city NULL/boş = tüm iller (genel sıra); dolu = o ilin sırası (anlık görüntüdeki il).
-- Pasife alınmış salon atlanır, sıra 1..3 yeniden numaralanır. Eşiği geçen yoksa boş döner;
-- görüntü henüz yazılmamışsa (ayın 1'i 00:00'dan cron çalışana dek) da boş döner.
-- Kişisel veri yok: yalnız salon vitrini, sıra, yuvarlanmış ortalama ve tekil puan sayısı.
create or replace function public.monthly_podium(p_city text default null)
returns table (id uuid, slug text, name text, city text, sira smallint, ortalama numeric,
               n int, ay date)
language sql stable security definer set search_path = '' set statement_timeout = '2s'
as $$
  with g as (
    select (date_trunc('month', now() at time zone 'Europe/Istanbul') - interval '1 month')::date as ay,
           nullif(btrim(p_city), '') as il
  ),
  sec as (
    select s.id, s.slug, s.name, t.city, t.ortalama, t.n_tekil, t.ay,
           case when g.il is null then t.sira_genel else t.sira_il end as sira
    from g
    join public.salon_monthly_rank t on t.ay = g.ay and t.uygun
    join public.salons s on s.id = t.salon_id and s.active
    where g.il is null or t.city = g.il
  )
  select sec.id, sec.slug, sec.name, sec.city,
         (row_number() over (order by sec.sira))::smallint,
         round(sec.ortalama, 1), sec.n_tekil, sec.ay
  from sec
  order by sec.sira
  limit 3;
$$;

-- ---------------------------------------------------------------- salon_cards (m21 + puan)
-- m21'deki mantık AYNEN korunur (kart fotoğrafı koşulları dahil); dönüşe son 12 ayın puanı
-- eklenir (salon_rating_stats, günlük): avg_stars (1 ondalık) ve n (tekil telefon). En az 10 tekil
-- puan yoksa ikisi de NULL (kvkk: az puanda tekil puan çıkarımı olmasın). Dönüş tipi değiştiği
-- için drop + create; yetkiler aşağıda yeniden verilir.
drop function if exists public.salon_cards();
create function public.salon_cards()
returns table (id uuid, slug text, name text, city text, address text, card_photo_path text,
               avg_stars numeric, n int)
language sql stable security definer set search_path = '' set statement_timeout = '2s'
as $$
  select s.id, s.slug, s.name, s.city, s.address,
         case when b.id is not null
               and b.active
               and b.photo_path is not null
               and b.user_id is not null  -- derinlemesine savunma: hesapsız berberin onayı geçmez
               and s.card_consent_version = public._card_consent_version()
               and b.card_self_consent_version = public._card_consent_version()
              then b.photo_path end,
         case when st.n >= 10 then round(st.ortalama, 1) end,
         case when st.n >= 10 then st.n end
  from public.salons s
  left join public.barbers b on b.id = s.card_barber_id and b.salon_id = s.id
  left join public.salon_rating_stats st on st.salon_id = s.id
  where s.active
  order by s.name;
$$;

-- ---------------------------------------------------------------- yetkiler
-- Supabase varsayılan yetkileri yeni fonksiyona anon/authenticated/service_role execute verir: geri al.
revoke all on function public._sayilan_puanlar(timestamptz, timestamptz)
  from public, anon, authenticated, service_role;
revoke all on function public.cron_monthly_ranking(timestamptz)
  from public, anon, authenticated, service_role;

-- Yazan uçlar: yalnız service_role (elle yeniden hesaplama) ve pg_cron (postgres, sahip).
revoke all on function public.snapshot_monthly_ranking(date) from public, anon, authenticated;
grant execute on function public.snapshot_monthly_ranking(date) to service_role;
revoke all on function public.refresh_salon_rating_stats() from public, anon, authenticated;
grant execute on function public.refresh_salon_rating_stats() to service_role;

-- Anon okuma uçları: kişisel veri yok. service_role'e gerek yok (sunucu anon istemciyle okur).
revoke all on function public.monthly_podium(text) from public, anon, authenticated, service_role;
grant execute on function public.monthly_podium(text) to anon, authenticated;

revoke all on function public.salon_cards() from public, anon, authenticated, service_role;
grant execute on function public.salon_cards() to anon, authenticated;

-- ---------------------------------------------------------------- pg_cron
-- aylik-siralama: ayın 1–3'ü (İstanbul) saatlik, korumayı cron_monthly_ranking yapar. pg_cron UTC
-- çalışır: İstanbul 1–3'ü UTC'de önceki ayın son günü 21:00'dan 3'ü 20:59'a denk gelir, bu yüzden
-- gün alanı 1-3 ve 28-31'dir (fazla tetikler fonksiyonda -1 ile biter).
-- puan-istatistik: her gün 00:40 UTC (İstanbul 03:40) salon kartı puanı yenilenir.
-- İdempotent: aynı adlı iş varsa önce kaldırılır.
do $$
begin
  if exists (select 1 from cron.job where jobname = 'aylik-siralama') then
    perform cron.unschedule('aylik-siralama');
  end if;
  if exists (select 1 from cron.job where jobname = 'puan-istatistik') then
    perform cron.unschedule('puan-istatistik');
  end if;
end $$;

select cron.schedule(
  'aylik-siralama',
  '10 * 1-3,28-31 * *',
  $$select public.cron_monthly_ranking()$$
);

select cron.schedule(
  'puan-istatistik',
  '40 0 * * *',
  $$select public.refresh_salon_rating_stats()$$
);

-- Kartlar ilk gün boş kalmasın: istatistik bir kez hemen hesaplanır.
select public.refresh_salon_rating_stats();
