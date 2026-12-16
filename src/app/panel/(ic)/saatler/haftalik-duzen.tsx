"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { metin } from "@/lib/metinler";
import { BALONCUK_SAYISI, baloncukSaati, baloncuklariAraliga } from "@/lib/saatler";
import { haftalikKaydet, type Durum } from "../../actions";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const GUNLER = [1, 2, 3, 4, 5, 6, 7] as const;
const VARSAYILAN_GUNLER = [1, 2, 3, 4, 5, 6]; // Pazar kapalı
const MESAI = Array.from({ length: 24 }, (_, i) => 16 + i); // 08:00–20:00
const TUMU = Array.from({ length: BALONCUK_SAYISI }, (_, i) => i);

type Gunluk = Record<number, number[]>; // gün (1=Pzt) -> sıralı baloncuklar

const esit = (a: number[], b: number[]) => a.length === b.length && a.every((x, i) => x === b[i]);
const sirala = (s: Iterable<number>) => [...new Set(s)].sort((a, b) => a - b);

// Kayıtlı düzen bütün dolu günlerde aynıysa "her gün aynı" modunda açılır.
function baslangicDurumu(kayitli: Gunluk) {
  const dolu = GUNLER.filter((g) => (kayitli[g] ?? []).length > 0);
  const ayni = dolu.every((g) => esit(kayitli[g], kayitli[dolu[0]]));
  return {
    ozel: dolu.length > 0 && !ayni,
    gunler: dolu.length ? dolu : VARSAYILAN_GUNLER,
    ortak: dolu.length ? kayitli[dolu[0]] : MESAI,
    gunluk: Object.fromEntries(GUNLER.map((g) => [g, kayitli[g] ?? []])) as Gunluk,
  };
}

function Baloncuklar({
  secili,
  degistir,
  etiket,
}: {
  secili: number[];
  degistir: (yeni: number[]) => void;
  etiket: string;
}) {
  const s = new Set(secili);
  const m = metin.panel.saatler;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-1">
        <Button type="button" variant="outline" size="sm" onClick={() => degistir(MESAI)}>
          {m.kisayolMesai}
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={() => degistir(TUMU)}>
          {m.kisayolTumu}
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={() => degistir([])}>
          {m.kisayolTemizle}
        </Button>
      </div>
      <div className="grid grid-cols-4 gap-1 sm:grid-cols-8" role="group" aria-label={etiket}>
        {TUMU.map((i) => {
          const acik = s.has(i);
          return (
            <button
              key={i}
              type="button"
              aria-pressed={acik}
              onClick={() => {
                const y = new Set(s);
                if (acik) y.delete(i);
                else y.add(i);
                degistir(sirala(y));
              }}
              className={cn(
                "min-h-11 rounded-full border text-sm tabular-nums transition-colors sm:min-h-10",
                acik ? "border-success/30 bg-success-muted text-success" : "border-dashed bg-muted text-muted-foreground hover:bg-muted/70",
              )}
            >
              {baloncukSaati(i)}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function ozet(b: number[]) {
  const a = baloncuklariAraliga(b);
  return a.length ? a.map((r) => `${r.start}–${r.end}`).join(", ") : metin.panel.saatler.kapali;
}

export function HaftalikDuzen({ berberId, kayitli }: { berberId: string; kayitli: Gunluk }) {
  const ilk = useMemo(() => baslangicDurumu(kayitli), [kayitli]);
  const [ozel, setOzel] = useState(ilk.ozel);
  const [gunler, setGunler] = useState<number[]>(ilk.gunler);
  const [ortak, setOrtak] = useState<number[]>(ilk.ortak);
  const [gunluk, setGunluk] = useState<Gunluk>(ilk.gunluk);
  const m = metin.panel.saatler;
  const adlar = metin.panel.gunler;

  const sonuc: Gunluk = ozel
    ? gunluk
    : (Object.fromEntries(GUNLER.map((g) => [g, gunler.includes(g) ? ortak : []])) as Gunluk);

  // Otomatik kayıt: her değişiklik kısa bir beklemeden sonra kaydedilir. Hızlı tıklamalar
  // birleşir, istekler sırayla gider; sırası gelmeden yenisi gelen istek atlanır (son seçim kazanır).
  const anahtar = JSON.stringify(GUNLER.map((g) => sonuc[g]));
  const [kaydedilen, setKaydedilen] = useState(anahtar);
  const [hata, setHata] = useState<string | null>(null);
  // Kayıttan sonra çalışma saati dışında kalan ileri tarihli randevular (iptal olmazlar).
  const [uyari, setUyari] = useState<{ mesaj: string; liste: string[] } | null>(null);
  const kuyruk = useRef<Promise<void>>(Promise.resolve());
  const enSon = useRef(anahtar);
  useEffect(() => {
    enSon.current = anahtar;
    if (anahtar === kaydedilen) return;
    const t = setTimeout(() => {
      kuyruk.current = kuyruk.current.then(async () => {
        if (enSon.current !== anahtar) return;
        const veri = JSON.parse(anahtar) as number[][];
        const r: Durum = await haftalikKaydet(
          berberId,
          GUNLER.map((g, i) => ({ gun: g, baloncuklar: veri[i] })),
        ).catch(() => ({ ok: false, mesaj: metin.hata.GENEL }));
        if (r?.ok) {
          setKaydedilen(anahtar);
          setHata(null);
          setUyari(r.uyari && r.liste?.length ? { mesaj: r.mesaj, liste: r.liste } : null);
        } else {
          setHata(r?.mesaj ?? metin.hata.GENEL);
        }
      });
    }, 400);
    return () => clearTimeout(t);
  }, [anahtar, kaydedilen, berberId]);

  const dokun = () => setHata(null);

  const modDegistir = (yeniOzel: boolean) => {
    if (yeniOzel === ozel) return;
    if (yeniOzel) {
      setGunluk(sonuc); // mevcut ortak seçim her güne kopyalanır
    } else {
      const dolu = GUNLER.filter((g) => gunluk[g].length > 0);
      setGunler(dolu.length ? dolu : VARSAYILAN_GUNLER);
      if (dolu.length) setOrtak(gunluk[dolu[0]]);
    }
    setOzel(yeniOzel);
    dokun();
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-1" role="radiogroup">
        {[false, true].map((o) => (
          <Button
            key={String(o)}
            type="button"
            role="radio"
            aria-checked={ozel === o}
            variant={ozel === o ? "default" : "outline"}
            size="sm"
            onClick={() => modDegistir(o)}
          >
            {o ? m.ozellestir : m.herGunAyni}
          </Button>
        ))}
      </div>

      {!ozel ? (
        <>
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium">{m.calisilanGunler}</span>
            <div className="flex flex-wrap gap-1">
              {GUNLER.map((g) => {
                const acik = gunler.includes(g);
                return (
                  <button
                    key={g}
                    type="button"
                    aria-pressed={acik}
                    onClick={() => {
                      setGunler(acik ? gunler.filter((x) => x !== g) : sirala([...gunler, g]));
                      dokun();
                    }}
                    className={cn(
                      "min-h-10 rounded-md border px-3 py-1.5 text-sm transition-colors",
                      acik ? "border-success/30 bg-success-muted text-success" : "bg-card hover:bg-muted",
                    )}
                  >
                    {adlar[g - 1]}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium">{m.saatlerBaslik}</span>
            <Baloncuklar
              secili={ortak}
              etiket={m.saatlerBaslik}
              degistir={(y) => {
                setOrtak(y);
                dokun();
              }}
            />
          </div>
        </>
      ) : (
        <ul className="flex flex-col gap-2">
          {GUNLER.map((g) => (
            <li key={g}>
              <details className="group rounded-lg border bg-card p-3">
                <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 text-sm [&::-webkit-details-marker]:hidden">
                  <span aria-hidden className="transition-transform group-open:rotate-90">▸</span>
                  <span>
                    <span className="font-medium">{adlar[g - 1]}</span>{" "}
                    <span className="text-muted-foreground">· {ozet(gunluk[g])}</span>
                  </span>
                </summary>
                <div className="mt-3 flex flex-col gap-2">
                  <Baloncuklar
                    secili={gunluk[g]}
                    etiket={adlar[g - 1]}
                    degistir={(y) => {
                      setGunluk({ ...gunluk, [g]: y });
                      dokun();
                    }}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-auto self-start whitespace-normal py-1.5 text-left"
                    onClick={() => {
                      // Kapalı günler kapalı kalır; hiç açık gün yoksa hepsine kopyalanır.
                      const acik = GUNLER.filter((x) => x === g || gunluk[x].length > 0);
                      const hedef = acik.length > 1 ? acik : GUNLER;
                      setGunluk(
                        Object.fromEntries(GUNLER.map((x) => [x, hedef.includes(x) ? gunluk[g] : gunluk[x]])) as Gunluk,
                      );
                      dokun();
                    }}
                  >
                    {m.kopyala}
                  </Button>
                </div>
              </details>
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap items-center gap-3 text-sm" aria-live="polite">
        {hata ? (
          <span role="alert" className="text-destructive">
            {hata}
          </span>
        ) : anahtar !== kaydedilen ? (
          <span className="text-muted-foreground">{m.kaydediliyor}</span>
        ) : (
          <span className="text-success">{m.otomatikKayit}</span>
        )}
        <span className="text-xs text-muted-foreground">{m.kaydetUyari}</span>
      </div>
      {uyari && (
        <div
          role="status"
          className="flex flex-col gap-2 rounded-lg border border-warning/40 bg-warning-muted px-3 py-2 text-sm text-foreground"
        >
          <p>{uyari.mesaj}</p>
          <ul className="list-disc pl-5 tabular-nums">
            {uyari.liste.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
