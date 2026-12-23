"use server";

import { redirect } from "next/navigation";
import { cookies, headers } from "next/headers";
import { KISA_OTURUM_CEREZI } from "@/lib/supabase/oturum-suresi";
import { updateTag } from "next/cache";
import { panelOturumu, panelSalonu, sahipSalonu, uyelikDurumu } from "@/lib/panel";
import { oturumIstemcisi } from "@/lib/supabase/oturum";
import { anonIstemci, yetkiliIstemci } from "@/lib/supabase/sunucu";
import { PODYUM_ETIKETI, SALON_ETIKETI } from "@/lib/veri";
import { haritaLinkiGecerli } from "@/lib/harita-linki";
import { metin, KART_FOTO_ONAY_SURUMU } from "@/lib/metinler";
import { gecerliGun, gunAnahtari, gunBaslangici, gunEkle, isoGun, telefonuNormalle } from "@/lib/zaman";
import { BALONCUK_DK, BALONCUK_SAYISI, baloncuklariAraliga, dakika } from "@/lib/saatler";
import { mesaiDisindakiler, randevuSatirlari } from "@/lib/mesai";
import { varsayilanCakisanlar } from "@/lib/cakisma";
import { girisKimligi } from "@/lib/kullanici-adi";

// Her action oturumu ve sahipliği kendisi doğrular (doğrudan POST ile çağrılabilir).
// Yetkiyi asıl RLS ve panel_* RPC'leri uygular; buradaki kontroller girdi temizliği içindir.

export type { Durum } from "./eylem-ortak";
import {
  type Durum,
  UUID,
  dbHatasi,
  fotoyuKaldir,
  hata,
  ileriRandevular,
  kimlik,
  onayIste,
  onaylandi,
  tamam,
  yazi,
} from "./eylem-ortak";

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

  // Deneme sınırı (migration 50): deneme, şifre denenmeden önce atomik sayılır. Kilit e-posta + IP
  // çiftine bağlı (başkası sahibin hesabını kilitleyemez); çok IP'den gelene e-posta başına gevşek
  // sınır. Kilitliyken doğru şifre de denenmez. IP Cloudflare'in başlığından; saklanmaz, özetlenir.
  const admin = yetkiliIstemci();
  const ip = (await headers()).get("cf-connecting-ip")?.slice(0, 64) ?? "";
  const { data: kalan, error: e1 } = await admin.rpc("login_begin", { p_email: eposta, p_ip: ip });
  if (e1) return { ok: false, mesaj: metin.hata.GENEL };
  if ((kalan as number) > 0) return { ok: false, mesaj: m.kilitli(Math.ceil((kalan as number) / 60)) };

  // "Oturumu açık tut" işaretsizse çerezler tarayıcı kapanınca silinir (lib/supabase/oturum-suresi.ts).
  const kisa = fd.get("hatirla") !== "on";
  const depo = await cookies();
  if (kisa) depo.set(KISA_OTURUM_CEREZI, "1", { httpOnly: true, sameSite: "lax", path: "/", secure: process.env.NODE_ENV === "production" });
  else depo.delete(KISA_OTURUM_CEREZI);
  const db = await oturumIstemcisi(kisa);
  const { error } = await db.auth.signInWithPassword({ email: eposta, password: sifre, options: { captchaToken } });
  // Yalnız yanlış kimlik bilgisi sayılı kalır; başarıda sayaç sıfırlanır, Turnstile/Supabase/ağ
  // hatasında (şifre denenmedi) sayılan deneme geri alınır.
  const sonuc = !error ? "ok" : error.code === "invalid_credentials" ? "fail" : "void";
  if (sonuc !== "fail") {
    const { error: e2 } = await admin.rpc("login_finish", { p_email: eposta, p_ip: ip, p_result: sonuc });
    if (e2) console.error("[giris] deneme sayacı yazılamadı", e2.code); // e-posta loglanmaz
  }
  if (error?.code === "captcha_failed") return { ok: false, mesaj: m.dogrulama };
  if (error) return { ok: false, mesaj: m.hatali };
  // Yönetici doğrudan yönetim sayfasına girer (kendi salonu olsa da).
  redirect((await db.rpc("is_admin")).data === true ? "/panel/yonetim" : "/panel");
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
  const { data, error } = await db
    .from("barbers")
    .update({ active: aktif })
    .eq("id", id)
    .select("id, photo_path");
  if (error) {
    // Migration 56: ileri tarihli onaylı randevusu olan kuaför pasife alınamaz (randevular takvimde
    // görünmez kalırdı). Hesap ve fotoğraf silinmeden önce durulur; randevular listelenir.
    if (error.code === "P0001" && error.message === "BARBER_HAS_APPOINTMENTS") {
      const { randevular } = await ileriRandevular(db, [id]);
      return { ok: false, mesaj: metin.hata.BARBER_HAS_APPOINTMENTS, liste: randevuSatirlari(randevular, salon.timezone) };
    }
    return dbHatasi(error);
  }
  if (!data?.length) return hata("NOT_OWNER");
  // Aktiflik yazıldı: aşağıdaki adımlar hata verse de vitrin/kart önbelleği hemen temizlensin
  // (pasif berberin fotoğrafı ana sayfa kartında kalmasın; migration 21).
  updateTag(SALON_ETIKETI);
  // Pasife alınan berberin fotoğrafı ve panel hesabı silinir (erişimi zaten pasif olunca kesilir).
  if (!aktif) {
    const e = await fotoyuKaldir(db, data[0] as { id: string; photo_path: string | null });
    if (e) return dbHatasi(e);
    // Başarısız olursa pasif berberin satırında "Hesabı kapat" kalır; oradan yeniden denenir.
    if (!(await hesabiSil(salon.id, id, yoneticiBitis ? db : null))) return hata("ACCOUNT_DELETE_FAILED");
  }
  return tamam();
}

// ------------------------------------------------------------------ berber hesapları
// Sahip, berbere e-posta + geçici şifreyle panel hesabı açar. Berber girince yalnız kendi takvimini,
// saatlerini ve izinlerini görür. barbers.user_id oturumlara kapalıdır; service role ile yazılır,
// her sorgu sahibin salonuyla sınırlanır.
const EPOSTA = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

// Service role ile yazılan hesap işlemi veritabanı izine düşmez: yönetici yapıyorsa işlemden ÖNCE
// kendi oturumuyla kaydedilir (migration 60). Kayıt yazılamazsa işlem yapılmaz.
type OturumDb = Awaited<ReturnType<typeof oturumIstemcisi>>;
async function yoneticiIzi(db: OturumDb, berberId: string, islem: "insert" | "delete"): Promise<boolean> {
  const { error } = await db.rpc("admin_hesap_izi", { p_barber_id: berberId, p_islem: islem });
  return !error;
}

async function hesabiSil(salonId: string, berberId: string, yoneticiDb: OturumDb | null): Promise<boolean> {
  const admin = yetkiliIstemci();
  const { data, error } = await admin
    .from("barbers")
    .select("user_id")
    .eq("id", berberId)
    .eq("salon_id", salonId)
    .maybeSingle();
  if (error) return false;
  if (!data?.user_id) return true;
  if (yoneticiDb && !(await yoneticiIzi(yoneticiDb, berberId, "delete"))) return false;
  // auth kullanıcısı silinince barbers.user_id kendiliğinden NULL olur (on delete set null).
  const { error: e } = await admin.auth.admin.deleteUser(data.user_id);
  if (e) console.error("kuaför hesabı silinemedi", e.message);
  return !e;
}

export async function berberHesapAc(_o: Durum, fd: FormData): Promise<Durum> {
  const { db, salon, yoneticiBitis } = await sahipSalonu();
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
  if (yoneticiBitis && !(await yoneticiIzi(db, id, "insert"))) return hata("NOT_OWNER");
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
  const { db, salon, yoneticiBitis } = await sahipSalonu();
  const id = kimlik(fd, "id");
  if (!id) return hata("GENEL");
  if (!(await hesabiSil(salon.id, id, yoneticiBitis ? db : null))) return hata("ACCOUNT_DELETE_FAILED");
  return tamam(metin.panel.hesap.kapatildi);
}

// Oturumdaki kullanıcı kendi şifresini değiştirir (geçici şifre uyarısı da kalkar).
// Denetim D8: mevcut şifre istenir. Açık kalmış bir oturumu ele geçiren, şifreyi değiştirip
// hesabı sahibinden alamaz. Mevcut şifre ayrı, kalıcı olmayan bir istemciyle Supabase'e sorulur
// (Turnstile jetonu gerekir); yanlış denemeler giriş kilidine sayılır (migration 50), doğrulama
// için açılan geçici oturum hemen kapatılır.
export async function sifreDegistir(_o: Durum, fd: FormData): Promise<Durum> {
  const { db, kullaniciId, eposta } = await panelOturumu();
  const mevcut = typeof fd.get("mevcut") === "string" ? (fd.get("mevcut") as string).slice(0, 200) : "";
  const sifre = typeof fd.get("sifre") === "string" ? (fd.get("sifre") as string) : "";
  const tekrar = typeof fd.get("tekrar") === "string" ? (fd.get("tekrar") as string) : "";
  if (!mevcut) return hata("CURRENT_PASSWORD_WRONG");
  if (sifre.length < 8 || sifre.length > 72) return hata("WEAK_PASSWORD");
  if (sifre !== tekrar) return hata("PASSWORD_MISMATCH");
  const captchaToken = yazi(fd, "turnstile");
  if (!captchaToken || captchaToken.length > 2048) return { ok: false, mesaj: metin.panel.giris.dogrulama };

  const admin = yetkiliIstemci();
  const ip = (await headers()).get("cf-connecting-ip")?.slice(0, 64) ?? "";
  const { data: kalan, error: e1 } = await admin.rpc("login_begin", { p_email: eposta, p_ip: ip });
  if (e1) return hata("GENEL");
  if ((kalan as number) > 0) return { ok: false, mesaj: metin.panel.giris.kilitli(Math.ceil((kalan as number) / 60)) };
  const gecici = anonIstemci();
  const { error: ge } = await gecici.auth.signInWithPassword({ email: eposta, password: mevcut, options: { captchaToken } });
  const sonuc = !ge ? "ok" : ge.code === "invalid_credentials" ? "fail" : "void";
  if (sonuc !== "fail") await admin.rpc("login_finish", { p_email: eposta, p_ip: ip, p_result: sonuc });
  if (!ge) await gecici.auth.signOut({ scope: "local" }); // yalnız bu geçici oturum kapanır
  if (ge?.code === "captcha_failed") return { ok: false, mesaj: metin.panel.giris.dogrulama };
  if (ge) return hata(sonuc === "fail" ? "CURRENT_PASSWORD_WRONG" : "GENEL");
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
  const onSure = Number(yazi(fd, "on_sure"));
  const iptalKesim = Number(yazi(fd, "iptal_kesim"));
  const not = yazi(fd, "not").replace(/\s+/g, " ") || null;
  const hakkinda = yazi(fd, "hakkinda").replace(/\r\n/g, "\n").replace(/\n{3,}/g, "\n\n") || null;
  if (ad.length < 2 || ad.length > 100) return { ok: false, mesaj: h.ad };
  if (telGirdi && !telefon) return { ok: false, mesaj: h.telefon };
  if (!Number.isInteger(ufuk) || ufuk < 1 || ufuk > 90) return hata("INVALID_INPUT");
  for (const dk of [onSure, iptalKesim]) if (!Number.isInteger(dk) || dk < 0 || dk > 1440) return hata("INVALID_INPUT");
  if ((not && not.length > 200) || (hakkinda && hakkinda.length > 1000)) return hata("INVALID_INPUT");
  const { data, error } = await db
    .from("salons")
    .update({
      name: ad, phone: telefon, booking_horizon_days: ufuk, notice: not, about: hakkinda,
      min_notice_minutes: onSure, cancel_cutoff_minutes: iptalKesim,
    })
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
  const { db, salon } = await panelSalonu();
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
  // Haftalık düzen randevuları iptal etmez: artık çalışma saati (haftalık + güne özel ek) dışında
  // kalan ileri tarihli randevular kayıttan sonra uyarı olarak listelenir. Uyarı okunamazsa kayıt
  // yine başarılıdır.
  const tz = salon.timezone;
  const [r, e] = await Promise.all([
    ileriRandevular(db, [berberId]),
    db.from("hours_overrides").select("day, start_time, end_time").eq("barber_id", berberId).gte("day", gunAnahtari(new Date(), tz)),
  ]);
  if (r.error || e.error) return tamam();
  const haftalik = araliklar.map((a) => ({ weekday: a.weekday, start_time: a.start, end_time: a.end }));
  const disarida = mesaiDisindakiler(r.randevular, tz, haftalik, e.data);
  if (!disarida.length) return tamam();
  return tamam(metin.panel.uyari.mesaiDisi(disarida.length), { liste: randevuSatirlari(disarida, tz), uyari: true });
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

// Güne özel ek çalışma saati (migration 45): o günün haftalık saatlerine eklenir. Yetki RLS'de
// (sahip ya da berberin kendisi); saatler 30 dk ızgarasında, geçmiş gün yazılmaz.
export async function ekSaatEkle(_o: Durum, fd: FormData): Promise<Durum> {
  const { db, salon } = await panelSalonu();
  const berber = kimlik(fd, "berber");
  const gun = yazi(fd, "gun");
  const bas = Number(yazi(fd, "bas"));
  const son = Number(yazi(fd, "son"));
  if (!berber || !gecerliGun(gun) || !Number.isInteger(bas) || !Number.isInteger(son)) return hata("INVALID_INPUT");
  if (bas < 0 || son > BALONCUK_SAYISI || son <= bas) return hata("INVALID_INPUT");
  if (Date.parse(gunBaslangici(gunEkle(gun, 1), salon.timezone)) <= Date.now()) return hata("PAST_TIME");
  const [aralik] = baloncuklariAraliga(Array.from({ length: son - bas }, (_, k) => bas + k));
  const { data, error } = await db
    .from("hours_overrides")
    .insert({ barber_id: berber, day: gun, start_time: aralik.start, end_time: aralik.end })
    .select("id");
  if (error) return error.code === "42501" ? hata("NOT_OWNER") : error.code === "23505" ? hata("INVALID_INPUT") : dbHatasi(error);
  if (!data?.length) return hata("NOT_OWNER");
  return tamam();
}

export async function ekSaatSil(_o: Durum, fd: FormData): Promise<Durum> {
  const { db, salon } = await panelSalonu();
  const id = kimlik(fd, "id");
  if (!id) return hata("GENEL");
  if (!onaylandi(fd)) {
    const u = await ekSaatUyarisi(db, salon.timezone, id);
    if (u) return u;
  }
  const { data, error } = await db.from("hours_overrides").delete().eq("id", id).select("id");
  if (error) return dbHatasi(error);
  if (!data?.length) return hata("NOT_OWNER");
  return tamam();
}

// Ek saat silinince randevular iptal olmaz: içinde kalıp başka çalışma aralığıyla (haftalık ya da o
// günün diğer ek saatleri) örtülmeyen ileri tarihli randevu varsa önce onay istenir.
async function ekSaatUyarisi(
  db: Awaited<ReturnType<typeof panelSalonu>>["db"],
  tz: string,
  id: string,
): Promise<Durum> {
  const { data: o, error } = await db
    .from("hours_overrides")
    .select("barber_id, day, start_time, end_time")
    .eq("id", id)
    .maybeSingle();
  if (error) return dbHatasi(error);
  if (!o) return null; // göremiyorsa silme adımı NOT_OWNER döndürür
  const gunBas = Date.parse(gunBaslangici(o.day, tz));
  const an = (saat: string) => new Date(gunBas + dakika(saat) * 60_000).toISOString();
  const [r, h, e] = await Promise.all([
    ileriRandevular(db, [o.barber_id], [an(o.start_time), an(o.end_time)]),
    db.from("working_hours").select("weekday, start_time, end_time").eq("barber_id", o.barber_id).eq("weekday", isoGun(o.day)),
    db.from("hours_overrides").select("day, start_time, end_time").eq("barber_id", o.barber_id).eq("day", o.day).neq("id", id),
  ]);
  const hataVar = r.error ?? h.error ?? e.error;
  if (hataVar) return dbHatasi(hataVar);
  const disarida = mesaiDisindakiler(r.randevular, tz, h.data ?? [], e.data ?? []);
  if (!disarida.length) return null;
  return onayIste(metin.panel.uyari.ekSaatCakisma(disarida.length), randevuSatirlari(disarida, tz), metin.panel.uyari.yineDeSil);
}

// hepsi=1 (yalnız sahip): "salon kapalı" — aynı aralık salonun bütün aktif berberlerine izin olarak
// tek insert'le yazılır (hepsi ya da hiçbiri). Var olan randevulara dokunmaz: çakışan ileri tarihli
// randevu varsa önce onay istenir (yineDe=1 ile yeniden gönderilince yazılır).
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
  const basIso = gunBaslangici(ilk, salon.timezone);
  const sonIso = gunBaslangici(gunEkle(son, 1), salon.timezone);
  if (!onaylandi(fd)) {
    const { randevular, error: e } = await ileriRandevular(db, berberler, [basIso, sonIso]);
    if (e) return dbHatasi(e);
    if (randevular.length) {
      const u = metin.panel.uyari;
      return onayIste(u.izinCakisma(randevular.length), randevuSatirlari(randevular, salon.timezone, hepsi), u.yineDeEkle);
    }
  }
  const aralik = `[${basIso},${sonIso})`;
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
