"use client";

import { useId, useRef, useState } from "react";
import { metin } from "@/lib/metinler";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { randevuIptal } from "../takvim-actions";
import { PanelForm } from "../panel-form";
import { OnayPenceresi } from "../onay-penceresi";

// Takvimdeki dolu (kırmızı) saate dokununca açılan pencere: randevu sahibinin bilgileri ve iptal.
// Bilgiler panelde zaten görünen randevu kartıyla aynıdır; iptal kartla aynı işlemi kullanır.
export type RandevuOzeti = {
  id: string;
  aralik: string; // "14:30–15:00"
  gun: string; // "Per 11 Ara"
  ad: string;
  telefon: string | null; // tel: bağlantısı için
  telefonGoster: string | null;
  ayrinti: string; // "Saç kesimi · Ali"
  iptalEdilebilir: boolean; // onaylı ve henüz başlamamış
};

export function RandevuBalonu({
  ozet,
  saat,
  etiket,
  className,
}: {
  ozet: RandevuOzeti;
  saat: string;
  etiket: string;
  className: string;
}) {
  const m = metin.panel.takvim;
  const pencere = useRef<HTMLDialogElement>(null);
  const baslikId = useId();
  // Pencere yalnız açılınca içerik çizer (her dolu hücreye form yüklenmesin).
  const [acik, setAcik] = useState(false);

  return (
    <>
      <button
        type="button"
        title={ozet.ad}
        aria-label={etiket}
        aria-haspopup="dialog"
        className={className}
        onClick={() => {
          setAcik(true);
          pencere.current?.showModal();
        }}
      >
        <span aria-hidden>●</span>
        {saat}
      </button>
      <dialog
        ref={pencere}
        onClose={() => setAcik(false)}
        onClick={(e) => {
          if (e.target === e.currentTarget) pencere.current?.close();
        }}
        aria-labelledby={baslikId}
        className="m-auto w-[min(24rem,calc(100%-2rem))] rounded-xl border bg-card p-5 text-card-foreground shadow-xl backdrop:bg-black/50"
      >
        {acik && (
          <>
            <h2 id={baslikId}>{ozet.ad}</h2>
            <p className="mt-1 text-sm tabular-nums text-muted-foreground">
              {ozet.gun} · {ozet.aralik}
            </p>
            <dl className="mt-3 flex flex-col gap-2 text-sm">
              {ozet.telefon && ozet.telefonGoster && (
                <div>
                  <dt className="text-muted-foreground">{m.pencereTelefon}</dt>
                  <dd>
                    <a href={`tel:${ozet.telefon}`} className="font-medium tabular-nums underline underline-offset-4">
                      {ozet.telefonGoster}
                    </a>
                  </dd>
                </div>
              )}
              <div>
                <dt className="text-muted-foreground">{m.pencereHizmet}</dt>
                <dd>{ozet.ayrinti}</dd>
              </div>
            </dl>
            <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
              {ozet.iptalEdilebilir && (
                <PanelForm action={randevuIptal} className="mr-auto">
                  <input type="hidden" name="id" value={ozet.id} />
                  <OnayPenceresi
                    etiket={m.iptalEt}
                    metni={m.iptalOnay}
                    onayEtiketi={metin.yonet.evetIptal}
                    boyut="default"
                  />
                </PanelForm>
              )}
              <a
                href={`#r-${ozet.id}`}
                onClick={() => pencere.current?.close()}
                className={cn("text-sm underline underline-offset-4")}
              >
                {m.kartaGit}
              </a>
              <Button type="button" variant="outline" onClick={() => pencere.current?.close()} autoFocus>
                {m.kapat}
              </Button>
            </div>
          </>
        )}
      </dialog>
    </>
  );
}
