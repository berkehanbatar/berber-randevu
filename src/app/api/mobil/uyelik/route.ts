import { revalidateTag } from "next/cache";
import { ImzaHatasi } from "@/lib/apple-imza";
import { islemiIsle } from "@/lib/apple-uyelik";
import { govdeOku, hataYaniti, mobilOturum, yanit } from "@/lib/mobil-api";
import { SALON_ETIKETI } from "@/lib/veri";

// Uygulamadan satın alınan (ya da geri yüklenen) aylık üyelik. Uygulama işlemi ancak bu yanıt
// başarılıysa App Store'a "tamam" der; yoksa Apple aynı işlemi sonraki açılışta yeniden verir.
export async function POST(req: Request) {
  const o = await mobilOturum(req);
  if (!o) return hataYaniti("NOT_OWNER", 401);
  // Süresi dolmuş ya da hazırlıktaki salonun sahibi de ödeyebilmeli: panel_me yerine panel_uyelik.
  const { data, error } = await o.db.rpc("panel_uyelik");
  if (error) return hataYaniti("GENEL", 500);
  const salonId = (data as { salon_id: string }[] | null)?.[0]?.salon_id;
  if (!salonId) return hataYaniti("NOT_OWNER", 403);
  try {
    const s = await islemiIsle((await govdeOku(req, 60_000)).makbuz, salonId);
    if ("hata" in s) return hataYaniti(s.hata, s.hata === "GENEL" ? 500 : 409);
    revalidateTag(SALON_ETIKETI, { expire: 0 }); // yeniden açılan salon listeye dönsün
    return yanit({ bitis: s.bitis });
  } catch (e) {
    if (!(e instanceof ImzaHatasi)) throw e;
    console.warn("[uyelik] makbuz reddedildi:", e.message);
    return hataYaniti("MAKBUZ_GECERSIZ");
  }
}
