import type { CSSProperties } from "react";
import { Clock, MessageCircle, Share2 } from "lucide-react";
import { metin } from "@/lib/metinler";
import type { RandevuDetay } from "@/lib/veri";
import { whatsappAdresi, whatsappNumarasi } from "@/lib/paylasim";
import { tamTarih } from "@/lib/zaman";

// Hazır mesajla WhatsApp açılır; mesajı müşteri kendisi gönderir. Bağlantıda yönetim jetonu yok.
// Salon numarası sabit hatsa yalnız "Paylaş" görünür.
// `ilk`: eylem düğmelerinin sayfadaki sıra başlangıcı (`--i`, hareket katmanı için).
export function WhatsappDugmeleri({ detay: d, ilk = 0 }: { detay: RandevuDetay; ilk?: number }) {
  const numara = whatsappNumarasi(d.salon_phone);
  const tarih = tamTarih(d.starts_at, d.salon_timezone);
  const dugmeler = [
    ...(numara
      ? [
          { ad: metin.yonet.salonaYaz, ikon: MessageCircle, url: whatsappAdresi(numara, metin.yonet.yazMesaji(tarih)) },
          {
            ad: metin.yonet.gecikiyorum,
            ikon: Clock,
            url: whatsappAdresi(numara, metin.yonet.gecikmeMesaji(tarih, d.customer_name)),
          },
        ]
      : []),
    {
      ad: metin.yonet.paylas,
      ikon: Share2,
      url: whatsappAdresi(null, metin.yonet.paylasMesaji(d.salon_name, tarih, d.barber_name, d.service_name)),
    },
  ];

  return (
    <section className="mk-bolum">
      <p className="mk-bolum-baslik">
        <MessageCircle aria-hidden />
        {metin.yonet.whatsappBaslik}
      </p>
      <div className="mk-hap-izgara">
        {dugmeler.map((b, i) => (
          <a
            key={b.ad}
            href={b.url}
            target="_blank"
            rel="noopener noreferrer"
            data-bilet-eylem
            style={{ "--i": ilk + i } as CSSProperties}
            className="mk-hap"
          >
            <b.ikon aria-hidden />
            {b.ad}
          </a>
        ))}
      </div>
    </section>
  );
}
