"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { RotateCcw } from "lucide-react";
import { metin } from "@/lib/metinler";
import type { Berber, Hizmet } from "@/lib/veri";
import type { Fiyat } from "@/lib/fiyat";
import type { Cakisma } from "@/lib/cakisma";
import { gecerliSecim, sonSecimAl, sonSecimDinle, sonSecimHam, sonSecimSil } from "@/lib/son-secim";
import { buttonVariants } from "@/components/ui/button";

// Bu cihazda bu salondan daha önce randevu alındıysa aynı berber + hizmetlerle tek dokunuşta başlar.
export function TekrarAl({
  salonSlug,
  berberler,
  hizmetler,
  fiyatlar,
  cakismalar,
}: {
  salonSlug: string;
  berberler: Berber[];
  hizmetler: Hizmet[];
  fiyatlar: Fiyat[];
  cakismalar: Cakisma[];
}) {
  const ham = useSyncExternalStore(sonSecimDinle, sonSecimHam, () => "");
  const s = gecerliSecim(sonSecimAl(ham, salonSlug), {
    hizmetIdleri: hizmetler.map((h) => h.id),
    berberIdleri: berberler.map((b) => b.id),
    fiyatlar,
    cakismalar,
  });
  if (!s) return null;

  const berber = berberler.find((b) => b.id === s.berber)!;
  const adlar = hizmetler.filter((h) => s.hizmetler.includes(h.id)).map((h) => h.name).join(" + ");
  const yol = `/${salonSlug}/randevu?berber=${s.berber}&hizmet=${s.hizmetler.join(",")}`;

  return (
    <section className="flex flex-col gap-3 rounded-xl border bg-card p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <h2 className="text-base">{metin.tekrarAl.baslik}</h2>
          <p className="text-sm">
            {berber.name} · {adlar}
          </p>
        </div>
        <button
          type="button"
          onClick={() => sonSecimSil(salonSlug)}
          className="-mr-2 -mt-2 inline-flex min-h-11 shrink-0 items-center px-2 text-sm text-muted-foreground hover:text-foreground"
        >
          {metin.tekrarAl.kaldir}
        </button>
      </div>
      <Link href={yol} className={buttonVariants({ size: "lg", className: "w-full sm:w-auto sm:self-start" })}>
        <RotateCcw aria-hidden />
        {metin.tekrarAl.dugme}
      </Link>
    </section>
  );
}
