"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { bosSaatler } from "@/app/actions";
import { metin, hataMetni } from "@/lib/metinler";
import { gunEtiketi, gunListesi, saatEtiketi } from "@/lib/zaman";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

export function SaatSecici({
  hizmetIdleri,
  berberId,
  tz,
  ufukGun,
  simdi,
  secili,
  onSec,
  yenile = 0,
  onOnay,
}: {
  hizmetIdleri: string[];
  berberId: string | null;
  tz: string;
  ufukGun: number;
  simdi: number;
  secili: string | null;
  onSec: (an: string | null) => void;
  yenile?: number; // değişince saatler yeniden yüklenir (ör. SLOT_TAKEN sonrası)
  // Verilirse saate dokununca "onaylıyor musun?" penceresi açılır; onaylanınca çağrılır.
  onOnay?: (an: string) => void;
}) {
  const pencere = useRef<HTMLDialogElement>(null);
  const [aday, setAday] = useState<string | null>(null);
  const sec = (s: string) => {
    if (!onOnay) return onSec(s);
    setAday(s);
    pencere.current?.showModal();
  };
  const onayla = () => {
    pencere.current?.close();
    if (!aday) return;
    onSec(aday);
    onOnay?.(aday);
  };
  const gunler = useMemo(() => gunListesi(new Date(simdi), tz, ufukGun), [simdi, tz, ufukGun]);
  const [gun, setGun] = useState(gunler[0]);
  // Sonuç, hangi istek için geldiğiyle birlikte tutulur; anahtar değişince "yükleniyor" türetilir.
  const hizmetAnahtari = hizmetIdleri.join(",");
  const anahtar = `${hizmetAnahtari}|${gun}|${berberId}|${yenile}`;
  const [sonuc, setSonuc] = useState<{
    anahtar: string;
    deger: { tur: "hazir"; saatler: string[] } | { tur: "hata"; mesaj: string };
  } | null>(null);
  const durum = sonuc?.anahtar === anahtar ? sonuc.deger : { tur: "yukleniyor" as const };

  useEffect(() => {
    let iptal = false;
    bosSaatler(hizmetAnahtari.split(","), gun, berberId).then((s) => {
      if (iptal) return;
      setSonuc({
        anahtar,
        deger: s.ok ? { tur: "hazir", saatler: s.saatler } : { tur: "hata", mesaj: hataMetni(s.hata) },
      });
    });
    return () => {
      iptal = true;
    };
  }, [anahtar, hizmetAnahtari, gun, berberId]);

  return (
    <div className="flex flex-col gap-4">
      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-2" role="listbox" aria-label={metin.akis.adimSaat}>
        {gunler.map((g) => {
          const e = gunEtiketi(g);
          const aktif = g === gun;
          return (
            <button
              key={g}
              type="button"
              role="option"
              aria-selected={aktif}
              onClick={() => {
                setGun(g);
                onSec(null);
              }}
              className={cn(
                "flex min-w-16 shrink-0 flex-col items-center rounded-lg border px-3 py-2 text-sm transition-colors",
                aktif ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted",
              )}
            >
              <span className="text-xs opacity-80">{e.gun}</span>
              <span className="font-medium">{e.tarih}</span>
            </button>
          );
        })}
      </div>

      {durum.tur === "yukleniyor" && <p className="text-muted-foreground">{metin.genel.yukleniyor}</p>}
      {durum.tur === "hata" && <p className="text-destructive">{durum.mesaj}</p>}
      {durum.tur === "hazir" && durum.saatler.length === 0 && (
        <p className="text-muted-foreground">{metin.akis.saatYok}</p>
      )}
      {durum.tur === "hazir" && durum.saatler.length > 0 && (
        <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
          {durum.saatler.map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={s === secili}
              onClick={() => sec(s)}
              className={cn(
                "min-h-11 rounded-full border text-sm tabular-nums transition-colors",
                s === secili ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted",
              )}
            >
              {saatEtiketi(s, tz)}
            </button>
          ))}
        </div>
      )}

      <dialog
        ref={pencere}
        onClose={() => setAday(null)}
        aria-labelledby="saat-onay-baslik"
        className="m-auto w-[min(22rem,calc(100%-2rem))] rounded-xl border bg-background p-5 text-foreground shadow-lg backdrop:bg-black/40"
      >
        <h3 id="saat-onay-baslik" className="font-medium">
          {metin.akis.saatOnayBaslik}
        </h3>
        {aday && (
          <p className="mt-1 text-sm text-muted-foreground">
            {(() => {
              const e = gunEtiketi(gun);
              return `${e.tarih} ${e.gun}, ${saatEtiketi(aday, tz)}`;
            })()}
          </p>
        )}
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="outline" onClick={() => pencere.current?.close()}>
            {metin.akis.hayir}
          </Button>
          <Button onClick={onayla} autoFocus>
            {metin.akis.onayliyorum}
          </Button>
        </div>
      </dialog>
    </div>
  );
}
