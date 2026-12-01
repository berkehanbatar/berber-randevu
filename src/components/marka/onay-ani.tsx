"use client";

import { useEffect } from "react";
import { direkHizlandir } from "./direk-hizi";

// Onay anının istemci adası (plan §3.3). Koreografinin tamamı CSS'tedir (marka-hareket.css,
// JS'siz de oynar); bu ada yalnız şunları ekler:
//   - bilet direğinin şeridi ×6 (değişti: ×4) döner, 1,2 sn'de normale iner (WAAPI),
//   - Android'de makasın her "çıt"ında kısa titreşim (azaltılmış harekette yok),
//   - an bitince eylem düğmelerine `data-onay-bitti` (mod değişiminde yeniden oynamasın),
//   - `?yeni=1` / `?degisti=1` adresten silinir (yenilemede kutlama tekrar oynamaz).
// Zamanlar CSS saatine göre: biletin giriş animasyonunun geçen süresi okunur, ada geç gelirse
// geçmiş adımlar atlanır.
const T0 = 350; // --onay-t0 (ms)
const MAKAS = T0 + 200; // makas yolu başlangıcı
const CITLER = [0.06, 0.44, 0.82].map((p) => MAKAS + p * 700);
const BITIS = 2800;

export function OnayAni({ tur }: { tur: "yeni" | "degisti" }) {
  useEffect(() => {
    const adres = new URL(window.location.href);
    if (adres.searchParams.has("yeni") || adres.searchParams.has("degisti")) {
      adres.searchParams.delete("yeni");
      adres.searchParams.delete("degisti");
      // Next yerel replaceState'i yönlendiriciyle eşitler; `bildirim` sunucu propu, yeniden çizim yok.
      window.history.replaceState(null, "", adres.pathname + adres.search + adres.hash);
    }

    const kok = document.querySelector<HTMLElement>("[data-onay-kok]");
    const bilet = document.querySelector<HTMLElement>("[data-bilet][data-onay]");
    if (!kok || !bilet) return;
    const azHareket = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const zamanlar: number[] = [];
    let durdur = () => {};

    // CSS saati: biletin kendi giriş animasyonu (yeni) ya da ilk hane (değişti).
    const saat = [bilet, bilet.querySelector("[data-bilet-hane]")]
      .flatMap((el) => el?.getAnimations() ?? [])
      .find((a) => typeof a.currentTime === "number");
    const gecen = saat ? Number(saat.currentTime) : 0;
    const sonra = (t: number, is: () => void) => {
      if (t >= gecen) zamanlar.push(window.setTimeout(is, t - gecen));
    };

    if (!azHareket) {
      const bant = bilet.querySelector(".mk-bilet-bant") ?? bilet;
      const t = tur === "yeni" ? T0 : 0;
      if (gecen < t + 1200) {
        sonra(Math.max(t, gecen), () => {
          durdur = direkHizlandir(bant, tur === "yeni" ? 6 : 4, tur === "yeni" ? 1.2 : 1);
        });
      }
      const ua = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
      if (tur === "yeni" && "vibrate" in navigator && ua?.hasBeenActive) {
        for (const c of CITLER) sonra(c, () => navigator.vibrate(8));
      }
    }
    if (tur === "yeni") {
      const bitir = () => kok.setAttribute("data-onay-bitti", "");
      if (gecen >= BITIS) bitir();
      else sonra(BITIS, bitir);
    }

    return () => {
      zamanlar.forEach(clearTimeout);
      durdur();
    };
  }, [tur]);

  return null;
}
