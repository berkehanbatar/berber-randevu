"use client";

import { useRef, useState, type ReactNode } from "react";
import { metin } from "@/lib/metinler";

// iPhone'da panel bildirimi için "Ana Ekrana Ekle" adımları, kaydırmalı (yatay scroll-snap).
// Site ana ekrana kendini ekleyemez ve iPhone bildirim iznini yalnız ana ekrandaki uygulamada sorar
// (Apple kuralı); bu yüzden adımları kuaför kendisi yapar. Adımlar tarayıcıya göre değişir.
export type IosTarayici = "safari" | "chrome" | "diger" | "uygulamaIci";

export function iosTarayici(ua: string): IosTarayici {
  // Uygulama içi tarayıcılar (Instagram, Facebook, WhatsApp, Google uygulaması...) ana ekrana ekleyemez.
  if (/Instagram|FBAN|FBAV|FB_IAB|WhatsApp|Line\/|Twitter|TikTok|musical_ly|Snapchat|GSA\//.test(ua)) return "uygulamaIci";
  if (/CriOS/.test(ua)) return "chrome";
  if (/FxiOS|EdgiOS|OPiOS|YaBrowser|DuckDuckGo/.test(ua)) return "diger";
  return "safari";
}

type CizimTuru = "uygulamaIci" | "paylasAlt" | "paylasUst" | "menuUst" | "ekleSec" | "ekleOnay" | "simgedenAc";
type Adim = { cizim: CizimTuru; baslik: string; metin: string };

function adimlar(t: IosTarayici): Adim[] {
  const a = metin.panel.bildirim.anaEkran;
  const ortak: Adim[] = [
    { cizim: "ekleSec", ...a.ekleSec },
    { cizim: "ekleOnay", ...a.ekleOnay },
    { cizim: "simgedenAc", ...a.simgedenAc },
  ];
  const safari: Adim = { cizim: "paylasAlt", ...a.paylasSafari };
  if (t === "uygulamaIci") return [{ cizim: "uygulamaIci", ...a.uygulamaIci }, safari, ...ortak];
  if (t === "chrome") return [{ cizim: "paylasUst", ...a.paylasChrome }, ...ortak];
  if (t === "diger") return [{ cizim: "menuUst", ...a.paylasDiger }, ...ortak];
  return [safari, ...ortak];
}

export function AnaEkranAdimlari() {
  const a = metin.panel.bildirim.anaEkran;
  // Bileşen yalnız istemcide, cihaz algılandıktan sonra çizilir (üst bileşen "yukleniyor"da null döner).
  const [liste] = useState(() => adimlar(typeof navigator === "undefined" ? "safari" : iosTarayici(navigator.userAgent)));
  const [aktif, setAktif] = useState(0);
  const serit = useRef<HTMLDivElement>(null);

  function git(i: number) {
    const el = serit.current;
    if (!el) return;
    const sakin = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollTo({ left: i * el.clientWidth, behavior: sakin ? "auto" : "smooth" });
  }

  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm">{a.giris}</p>
      <div
        ref={serit}
        role="region"
        aria-label={a.bolge}
        tabIndex={0}
        onScroll={(e) => {
          const el = e.currentTarget;
          setAktif(Math.min(liste.length - 1, Math.round(el.scrollLeft / el.clientWidth)));
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") { e.preventDefault(); git(Math.min(aktif + 1, liste.length - 1)); }
          if (e.key === "ArrowLeft") { e.preventDefault(); git(Math.max(aktif - 1, 0)); }
        }}
        className="flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain rounded-lg bg-muted/50 [scrollbar-width:none] focus-visible:outline-2 focus-visible:outline-ring [&::-webkit-scrollbar]:hidden"
      >
        {liste.map((adim, i) => (
          <div
            key={adim.cizim}
            role="group"
            aria-roledescription="adım"
            aria-label={a.adim(i + 1, liste.length)}
            className="flex w-full shrink-0 snap-center snap-always flex-col items-center gap-2 px-4 py-4 text-center"
          >
            <Cizim tur={adim.cizim} />
            <p className="text-xs font-medium text-vurgu">{a.adim(i + 1, liste.length)}</p>
            <h3 className="text-base">{adim.baslik}</h3>
            <p className="text-sm text-muted-foreground">{adim.metin}</p>
          </div>
        ))}
      </div>
      <div className="flex items-center justify-between">
        <OkDugmesi etiket={a.onceki} yon="sol" kapali={aktif === 0} onClick={() => git(aktif - 1)} />
        <div className="flex">
          {liste.map((adim, i) => (
            <button
              key={adim.cizim}
              type="button"
              aria-label={a.git(i + 1)}
              aria-current={i === aktif ? "step" : undefined}
              onClick={() => git(i)}
              className="grid size-8 place-items-center"
            >
              <span className={`block h-2 rounded-full transition-all ${i === aktif ? "w-5 bg-vurgu" : "w-2 bg-muted-foreground/40"}`} />
            </button>
          ))}
        </div>
        <OkDugmesi etiket={a.sonraki} yon="sag" kapali={aktif === liste.length - 1} onClick={() => git(aktif + 1)} />
      </div>
    </div>
  );
}

function OkDugmesi({ etiket, yon, kapali, onClick }: { etiket: string; yon: "sol" | "sag"; kapali: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={etiket}
      disabled={kapali}
      onClick={onClick}
      className="grid size-11 place-items-center rounded-full border bg-card disabled:opacity-30"
    >
      <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={yon === "sol" ? "M15 6l-6 6 6 6" : "M9 6l6 6-6 6"} />
      </svg>
    </button>
  );
}

// ---------------------------------------------------------------- çizimler (sade telefon taslakları)
const VURGU = "var(--vurgu)";

function Telefon({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 120 200" className="h-44 w-auto" aria-hidden="true">
      <rect x="2" y="2" width="116" height="196" rx="16" fill="var(--card)" stroke="currentColor" strokeOpacity=".35" strokeWidth="2" />
      {children}
    </svg>
  );
}

// Sayfa içeriği yerine soluk çizgiler
function Icerik({ y = 40 }: { y?: number }) {
  return (
    <g fill="currentColor" opacity=".12">
      <rect x="14" y={y} width="92" height="34" rx="4" />
      <rect x="14" y={y + 42} width="70" height="6" rx="3" />
      <rect x="14" y={y + 54} width="84" height="6" rx="3" />
      <rect x="14" y={y + 66} width="60" height="6" rx="3" />
    </g>
  );
}

// Dikkat çeken halka (hareket azaltılmışsa sabit)
function Halka({ x, y, r = 10 }: { x: number; y: number; r?: number }) {
  return <circle cx={x} cy={y} r={r} fill="var(--vurgu-muted)" fillOpacity=".7" stroke={VURGU} strokeWidth="2" className="motion-safe:animate-pulse" />;
}

function PaylasIkonu({ x, y, renk = "currentColor" }: { x: number; y: number; renk?: string }) {
  return (
    <g transform={`translate(${x} ${y})`} fill="none" stroke={renk} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M-4 -1 v7 h8 v-7" />
      <path d="M0 -7 v8 M-3 -4 l3 -3 l3 3" />
    </g>
  );
}

function UcNokta({ x, y, renk = "currentColor" }: { x: number; y: number; renk?: string }) {
  return (
    <g fill={renk}>
      <circle cx={x - 5} cy={y} r="1.6" />
      <circle cx={x} cy={y} r="1.6" />
      <circle cx={x + 5} cy={y} r="1.6" />
    </g>
  );
}

function UstCubuk({ children }: { children?: ReactNode }) {
  return (
    <>
      <rect x="10" y="14" width="100" height="16" rx="8" fill="currentColor" opacity=".08" />
      <rect x="30" y="20" width="46" height="4" rx="2" fill="currentColor" opacity=".25" />
      {children}
    </>
  );
}

function Cizim({ tur }: { tur: CizimTuru }) {
  const c = metin.panel.bildirim.anaEkran.cizim;
  switch (tur) {
    case "paylasAlt":
      return (
        <Telefon>
          <Icerik y={20} />
          <rect x="14" y="148" width="92" height="14" rx="7" fill="currentColor" opacity=".08" />
          <rect x="40" y="153" width="40" height="4" rx="2" fill="currentColor" opacity=".25" />
          <g fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" opacity=".5">
            <path d="M24 176 l-4 4 4 4" />
            <path d="M38 176 l4 4 -4 4" />
            <rect x="77" y="175" width="8" height="10" rx="1" />
            <rect x="95" y="175" width="9" height="9" rx="2" />
          </g>
          <Halka x={60} y={180} />
          <PaylasIkonu x={60} y={181} renk={VURGU} />
        </Telefon>
      );
    case "paylasUst":
      return (
        <Telefon>
          <UstCubuk>
            <Halka x={98} y={22} r={9} />
            <PaylasIkonu x={98} y={23} renk={VURGU} />
          </UstCubuk>
          <Icerik />
        </Telefon>
      );
    case "menuUst":
      return (
        <Telefon>
          <UstCubuk>
            <Halka x={98} y={22} r={9} />
            <UcNokta x={98} y={22} renk={VURGU} />
          </UstCubuk>
          <Icerik />
        </Telefon>
      );
    case "uygulamaIci":
      return (
        <Telefon>
          <UstCubuk>
            <path d="M15 18 l6 8 M21 18 l-6 8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" opacity=".5" />
            <UcNokta x={99} y={22} />
          </UstCubuk>
          <Icerik />
          <rect x="44" y="34" width="68" height="58" rx="6" fill="var(--card)" stroke="currentColor" strokeOpacity=".25" />
          <rect x="50" y="44" width="40" height="4" rx="2" fill="currentColor" opacity=".2" />
          <rect x="48" y="56" width="60" height="14" rx="4" fill="var(--vurgu-muted)" stroke={VURGU} strokeWidth="1.5" />
          <text x="53" y="66" fontSize="7" fill={VURGU} fontWeight="600">{c.safaridaAc}</text>
          <rect x="50" y="78" width="46" height="4" rx="2" fill="currentColor" opacity=".2" />
        </Telefon>
      );
    case "ekleSec":
      return (
        <Telefon>
          <Icerik y={20} />
          <rect x="2" y="2" width="116" height="196" rx="16" fill="#000" opacity=".25" />
          <path d="M4 82 q0 -10 10 -10 h92 q10 0 10 10 v100 q0 14 -14 14 h-84 q-14 0 -14 -14z" fill="var(--card)" />
          {[90, 108, 144, 162].map((y) => (
            <g key={y}>
              <rect x="12" y={y} width="96" height="14" rx="4" fill="currentColor" opacity=".06" />
              <rect x="18" y={y + 5} width="44" height="4" rx="2" fill="currentColor" opacity=".25" />
            </g>
          ))}
          <rect x="12" y="126" width="96" height="14" rx="4" fill="var(--vurgu-muted)" stroke={VURGU} strokeWidth="1.5" className="motion-safe:animate-pulse" />
          <text x="18" y="136" fontSize="7" fill={VURGU} fontWeight="600">{c.anaEkranaEkle}</text>
          <g fill="none" stroke={VURGU} strokeWidth="1.4" strokeLinecap="round">
            <rect x="94" y="129" width="8" height="8" rx="2" />
            <path d="M98 131 v4 M96 133 h4" />
          </g>
        </Telefon>
      );
    case "ekleOnay":
      return (
        <Telefon>
          <rect x="18" y="20" width="24" height="4" rx="2" fill="currentColor" opacity=".3" />
          <rect x="82" y="13" width="26" height="16" rx="8" fill="var(--vurgu-muted)" stroke={VURGU} strokeWidth="1.5" className="motion-safe:animate-pulse" />
          <text x="95" y="24" fontSize="8" fill={VURGU} fontWeight="700" textAnchor="middle">{c.ekle}</text>
          <rect x="12" y="40" width="96" height="40" rx="6" fill="currentColor" opacity=".06" />
          <image href="/ikon/ikon-192.png" x="18" y="46" width="28" height="28" clipPath="inset(0 round 6px)" />
          <rect x="52" y="52" width="48" height="5" rx="2.5" fill="currentColor" opacity=".35" />
          <rect x="52" y="63" width="36" height="4" rx="2" fill="currentColor" opacity=".18" />
          <rect x="12" y="88" width="96" height="14" rx="4" fill="currentColor" opacity=".06" />
          <rect x="18" y="93" width="54" height="4" rx="2" fill="currentColor" opacity=".25" />
          <rect x="92" y="91" width="12" height="8" rx="4" fill="var(--success, #2e7d4f)" />
          <circle cx="100" cy="95" r="3" fill="#fff" />
        </Telefon>
      );
    case "simgedenAc":
      return (
        <Telefon>
          {Array.from({ length: 16 }, (_, i) => {
            const x = 14 + (i % 4) * 24;
            const y = 22 + Math.floor(i / 4) * 30;
            if (i === 5) return null;
            return <rect key={i} x={x} y={y} width="18" height="18" rx="5" fill="currentColor" opacity=".12" />;
          })}
          <Halka x={47} y={61} r={14} />
          <image href="/ikon/ikon-192.png" x="38" y="52" width="18" height="18" clipPath="inset(0 round 5px)" />
          <rect x="16" y="170" width="88" height="20" rx="8" fill="currentColor" opacity=".08" />
        </Telefon>
      );
  }
}
