"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { randevuAl } from "@/app/actions";
import { metin, hataMetni } from "@/lib/metinler";
import type { Berber, Hizmet, Kategori, Salon } from "@/lib/veri";
import { EN_COK_HIZMET, aralik, uygunBerberler, type Fiyat } from "@/lib/fiyat";
import { fiyatEtiketi, tamTarih, telefonuNormalle } from "@/lib/zaman";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { SaatSecici } from "@/components/saat-secici";
import { Turnstile } from "@/components/turnstile";

type Adim = 1 | 2 | 3 | 4;
const FARK_ETMEZ = "fark-etmez";

function Secenek({
  secili,
  onClick,
  children,
}: {
  secili: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={secili}
      onClick={onClick}
      className={cn(
        "flex w-full items-center justify-between gap-3 rounded-xl border p-4 text-left transition-colors",
        secili ? "border-primary ring-2 ring-primary/30" : "hover:bg-muted",
      )}
    >
      {children}
    </button>
  );
}

function fiyatMetni(a: { en: number; enCok: number } | null) {
  if (!a) return "";
  return a.en === a.enCok ? fiyatEtiketi(a.en) : `${fiyatEtiketi(a.en)}–${fiyatEtiketi(a.enCok)}`;
}

export function RandevuAkisi({
  salon,
  kategoriler,
  hizmetler,
  berberler,
  fiyatlar,
  simdi,
  turnstileSiteKey,
}: {
  salon: Salon;
  kategoriler: Kategori[];
  hizmetler: Hizmet[];
  berberler: Berber[];
  fiyatlar: Fiyat[];
  simdi: number;
  turnstileSiteKey: string;
}) {
  const router = useRouter();
  const [adim, setAdim] = useState<Adim>(1);
  const [secilen, setSecilen] = useState<string[]>([]);
  const [berberSecim, setBerberSecim] = useState<string | null>(null); // id ya da FARK_ETMEZ
  const [an, setAn] = useState<string | null>(null);
  const [ad, setAd] = useState("");
  const [telefon, setTelefon] = useState("");
  const [eposta, setEposta] = useState("");
  const [riza, setRiza] = useState(false);
  const [jeton, setJeton] = useState<string | null>(null);
  const [turnstileAnahtar, setTurnstileAnahtar] = useState(0);
  const [saatYenile, setSaatYenile] = useState(0);
  const [hata, setHata] = useState<string | null>(null);
  const [bekliyor, baslat] = useTransition();

  const uygun = uygunBerberler(berberler, fiyatlar, secilen);
  const berberId = berberSecim === FARK_ETMEZ ? null : berberSecim;
  const secilenBerber = uygun.find((b) => b.id === berberSecim);
  const berberAdi = berberSecim === FARK_ETMEZ ? metin.akis.farkEtmez : secilenBerber?.name;
  const fiyatOzet =
    berberSecim === FARK_ETMEZ ? fiyatMetni(aralik(uygun.map((b) => b.toplam))) : fiyatMetni(secilenBerber ? aralik([secilenBerber.toplam]) : null);
  const hizmetAdlari = hizmetler.filter((h) => secilen.includes(h.id)).map((h) => h.name).join(", ");
  const hizmetFiyati = (id: string) =>
    fiyatMetni(aralik(fiyatlar.filter((f) => f.service_id === id).map((f) => f.price)));
  const sec = (id: string) => {
    setSecilen((s) => (s.includes(id) ? s.filter((x) => x !== id) : s.length >= EN_COK_HIZMET ? s : [...s, id]));
    setBerberSecim(null);
    setAn(null);
  };

  const telefonGecerli = telefonuNormalle(telefon) !== null;
  const formTamam = ad.trim().length >= 2 && telefonGecerli && eposta.includes("@") && riza && !!jeton;

  function gonder(e: { preventDefault(): void }) {
    e.preventDefault();
    if (!secilen.length || !an || !formTamam) return;
    setHata(null);
    baslat(async () => {
      const s = await randevuAl({
        hizmetIdleri: secilen,
        berberId,
        baslangic: an,
        ad,
        telefon,
        eposta,
        riza,
        turnstile: jeton!,
      });
      if (s.ok) {
        router.push(`/randevu/${s.jeton}?yeni=1`);
        return;
      }
      setHata(hataMetni(s.hata));
      // Jeton tek kullanımlık: widget'ı yenile
      setJeton(null);
      setTurnstileAnahtar((k) => k + 1);
      if (s.hata === "SLOT_TAKEN") {
        setAn(null);
        setSaatYenile((k) => k + 1);
        setAdim(3);
      }
    });
  }

  const adimlar = [metin.akis.adimHizmet, metin.akis.adimBerber, metin.akis.adimSaat, metin.akis.adimBilgi];

  return (
    <div className="flex flex-col gap-5">
      <ol className="flex gap-1 text-xs" aria-label="Adımlar">
        {adimlar.map((a, i) => (
          <li
            key={a}
            aria-current={adim === i + 1 ? "step" : undefined}
            className={cn("h-1.5 flex-1 rounded-full", i + 1 <= adim ? "bg-primary" : "bg-muted")}
          >
            <span className="sr-only">{a}</span>
          </li>
        ))}
      </ol>
      <h2 className="text-lg font-medium">{adimlar[adim - 1]}</h2>

      {adim === 1 && (
        <div className="flex flex-col gap-5">
          {kategoriler.map((k) => {
            const liste = hizmetler.filter((h) => h.category_id === k.id);
            if (!liste.length) return null;
            return (
              <section key={k.id} className="flex flex-col gap-2">
                <h3 className="text-sm font-medium text-muted-foreground">{k.name}</h3>
                {liste.map((h) => {
                  const secili = secilen.includes(h.id);
                  return (
                    <Secenek key={h.id} secili={secili} onClick={() => sec(h.id)}>
                      <span className="flex items-center gap-3">
                        <span
                          aria-hidden
                          className={cn(
                            "flex size-5 shrink-0 items-center justify-center rounded border text-xs",
                            secili && "border-primary bg-primary text-primary-foreground",
                          )}
                        >
                          {secili && "✓"}
                        </span>
                        <span className="font-medium">{h.name}</span>
                      </span>
                      <span className="shrink-0 text-sm font-medium">{hizmetFiyati(h.id)}</span>
                    </Secenek>
                  );
                })}
              </section>
            );
          })}
          <div className="sticky bottom-0 -mx-1 flex items-center justify-between gap-3 border-t bg-background px-1 py-3">
            <span className="text-sm text-muted-foreground">
              {secilen.length ? metin.akis.secilenSayi(secilen.length) : metin.akis.hizmetSecIpucu}
              {secilen.length >= EN_COK_HIZMET && ` · ${metin.akis.enCokHizmet}`}
            </span>
            <Button size="lg" disabled={!secilen.length} onClick={() => setAdim(2)}>
              {metin.genel.devam}
            </Button>
          </div>
        </div>
      )}

      {adim === 2 && (
        <div className="flex flex-col gap-2">
          {uygun.length === 0 ? (
            <p className="text-muted-foreground">{metin.akis.uygunBerberYok}</p>
          ) : (
            <>
              <Secenek
                secili={berberSecim === FARK_ETMEZ}
                onClick={() => {
                  setBerberSecim(FARK_ETMEZ);
                  setAn(null);
                  setAdim(3);
                }}
              >
                <span>
                  <span className="font-medium">{metin.akis.farkEtmez}</span>
                  <span className="block text-sm text-muted-foreground">{metin.akis.farkEtmezAciklama}</span>
                </span>
                <span className="shrink-0 text-sm font-medium">{fiyatMetni(aralik(uygun.map((b) => b.toplam)))}</span>
              </Secenek>
              {uygun.map((b) => (
                <Secenek
                  key={b.id}
                  secili={berberSecim === b.id}
                  onClick={() => {
                    setBerberSecim(b.id);
                    setAn(null);
                    setAdim(3);
                  }}
                >
                  <span className="font-medium">{b.name}</span>
                  <span className="shrink-0 font-medium">{fiyatEtiketi(b.toplam)}</span>
                </Secenek>
              ))}
            </>
          )}
        </div>
      )}

      {adim === 3 && secilen.length > 0 && (
        <>
          <SaatSecici
            hizmetIdleri={secilen}
            berberId={berberId}
            tz={salon.timezone}
            ufukGun={salon.booking_horizon_days}
            simdi={simdi}
            secili={an}
            onSec={setAn}
            yenile={saatYenile}
            onOnay={() => {
              setHata(null);
              setAdim(4);
            }}
          />
          {hata && <p className="text-destructive">{hata}</p>}
        </>
      )}

      {adim === 4 && secilen.length > 0 && an && (
        <form onSubmit={gonder} className="flex flex-col gap-4">
          <div className="rounded-xl bg-muted p-4 text-sm">
            <p className="mb-1 font-medium">{metin.akis.ozet}</p>
            <p>{metin.akis.hizmet}: {hizmetAdlari}</p>
            <p>{metin.akis.berber}: {berberAdi}</p>
            <p>
              {metin.akis.fiyat}: {fiyatOzet}
              {berberSecim === FARK_ETMEZ && <span className="text-muted-foreground"> · {metin.akis.fiyatNotu}</span>}
            </p>
            <p>{metin.akis.zaman}: {tamTarih(an, salon.timezone)}</p>
          </div>

          <p className="text-sm text-muted-foreground">
            {metin.akis.kisaAydinlatma}{" "}
            <Link href="/aydinlatma" target="_blank" className="underline">
              {metin.genel.aydinlatmaLink}
            </Link>
          </p>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="ad">{metin.akis.ad}</Label>
            <Input id="ad" autoComplete="name" required maxLength={100} value={ad} onChange={(e) => setAd(e.target.value)} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="telefon">{metin.akis.telefon}</Label>
            <Input
              id="telefon"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              required
              maxLength={20}
              placeholder={metin.akis.telefonIpucu}
              value={telefon}
              aria-invalid={telefon.length > 0 && !telefonGecerli}
              onChange={(e) => setTelefon(e.target.value)}
            />
            {telefon.length >= 10 && !telefonGecerli && (
              <p className="text-sm text-destructive">{metin.hata.INVALID_PHONE}</p>
            )}
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="eposta">{metin.akis.eposta}</Label>
            <Input
              id="eposta"
              type="email"
              autoComplete="email"
              required
              maxLength={254}
              value={eposta}
              onChange={(e) => setEposta(e.target.value)}
            />
            <p className="text-sm text-muted-foreground">{metin.akis.epostaIpucu}</p>
          </div>

          <div className="flex items-start gap-3">
            <Checkbox id="riza" checked={riza} onCheckedChange={(v) => setRiza(v === true)} className="mt-0.5" />
            <div className="text-sm leading-snug">
              <Label htmlFor="riza" className="inline font-normal">
                {metin.akis.rizaOnay}
              </Label>{" "}
              <Link href="/aydinlatma" target="_blank" className="underline">
                {metin.akis.aydinlatmaOkudum}
              </Link>
            </div>
          </div>

          <Turnstile key={turnstileAnahtar} siteKey={turnstileSiteKey} onJeton={setJeton} />

          {hata && (
            <p role="alert" className="text-destructive">
              {hata}
            </p>
          )}
          <Button type="submit" size="lg" disabled={!formTamam || bekliyor}>
            {bekliyor ? metin.akis.gonderiliyor : metin.akis.gonder}
          </Button>
          {!jeton && <p className="text-xs text-muted-foreground">{metin.akis.dogrulamaBekleniyor}</p>}
        </form>
      )}

      {adim > 1 && (
        <Button
          variant="ghost"
          className="self-start"
          onClick={() => {
            setHata(null);
            setAdim((a) => (a - 1) as Adim);
          }}
        >
          ← {metin.genel.geri}
        </Button>
      )}
    </div>
  );
}
