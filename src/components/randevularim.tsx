"use client";

import Link from "next/link";
import { useEffect, useSyncExternalStore } from "react";
import { randevuOzetleri } from "@/app/actions";
import { metin } from "@/lib/metinler";
import { randevulariAl, randevulariDinle, randevulariEsitle, randevuUnut, type KayitliRandevu } from "@/lib/randevularim";
import { tamTarih } from "@/lib/zaman";

const BOS: KayitliRandevu[] = [];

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
    <section aria-labelledby="randevularim" className="rounded-xl border border-primary/30 bg-primary/5 p-4">
      <h2 id="randevularim" className="font-semibold">
        {liste.length > 1 ? metin.randevularim.cogul : metin.randevularim.tekil}
      </h2>
      <ul className="mt-2 flex flex-col gap-2">
        {liste.map((r) => (
          <li key={r.jeton} className="flex flex-col items-end gap-1">
            <Link
              href={`/randevu/${r.jeton}`}
              className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-lg bg-background px-3 py-2 hover:bg-muted"
            >
              <span>
                <span className="font-medium">{tamTarih(r.baslangic, r.tz)}</span>
                {!salonSlug && <span className="text-muted-foreground"> · {r.salon}</span>}
              </span>
              <span className="text-sm text-primary underline-offset-4 hover:underline">
                {metin.randevularim.yonet}
              </span>
            </Link>
            {/* Ortak cihazda başkası görmesin: randevu iptal olmaz, yalnız bu cihazdaki kayıt silinir. */}
            <button
              type="button"
              onClick={() => randevuUnut(r.jeton)}
              className="text-xs text-muted-foreground underline-offset-4 hover:underline"
            >
              {metin.randevularim.kaldir}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
