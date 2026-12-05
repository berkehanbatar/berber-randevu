"use server";

// Ortak kural actions.ts başındaki gibi: her action oturumu ve sahipliği kendisi doğrular, yetkiyi
// RLS ve panel_* RPC'leri uygular; buradaki kontroller girdi temizliği içindir.

import { panelOturumu, sahipSalonu } from "@/lib/panel";
import { metin, FOTO_ONAY_SURUMU, SALON_FOTO_ONAY_SURUMU } from "@/lib/metinler";
import { FOTO_EN_COK_BAYT, FOTO_KOVA, SALON_FOTO_EN_COK_BAYT, SALON_FOTO_KOVA } from "@/lib/foto";
export type { Durum } from "./eylem-ortak";
import { type Durum, dbHatasi, fotoyuKaldir, hata, kimlik, tamam, yazi } from "./eylem-ortak";
// ------------------------------------------------------------------ berber fotoğrafı
// Dosya tarayıcıda kare kırpılıp yeniden çizilir (EXIF gider). Burada yalnız boyut ve
// dosya imzası denetlenir. Sıra: yeni dosyayı yükle → photo_path → eskisini sil.
function fotoTuru(b: Uint8Array): "webp" | "jpg" | null {
  const ascii = (i: number, n: number) => String.fromCharCode(...b.subarray(i, i + n));
  if (b.length > 12 && ascii(0, 4) === "RIFF" && ascii(8, 4) === "WEBP") return "webp";
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpg";
  return null;
}

async function fotoBerberi(fd: FormData) {
  const { db, salon } = await sahipSalonu();
  const id = kimlik(fd, "berber");
  if (!id) return { db, salon, berber: null };
  const { data } = await db
    .from("barbers")
    .select("id, photo_path")
    .eq("id", id)
    .eq("salon_id", salon.id)
    .maybeSingle();
  return { db, salon, berber: data as { id: string; photo_path: string | null } | null };
}

export async function berberFotoKaydet(_o: Durum, fd: FormData): Promise<Durum> {
  if (yazi(fd, "onay") !== "1") return hata("PHOTO_CONSENT");
  const dosya = fd.get("foto");
  if (!(dosya instanceof Blob) || dosya.size === 0 || dosya.size > FOTO_EN_COK_BAYT) return hata("PHOTO_INVALID");
  const baytlar = new Uint8Array(await dosya.arrayBuffer());
  const tur = fotoTuru(baytlar);
  if (!tur) return hata("PHOTO_INVALID");

  const { db, salon, berber } = await fotoBerberi(fd);
  if (!berber) return hata("NOT_OWNER");
  const yol = `${salon.id}/${berber.id}/${crypto.randomUUID().replaceAll("-", "")}.${tur}`;
  const kova = db.storage.from(FOTO_KOVA);
  const yukle = await kova.upload(yol, baytlar, {
    contentType: tur === "webp" ? "image/webp" : "image/jpeg",
    cacheControl: "86400", // kaldırılan fotoğraf önbellekte en çok 1 gün kalsın
    upsert: false,
  });
  if (yukle.error) return hata("GENEL");
  const { kullaniciId } = await panelOturumu();
  const { data, error } = await db
    .from("barbers")
    .update({
      photo_path: yol,
      photo_consent_at: new Date().toISOString(),
      photo_consent_version: FOTO_ONAY_SURUMU,
      photo_consent_by: kullaniciId,
    })
    .eq("id", berber.id)
    .select("id");
  if (error || !data?.length) {
    await kova.remove([yol]); // yetim dosya kalmasın
    return error ? dbHatasi(error) : hata("NOT_OWNER");
  }
  if (berber.photo_path && (await kova.remove([berber.photo_path])).error) {
    console.error("eski kuaför fotoğrafı silinemedi (yetim dosya):", berber.id);
  }
  return tamam();
}

export async function berberFotoSil(_o: Durum, fd: FormData): Promise<Durum> {
  const { db, berber } = await fotoBerberi(fd);
  if (!berber) return hata("NOT_OWNER");
  const error = await fotoyuKaldir(db, berber);
  return error ? dbHatasi(error) : tamam();
}

// ------------------------------------------------------------------ salon fotoğrafları
// Migration 30. Dosya tarayıcıda küçültülüp yeniden çizilir (EXIF gider); burada boyut ve imza
// denetlenir. Sıra: dosyayı yükle → satırı ekle (8 sınırı DB'de) → hata olursa dosyayı sil.
export async function salonFotoEkle(_o: Durum, fd: FormData): Promise<Durum> {
  // Beyan: "yok" (fotoğrafta kimse yok) ya da "var" (kişi bilgilendirildi, onay verdi). Sürüme eklenir.
  const kisi = yazi(fd, "kisi");
  if (kisi !== "yok" && kisi !== "var") return hata("SALON_PHOTO_CONSENT");
  const dosya = fd.get("foto");
  if (!(dosya instanceof Blob) || dosya.size === 0 || dosya.size > SALON_FOTO_EN_COK_BAYT) return hata("PHOTO_INVALID");
  const baytlar = new Uint8Array(await dosya.arrayBuffer());
  const tur = fotoTuru(baytlar);
  if (!tur) return hata("PHOTO_INVALID");

  const { db, salon } = await sahipSalonu();
  const { kullaniciId } = await panelOturumu();
  const { data: son } = await db
    .from("salon_photos")
    .select("sort_order")
    .eq("salon_id", salon.id)
    .order("sort_order", { ascending: false })
    .limit(1);
  const sira = Math.min(1000, (son?.[0]?.sort_order ?? -1) + 1);
  const yol = `${salon.id}/${crypto.randomUUID().replaceAll("-", "")}.${tur}`;
  const kova = db.storage.from(SALON_FOTO_KOVA);
  const yukle = await kova.upload(yol, baytlar, {
    contentType: tur === "webp" ? "image/webp" : "image/jpeg",
    cacheControl: "300", // kaldırılan fotoğraf önbellekte en çok 5 dakika kalsın
    upsert: false,
  });
  if (yukle.error) return hata("GENEL");
  const { error } = await db.from("salon_photos").insert({
    salon_id: salon.id,
    path: yol,
    sort_order: sira,
    consent_version: `${SALON_FOTO_ONAY_SURUMU}:kisi-${kisi}`,
    consent_by: kullaniciId,
  });
  if (error) {
    await kova.remove([yol]); // yetim dosya kalmasın
    return dbHatasi(error);
  }
  return tamam(metin.salonFoto.eklendi);
}

// ------------------------------------------------------------------ salon logosu
// Migration 37. Tarayıcıda en çok 512 px'e küçültülüp yeniden çizilir (webp, şeffaflık korunur).
// Sıra: yeni dosyayı yükle → logo_path → eskisini sil (hata olursa yeni dosya silinir).
// Salon logosu ve kapak fotoğrafı (migration 37): salons.logo_path / cover_path, dosya
// salon-photos kovasında <salon_id>/<logo|cover><32 hex>.<webp|jpg>.
const GORSEL = {
  logo: { sutun: "logo_path", onEk: "logo", m: () => metin.salonLogo },
  kapak: { sutun: "cover_path", onEk: "cover", m: () => metin.salonKapak },
} as const;
type GorselTuru = keyof typeof GORSEL;

async function gorselKaydet(cesit: GorselTuru, fd: FormData): Promise<Durum> {
  const { sutun, onEk, m } = GORSEL[cesit];
  const dosya = fd.get("gorsel");
  if (!(dosya instanceof Blob) || dosya.size === 0 || dosya.size > SALON_FOTO_EN_COK_BAYT) return hata("PHOTO_INVALID");
  const baytlar = new Uint8Array(await dosya.arrayBuffer());
  const tur = fotoTuru(baytlar);
  if (!tur) return hata("PHOTO_INVALID");

  const { db, salon } = await sahipSalonu();
  const { data: eski } = await db.from("salons").select(sutun).eq("id", salon.id).single();
  const yol = `${salon.id}/${onEk}${crypto.randomUUID().replaceAll("-", "")}.${tur}`;
  const kova = db.storage.from(SALON_FOTO_KOVA);
  const yukle = await kova.upload(yol, baytlar, {
    contentType: tur === "webp" ? "image/webp" : "image/jpeg",
    cacheControl: "300",
    upsert: false,
  });
  if (yukle.error) return hata("GENEL");
  const { error } = await db.from("salons").update({ [sutun]: yol }).eq("id", salon.id);
  if (error) {
    await kova.remove([yol]); // yetim dosya kalmasın
    return dbHatasi(error);
  }
  const eskiYol = (eski as Record<string, string | null> | null)?.[sutun];
  if (eskiYol) await kova.remove([eskiYol]);
  return tamam(m().kaydedildi);
}

async function gorselSil(cesit: GorselTuru): Promise<Durum> {
  const { sutun, m } = GORSEL[cesit];
  const { db, salon } = await sahipSalonu();
  const { data } = await db.from("salons").select(sutun).eq("id", salon.id).single();
  const yol = (data as Record<string, string | null> | null)?.[sutun];
  if (!yol) return tamam(m().kaldirildi);
  const { error } = await db.from("salons").update({ [sutun]: null }).eq("id", salon.id);
  if (error) return dbHatasi(error);
  await db.storage.from(SALON_FOTO_KOVA).remove([yol]);
  return tamam(m().kaldirildi);
}

export async function salonLogoKaydet(_o: Durum, fd: FormData): Promise<Durum> {
  return gorselKaydet("logo", fd);
}
export async function salonLogoSil(): Promise<Durum> {
  return gorselSil("logo");
}
export async function salonKapakKaydet(_o: Durum, fd: FormData): Promise<Durum> {
  return gorselKaydet("kapak", fd);
}
export async function salonKapakSil(): Promise<Durum> {
  return gorselSil("kapak");
}

export async function salonFotoSil(_o: Durum, fd: FormData): Promise<Durum> {
  const { db, salon } = await sahipSalonu();
  const id = kimlik(fd, "foto");
  if (!id) return hata("INVALID_INPUT");
  const { data, error } = await db
    .from("salon_photos")
    .delete()
    .eq("id", id)
    .eq("salon_id", salon.id)
    .select("path");
  if (error) return dbHatasi(error);
  if (!data?.length) return hata("NOT_OWNER");
  const r = await db.storage.from(SALON_FOTO_KOVA).remove([data[0].path]);
  if (r.error) console.error("salon fotoğrafı silinemedi (yetim dosya):", id);
  return tamam(metin.salonFoto.kaldirildi);
}

// Fotoğrafı bir öne/arkaya taşır: komşusuyla sıra değiştirir, sonra tüm sırayı 0..n-1 yazar.
export async function salonFotoTasi(_o: Durum, fd: FormData): Promise<Durum> {
  const { db, salon } = await sahipSalonu();
  const id = kimlik(fd, "foto");
  const yon = yazi(fd, "yon");
  if (!id || (yon !== "once" && yon !== "sonra" && yon !== "kapak")) return hata("INVALID_INPUT");
  const { data, error } = await db
    .from("salon_photos")
    .select("id")
    .eq("salon_id", salon.id)
    .order("sort_order")
    .order("created_at");
  if (error) return dbHatasi(error);
  const ids = data.map((x) => x.id as string);
  const i = ids.indexOf(id);
  if (yon === "kapak") {
    // Kapak = ilk fotoğraf: seçilen başa alınır, diğerlerinin sırası korunur
    if (i <= 0) return hata("INVALID_INPUT");
    ids.splice(i, 1);
    ids.unshift(id);
  } else {
    const j = yon === "once" ? i - 1 : i + 1;
    if (i < 0 || j < 0 || j >= ids.length) return hata("INVALID_INPUT");
    [ids[i], ids[j]] = [ids[j]!, ids[i]!];
  }
  for (const [sira, fid] of ids.entries()) {
    const { error: e } = await db.from("salon_photos").update({ sort_order: sira }).eq("id", fid).eq("salon_id", salon.id);
    if (e) return dbHatasi(e);
  }
  return tamam();
}
