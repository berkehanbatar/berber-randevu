"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { metin } from "@/lib/metinler";
import { girdiSinifi } from "@/lib/stiller";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { randevuAraEylem, type AramaDurumu } from "../takvim-actions";

// Yaklaşan randevularda ad/telefon araması. Form POST ile gider (server action): aranan metin
// adres çubuğuna ve tarayıcı geçmişine yazılmaz.
export function RandevuArama() {
  const m = metin.panel.takvim;
  const [durum, gonder, bekliyor] = useActionState<AramaDurumu, FormData>(randevuAraEylem, null);
  const [acik, setAcik] = useState(false);
  return (
    <section aria-label={m.ara} className="flex flex-col gap-2">
      <form action={gonder} onSubmit={() => setAcik(true)} className="flex items-end gap-2" role="search">
        <label className="flex min-w-0 flex-1 flex-col gap-1 text-sm">
          <span className="sr-only">{m.ara}</span>
          <input type="search" name="ara" maxLength={50} autoComplete="off" placeholder={m.araIpucu} className={girdiSinifi} />
        </label>
        <button type="submit" disabled={bekliyor} className={cn(buttonVariants({ variant: "outline" }), "min-h-11")}>
          {m.araDugme}
        </button>
      </form>
      {acik && durum && (
        <div role="status" className="flex flex-col gap-2 rounded-xl border bg-card p-3 text-sm">
          {durum.sonuc === null ? (
            <p className="text-muted-foreground">{m.araKisa}</p>
          ) : durum.sonuc.length === 0 ? (
            <p className="text-muted-foreground">{m.araYok}</p>
          ) : (
            <>
              <p className="text-xs text-muted-foreground">{m.araSonuc(durum.sonuc.length)}</p>
              <ul className="divide-y">
                {durum.sonuc.map((r) => (
                  <li key={r.id}>
                    <Link
                      href={r.adres}
                      className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-0.5 py-1.5 hover:underline"
                    >
                      <span className="tabular-nums">{r.zaman}</span>
                      <span className="font-medium">{r.ad}</span>
                      {r.tel && <span className="tabular-nums text-muted-foreground">{r.tel}</span>}
                      {r.berber && <span className="text-muted-foreground">· {r.berber}</span>}
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}
          <button type="button" onClick={() => setAcik(false)} className="self-start text-xs underline">
            {m.araTemizle}
          </button>
        </div>
      )}
    </section>
  );
}
