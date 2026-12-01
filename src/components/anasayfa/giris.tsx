import { Fragment, type CSSProperties } from "react";
import { metin } from "@/lib/metinler";
import { BerberDiregi } from "./berber-diregi";
import { Dalis } from "./dalis";
import { UsturaIkonu } from "./ikonlar";
import { RandevuRozeti } from "./rozet";

// Harfler sunucuda bölünür (JS beklemeden LCP). Her harf kendi kutusunda; satır maskesi dışta.
function Harfler({ metni, satir, baslangic = 0 }: { metni: string; satir: number; baslangic?: number }) {
  return (
    <>
      {[...metni].map((h, k) => (
        <span
          key={k}
          data-harf
          className="as-harf"
          style={{ "--i": baslangic + k, "--satir": satir } as CSSProperties}
        >
          {h}
        </span>
      ))}
    </>
  );
}

export function Giris() {
  const g = metin.anasayfa.giris;
  const n1 = [...g.baslik1].length;
  const n2 = [...g.baslik2].length;
  const kelimeler = g.alt.split(" ");

  return (
    <section data-bolum="giris" className="as-giris">
      {/* 3 kıl çizgi */}
      <div aria-hidden="true" className="as-kil">
        <span className="as-kil-cizgi" />
        <span className="as-kil-cizgi" />
        <span className="as-kil-cizgi" />
      </div>

      <p data-giris-marka className="as-marka">
        {metin.site.ad}
      </p>

      {/* Direk: başlığın ÖNÜNDE. Konum/boyut --direk-* değişkenlerinde (anasayfa.css). */}
      <div data-giris-direk className="as-giris-direk" aria-hidden="true">
        <BerberDiregi boyut="sahne" />
      </div>

      <h1 data-giris-baslik className="as-baslik">
        <span className="sr-only">{g.h1Tam}</span>
        <span aria-hidden="true" className="as-baslik-gorsel">
          <span className="as-satir" data-satir="1">
            <Harfler metni={g.baslik1} satir={1} />
          </span>
          <span className="as-satir" data-satir="2">
            <Harfler metni={g.baslik2} satir={2} baslangic={n1} />
          </span>
          <span className="as-satir as-satir--serif" data-satir="3">
            <em data-serif className="as-serif">
              <span data-serif-maske className="as-serif-maske">
                <span data-serif-ic className="as-serif-ic">
                  {g.baslikSerif}
                </span>
                <span data-serif-ustura className="as-serif-ustura">
                  <UsturaIkonu />
                </span>
              </span>
              <svg
                data-serif-kuyruk-kok
                viewBox="0 0 200 24"
                preserveAspectRatio="none"
                className="as-serif-kuyruk"
                focusable="false"
              >
                <path
                  data-serif-kuyruk
                  pathLength={1}
                  d="M3 16 C 40 4, 80 22, 120 12 S 180 6, 197 14"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2.2}
                  strokeLinecap="round"
                />
              </svg>
            </em>
          </span>
          <span className="as-satir as-satir--al" data-satir="4">
            <Harfler metni={g.baslik3} satir={4} baslangic={n1 + n2} />
          </span>
        </span>
      </h1>

      <p data-giris-alt className="as-giris-alt">
        {kelimeler.map((k, i) => (
          <Fragment key={i}>
            <span className="as-kelime-kutu">
              <span data-giris-alt-ic className="as-kelime" style={{ "--i": i } as CSSProperties}>
                {k}
              </span>
            </span>
            {i < kelimeler.length - 1 ? " " : null}
          </Fragment>
        ))}
      </p>

      <div className="as-giris-rozet">
        <RandevuRozeti href="#salonlar" halka={g.rozetHalka} etiket={g.rozetEtiket} />
      </div>

      <Dalis />
    </section>
  );
}
