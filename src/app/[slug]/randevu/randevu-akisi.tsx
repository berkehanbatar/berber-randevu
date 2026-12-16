"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  addTransitionType,
  startTransition,
  useEffect,
  useRef,
  useState,
  useTransition,
  ViewTransition,
  type CSSProperties,
} from "react";
import { randevuAl } from "@/app/actions";
import { metin, hataMetni } from "@/lib/metinler";
import { GuvenSatiri } from "@/components/guven-satiri";
import { BALONCUK_DK } from "@/lib/saatler";
import type { Berber, Hizmet, Kategori, Salon } from "@/lib/veri";
import { EN_COK_HIZMET, aralik, uygunBerberler, type Fiyat } from "@/lib/fiyat";
import { fiyatEtiketi, saatEtiketi, telefonuNormalle } from "@/lib/zaman";
import { cakismaHaritasi, type Cakisma } from "@/lib/cakisma";
import { gecerliSecim } from "@/lib/son-secim";
import { randevuKaydet } from "@/lib/randevularim";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { SaatSecici } from "@/components/saat-secici";
import { Turnstile } from "@/components/turnstile";
import { MarkaDugme } from "@/components/marka/marka-dugme";
import { BerberDiregi } from "@/components/marka/berber-diregi";
import { HalkaliAvatar } from "@/components/marka/berber-karti";
import { Bilet } from "@/components/marka/bilet";
import "@/components/marka/akis.css";

type Adim = 1 | 2 | 3 | 4;
const FARK_ETMEZ = "fark-etmez";
// Adım içeriğinin VT sınıfı: yalnız yön türü taşıyan geçişlerde kayar (marka-hareket.css).
type Yon = "adim-ileri" | "adim-geri";
const YON = { "adim-ileri": "adim-ileri", "adim-geri": "adim-geri", default: "none" };

function Secenek({
  secili,
  kilitli = false,
  tur = "satir",
  onClick,
  children,
}: {
  secili: boolean;
  kilitli?: boolean;
  tur?: "satir" | "liste";
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      data-secenek
      data-kilitli={kilitli ? "1" : undefined}
      aria-pressed={secili}
      disabled={kilitli}
      onClick={onClick}
      className={cn("mk-secenek", tur === "liste" ? "mk-secenek--liste" : "mk-secenek--satir")}
    >
      {children}
    </button>
  );
}

// Biletteki gün/tarih/saat metinleri salon saat diliminde.
function biletTarihi(iso: string, tz: string) {
  const f = (o: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat("tr-TR", { timeZone: tz, ...o }).format(new Date(iso));
  return { gun: f({ weekday: "long" }), tarih: f({ day: "numeric", month: "long" }), saat: saatEtiketi(iso, tz) };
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
  acikGunler,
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
  acikGunler?: number[]; // salonun açık olduğu haftanın günleri (gün şeridinde kapalılar işaretlenir)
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
  const ilkAdim: Adim = tekrar ? 3 : baslangicBerber ? 2 : 1;
  const [adim, setAdim] = useState<Adim>(ilkAdim);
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
  // Gönderim hatası ekran dışında kalmasın (telefonda "kart geldi sonra kayboldu" sanılıyordu).
  useEffect(() => {
    if (!hata) return;
    const k = requestAnimationFrame(() =>
      document.querySelector(".mk-hata-kutu")?.scrollIntoView({ block: "nearest", behavior: "smooth" }),
    );
    return () => cancelAnimationFrame(k);
  }, [hata, adim]);
  // Adım değişimi yön türüyle bir transition içinde (VT kayması). Başlık ekranın üstünde kaldıysa
  // önce anında oraya kaydırılır; kayma VT görüntüsünü bozmasın.
  const adimDegis = (yeni: Adim | ((a: Adim) => Adim), yon: Yon, once?: () => void) => {
    const ust = baslik.current?.getBoundingClientRect().top ?? 0;
    if (ust < 0) window.scrollTo({ top: window.scrollY + ust - 16, behavior: "instant" });
    startTransition(() => {
      addTransitionType(yon);
      once?.();
      setAdim(yeni);
    });
  };
  // Telefonun geri tuşu akıştan çıkarmasın: her ileri adım aynı adrese bir geçmiş kaydı ekler
  // (history.state.akisAdim); geri tuşu bir önceki adımı açar. gecmis = bu akışın eklediği kayıt.
  const gecmis = useRef(0);
  // Kodun kendi history.back() çağrısı (SLOT_TAKEN) hatayı silmesin; yalnız kullanıcının geri tuşu siler.
  const hataKoru = useRef(false);
  const adimaGit = (yeni: Adim, yon: Yon, once?: () => void) => {
    adimDegis(yeni, yon, once);
    if (yon === "adim-ileri") {
      gecmis.current += 1;
      window.history.pushState({ akisAdim: yeni, akisDerinlik: gecmis.current }, "");
    }
  };
  const geriAdim = () => {
    if (gecmis.current > 0) return window.history.back(); // popstate aşağıda adımı açar
    adimDegis((a) => (a - 1) as Adim, "adim-geri", () => {
      setHata(null);
      setBilgi(null);
    });
  };
  useEffect(() => {
    const dondu = (e: PopStateEvent) => {
      gecmis.current = Number(e.state?.akisDerinlik) || 0;
      const koru = hataKoru.current;
      hataKoru.current = false;
      // İleri tuşunda seçimi eksik bir adıma atlanmaz
      const enCok: Adim = !berberSecim ? 1 : !secilen.length ? 2 : !an ? 3 : 4;
      const hedef = Math.min(Number(e.state?.akisAdim) || ilkAdim, enCok) as Adim;
      if (hedef === adim) return;
      adimDegis(hedef, hedef < adim ? "adim-geri" : "adim-ileri", () => {
        if (koru) return;
        setHata(null);
        setBilgi(null);
      });
    };
    window.addEventListener("popstate", dondu);
    return () => window.removeEventListener("popstate", dondu);
  });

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
  const berberSec = (id: string) =>
    adimaGit(2, "adim-ileri", () => {
      setBilgi(id !== berberSecim && secilen.length ? metin.akis.secimSifirlandi : null);
      if (id !== berberSecim) setSecilen([]);
      setBerberSecim(id);
      setAn(null);
    });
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
      let s: Awaited<ReturnType<typeof randevuAl>>;
      try {
        s = await randevuAl({
          hizmetIdleri: secilen,
          berberId,
          baslangic: an,
          ad,
          telefon,
          riza,
          turnstile: jeton!,
        });
      } catch {
        // Ağ koptu ya da sürüm değişti: form korunur, randevunun durumu bilinmez.
        s = { ok: false, hata: "BAGLANTI" };
      }
      if (s.ok) {
        // Bağlantı önce bu cihaza yazılır: yönlendirme yarıda kalsa da "Randevun" kutusunda görünür.
        randevuKaydet({ jeton: s.jeton, salon: salon.name, salonSlug: salon.slug, baslangic: an, tz: salon.timezone });
        // replace: geri tuşu dolu forma dönüp ikinci randevu aldırmasın.
        router.replace(`/randevu/${s.jeton}?yeni=1`);
        return;
      }
      setHata(s.hata === "SLOT_TAKEN" ? metin.akis.saatDoldu : hataMetni(s.hata));
      // Jeton tek kullanımlık: widget'ı yenile
      setJeton(null);
      setTurnstileAnahtar((k) => k + 1);
      if (s.hata === "SLOT_TAKEN") {
        startTransition(() => {
          addTransitionType("adim-geri");
          setAn(null);
          setSaatYenile((k) => k + 1);
          setAdim(3);
        });
        if (gecmis.current > 0) {
          hataKoru.current = true;
          window.history.back(); // geçmiş de saat adımına döner
        }
      }
    });
  }

  const adimlar = [metin.akis.adimBerber, metin.akis.adimHizmet, metin.akis.adimSaat, metin.akis.adimBilgi];
  const secimHizmetleri = hizmetler.filter((h) => secilen.includes(h.id));

  return (
    <div className="flex flex-col gap-5">
      <div className="mk-akis-ust">
        {/* İlerleme direği: dolu kısım --ilerleme ile kırpılır; gerçek semantik aşağıdaki ol'dadır. */}
        <div
          data-akis-ilerleme
          aria-hidden="true"
          style={{ "--ilerleme": adim / adimlar.length } as CSSProperties}
          className="mk-ilerleme"
        >
          <div className="mk-ilerleme-taban">
            <BerberDiregi boyut="yatay" isik={false} className="mk-ilerleme-direk" />
          </div>
          <div className="mk-ilerleme-dolu">
            <BerberDiregi boyut="yatay" isik={false} className="mk-ilerleme-direk" />
          </div>
        </div>
        <ol className="sr-only" aria-label={metin.akis.adimlar}>
          {adimlar.map((a, i) => (
            <li key={a} aria-current={adim === i + 1 ? "step" : undefined}>
              {a}
            </li>
          ))}
        </ol>
        <div className="mk-akis-satir">
          {adim > 1 ? (
            <button
              type="button"
              className="mk-geri"
              onClick={geriAdim}
            >
              ← {metin.genel.geri}
            </button>
          ) : (
            <span />
          )}
          <span className="mk-adim-sayac">{metin.akis.adimSayac(adim, adimlar.length)}</span>
        </div>
        <h2 ref={baslik} tabIndex={-1} className="mk-baslik mk-adim-baslik">
          {adimlar[adim - 1]} <span className="mk-serif">{metin.akis.adimSerif[adim - 1]}</span>
        </h2>

        {/* Seçim şeridi ("bilet taslağı"): seçtikçe birikir. Yalnız gösterim. */}
        {adim > 1 && adim < 4 && berberAdi && (
          <ul data-secim-serit aria-label={metin.akis.ozet} className="mk-secim-serit">
            <li data-secim-oge className="mk-secim-cip">
              {secilenBerber ? (
                <HalkaliAvatar ad={secilenBerber.name} yol={secilenBerber.photo_path} boyut={28} id={secilenBerber.id} />
              ) : null}
              {berberAdi}
            </li>
            {adim === 3 &&
              secimHizmetleri.map((h) => (
                <li key={h.id} data-secim-oge className="mk-secim-cip">
                  {h.name}
                </li>
              ))}
          </ul>
        )}
      </div>

      <ViewTransition key={adim} enter={YON} exit={YON} default="none">
        <div data-adim-icerik={adim} className="mk-adim">
          {adim === 2 && (
            <div className="flex flex-col gap-5">
              {bilgi && (
                <p role="status" className="mk-bilgi">
                  {bilgi}
                </p>
              )}
              {kategoriler.map((k) => {
                const liste = hizmetler.filter((h) => h.category_id === k.id && hizmetFiyati(h.id));
                if (!liste.length) return null;
                return (
                  <section key={k.id} className="mk-liste-grup">
                    <h3 className="mk-liste-baslik mk-serif">{k.name}</h3>
                    <div className="mk-liste">
                      {liste.map((h) => {
                        const secili = secilen.includes(h.id);
                        const engel = secili ? undefined : kilitleyen(h.id);
                        return (
                          <Secenek key={h.id} tur="liste" secili={secili} kilitli={!!engel} onClick={() => sec(h.id)}>
                            <span aria-hidden data-onay-isaret className="mk-onay-kutu">
                              <svg viewBox="0 0 16 16" focusable="false">
                                <path d="M3.5 8.5l3 3 6-7" pathLength={1} />
                              </svg>
                            </span>
                            <span className="mk-liste-ad">
                              {h.name}
                              {engel && <span className="mk-liste-engel">{metin.akis.birlikteOlmaz(engel)}</span>}
                            </span>
                            <span aria-hidden="true" className="mk-liste-nokta" />
                            <span className="mk-liste-fiyat">{hizmetFiyati(h.id)}</span>
                          </Secenek>
                        );
                      })}
                    </div>
                  </section>
                );
              })}
              <div data-alt-cubuk className="mk-alt-cubuk">
                {secilen.length > 0 && (
                  <ul className="mk-cip-kucuk-sira" aria-label={metin.akis.ozet}>
                    {secimHizmetleri.map((h) => (
                      <li key={h.id}>
                        <button
                          type="button"
                          onClick={() => sec(h.id)}
                          aria-label={metin.akis.kaldir(h.name)}
                          className="mk-cip-kucuk"
                        >
                          {h.name}
                          <span aria-hidden>✕</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                <div className="mk-alt-satir">
                  <span className="mk-alt-metin">
                    {secilen.length > 0 && fiyatOzet && (
                      <span className="mk-alt-toplam">
                        <span className="mk-alt-etiket">
                          {metin.akis.toplam} · {metin.akis.sure(BALONCUK_DK)}:
                        </span>{" "}
                        <span className="sr-only">{fiyatOzet}</span>
                        <span aria-hidden="true" className="mk-alt-fiyat">
                          {Array.from(fiyatOzet).map((ch, i) => (
                            <span key={`${i}${ch}`} data-toplam-hane>
                              {ch}
                            </span>
                          ))}
                        </span>
                      </span>
                    )}
                    {secilen.length > 0 && !fiyatOzet ? (
                      <span className="mk-hata">{metin.akis.uygunBerberYok}</span>
                    ) : (
                      (!secilen.length || secilen.length >= EN_COK_HIZMET) && (
                        <span>{secilen.length ? metin.akis.enCokHizmet : metin.akis.hizmetSecIpucu}</span>
                      )
                    )}
                  </span>
                  <MarkaDugme
                    className="mk-devam"
                    disabled={!secilen.length || !fiyatOzet}
                    onClick={() => adimaGit(3, "adim-ileri")}
                  >
                    {metin.genel.devam}
                  </MarkaDugme>
                </div>
              </div>
            </div>
          )}

          {adim === 1 && (
            <div className="flex flex-col gap-2.5">
              {/* Tek kuaför varsa "Fark etmez" anlamsız: yalnız o kuaför seçenek olarak kalır. */}
              {hizmetVerenler.length > 1 && (
                <Secenek secili={berberSecim === FARK_ETMEZ} onClick={() => berberSec(FARK_ETMEZ)}>
                  <BerberDiregi boyut="mini" isik={false} className="mk-farketmez-direk" />
                  <span className="mk-secenek-metin">
                    <span className="mk-secenek-ad">{metin.akis.farkEtmez}</span>
                    <span className="mk-secenek-alt">{metin.akis.farkEtmezAciklama}</span>
                  </span>
                </Secenek>
              )}
              {hizmetVerenler.map((b) => (
                <Secenek key={b.id} secili={berberSecim === b.id} onClick={() => berberSec(b.id)}>
                  <HalkaliAvatar ad={b.name} yol={b.photo_path} boyut={56} id={b.id} />
                  <span className="mk-secenek-metin">
                    <span className="mk-secenek-ad">{b.name}</span>
                    {b.title && <span className="mk-secenek-alt mk-serif">{b.title}</span>}
                  </span>
                </Secenek>
              ))}
              <GuvenSatiri className="mt-2" />
            </div>
          )}

          {adim === 3 && secilen.length > 0 && (
            <>
              {/* Saat doldu (SLOT_TAKEN) dönüşünde hata ızgaranın üstünde: altta kalınca telefonda görünmüyordu. */}
              {hata && (
                <p role="alert" className="mk-hata mk-hata-kutu">
                  {hata}
                </p>
              )}
              <SaatSecici
                hizmetIdleri={secilen}
                berberId={berberId}
                tz={salon.timezone}
                ufukGun={salon.booking_horizon_days}
                simdi={simdi}
                secili={an}
                onSec={setAn}
                yenile={saatYenile}
                acikGunler={acikGunler}
                onOnay={() => adimaGit(4, "adim-ileri", () => setHata(null))}
              />
            </>
          )}

          {adim === 4 && secilen.length > 0 && an && (
            <form onSubmit={gonder} noValidate className="mk-form">
              {/* Taslak bilet: göndermeden önce her şey burada; onaydan sonra aynı bilet onaylı olur. */}
              {(() => {
                const t = biletTarihi(an, salon.timezone);
                // `bilet` VT adı: gönderince randevu sayfasının iskeletine, oradan gerçek bilete morf eder.
                return (
                  <ViewTransition name="bilet" share="bilet-morf" default="none">
                    <Bilet
                      durum="taslak"
                      salonAdi={salon.name}
                      gun={t.gun}
                      tarih={t.tarih}
                      saat={t.saat}
                      berber={berberAdi ?? ""}
                      hizmet={hizmetAdlari}
                      sure={metin.akis.sure(BALONCUK_DK)}
                      fiyat={fiyatOzet || null}
                      fiyatNotu={berberSecim === FARK_ETMEZ ? metin.akis.fiyatNotu : null}
                    />
                  </ViewTransition>
                );
              })()}

              <p className="mk-aydinlatma-kisa">
                {metin.akis.kisaAydinlatma}{" "}
                <Link href="/aydinlatma" target="_blank" className="underline">
                  {metin.genel.aydinlatmaLink}
                </Link>
              </p>

              <div className="mk-alan-grup">
                <Label htmlFor="ad" className="mk-etiket">
                  {metin.akis.ad}
                </Label>
                <Input
                  id="ad"
                  autoComplete="name"
                  required
                  maxLength={100}
                  value={ad}
                  className="mk-alan"
                  aria-invalid={denendi && !adGecerli}
                  aria-describedby={denendi && !adGecerli ? "ad-hata" : undefined}
                  onChange={(e) => setAd(e.target.value)}
                />
                {denendi && !adGecerli && (
                  <p id="ad-hata" className="mk-alan-hata">
                    {metin.akis.adHata}
                  </p>
                )}
              </div>
              <div className="mk-alan-grup">
                <Label htmlFor="telefon" className="mk-etiket">
                  {metin.akis.telefon}
                </Label>
                <Input
                  id="telefon"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  required
                  maxLength={20}
                  placeholder={metin.akis.telefonIpucu}
                  value={telefon}
                  className="mk-alan"
                  aria-invalid={telefonHatali}
                  aria-describedby={telefonHatali ? "telefon-hata" : undefined}
                  onBlur={() => setTelefonDokunuldu(true)}
                  onChange={(e) => setTelefon(e.target.value)}
                />
                {telefonHatali && (
                  <p id="telefon-hata" className="mk-alan-hata">
                    {metin.akis.telefonHata}
                  </p>
                )}
              </div>

              <div className="mk-riza">
                <Checkbox
                  id="riza"
                  checked={riza}
                  onCheckedChange={(v) => setRiza(v === true)}
                  aria-invalid={denendi && !riza}
                  aria-describedby={denendi && !riza ? "riza-hata" : undefined}
                  className="mk-kutu"
                />
                <div className="mk-riza-metin">
                  <Label htmlFor="riza" className="inline font-normal">
                    {metin.akis.rizaOnay}
                  </Label>{" "}
                  <Link href="/aydinlatma" target="_blank" className="underline">
                    {metin.akis.aydinlatmaOkudum}
                  </Link>
                  {denendi && !riza && (
                    <p id="riza-hata" className="mk-alan-hata">
                      {metin.hata.CONSENT_REQUIRED}
                    </p>
                  )}
                </div>
              </div>

              <Turnstile key={turnstileAnahtar} siteKey={turnstileSiteKey} onJeton={setJeton} action="randevu" />

              {hata && (
                <p role="alert" className="mk-hata mk-hata-kutu">
                  {hata}
                </p>
              )}
              {/* Düğme hep basılabilir: eksik varsa basınca neyin eksik olduğu alanın altında yazar. */}
              <MarkaDugme type="submit" bekliyor={bekliyor}>
                {bekliyor ? metin.akis.gonderiliyor : metin.akis.gonder}
              </MarkaDugme>
              {!jeton && (
                <p className={cn("mk-kucuk", denendi ? "mk-hata" : "mk-soluk")}>
                  {denendi ? metin.akis.dogrulamaGerekli : metin.akis.dogrulamaBekleniyor}
                </p>
              )}
            </form>
          )}
        </div>
      </ViewTransition>
    </div>
  );
}
