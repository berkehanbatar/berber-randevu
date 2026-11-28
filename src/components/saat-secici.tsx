"use client";

import { useEffect, useMemo, useState } from "react";
import { bosSaatler } from "@/app/actions";
import { metin, hataMetni } from "@/lib/metinler";
import { gunEtiketi, gunListesi, saatEtiketi } from "@/lib/zaman";
import { cn } from "@/lib/utils";

export function SaatSecici({
  hizmetId,
  berberId,
  tz,
  ufukGun,
  simdi,
  secili,
  onSec,
  yenile = 0,
}: {
  hizmetId: string;
  berberId: string | null;
  tz: string;
  ufukGun: number;
  simdi: number;
  secili: string | null;
  onSec: (an: string | null) => void;
  yenile?: number; // değişince saatler yeniden yüklenir (ör. SLOT_TAKEN sonrası)
}) {
  const gunler = useMemo(() => gunListesi(new Date(simdi), tz, ufukGun), [simdi, tz, ufukGun]);
  const [gun, setGun] = useState(gunler[0]);
  // Sonuç, hangi istek için geldiğiyle birlikte tutulur; anahtar değişince "yükleniyor" türetilir.
  const anahtar = `${hizmetId}|${gun}|${berberId}|${yenile}`;
  const [sonuc, setSonuc] = useState<{
    anahtar: string;
    deger: { tur: "hazir"; saatler: string[] } | { tur: "hata"; mesaj: string };
  } | null>(null);
  const durum = sonuc?.anahtar === anahtar ? sonuc.deger : { tur: "yukleniyor" as const };

  useEffect(() => {
    let iptal = false;
    bosSaatler(hizmetId, gun, berberId).then((s) => {
      if (iptal) return;
      setSonuc({
        anahtar,
        deger: s.ok ? { tur: "hazir", saatler: s.saatler } : { tur: "hata", mesaj: hataMetni(s.hata) },
      });
    });
    return () => {
      iptal = true;
    };
  }, [anahtar, hizmetId, gun, berberId]);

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
              onClick={() => onSec(s)}
              className={cn(
                "rounded-lg border py-2 text-sm tabular-nums transition-colors",
                s === secili ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted",
              )}
            >
              {saatEtiketi(s, tz)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
