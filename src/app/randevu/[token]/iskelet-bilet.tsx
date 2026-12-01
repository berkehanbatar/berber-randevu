import { ViewTransition } from "react";
import { metin } from "@/lib/metinler";
import { Bilet } from "@/components/marka/bilet";

// Suspense yedeği: gerçek biletle aynı bileşen ve ölçü (CLS), metinler saydam yer tutucu
// (marka-hareket.css `.mk-iskelet`). Gerçek biletle aynı `bilet` VT adını taşır → akış açılınca
// iskelet bilete morf eder. `enter`: koçandan gelişte (koçan da `bilet` adını alır) morf sınıfı. Görünmez, odaklanamaz (inert); ekran okuyucuya yalnız "Yükleniyor…".
const Y = (n: number) => "0".repeat(n);

export function IskeletBilet() {
  return (
    <div className="mk-randevu">
      <p role="status" className="sr-only">
        {metin.genel.yukleniyor}
      </p>
      <div className="mk-randevu-ust" aria-hidden="true">
        <p className="mk-baslik">{metin.yonet.baslik}</p>
      </div>
      <div className="mk-randevu-izgara flex flex-col gap-5">
        <ViewTransition name="bilet" share="bilet-morf" enter="bilet-gir" default="none">
          <div className="mk-iskelet" inert aria-hidden="true">
            <Bilet
              durum="taslak"
              madalyon=" "
              salonAdi={Y(10)}
              gun={Y(9)}
              tarih={Y(7)}
              saat="00:00"
              berber={Y(9)}
              hizmet={Y(14)}
              sure={Y(5)}
              fiyat={Y(5)}
              adres={Y(22)}
              telefon={Y(13)}
            />
          </div>
        </ViewTransition>
      </div>
    </div>
  );
}
