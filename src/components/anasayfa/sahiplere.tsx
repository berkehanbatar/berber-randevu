import { metin } from "@/lib/metinler";
import { MakasIkonu } from "./ikonlar";

// Salon sahiplerine (§4.5). İletişim düğmesi YOK. Gece mavisi panel (`data-sahip-perde`).
const RAKAMLAR = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

export function Sahiplere() {
  const s = metin.anasayfa.sahiplere;
  return (
    <section data-bolum="sahiplere" className="as-sahip">
      <div data-sahip-perde className="as-sahip-perde">
        <h2 tabIndex={-1} data-odak className="as-sahip-baslik">
          <span data-sahip-baslik="1" className="as-sahip-b1">
            {s.baslik1}
          </span>
          <em data-sahip-baslik="2" className="as-sahip-b2">
            {s.baslik2}
          </em>
        </h2>

        <p className="as-sahip-giris">{s.giris}</p>

        <div className="as-sahip-say">
          <span className="sr-only">{`0 ${s.sayacEtiket}`}</span>
          <span data-sahip-sayac aria-hidden="true" className="as-sayac">
            <span className="as-sayac-sutun">
              {RAKAMLAR.map((r) => (
                <span key={r} className="as-sayac-h">
                  {r}
                </span>
              ))}
            </span>
          </span>
          <span aria-hidden="true" className="as-sayac-etiket">
            {s.sayacEtiket}
          </span>
        </div>

        <ul className="as-ozellikler">
          {s.ozellikler.map((o, i) => (
            <li key={i} data-ozellik className="as-ozellik">
              <span data-ozellik-cizgi aria-hidden="true" className="as-ozellik-cizgi" />
              <h3 className="as-ozellik-baslik">{o.baslik}</h3>
              <p className="as-ozellik-aciklama">{o.aciklama}</p>
              <span data-ozellik-makas aria-hidden="true" className="as-ozellik-makas">
                <MakasIkonu />
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
