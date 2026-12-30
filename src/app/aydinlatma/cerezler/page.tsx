import type { Metadata } from "next";
import { OG_TEMEL } from "@/lib/site";
import { metin, CEREZ_SURUMU } from "@/lib/metinler";
import { AydinlatmaSayfasi } from "@/components/marka/aydinlatma-sayfasi";

// Adres /aydinlatma altında: "aydinlatma" zaten yasaklı salon adresi (migration 33), yeni ad ayırmak gerekmez.
export const metadata: Metadata = {
  title: metin.cerez.baslik,
  description: metin.cerez.aciklama,
  alternates: { canonical: "/aydinlatma/cerezler" },
  openGraph: {
    ...OG_TEMEL,
    title: `${metin.cerez.baslik} – ${metin.site.ad}`,
    description: metin.cerez.aciklama,
    url: "/aydinlatma/cerezler",
  },
};

export default function Cerezler() {
  return (
    <AydinlatmaSayfasi
      baslik={metin.cerez.baslik}
      paragraflar={metin.cerez.paragraflar}
      surum={CEREZ_SURUMU}
      ilgili={{ href: "/aydinlatma", ad: metin.aydinlatma.baslik }}
    />
  );
}
