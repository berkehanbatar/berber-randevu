import { refresh, updateTag } from "next/cache";
import { SALON_ETIKETI } from "@/lib/veri";
import { metin, hataMetni } from "@/lib/metinler";
import { FOTO_KOVA } from "@/lib/foto";
import type { panelSalonu } from "@/lib/panel";
import type { UyariRandevusu } from "@/lib/mesai";

// Panel server action'larının ortak yardımcıları (actions.ts, foto-actions.ts, takvim-actions.ts).
// "use server" dosyası yalnız async işlev dışa verebildiği için ayrı dosyada.
// liste: ayrıntı satırları (ör. etkilenen randevular). onay: işlem yapılmadı; bu etiketli düğmeyle
// aynı form yineDe=1 ile yeniden gönderilirse yapılır (PanelForm). uyari: kaydedildi ama dikkat (sarı).
export type Durum = { ok: boolean; mesaj: string; liste?: string[]; onay?: string; uyari?: boolean } | null;

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const SAAT = /^([01]\d|2[0-3]):[0-5]\d$/;

export const yazi = (fd: FormData, ad: string) => {
  const v = fd.get(ad);
  return typeof v === "string" ? v.trim() : "";
};
export const kimlik = (fd: FormData, ad: string) => {
  const v = yazi(fd, ad);
  return UUID.test(v) ? v : null;
};
export const hata = (kod: string): Durum => ({ ok: false, mesaj: hataMetni(kod) });
export const tamam = (
  mesaj: string = metin.panel.kaydedildi,
  ek?: { liste: string[]; uyari: true },
): Durum => {
  updateTag(SALON_ETIKETI); // salon vitrini önbelleği (lib/veri.ts)
  refresh();
  return { ok: true, mesaj, ...ek };
};
// Onay isteği: işlem yapılmadı, etkilenenler listelenir (bkz. Durum.onay).
export const onayIste = (mesaj: string, liste: string[], dugme: string): Durum => ({ ok: false, mesaj, liste, onay: dugme });
// Alan adı "yineDe": "onay" rıza kutularında kullanılıyor (ör. panelden randevu ekleme).
export const onaylandi = (fd: FormData) => yazi(fd, "yineDe") === "1";
// Takvim (randevu) değişikliği: randevular vitrin önbelleğinde değil (boş saatler canlı sorgulanır),
// tüm salonların önbelleğini temizlemeye gerek yok; yalnız panel sayfası yenilenir.
export const takvimTamam = (mesaj: string): Durum => {
  refresh();
  return { ok: true, mesaj };
};
// Postgres hata kodları: 23P01 çakışma (EXCLUDE), 23514 CHECK ihlali; P0001 bizim kodlarımız
export function dbHatasi(e: { code?: string; message?: string }): Durum {
  if (e.code === "23P01") return hata("OVERLAP");
  if (e.code === "23514" || e.code === "22007" || e.code === "22P02" || e.code === "23503") return hata("INVALID_INPUT");
  if (e.code === "P0001" && /^[A-Z_]+$/.test(e.message ?? "")) return hata(e.message!);
  return hata("GENEL");
}

// İleri tarihli onaylı randevular (uyarı listeleri). Oturum istemcisiyle okunur: RLS, kişinin panelde
// göremediği randevuyu döndürmez. aralik [bas, son) verilirse yalnız onunla çakışanlar.
export async function ileriRandevular(
  db: Awaited<ReturnType<typeof panelSalonu>>["db"],
  berberler: string[],
  aralik?: [string, string],
) {
  let q = db
    .from("appointments")
    .select("starts_at, ends_at, customer_name, customer_phone, barbers(name)")
    .in("barber_id", berberler)
    .eq("status", "confirmed")
    .gt("starts_at", new Date().toISOString());
  if (aralik) q = q.lt("starts_at", aralik[1]).gt("ends_at", aralik[0]);
  const { data, error } = await q.order("starts_at").limit(1000);
  return { randevular: (data ?? []) as unknown as UyariRandevusu[], error };
}

// Fotoğrafı ve onay kaydını kaldırır; berber pasife alınırken de çağrılır (KVKK: saklama).
export async function fotoyuKaldir(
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
