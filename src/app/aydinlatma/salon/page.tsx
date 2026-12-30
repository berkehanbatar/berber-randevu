import type { Metadata } from "next";
import { metin, SAHIP_AYDINLATMA_SURUMU } from "@/lib/metinler";
import { AydinlatmaSayfasi } from "@/components/marka/aydinlatma-sayfasi";

// Salon sahibi metni: iPhone uygulamasında hesap açmadan önce okunabilsin diye giriş gerektirmez.
export const metadata: Metadata = {
  title: metin.panel.hesap.sahipAydinlatmaBaslik,
  alternates: { canonical: "/aydinlatma/salon" },
  robots: { index: false },
};

export default function SalonAydinlatma() {
  const m = metin.panel.hesap;
  return <AydinlatmaSayfasi baslik={m.sahipAydinlatmaBaslik} paragraflar={m.sahipAydinlatma} surum={SAHIP_AYDINLATMA_SURUMU} ilgili={{ href: "/aydinlatma/cerezler", ad: metin.cerez.baslik }} />;
}
