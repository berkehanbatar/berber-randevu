"use server";

import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { KISA_OTURUM_CEREZI } from "@/lib/supabase/oturum-suresi";
import { refresh, updateTag } from "next/cache";
import { panelOturumu, panelSalonu, sahipSalonu, uyelikDurumu } from "@/lib/panel";
import { oturumIstemcisi } from "@/lib/supabase/oturum";
import { yetkiliIstemci } from "@/lib/supabase/sunucu";
import { PODYUM_ETIKETI, SALON_ETIKETI } from "@/lib/veri";
import { haritaLinkiGecerli } from "@/lib/harita-linki";
import {
  metin,
  hataMetni,
  AYDINLATMA_SURUMU,
  SOZLU_ONAY_SURUMU,
  FOTO_ONAY_SURUMU,
  KART_FOTO_ONAY_SURUMU,
  SALON_FOTO_ONAY_SURUMU,
} from "@/lib/metinler";
import { gecerliGun, gunBaslangici, gunEkle, telefonuNormalle } from "@/lib/zaman";
import { BALONCUK_DK, BALONCUK_SAYISI, baloncuklariAraliga } from "@/lib/saatler";
import { EN_COK_HIZMET } from "@/lib/fiyat";
import { varsayilanCakisanlar } from "@/lib/cakisma";
import { FOTO_EN_COK_BAYT, FOTO_KOVA, SALON_FOTO_EN_COK_BAYT, SALON_FOTO_KOVA } from "@/lib/foto";
import { girisKimligi } from "@/lib/kullanici-adi";

// Her action oturumu ve sahipliği kendisi doğrular (doğrudan POST ile çağrılabilir).
// Yetkiyi asıl RLS ve panel_* RPC'leri uygular; buradaki kontroller girdi temizliği içindir.

export type Durum = { ok: boolean; mesaj: string } | null;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SAAT = /^([01]\d|2[0-3]):[0-5]\d$/;

const yazi = (fd: FormData, ad: string) => {
  const v = fd.get(ad);
  return typeof v === "string" ? v.trim() : "";
};
const kimlik = (fd: FormData, ad: string) => {
  const v = yazi(fd, ad);
  return UUID.test(v) ? v : null;
};
const hata = (kod: string): Durum => ({ ok: false, mesaj: hataMetni(kod) });
const tamam = (mesaj: string = metin.panel.kaydedildi): Durum => {
  updateTag(SALON_ETIKETI); // salon vitrini önbelleği (lib/veri.ts)
  refresh();
  return { ok: true, mesaj };
};
// Takvim (randevu) değişikliği: randevular vitrin önbelleğinde değil (boş saatler canlı sorgulanır),
// tüm salonların önbelleğini temizlemeye gerek yok; yalnız panel sayfası yenilenir.
const takvimTamam = (mesaj: string): Durum => {
  refresh();
  return { ok: true, mesaj };
};
// Postgres hata kodları: 23P01 çakışma (EXCLUDE), 23514 CHECK ihlali; P0001 bizim kodlarımız
function dbHatasi(e: { code?: string; message?: string }): Durum {
  if (e.code === "23P01") return hata("OVERLAP");
  if (e.code === "23514" || e.code === "22007" || e.code === "22P02" || e.code === "23503") return hata("INVALID_INPUT");
  if (e.code === "P0001" && /^[A-Z_]+$/.test(e.message ?? "")) return hata(e.message!);
  return hata("GENEL");
}

// ------------------------------------------------------------------ oturum
export async function girisYap(_o: Durum, fd: FormData): Promise<Durum> {
  // Küçük harf + yalnız ASCII: deneme sayacı aynı hesabı her yazımda aynı sayar.
  // "@" yoksa kullanıcı adı (yönetici): iç adrese çevrilir (lib/kullanici-adi.ts).
  const eposta = girisKimligi(yazi(fd, "eposta").slice(0, 254)) ?? "";
  const sifre = (fd.get("sifre") as string | null)?.slice(0, 200) ?? "";
  const m = metin.panel.giris;
  if (!eposta || !sifre || !/^[!-~]+@[!-~]+$/.test(eposta)) return { ok: false, mesaj: m.hatali };
  // Turnstile jetonunu Supabase Auth doğrular (Auth > Attack Protection > CAPTCHA açık olmalı):
  // böylece Supabase'in giriş adresine doğrudan gelen istekler de CAPTCHA'sız geçemez.
  // Jeton tek kullanımlık olduğu için burada ayrıca siteverify çağrılmaz.
  const captchaToken = yazi(fd, "turnstile");
  if (!captchaToken || captchaToken.length > 2048) return { ok: false, mesaj: m.dogrulama };

  // Deneme sınırı (migration 14): kilitliyken doğru şifre de denenmez.
  const admin = yetkiliIstemci();
  const { data: kalan, error: e1 } = await admin.rpc("login_lock_seconds", { p_email: eposta });
  if (e1) return { ok: false, mesaj: metin.hata.GENEL };
  if ((kalan as number) > 0) return { ok: false, mesaj: m.kilitli(Math.ceil((kalan as number) / 60)) };

  // "Oturumu açık tut" işaretsizse çerezler tarayıcı kapanınca silinir (lib/supabase/oturum-suresi.ts).
  const kisa = fd.get("hatirla") !== "on";
  const depo = await cookies();
  if (kisa) depo.set(KISA_OTURUM_CEREZI, "1", { httpOnly: true, sameSite: "lax", path: "/", secure: process.env.NODE_ENV === "production" });
  else depo.delete(KISA_OTURUM_CEREZI);
  const db = await oturumIstemcisi(kisa);
  const { error } = await db.auth.signInWithPassword({ email: eposta, password: sifre, options: { captchaToken } });
  if (error?.code === "captcha_failed") return { ok: false, mesaj: m.dogrulama }; // deneme sayılmaz
  // Yalnız yanlış kimlik bilgisi sayılır; Supabase/ağ hatası hesabı kilitlemesin.
  if (!error || error.code === "invalid_credentials") {
    const { error: e2 } = await admin.rpc("login_record", { p_email: eposta, p_success: !error });
    if (e2) console.error("[giris] deneme sayacı yazılamadı", e2.code); // e-posta loglanmaz
  }
  if (error) return { ok: false, mesaj: m.hatali };
  redirect("/panel");
}

export async function cikisYap() {
  const db = await oturumIstemcisi();
  await db.auth.signOut();
  (await cookies()).delete(KISA_OTURUM_CEREZI);
  redirect("/panel/giris");
}

// ------------------------------------------------------------------ salonu sil
// Migration 38. Yalnız sahibin kendisi (yönetici destek erişiminde olmaz; RPC de owner_id ister).
export async function salonSilmeIste(_o: Durum, fd: FormData): Promise<Durum> {
  const h = { ok: false, mesaj: metin.panel.salonSil.hata };
  if (yazi(fd, "anladim") !== "1") return h;
  // Üyeliği dolan salonun sahibi paneli açamaz (sahipSalonu yönlendirir); onun dışında
  // yönetici destek erişimiyle silme istenemez. RPC zaten yalnız kendi salonunu siler.
  const db = await oturumIstemcisi();
  if (!(await uyelikDurumu(db))?.lapsed && (await sahipSalonu()).yoneticiBitis) return h;
  const { error } = await db.rpc("salon_delete_request");
  if (error) return h;
  updateTag(SALON_ETIKETI);
  updateTag(PODYUM_ETIKETI);
  redirect("/panel/silinecek");
}

// Silme bekleyen salonun paneli kapalı (panelOturumu buraya yönlendirir), bu yüzden doğrudan oturumla.
export async function salonSilmeIptal() {
  const db = await oturumIstemcisi();
  const { error } = await db.rpc("salon_delete_cancel");
  if (error) redirect("/panel/silinecek?hata=1");
  updateTag(SALON_ETIKETI);
  updateTag(PODYUM_ETIKETI);
  redirect("/panel");
}

// ------------------------------------------------------------------ berberler
export async function berberKaydet(_o: Durum, fd: FormData): Promise<Durum> {
  const { db, salon } = await sahipSalonu();
  // Satır sonu/sekme tek boşluğa iner: ad .ics ve bildirim metinlerine olduğu gibi girer.
  const ad = yazi(fd, "ad").replace(/\s+/g, " ");
  if (ad.length < 2 || ad.length > 60) return hata("INVALID_NAME");
  const id = kimlik(fd, "id");
  const sira = Number(yazi(fd, "sira") || 0);
  const s = Number.isInteger(sira) && Math.abs(sira) < 1000 ? sira : 0;
  // Unvan yalnız düzenleme formunda gelir; boş bırakılırsa kaldırılır.
  const unvan = fd.has("unvan") ? yazi(fd, "unvan").replace(/\s+/g, " ") || null : undefined;
  if (unvan && unvan.length > 40) return hata("INVALID_INPUT");
  const q = id
    ? db.from("barbers").update({ name: ad, sort_order: s, ...(unvan !== undefined && { title: unvan }) }).eq("id", id).select("id")
    : db.from("barbers").insert({ salon_id: salon.id, name: ad, sort_order: s }).select("id");
  const { data, error } = await q;
  if (error) return dbHatasi(error);
  if (!data?.length) return hata("NOT_OWNER");
  return tamam();
}

export async function berberAktiflik(_o: Durum, fd: FormData): Promise<Durum> {
  const { db, salon, yoneticiBitis } = await sahipSalonu();
  const id = kimlik(fd, "id");
  if (!id) return hata("GENEL");
  const aktif = yazi(fd, "aktif") === "1";
  // Pasife almak berberin panel hesabını service role ile siler (geri alınamaz): yönetici erişiminde,
  // berberHesapAc/Kapat gibi, yalnız salon sahibi yapabilir.
  if (!aktif && yoneticiBitis) return hata("ADMIN_ACCOUNT_BLOCKED");
  const { data, error } = await db
    .from("barbers")
    .update({ active: aktif })
    .eq("id", id)
    .select("id, photo_path");
  if (error) return dbHatasi(error);
  if (!data?.length) return hata("NOT_OWNER");
  // Aktiflik yazıldı: aşağıdaki adımlar hata verse de vitrin/kart önbelleği hemen temizlensin
  // (pasif berberin fotoğrafı ana sayfa kartında kalmasın; migration 21).
  updateTag(SALON_ETIKETI);
  // Pasife alınan berberin fotoğrafı ve panel hesabı silinir (erişimi zaten pasif olunca kesilir).
  if (!aktif) {
    const e = await fotoyuKaldir(db, data[0] as { id: string; photo_path: string | null });
    if (e) return dbHatasi(e);
    // Başarısız olursa pasif berberin satırında "Hesabı kapat" kalır; oradan yeniden denenir.
    if (!(await hesabiSil(salon.id, id))) return hata("ACCOUNT_DELETE_FAILED");
  }
  return tamam();
}

// ------------------------------------------------------------------ berber hesapları
// Sahip, berbere e-posta + geçici şifreyle panel hesabı açar. Berber girince yalnız kendi takvimini,
// saatlerini ve izinlerini görür. barbers.user_id oturumlara kapalıdır; service role ile yazılır,
// her sorgu sahibin salonuyla sınırlanır.
const EPOSTA = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

async function hesabiSil(salonId: string, berberId: string): Promise<boolean> {
  const admin = yetkiliIstemci();
  const { data, error } = await admin
    .from("barbers")
    .select("user_id")
    .eq("id", berberId)
    .eq("salon_id", salonId)
    .maybeSingle();
  if (error) return false;
  if (!data?.user_id) return true;
  // auth kullanıcısı silinince barbers.user_id kendiliğinden NULL olur (on delete set null).
  const { error: e } = await admin.auth.admin.deleteUser(data.user_id);
  if (e) console.error("kuaför hesabı silinemedi", e.message);
  return !e;
}

export async function berberHesapAc(_o: Durum, fd: FormData): Promise<Durum> {
  const { salon, yoneticiBitis } = await sahipSalonu();
  // Hesap açma/kapatma service role ile yazar, veritabanı izine düşmez: yönetici erişiminde kapalı.
  if (yoneticiBitis) return hata("ADMIN_ACCOUNT_BLOCKED");
  const id = kimlik(fd, "id");
  const eposta = yazi(fd, "eposta").toLowerCase();
  const sifre = typeof fd.get("sifre") === "string" ? (fd.get("sifre") as string) : "";
  if (!id) return hata("GENEL");
  if (eposta.length > 254 || !EPOSTA.test(eposta)) return hata("INVALID_EMAIL");
  if (sifre.length < 8 || sifre.length > 72) return hata("WEAK_PASSWORD");
  const admin = yetkiliIstemci();
  const { data: b } = await admin
    .from("barbers")
    .select("id, user_id")
    .eq("id", id)
    .eq("salon_id", salon.id)
    .eq("active", true)
    .maybeSingle();
  if (!b) return hata("NOT_OWNER");
  if (b.user_id) return hata("ACCOUNT_EXISTS");
  const { data: k, error } = await admin.auth.admin.createUser({
    email: eposta,
    password: sifre,
    email_confirm: true,
    app_metadata: { sifre_degismeli: true },
  });
  if (error || !k.user) {
    return error?.code === "email_exists" ? hata("EMAIL_TAKEN") : error?.code === "weak_password" ? hata("WEAK_PASSWORD") : hata("GENEL");
  }
  const { data: g, error: ge } = await admin
    .from("barbers")
    .update({ user_id: k.user.id })
    .eq("id", id)
    .eq("salon_id", salon.id)
    .is("user_id", null)
    .select("id");
  if (ge || !g?.length) {
    await admin.auth.admin.deleteUser(k.user.id);
    return hata("GENEL");
  }
  return tamam(metin.panel.hesap.acildi);
}

export async function berberHesapKapat(_o: Durum, fd: FormData): Promise<Durum> {
  const { salon, yoneticiBitis } = await sahipSalonu();
  // Hesap açma/kapatma service role ile yazar, veritabanı izine düşmez: yönetici erişiminde kapalı.
  if (yoneticiBitis) return hata("ADMIN_ACCOUNT_BLOCKED");
  const id = kimlik(fd, "id");
  if (!id) return hata("GENEL");
  if (!(await hesabiSil(salon.id, id))) return hata("ACCOUNT_DELETE_FAILED");
  return tamam(metin.panel.hesap.kapatildi);
}

// Oturumdaki kullanıcı kendi şifresini değiştirir (geçici şifre uyarısı da kalkar).
export async function sifreDegistir(_o: Durum, fd: FormData): Promise<Durum> {
  const { db, kullaniciId } = await panelOturumu();
  const sifre = typeof fd.get("sifre") === "string" ? (fd.get("sifre") as string) : "";
  const tekrar = typeof fd.get("tekrar") === "string" ? (fd.get("tekrar") as string) : "";
  if (sifre.length < 8 || sifre.length > 72) return hata("WEAK_PASSWORD");
  if (sifre !== tekrar) return hata("PASSWORD_MISMATCH");
  const { error } = await db.auth.updateUser({ password: sifre });
  if (error) return error.code === "same_password" ? hata("SAME_PASSWORD") : error.code === "weak_password" ? hata("WEAK_PASSWORD") : hata("GENEL");
  const { error: e } = await yetkiliIstemci().auth.admin.updateUserById(kullaniciId, { app_metadata: { sifre_degismeli: false } });
  if (e) return hata("GENEL");
  return tamam(metin.panel.hesap.sifreDegisti);
}

// ------------------------------------------------------------------ salon bilgileri
// Salon adı, telefonu (WhatsApp düğmesi de bundan), not ve hakkında yazısı (salon sayfasında herkese
// görünür). Boş not/hakkında/telefon = gösterilmez. Telefon _normalize_tr_phone biçiminde saklanır.
export async function salonBilgiKaydet(_o: Durum, fd: FormData): Promise<Durum> {
  const { db, salon } = await sahipSalonu();
  const h = metin.panel.salonBilgi.hata;
  const ad = yazi(fd, "ad").replace(/\s+/g, " ");
  const telGirdi = yazi(fd, "telefon");
  const telefon = telGirdi ? telefonuNormalle(telGirdi) : null;
  const ufuk = Number(yazi(fd, "ufuk"));
  const not = yazi(fd, "not").replace(/\s+/g, " ") || null;
  const hakkinda = yazi(fd, "hakkinda").replace(/\r\n/g, "\n").replace(/\n{3,}/g, "\n\n") || null;
  if (ad.length < 2 || ad.length > 100) return { ok: false, mesaj: h.ad };
  if (telGirdi && !telefon) return { ok: false, mesaj: h.telefon };
  if (!Number.isInteger(ufuk) || ufuk < 1 || ufuk > 90) return hata("INVALID_INPUT");
  if ((not && not.length > 200) || (hakkinda && hakkinda.length > 1000)) return hata("INVALID_INPUT");
  const { data, error } = await db
    .from("salons")
    .update({ name: ad, phone: telefon, booking_horizon_days: ufuk, notice: not, about: hakkinda })
    .eq("id", salon.id)
    .select("id");
  if (error) return dbHatasi(error);
  if (!data?.length) return hata("NOT_OWNER");
  if (ad !== salon.name) updateTag(PODYUM_ETIKETI); // ana sayfa podyumunda salon adı
  return tamam();
}

// ------------------------------------------------------------------ salon konumu
// Migration 23. Yalnız sahip (sahipSalonu + RPC içinde owns_salon). Boş adres/link = kaldır.
// tamam() SALON_ETIKETI'ni temizler (salon sayfası, kartlar); il değişince podyum da yenilenir.
export async function salonKonumKaydet(_o: Durum, fd: FormData): Promise<Durum> {
  const { db, salon } = await sahipSalonu();
  const h = metin.panel.salonKonum.hata;
  const adres = yazi(fd, "adres").replace(/\s+/g, " ");
  const il = yazi(fd, "il").replace(/\s+/g, " ");
  const link = yazi(fd, "harita");
  if (il.length < 2 || il.length > 60) return { ok: false, mesaj: h.INVALID_CITY };
  if (adres.length > 300) return { ok: false, mesaj: h.INVALID_ADDRESS };
  if (link && !haritaLinkiGecerli(link)) return { ok: false, mesaj: h.INVALID_MAPS_URL };
  const { data, error } = await db.rpc("panel_set_salon_location", {
    p_salon_id: salon.id,
    p_address: adres || null,
    p_city: il,
    p_maps_url: link || null,
  });
  if (error) {
    const kodlar = h as Record<string, string>;
    if (error.code === "P0001" && error.message in kodlar) return { ok: false, mesaj: kodlar[error.message]! };
    return dbHatasi(error);
  }
  if (data === "city_changed") updateTag(PODYUM_ETIKETI);
  return tamam();
}

// ------------------------------------------------------------------ ana sayfa kart fotoğrafı
// Migration 21. Kartta fotoğraf için hem sahibin (seçim + kutu) hem berberin kendi onayı gerekir.
// tamam() SALON_ETIKETI'ni temizler: salonKartlariGetir (lib/veri.ts) hemen yenilenir.
function kartHatasi(e: { code?: string; message?: string }): Durum {
  const h = metin.kartFoto.hata as Record<string, string>;
  if (e.code === "P0001" && e.message && e.message in h) return { ok: false, mesaj: h[e.message]! };
  return dbHatasi(e);
}

// Sahip: kart berberini seçer ya da seçimi kaldırır (berber = "yok").
export async function kartBerberiKaydet(_o: Durum, fd: FormData): Promise<Durum> {
  const { db, salon } = await sahipSalonu();
  const secim = yazi(fd, "berber");
  const berber = secim === "yok" ? null : kimlik(fd, "berber");
  if (secim !== "yok" && !berber) return hata("INVALID_INPUT");
  if (berber && yazi(fd, "onay") !== "1") return { ok: false, mesaj: metin.kartFoto.hata.CARD_CONSENT };
  const { error } = await db.rpc("panel_set_card_barber", {
    p_salon_id: salon.id,
    p_barber_id: berber,
    p_consent_version: berber ? KART_FOTO_ONAY_SURUMU : null,
  });
  if (error) return kartHatasi(error);
  return tamam(berber ? metin.kartFoto.secildi : metin.kartFoto.kaldirildi);
}

// Berber: kendi hesabından kart onayını verir ya da vermez/geri alır (karar = "ver" | "verme").
// "verme" onay yoksa no-op, varsa geri alır (RPC p_consent_version NULL).
export async function kartOnayimKaydet(_o: Durum, fd: FormData): Promise<Durum> {
  const { db, rol } = await panelOturumu();
  if (rol !== "berber") return hata("NOT_OWNER");
  const karar = yazi(fd, "karar");
  if (karar !== "ver" && karar !== "verme") return hata("INVALID_INPUT");
  const { error } = await db.rpc("panel_set_my_card_consent", {
    p_consent_version: karar === "ver" ? KART_FOTO_ONAY_SURUMU : null,
  });
  if (error) return kartHatasi(error);
  return tamam(karar === "ver" ? metin.kartFoto.onayVerildi : metin.kartFoto.onayYok);
}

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

// Fotoğrafı ve onay kaydını kaldırır; berber pasife alınırken de çağrılır (KVKK: saklama).
async function fotoyuKaldir(
  db: Awaited<ReturnType<typeof panelSalonu>>["db"],
  berber: { id: string; photo_path: string | null },
) {
  if (!berber.photo_path) return null;
  const { error } = await db
    .from("barbers")
    .update({ photo_path: null, photo_consent_at: null, photo_consent_version: null, photo_consent_by: null })
    .eq("id", berber.id);
  if (error) return error;
  const r = await db.storage.from(FOTO_KOVA).remove([berber.photo_path]);
  if (r.error) console.error("kuaför fotoğrafı silinemedi (yetim dosya):", berber.id);
  return null;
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

// ------------------------------------------------------------------ hizmetler
export async function hizmetKaydet(_o: Durum, fd: FormData): Promise<Durum> {
  const { db, salon } = await sahipSalonu();
  const ad = yazi(fd, "ad").replace(/\s+/g, " ");
  const kategori = Number(yazi(fd, "kategori"));
  if (ad.length < 2 || ad.length > 80) return hata("INVALID_INPUT");
  if (!Number.isInteger(kategori) || kategori < 1 || kategori > 99) return hata("INVALID_INPUT");
  const id = kimlik(fd, "id");
  // Aynı adla ikinci hizmet açılmasın (öneriden tekrar eklemeye karşı).
  const ayni = await db.from("services").select("id").eq("salon_id", salon.id).ilike("name", ad.replace(/[\\%_]/g, "\\$&")); // % ve _ joker değil, düz harf
  if (ayni.data?.some((x) => x.id !== id)) return hata("SERVICE_EXISTS");
  // Bütün hizmetler tek baloncuk (30 dk) sürer; fiyat berber başına girilir.
  const alanlar = { name: ad, category_id: kategori, duration_minutes: BALONCUK_DK };
  const q = id
    ? db.from("services").update(alanlar).eq("id", id).select("id")
    : db.from("services").insert({ salon_id: salon.id, ...alanlar }).select("id");
  const { data, error } = await q;
  if (error) return dbHatasi(error);
  if (!data?.length) return hata("NOT_OWNER");
  // Yeni hizmette bilinen çakışmaları kendiliğinden kur (ör. "Saç + sakal" ↔ "Saç kesimi").
  if (!id) {
    const mevcut = await db.from("services").select("id, name").eq("salon_id", salon.id).neq("id", data[0].id);
    const cakisan = varsayilanCakisanlar(ad, mevcut.data ?? []);
    if (cakisan.length) {
      const c = await db.rpc("panel_set_service_conflicts", { p_service_id: data[0].id, p_other_ids: cakisan });
      if (c.error) return dbHatasi(c.error);
    }
  }
  return tamam();
}

// Bir hizmetin birlikte seçilemeyeceği hizmetleri toptan kaydeder.
export async function hizmetCakismaKaydet(_o: Durum, fd: FormData): Promise<Durum> {
  const { db } = await sahipSalonu();
  const id = kimlik(fd, "id");
  if (!id) return hata("INVALID_INPUT");
  const digerleri = fd.getAll("cakisan").filter((v): v is string => typeof v === "string" && UUID.test(v));
  if (digerleri.length > 100) return hata("INVALID_INPUT");
  const { error } = await db.rpc("panel_set_service_conflicts", { p_service_id: id, p_other_ids: digerleri });
  if (error) return dbHatasi(error);
  return tamam();
}

// Berberin bir hizmetteki fiyatı; null = berber bu hizmeti yapmaz. Panel istemcisi doğrudan çağırır.
export async function berberFiyatKaydet(
  berberId: string,
  hizmetId: string,
  fiyat: number | null,
): Promise<Durum> {
  const { db, salon } = await sahipSalonu();
  if (typeof berberId !== "string" || !UUID.test(berberId) || typeof hizmetId !== "string" || !UUID.test(hizmetId)) {
    return hata("INVALID_INPUT");
  }
  if (fiyat === null) {
    const { error } = await db.from("barber_services").delete().eq("barber_id", berberId).eq("service_id", hizmetId);
    if (error) return dbHatasi(error);
    return tamam();
  }
  if (typeof fiyat !== "number" || !Number.isFinite(fiyat) || fiyat < 0 || fiyat > 1_000_000) {
    return hata("INVALID_INPUT");
  }
  const { data, error } = await db
    .from("barber_services")
    .upsert({ barber_id: berberId, service_id: hizmetId, salon_id: salon.id, price: Math.round(fiyat * 100) / 100 })
    .select("price");
  if (error) return error.code === "42501" || error.code === "23503" ? hata("NOT_OWNER") : dbHatasi(error);
  if (!data?.length) return hata("NOT_OWNER");
  return tamam();
}

export async function hizmetAktiflik(_o: Durum, fd: FormData): Promise<Durum> {
  const { db } = await sahipSalonu();
  const id = kimlik(fd, "id");
  if (!id) return hata("GENEL");
  const { data, error } = await db
    .from("services")
    .update({ active: yazi(fd, "aktif") === "1" })
    .eq("id", id)
    .select("id");
  if (error) return dbHatasi(error);
  if (!data?.length) return hata("NOT_OWNER");
  return tamam();
}

// ------------------------------------------------------------------ çalışma saatleri / izin
// Haftalık düzen: gün -> seçili yarım saat baloncukları (0 = 00:00 ... 47 = 23:30).
// Panel istemcisi doğrudan çağırır; tüm düzen tek RPC ile tek işlemde değişir.
export async function haftalikKaydet(
  berberId: string,
  secim: { gun: number; baloncuklar: number[] }[],
): Promise<Durum> {
  const { db } = await panelSalonu();
  if (typeof berberId !== "string" || !UUID.test(berberId) || !Array.isArray(secim) || secim.length > 7) {
    return hata("INVALID_INPUT");
  }
  const araliklar: { weekday: number; start: string; end: string }[] = [];
  const gorulen = new Set<number>();
  for (const g of secim) {
    if (!g || !Number.isInteger(g.gun) || g.gun < 1 || g.gun > 7 || gorulen.has(g.gun)) {
      return hata("INVALID_INPUT");
    }
    if (!Array.isArray(g.baloncuklar) || g.baloncuklar.length > BALONCUK_SAYISI) return hata("INVALID_INPUT");
    gorulen.add(g.gun);
    for (const r of baloncuklariAraliga(g.baloncuklar)) araliklar.push({ weekday: g.gun, ...r });
  }
  const { error } = await db.rpc("panel_set_working_hours", { p_barber_id: berberId, p_ranges: araliklar });
  if (error) return dbHatasi(error);
  return tamam();
}

// Güne özel: tek bir yarım saati o gün için kapatır (30 dakikalık izin kaydı).
// Açmak için izinSil kullanılır.
export async function baloncukKapat(_o: Durum, fd: FormData): Promise<Durum> {
  const { db, salon } = await panelSalonu();
  const berber = kimlik(fd, "berber");
  const gun = yazi(fd, "gun");
  const i = Number(yazi(fd, "i"));
  if (!berber || !gecerliGun(gun) || !Number.isInteger(i) || i < 0 || i >= BALONCUK_SAYISI) {
    return hata("INVALID_INPUT");
  }
  // Yaz saati uygulayan dilimlerde geçiş günü kayabilir; Türkiye'de yaz saati yok.
  const bas = Date.parse(gunBaslangici(gun, salon.timezone)) + i * BALONCUK_DK * 60_000;
  const son = bas + BALONCUK_DK * 60_000;
  if (bas <= Date.now()) return hata("PAST_TIME");
  const basIso = new Date(bas).toISOString();
  const sonIso = new Date(son).toISOString();
  const dolu = await db
    .from("appointments")
    .select("id")
    .eq("barber_id", berber)
    .neq("status", "cancelled")
    .lt("starts_at", sonIso)
    .gt("ends_at", basIso)
    .limit(1);
  if (dolu.error) return dbHatasi(dolu.error);
  if (dolu.data.length) return hata("SLOT_BUSY");
  const { data, error } = await db
    .from("time_off")
    .insert({ barber_id: berber, period: `[${basIso},${sonIso})` })
    .select("id");
  if (error) return error.code === "42501" ? hata("NOT_OWNER") : dbHatasi(error);
  if (!data?.length) return hata("NOT_OWNER");
  return tamam();
}

// hepsi=1 (yalnız sahip): "salon kapalı" — aynı aralık salonun bütün aktif berberlerine izin olarak
// tek insert'le yazılır (hepsi ya da hiçbiri). Var olan randevulara dokunmaz.
export async function izinEkle(_o: Durum, fd: FormData): Promise<Durum> {
  const { db, salon, rol } = await panelSalonu();
  const hepsi = yazi(fd, "hepsi") === "1";
  const berber = kimlik(fd, "berber");
  const ilk = yazi(fd, "ilk");
  const son = yazi(fd, "son") || ilk;
  if ((!hepsi && !berber) || !gecerliGun(ilk) || !gecerliGun(son) || son < ilk) return hata("INVALID_INPUT");
  if (hepsi && rol !== "sahip") return hata("NOT_OWNER");
  let berberler = berber ? [berber] : [];
  if (hepsi) {
    const { data: b, error: e } = await db.from("barbers").select("id").eq("salon_id", salon.id).eq("active", true);
    if (e) return dbHatasi(e);
    berberler = b.map((x) => x.id as string);
    if (!berberler.length) return hata("INVALID_INPUT");
  }
  // Günler salon saatiyle: [ilk günün 00:00'ı, son günün ertesi 00:00'ı)
  const aralik = `[${gunBaslangici(ilk, salon.timezone)},${gunBaslangici(gunEkle(son, 1), salon.timezone)})`;
  const { data, error } = await db
    .from("time_off")
    .insert(berberler.map((id) => ({ barber_id: id, period: aralik })))
    .select("id");
  if (error) return error.code === "42501" ? hata("NOT_OWNER") : dbHatasi(error);
  if (!data?.length) return hata("NOT_OWNER");
  return tamam();
}

export async function izinSil(_o: Durum, fd: FormData): Promise<Durum> {
  const { db } = await panelSalonu();
  const id = kimlik(fd, "id");
  if (!id) return hata("GENEL");
  const { data, error } = await db.from("time_off").delete().eq("id", id).select("id");
  if (error) return dbHatasi(error);
  if (!data?.length) return hata("NOT_OWNER");
  return tamam();
}

// ------------------------------------------------------------------ randevular
export async function randevuEkle(_o: Durum, fd: FormData): Promise<Durum> {
  const { db } = await panelSalonu();
  const hizmetler = [...new Set(fd.getAll("hizmet").map(String))];
  const berber = kimlik(fd, "berber");
  const tarih = yazi(fd, "tarih");
  const saat = yazi(fd, "saat");
  if (!hizmetler.length) return hata("SERVICE_REQUIRED");
  if (hizmetler.length > EN_COK_HIZMET || !hizmetler.every((x) => UUID.test(x))) return hata("INVALID_INPUT");
  if (!berber || !gecerliGun(tarih) || !SAAT.test(saat)) return hata("INVALID_INPUT");
  if (fd.get("onay") !== "on") return hata("CONSENT_REQUIRED");
  const { error } = await db.rpc("panel_add_appointment", {
    p_service_ids: hizmetler,
    p_barber_id: berber,
    p_date: tarih,
    p_time: saat,
    p_customer_name: yazi(fd, "ad").slice(0, 200),
    p_customer_phone: yazi(fd, "telefon").slice(0, 40),
    p_consent_version: SOZLU_ONAY_SURUMU,
    p_notice_version: AYDINLATMA_SURUMU,
  });
  if (error) return dbHatasi(error);
  return takvimTamam(metin.panel.takvim.eklendi);
}

export async function randevuIptal(_o: Durum, fd: FormData): Promise<Durum> {
  const { db } = await panelSalonu();
  const id = kimlik(fd, "id");
  if (!id) return hata("GENEL");
  const { error } = await db.rpc("panel_cancel_appointment", { p_appointment_id: id });
  if (error) return dbHatasi(error);
  return takvimTamam(metin.panel.takvim.iptalEdildi);
}

export async function gelmeIsaretle(_o: Durum, fd: FormData): Promise<Durum> {
  const { db } = await panelSalonu();
  const id = kimlik(fd, "id");
  const sonuc = yazi(fd, "sonuc");
  if (!id || (sonuc !== "geldi" && sonuc !== "gelmedi")) return hata("INVALID_INPUT");
  const { error } = await db.rpc("panel_mark_attendance", { p_appointment_id: id, p_attended: sonuc === "geldi" });
  if (error) return dbHatasi(error);
  const m = metin.panel.takvim;
  return takvimTamam(sonuc === "geldi" ? m.isaretlendiGeldi : m.isaretlendiGelmedi);
}

export async function randevuDegistir(_o: Durum, fd: FormData): Promise<Durum> {
  const { db } = await panelSalonu();
  const id = kimlik(fd, "id");
  const berber = kimlik(fd, "berber");
  const tarih = yazi(fd, "tarih");
  const saat = yazi(fd, "saat");
  if (!id || !berber || !gecerliGun(tarih) || !SAAT.test(saat)) return hata("INVALID_INPUT");
  const { error } = await db.rpc("panel_reschedule_appointment", {
    p_appointment_id: id,
    p_barber_id: berber,
    p_date: tarih,
    p_time: saat,
  });
  if (error) return dbHatasi(error);
  return takvimTamam(metin.panel.takvim.degisti);
}
