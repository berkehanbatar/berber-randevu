"use client";

import { useId, useRef, type ComponentProps } from "react";
import { metin } from "@/lib/metinler";
import { Button } from "@/components/ui/button";
import { useFormBekliyor } from "./panel-form";

// window.confirm yerine yerel <dialog> onayı. Tetikleyici düğme pencereyi açar; onaylanınca
// onOnay çalışır, verilmediyse en yakın form requestSubmit() ile gönderilir.
export function OnayPenceresi({
  etiket,
  varyant = "destructive-outline",
  boyut = "sm",
  baslik = metin.panel.onayBaslik,
  metni,
  onayEtiketi,
  onOnay,
  disabled,
  bekliyor,
  className,
}: {
  etiket: string;
  varyant?: ComponentProps<typeof Button>["variant"];
  boyut?: ComponentProps<typeof Button>["size"];
  baslik?: string;
  metni: string;
  onayEtiketi: string;
  onOnay?: () => void;
  disabled?: boolean;
  bekliyor?: boolean;
  className?: string;
}) {
  const pencere = useRef<HTMLDialogElement>(null);
  const tetik = useRef<HTMLButtonElement>(null);
  const baslikId = useId();
  const formBekliyor = useFormBekliyor();

  function onayla() {
    pencere.current?.close();
    if (onOnay) onOnay();
    else tetik.current?.closest("form")?.requestSubmit();
  }

  return (
    <>
      <Button
        ref={tetik}
        type="button"
        variant={varyant}
        size={boyut}
        className={className}
        disabled={disabled}
        bekliyor={bekliyor ?? formBekliyor}
        onClick={() => pencere.current?.showModal()}
      >
        {etiket}
      </Button>
      <dialog
        ref={pencere}
        // Karartılmış alana dokununca kapanır.
        onClick={(e) => {
          if (e.target === e.currentTarget) pencere.current?.close();
        }}
        aria-labelledby={baslikId}
        className="m-auto w-[min(22rem,calc(100%-2rem))] rounded-xl border bg-card p-5 text-card-foreground shadow-xl backdrop:bg-black/50"
      >
        <h2 id={baslikId}>{baslik}</h2>
        <p className="mt-2 text-sm">{metni}</p>
        <div className="mt-5 flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => pencere.current?.close()} autoFocus>
            {metin.panel.vazgec}
          </Button>
          <Button type="button" variant="destructive" onClick={onayla}>
            {onayEtiketi}
          </Button>
        </div>
      </dialog>
    </>
  );
}
