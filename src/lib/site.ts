// Sitenin kök adresi: canonical, sitemap, llms.txt ve yapısal veri mutlak adres ister.
// Özel alan adına geçilince NEXT_PUBLIC_SITE_URL ile değiştirilir (sonunda "/" olmadan).
export const SITE_ADRESI = (process.env.NEXT_PUBLIC_SITE_URL || "https://berber-randevu.berberrandevu.workers.dev").replace(/\/+$/, "");

export const mutlakAdres = (yol: string) => `${SITE_ADRESI}${yol.startsWith("/") ? yol : `/${yol}`}`;
