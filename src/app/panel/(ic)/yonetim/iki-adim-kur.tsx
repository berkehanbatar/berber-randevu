"use client";

import { useState, useTransition } from "react";
import { metin } from "@/lib/metinler";
import { Button } from "@/components/ui/button";
import { ikiAdimBaslat, ikiAdimOnayla, type Kurulum } from "../../iki-adim-actions";
import { KodGirdisi } from "../../kod-girdisi";
import { GonderDugmesi, PanelForm } from "../../panel-form";

export function IkiAdimKur() {
  const m = metin.yonetim.ikiAdim;
  const [k, setK] = useState<Kurulum | null>(null);
  const [bekliyor, basla] = useTransition();
  if (!k || "hata" in k) {
    return (
      <>
        {k && <p role="alert" className="text-destructive">{k.hata}</p>}
        <Button type="button" className="self-start" bekliyor={bekliyor} onClick={() => basla(async () => setK(await ikiAdimBaslat()))}>
          {m.kur}
        </Button>
      </>
    );
  }
  return (
    <>
      <p>{m.okut}</p>
      {/* eslint-disable-next-line @next/next/no-img-element -- Supabase'in verdiği data: adresi */}
      <img src={k.qr} alt={m.qrAlt} width={192} height={192} className="self-start rounded-md bg-white p-2" />
      <p className="text-muted-foreground">
        {m.elle} <code className="break-all select-all">{k.anahtar}</code>
      </p>
      <PanelForm action={ikiAdimOnayla} className="flex flex-col gap-3">
        <input type="hidden" name="id" value={k.id} />
        <KodGirdisi />
        <GonderDugmesi>{m.ac}</GonderDugmesi>
      </PanelForm>
    </>
  );
}
