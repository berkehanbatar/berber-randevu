import type { Metadata } from "next";
import { OG_TEMEL } from "@/lib/site";
import { metin, AYDINLATMA_SURUMU } from "@/lib/metinler";
import { AydinlatmaSayfasi } from "@/components/marka/aydinlatma-sayfasi";

export const metadata: Metadata = {
  title: metin.aydinlatma.baslik,
  description: metin.seo.aydinlatmaAciklama,
  alternates: { canonical: "/aydinlatma" },
  openGraph: {
    ...OG_TEMEL,
    title: `${metin.aydinlatma.baslik} – ${metin.site.ad}`,
    description: metin.seo.aydinlatmaAciklama,
    url: "/aydinlatma",
  },
};

export default function Aydinlatma() {
  return <AydinlatmaSayfasi baslik={metin.aydinlatma.baslik} paragraflar={metin.aydinlatma.paragraflar} surum={AYDINLATMA_SURUMU} ilgili={{ href: "/aydinlatma/cerezler", ad: metin.cerez.baslik }} />;
}
