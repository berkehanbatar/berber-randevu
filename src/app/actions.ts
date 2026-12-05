"use server";

import { updateTag } from "next/cache";
import { after } from "next/server";
import { randevuBildir } from "@/lib/bildirim";
import { anonIstemci, yetkiliIstemci } from "@/lib/supabase/sunucu";
import { turnstileDogrula } from "@/lib/turnstile";
import { ONAY_SURUMU, AYDINLATMA_SURUMU, metin } from "@/lib/metinler";
import { EN_COK_HIZMET } from "@/lib/fiyat";
import { randevuDetayGetir, salonGetir, PUAN_ETIKETI } from "@/lib/veri";
import { gunAnahtari, gunEkle } from "@/lib/zaman";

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

// 1-5 hizmet id; geçersizse null.
function hizmetListesi(x: unknown): string[] | null {
  if (!Array.isArray(x) || x.length < 1 || x.length > EN_COK_HIZMET) return null;
  return x.every((i) => typeof i === "string" && UUID.test(i)) ? [...new Set(x as string[])] : null;
}

export async function bosSaatler(
  hizmetIdleri: string[],
  gun: string,
  berberId: string | null,
): Promise<Sonuc<{ saatler: { an: string; bos: boolean }[] }>> {
  const idler = hizmetListesi(hizmetIdleri);
  if (!idler || !GUN.test(gun) || (berberId !== null && !UUID.test(berberId))) {
    return { ok: false, hata: "GENEL" };
  }
  // Çalışma saatindeki her saat, boş/dolu bilgisiyle (dolu saatler seçicide üstü çizili görünür).
  const { data, error } = await anonIstemci().rpc("slot_grid", {
    p_service_ids: idler,
    p_date: gun,
    p_barber_id: berberId,
  });
  if (error) return { ok: false, hata: error.message === "SERVICE_CONFLICT" ? "SERVICE_CONFLICT" : "GENEL" };
  const saatler = (data as { starts_at: string; available: boolean }[]).map((r) => ({ an: r.starts_at, bos: r.available }));
  saatler.sort((a, b) => Date.parse(a.an) - Date.parse(b.an));
  return { ok: true, saatler };
}

// Salon sayfasındaki berber kartları için her berberin ilk boş saati (bugün + 2 gün).
// Girdi yalnız slug: berber ve hizmet sunucuda salon verisinden seçilir (istemci RPC sayısını
// büyütemez). En çok ILK_BOS_BERBER berber × ILK_BOS_GUN gün slot_grid çağrısı.
const ILK_BOS_GUN = 3;
const ILK_BOS_BERBER = 8;
const SLUG = /^[a-z0-9-]{1,80}$/;

export async function ilkBosSaatler(slug: string): Promise<Sonuc<{ saatler: Record<string, string> }>> {
  if (typeof slug !== "string" || !SLUG.test(slug)) return { ok: false, hata: "GENEL" };
  const veri = await salonGetir(slug);
  if (!veri) return { ok: false, hata: "GENEL" };
  // Berber başına fiyat girdiği ilk hizmet (randevu hep 30 dk; hangi hizmet olduğu fark etmez).
  const hizmetOf = new Map<string, string>();
  for (const f of veri.fiyatlar) if (!hizmetOf.has(f.barber_id)) hizmetOf.set(f.barber_id, f.service_id);
  let kalan = veri.berberler.filter((b) => hizmetOf.has(b.id)).slice(0, ILK_BOS_BERBER).map((b) => b.id);
  const tz = veri.salon.timezone;
  const bugun = gunAnahtari(new Date(), tz);
  const gunSayisi = Math.min(ILK_BOS_GUN, veri.salon.booking_horizon_days + 1);
  const saatler: Record<string, string> = {};
  for (let i = 0; i < gunSayisi && kalan.length > 0; i++) {
    const gun = gunEkle(bugun, i);
    const sonuc = await Promise.all(
      kalan.map(async (id) => {
        const { data, error } = await anonIstemci().rpc("slot_grid", {
          p_service_ids: [hizmetOf.get(id)],
          p_date: gun,
          p_barber_id: id,
        });
        if (error || !data) return null;
        const bos = (data as { starts_at: string; available: boolean }[])
          .filter((r) => r.available)
          .map((r) => r.starts_at)
          .sort((a, b) => Date.parse(a) - Date.parse(b))[0];
        return bos ? ([id, bos] as const) : null;
      }),
    );
    for (const s of sonuc) if (s) saatler[s[0]] = s[1];
    kalan = kalan.filter((id) => !(id in saatler));
  }
  return { ok: true, saatler };
}

export type RandevuGirdisi = {
  hizmetIdleri: string[];
  berberId: string | null;
  baslangic: string;
  ad: string;
  telefon: string;
  riza: boolean;
  turnstile: string;
};

export async function randevuAl(g: RandevuGirdisi): Promise<Sonuc<{ jeton: string }>> {
  if (
    !g ||
    !hizmetListesi(g.hizmetIdleri) ||
    (g.berberId !== null && !UUID.test(g.berberId)) ||
    !gecerliAn(g.baslangic) ||
    typeof g.ad !== "string" ||
    typeof g.telefon !== "string"
  ) {
    return { ok: false, hata: "GENEL" };
  }
  if (g.riza !== true) return { ok: false, hata: "CONSENT_REQUIRED" };
  if (!(await turnstileDogrula(g.turnstile, "randevu"))) return { ok: false, hata: "DOGRULAMA" };

  const { data, error } = await yetkiliIstemci().rpc("book_appointment", {
    p_service_ids: hizmetListesi(g.hizmetIdleri),
    p_barber_id: g.berberId,
    p_starts_at: g.baslangic,
    p_customer_name: g.ad.slice(0, 200),
    p_customer_phone: g.telefon.slice(0, 40),
    p_consent_version: ONAY_SURUMU, // DB sütunu: okundu onayının sürümü
    p_notice_version: AYDINLATMA_SURUMU,
  });
  if (error) return { ok: false, hata: hataKodu(error) };
  const satir = (data as { appointment_id: string; manage_token: string }[] | null)?.[0];
  if (!satir?.manage_token) return { ok: false, hata: "GENEL" };
  // Salon paneline anlık bildirim: yanıt gönderildikten sonra, hata randevuyu etkilemez.
  after(() => randevuBildir(satir.appointment_id, "yeni"));
  return { ok: true, jeton: satir.manage_token };
}

export async function randevuIptal(jeton: string): Promise<Sonuc> {
  if (typeof jeton !== "string" || !JETON.test(jeton)) return { ok: false, hata: "NOT_FOUND" };
  // Bildirim için randevu kimliği iptalden önce okunur (iptalden sonra jetonla bulunmaz).
  const randevuId = await randevuDetayGetir(jeton).then((d) => d?.appointment_id ?? null, () => null);
  const { error } = await yetkiliIstemci().rpc("cancel_appointment_by_token", { p_token: jeton });
  if (error) return { ok: false, hata: hataKodu(error) };
  if (randevuId) after(() => randevuBildir(randevuId, "iptal"));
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
    p_new_barber_id: null, // DB randevunun kendi berberini korur (başka berbere geçmez); o berber doluysa SLOT_TAKEN
  });
  if (error) return { ok: false, hata: hataKodu(error) };
  const yeni = (data as { appointment_id: string; manage_token: string }[] | null)?.[0];
  if (!yeni?.manage_token) return { ok: false, hata: "GENEL" };
  after(() => randevuBildir(yeni.appointment_id, "degisti"));
  return { ok: true, jeton: yeni.manage_token };
}

// Cihazda kayıtlı randevuların güncel hâli (salon saati değiştirmiş olabilir). Jeton erişim
// yetkisidir; müşteri adı/telefonu döndürülmez. gecersiz: iptal/geçmiş/bulunamadı (cihazdan silinir);
// okunamayan (geçici hata) jeton listede hiç yer almaz, cihazda olduğu gibi kalır.
export type RandevuOzeti =
  | { jeton: string; gecersiz: true }
  | { jeton: string; gecersiz?: false; salon: string; salonSlug: string; baslangic: string; tz: string; puanSon?: string };

export async function randevuOzetleri(jetonlar: string[]): Promise<RandevuOzeti[]> {
  if (!Array.isArray(jetonlar)) return [];
  const gecerli = [...new Set(jetonlar)].filter((j) => typeof j === "string" && JETON.test(j)).slice(0, 5);
  const simdi = Date.now();
  const sonuc = await Promise.all(
    gecerli.map(async (jeton): Promise<RandevuOzeti | null> => {
      let d;
      try {
        d = await randevuDetayGetir(jeton);
      } catch {
        return null;
      }
      if (!d) return { jeton, gecersiz: true };
      const yaklasan = d.status === "confirmed" && Date.parse(d.starts_at) > simdi;
      // Geçmiş ama puan penceresi açık ve henüz puanlanmamış (can_rate, m25): rate_until'a kadar
      // cihazda kalır. Puan verilince bir sonraki açılışta cihazdan düşer (değiştirme yok).
      const puanlanabilir =
        !yaklasan && d.can_rate && !!d.rate_until && Date.parse(d.rate_until) > simdi;
      if (!yaklasan && !puanlanabilir) return { jeton, gecersiz: true };
      if (puanlanabilir) {
        return { jeton, salon: d.salon_name, salonSlug: d.salon_slug, baslangic: d.starts_at, tz: d.salon_timezone, puanSon: d.rate_until! };
      }
      return { jeton, salon: d.salon_name, salonSlug: d.salon_slug, baslangic: d.starts_at, tz: d.salon_timezone };
    }),
  );
  return sonuc.filter((x): x is RandevuOzeti => x !== null);
}

// Randevu puanı (migration 20). Jeton = erişim yetkisi; yalnız salon "geldi" işaretledikten sonra
// 14 gün içinde BİR KEZ verilir, sonradan değiştirilemez (m25: ikinci gönderim ALREADY_RATED). Kurallar
// veritabanında (rate_appointment_by_token); burada yalnız biçim + Turnstile. Turnstile jetonu
// tek kullanımlık: her gönderimde yenisi alınmalı.
type PuanHatasi = keyof typeof metin.puan.hata;
export type PuanSonucu =
  | { ok: true; yildiz: number; sonTarih: string }
  | { ok: false; hata: PuanHatasi; mesaj: string };

function puanHatasi(kod: string): PuanSonucu {
  const k = (kod in metin.puan.hata ? kod : "GENEL") as PuanHatasi;
  return { ok: false, hata: k, mesaj: metin.puan.hata[k] };
}

export async function puanVer(jeton: string, yildiz: number, turnstile: string): Promise<PuanSonucu> {
  if (typeof jeton !== "string" || !JETON.test(jeton)) return puanHatasi("NOT_FOUND");
  if (typeof yildiz !== "number" || !Number.isInteger(yildiz) || yildiz < 1 || yildiz > 5) {
    return puanHatasi("INVALID_INPUT");
  }
  if (typeof turnstile !== "string" || !(await turnstileDogrula(turnstile, "puan"))) return puanHatasi("DOGRULAMA");

  const { data, error } = await yetkiliIstemci().rpc("rate_appointment_by_token", {
    p_token: jeton,
    p_stars: yildiz,
  });
  if (error) return puanHatasi(hataKodu(error));
  // m25: başarı her zaman yeni puandır (edits_left hep 0, changed hep true); imza m20 ile aynı kaldı.
  const r = (data as { stars: number; editable_until: string }[] | null)?.[0];
  if (!r) return puanHatasi("GENEL");
  updateTag(PUAN_ETIKETI);
  return { ok: true, yildiz: r.stars, sonTarih: r.editable_until };
}
