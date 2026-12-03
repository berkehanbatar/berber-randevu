import type { Metadata } from "next";
import { Suspense } from "react";
import { metin } from "@/lib/metinler";
import { salonOnizlemeGetir } from "@/lib/panel";
import { MarkaKok } from "@/components/marka/marka-kok";
import { SalonGorunumu } from "../../[slug]/salon-gorunumu";

// Salon sayfasının önizlemesi: sahip, salon yayında değilken de müşterinin göreceği sayfayı görür.
// Panel düzeninin dışında (müşteri sayfasıyla aynı görünüm); yetkiyi sahipSalonu() + RLS uygular.
export const metadata: Metadata = { title: metin.panel.onizleme.baslik, robots: { index: false, follow: false } };

async function Icerik() {
  const veri = await salonOnizlemeGetir();
  return (
    <>
      <p role="status" className="sticky top-0 z-50 bg-warning px-4 py-2 text-center text-sm font-medium text-black">
        {metin.panel.onizleme.serit}
      </p>
      <SalonGorunumu veri={veri} onizleme={{ geriHref: "/panel/salon", geriEtiket: metin.panel.onizleme.geri }} />
    </>
  );
}

export default function OnizlemeSayfasi() {
  return (
    <MarkaKok sayfa="salon" className="flex w-full flex-1 flex-col">
      <Suspense fallback={<p className="mk-soluk mk-salon">{metin.genel.yukleniyor}</p>}>
        <Icerik />
      </Suspense>
    </MarkaKok>
  );
}
