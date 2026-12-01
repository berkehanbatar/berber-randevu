"use client";

import { CalendarPlus } from "lucide-react";
import { metin } from "@/lib/metinler";
import type { RandevuDetay } from "@/lib/veri";
import { googleTakvimAdresi, icsMetni, type TakvimRandevusu } from "@/lib/paylasim";
import { buttonVariants } from "@/components/ui/button";
import { Button } from "@/components/ui/button";

// Telefonun kendi takvimi hatırlatıcı olur (SMS/e-posta yok). Dosya cihazda üretilir.
export function TakvimDugmeleri({ detay: d }: { detay: RandevuDetay }) {
  const r: TakvimRandevusu = {
    kimlik: d.appointment_id,
    baslik: metin.yonet.takvimBaslik(d.salon_name),
    aciklama: metin.yonet.takvimAciklama(d.service_name, d.barber_name),
    konum: d.salon_address,
    baslangic: d.starts_at,
    bitis: d.ends_at,
  };

  function indir() {
    const url = URL.createObjectURL(new Blob([icsMetni(r)], { type: "text/calendar;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "randevu.ics";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }

  return (
    <section className="flex flex-col gap-2">
      <p className="text-sm text-muted-foreground">{metin.yonet.takvimIpucu}</p>
      <div className="grid grid-cols-2 gap-2 sm:flex">
        <Button variant="outline" size="lg" onClick={indir} className="w-full sm:w-auto">
          <CalendarPlus aria-hidden />
          {metin.yonet.takvimeEkle}
        </Button>
        <a
          href={googleTakvimAdresi(r)}
          target="_blank"
          rel="noopener noreferrer"
          className={buttonVariants({ variant: "outline", size: "lg", className: "w-full sm:w-auto" })}
        >
          {metin.yonet.googleTakvim}
        </a>
      </div>
    </section>
  );
}
