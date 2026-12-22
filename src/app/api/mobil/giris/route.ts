import { girisKimligi } from "@/lib/kullanici-adi";
import { metin } from "@/lib/metinler";
import { govdeOku, metinAl, sifreDene, yanit } from "@/lib/mobil-api";

// iPhone uygulaması girişi. Başarıda oturum jetonları döner; uygulama bunları cihazın
// anahtar zincirinde saklar ve yenilemeyi doğrudan Supabase ile yapar.
export async function POST(req: Request) {
  const g = await govdeOku(req);
  const eposta = girisKimligi(metinAl(g, "eposta", 254)) ?? "";
  const sifre = metinAl(g, "sifre", 200);
  if (!eposta || !sifre || !/^[!-~]+@[!-~]+$/.test(eposta)) return yanit({ hata: metin.panel.giris.hatali }, 400);
  const s = await sifreDene(req, eposta, sifre, metinAl(g, "turnstile", 2048));
  if ("hata" in s) return yanit({ hata: s.hata }, 401);
  return yanit({ access_token: s.oturum.access_token, refresh_token: s.oturum.refresh_token });
}
