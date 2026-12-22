import { revalidateTag } from "next/cache";
import { appleCoz, ImzaHatasi } from "@/lib/apple-imza";
import { islemiIsle } from "@/lib/apple-uyelik";
import { govdeOku, yanit } from "@/lib/mobil-api";
import { APPLE_PAKET } from "@/lib/uyelik-urun";
import { SALON_ETIKETI } from "@/lib/veri";

// App Store Sunucu Bildirimleri V2: yenileme, iade, iade iptali. Adres herkese açıktır; güven
// Apple imzasından gelir. 200 dışındaki yanıtta Apple bildirimi günler içinde yeniden dener.
const ISLENEN = new Set(["SUBSCRIBED", "DID_RENEW", "OFFER_REDEEMED", "REFUND", "REVOKE", "REFUND_REVERSED"]);

export async function POST(req: Request) {
  try {
    const b = await appleCoz((await govdeOku(req, 60_000)).signedPayload);
    const veri = (b.data ?? {}) as Record<string, unknown>;
    if (!ISLENEN.has(String(b.notificationType)) || !veri.signedTransactionInfo) return yanit({ tamam: true });
    if (veri.bundleId !== APPLE_PAKET) throw new ImzaHatasi("başka uygulama");
    const s = await islemiIsle(veri.signedTransactionInfo, null, b.notificationType === "REFUND_REVERSED");
    if ("hata" in s) {
      console.error("[apple-bildirim] işlenemedi", b.notificationType, s.hata);
      // Silinmiş ya da bilinmeyen salon: tekrar denemenin yararı yok.
      return yanit({ tamam: s.hata !== "GENEL" }, s.hata === "GENEL" ? 500 : 200);
    }
    revalidateTag(SALON_ETIKETI, { expire: 0 });
    return yanit({ tamam: true });
  } catch (e) {
    if (!(e instanceof ImzaHatasi)) throw e;
    return yanit({ tamam: false }, 400);
  }
}
