"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { metin } from "@/lib/metinler";
import { Button } from "@/components/ui/button";
import { useBildirim } from "./hesap/bildirim-ayari";
import { AnaEkranAdimlari } from "./hesap/ana-ekran";
import { useYukleme } from "./hesap/yukleme";

// Panele girince (girişten hemen sonra ya da ana ekran simgesinden açınca) bildirimler bu cihazda
// kapalıysa bir kez sorulur. Tarayıcının izin penceresi kural gereği ancak "Bildirimleri aç"a
// dokununca açılır. Açık rıza kutusu şart (KVKK). "Şimdi değil" 7 gün sormaz.
const ANAHTAR = "panel-bildirim-sorusu";
const ERTELE_MS = 7 * 24 * 60 * 60 * 1000;

function ertelendi() {
  try {
    return Date.now() - Number(localStorage.getItem(ANAHTAR) ?? 0) < ERTELE_MS;
  } catch {
    return false;
  }
}

function ertele() {
  try {
    localStorage.setItem(ANAHTAR, String(Date.now()));
  } catch {}
}

export function BildirimSorusu() {
  const m = metin.panel.bildirim;
  const s = m.soru;
  const { hal, mesaj, bekliyor, ac } = useBildirim();
  const { yuklenebilir, yukle } = useYukleme();
  const [riza, setRiza] = useState(false);
  const [acildi, setAcildi] = useState(false);
  const pencere = useRef<HTMLDialogElement>(null);
  const baslikId = useId();
  const yol = usePathname();
  // Hesabım'da aynı ayar zaten sayfada
  // "eski": önceki rıza metnine onaylı cihaz (müşteri adı eklendi), yeniden onay istenir
  const sor = (hal === "kapali" || hal === "eski" || hal === "iphone") && yol !== "/panel/hesap";

  useEffect(() => {
    if (sor && !ertelendi() && !pencere.current?.open) pencere.current?.showModal();
  }, [sor]);

  async function onayla() {
    if (await ac(riza)) setAcildi(true);
  }

  if (!sor && !acildi) return null;
  return (
    <dialog
      ref={pencere}
      // Esc ya da dışarı dokunma da "şimdi değil" sayılır (açıldıysa ertelemeye gerek yok)
      onClose={() => !acildi && ertele()}
      onClick={(e) => {
        if (e.target === e.currentTarget) pencere.current?.close();
      }}
      aria-labelledby={baslikId}
      className="m-auto w-[min(24rem,calc(100%-2rem))] rounded-xl border bg-card p-5 text-card-foreground shadow-xl backdrop:bg-black/50"
    >
      <h2 id={baslikId}>{s.baslik}</h2>
      {acildi ? (
        <>
          <p role="status" className="mt-2 text-sm">
            {s.acildi}
          </p>
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            {yuklenebilir && (
              <Button type="button" variant="outline" onClick={yukle}>
                {m.yukle.dugme}
              </Button>
            )}
            <Button type="button" onClick={() => pencere.current?.close()} autoFocus>
              {s.tamam}
            </Button>
          </div>
        </>
      ) : hal === "iphone" ? (
        <>
          <div className="mt-2">
            <AnaEkranAdimlari />
          </div>
          <div className="mt-5 flex justify-end">
            <Button type="button" onClick={() => pencere.current?.close()} autoFocus>
              {s.tamam}
            </Button>
          </div>
        </>
      ) : (
        <>
          <p className="mt-2 text-sm text-muted-foreground">{hal === "eski" ? m.eskiRiza : s.aciklama}</p>
          <Link href="/panel/hesap" className="mt-3 inline-block self-start text-xs underline underline-offset-4" onClick={() => pencere.current?.close()}>
            {s.aydinlatma}
          </Link>
          <label className="mt-3 flex items-start gap-2 text-xs">
            <input type="checkbox" className="mt-0.5 size-4 shrink-0" checked={riza} onChange={(e) => setRiza(e.target.checked)} />
            <span>{m.riza}</span>
          </label>
          {mesaj && (
            <p role="status" className="mt-2 text-sm">
              {mesaj}
            </p>
          )}
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => pencere.current?.close()}>
              {s.sonra}
            </Button>
            <Button type="button" onClick={onayla} disabled={!riza} bekliyor={bekliyor}>
              {hal === "eski" ? m.yenidenOnayla : m.ac}
            </Button>
          </div>
        </>
      )}
    </dialog>
  );
}
