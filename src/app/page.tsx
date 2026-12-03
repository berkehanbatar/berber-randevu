import type { Metadata } from "next";
import { cn } from "@/lib/utils";
import { metin } from "@/lib/metinler";
import { OG_TEMEL } from "@/lib/site";
import { jsonLdMetni, siteYapisalVerisi } from "@/lib/yapisal-veri";
import { Randevularim } from "@/components/randevularim";
// Ortak marka parçaları anasayfa.css'ten ÖNCE (ana sayfanın geçersiz kılmaları sonra gelir).
import "@/components/marka/direk.css";
import "@/components/marka/dugme.css";
import "@/components/marka/madalyon.css";
import "@/components/anasayfa/anasayfa.css";
import "@/components/anasayfa/hareket.css";
import { serifItalik } from "@/components/anasayfa/yazi-tipleri";
import { Acilis } from "@/components/anasayfa/acilis";
import { Giris } from "@/components/anasayfa/giris";
import { Serit } from "@/components/anasayfa/serit";
import { SalonlarBolumu } from "@/components/anasayfa/salonlar";
import { Ayrac } from "@/components/anasayfa/ayrac";
import { Nasil } from "@/components/anasayfa/nasil";
import { Sahiplere } from "@/components/anasayfa/sahiplere";
import { AltBilgi } from "@/components/anasayfa/alt-bilgi";
import { AnasayfaHareket } from "@/components/anasayfa/hareket";

// Salon kartlarında berber fotoğrafı olabilir (F5/F7, KVKK): arama motorları ana sayfa görsellerini
// dizine eklemesin.
export const metadata: Metadata = {
  title: { absolute: metin.seo.anaBaslik },
  description: metin.seo.anaAciklama,
  alternates: { canonical: "/" },
  openGraph: {
    ...OG_TEMEL,
    title: metin.seo.anaBaslik,
    description: metin.seo.anaAciklama,
    url: "/",
  },
  robots: { noimageindex: true },
};

// Bölüm sırası (Tur 1b §4): Açılış → Giriş + Dalış → Kayan şerit → Randevularım → Salonlar
// → ayraç → Nasıl çalışır → ayraç → Salon sahiplerine → Alt bilgi.
export default function Home() {
  // Yapısal veri <main> dışında: animasyonlar main'in çocuklarını sayar/seçer, onlara dokunmasın.
  return (
    <>
      <main id="ust" className={cn("as-kok", serifItalik.variable)}>
        <Acilis />
        <Giris />
        <Serit />
        <div className="as-randevularim">
          <Randevularim />
        </div>
        <SalonlarBolumu />
        <Ayrac />
        <Nasil />
        <Ayrac />
        <Sahiplere />
        <AltBilgi />
        <AnasayfaHareket />
      </main>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdMetni(siteYapisalVerisi()) }}
      />
    </>
  );
}
