"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { randevuAl } from "@/app/actions";
import { metin, hataMetni } from "@/lib/metinler";
import { BerberAvatar } from "@/components/berber-avatar";
import { GuvenSatiri } from "@/components/guven-satiri";
import { BALONCUK_DK } from "@/lib/saatler";
import type { Berber, Hizmet, Kategori, Salon } from "@/lib/veri";
import { EN_COK_HIZMET, aralik, uygunBerberler, type Fiyat } from "@/lib/fiyat";
import { fiyatEtiketi, tamTarih, telefonuNormalle } from "@/lib/zaman";
import { cakismaHaritasi, type Cakisma } from "@/lib/cakisma";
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
  kilitli = false,
  onClick,
  children,
}: {
  secili: boolean;
  kilitli?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={secili}
      disabled={kilitli}
      onClick={onClick}
      className={cn(
        "flex w-full items-center justify-between gap-3 rounded-xl border p-4 text-left transition-colors",
        secili ? "border-primary ring-2 ring-primary/30" : kilitli ? "cursor-not-allowed opacity-50" : "hover:bg-muted",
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
  cakismalar,
  simdi,
  turnstileSiteKey,
}: {
  salon: Salon;
  kategoriler: Kategori[];
  hizmetler: Hizmet[];
  berberler: Berber[];
  fiyatlar: Fiyat[];
  cakismalar: Cakisma[];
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
  // Berber seçiliyse yalnız onun fiyatları; "fark etmez" ise tüm berberlerin aralığı.
  // Boş dönerse hizmet listede gösterilmez (berber o hizmeti yapmıyor).
  const hizmetFiyati = (id: string) =>
    fiyatMetni(
      aralik(
        fiyatlar
          .filter((f) => f.service_id === id && (berberSecim === FARK_ETMEZ || f.barber_id === berberSecim))
          .map((f) => f.price),
      ),
    );
  // En az bir hizmete fiyat girmiş berberler
  const hizmetVerenler = berberler.filter((b) => fiyatlar.some((f) => f.barber_id === b.id));
  const berberSec = (id: string) => {
    if (id !== berberSecim) setSecilen([]);
    setBerberSecim(id);
    setAn(null);
    setAdim(2);
  };
  // Seçili bir hizmetle çakışan hizmet kilitlenir; neden kilitli olduğu adıyla gösterilir.
  const harita = cakismaHaritasi(cakismalar);
  const kilitleyen = (id: string) => {
    const k = secilen.find((s) => harita.get(id)?.has(s));
    return k ? hizmetler.find((h) => h.id === k)?.name : undefined;
  };
  const sec = (id: string) => {
    if (!secilen.includes(id) && kilitleyen(id)) return;
    setSecilen((s) => (s.includes(id) ? s.filter((x) => x !== id) : s.length >= EN_COK_HIZMET ? s : [...s, id]));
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

  const adimlar = [metin.akis.adimBerber, metin.akis.adimHizmet, metin.akis.adimSaat, metin.akis.adimBilgi];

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

      {adim === 2 && (
        <div className="flex flex-col gap-5">
          {kategoriler.map((k) => {
            const liste = hizmetler.filter((h) => h.category_id === k.id && hizmetFiyati(h.id));
            if (!liste.length) return null;
            return (
              <section key={k.id} className="flex flex-col gap-2">
                <h3 className="text-sm font-medium text-muted-foreground">{k.name}</h3>
                {liste.map((h) => {
                  const secili = secilen.includes(h.id);
                  const engel = secili ? undefined : kilitleyen(h.id);
                  return (
                    <Secenek key={h.id} secili={secili} kilitli={!!engel} onClick={() => sec(h.id)}>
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
                        <span>
                          <span className="font-medium">{h.name}</span>
                          {engel && (
                            <span className="block text-xs text-muted-foreground">{metin.akis.birlikteOlmaz(engel)}</span>
                          )}
                        </span>
                      </span>
                      <span className="shrink-0 text-sm font-medium">{hizmetFiyati(h.id)}</span>
                    </Secenek>
                  );
                })}
              </section>
            );
          })}
          <div className="sticky bottom-0 -mx-1 flex flex-col gap-2 border-t bg-background px-1 py-3">
            {secilen.length > 0 && (
              <ul className="flex flex-wrap gap-1.5" aria-label={metin.akis.ozet}>
                {hizmetler
                  .filter((h) => secilen.includes(h.id))
                  .map((h) => (
                    <li key={h.id}>
                      <button
                        type="button"
                        onClick={() => sec(h.id)}
                        aria-label={metin.akis.kaldir(h.name)}
                        className="inline-flex items-center gap-1 rounded-full border bg-muted/60 py-1 pl-3 pr-2 text-sm hover:bg-muted"
                      >
                        {h.name}
                        <span aria-hidden className="text-muted-foreground">
                          ✕
                        </span>
                      </button>
                    </li>
                  ))}
              </ul>
            )}
            <div className="flex items-center justify-between gap-3">
              <span className="flex flex-col text-sm text-muted-foreground">
                {secilen.length > 0 && fiyatOzet && (
                  <span className="text-base font-semibold text-foreground">
                    {metin.akis.toplam} · {metin.akis.sure(BALONCUK_DK)}: {fiyatOzet}
                  </span>
                )}
                {secilen.length > 0 && !fiyatOzet ? (
                  <span className="text-destructive">{metin.akis.uygunBerberYok}</span>
                ) : (
                  (!secilen.length || secilen.length >= EN_COK_HIZMET) && (
                    <span>{secilen.length ? metin.akis.enCokHizmet : metin.akis.hizmetSecIpucu}</span>
                  )
                )}
              </span>
              <Button size="lg" disabled={!secilen.length || !fiyatOzet} onClick={() => setAdim(3)}>
                {metin.genel.devam}
              </Button>
            </div>
          </div>
        </div>
      )}

      {adim === 1 && (
        <div className="flex flex-col gap-2">
          <Secenek secili={berberSecim === FARK_ETMEZ} onClick={() => berberSec(FARK_ETMEZ)}>
            <span>
              <span className="font-medium">{metin.akis.farkEtmez}</span>
              <span className="block text-sm text-muted-foreground">{metin.akis.farkEtmezAciklama}</span>
            </span>
          </Secenek>
          {hizmetVerenler.map((b) => (
            <Secenek key={b.id} secili={berberSecim === b.id} onClick={() => berberSec(b.id)}>
              <span className="flex items-center gap-3">
                <BerberAvatar ad={b.name} yol={b.photo_path} boyut={44} />
                <span>
                  <span className="font-medium">{b.name}</span>
                  {b.title && <span className="block text-sm text-muted-foreground">{b.title}</span>}
                </span>
              </span>
            </Secenek>
          ))}
          <GuvenSatiri className="mt-2" />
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
