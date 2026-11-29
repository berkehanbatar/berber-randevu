"use server";

import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { panelSalonu } from "@/lib/panel";
import { oturumIstemcisi } from "@/lib/supabase/oturum";
import { bildirimGonder } from "@/lib/bildirim";
import { metin, hataMetni, AYDINLATMA_SURUMU, SOZLU_ONAY_SURUMU } from "@/lib/metinler";
import { gecerliGun, gunBaslangici, gunEkle } from "@/lib/zaman";
import { BALONCUK_DK, BALONCUK_SAYISI, baloncuklariAraliga } from "@/lib/saatler";
import { EN_COK_HIZMET } from "@/lib/fiyat";
import { varsayilanCakisanlar } from "@/lib/cakisma";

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
  if (e.code === "23514" || e.code === "22007" || e.code === "22P02" || e.code === "23503") return hata("INVALID_INPUT");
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
  const ad = yazi(fd, "ad").replace(/\s+/g, " ");
  const kategori = Number(yazi(fd, "kategori"));
  if (ad.length < 2 || ad.length > 80) return hata("INVALID_INPUT");
  if (!Number.isInteger(kategori) || kategori < 1 || kategori > 99) return hata("INVALID_INPUT");
  const id = kimlik(fd, "id");
  // Aynı adla ikinci hizmet açılmasın (öneriden tekrar eklemeye karşı).
  const ayni = await db.from("services").select("id").eq("salon_id", salon.id).ilike("name", ad);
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
  const { db } = await panelSalonu();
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
  const { db, salon } = await panelSalonu();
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
      .select("starts_at, price, customer_name, customer_email, appointment_services(name), barbers(name)")
      .eq("id", randevuId)
      .maybeSingle(),
    db.from("salons").select("name, address, phone, timezone").eq("id", salonId).maybeSingle(),
  ]);
  if (!a.data || !s.data) return null;
  const data = { ...a.data, salons: s.data };
  const r = data as unknown as {
    starts_at: string;
    price: number | null;
    customer_name: string | null;
    customer_email: string | null;
    appointment_services: { name: string }[] | null;
    barbers: { name: string } | null;
    salons: { name: string; address: string | null; phone: string | null; timezone: string } | null;
  };
  if (!r.salons) return null;
  return {
    salon_name: r.salons.name,
    salon_address: r.salons.address,
    salon_phone: r.salons.phone,
    salon_timezone: r.salons.timezone,
    service_name: (r.appointment_services ?? []).map((x) => x.name).sort().join(", "),
    barber_name: r.barbers?.name ?? "",
    starts_at: r.starts_at,
    price: r.price === null ? null : Number(r.price),
    customer_name: r.customer_name,
    customer_email: r.customer_email,
  };
}

export async function randevuEkle(_o: Durum, fd: FormData): Promise<Durum> {
  const { db, salon } = await panelSalonu();
  const hizmetler = [...new Set(fd.getAll("hizmet").map(String))];
  const berber = kimlik(fd, "berber");
  const tarih = yazi(fd, "tarih");
  const saat = yazi(fd, "saat");
  if (!hizmetler.length) return hata("SERVICE_REQUIRED");
  if (hizmetler.length > EN_COK_HIZMET || !hizmetler.every((x) => UUID.test(x))) return hata("INVALID_INPUT");
  if (!berber || !gecerliGun(tarih) || !SAAT.test(saat)) return hata("INVALID_INPUT");
  if (fd.get("onay") !== "on") return hata("CONSENT_REQUIRED");
  const { data, error } = await db.rpc("panel_add_appointment", {
    p_service_ids: hizmetler,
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
