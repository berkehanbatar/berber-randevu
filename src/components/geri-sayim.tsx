"use client";

import { useEffect, useState } from "react";
import { kalanSure, yenilemeAraligi } from "@/lib/geri-sayim";

// Randevuya kalan süre ("2 saat 15 dk kaldı"). Saat yalnız tarayıcıda okunur: sunucu çiziminde
// boş kalır, hidrasyon uyuşmazlığı olmaz. Süre dolunca kendini gizler.
export function GeriSayim({ baslangic, className }: { baslangic: string; className?: string }) {
  const [simdi, setSimdi] = useState<number | null>(null);

  useEffect(() => {
    let z: ReturnType<typeof setTimeout>;
    const tik = () => {
      const t = Date.now();
      setSimdi(t);
      if (Date.parse(baslangic) > t) z = setTimeout(tik, yenilemeAraligi(baslangic, t));
    };
    tik();
    // Sekme arka plandan dönünce zamanlayıcı gecikmiş olabilir: hemen tazele.
    const gorunur = () => document.visibilityState === "visible" && (clearTimeout(z), tik());
    document.addEventListener("visibilitychange", gorunur);
    return () => {
      clearTimeout(z);
      document.removeEventListener("visibilitychange", gorunur);
    };
  }, [baslangic]);

  const yazi = simdi === null ? null : kalanSure(baslangic, simdi);
  if (!yazi) return null;
  return <span className={className}>{yazi}</span>;
}
