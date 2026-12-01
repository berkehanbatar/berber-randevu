import type { CSSProperties } from "react";
import { metin } from "@/lib/metinler";
import { Ayrac } from "./ayrac";
import { BerberDiregi } from "./berber-diregi";
import { KayanEtiket } from "./kayan-etiket";

// Alt bilgi (§4.6): ekran genişliğinde dev "Randevu" + serif "zamanında.", ayraç, "Başa dön".
export function AltBilgi() {
  const a = metin.anasayfa.altBilgi;
  return (
    <footer data-bolum="alt" className="as-alt">
      <p data-alt-dev className="as-alt-dev">
        <span className="sr-only">{`${a.dev} ${a.serif}`}</span>
        <span aria-hidden="true" className="as-alt-dev-gorsel">
          {[...a.dev].map((h, i) => (
            <span key={i} className="as-alt-kutu">
              <span data-alt-harf className="as-alt-harf" style={{ "--i": i } as CSSProperties}>
                {h}
              </span>
            </span>
          ))}
        </span>
        <em aria-hidden="true" className="as-alt-serif">
          {a.serif}
        </em>
      </p>

      <Ayrac />

      <div className="as-alt-alt">
        <p className="as-alt-not">{a.not}</p>
        <a href="#ust" data-basa-don data-imlec-alan className="as-basa-don">
          <KayanEtiket>{a.basaDon}</KayanEtiket>
          <span aria-hidden="true" className="as-basa-don-direk">
            <BerberDiregi boyut="mini" />
          </span>
        </a>
      </div>
    </footer>
  );
}
