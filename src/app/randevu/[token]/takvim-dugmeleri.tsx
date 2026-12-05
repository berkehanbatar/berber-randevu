import type { CSSProperties } from "react";
import { CalendarDays, CalendarPlus } from "lucide-react";
import { metin } from "@/lib/metinler";
import type { RandevuDetay } from "@/lib/veri";
import { googleTakvimAdresi, takvimRandevusu } from "@/lib/paylasim";

// Telefonun kendi takvimi hatırlatıcı olur (SMS/e-posta yok).
// "Takvime ekle" sunucudaki takvim.ics adresini açar: iPhone/Mac doğrudan "Etkinlik ekle" gösterir
// (eskiden blob + download vardı, dosya indiriyordu). Android için Google Takvim düğmesi.
// `ilk`: eylem düğmelerinin sayfadaki sıra başlangıcı (`--i`, hareket katmanı için).
export function TakvimDugmeleri({ detay: d, jeton, ilk = 0 }: { detay: RandevuDetay; jeton: string; ilk?: number }) {
  return (
    <section className="mk-bolum">
      <p className="mk-bolum-baslik">{metin.yonet.takvimIpucu}</p>
      <div className="mk-hap-izgara">
        <a
          href={`/randevu/${jeton}/takvim.ics`}
          rel="nofollow"
          data-bilet-eylem
          data-eylem-vurgu
          style={{ "--i": ilk } as CSSProperties}
          className="mk-hap"
        >
          <CalendarPlus aria-hidden />
          {metin.yonet.takvimeEkle}
        </a>
        <a
          href={googleTakvimAdresi(takvimRandevusu(d))}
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
