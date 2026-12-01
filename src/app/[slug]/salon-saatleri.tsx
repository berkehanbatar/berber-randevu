"use client";

import { metin } from "@/lib/metinler";
import type { SalonSaati } from "@/lib/veri";
import { kisaSaat, useSalonDurumu } from "./salon-an";

export function SalonSaatleri({ saatler, tz }: { saatler: SalonSaati[]; tz: string }) {
  const { an, acik } = useSalonDurumu(saatler, tz);
  const m = metin.salon;

  return (
    <section data-saatler className="mk-bolum mk-saatler">
      <h2 className="mk-h2">{m.calismaSaatleri}</h2>
      <ul className="mk-saat-liste">
        {m.gunler.map((ad, i) => {
          const s = saatler.find((x) => x.weekday === i + 1);
          const buGun = an?.gun === i + 1;
          return (
            <li key={ad} data-bugun={buGun ? "1" : undefined} className="mk-saat-satir">
              <span className="mk-saat-gun">
                {ad}
                {buGun && (
                  <span className="mk-soluk">
                    {" "}
                    · {m.bugun}
                  </span>
                )}
                {buGun && acik && <span data-saat-lamba data-acik="1" aria-hidden="true" className="mk-lamba-nokta" />}
              </span>
              <span className={s ? "mk-saat-aralik" : "mk-saat-aralik mk-soluk"}>
                {s ? `${kisaSaat(s.opens)} – ${kisaSaat(s.closes)}` : m.kapaliGun}
              </span>
            </li>
          );
        })}
      </ul>
      <p className="mk-soluk mk-kucuk">{m.saatNotu}</p>
    </section>
  );
}
