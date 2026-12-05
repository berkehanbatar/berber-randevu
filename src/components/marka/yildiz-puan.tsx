"use client";

import {
  useRef,
  useState,
  useTransition,
  type CSSProperties,
  type KeyboardEvent,
} from "react";
import { puanVer } from "@/app/actions";
import { Turnstile } from "@/components/turnstile";
import { metin } from "@/lib/metinler";
import { Yildiz } from "./yildiz";
import "./yildiz-puan.css";

const TEST_ANAHTARI = "1x00000000000000000000AA";

function gunAy(iso: string, tz: string) {
  return new Intl.DateTimeFormat("tr-TR", {
    timeZone: tz,
    day: "numeric",
    month: "long",
  }).format(new Date(iso));
}

// Salon puanı: yalnız 1-5 yıldız, yorum yok. Durumlar: verilebilir / verildi (salt okunur, m25: puan bir
// kez verilir, değiştirilemez) / pencere kapalı / puanlanamaz (hiçbir şey çizilmez). Kurallar
// veritabanında; burada yalnız arayüz.
export function YildizPuan({
  jeton,
  tz,
  simdi,
  rateUntil,
  myStars,
  canRate,
  siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? TEST_ANAHTARI,
}: {
  jeton: string;
  tz: string;
  simdi: number;
  rateUntil: string | null;
  myStars: number | null;
  canRate: boolean;
  siteKey?: string;
}) {
  const [kayit, setKayit] = useState({
    yildiz: myStars,
    son: rateUntil,
  });
  const [secim, setSecim] = useState<number | null>(null); // henüz gönderilmemiş seçim
  const [tsJeton, setTsJeton] = useState<string | null>(null);
  const [tsAnahtar, setTsAnahtar] = useState(0);
  const [hata, setHata] = useState<string | null>(null);
  const [parilti, setParilti] = useState(0);
  const [bekliyor, baslat] = useTransition();
  const dugmeler = useRef<(HTMLButtonElement | null)[]>([]);
  const [acik, setAcik] = useState(canRate);

  if (!kayit.son) return null;
  const kapali = Date.parse(kayit.son) <= simdi;
  // Verilmiş puan salt okunurdur (değiştirme yok); can_rate de puanlıysa false gelir.
  const duzenlenebilir = acik && !kapali && kayit.yildiz == null;

  // Pencere kapalı ya da puan verildi: yalnız verilen puan (yoksa hiçbir şey).
  const yalnizHata = !duzenlenebilir && kayit.yildiz == null;
  if (yalnizHata && !hata) return null;

  const gosterilen = secim ?? kayit.yildiz ?? 0;
  const odak = secim ?? kayit.yildiz ?? 1;

  function sec(n: number) {
    if (!duzenlenebilir || bekliyor) return;
    setHata(null);
    setSecim(n);
  }

  function tus(e: KeyboardEvent, n: number) {
    let yeni = n;
    if (e.key === "ArrowRight" || e.key === "ArrowUp")
      yeni = Math.min(5, n + 1);
    else if (e.key === "ArrowLeft" || e.key === "ArrowDown")
      yeni = Math.max(1, n - 1);
    else if (e.key === "Home") yeni = 1;
    else if (e.key === "End") yeni = 5;
    else return;
    e.preventDefault();
    sec(yeni);
    dugmeler.current[yeni - 1]?.focus();
  }

  function gonder() {
    if (secim == null || !tsJeton) return;
    const yildiz = secim;
    const j = tsJeton;
    setHata(null);
    baslat(async () => {
      let s;
      try {
        s = await puanVer(jeton, yildiz, j);
      } catch {
        s = {
          ok: false as const,
          mesaj: metin.puan.hata.GENEL,
          hata: "GENEL" as const,
        };
      }
      setTsJeton(null);
      setTsAnahtar((k) => k + 1); // Turnstile jetonu tek kullanımlık: widget yeniden kurulur
      if (!s.ok) {
        setHata(s.mesaj);
        if (
          s.hata === "WINDOW_CLOSED" ||
          s.hata === "ALREADY_RATED" ||
          s.hata === "NOT_FOUND"
        ) {
          setAcik(false);
          setSecim(null);
        }
        return;
      }
      setKayit({ yildiz: s.yildiz, son: s.sonTarih });
      setSecim(null);
      setParilti((k) => k + 1);
      setAcik(false);
    });
  }

  const son = gunAy(kayit.son, tz);
  const verildi = kayit.yildiz != null;

  const not = verildi
    ? metin.puan.kaydedildi(kayit.yildiz ?? 0)
    : metin.puan.sonTarih(son);

  return (
    <section aria-labelledby="puan-baslik" className="mk-puan" data-puan>
      <h2 id="puan-baslik" className="mk-puan-baslik">
        {metin.puan.baslik}
      </h2>

      {!yalnizHata && (
        <div
          role="radiogroup"
          aria-label={metin.puan.grupEtiket}
          aria-disabled={!duzenlenebilir || undefined}
          className="mk-yildizlar"
        >
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              ref={(el) => {
                dugmeler.current[n - 1] = el;
              }}
              type="button"
              role="radio"
              aria-checked={n === gosterilen}
              aria-label={metin.puan.yildizEtiket(n)}
              tabIndex={n === odak ? 0 : -1}
              disabled={!duzenlenebilir}
              data-dolu={n <= gosterilen ? "" : undefined}
              data-parilti={
                parilti > 0 && secim == null && n <= (kayit.yildiz ?? 0)
                  ? parilti % 2
                    ? "a"
                    : "b"
                  : undefined
              }
              style={{ "--n": n } as CSSProperties}
              className="mk-yildiz"
              onClick={() => sec(n)}
              onKeyDown={(e) => tus(e, n)}
            >
              <Yildiz />
            </button>
          ))}
        </div>
      )}

      {duzenlenebilir && secim != null && (
        <div className="mk-puan-gonder">
          <p className="mk-puan-not">{metin.puan.tekSefer}</p>
          <Turnstile key={tsAnahtar} siteKey={siteKey} onJeton={setTsJeton} action="puan" />
          <button
            type="button"
            className="mk-puan-dugme"
            disabled={!tsJeton || bekliyor}
            onClick={gonder}
          >
            {bekliyor
              ? metin.puan.gonderiliyor
              : !tsJeton
                ? metin.puan.dogrulaniyor
                : metin.puan.gonder}
          </button>
        </div>
      )}

      {hata && (
        <p role="alert" className="mk-puan-hata">
          {hata}
        </p>
      )}

      {!yalnizHata && (
        <p role="status" className="mk-puan-not">
          {not}
        </p>
      )}
    </section>
  );
}
