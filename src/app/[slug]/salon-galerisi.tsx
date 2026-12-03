"use client";

// Salon galerisi + büyütme: fotoğrafa dokununca <dialog> içinde büyük gösterilir.
// Yerel <dialog>: odak hapsi, Esc ile kapanma ve arka planın etkisizleşmesi tarayıcıdan gelir.
// Ok tuşları / düğmeler / kaydırma ile önceki-sonraki; arka plana tıklayınca kapanır.
import { useRef, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { metin } from "@/lib/metinler";

export function SalonGalerisi({ adresler, salonAdi }: { adresler: string[]; salonAdi: string }) {
  const pencere = useRef<HTMLDialogElement>(null);
  const [sira, setSira] = useState(0);
  const dokunus = useRef<number | null>(null);
  const m = metin.salon;
  const n = adresler.length;

  const ac = (i: number) => {
    setSira(i);
    pencere.current?.showModal();
  };
  const git = (fark: number) => setSira((s) => (s + fark + n) % n);

  return (
    <>
      <ul className="mk-galeri">
        {adresler.map((src, i) => (
          <li key={src}>
            <button
              type="button"
              className="mk-galeri-dugme"
              onClick={() => ac(i)}
              aria-haspopup="dialog"
              aria-label={m.galeriBuyut(i + 1)}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- Supabase genel adresi; tarayıcıda zaten küçültülmüş (≤1280px) */}
              <img src={src} alt={m.galeriFoto(salonAdi, i + 1)} loading="lazy" decoding="async" />
            </button>
          </li>
        ))}
      </ul>

      <dialog
        ref={pencere}
        className="mk-isik"
        aria-label={m.galeriFoto(salonAdi, sira + 1)}
        onClick={(e) => {
          // Yalnız arka plana (dialog'un kendisine) tıklama kapatır; içerik tıklamaları değil.
          if (e.target === e.currentTarget) e.currentTarget.close();
        }}
        onKeyDown={(e) => {
          if (n < 2) return;
          if (e.key === "ArrowRight") git(1);
          else if (e.key === "ArrowLeft") git(-1);
        }}
        onTouchStart={(e) => {
          dokunus.current = e.touches[0]?.clientX ?? null;
        }}
        onTouchEnd={(e) => {
          const bas = dokunus.current;
          dokunus.current = null;
          const son = e.changedTouches[0]?.clientX;
          if (bas === null || son === undefined || n < 2) return;
          if (Math.abs(son - bas) > 50) git(son < bas ? 1 : -1);
        }}
      >
        {/* İlk odaklanabilir öğe: showModal açılınca odak buraya gelir */}
        <button
          type="button"
          className="mk-isik-dugme mk-isik-kapat"
          onClick={() => pencere.current?.close()}
          aria-label={m.galeriKapat}
        >
          <X aria-hidden />
        </button>
        {/* eslint-disable-next-line @next/next/no-img-element -- Supabase genel adresi */}
        <img src={adresler[sira]} alt={m.galeriFoto(salonAdi, sira + 1)} className="mk-isik-foto" />
        <div className="mk-isik-alt">
          {n > 1 && (
            <button type="button" className="mk-isik-dugme" onClick={() => git(-1)} aria-label={m.galeriOnceki}>
              <ChevronLeft aria-hidden />
            </button>
          )}
          <span className="mk-isik-sayac" aria-live="polite">
            {sira + 1} / {n}
          </span>
          {n > 1 && (
            <button type="button" className="mk-isik-dugme" onClick={() => git(1)} aria-label={m.galeriSonraki}>
              <ChevronRight aria-hidden />
            </button>
          )}
        </div>
      </dialog>
    </>
  );
}
