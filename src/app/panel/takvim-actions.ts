"use server";

// Ortak kural actions.ts başındaki gibi: her action oturumu ve sahipliği kendisi doğrular, yetkiyi
// RLS ve panel_* RPC'leri uygular; buradaki kontroller girdi temizliği içindir.

import { panelSalonu, randevuAra } from "@/lib/panel";
import { takvimAdresi } from "@/lib/takvim";
import { metin, AYDINLATMA_SURUMU, SOZLU_ONAY_SURUMU } from "@/lib/metinler";
import { gecerliGun, gunAnahtari, gunBaslangici, gunEtiketi, isoGun, saatEtiketi, simdiMs, telefonGoster } from "@/lib/zaman";
import { EN_COK_HIZMET } from "@/lib/fiyat";
import { dakika } from "@/lib/saatler";
import { saatSorunlari } from "@/lib/mesai";
import { type Durum, SAAT, UUID, dbHatasi, hata, kimlik, onayIste, onaylandi, takvimTamam, yazi } from "./eylem-ortak";

// Elle randevu saati denetimi (O2): mesai dışı, izinli ya da salonun saat düzeni dışındaki saat
// engellenmez, önce onay sorulur. Okunamazsa uyarı atlanır; asıl kurallar (çakışma, geçmiş saat)
// RPC'de. sure: randevu süresi (dakika).
async function saatUyarisi(
  o: Awaited<ReturnType<typeof panelSalonu>>,
  berber: string,
  tarih: string,
  saat: string,
  sure: number,
  dugme: string,
): Promise<Durum> {
  const { db, salon } = o;
  const bas = dakika(saat);
  const bit = bas + sure;
  const gunBas = Date.parse(gunBaslangici(tarih, salon.timezone));
  const basIso = new Date(gunBas + bas * 60_000).toISOString();
  const bitIso = new Date(gunBas + bit * 60_000).toISOString();
  const [s, w, e, t] = await Promise.all([
    db.from("salons").select("slot_step_minutes").eq("id", salon.id).single(),
    db.from("working_hours").select("start_time, end_time").eq("barber_id", berber).eq("weekday", isoGun(tarih)),
    db.from("hours_overrides").select("start_time, end_time").eq("barber_id", berber).eq("day", tarih),
    db.from("time_off").select("id").eq("barber_id", berber).filter("period", "ov", `[${basIso},${bitIso})`).limit(1),
  ]);
  if (s.error || w.error || e.error || t.error) return null;
  const adim = s.data.slot_step_minutes as number;
  const sorunlar = saatSorunlari({ araliklar: [...w.data, ...e.data], bas, bit, adim, izinli: t.data.length > 0 });
  if (!sorunlar.length) return null;
  const u = metin.panel.uyari;
  const liste = sorunlar.map((x) => (x === "mesai" ? u.sorunMesai : x === "izin" ? u.sorunIzin : u.sorunIzgara(adim)));
  return onayIste(u.saatSorunu, liste, dugme);
}
// ------------------------------------------------------------------ randevular
export async function randevuEkle(_o: Durum, fd: FormData): Promise<Durum> {
  const o = await panelSalonu();
  const { db } = o;
  // Hazırlık modundaki salonun hizmetlerini RPC kabul etmez (_valid_service_ids yayında salon ister);
  // "Hizmet bulunamadı" yerine nedeni söylenir.
  if (o.salon.setup) return hata("SALON_SETUP");
  const hizmetler = [...new Set(fd.getAll("hizmet").map(String))];
  const berber = kimlik(fd, "berber");
  const tarih = yazi(fd, "tarih");
  const saat = yazi(fd, "saat");
  if (!hizmetler.length) return hata("SERVICE_REQUIRED");
  if (hizmetler.length > EN_COK_HIZMET || !hizmetler.every((x) => UUID.test(x))) return hata("INVALID_INPUT");
  if (!berber || !gecerliGun(tarih) || !SAAT.test(saat)) return hata("INVALID_INPUT");
  if (fd.get("onay") !== "on") return hata("CONSENT_REQUIRED");
  if (!onaylandi(fd)) {
    // Süre RPC ile aynı: ilk hizmetin süresi.
    const h = await db.from("services").select("duration_minutes").eq("id", hizmetler[0]).maybeSingle();
    if (h.data) {
      const uyari = await saatUyarisi(o, berber, tarih, saat, h.data.duration_minutes, metin.panel.uyari.yineDeRandevu);
      if (uyari) return uyari;
    }
  }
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

// "Kapıdan geldi" (D17): randevusuz müşteri, seçilen saatten (boşsa şimdiden) "geldi" olarak. Ad/telefon alınmaz.
export async function kapidanGeldi(_o: Durum, fd: FormData): Promise<Durum> {
  const { db, salon } = await panelSalonu();
  if (salon.setup) return hata("SALON_SETUP"); // randevuEkle'deki gibi
  const hizmetler = [...new Set(fd.getAll("hizmet").map(String))];
  const berber = kimlik(fd, "berber");
  if (!hizmetler.length) return hata("SERVICE_REQUIRED");
  if (hizmetler.length > EN_COK_HIZMET || !hizmetler.every((x) => UUID.test(x)) || !berber) return hata("INVALID_INPUT");
  const saat = String(fd.get("saat") ?? "");
  if (saat && !/^([01]\d|2[0-3]):[0-5]\d$/.test(saat)) return hata("INVALID_INPUT");
  // Saat yoksa parametre gönderilmez: migration 61'den önceki veritabanıyla da çalışır.
  const { error } = await db.rpc("panel_walk_in", { p_service_ids: hizmetler, p_barber_id: berber, ...(saat ? { p_time: saat } : {}) });
  if (error) return dbHatasi(error);
  return takvimTamam(metin.panel.takvim.kapidanEklendi);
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
  const o = await panelSalonu();
  const { db } = o;
  const id = kimlik(fd, "id");
  const berber = kimlik(fd, "berber");
  const tarih = yazi(fd, "tarih");
  const saat = yazi(fd, "saat");
  if (!id || !berber || !gecerliGun(tarih) || !SAAT.test(saat)) return hata("INVALID_INPUT");
  if (!onaylandi(fd)) {
    // Süre RPC ile aynı: randevunun kendi süresi korunur.
    const r = await db.from("appointments").select("starts_at, ends_at").eq("id", id).maybeSingle();
    if (r.data) {
      const sure = (Date.parse(r.data.ends_at) - Date.parse(r.data.starts_at)) / 60_000;
      const uyari = await saatUyarisi(o, berber, tarih, saat, sure, metin.panel.uyari.yineDeTasi);
      if (uyari) return uyari;
    }
  }
  const { error } = await db.rpc("panel_reschedule_appointment", {
    p_appointment_id: id,
    p_barber_id: berber,
    p_date: tarih,
    p_time: saat,
  });
  if (error) return dbHatasi(error);
  return takvimTamam(metin.panel.takvim.degisti);
}

// ------------------------------------------------------------------ arama
// Arama form gönderimiyle (POST) yapılır: ad ya da telefon parçası adres çubuğuna, tarayıcı
// geçmişine ve sunucu/CDN erişim kayıtlarına düşmez (KVKK denetimi, 2026-12-06).
export type AramaSatiri = { id: string; adres: string; zaman: string; ad: string; tel: string | null; berber: string | null };
export type AramaDurumu = { sonuc: AramaSatiri[] | null } | null;
export async function randevuAraEylem(_o: AramaDurumu, fd: FormData): Promise<AramaDurumu> {
  const { salon, berberId } = await panelSalonu();
  const tz = salon.timezone;
  const sorgu = String(fd.get("ara") ?? "").trim().slice(0, 50);
  const bugun = gunAnahtari(new Date(simdiMs()), tz);
  const satirlar = await randevuAra(sorgu, gunBaslangici(bugun, tz), berberId);
  if (!satirlar) return { sonuc: null };
  return {
    sonuc: satirlar.map((r) => {
      const gun = gunAnahtari(new Date(r.starts_at), tz);
      const e = gunEtiketi(gun);
      return {
        id: r.id,
        adres: `${takvimAdresi({ g: gun, v: "gun", b: berberId ?? r.barber_id })}#r-${r.id}`,
        zaman: `${e.gun} ${e.tarih} ${saatEtiketi(r.starts_at, tz)}`,
        ad: r.customer_name ?? "",
        tel: r.customer_phone ? telefonGoster(r.customer_phone) : null,
        berber: berberId ? null : r.berber,
      };
    }),
  };
}
