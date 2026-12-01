"use client";

import { useEffect, useRef, useState } from "react";
import { metin } from "@/lib/metinler";
import { cakismaHaritasi, type Cakisma } from "@/lib/cakisma";

// Telefon randevusu formunun hizmet kutuları. Müşteri akışıyla aynı kural: seçili bir hizmetle
// birlikte seçilemeyen hizmet kilitlenir ve nedeni adıyla gösterilir. Asıl kilit veritabanında
// (_valid_service_ids); bu yalnız sunucunun reddedeceği seçimi baştan önler.
export function HizmetSecimi({ hizmetler, cakismalar }: { hizmetler: { id: string; name: string }[]; cakismalar: Cakisma[] }) {
  const [secilen, setSecilen] = useState<string[]>([]);
  const kutu = useRef<HTMLDivElement>(null);
  const harita = cakismaHaritasi(cakismalar);

  // PanelForm başarılı kayıttan sonra formu sıfırlar (form.reset); seçim durumu da sıfırlansın.
  useEffect(() => {
    const form = kutu.current?.closest("form");
    if (!form) return;
    const sifirla = () => setSecilen([]);
    form.addEventListener("reset", sifirla);
    return () => form.removeEventListener("reset", sifirla);
  }, []);

  const kilitleyen = (id: string) => {
    const k = secilen.find((s) => harita.get(id)?.has(s));
    return k ? hizmetler.find((h) => h.id === k)?.name : undefined;
  };

  return (
    <div ref={kutu} className="grid grid-cols-1 gap-1 sm:grid-cols-2">
      {hizmetler.map((h) => {
        const secili = secilen.includes(h.id);
        const engel = secili ? undefined : kilitleyen(h.id);
        return (
          <label
            key={h.id}
            className={`flex min-h-11 items-center gap-2 rounded-md border px-3 py-2${engel ? " opacity-50" : ""}`}
          >
            <input
              type="checkbox"
              name="hizmet"
              value={h.id}
              checked={secili}
              disabled={!!engel}
              onChange={(e) => {
                const acik = e.currentTarget.checked;
                setSecilen((s) => (acik ? (s.includes(h.id) ? s : [...s, h.id]) : s.filter((x) => x !== h.id)));
              }}
              className="size-5 shrink-0 accent-[var(--vurgu)]"
            />
            <span className="flex flex-col">
              {h.name}
              {engel && <span className="text-xs text-muted-foreground">{metin.akis.birlikteOlmaz(engel)}</span>}
            </span>
          </label>
        );
      })}
    </div>
  );
}
