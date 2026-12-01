-- Gelme işareti (plan: reports/degerlendirme/plan.md 1.1 ve 2.2). Salon başlamış randevuyu
-- "geldi" (completed) ya da "gelmedi" (no_show) olarak işaretler; kim/ne zaman kaydı tutulur.
-- Puan (F3, migration 20) yalnız "geldi" işaretinden sonra verilebilecek.
-- Yazma yalnız panel_mark_attendance ile: authenticated'ın appointments üzerinde UPDATE yetkisi
-- yok (migration 3). Tekrar çalıştırılabilir (if not exists / create or replace / drop if exists).

-- ---------------------------------------------------------------- sütunlar
alter table public.appointments
  add column if not exists attendance_marked_at timestamptz,
  add column if not exists attendance_marked_by uuid references auth.users (id) on delete set null;

-- Eski completed/no_show satırı varsa (bugüne kadar bunu yazan bir yol yoktu) kısıt eklenmeden
-- önce doldurulur: işaret anı randevunun bitişi sayılır, işaretleyen bilinmez (NULL).
update public.appointments
   set attendance_marked_at = ends_at
 where status in ('completed', 'no_show') and attendance_marked_at is null;

-- İşaret anı yalnız ve her zaman geldi/gelmedi durumunda dolu.
alter table public.appointments drop constraint if exists appointments_attendance_chk;
alter table public.appointments add constraint appointments_attendance_chk check (
  (status in ('completed', 'no_show')) = (attendance_marked_at is not null));

-- auth kullanıcısı silinince (berber hesabı kapatılınca) ON DELETE SET NULL tam tablo taramasın.
create index if not exists appointments_attendance_marked_by_idx
  on public.appointments (attendance_marked_by) where attendance_marked_by is not null;

-- Panel işaret anını görür (takvimde rozet). İşaretleyen (attendance_marked_by) çalışan verisidir:
-- yalnız denetim izi, hiçbir oturuma açılmaz (plan 4.2). Tablo düzeyi select m1/m12'de kaldırıldı,
-- bu yüzden yeni sütunlar kendiliğinden açılmaz; yalnız biri açıkça verilir.
grant select (attendance_marked_at) on public.appointments to authenticated;

-- ---------------------------------------------------------------- panel_mark_attendance
-- p_attended: true = geldi (completed), false = gelmedi (no_show). Dönüş: yeni durum.
-- Yetki: salon sahibi ya da randevunun kendi (aktif) berberi; panel_cancel_appointment kalıbı.
-- Yetkisiz, yok ya da iptal randevu aynı hatayı alır (NOT_CHANGEABLE): varlık sızmaz.
-- Kasıtlı karar: pasif salonun sahibi de işaretleyebilir (owns_salon salonun aktifliğine bakmaz;
-- panel_cancel_appointment ile aynı davranış). Berber ise yalnız aktif salonda, aktif kaydıyla
-- ve hesabı o berber kaydına bağlıyken işaretler (is_my_barber).
-- İşaret yalnız hizmet bittikten sonra (ends_at <= now()); bitmemiş randevu NOT_STARTED alır.
-- 7 günlük pencere de bitişten sayılır (ends_at <= now() - 7 gün ise TOO_OLD).
-- Geldi <-> gelmedi geçişi serbest (düzeltme). "İşaretsiz"e (confirmed) dönüş yok.
-- İlk işaret anı (attendance_marked_at) geçişlerde korunur; attendance_marked_by son
-- işaretleyeni tutar. Aynı duruma tekrar işaret no-op'tur. (F3'te puan penceresi
-- attendance_marked_at'ten sayılacak; düzeltme ya da tekrar tıklama pencereyi uzatmasın.)
create or replace function public.panel_mark_attendance(p_appointment_id uuid, p_attended boolean)
returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_appt record;
  v_new  public.appointment_status;
begin
  if p_appointment_id is null or p_attended is null then
    raise exception 'INVALID_INPUT' using errcode = 'P0001';
  end if;

  select a.id, a.status, a.ends_at into v_appt
  from public.appointments a
  where a.id = p_appointment_id
    and (public.owns_salon(a.salon_id) or public.is_my_barber(a.barber_id))
  for update of a;
  if not found or v_appt.status not in ('confirmed', 'completed', 'no_show') then
    raise exception 'NOT_CHANGEABLE' using errcode = 'P0001';
  end if;
  if v_appt.ends_at > now() then
    raise exception 'NOT_STARTED' using errcode = 'P0001';
  end if;
  if v_appt.ends_at <= now() - interval '7 days' then
    raise exception 'TOO_OLD' using errcode = 'P0001';
  end if;

  -- RATED_LOCKED: puan tablosu migration 20'de (F3) gelecek. O migration bu fonksiyonu
  -- create or replace ile yeniden yazıp kontrolü TAM BURAYA koyar: yukarıdaki "for update"
  -- kilidinden SONRA (puan yazımıyla yarışmasın) ve aşağıdaki no-op dönüşünden ÖNCE (puanlı
  -- randevuya aynı işaret bile kilit hatası alsın, sessizce "başarılı" dönmesin):
  --   if exists (select 1 from public.appointment_ratings r where r.appointment_id = v_appt.id)
  --   then raise exception 'RATED_LOCKED' using errcode = 'P0001'; end if;

  v_new := case when p_attended then 'completed'::public.appointment_status
                else 'no_show'::public.appointment_status end;
  if v_new = v_appt.status then
    return v_new::text;
  end if;

  update public.appointments a
     set status = v_new,
         attendance_marked_at = coalesce(a.attendance_marked_at, now()),
         attendance_marked_by = (select auth.uid())
   where a.id = v_appt.id;

  return v_new::text;
end;
$$;

-- Supabase varsayılan yetkileri yeni fonksiyona anon/authenticated/service_role execute verir.
-- Yalnız panel oturumu (authenticated) çağırır; service_role'de auth.uid() yok, gereksiz.
revoke all on function public.panel_mark_attendance(uuid, boolean)
  from public, anon, authenticated, service_role;
grant execute on function public.panel_mark_attendance(uuid, boolean) to authenticated;
