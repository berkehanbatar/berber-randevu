"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

const EN_AZ = 30_000; // sekmeye her dönüşte istek gitmesin
const ARALIK = 180_000; // açık duran takvim (tezgâhtaki tablet)

// Takvim başka yerden değişebilir (müşteri siteden, kuaför iPhone uygulamasından): sekmeye
// dönünce ve açık dururken arada bir tazelenir. Yazı yazılırken ya da pencere açıkken dokunmaz.
export function PanelTazele() {
  const router = useRouter();
  useEffect(() => {
    let son = Date.now();
    const tazele = (enAz: number) => {
      if (document.visibilityState !== "visible" || Date.now() - son < enAz) return;
      if (document.querySelector("dialog[open]") || document.activeElement?.matches("input, textarea, select")) return;
      son = Date.now();
      router.refresh();
    };
    const gorunur = () => tazele(EN_AZ);
    document.addEventListener("visibilitychange", gorunur);
    const z = setInterval(() => tazele(ARALIK - 1000), ARALIK);
    return () => {
      document.removeEventListener("visibilitychange", gorunur);
      clearInterval(z);
    };
  }, [router]);
  return null;
}
