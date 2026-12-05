import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { anonIstemci, yetkiliIstemci } from "@/lib/supabase/sunucu";
import type { Fiyat } from "@/lib/fiyat";
import type { Cakisma } from "@/lib/cakisma";
import { fotoAdresi, salonFotoAdresi } from "@/lib/foto";
import { gunAnahtari } from "@/lib/zaman";

export type Salon = {
  id: string;
  slug: string;
  name: string;
  address: string | null;
  phone: string | null;
  city: string;
  timezone: string;
  booking_horizon_days: number;
  notice: string | null;
  about: string | null;
  maps_url: string | null; // Google Haritalar paylaşım linki (migration 23; yalnız izinli alan adları)
  cover_path: string | null; // ayrı kapak fotoğrafı (migration 37); yoksa galerinin ilk fotoğrafı
};
export type Hizmet = { id: string; name: string; category_id: number };
export type Kategori = { id: number; name: string };
export type Berber = { id: string; name: string; photo_path: string | null; title: string | null };
// Salonun haftalık açık saatleri (weekday: 1 = Pazartesi ... 7 = Pazar; "HH:MM:SS")
export type SalonSaati = { weekday: number; opens: string; closes: string };

// Salon vitrini (salon, berber, hizmet, fiyat, saatler) önbellekten gelir: Supabase'e her
// ziyarette gidilmez. Panelde her kayıt bu etiketi temizler (panel/actions.ts tamam());
// Supabase'de elle yapılan değişiklik en geç birkaç dakikada görünür. Boş saatler önbelleğe girmez.
export const SALON_ETIKETI = "salon-verisi";
// Puan verilince temizlenir (actions.ts puanVer). Salon ortalaması/kartlar (F7) bu etiketi taşır.
export const PUAN_ETIKETI = "puan-verisi";

export const SALON_ALANLARI = "id, slug, name, address, phone, city, timezone, booking_horizon_days, notice, about, maps_url, cover_path";

export async function salonlariGetir(): Promise<Salon[]> {
  "use cache";
  cacheTag(SALON_ETIKETI);
  cacheLife("minutes");
  const { data, error } = await anonIstemci()
    .from("salons")
    .select(SALON_ALANLARI)
    .eq("active", true)
    .order("name");
  if (error) throw error;
  return data;
}

// Aylık podyum (F6, migration 22 monthly_podium). Yalnız aylık anlık görüntüyle değişir.
export const PODYUM_ETIKETI = "podyum-verisi";

// Ana sayfa salon kartı (F5, migration 21 salon_cards; F6 migration 22 puan alanları). kartFoto
// yalnız sahip seçimi + sahibin ve berberin kendi güncel kart onayı + aktif berber + fotoğraf varsa
// dolu; yoksa null (madalyon). puanOrt/puanSayisi: son 12 ay, tekil telefon; en az 5 tekil puan
// yoksa ikisi de null ("Yeni"). Veritabanında günlük yenilenir (salon_rating_stats, 03:40 İstanbul). Onay geri çekilince/berber pasife alınınca panel eylemleri tamam()
// ile SALON_ETIKETI'ni, puan verilince puanVer PUAN_ETIKETI'ni temizler.
export type SalonKarti = {
  id: string;
  slug: string;
  name: string;
  city: string;
  address: string | null;
  kartFoto: string | null;
  logo: string | null; // salon logosu (baloncuk; yoksa kartFoto)
  puanOrt: number | null;
  puanSayisi: number | null;
};

export async function salonKartlariGetir(): Promise<SalonKarti[]> {
  "use cache";
  cacheTag(SALON_ETIKETI, PUAN_ETIKETI);
  // Kısa ömür (KVKK): panel dışında düşen onay (ör. Supabase'de elle değişiklik) en geç birkaç
  // dakikada karttan kalksın. stale en az 30 sn olabilir (cacheLife rehberi); expire > revalidate.
  cacheLife({ stale: 30, revalidate: 30, expire: 300 });
  const { data, error } = await anonIstemci().rpc("salon_cards");
  if (error) throw error;
  type Satir = {
    id: string;
    slug: string;
    name: string;
    city: string;
    address: string | null;
    card_photo_path: string | null;
    avg_stars: number | string | null;
    n: number | null;
    logo_path?: string | null;
  };
  return ((data ?? []) as Satir[]).map((s) => ({
    id: s.id,
    slug: s.slug,
    name: s.name,
    city: s.city,
    address: s.address,
    kartFoto: fotoAdresi(s.card_photo_path),
    logo: s.logo_path ? salonFotoAdresi(s.logo_path) : null,
    puanOrt: s.avg_stars == null ? null : Number(s.avg_stars),
    puanSayisi: s.n ?? null,
  }));
}

// Geçen takvim ayının anahtarı (Europe/Istanbul): "YYYY-MM-01". Podyumun önbellek anahtarı için;
// Date önbellekli fonksiyonun DIŞINDA (connection() sonrası) hesaplanıp podyumGetir'e geçirilir.
export function gecenAyAnahtari(simdi: Date): string {
  const [y, m] = gunAnahtari(simdi, "Europe/Istanbul").split("-").map(Number);
  const gy = m === 1 ? y - 1 : y;
  const gm = m === 1 ? 12 : m - 1;
  return `${gy}-${String(gm).padStart(2, "0")}-01`;
}

// Podyum satırı: geçen ayın (İstanbul) dondurulmuş sıralamasından bugün aktif salonların ilk 3'ü.
// ortalama 1 ondalık, n tekil puan sayısı, ay "YYYY-MM-01" (başlık: "Kasım 2026'nın ...").
export type PodyumSatiri = {
  id: string;
  slug: string;
  name: string;
  city: string;
  sira: number;
  ortalama: number;
  n: number;
  ay: string;
};

// sehir boş/null = tüm iller (genel ilk 3); dolu = o ilin ilk 3'ü. ay (gecenAyAnahtari) verilirse
// önbellek anahtarına girer: ay değişince yeni girdi oluşur; dönen satırların ayı bununla
// uyuşmazsa (görüntü henüz yazılmamış) boş sayılır. Boş sonuç kısa (minutes), dolu sonuç uzun
// (days) önbelleklenir: ay başında görüntü yazılmadan gelen istek boşu günlerce tutmasın (plan 3.3).
export async function podyumGetir(sehir?: string | null, ay?: string): Promise<PodyumSatiri[]> {
  "use cache";
  // SALON_ETIKETI: salon pasife alınınca/adı değişince podyum da hemen yenilensin.
  cacheTag(PODYUM_ETIKETI, SALON_ETIKETI);
  const { data, error } = await anonIstemci().rpc("monthly_podium", { p_city: sehir || null });
  if (error) throw error;
  type Satir = {
    id: string;
    slug: string;
    name: string;
    city: string;
    sira: number;
    ortalama: number | string;
    n: number;
    ay: string;
  };
  const satirlar = ((data ?? []) as Satir[])
    .filter((s) => !ay || s.ay === ay)
    .map((s) => ({
      id: s.id,
      slug: s.slug,
      name: s.name,
      city: s.city,
      sira: s.sira,
      ortalama: Number(s.ortalama),
      n: s.n,
      ay: s.ay,
    }));
  if (satirlar.length === 0) {
    cacheLife("minutes");
    return [];
  }
  cacheLife("days");
  return satirlar;
}

export type SalonVerisi = {
  salon: Salon;
  kategoriler: Kategori[];
  hizmetler: Hizmet[];
  berberler: Berber[];
  fiyatlar: Fiyat[];
  cakismalar: Cakisma[];
  saatler: SalonSaati[];
  fotolar: string[];
};

// Herkese açık salon sayfası (salonGetir) ve panel önizlemesi (lib/panel.ts salonOnizlemeGetir) aynı
// kuralla kurulur: yalnız aktif berber ve hizmetin fiyatı sayılır, hiçbir berberin yapmadığı hizmet
// listelenmez. Girdideki berber ve hizmet listeleri yalnız aktif olanlardır.
export function salonVerisiKur(p: {
  salon: Salon;
  kategoriler: Kategori[];
  hizmetler: Hizmet[];
  berberler: Berber[];
  fiyatlar: { barber_id: string; service_id: string; price: number | string }[];
  cakismalar: Cakisma[];
  saatler: SalonSaati[];
  fotolar: { path: string }[];
}): SalonVerisi {
  const berberIdleri = new Set(p.berberler.map((x) => x.id));
  const hizmetIdleri = new Set(p.hizmetler.map((x) => x.id));
  const fiyatlar = p.fiyatlar
    .filter((x) => berberIdleri.has(x.barber_id) && hizmetIdleri.has(x.service_id))
    .map((x) => ({ barber_id: x.barber_id, service_id: x.service_id, price: Number(x.price) }));
  const yapilan = new Set(fiyatlar.map((x) => x.service_id));
  return {
    salon: p.salon,
    kategoriler: p.kategoriler,
    hizmetler: p.hizmetler.filter((x) => yapilan.has(x.id)),
    berberler: p.berberler,
    fiyatlar,
    cakismalar: p.cakismalar,
    saatler: p.saatler,
    fotolar: p.fotolar.map((x) => x.path),
  };
}

// Tarayıcı botları (/.env, /wp-admin…) salon adresi gibi görünür. Bilinmeyen adreste salonGetir
// çağrılmaz (her adres ayrı "use cache" girdisi = bir KV yazımı); sayfa da connection() ile
// önbellek dışı 404 döner (vinext ISR 404'ü de html+rsc olarak KV'ye yazar). Ücretsiz KV günde
// 1000 yazım sınırlı; 2026-12-05'te bir tarayıcı ~300 adresle sınırı doldurdu. Liste salonlariGetir
// önbelleğinden gelir (tek girdi), slug biçimi veritabanı kuralıyla aynı (migration 1).
const SLUG_BICIMI = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export async function salonVarMi(slug: string): Promise<boolean> {
  if (slug.length > 60 || !SLUG_BICIMI.test(slug)) return false;
  return (await salonlariGetir()).some((s) => s.slug === slug);
}

export async function salonGetir(slug: string): Promise<SalonVerisi | null> {
  "use cache";
  cacheTag(SALON_ETIKETI);
  cacheLife("minutes");
  const db = anonIstemci();
  const { data: salon, error } = await db
    .from("salons")
    .select(SALON_ALANLARI)
    .eq("slug", slug)
    .eq("active", true)
    .maybeSingle();
  if (error) throw error;
  if (!salon) return null;

  const [h, b, k, c, s, g] = await Promise.all([
    db
      .from("services")
      .select("id, name, category_id")
      .eq("salon_id", salon.id)
      .eq("active", true)
      .order("sort_order")
      .order("name"),
    db
      .from("barbers")
      .select("id, name, photo_path, title")
      .eq("salon_id", salon.id)
      .eq("active", true)
      .order("sort_order")
      .order("name"),
    db.from("service_categories").select("id, name").order("sort"),
    db.from("service_conflicts").select("service_a, service_b").eq("salon_id", salon.id),
    db.rpc("salon_hours", { p_salon_id: salon.id }),
    // Salon fotoğrafları (migration 30): RLS yalnız aktif salonunkileri gösterir.
    db.from("salon_photos").select("path").eq("salon_id", salon.id).order("sort_order").order("id"),
  ]);
  if (g.error) throw g.error;
  if (s.error) throw s.error;
  if (h.error) throw h.error;
  if (c.error) throw c.error;
  if (b.error) throw b.error;
  if (k.error) throw k.error;
  // RLS: yalnız aktif berber + aktif hizmet fiyatları görünür. Anon yalnız barber_id, service_id ve
  // price sütunlarını okuyabilir (migration 6); salon_id ile süzmek "permission denied" verir.
  const f = h.data.length
    ? await db
        .from("barber_services")
        .select("barber_id, service_id, price")
        .in("service_id", h.data.map((x) => x.id))
    : { data: [], error: null };
  if (f.error) throw f.error;
  return salonVerisiKur({
    salon,
    kategoriler: k.data,
    hizmetler: h.data,
    berberler: b.data,
    fiyatlar: f.data,
    cakismalar: c.data,
    saatler: (s.data ?? []) as SalonSaati[],
    fotolar: g.data,
  });
}

export type RandevuDetay = {
  appointment_id: string;
  salon_name: string;
  salon_slug: string;
  salon_address: string | null;
  salon_phone: string | null;
  salon_timezone: string;
  service_id: string;
  service_ids: string[];
  service_name: string; // randevudaki hizmetler, virgülle
  barber_id: string;
  barber_name: string;
  price: number | null;
  starts_at: string;
  ends_at: string;
  status: "confirmed" | "cancelled" | "completed" | "no_show";
  customer_name: string | null;
  changeable: boolean;
  // Puan durumu (migration 20, m25). rate_until null = puanlanamaz; can_rate = pencere açık ve puan
  // yok; edits_left m25 sonrası hep 0 (puanlanamazsa null), arayüz kullanmaz.
  attendance_marked_at: string | null;
  my_stars: number | null;
  rate_until: string | null;
  edits_left: number | null;
  can_rate: boolean;
};

// Yönetim jetonuyla randevu (jeton = erişim yetkisi). Yalnız sunucuda.
export async function randevuDetayGetir(jeton: string): Promise<RandevuDetay | null> {
  if (!/^[0-9a-f]{64}$/.test(jeton)) return null;
  const { data, error } = await yetkiliIstemci().rpc("get_appointment_by_token", { p_token: jeton });
  if (error) throw error;
  return (data as RandevuDetay[])[0] ?? null;
}
