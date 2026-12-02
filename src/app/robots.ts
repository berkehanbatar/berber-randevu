import type { MetadataRoute } from "next";

// Arama motorları: salon sayfaları açık; panel ve kişisel randevu bağlantıları (/randevu/<jeton>) kapalı.
// Bu sayfalar ayrıca noindex döner; robots.txt yalnız taramayı azaltır, erişimi engellemez.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/panel", "/randevu/"] },
  };
}
