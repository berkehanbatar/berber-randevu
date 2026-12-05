// İstemci bileşeni: yalnız salon-gorsel-istemci.tsx ("use client") içinden kullanılır.
import { useEffect, useId, useRef, useState } from "react";
import { metin } from "@/lib/metinler";
import { Button } from "@/components/ui/button";

// Seçilen resmi yuvarlak alana yerleştirme penceresi (ana sayfa kartındaki yuvarlak logo).
// Sürükleyerek kaydırılır, kaydırıcı/tekerlek ile yakınlaştırılır, ok tuşlarıyla da kayar.
// Sonuç: resmin doğal piksellerinde kare kesit (dairenin çevrelediği kare).
export type Kesit = { sx: number; sy: number; kenar: number };

const ALAN = 288; // görünüm alanı (CSS px)
const EN_COK_YAKIN = 4;

type Durum = { x: number; y: number; z: number };

export function YuvarlakKirp({
  adres,
  onTamam,
  onVazgec,
}: {
  adres: string;
  onTamam: (k: Kesit) => void;
  onVazgec: () => void;
}) {
  const m = metin.salonLogo;
  const pencere = useRef<HTMLDialogElement>(null);
  const baslikId = useId();
  const [boyut, setBoyut] = useState<{ w: number; h: number } | null>(null);
  const [d, setD] = useState<Durum>({ x: 0, y: 0, z: 1 });
  const surukle = useRef<{ px: number; py: number; x: number; y: number } | null>(null);

  useEffect(() => {
    pencere.current?.showModal();
  }, []);

  const taban = boyut ? ALAN / Math.min(boyut.w, boyut.h) : 1; // z=1: resim daireyi tam kaplar
  // Resim alanın dışına taşmasın diye konumu sınırla (boşluk kalmaz).
  const sinirla = (x: number, y: number, z: number): Durum => {
    if (!boyut) return { x, y, z };
    const s = taban * z;
    return {
      x: Math.min(0, Math.max(ALAN - boyut.w * s, x)),
      y: Math.min(0, Math.max(ALAN - boyut.h * s, y)),
      z,
    };
  };
  // Yakınlaştırma alanın ortasını sabit tutar.
  const yakinlas = (z: number) =>
    setD((o) => {
      const yeni = Math.min(EN_COK_YAKIN, Math.max(1, z));
      const oran = yeni / o.z;
      return sinirla(ALAN / 2 - (ALAN / 2 - o.x) * oran, ALAN / 2 - (ALAN / 2 - o.y) * oran, yeni);
    });

  function yuklendi(e: React.SyntheticEvent<HTMLImageElement>) {
    const { naturalWidth: w, naturalHeight: h } = e.currentTarget;
    setBoyut({ w, h });
    const s = ALAN / Math.min(w, h);
    setD({ x: (ALAN - w * s) / 2, y: (ALAN - h * s) / 2, z: 1 }); // ortala
  }

  function tamam() {
    if (!boyut) return;
    const s = taban * d.z;
    pencere.current?.close();
    onTamam({ sx: -d.x / s, sy: -d.y / s, kenar: ALAN / s });
  }

  const s = taban * d.z;
  return (
    <dialog
      ref={pencere}
      onCancel={onVazgec}
      aria-labelledby={baslikId}
      className="m-auto w-[min(22rem,calc(100%-2rem))] rounded-xl border bg-card p-5 text-card-foreground shadow-xl backdrop:bg-black/60"
    >
      <h2 id={baslikId}>{m.kirpBaslik}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{m.kirpAciklama}</p>
      <div
        role="img"
        aria-label={m.kirpAlan}
        tabIndex={0}
        className="relative mx-auto mt-4 touch-none select-none overflow-hidden rounded-lg bg-muted outline-none focus-visible:ring-2 focus-visible:ring-ring"
        style={{ width: ALAN, height: ALAN, cursor: "grab" }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          surukle.current = { px: e.clientX, py: e.clientY, x: d.x, y: d.y };
        }}
        onPointerMove={(e) => {
          const b = surukle.current;
          if (b) setD(sinirla(b.x + e.clientX - b.px, b.y + e.clientY - b.py, d.z));
        }}
        onPointerUp={() => (surukle.current = null)}
        onPointerCancel={() => (surukle.current = null)}
        onWheel={(e) => yakinlas(d.z * (e.deltaY < 0 ? 1.1 : 1 / 1.1))}
        onKeyDown={(e) => {
          const adim = { ArrowLeft: [10, 0], ArrowRight: [-10, 0], ArrowUp: [0, 10], ArrowDown: [0, -10] }[e.key];
          if (!adim) return;
          e.preventDefault();
          setD(sinirla(d.x + adim[0], d.y + adim[1], d.z));
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- yerel blob önizlemesi */}
        <img
          src={adres}
          alt=""
          draggable={false}
          onLoad={yuklendi}
          className="pointer-events-none absolute left-0 top-0 max-w-none origin-top-left"
          style={{ transform: `translate(${d.x}px, ${d.y}px) scale(${s})`, visibility: boyut ? "visible" : "hidden" }}
        />
        {/* Daire dışı karartılır: kartta görünecek alan yalnız daire. */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 rounded-full"
          style={{ boxShadow: "0 0 0 999px rgb(0 0 0 / 0.55)", outline: "2px solid rgb(255 255 255 / 0.85)" }}
        />
      </div>
      <label className="mt-4 flex items-center gap-3 text-sm">
        <span>{m.yakinlastir}</span>
        <input
          type="range"
          min={1}
          max={EN_COK_YAKIN}
          step={0.01}
          value={d.z}
          onChange={(e) => yakinlas(Number(e.target.value))}
          className="flex-1 accent-[var(--vurgu)]"
        />
      </label>
      <div className="mt-5 flex justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            pencere.current?.close();
            onVazgec();
          }}
        >
          {m.vazgec}
        </Button>
        <Button type="button" disabled={!boyut} onClick={tamam} autoFocus>
          {m.kirpTamam}
        </Button>
      </div>
    </dialog>
  );
}
