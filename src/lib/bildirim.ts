import "server-only";
import { buildPushHTTPRequest } from "@pushforge/builder";
import { yetkiliIstemci } from "@/lib/supabase/sunucu";
import { ILETISIM_EPOSTA } from "@/lib/metinler";
import { bildirimIcerigi, type BildirimAlici, type BildirimTuru } from "@/lib/bildirim-icerik";

// Web Push gönderimi (panel personeli). Hiçbir hata çağırana taşmaz: bildirim gitmese de randevu
// işlemi başarılıdır. Süresi dolmuş abonelikler (404/410) silinir.
const KONTAK = `mailto:${ILETISIM_EPOSTA}`;

// Kayda yalnız hata türü yazılır: hata metni abonelik adresini (cihaza özgü kimlik) içerebilir.
function hataTuru(e: unknown): string {
  return e instanceof Error ? e.name : typeof e;
}

function ozelAnahtar(): string | null {
  return process.env.VAPID_PRIVATE_JWK || null;
}

async function gonder(alici: Pick<BildirimAlici, "endpoint" | "p256dh" | "auth">, yuk: Record<string, string>) {
  const jwk = ozelAnahtar();
  if (!jwk) return;
  try {
    const { endpoint, headers, body } = await buildPushHTTPRequest({
      privateJWK: jwk,
      subscription: { endpoint: alici.endpoint, keys: { p256dh: alici.p256dh, auth: alici.auth } },
      message: { payload: yuk, adminContact: KONTAK, options: { ttl: 3600, urgency: "high" } },
    });
    const r = await fetch(endpoint, { method: "POST", headers, body });
    if (r.status === 404 || r.status === 410) {
      await yetkiliIstemci().from("push_subscriptions").delete().eq("endpoint", alici.endpoint);
    }
  } catch (e) {
    console.error("[bildirim] gönderilemedi", hataTuru(e));
  }
}

export async function randevuBildir(randevuId: string, tur: BildirimTuru): Promise<void> {
  if (!ozelAnahtar()) return;
  try {
    const { data, error } = await yetkiliIstemci().rpc("push_recipients", { p_appointment_id: randevuId });
    if (error || !data) return;
    await Promise.all((data as BildirimAlici[]).map((a) => gonder(a, bildirimIcerigi(tur, a, randevuId))));
  } catch (e) {
    console.error("[bildirim] alıcılar okunamadı", hataTuru(e));
  }
}

// Panelde "Deneme bildirimi gönder": yalnız oturumdaki kullanıcının bu cihazına.
export async function denemeBildir(
  abonelik: Pick<BildirimAlici, "endpoint" | "p256dh" | "auth">,
  yuk: Record<string, string>,
): Promise<void> {
  await gonder(abonelik, yuk);
}
