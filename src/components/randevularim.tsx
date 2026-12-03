"use client";

import Link from "next/link";
import { useEffect, useSyncExternalStore } from "react";
import { randevuOzetleri } from "@/app/actions";
import { metin } from "@/lib/metinler";
import { randevulariAl, randevulariDinle, randevulariEsitle, randevuUnut, type KayitliRandevu } from "@/lib/randevularim";
import { tamTarih } from "@/lib/zaman";
import { sonSecimSil } from "@/lib/son-secim";
import { OkIkonu } from "@/components/marka/ikonlar";
import { GeriSayim } from "@/components/geri-sayim";
import "@/components/marka/kocan.css";

const BOS: KayitliRandevu[] = [];

// Dokunulan koçan randevu sayfasındaki bilet iskeletiyle aynı VT adını (`bilet`) alır → bilete morf eder.
// Ad yalnız bu gezinme için; geri dönülünce koçanda kalmasın.
function biletMorfu(e: React.MouseEvent<HTMLElement>) {
  const el = e.currentTarget;
  el.style.viewTransitionName = "bilet";
  setTimeout(() => (el.style.viewTransitionName = ""), 1500);
}

// Bu cihazda alınmış yaklaşan randevular. salonSlug verilirse yalnız o salonunkiler.
export function Randevularim({ salonSlug }: { salonSlug?: string }) {
  const tum = useSyncExternalStore(randevulariDinle, randevulariAl, () => BOS);
  const jetonlar = tum.map((r) => r.jeton).join(",");

  // Salon saati değiştirmiş ya da iptal etmiş olabilir: açılışta sunucudan güncelle.
  useEffect(() => {
    if (!jetonlar) return;
    let iptal = false;
    randevuOzetleri(jetonlar.split(","))
      .then((g) => !iptal && randevulariEsitle(g))
      .catch(() => {});
    return () => {
      iptal = true;
    };
  }, [jetonlar]);
  const liste = salonSlug ? tum.filter((r) => r.salonSlug === salonSlug) : tum;
  if (!liste.length) return null;
  return (
    <section aria-labelledby="randevularim" data-kocan-bolum className="mk-kocan-bolum">
      <h2 id="randevularim" className="mk-kocan-baslik">
        {/* puanSon yalnız geçmiş, puanlanabilir randevuda dolu (randevuOzetleri) */ liste.every((r) => r.puanSon)
          ? metin.puan.kocanBaslik
          : liste.length > 1
            ? metin.randevularim.cogul
            : metin.randevularim.tekil}
      </h2>
      <ul className="mk-kocan-liste">
        {liste.map((r) => (
          <li key={r.jeton}>
            <Link data-kocan href={`/randevu/${r.jeton}`} onClick={biletMorfu} className="mk-kocan">
              <span className="mk-kocan-sol">
                <span className="mk-kocan-metin">
                  <span className="mk-kocan-tarih">{tamTarih(r.baslangic, r.tz)}</span>
                  {!salonSlug && <span className="mk-kocan-salon">{r.salon}</span>}
                  {!r.puanSon && <GeriSayim baslangic={r.baslangic} className="mk-kocan-kalan" />}
                </span>
              </span>
              <span className="mk-kocan-sag">
                <span aria-hidden="true" data-kocan-ikon className="mk-kocan-ok">
                  <OkIkonu />
                </span>
                {r.puanSon ? metin.puan.kocanLink : metin.randevularim.yonet}
              </span>
            </Link>
            {/* Ortak cihazda başkası görmesin: randevu iptal olmaz, yalnız bu cihazdaki kayıt silinir. */}
            <button
              type="button"
              onClick={() => {
                randevuUnut(r.jeton);
                sonSecimSil(r.salonSlug); // "tekrar al" seçimi de bu cihazdan silinir
              }}
              className="mk-kocan-kaldir"
            >
              {metin.randevularim.kaldir}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
