"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { randevuAl } from "@/app/actions";
import { metin, hataMetni } from "@/lib/metinler";
import { BerberAvatar } from "@/components/berber-avatar";
import { GuvenSatiri } from "@/components/guven-satiri";
import { BALONCUK_DK } from "@/lib/saatler";
import type { Berber, Hizmet, Kategori, Salon } from "@/lib/veri";
import { EN_COK_HIZMET, aralik, uygunBerberler, type Fiyat } from "@/lib/fiyat";
import { fiyatEtiketi, tamTarih, telefonuNormalle } from "@/lib/zaman";
import { cakismaHaritasi, type Cakisma } from "@/lib/cakisma";
import { gecerliSecim } from "@/lib/son-secim";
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
        "flex min-h-14 w-full items-center justify-between gap-3 rounded-xl border p-4 text-left transition-colors",
        secili
          ? "border-vurgu bg-vurgu-muted ring-1 ring-vurgu"
          : kilitli
            ? "cursor-not-allowed border-dashed bg-transparent text-muted-foreground"
            : "bg-card hover:border-foreground/30 hover:bg-muted",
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
  ilkBerber = null,
  ilkHizmetler = null,
}: {
  salon: Salon;
  kategoriler: Kategori[];
  hizmetler: Hizmet[];
  berberler: Berber[];
  fiyatlar: Fiyat[];
  cakismalar: Cakisma[];
  simdi: number;
  turnstileSiteKey: string;
  ilkBerber?: string | null; // bağlantıyla seçili gelen berber: akış hizmet adımından başlar
  ilkHizmetler?: string[] | null; // "tekrar al": berber + hizmetler geçerliyse akış saat adımından başlar
}) {
  const router = useRouter();
  // Geçerli bir berberle gelindiyse (hizmet veren, aktif) ilk adım atlanır.
  const baslangicBerber =
    ilkBerber && berberler.some((b) => b.id === ilkBerber) && fiyatlar.some((f) => f.barber_id === ilkBerber)
      ? ilkBerber
      : null;
  const tekrar =
    baslangicBerber && ilkHizmetler
      ? gecerliSecim(
          { berber: baslangicBerber, hizmetler: ilkHizmetler },
          { hizmetIdleri: hizmetler.map((h) => h.id), berberIdleri: berberler.map((b) => b.id), fiyatlar, cakismalar },
        )
      : null;
  const [adim, setAdim] = useState<Adim>(tekrar ? 3 : baslangicBerber ? 2 : 1);
  const [secilen, setSecilen] = useState<string[]>(tekrar?.hizmetler ?? []);
  const [berberSecim, setBerberSecim] = useState<string | null>(baslangicBerber); // id ya da FARK_ETMEZ
  const [an, setAn] = useState<string | null>(null);
  const [ad, setAd] = useState("");
  const [telefon, setTelefon] = useState("");
  const [riza, setRiza] = useState(false);
  const [jeton, setJeton] = useState<string | null>(null);
  const [turnstileAnahtar, setTurnstileAnahtar] = useState(0);
  const [saatYenile, setSaatYenile] = useState(0);
  const [hata, setHata] = useState<string | null>(null);
  const [bilgi, setBilgi] = useState<string | null>(null);
  const [denendi, setDenendi] = useState(false); // gönder'e basıldıktan sonra alan hataları görünür
  const [telefonDokunuldu, setTelefonDokunuldu] = useState(false);
  const [bekliyor, baslat] = useTransition();
  // Adım değişince odak yeni başlığa taşınır (ekran okuyucu yeni adımı duyurur).
  const baslik = useRef<HTMLHeadingElement>(null);
  const ilkAcilis = useRef(true);
  useEffect(() => {
    if (ilkAcilis.current) {
      ilkAcilis.current = false;
      return;
    }
    baslik.current?.focus();
  }, [adim]);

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
    setBilgi(id !== berberSecim && secilen.length ? metin.akis.secimSifirlandi : null);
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
  // Yazarken değil, alandan çıkınca ya da gönder'e basınca uyar.
  const telefonHatali = (denendi || (telefonDokunuldu && telefon.length > 0)) && !telefonGecerli;
  const adGecerli = ad.trim().length >= 2;
  const formTamam = adGecerli && telefonGecerli && riza && !!jeton;

  function gonder(e: { preventDefault(): void }) {
    e.preventDefault();
    setDenendi(true);
    if (!secilen.length || !an) return;
    if (!formTamam) {
      // İlk eksik alana odaklan; neyin eksik olduğu alanın altında yazar.
      const ilk = !adGecerli ? "ad" : !telefonGecerli ? "telefon" : !riza ? "riza" : null;
      if (ilk) document.getElementById(ilk)?.focus();
      return;
    }
    setHata(null);
    baslat(async () => {
      const s = await randevuAl({
        hizmetIdleri: secilen,
        berberId,
        baslangic: an,
        ad,
        telefon,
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
      <div className="flex flex-col gap-2">
        <ol className="flex gap-1" aria-label={metin.akis.adimlar}>
          {adimlar.map((a, i) => (
            <li
              key={a}
              aria-current={adim === i + 1 ? "step" : undefined}
              className={cn(
                "h-1.5 flex-1 rounded-full transition-colors",
                i + 1 === adim ? "bg-vurgu" : i + 1 < adim ? "bg-primary" : "bg-border",
              )}
            >
              <span className="sr-only">{a}</span>
            </li>
          ))}
        </ol>
        <div className="flex min-h-11 items-center justify-between gap-3">
          <h2 ref={baslik} tabIndex={-1} className="outline-none">
            {adimlar[adim - 1]}
          </h2>
          <span className="shrink-0 text-sm text-muted-foreground tabular-nums">
            {metin.akis.adimSayac(adim, adimlar.length)}
          </span>
        </div>
        {adim > 1 && (
          <Button
            variant="ghost"
            size="sm"
            className="-ml-3 self-start text-muted-foreground"
            onClick={() => {
              setHata(null);
              setBilgi(null);
              setAdim((a) => (a - 1) as Adim);
            }}
          >
            ← {metin.genel.geri}
          </Button>
        )}
      </div>

      {adim === 2 && (
        <div className="flex flex-col gap-5">
          {bilgi && (
            <p role="status" className="rounded-lg bg-vurgu-muted px-3 py-2 text-sm">
              {bilgi}
            </p>
          )}
          {kategoriler.map((k) => {
            const liste = hizmetler.filter((h) => h.category_id === k.id && hizmetFiyati(h.id));
            if (!liste.length) return null;
            return (
              <section key={k.id} className="flex flex-col gap-2">
                <h3 className="text-sm text-muted-foreground">{k.name}</h3>
                {liste.map((h) => {
                  const secili = secilen.includes(h.id);
                  const engel = secili ? undefined : kilitleyen(h.id);
                  return (
                    <Secenek key={h.id} secili={secili} kilitli={!!engel} onClick={() => sec(h.id)}>
                      <span className="flex items-center gap-3">
                        <span
                          aria-hidden
                          className={cn(
                            "flex size-5 shrink-0 items-center justify-center rounded border border-input text-xs",
                            secili && "border-vurgu bg-vurgu text-vurgu-foreground",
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
                      <span className="shrink-0 font-semibold tabular-nums">{hizmetFiyati(h.id)}</span>
                    </Secenek>
                  );
                })}
              </section>
            );
          })}
          <div className="sticky bottom-0 -mx-6 flex flex-col gap-2 border-t bg-background/95 px-6 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] shadow-[0_-4px_12px_-6px_rgb(0_0_0/0.12)] backdrop-blur">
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
                        className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-vurgu/50 bg-vurgu-muted py-1 pl-3 pr-2.5 text-sm hover:border-vurgu"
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
          {hata && (
            <p role="alert" className="text-destructive">
              {hata}
            </p>
          )}
        </>
      )}

      {adim === 4 && secilen.length > 0 && an && (
        <form onSubmit={gonder} noValidate className="flex flex-col gap-4">
          {/* Özet: müşterinin göndermeden önce kontrol ettiği her şey tek kartta. */}
          <section aria-label={metin.akis.ozet} className="rounded-xl border bg-card p-4">
            <p className="text-lg font-semibold">{tamTarih(an, salon.timezone)}</p>
            <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
              <dt className="text-muted-foreground">{metin.akis.hizmet}</dt>
              <dd>{hizmetAdlari}</dd>
              <dt className="text-muted-foreground">{metin.akis.berber}</dt>
              <dd>{berberAdi}</dd>
              <dt className="text-muted-foreground">{metin.akis.sureEtiketi}</dt>
              <dd>{metin.akis.sure(BALONCUK_DK)}</dd>
              <dt className="text-muted-foreground">{metin.akis.fiyat}</dt>
              <dd>
                <span className="font-semibold">{fiyatOzet}</span>
                {berberSecim === FARK_ETMEZ && (
                  <span className="block text-muted-foreground">{metin.akis.fiyatNotu}</span>
                )}
              </dd>
            </dl>
          </section>

          <p className="text-sm text-muted-foreground">
            {metin.akis.kisaAydinlatma}{" "}
            <Link href="/aydinlatma" target="_blank" className="underline">
              {metin.genel.aydinlatmaLink}
            </Link>
          </p>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="ad">{metin.akis.ad}</Label>
            <Input
              id="ad"
              autoComplete="name"
              required
              maxLength={100}
              value={ad}
              aria-invalid={denendi && !adGecerli}
              aria-describedby={denendi && !adGecerli ? "ad-hata" : undefined}
              onChange={(e) => setAd(e.target.value)}
            />
            {denendi && !adGecerli && (
              <p id="ad-hata" className="text-sm text-destructive">
                {metin.akis.adHata}
              </p>
            )}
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
              aria-invalid={telefonHatali}
              aria-describedby={telefonHatali ? "telefon-hata" : undefined}
              onBlur={() => setTelefonDokunuldu(true)}
              onChange={(e) => setTelefon(e.target.value)}
            />
            {telefonHatali && (
              <p id="telefon-hata" className="text-sm text-destructive">
                {metin.akis.telefonHata}
              </p>
            )}
          </div>

          <div className="flex items-start gap-3">
            <Checkbox
              id="riza"
              checked={riza}
              onCheckedChange={(v) => setRiza(v === true)}
              aria-invalid={denendi && !riza}
              aria-describedby={denendi && !riza ? "riza-hata" : undefined}
              className="mt-0.5"
            />
            <div className="text-sm leading-snug">
              <Label htmlFor="riza" className="inline font-normal">
                {metin.akis.rizaOnay}
              </Label>{" "}
              <Link href="/aydinlatma" target="_blank" className="underline">
                {metin.akis.aydinlatmaOkudum}
              </Link>
              {denendi && !riza && (
                <p id="riza-hata" className="mt-1 text-destructive">
                  {metin.hata.CONSENT_REQUIRED}
                </p>
              )}
            </div>
          </div>

          <Turnstile key={turnstileAnahtar} siteKey={turnstileSiteKey} onJeton={setJeton} />

          {hata && (
            <p role="alert" className="text-destructive">
              {hata}
            </p>
          )}
          {/* Düğme hep basılabilir: eksik varsa basınca neyin eksik olduğu alanın altında yazar. */}
          <Button type="submit" size="lg" bekliyor={bekliyor}>
            {bekliyor ? metin.akis.gonderiliyor : metin.akis.gonder}
          </Button>
          {!jeton && (
            <p className={cn("text-sm", denendi ? "text-destructive" : "text-muted-foreground")}>
              {denendi ? metin.akis.dogrulamaGerekli : metin.akis.dogrulamaBekleniyor}
            </p>
          )}
        </form>
      )}

    </div>
  );
}
