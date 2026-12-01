import { MessageCircle } from "lucide-react";
import { metin } from "@/lib/metinler";
import type { RandevuDetay } from "@/lib/veri";
import { whatsappAdresi, whatsappNumarasi } from "@/lib/paylasim";
import { tamTarih } from "@/lib/zaman";
import { buttonVariants } from "@/components/ui/button";

// Hazır mesajla WhatsApp açılır; mesajı müşteri kendisi gönderir. Bağlantıda yönetim jetonu yok.
// Salon numarası sabit hatsa yalnız "Paylaş" görünür.
export function WhatsappDugmeleri({ detay: d }: { detay: RandevuDetay }) {
  const numara = whatsappNumarasi(d.salon_phone);
  const tarih = tamTarih(d.starts_at, d.salon_timezone);
  const sinif = buttonVariants({ variant: "outline", size: "lg", className: "w-full sm:w-auto" });
  const dugmeler = [
    ...(numara
      ? [
          { ad: metin.yonet.salonaYaz, url: whatsappAdresi(numara, metin.yonet.yazMesaji(tarih)) },
          { ad: metin.yonet.gecikiyorum, url: whatsappAdresi(numara, metin.yonet.gecikmeMesaji(tarih, d.customer_name)) },
        ]
      : []),
    {
      ad: metin.yonet.paylas,
      url: whatsappAdresi(null, metin.yonet.paylasMesaji(d.salon_name, tarih, d.barber_name, d.service_name)),
    },
  ];

  return (
    <section className="flex flex-col gap-2">
      <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
        <MessageCircle aria-hidden className="size-4" />
        {metin.yonet.whatsappBaslik}
      </p>
      <div className="grid grid-cols-2 gap-2 sm:flex [&>*:last-child:nth-child(odd)]:col-span-2">
        {dugmeler.map((b) => (
          <a key={b.ad} href={b.url} target="_blank" rel="noopener noreferrer" className={sinif}>
            {b.ad}
          </a>
        ))}
      </div>
    </section>
  );
}
