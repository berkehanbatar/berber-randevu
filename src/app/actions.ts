"use server";

import { anonIstemci, yetkiliIstemci } from "@/lib/supabase/sunucu";
import { turnstileDogrula } from "@/lib/turnstile";
import { epostaGonder } from "@/lib/eposta";
import { metin, ONAY_SURUMU, AYDINLATMA_SURUMU } from "@/lib/metinler";
import { tamTarih } from "@/lib/zaman";
import { randevuDetayGetir as detayGetir, type RandevuDetay } from "@/lib/veri";

// Bu fonksiyonlar doğrudan POST ile de çağrılabilir: her girdi burada doğrulanır.

export type Sonuc<T = object> = ({ ok: true } & T) | { ok: false; hata: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const GUN = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
// Saat dilimi zorunlu ISO 8601 (JS ile Postgres aynı anı anlasın)
const ISO_AN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,6})?)?(Z|[+-]\d{2}:\d{2})$/;
const JETON = /^[0-9a-f]{64}$/;

function gecerliAn(s: unknown): s is string {
  return typeof s === "string" && ISO_AN.test(s) && !Number.isNaN(Date.parse(s));
}

// Supabase RPC hatasından veritabanının döndürdüğü kodu al (INVALID_PHONE, SLOT_TAKEN...)
function hataKodu(e: { message?: string } | null): string {
  const m = e?.message ?? "";
  return /^[A-Z_]+$/.test(m) ? m : "GENEL";
}

function siteAdresi() {
  return (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
}

export async function bosSaatler(
  hizmetId: string,
  gun: string,
  berberId: string | null,
): Promise<Sonuc<{ saatler: string[] }>> {
  if (!UUID.test(hizmetId) || !GUN.test(gun) || (berberId !== null && !UUID.test(berberId))) {
    return { ok: false, hata: "GENEL" };
  }
  const { data, error } = await anonIstemci().rpc("available_slots", {
    p_service_id: hizmetId,
    p_date: gun,
    p_barber_id: berberId,
  });
  if (error) return { ok: false, hata: "GENEL" };
  // "Fark etmez"de aynı saat birden çok berberde olabilir: tekilleştir.
  const saatler = [...new Set((data as { starts_at: string }[]).map((r) => r.starts_at))];
  saatler.sort((a, b) => Date.parse(a) - Date.parse(b));
  return { ok: true, saatler };
}

async function bildirimGonder(
  tur: "onay" | "degisiklik" | "iptal",
  d: RandevuDetay,
  jeton: string | null,
) {
  if (!d.customer_email) return;
  const e = metin.eposta;
  const konu = { onay: e.onayKonu, degisiklik: e.degisiklikKonu, iptal: e.iptalKonu }[tur](
    d.salon_name,
  );
  const giris = { onay: e.onayGovde, degisiklik: e.degisiklikGovde, iptal: e.iptalGovde }[tur];
  const satirlar = [
    e.selam(d.customer_name ?? ""),
    "",
    giris,
    `${metin.akis.hizmet}: ${d.service_name}`,
    `${metin.akis.berber}: ${d.barber_name}`,
    `${metin.akis.zaman}: ${tamTarih(d.starts_at, d.salon_timezone)}`,
    `${d.salon_name}${d.salon_address ? " – " + d.salon_address : ""}`,
    d.salon_phone ? `${metin.yonet.telefon}: ${d.salon_phone}` : "",
  ];
  if (jeton) satirlar.push("", e.yonetLink, `${siteAdresi()}/randevu/${jeton}`);
  satirlar.push("", e.imza);
  try {
    await epostaGonder({ kime: d.customer_email, konu, govde: satirlar.join("\n") });
  } catch (err) {
    // E-posta hatası randevuyu geri almaz; kişisel veriyi loglama.
    console.error("[eposta] gönderilemedi", (err as Error).name); // mesaj adres içerebilir
  }
}

export type RandevuGirdisi = {
  hizmetId: string;
  berberId: string | null;
  baslangic: string;
  ad: string;
  telefon: string;
  eposta: string;
  riza: boolean;
  turnstile: string;
};

export async function randevuAl(g: RandevuGirdisi): Promise<Sonuc<{ jeton: string }>> {
  if (
    !g ||
    !UUID.test(g.hizmetId) ||
    (g.berberId !== null && !UUID.test(g.berberId)) ||
    !gecerliAn(g.baslangic) ||
    typeof g.ad !== "string" ||
    typeof g.telefon !== "string" ||
    typeof g.eposta !== "string"
  ) {
    return { ok: false, hata: "GENEL" };
  }
  if (g.riza !== true) return { ok: false, hata: "CONSENT_REQUIRED" };
  if (!g.eposta.trim()) return { ok: false, hata: "INVALID_EMAIL" };
  if (!(await turnstileDogrula(g.turnstile))) return { ok: false, hata: "DOGRULAMA" };

  const { data, error } = await yetkiliIstemci().rpc("book_appointment", {
    p_service_id: g.hizmetId,
    p_barber_id: g.berberId,
    p_starts_at: g.baslangic,
    p_customer_name: g.ad.slice(0, 200),
    p_customer_phone: g.telefon.slice(0, 40),
    p_customer_email: g.eposta.slice(0, 300),
    p_consent_version: ONAY_SURUMU, // DB sütunu: okundu onayının sürümü
    p_notice_version: AYDINLATMA_SURUMU,
  });
  if (error) return { ok: false, hata: hataKodu(error) };
  const jeton = (data as { manage_token: string }[] | null)?.[0]?.manage_token;
  if (!jeton) return { ok: false, hata: "GENEL" };

  const d = await detayGetir(jeton).catch(() => null);
  if (d) await bildirimGonder("onay", d, jeton);
  return { ok: true, jeton };
}

export async function randevuIptal(jeton: string): Promise<Sonuc> {
  if (typeof jeton !== "string" || !JETON.test(jeton)) return { ok: false, hata: "NOT_FOUND" };
  const { error } = await yetkiliIstemci().rpc("cancel_appointment_by_token", { p_token: jeton });
  if (error) return { ok: false, hata: hataKodu(error) };
  const d = await detayGetir(jeton).catch(() => null);
  if (d) await bildirimGonder("iptal", d, null);
  return { ok: true };
}

export async function randevuDegistir(
  jeton: string,
  baslangic: string,
): Promise<Sonuc<{ jeton: string }>> {
  if (typeof jeton !== "string" || !JETON.test(jeton) || !gecerliAn(baslangic)) {
    return { ok: false, hata: "GENEL" };
  }
  const { data, error } = await yetkiliIstemci().rpc("reschedule_appointment_by_token", {
    p_token: jeton,
    p_new_starts_at: baslangic,
    p_new_barber_id: null, // mevcut berber tercih edilir, doluysa uygun olan atanır
  });
  if (error) return { ok: false, hata: hataKodu(error) };
  const yeni = (data as { manage_token: string }[] | null)?.[0]?.manage_token;
  if (!yeni) return { ok: false, hata: "GENEL" };
  const d = await detayGetir(yeni).catch(() => null);
  if (d) await bildirimGonder("degisiklik", d, yeni);
  return { ok: true, jeton: yeni };
}
