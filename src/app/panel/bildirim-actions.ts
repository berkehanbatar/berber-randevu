"use server";

import { panelOturumu } from "@/lib/panel";
import { denemeBildir } from "@/lib/bildirim";
import { metin, BILDIRIM_ONAY_SURUMU } from "@/lib/metinler";

// Panel anlık bildirim aboneliği. Yetki DB'de (push_subscribe: gerçek sahip ya da aktif berber;
// yönetici destek erişimi abone olamaz). Buradaki kontroller girdi temizliği içindir.
export type Abonelik = { endpoint: string; p256dh: string; auth: string };

// Yalnız bilinen tarayıcı push servisleri: sunucu bu adrese istek atar, keyfi adres (iç ağ,
// başka site) kayıt edilemez (SSRF).
const PUSH_HOSTLARI = [/^fcm\.googleapis\.com$/, /\.push\.services\.mozilla\.com$/, /\.push\.apple\.com$/, /\.notify\.windows\.com$/];
function pushAdresi(adres: string): boolean {
  try {
    const u = new URL(adres);
    return u.protocol === "https:" && !u.port && PUSH_HOSTLARI.some((r) => r.test(u.hostname));
  } catch {
    return false;
  }
}

function gecerli(a: unknown): a is Abonelik {
  if (!a || typeof a !== "object") return false;
  const { endpoint, p256dh, auth } = a as Record<string, unknown>;
  return (
    typeof endpoint === "string" && endpoint.length <= 1000 && pushAdresi(endpoint) &&
    typeof p256dh === "string" && p256dh.length >= 40 && p256dh.length <= 200 &&
    typeof auth === "string" && auth.length >= 10 && auth.length <= 100
  );
}

export async function bildirimAboneOl(a: Abonelik, riza: boolean): Promise<boolean> {
  if (riza !== true || !gecerli(a)) return false;
  const { db, salon } = await panelOturumu();
  if (!salon) return false;
  const { error } = await db.rpc("push_subscribe", {
    p_salon_id: salon.id,
    p_endpoint: a.endpoint,
    p_p256dh: a.p256dh,
    p_auth: a.auth,
    p_consent_version: BILDIRIM_ONAY_SURUMU,
  });
  return !error;
}

export async function bildirimBirak(endpoint: string): Promise<void> {
  if (typeof endpoint !== "string" || endpoint.length > 1000) return;
  const { db } = await panelOturumu();
  await db.rpc("push_unsubscribe", { p_endpoint: endpoint });
}

// "eski": bu cihaz önceki rıza metnine onay vermiş (m55: müşteri adı yoktu). Panel yeniden onay ister;
// kayıt durduğu için "Bu cihazda kapat" da gösterilir (rızayı geri alma yolu kapanmasın).
export async function bildirimDurumu(endpoint: string): Promise<"guncel" | "eski" | "yok"> {
  if (typeof endpoint !== "string" || endpoint.length > 1000) return "yok";
  const { db } = await panelOturumu();
  const [guncel, herhangi] = await Promise.all([
    db.rpc("push_is_subscribed", { p_endpoint: endpoint, p_consent_version: BILDIRIM_ONAY_SURUMU }),
    db.rpc("push_is_subscribed", { p_endpoint: endpoint }),
  ]);
  if (guncel.data === true) return "guncel";
  return herhangi.data === true ? "eski" : "yok";
}

// Yalnız kendi kayıtlı aboneliğine (sunucu keyfi adrese bildirim yollamaz).
export async function bildirimDene(a: Abonelik): Promise<boolean> {
  if (!gecerli(a) || !(await bildirimDurumu(a.endpoint))) return false;
  const b = metin.panel.bildirim;
  await denemeBildir(a, { title: b.denemeBaslik, body: b.denemeGovde, url: "/panel", tag: "deneme" });
  return true;
}
