import { metin } from "@/lib/metinler";
import { MakasIkonu, TarakIkonu, UsturaIkonu } from "./ikonlar";

// İki çapraz bant (§4.2). Her bantta aynı içerik iki kopya: ikincisi aria-hidden,
// böylece döngü xPercent -50 dikişsiz ve metin ekran okuyucuya bir kez okunur.
const IKON = [MakasIkonu, UsturaIkonu, TarakIkonu];

function Dizi({ ogeler, gizli }: { ogeler: readonly string[]; gizli?: boolean }) {
  return (
    <ul className="as-serit-dizi" aria-hidden={gizli ? "true" : undefined}>
      {ogeler.map((o, i) => {
        const Ikon = IKON[i % IKON.length];
        return (
          <li key={i} className="as-serit-oge">
            <span className="as-serit-yazi">{o}</span>
            <Ikon className="as-serit-ikon" />
          </li>
        );
      })}
    </ul>
  );
}

function Bant({ id, ogeler }: { id: "a" | "b"; ogeler: readonly string[] }) {
  return (
    <div data-serit-bant={id} className={`as-serit-bant as-serit-bant--${id}`}>
      <div data-serit-hat className="as-serit-hat">
        <div data-serit-metin className="as-serit-metin">
          <Dizi ogeler={ogeler} />
        </div>
        <div className="as-serit-metin" aria-hidden="true">
          <Dizi ogeler={ogeler} gizli />
        </div>
      </div>
    </div>
  );
}

export function Serit() {
  const s = metin.anasayfa.serit;
  return (
    <section data-bolum="serit" className="as-serit">
      <Bant id="a" ogeler={s.ogeler} />
      <Bant id="b" ogeler={s.ogelerB} />
    </section>
  );
}
