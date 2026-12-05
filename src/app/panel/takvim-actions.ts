"use server";

// Ortak kural actions.ts başındaki gibi: her action oturumu ve sahipliği kendisi doğrular, yetkiyi
// RLS ve panel_* RPC'leri uygular; buradaki kontroller girdi temizliği içindir.

import { panelSalonu } from "@/lib/panel";
import { metin, AYDINLATMA_SURUMU, SOZLU_ONAY_SURUMU } from "@/lib/metinler";
import { gecerliGun } from "@/lib/zaman";
import { EN_COK_HIZMET } from "@/lib/fiyat";
import { type Durum, SAAT, UUID, dbHatasi, hata, kimlik, takvimTamam, yazi } from "./eylem-ortak";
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

// "Kapıdan geldi" (D17): randevusuz müşteri, şimdiki dakikadan "geldi" olarak. Ad/telefon alınmaz.
export async function kapidanGeldi(_o: Durum, fd: FormData): Promise<Durum> {
  const { db } = await panelSalonu();
  const hizmetler = [...new Set(fd.getAll("hizmet").map(String))];
  const berber = kimlik(fd, "berber");
  if (!hizmetler.length) return hata("SERVICE_REQUIRED");
  if (hizmetler.length > EN_COK_HIZMET || !hizmetler.every((x) => UUID.test(x)) || !berber) return hata("INVALID_INPUT");
  const { error } = await db.rpc("panel_walk_in", { p_service_ids: hizmetler, p_barber_id: berber });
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
