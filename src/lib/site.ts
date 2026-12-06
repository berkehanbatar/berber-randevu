import { metin } from "@/lib/metinler";

// Sitenin kök adresi: canonical, sitemap, llms.txt ve yapısal veri mutlak adres ister.
// Özel alan adına geçilince NEXT_PUBLIC_SITE_URL ile değiştirilir (sonunda "/" olmadan).
export const SITE_ADRESI = (process.env.NEXT_PUBLIC_SITE_URL || "https://berber-randevu.berberrandevu.workers.dev").replace(/\/+$/, "");

// Sayfa düzeyindeki openGraph, layout'takini birleştirmeden ezer: ortak alanlar her yerde yayılır.
// Paylaşım görseli (public/og.png, 1200x630: ana sayfanın açılış görünümü). Salon sayfası kendi kapağıyla ezer.
export const OG_GORSEL = { url: "/og.png", width: 1200, height: 630, alt: metin.seo.ogAlt };
export const OG_TEMEL = { siteName: metin.site.ad, locale: "tr_TR", type: "website" as const, images: [OG_GORSEL] };

export const mutlakAdres = (yol: string) => `${SITE_ADRESI}${yol.startsWith("/") ? yol : `/${yol}`}`;
