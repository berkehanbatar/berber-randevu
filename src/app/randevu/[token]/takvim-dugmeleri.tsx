"use client";

import type { CSSProperties } from "react";
import { CalendarDays, CalendarPlus } from "lucide-react";
import { metin } from "@/lib/metinler";
import type { RandevuDetay } from "@/lib/veri";
import { googleTakvimAdresi, icsMetni, type TakvimRandevusu } from "@/lib/paylasim";

// Telefonun kendi takvimi hatırlatıcı olur (SMS/e-posta yok). Dosya cihazda üretilir.
// `ilk`: eylem düğmelerinin sayfadaki sıra başlangıcı (`--i`, hareket katmanı için).
export function TakvimDugmeleri({ detay: d, ilk = 0 }: { detay: RandevuDetay; ilk?: number }) {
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
    <section className="mk-bolum">
      <p className="mk-bolum-baslik">{metin.yonet.takvimIpucu}</p>
      <div className="mk-hap-izgara">
        <button
          type="button"
          onClick={indir}
          data-bilet-eylem
          data-eylem-vurgu
          style={{ "--i": ilk } as CSSProperties}
          className="mk-hap"
        >
          <CalendarPlus aria-hidden />
          {metin.yonet.takvimeEkle}
        </button>
        <a
          href={googleTakvimAdresi(r)}
          target="_blank"
          rel="noopener noreferrer"
          data-bilet-eylem
          style={{ "--i": ilk + 1 } as CSSProperties}
          className="mk-hap"
        >
          <CalendarDays aria-hidden />
          {metin.yonet.googleTakvim}
        </a>
      </div>
    </section>
  );
}
