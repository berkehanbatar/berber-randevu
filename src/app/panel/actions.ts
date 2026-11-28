"use server";

import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { panelSalonu } from "@/lib/panel";
import { oturumIstemcisi } from "@/lib/supabase/oturum";
import { bildirimGonder } from "@/lib/bildirim";
import { metin, hataMetni, AYDINLATMA_SURUMU, SOZLU_ONAY_SURUMU } from "@/lib/metinler";
import { gecerliGun, gunBaslangici, gunEkle } from "@/lib/zaman";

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
  refresh();
  return { ok: true, mesaj };
};
// Postgres hata kodları: 23P01 çakışma (EXCLUDE), 23514 CHECK ihlali; P0001 bizim kodlarımız
function dbHatasi(e: { code?: string; message?: string }): Durum {
  if (e.code === "23P01") return hata("OVERLAP");
  if (e.code === "23514" || e.code === "22007" || e.code === "22P02") return hata("INVALID_INPUT");
  if (e.code === "P0001" && /^[A-Z_]+$/.test(e.message ?? "")) return hata(e.message!);
  return hata("GENEL");
}

// ------------------------------------------------------------------ oturum
export async function girisYap(_o: Durum, fd: FormData): Promise<Durum> {
  const eposta = yazi(fd, "eposta").slice(0, 254);
  const sifre = (fd.get("sifre") as string | null)?.slice(0, 200) ?? "";
  if (!eposta || !sifre) return { ok: false, mesaj: metin.panel.giris.hatali };
  const db = await oturumIstemcisi();
  const { error } = await db.auth.signInWithPassword({ email: eposta, password: sifre });
  if (error) return { ok: false, mesaj: metin.panel.giris.hatali };
  redirect("/panel");
}

export async function cikisYap() {
  const db = await oturumIstemcisi();
  await db.auth.signOut();
  redirect("/panel/giris");
}

// ------------------------------------------------------------------ berberler
export async function berberKaydet(_o: Durum, fd: FormData): Promise<Durum> {
  const { db, salon } = await panelSalonu();
  const ad = yazi(fd, "ad");
  if (ad.length < 2 || ad.length > 60) return hata("INVALID_NAME");
  const id = kimlik(fd, "id");
  const sira = Number(yazi(fd, "sira") || 0);
  const s = Number.isInteger(sira) && Math.abs(sira) < 1000 ? sira : 0;
  const q = id
    ? db.from("barbers").update({ name: ad, sort_order: s }).eq("id", id).select("id")
    : db.from("barbers").insert({ salon_id: salon.id, name: ad, sort_order: s }).select("id");
  const { data, error } = await q;
  if (error) return dbHatasi(error);
  if (!data?.length) return hata("NOT_OWNER");
  return tamam();
}

export async function berberAktiflik(_o: Durum, fd: FormData): Promise<Durum> {
  const { db } = await panelSalonu();
  const id = kimlik(fd, "id");
  if (!id) return hata("GENEL");
  const { data, error } = await db
    .from("barbers")
    .update({ active: yazi(fd, "aktif") === "1" })
    .eq("id", id)
    .select("id");
  if (error) return dbHatasi(error);
  if (!data?.length) return hata("NOT_OWNER");
  return tamam();
}

// ------------------------------------------------------------------ hizmetler
export async function hizmetKaydet(_o: Durum, fd: FormData): Promise<Durum> {
  const { db, salon } = await panelSalonu();
  const ad = yazi(fd, "ad");
  const sure = Number(yazi(fd, "sure"));
  const fiyat = Number(yazi(fd, "fiyat").replace(",", "."));
  if (ad.length < 2 || ad.length > 80) return hata("INVALID_INPUT");
  if (!Number.isInteger(sure) || sure < 5 || sure > 480) return hata("INVALID_INPUT");
  if (!Number.isFinite(fiyat) || fiyat < 0 || fiyat > 1_000_000) return hata("INVALID_INPUT");
  const id = kimlik(fd, "id");
  const alanlar = { name: ad, duration_minutes: sure, price: Math.round(fiyat * 100) / 100 };
  const q = id
    ? db.from("services").update(alanlar).eq("id", id).select("id")
    : db.from("services").insert({ salon_id: salon.id, ...alanlar }).select("id");
  const { data, error } = await q;
  if (error) return dbHatasi(error);
  if (!data?.length) return hata("NOT_OWNER");
  return tamam();
}

export async function hizmetAktiflik(_o: Durum, fd: FormData): Promise<Durum> {
  const { db } = await panelSalonu();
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
export async function saatEkle(_o: Durum, fd: FormData): Promise<Durum> {
  const { db } = await panelSalonu();
  const berber = kimlik(fd, "berber");
  const gun = Number(yazi(fd, "gun"));
  const bas = yazi(fd, "bas");
  const son = yazi(fd, "son");
  if (!berber || !Number.isInteger(gun) || gun < 1 || gun > 7) return hata("INVALID_INPUT");
  if (!SAAT.test(bas) || !SAAT.test(son) || son <= bas) return hata("INVALID_INPUT");
  const { data, error } = await db
    .from("working_hours")
    .insert({ barber_id: berber, weekday: gun, start_time: bas, end_time: son })
    .select("id");
  if (error) return error.code === "42501" ? hata("NOT_OWNER") : dbHatasi(error);
  if (!data?.length) return hata("NOT_OWNER");
  return tamam();
}

export async function saatSil(_o: Durum, fd: FormData): Promise<Durum> {
  const { db } = await panelSalonu();
  const id = kimlik(fd, "id");
  if (!id) return hata("GENEL");
  const { data, error } = await db.from("working_hours").delete().eq("id", id).select("id");
  if (error) return dbHatasi(error);
  if (!data?.length) return hata("NOT_OWNER");
  return tamam();
}

export async function izinEkle(_o: Durum, fd: FormData): Promise<Durum> {
  const { db, salon } = await panelSalonu();
  const berber = kimlik(fd, "berber");
  const ilk = yazi(fd, "ilk");
  const son = yazi(fd, "son") || ilk;
  if (!berber || !gecerliGun(ilk) || !gecerliGun(son) || son < ilk) return hata("INVALID_INPUT");
  // Günler salon saatiyle: [ilk günün 00:00'ı, son günün ertesi 00:00'ı)
  const aralik = `[${gunBaslangici(ilk, salon.timezone)},${gunBaslangici(gunEkle(son, 1), salon.timezone)})`;
  const { data, error } = await db
    .from("time_off")
    .insert({ barber_id: berber, period: aralik })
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
type Db = Awaited<ReturnType<typeof panelSalonu>>["db"];

// E-posta için randevu ayrıntısı (sahibin oturumuyla, RLS altında).
async function bildirimDetayi(db: Db, salonId: string, randevuId: string) {
  const [a, s] = await Promise.all([
    db
      .from("appointments")
      .select("starts_at, customer_name, customer_email, services(name), barbers(name)")
      .eq("id", randevuId)
      .maybeSingle(),
    db.from("salons").select("name, address, phone, timezone").eq("id", salonId).maybeSingle(),
  ]);
  if (!a.data || !s.data) return null;
  const data = { ...a.data, salons: s.data };
  const r = data as unknown as {
    starts_at: string;
    customer_name: string | null;
    customer_email: string | null;
    services: { name: string } | null;
    barbers: { name: string } | null;
    salons: { name: string; address: string | null; phone: string | null; timezone: string } | null;
  };
  if (!r.salons) return null;
  return {
    salon_name: r.salons.name,
    salon_address: r.salons.address,
    salon_phone: r.salons.phone,
    salon_timezone: r.salons.timezone,
    service_name: r.services?.name ?? "",
    barber_name: r.barbers?.name ?? "",
    starts_at: r.starts_at,
    customer_name: r.customer_name,
    customer_email: r.customer_email,
  };
}

export async function randevuEkle(_o: Durum, fd: FormData): Promise<Durum> {
  const { db, salon } = await panelSalonu();
  const hizmet = kimlik(fd, "hizmet");
  const berber = kimlik(fd, "berber");
  const tarih = yazi(fd, "tarih");
  const saat = yazi(fd, "saat");
  if (!hizmet || !berber || !gecerliGun(tarih) || !SAAT.test(saat)) return hata("INVALID_INPUT");
  if (fd.get("onay") !== "on") return hata("CONSENT_REQUIRED");
  const { data, error } = await db.rpc("panel_add_appointment", {
    p_service_id: hizmet,
    p_barber_id: berber,
    p_date: tarih,
    p_time: saat,
    p_customer_name: yazi(fd, "ad").slice(0, 200),
    p_customer_phone: yazi(fd, "telefon").slice(0, 40),
    p_customer_email: yazi(fd, "eposta").slice(0, 300),
    p_consent_version: SOZLU_ONAY_SURUMU,
    p_notice_version: AYDINLATMA_SURUMU,
  });
  if (error) return dbHatasi(error);
  const r = (data as { appointment_id: string; manage_token: string | null }[])[0];
  if (r) {
    const d = await bildirimDetayi(db, salon.id, r.appointment_id);
    if (d) await bildirimGonder("onay", d, r.manage_token);
  }
  return tamam(metin.panel.takvim.eklendi);
}

export async function randevuIptal(_o: Durum, fd: FormData): Promise<Durum> {
  const { db, salon } = await panelSalonu();
  const id = kimlik(fd, "id");
  if (!id) return hata("GENEL");
  const { error } = await db.rpc("panel_cancel_appointment", { p_appointment_id: id });
  if (error) return dbHatasi(error);
  const d = await bildirimDetayi(db, salon.id, id);
  if (d) await bildirimGonder("iptal", d, null);
  return tamam(metin.panel.takvim.iptalEdildi);
}

export async function randevuDegistir(_o: Durum, fd: FormData): Promise<Durum> {
  const { db, salon } = await panelSalonu();
  const id = kimlik(fd, "id");
  const berber = kimlik(fd, "berber");
  const tarih = yazi(fd, "tarih");
  const saat = yazi(fd, "saat");
  if (!id || !berber || !gecerliGun(tarih) || !SAAT.test(saat)) return hata("INVALID_INPUT");
  const { data, error } = await db.rpc("panel_reschedule_appointment", {
    p_appointment_id: id,
    p_barber_id: berber,
    p_date: tarih,
    p_time: saat,
  });
  if (error) return dbHatasi(error);
  const r = (data as { manage_token: string | null }[])[0];
  const d = await bildirimDetayi(db, salon.id, id);
  if (d) await bildirimGonder("degisiklik", d, r?.manage_token ?? null);
  return tamam(metin.panel.takvim.degisti);
}
