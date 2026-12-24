import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { oturumIstemcisi } from "@/lib/supabase/oturum";
import { yetkiliIstemci } from "@/lib/supabase/sunucu";
import { simdiMs } from "@/lib/zaman";
import type { Fiyat } from "@/lib/fiyat";
import type { Cakisma } from "@/lib/cakisma";
import { SALON_ALANLARI, salonVerisiKur, type SalonVerisi } from "@/lib/veri";

// Panel veri erişim katmanı. Her okuma/yazma önce panelOturumu() ile oturumu doğrular;
// sorgular sahibin oturumuyla çalışır, yani RLS başka salonun verisini zaten döndürmez.

// setup: hazırlık modu (migration 29) — salon yayında değil ama sahibinin paneli açık (active=true döner).
export type PanelSalon = { id: string; slug: string; name: string; timezone: string; active: boolean; setup: boolean };
// sahip: salonun tamamını yönetir. berber: yalnız kendi takvimi, randevuları, saatleri ve izinleri.
export type PanelRol = "sahip" | "berber";

export const panelOturumu = cache(async () => {
  await connection(); // oturum her istekte yeniden okunur (Supabase içeride saat kullanır)
  const db = await oturumIstemcisi();
  const { data } = await db.auth.getUser();
  if (!data.user) redirect("/panel/giris");
  // Kod uygulaması kurulu yönetici (migration 63): kod girilmeden panel açılmaz.
  if (data.user.factors?.some((f) => f.status === "verified")) {
    const { data: a } = await db.auth.mfa.getAuthenticatorAssuranceLevel();
    if (a?.currentLevel !== "aal2") redirect("/panel/dogrula");
  }
  const { data: satirlar, error } = await db.rpc("panel_me");
  if (error) throw new Error("panel_me: " + error.message);
  type Satir = PanelSalon & { role: "owner" | "barber"; barber_id: string | null; admin_until: string | null };
  const s = ((satirlar ?? []) as Satir[])[0];
  // Pasif salonun sahibi/berberi ya da pasif berber (migration 26): panel hiç açılmaz, hiçbir
  // sayfa ve action çalışmaz (service role kullanan action'lar dahil). Veritabanı da reddeder
  // (owns_salon / is_my_barber aktiflik ister). Hesap silinmez; salon açılınca giriş yeniden çalışır.
  // Üyeliği dolup kapanan salonun sahibi (migration 27) yalnız yaklaşan randevularını görür.
  // Silme bekleyen salonun sahibi (migration 38) yalnız silme sayfasını görür (geri alabilir).
  if (s && !s.active && s.role === "owner" && (await silmeTarihi(db))) redirect("/panel/silinecek");
  if (s && !s.active && s.role === "owner" && (await uyelikDurumu(db))?.lapsed) redirect("/panel/uyelik");
  if (s && !s.active) redirect(s.role === "barber" ? "/panel/giris?salon=pasif-berber" : "/panel/giris?salon=pasif");
  return {
    db,
    kullaniciId: data.user.id,
    eposta: data.user.email ?? "",
    // Sahibin açtığı geçici şifreyle giren berber, şifresini değiştirene kadar yalnız Hesabım
    // sayfasını kullanabilir. Bayrak app_metadata'da: kullanıcı kendisi değiştiremez.
    sifreDegismeli: data.user.app_metadata?.sifre_degismeli === true,
    salon: s ? { id: s.id, slug: s.slug, name: s.name, timezone: s.timezone, active: s.active, setup: s.setup === true } : null,
    rol: (s?.role === "barber" ? "berber" : "sahip") as PanelRol,
    berberId: s?.role === "barber" ? s.barber_id : null,
    // Yönetici destek erişimi (migration 32): doluysa bu salon yöneticiye geçici açık, bitiş zamanı.
    yoneticiBitis: s?.admin_until ?? null,
  };
});

type Db = Awaited<ReturnType<typeof oturumIstemcisi>>;

// Aylık üyelik (migration 27): oturumdakinin salonu. kalanGun < 0 ise ek süredeki gün sayısı -kalanGun.
export type Uyelik = { bitis: string; lapsed: boolean; kalanGun: number };
export const uyelikDurumu = cache(async (db: Db): Promise<Uyelik | null> => {
  const { data, error } = await db.rpc("panel_membership");
  if (error) throw new Error("panel_membership: " + error.message);
  const r = (data as { paid_until: string; lapsed: boolean; days_left: number }[] | null)?.[0];
  return r ? { bitis: r.paid_until, lapsed: r.lapsed, kalanGun: r.days_left } : null;
});
// Salonu sil (migration 38): sahibin silme bekleyen salonu varsa kalıcı silinme zamanı.
export const silmeTarihi = cache(async (db: Db): Promise<string | null> => {
  const { data, error } = await db.rpc("panel_deletion");
  if (error) throw new Error("panel_deletion: " + error.message);
  return (data as string | null) ?? null;
});

// Silme penceresinde listelenecek, silmeyle iptal olacak gelecekteki onaylı randevular
// (salon_delete_preview, migration 39: üyeliği dolan salonda da çalışır).
export type SilinecekRandevu = { id: string; starts_at: string; customer_name: string; customer_phone: string; barber_name: string | null };
export async function silinecekRandevular(db: Db): Promise<SilinecekRandevu[]> {
  const { data, error } = await db.rpc("salon_delete_preview");
  if (error) throw new Error("salon_delete_preview: " + error.message);
  return (data ?? []) as SilinecekRandevu[];
}

export const UYELIK_EK_SURE_GUN = 3; // migration 28 membership_sweep ile aynı olmalı
export const AY_SECENEKLERI = [1, 3, 6, 12] as const; // yönetici ödeme formu

// Yönetici mi? Yetkiyi asıl admin_* RPC'leri (is_admin) uygular; bu yalnız yönlendirme içindir.
export const yoneticiMi = cache(async (db: Db): Promise<boolean> => {
  const { data, error } = await db.rpc("is_admin");
  if (error) throw new Error("is_admin: " + error.message);
  return data === true;
});

// Yalnız yönetici sayfası ve action'ları. Salon sahibi/berber /panel'e döner.
export async function yoneticiOturumu() {
  const o = await panelOturumu();
  if (!(await yoneticiMi(o.db))) redirect("/panel");
  return { db: o.db };
}

// Salonu olmayan hesap paneli kullanamaz.
export async function panelSalonu() {
  const o = await panelOturumu();
  // Salonu olmayan yönetici hesabı yönetim sayfasına gider (migration 27).
  if (!o.salon) redirect((await yoneticiMi(o.db)) ? "/panel/yonetim" : "/panel/giris?salon=yok");
  if (o.sifreDegismeli) redirect("/panel/hesap");
  return { db: o.db, salon: o.salon, rol: o.rol, berberId: o.berberId, yoneticiBitis: o.yoneticiBitis };
}

// Yalnız salon sahibinin sayfaları ve işlemleri (berberler, hizmetler, fiyatlar, salon bilgileri).
// Yetkiyi asıl RLS uygular; bu yönlendirme berberin bu sayfaları hiç görmemesi için.
export async function sahipSalonu() {
  const o = await panelSalonu();
  if (o.rol !== "sahip") redirect("/panel");
  return o;
}

// Sahibin profildeki ad soyadı (profiles_self_select); "kendini berber olarak ekle" için.
export async function sahipAdiGetir(): Promise<string | null> {
  const { db, yoneticiBitis } = await sahipSalonu();
  if (yoneticiBitis) return null; // yönetici erişiminde yöneticinin adı berber olarak önerilmez
  const { data: { user } } = await db.auth.getUser();
  if (!user) return null;
  const { data } = await db.from("profiles").select("full_name").eq("id", user.id).maybeSingle();
  return data?.full_name ?? null;
}


// Salon sayfası önizlemesi: herkese açık sayfanın göstereceği veri, sahibin oturumuyla (RLS) okunur.
// Yayında olmayan (hazırlık modundaki) salonda da çalışır. Herkese açık okumadaki süzgeçler
// (RLS public_select + salon_hours) burada elle uygulanır: yalnız aktif berber ve hizmet, fiyatı olan
// hizmet, aktif berberlerin çalışma saatleri.
export async function salonOnizlemeGetir(): Promise<SalonVerisi> {
  const { db, salon } = await sahipSalonu();
  const id = salon.id;
  const [sa, h, b, k, c, f, w, g] = await Promise.all([
    db
      .from("salons")
      .select(SALON_ALANLARI)
      .eq("id", id)
      .single(),
    db.from("services").select("id, name, category_id").eq("salon_id", id).eq("active", true).order("sort_order").order("name"),
    db.from("barbers").select("id, name, photo_path, title").eq("salon_id", id).eq("active", true).order("sort_order").order("name"),
    db.from("service_categories").select("id, name").order("sort"),
    db.from("service_conflicts").select("service_a, service_b").eq("salon_id", id),
    db.from("barber_services").select("barber_id, service_id, price").eq("salon_id", id),
    db.from("working_hours").select("barber_id, weekday, start_time, end_time"),
    db.from("salon_photos").select("path").eq("salon_id", id).order("sort_order").order("id"),
  ]);
  for (const r of [sa, h, b, k, c, f, w, g]) if (r.error) throw new Error(r.error.message);
  const berberIdleri = new Set(b.data!.map((x) => x.id));
  // salon_hours ile aynı: aktif berberlerin gün başına en erken açılış, en geç kapanış.
  const gunler = new Map<number, { opens: string; closes: string }>();
  for (const x of w.data!) {
    if (!berberIdleri.has(x.barber_id)) continue;
    const v = gunler.get(x.weekday);
    gunler.set(x.weekday, {
      opens: !v || x.start_time < v.opens ? x.start_time : v.opens,
      closes: !v || x.end_time > v.closes ? x.end_time : v.closes,
    });
  }
  return salonVerisiKur({
    salon: sa.data!,
    kategoriler: k.data!,
    hizmetler: h.data!,
    berberler: b.data!,
    fiyatlar: f.data!,
    cakismalar: c.data!,
    saatler: [...gunler].sort(([a], [z]) => a - z).map(([weekday, s]) => ({ weekday, ...s })),
    fotolar: g.data!,
  });
}

export type PanelBerber = { id: string; name: string; active: boolean; sort_order: number; photo_path: string | null; title: string | null };
// Salon sayfasında görünen serbest metinler
// Salon logosu (migration 37): salon-photos kovasındaki yol ya da null.
export async function salonGorselleriGetir(): Promise<{ logo: string | null; kapak: string | null }> {
  const { db, salon } = await sahipSalonu();
  const { data, error } = await db.from("salons").select("logo_path, cover_path").eq("id", salon.id).single();
  if (error) throw new Error("salon görselleri: " + error.message);
  const d = data as { logo_path: string | null; cover_path: string | null };
  return { logo: d.logo_path, kapak: d.cover_path };
}

export async function salonBilgisiGetir(): Promise<{
  name: string;
  phone: string | null;
  booking_horizon_days: number;
  min_notice_minutes: number;
  cancel_cutoff_minutes: number;
  notice: string | null;
  about: string | null;
}> {
  const { db, salon } = await sahipSalonu();
  const { data, error } = await db.from("salons").select("name, phone, booking_horizon_days, min_notice_minutes, cancel_cutoff_minutes, notice, about").eq("id", salon.id).single();
  if (error) throw new Error(error.message);
  return data;
}

// Salon konumu (migration 23): adres, il, Google Haritalar linki. Yazma yalnız panel_set_salon_location.
export async function salonKonumuGetir(): Promise<{ address: string | null; city: string; maps_url: string | null }> {
  const { db, salon } = await sahipSalonu();
  const { data, error } = await db.from("salons").select("address, city, maps_url").eq("id", salon.id).single();
  if (error) throw new Error(error.message);
  return data;
}

// Ana sayfa kart fotoğrafı (migration 21). Sahip: fotoğraflı aktif berberler, seçim ve kartta
// görünüp görünmediği. Berberin onay durumu sahibe gösterilmez (baskı riski, kvkk).
export type KartBerberi = {
  barber_id: string;
  name: string;
  photo_path: string;
  is_selected: boolean;
  card_visible: boolean;
};
export async function kartBerberleriGetir(): Promise<KartBerberi[]> {
  const { db, salon } = await sahipSalonu();
  const { data, error } = await db.rpc("panel_card_barbers", { p_salon_id: salon.id });
  if (error) throw new Error(error.message);
  return (data ?? []) as KartBerberi[];
}

// Berberin kendi kart onayı (Hesabım). Berber hesabı değilse null.
export async function kartOnayimGetir(): Promise<{ has_photo: boolean; consented: boolean; is_selected: boolean } | null> {
  const { db, rol } = await panelOturumu();
  if (rol !== "berber") return null;
  const { data, error } = await db.rpc("panel_my_card_consent");
  if (error) throw new Error(error.message);
  return ((data ?? []) as { has_photo: boolean; consented: boolean; is_selected: boolean }[])[0] ?? null;
}

export type PanelHizmet = { id: string; name: string; category_id: number; active: boolean; sort_order: number };
export type Kategori = { id: number; name: string };

export async function berberleriGetir(): Promise<PanelBerber[]> {
  const { db, salon, berberId } = await panelSalonu();
  let q = db
    .from("barbers")
    .select("id, name, active, sort_order, photo_path, title")
    .eq("salon_id", salon.id);
  // Berber yalnız kendini görür (diğer berberlerin takvimi ona gösterilmez).
  if (berberId) q = q.eq("id", berberId);
  const { data, error } = await q.order("sort_order").order("name");
  if (error) throw new Error(error.message);
  return data;
}

// Salon fotoğrafları (migration 30), yalnız sahip.
export type SalonFotografi = { id: string; path: string };
export async function salonFotolariGetir(): Promise<SalonFotografi[]> {
  const { db, salon } = await sahipSalonu();
  const { data, error } = await db
    .from("salon_photos")
    .select("id, path")
    .eq("salon_id", salon.id)
    .order("sort_order")
    .order("created_at");
  if (error) throw new Error(error.message);
  return data;
}

// Berberlerin panel hesapları (yalnız sahip): berber id -> e-posta. user_id oturumlara kapalı
// olduğundan service role ile, sahibin salonuyla sınırlı okunur.
export async function berberHesaplariGetir(): Promise<Record<string, string>> {
  const { salon } = await sahipSalonu();
  const admin = yetkiliIstemci();
  const { data, error } = await admin
    .from("barbers")
    .select("id, user_id")
    .eq("salon_id", salon.id)
    .not("user_id", "is", null);
  if (error) throw new Error(error.message);
  const sonuc: Record<string, string> = {};
  await Promise.all(
    data.map(async (b) => {
      const { data: k } = await admin.auth.admin.getUserById(b.user_id as string);
      if (k.user?.email) sonuc[b.id] = k.user.email;
    }),
  );
  return sonuc;
}

export async function hizmetleriGetir(): Promise<PanelHizmet[]> {
  const { db, salon } = await panelSalonu();
  const { data, error } = await db
    .from("services")
    .select("id, name, category_id, active, sort_order")
    .eq("salon_id", salon.id)
    .order("sort_order")
    .order("name");
  if (error) throw new Error(error.message);
  return data;
}

export async function kategorileriGetir(): Promise<Kategori[]> {
  const { db } = await sahipSalonu();
  const { data, error } = await db.from("service_categories").select("id, name").order("sort");
  if (error) throw new Error(error.message);
  return data;
}

// Salonun berber fiyatları (fiyatı olmayan hizmeti o berber yapmaz).
export async function fiyatlariGetir(): Promise<Fiyat[]> {
  const { db, salon } = await sahipSalonu();
  const { data, error } = await db
    .from("barber_services")
    .select("barber_id, service_id, price")
    .eq("salon_id", salon.id);
  if (error) throw new Error(error.message);
  return data.map((f) => ({ ...f, price: Number(f.price) }));
}

// Salonun birlikte seçilemeyen hizmet çiftleri. Berber de okur: telefon randevusu formunda
// çakışan hizmet kilitlenir (çiftler zaten herkese açık; service_conflicts_public_select).
export async function cakismalariGetir(): Promise<Cakisma[]> {
  const { db, salon } = await panelSalonu();
  const { data, error } = await db.from("service_conflicts").select("service_a, service_b").eq("salon_id", salon.id);
  if (error) throw new Error(error.message);
  return data;
}

export type CalismaSaati = { id: string; barber_id: string; weekday: number; start_time: string; end_time: string };
export type Izin = { id: string; barber_id: string; period: string };

export async function saatleriGetir(berberIdleri: string[]) {
  const { db } = await panelSalonu();
  if (berberIdleri.length === 0) return { saatler: [] as CalismaSaati[], izinler: [] as Izin[] };
  const [s, i] = await Promise.all([
    db
      .from("working_hours")
      .select("id, barber_id, weekday, start_time, end_time")
      .in("barber_id", berberIdleri)
      .order("weekday")
      .order("start_time"),
    // Bitmiş izinler listelenmez.
    db
      .from("time_off")
      .select("id, barber_id, period")
      .in("barber_id", berberIdleri)
      .filter("period", "ov", `[${new Date().toISOString()},infinity)`)
      .order("created_at"),
  ]);
  if (s.error) throw new Error(s.error.message);
  if (i.error) throw new Error(i.error.message);
  return { saatler: s.data as CalismaSaati[], izinler: i.data as Izin[] };
}

export type PanelRandevu = {
  id: string;
  barber_id: string;
  service_id: string;
  starts_at: string;
  ends_at: string;
  status: "confirmed" | "cancelled" | "completed" | "no_show";
  source: "online" | "phone" | "walk_in";
  price: number | null;
  customer_name: string | null;
  customer_phone: string | null;
  hizmet: string;
  berber: string;
};

// Müşteri arama (denetim O9): müşteri iptal için salonu aradığında randevuyu bulmak için. Yalnız
// bugünden sonraki onaylı randevular. Rakam varsa telefonda (ör. son 4 hane), yoksa adda arar.
// Kapsam RLS'de: sahip salonun, berber yalnız kendi randevularını görür.
export type AramaSonucu = {
  id: string;
  barber_id: string;
  starts_at: string;
  customer_name: string | null;
  customer_phone: string | null;
  berber: string;
};
export async function randevuAra(sorgu: string, basIso: string, berberId: string | null): Promise<AramaSonucu[] | null> {
  const q = sorgu.trim().slice(0, 50);
  const rakam = q.replace(/\D/g, "");
  const ad = q.replace(/[^\p{L}\s'-]/gu, "").replace(/\s+/g, " ").trim();
  if (rakam.length < 3 && ad.length < 2) return null;
  const { db, salon } = await panelSalonu();
  let s = db
    .from("appointments")
    .select("id, barber_id, starts_at, customer_name, customer_phone, barbers(name)")
    .eq("salon_id", salon.id)
    .eq("status", "confirmed")
    .gte("starts_at", basIso)
    .order("starts_at")
    .limit(20);
  s = rakam.length >= 3 ? s.like("customer_phone", `%${rakam}%`) : s.ilike("customer_name", `%${ad}%`);
  if (berberId) s = s.eq("barber_id", berberId);
  const { data, error } = await s;
  if (error) throw new Error(error.message);
  type Satir = Omit<AramaSonucu, "berber"> & { barbers: { name: string } | null };
  return (data as unknown as Satir[]).map(({ barbers, ...r }) => ({ ...r, berber: barbers?.name ?? "" }));
}

export async function randevulariGetir(basIso: string, sonIso: string, berberId: string | null) {
  const { db, salon } = await panelSalonu();
  let q = db
    .from("appointments")
    .select(
      "id, barber_id, service_id, starts_at, ends_at, status, source, price, customer_name, customer_phone, appointment_services(name), barbers(name)",
    )
    .eq("salon_id", salon.id)
    .gte("starts_at", basIso)
    .lt("starts_at", sonIso)
    .order("starts_at");
  if (berberId) q = q.eq("barber_id", berberId);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  type Satir = Omit<PanelRandevu, "hizmet" | "berber"> & {
    appointment_services: { name: string }[] | null;
    barbers: { name: string } | null;
  };
  return (data as unknown as Satir[]).map(({ appointment_services, barbers, ...r }) => ({
    ...r,
    price: r.price === null ? null : Number(r.price),
    hizmet: (appointment_services ?? []).map((x) => x.name).sort().join(", "),
    berber: barbers?.name ?? "",
  })) satisfies PanelRandevu[];
}

// İşaretlenmemiş geçmiş randevu: bitmiş, son 7 gün içinde, durumu hâlâ "confirmed"
// (panel_mark_attendance ile aynı pencere). Berber yalnız kendisininkini sayar.
export async function isaretsizRandevular(berberId: string | null) {
  const { db, salon } = await panelSalonu();
  const simdi = new Date(simdiMs());
  let q = db
    .from("appointments")
    .select("id, starts_at", { count: "exact" })
    .eq("salon_id", salon.id)
    .eq("status", "confirmed")
    .lte("ends_at", simdi.toISOString())
    .gt("ends_at", new Date(simdi.getTime() - 7 * 86_400_000).toISOString())
    .order("starts_at")
    .limit(1);
  if (berberId) q = q.eq("barber_id", berberId);
  const { data, count, error } = await q;
  if (error) throw new Error(error.message);
  return { sayi: count ?? 0, ilk: data?.[0] ? { id: data[0].id as string, starts_at: data[0].starts_at as string } : null };
}

// Berber başına kesim sayacı: "geldi" (completed) randevular, starts_at'a göre.
// Kişisel veri çekilmez, yalnız count (head). Dönem sınırları ISO (salon saatine göre hesaplanmış).
export type KesimDonemleri = { haftaBasi: string; oncekiHaftaBasi: string; ayBasi: string; oncekiAyBasi: string; simdi: string };
export type KesimSayisi = { berberId: string; hafta: number; oncekiHafta: number; ay: number; oncekiAy: number };

export async function kesimSayaci(berberIdleri: string[], d: KesimDonemleri): Promise<KesimSayisi[]> {
  const { db, salon } = await panelSalonu();
  const say = async (berberId: string, bas: string, son: string) => {
    const { count, error } = await db
      .from("appointments")
      .select("id", { count: "exact", head: true })
      .eq("salon_id", salon.id)
      .eq("barber_id", berberId)
      .eq("status", "completed")
      .gte("starts_at", bas)
      .lt("starts_at", son);
    if (error) throw new Error(error.message);
    return count ?? 0;
  };
  return Promise.all(
    berberIdleri.map(async (berberId) => {
      const [hafta, oncekiHafta, ay, oncekiAy] = await Promise.all([
        say(berberId, d.haftaBasi, d.simdi),
        say(berberId, d.oncekiHaftaBasi, d.haftaBasi),
        say(berberId, d.ayBasi, d.simdi),
        say(berberId, d.oncekiAyBasi, d.ayBasi),
      ]);
      return { berberId, hafta, oncekiHafta, ay, oncekiAy };
    }),
  );
}

// Güne özel düzenleme: berberin o günle kesişen izinleri ve dolu randevu aralıkları.
export type EkSaat = { id: string; start_time: string; end_time: string };

// Takvim ızgarası için güne özel ek saatler (ilk..son gün dahil, salon saatiyle YYYY-MM-DD).
export async function ekSaatleriGetir(berberIdleri: string[], ilk: string, son: string) {
  if (berberIdleri.length === 0) return [];
  const { db } = await panelSalonu();
  const { data, error } = await db
    .from("hours_overrides")
    .select("barber_id, day, start_time, end_time")
    .in("barber_id", berberIdleri)
    .gte("day", ilk)
    .lte("day", son);
  if (error) throw new Error(error.message);
  return data as { barber_id: string; day: string; start_time: string; end_time: string }[];
}

// gun: salon saatiyle YYYY-MM-DD (güne özel ek saatler, migration 45).
export async function gunDurumu(berberId: string, gun: string, basIso: string, sonIso: string) {
  const { db } = await panelSalonu();
  const [i, r, e] = await Promise.all([
    db
      .from("time_off")
      .select("id, barber_id, period")
      .eq("barber_id", berberId)
      .filter("period", "ov", `[${basIso},${sonIso})`),
    db
      .from("appointments")
      .select("starts_at, ends_at")
      .eq("barber_id", berberId)
      .neq("status", "cancelled")
      .lt("starts_at", sonIso)
      .gt("ends_at", basIso),
    db.from("hours_overrides").select("id, start_time, end_time").eq("barber_id", berberId).eq("day", gun).order("start_time"),
  ]);
  if (i.error) throw new Error(i.error.message);
  if (r.error) throw new Error(r.error.message);
  if (e.error) throw new Error(e.error.message);
  return {
    izinler: i.data as Izin[],
    randevular: r.data as { starts_at: string; ends_at: string }[],
    ekSaatler: e.data as EkSaat[],
  };
}
