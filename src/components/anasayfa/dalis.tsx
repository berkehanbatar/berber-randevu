import { metin } from "@/lib/metinler";
import { sarmalYollari } from "./berber-diregi";

// Dalış katmanı (§4.1): camın içine girilmiş, ekranı kaplayan keskin sarmal.
// Statik hali görünmez (opacity 0, anasayfa.css); hareket.ts açar. Şerit SVG'si
// `data-direk-serit` taşır → mevcut sabit hızlı döngü (translateY -P) otomatik çalışır.
// Kutu: 120 birim genişlik × 360 yükseklik, P = 80 (translate 22,2222 %).
const R = 60;
const P = 80;
const H = 360;
const SARMAL = sarmalYollari(R, P, H);
const PERIYOT = `${((P / H) * 100).toFixed(4)}%`;

export function Dalis() {
  return (
    <div data-dalis aria-hidden="true" className="as-dalis">
      <svg
        data-direk-serit
        viewBox={`0 0 ${R * 2} ${H}`}
        preserveAspectRatio="none"
        focusable="false"
        className="as-dalis-serit"
        style={{ "--direk-periyot": PERIYOT } as React.CSSProperties}
      >
        <path d={SARMAL.a} className="as-direk-serit-a" />
        <path d={SARMAL.b} className="as-direk-serit-b" />
      </svg>
      <span className="as-dalis-golge" />
      {/* Harf animasyonlu kopya gizli; okunan metin sr-only kopya (p üzerinde aria-label geçersiz). */}
      <p className="sr-only">{metin.anasayfa.serit.ogeler.slice(0, 3).join(" · ")}</p>
      <p aria-hidden="true" data-dalis-metin className="as-dalis-metin">
        {metin.anasayfa.serit.ogeler.slice(0, 3).join(" · ")}
      </p>
    </div>
  );
}
