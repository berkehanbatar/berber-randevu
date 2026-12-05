"use client";

import { useActionState, useId, useRef, useState } from "react";
import { metin } from "@/lib/metinler";
import { Button } from "@/components/ui/button";
import { salonSilmeIste } from "../../actions";

export type SilRandevu = { id: string; zaman: string; ad: string; telefon: string; berber: string };

// Salonu sil (migration 38): kırmızı uyarılı onay penceresi. "Anladım" işaretlenmeden
// silme düğmesi çalışmaz. İptal olacak randevular müşteri adı/telefonuyla listelenir.
export function SalonSilIstemci({ randevular }: { randevular: SilRandevu[] }) {
  const m = metin.panel.salonSil;
  const pencere = useRef<HTMLDialogElement>(null);
  const baslikId = useId();
  const [anladim, setAnladim] = useState(false);
  const [durum, gonder, bekliyor] = useActionState(salonSilmeIste, null);

  return (
    <section className="flex max-w-xl flex-col gap-3 rounded-xl border-2 border-destructive/60 p-4">
      <h2 className="text-destructive">{m.baslik}</h2>
      <p className="text-sm text-muted-foreground">{m.aciklama}</p>
      <Button
        type="button"
        variant="destructive"
        className="self-start"
        onClick={() => {
          setAnladim(false);
          pencere.current?.showModal();
        }}
      >
        {m.dugme}
      </Button>
      <dialog
        ref={pencere}
        onClick={(e) => {
          if (e.target === e.currentTarget && !bekliyor) pencere.current?.close();
        }}
        aria-labelledby={baslikId}
        className="m-auto max-h-[calc(100dvh-2rem)] w-[min(30rem,calc(100%-2rem))] overflow-y-auto rounded-xl border-2 border-destructive bg-card p-5 text-card-foreground shadow-xl backdrop:bg-black/60"
      >
        <form action={gonder} className="flex flex-col gap-4">
          <h2 id={baslikId} className="text-destructive">
            {m.pencereBaslik}
          </h2>
          <ul role="alert" className="flex list-disc flex-col gap-1.5 rounded-md border border-destructive/50 bg-destructive/10 py-3 pl-8 pr-3 text-sm text-destructive">
            {m.uyarilar.map((u) => (
              <li key={u}>{u}</li>
            ))}
          </ul>
          <div className="flex flex-col gap-1.5">
            <h3 className="text-sm font-semibold">{m.randevuBaslik(randevular.length)}</h3>
            {randevular.length === 0 ? (
              <p className="text-sm text-muted-foreground">{m.randevuYok}</p>
            ) : (
              <>
                <p className="text-sm text-muted-foreground">{m.randevuAciklama}</p>
                <ul className="flex max-h-56 flex-col divide-y overflow-y-auto rounded-md border">
                  {randevular.map((r) => (
                    <li key={r.id} className="flex flex-col gap-0.5 p-2.5 text-sm">
                      <span className="font-medium">{r.zaman}</span>
                      <span>
                        {r.ad} ·{" "}
                        <a className="underline underline-offset-2" href={`tel:${r.telefon}`}>
                          {r.telefon}
                        </a>
                        {r.berber && <span className="text-muted-foreground"> · {r.berber}</span>}
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
          <label className="flex items-start gap-2 text-sm font-medium">
            <input
              type="checkbox"
              name="anladim"
              value="1"
              checked={anladim}
              onChange={(e) => setAnladim(e.target.checked)}
              className="mt-0.5 size-4 accent-[var(--destructive)]"
            />
            {m.anladim}
          </label>
          {durum && !durum.ok && (
            <p role="alert" className="text-sm text-destructive">
              {durum.mesaj}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => pencere.current?.close()} autoFocus disabled={bekliyor}>
              {metin.panel.vazgec}
            </Button>
            <Button type="submit" variant="destructive" disabled={!anladim} bekliyor={bekliyor}>
              {m.onay}
            </Button>
          </div>
        </form>
      </dialog>
    </section>
  );
}
