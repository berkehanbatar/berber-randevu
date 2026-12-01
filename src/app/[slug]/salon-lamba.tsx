"use client";

import { metin } from "@/lib/metinler";
import type { SalonSaati } from "@/lib/veri";
import { useSalonDurumu } from "./salon-an";

// Tabelada "Şu an açık / kapalı" lambası. Sunucuda çizilmez (mevcut davranış): tarayıcıda belirir.
export function SalonLamba({ saatler, tz }: { saatler: SalonSaati[]; tz: string }) {
  const { an, acik } = useSalonDurumu(saatler, tz);
  if (!an) return null;
  return (
    <span data-tabela-lamba data-acik={acik ? "1" : "0"} className="mk-lamba">
      <span aria-hidden="true" className="mk-lamba-nokta" />
      {acik ? metin.salon.acik : metin.salon.kapali}
    </span>
  );
}
