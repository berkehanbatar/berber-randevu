import { revalidateTag } from "next/cache";
import { PODYUM_ETIKETI, SALON_ETIKETI } from "@/lib/veri";
import { hataYaniti, mobilOturum, mobilSalon, yanit } from "@/lib/mobil-api";

// Uygulama salon bilgisini (hizmet, fiyat, kuaför...) doğrudan veritabanına yazar; salon sayfasının
// önbelleği burada temizlenir. Çağrılmasa da önbellek birkaç dakikada kendiliğinden yenilenir.
export async function POST(req: Request) {
  if (!(await mobilSalon(req))) {
    // Yönetim ekranından (salona girmeden) yayına alma ve ödeme de vitrini değiştirir.
    const o = await mobilOturum(req);
    if (!o || (await o.db.rpc("is_admin")).data !== true) return hataYaniti("NOT_OWNER", 401);
  }
  revalidateTag(SALON_ETIKETI, { expire: 0 });
  revalidateTag(PODYUM_ETIKETI, { expire: 0 });
  return yanit({ tamam: true });
}
