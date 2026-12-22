import "server-only";
import { yetkiliIstemci } from "@/lib/supabase/sunucu";
import { appleCoz, ImzaHatasi } from "@/lib/apple-imza";
import { APPLE_PAKET, UYELIK_URUNU } from "@/lib/uyelik-urun";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const metinMi = (v: unknown): v is string => typeof v === "string" && v.length > 0 && v.length <= 64;

// Apple imzalı işlemi doğrular ve salonun üyeliğine işler (migration 59, uyelik_apple_isle).
// salonId: uygulamadan gelen istekte oturumdaki sahibin salonu; Apple bildiriminde yok.
// Makbuzdaki salon (appAccountToken) hâlâ duruyor ve istekteki salon değilse veritabanı reddeder.
export async function islemiIsle(jws: unknown, salonId: string | null, geriYukle = false): Promise<{ bitis: string } | { hata: string }> {
  const i = await appleCoz(jws);
  if (i.bundleId !== APPLE_PAKET || i.productId !== UYELIK_URUNU) throw new ImzaHatasi("başka uygulama ya da ürün");
  if (!metinMi(i.transactionId) || !metinMi(i.originalTransactionId) || !Number.isFinite(i.expiresDate)) throw new ImzaHatasi("eksik alan");
  if (i.environment !== "Production" && i.environment !== "Sandbox") throw new ImzaHatasi("ortam");
  const makbuzSalon = typeof i.appAccountToken === "string" && UUID.test(i.appAccountToken) ? i.appAccountToken.toLowerCase() : null;

  const { data, error } = await yetkiliIstemci().rpc("uyelik_apple_isle", {
    p_makbuz_salon: makbuzSalon,
    p_oturum_salon: salonId,
    p_islem: i.transactionId,
    p_orijinal: i.originalTransactionId,
    p_urun: i.productId,
    p_ortam: i.environment,
    p_bitis: new Date(i.expiresDate as number).toISOString(),
    p_iade: Number.isFinite(i.revocationDate) ? new Date(i.revocationDate as number).toISOString() : null,
    p_tutar: i.currency === "TRY" && Number.isFinite(i.price) ? (i.price as number) / 1000 : null, // Apple: binde bir
    p_geri_yukle: geriYukle,
  });
  if (error) return { hata: error.code === "P0001" && /^[A-Z_]+$/.test(error.message) ? error.message : "GENEL" };
  return { bitis: data as string };
}
