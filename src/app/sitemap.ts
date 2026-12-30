import type { MetadataRoute } from "next";
import { salonlariGetir } from "@/lib/veri";
import { mutlakAdres } from "@/lib/site";

// Yalnız herkese açık sayfalar: ana sayfa, yayındaki salonlar, SSS, aydınlatma metni, çerez politikası.
// Panel, kişisel randevu bağlantıları ve randevu akışı (noindex) girmez.
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const salonlar = await salonlariGetir();
  return [
    { url: mutlakAdres("/"), changeFrequency: "daily", priority: 1 },
    ...salonlar.map((s) => ({ url: mutlakAdres(`/${s.slug}`), changeFrequency: "daily" as const, priority: 0.8 })),
    { url: mutlakAdres("/sss"), changeFrequency: "monthly", priority: 0.5 },
    { url: mutlakAdres("/aydinlatma"), changeFrequency: "yearly", priority: 0.2 },
    { url: mutlakAdres("/aydinlatma/cerezler"), changeFrequency: "yearly", priority: 0.2 },
  ];
}
