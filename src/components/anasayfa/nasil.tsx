import type { CSSProperties } from "react";
import { metin } from "@/lib/metinler";
import { BerberDiregi } from "./berber-diregi";
import { KoltukIkonu, MakasIkonu, TakvimIkonu } from "./ikonlar";

// Nasıl çalışır (§4.4). Varsayılan (JS'siz, mobil, azaltılmış hareket): direk solda yapışkan,
// 3 adım alt alta, her adımda kendi rakamı. Masaüstü pin'inde hareket.tsx bölüme
// `data-nasil-pin` ekler: adımlar aynı hücrede üst üste biner, odometre rakam sütunu görünür.
const IKONLAR = [MakasIkonu, TakvimIkonu, KoltukIkonu];

export function Nasil() {
  const n = metin.anasayfa.nasil;
  return (
    <section data-bolum="nasil" className="as-nasil">
      <h2 tabIndex={-1} data-odak className="as-nasil-baslik">
        {/* Harf animasyonu bölünen kopyayı ekran okuyucudan gizler (SplitText aria: "hidden");
            okunan metin sr-only kopyadır. span/p üzerinde aria-label geçersiz (Lighthouse). */}
        <span className="sr-only">{n.baslik}</span>
        <span aria-hidden="true" data-nasil-baslik-ic>{n.baslik}</span>{" "}
        <em className="as-serif-yazi" data-nasil-serif>
          {n.baslikSerif}
        </em>
      </h2>

      <div className="as-nasil-ic">
        <div data-nasil-direk className="as-nasil-direk" aria-hidden="true">
          <BerberDiregi boyut="orta" />
        </div>

        <div data-nasil-rakam className="as-nasil-rakam" aria-hidden="true">
          <div className="as-nasil-rakam-sutun">
            {n.adimlar.map((_, i) => (
              <span key={i} className="as-nasil-rakam-h">
                {i + 1}
              </span>
            ))}
          </div>
        </div>

        <ol className="as-adimlar">
          {n.adimlar.map((a, i) => {
            const Ikon = IKONLAR[i];
            return (
              <li key={i} data-adim={i} className="as-adim" style={{ "--i": i } as CSSProperties}>
                <span aria-hidden="true" className="as-adim-no">
                  {i + 1}
                </span>
                <div className="as-adim-metin">
                  <h3 data-adim-baslik className="as-adim-baslik">
                    {a.baslik}
                  </h3>
                  <p className="sr-only">{a.aciklama}</p>
                  <p aria-hidden="true" data-adim-aciklama className="as-adim-aciklama">
                    {a.aciklama}
                  </p>
                </div>
                <span data-adim-ikon aria-hidden="true" className="as-adim-ikon">
                  <Ikon kalinlik={1.2} />
                </span>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
