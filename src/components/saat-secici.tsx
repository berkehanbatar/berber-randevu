"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { bosSaatler } from "@/app/actions";
import { metin, hataMetni } from "@/lib/metinler";
import { gunAnahtari, gunEtiketi, gunListesi, saatEtiketi } from "@/lib/zaman";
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
  // Seçili saat varsa (geri dönülünce) onun günüyle açılır; yoksa bugünle.
  const [gun, setGun] = useState(() => {
    const g = secili ? gunAnahtari(new Date(secili), tz) : null;
    return g && gunler.includes(g) ? g : gunler[0];
  });
  const gunSec = (g: string) => {
    setGun(g);
    onSec(null);
  };
  const sonrakiGun = gunler[gunler.indexOf(gun) + 1];
  // Sonuç, hangi istek için geldiğiyle birlikte tutulur; anahtar değişince "yükleniyor" türetilir.
  const hizmetAnahtari = hizmetIdleri.join(",");
  const anahtar = `${hizmetAnahtari}|${gun}|${berberId}|${yenile}`;
  const [sonuc, setSonuc] = useState<{
    anahtar: string;
    deger: { tur: "hazir"; saatler: { an: string; bos: boolean }[] } | { tur: "hata"; mesaj: string };
  } | null>(null);
  const durum = sonuc?.anahtar === anahtar ? sonuc.deger : { tur: "yukleniyor" as const };
  const bosVar = durum.tur === "hazir" && durum.saatler.some((x) => x.bos);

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
      {/* Gün şeridi: yana kaydırılır; kenarlarda solma, kaydırma çubuğu gizli. */}
      <div
        className="kaydirma-gizli -mx-6 flex snap-x scroll-px-6 gap-2 overflow-x-auto px-6 pb-1 [mask-image:linear-gradient(to_right,transparent,black_1.5rem,black_calc(100%-1.5rem),transparent)]"
        aria-label={metin.akis.adimSaat}
      >
        {gunler.map((g) => {
          const e = gunEtiketi(g);
          const aktif = g === gun;
          return (
            <button
              key={g}
              type="button"
              aria-pressed={aktif}
              onClick={() => gunSec(g)}
              className={cn(
                "flex min-h-14 min-w-16 shrink-0 snap-start flex-col items-center justify-center rounded-lg border px-3 py-1.5 text-sm transition-colors",
                aktif ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:bg-muted",
              )}
            >
              <span className="text-xs">{e.gun}</span>
              <span className="font-semibold">{e.tarih}</span>
            </button>
          );
        })}
      </div>

      <div aria-live="polite" aria-busy={durum.tur === "yukleniyor"}>
        {durum.tur === "yukleniyor" && (
          // İskelet: saatlerin geleceği yeri tutar, sayfa zıplamaz.
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-6" aria-hidden>
            {Array.from({ length: 8 }, (_, i) => (
              <span key={i} className="h-11 animate-pulse rounded-full bg-muted" />
            ))}
            <span className="sr-only">{metin.genel.yukleniyor}</span>
          </div>
        )}
        {durum.tur === "hata" && <p role="alert" className="text-destructive">{durum.mesaj}</p>}
        {/* Hiç boş saat yoksa (gün kapalı ya da tamamen dolu) sonraki güne yönlendir. */}
        {durum.tur === "hazir" && !bosVar && (
          <div className="mb-3 flex flex-col items-start gap-3 rounded-xl border border-dashed p-4">
            <p className="text-muted-foreground">
              {durum.saatler.length ? metin.akis.gunDolu : metin.akis.saatYok}
            </p>
            {sonrakiGun && (
              <Button variant="outline" size="sm" onClick={() => gunSec(sonrakiGun)}>
                {metin.akis.sonrakiGun}
              </Button>
            )}
          </div>
        )}
        {durum.tur === "hazir" && durum.saatler.length > 0 && (
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
            {durum.saatler.map(({ an: s, bos }) => {
              const isaretli = s === secili || s === aday;
              return (
                <button
                  key={s}
                  type="button"
                  aria-pressed={bos ? s === secili : undefined}
                  disabled={!bos}
                  onClick={() => sec(s)}
                  // Dolu saat: üstü çizili, zeminsiz, seçilemez; ekran okuyucu "dolu" der.
                  aria-label={bos ? undefined : metin.akis.saatDolu(saatEtiketi(s, tz))}
                  className={cn(
                    "min-h-11 rounded-full border text-sm font-medium tabular-nums transition-colors",
                    !bos
                      ? "cursor-not-allowed border-dashed bg-transparent text-muted-foreground line-through decoration-1"
                      : isaretli
                        ? "border-vurgu bg-vurgu text-vurgu-foreground"
                        : "bg-card hover:border-foreground/40 hover:bg-muted",
                  )}
                >
                  {saatEtiketi(s, tz)}
                </button>
              );
            })}
          </div>
        )}
      </div>

      <dialog
        ref={pencere}
        onClose={() => setAday(null)}
        // Karartılmış alana dokununca kapanır.
        onClick={(e) => {
          if (e.target === e.currentTarget) pencere.current?.close();
        }}
        aria-labelledby="saat-onay-baslik"
        className="m-auto w-[min(22rem,calc(100%-2rem))] rounded-xl border bg-card p-5 text-card-foreground shadow-xl backdrop:bg-black/50"
      >
        <h2 id="saat-onay-baslik">{metin.akis.saatOnayBaslik}</h2>
        {aday && (
          <p className="mt-2 text-lg font-semibold tabular-nums">
            {(() => {
              const e = gunEtiketi(gun);
              return `${e.tarih} ${e.gun}, ${saatEtiketi(aday, tz)}`;
            })()}
          </p>
        )}
        <div className="mt-5 flex justify-end gap-2">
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
