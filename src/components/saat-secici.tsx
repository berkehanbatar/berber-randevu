"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { bosSaatler } from "@/app/actions";
import { metin, hataMetni } from "@/lib/metinler";
import { gunAnahtari, gunEtiketi, gunListesi, isoGun, saatEtiketi } from "@/lib/zaman";
import { MarkaDugme } from "@/components/marka/marka-dugme";
import "@/components/marka/saat.css";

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
  acikGunler,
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
  // Salonun açık olduğu haftanın günleri (1 = Pzt ... 7 = Paz). Verilirse diğer günler "Kapalı" görünür.
  acikGunler?: number[];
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
  const acik = useMemo(() => (acikGunler?.length ? new Set(acikGunler) : null), [acikGunler]);
  const kapali = (g: string) => acik !== null && !acik.has(isoGun(g));
  // Seçili saat varsa (geri dönülünce) onun günüyle açılır; yoksa bugünle.
  const [gun, setGun] = useState(() => {
    const g = secili ? gunAnahtari(new Date(secili), tz) : null;
    return g && gunler.includes(g) ? g : (gunler.find((x) => !kapali(x)) ?? gunler[0]);
  });
  // Seçili gün zemini eski günden yeni güne kayar: aradaki fark --gun-kay olarak verilir,
  // yeni zemin oradan 0'a kayar (marka-hareket.css). VT değil: zemin yazının altında kalmalı.
  const serit = useRef<HTMLDivElement>(null);
  const gunSec = (g: string) => {
    const eski = serit.current?.querySelector("[data-gun-isaret]")?.getBoundingClientRect().left;
    const yeni = serit.current?.querySelector(`[data-gun="${g}"]`)?.getBoundingClientRect().left;
    if (eski !== undefined && yeni !== undefined) serit.current!.style.setProperty("--gun-kay", `${eski - yeni}px`);
    setGun(g);
    onSec(null);
  };
  const sonrakiGun = gunler.slice(gunler.indexOf(gun) + 1).find((x) => !kapali(x));
  // Sonuç, hangi istek için geldiğiyle birlikte tutulur; anahtar değişince "yükleniyor" türetilir.
  const hizmetAnahtari = hizmetIdleri.join(",");
  // Ağ hatasından sonra "Tekrar dene" aynı günü yeniden yükler.
  const [deneme, setDeneme] = useState(0);
  const anahtar = `${hizmetAnahtari}|${gun}|${berberId}|${yenile}|${deneme}`;
  const [sonuc, setSonuc] = useState<{
    anahtar: string;
    deger: { tur: "hazir"; saatler: { an: string; bos: boolean }[] } | { tur: "hata"; mesaj: string };
  } | null>(null);
  const durum = sonuc?.anahtar === anahtar ? sonuc.deger : { tur: "yukleniyor" as const };
  const bosVar = durum.tur === "hazir" && durum.saatler.some((x) => x.bos);

  useEffect(() => {
    let iptal = false;
    bosSaatler(hizmetAnahtari.split(","), gun, berberId)
      .catch(() => ({ ok: false as const, hata: "GENEL" }))
      .then((s) => {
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
    <div data-saat-secici className="mk-saat-secici">
      {/* Gün şeridi: yana kaydırılır; kaydırma çubuğu gizli. */}
      <div ref={serit} className="mk-gun-serit" aria-label={metin.akis.adimSaat}>
        {gunler.map((g) => {
          const e = gunEtiketi(g);
          const [gunNo, ay] = e.tarih.split(" ");
          const aktif = g === gun;
          const kapaliGun = kapali(g) && !aktif;
          return (
            <button
              key={g}
              type="button"
              data-gun={g}
              aria-pressed={aktif}
              aria-label={kapaliGun ? `${e.gun} ${e.tarih}, ${metin.salon.kapaliGun}` : `${e.gun} ${e.tarih}`}
              disabled={kapaliGun}
              data-kapali={kapaliGun ? "1" : undefined}
              onClick={() => gunSec(g)}
              className="mk-gun"
            >
              {aktif && <span data-gun-isaret aria-hidden="true" className="mk-gun-isaret" />}
              <span aria-hidden="true" className="mk-gun-kisa">
                {e.gun}
              </span>
              <span aria-hidden="true" className="mk-gun-no">
                {gunNo}
              </span>
              <span aria-hidden="true" className="mk-gun-ay">
                {kapaliGun ? metin.salon.kapaliGun : ay}
              </span>
            </button>
          );
        })}
      </div>

      <div aria-live="polite" aria-busy={durum.tur === "yukleniyor"}>
        {durum.tur === "yukleniyor" && (
          // İskelet: saatlerin geleceği yeri tutar, sayfa zıplamaz (8 hap).
          <div className="mk-saat-izgara" aria-hidden>
            {Array.from({ length: 8 }, (_, i) => (
              <span key={i} data-saat-iskelet className="mk-saat mk-saat--iskelet">
                <span className="mk-saat-iskelet-serit" />
              </span>
            ))}
            <span className="sr-only">{metin.genel.yukleniyor}</span>
          </div>
        )}
        {durum.tur === "hata" && (
          <div role="alert" className="mk-hata">
            <p>{durum.mesaj}</p>
            <button type="button" className="mk-saat-sonraki" onClick={() => setDeneme((k) => k + 1)}>
              {metin.genel.tekrarDene}
            </button>
          </div>
        )}
        {/* Hiç boş saat yoksa (gün kapalı ya da tamamen dolu) sonraki güne yönlendir. */}
        {durum.tur === "hazir" && !bosVar && (
          <div data-saat-bos className="mk-saat-bos">
            <p className="mk-soluk">{durum.saatler.length ? metin.akis.gunDolu : metin.akis.saatYok}</p>
            {sonrakiGun && (
              <button type="button" className="mk-saat-sonraki" onClick={() => gunSec(sonrakiGun)}>
                {metin.akis.sonrakiGun}
              </button>
            )}
          </div>
        )}
        {durum.tur === "hazir" && durum.saatler.length > 0 && (
          <div
            className="mk-saat-izgara"
            // Dokunma noktası: seçilen saatin pirinç dolgusu buradan yayılır (--dx/--dy, marka-hareket.css).
            onPointerDown={(e) => {
              const b = (e.target as Element).closest<HTMLElement>("[data-saat]");
              if (!b) return;
              const k = b.getBoundingClientRect();
              b.style.setProperty("--dx", `${e.clientX - k.left}px`);
              b.style.setProperty("--dy", `${e.clientY - k.top}px`);
            }}
          >
            {durum.saatler.map(({ an: s, bos }, i) => {
              const isaretli = s === secili || s === aday;
              return (
                <button
                  key={s}
                  type="button"
                  data-saat={s}
                  data-dolu={bos ? undefined : "1"}
                  data-secili={bos && isaretli ? "1" : undefined}
                  aria-pressed={bos ? s === secili : undefined}
                  disabled={!bos}
                  onClick={() => sec(s)}
                  // Dolu saat: üstü çizili, zeminsiz, seçilemez; ekran okuyucu "dolu" der.
                  aria-label={bos ? undefined : metin.akis.saatDolu(saatEtiketi(s, tz))}
                  className="mk-saat"
                  style={{ "--i": i } as CSSProperties}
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
        data-saat-pencere
        onClose={() => setAday(null)}
        // Karartılmış alana dokununca kapanır.
        onClick={(e) => {
          if (e.target === e.currentTarget) pencere.current?.close();
        }}
        aria-labelledby="saat-onay-baslik"
        className="mk-saat-pencere"
      >
        <h2 id="saat-onay-baslik" className="mk-saat-pencere-baslik">
          {metin.akis.saatOnayBaslik}
        </h2>
        {aday && (
          <p className="mk-saat-pencere-ozet">
            {(() => {
              const e = gunEtiketi(gun);
              return (
                <>
                  <span className="mk-saat-pencere-gun">
                    {e.gun} {e.tarih}
                  </span>
                  <span className="sr-only">, </span>
                  <span className="mk-saat-pencere-buyuk">{saatEtiketi(aday, tz)}</span>
                </>
              );
            })()}
          </p>
        )}
        <div className="mk-saat-pencere-eylem">
          <MarkaDugme onClick={onayla} autoFocus>
            {metin.akis.onayliyorum}
          </MarkaDugme>
          <button type="button" className="mk-hayalet" onClick={() => pencere.current?.close()}>
            {metin.akis.hayir}
          </button>
        </div>
      </dialog>
    </div>
  );
}
