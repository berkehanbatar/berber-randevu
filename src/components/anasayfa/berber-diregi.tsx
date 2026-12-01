import { useId, type CSSProperties } from "react";

// Gerçekçi berber direği (Tur 1b §2). Katmanlar, alttan üste:
//   ışıma (div) → zemin yansıması (div) → iç silindir penceresi (div, overflow gizli)
//   içinde dönen şerit SVG'si (`[data-direk-serit]`, yalnız translateY canlanır)
//   → üst SVG: cam gölgelendirme + parlama + pirinç/krom başlık, halkalar, vidalar, kaide.
// Koordinatlar 60 × 300 birimlik kutuda; tüm katmanlar yüzde ile aynı kutuya oturur,
// böylece direk her boyutta (40svh açılış, mini panel) keskin ve oransal kalır.

const G = 60; // kutu genişliği (birim)
const Y = 300; // kutu yüksekliği (birim)

// İç silindir (dönen şerit penceresi) ve dış cam
const IC = { x: 11, y: 50, w: 38, h: 188 };
const CAM = { x: 8, y: 50, w: 44, h: 188 };

// Sarmal: tur başına yükselme P (≈ 1,7 × cam genişliği oranında, pencereye göre ölçekli).
// Şerit SVG'si pencere + 2P boyunda; translateY(0 → -P) dikişsiz döngü.
const P = 64;
const SERIT_Y = IC.h + 2 * P; // 316
// translateY yüzdesi kendi yüksekliğine göre: P / SERIT_Y (kökte --direk-periyot olarak verilir)
const DIREK_PERIYOT_YUZDE = `${((P / SERIT_Y) * 100).toFixed(4)}%`;

const r2 = (n: number) => Math.round(n * 100) / 100;

// x(θ) = cx + R·sin θ, y(θ) = y0 + P·θ/2π, θ ∈ [-π/2, π/2] (ön yüz).
// Kenarlara yaklaştıkça bant yatayda sıkışır, eğim dikleşir → silindir perspektifi.
export function sarmalYollari(R: number, periyot: number, yukseklik: number, ornek = 24) {
  const cx = R;
  const bant = periyot / 4;
  const kenar = (y0: number, ileri: boolean) => {
    const noktalar: string[] = [];
    for (let i = 0; i <= ornek; i++) {
      const t = ileri ? i : ornek - i;
      const th = -Math.PI / 2 + (Math.PI * t) / ornek;
      noktalar.push(`${r2(cx + R * Math.sin(th))} ${r2(y0 + (periyot * th) / (2 * Math.PI))}`);
    }
    return noktalar;
  };
  const yollar = { a: "", b: "" };
  // y0 = -P'den başlar (P'nin katı) → desen P periyotlu, döngü dikişsiz.
  for (let k = 0; -periyot + k * bant <= yukseklik + periyot; k++) {
    const renk = k % 4;
    if (renk !== 0 && renk !== 2) continue; // 1 ve 3: cam beyazı (zemin)
    const y0 = -periyot + k * bant;
    const ust = kenar(y0, true);
    const alt = kenar(y0 + bant, false);
    const d = `M${ust.join("L")}L${alt.join("L")}Z`;
    if (renk === 0) yollar.a += d;
    else yollar.b += d;
  }
  return yollar;
}

// Modül düzeyinde bir kez (sunucuda) hesaplanır.
const SARMAL = sarmalYollari(IC.w / 2, P, SERIT_Y);

const METAL = {
  pirinc: {
    dogrusal: ["#5A3D0E", "#9A6B1F", "#E2B867", "#F3D79A", "#9A6B1F", "#6B4A12", "#3E2A08"],
    kubbe: ["#FFF1C9", "#E2B867", "#9A6B1F", "#4A320A"],
    yarik: "#3E2A08",
  },
  krom: {
    dogrusal: ["#2A3138", "#7C858F", "#DADDE0", "#F4F4F2", "#9AA3AD", "#5A636D", "#22282E"],
    kubbe: ["#FFFFFF", "#F4F4F2", "#9AA3AD", "#3A434D"],
    yarik: "#22282E",
  },
} as const;
const METAL_DURAK = [0, 0.14, 0.32, 0.4, 0.62, 0.84, 1];

type Boyut = "acilis" | "serit" | "sahne" | "orta" | "mini" | "yatay";
type Ayrinti = "tam" | "orta" | "mini";

const AYRINTI: Record<Boyut, Ayrinti> = {
  acilis: "tam",
  sahne: "tam",
  orta: "orta",
  serit: "mini",
  mini: "mini",
  yatay: "mini",
};

// Cam gölgelendirme durakları (§2.4); mini'de 3 durak.
const GOLGE_TAM: [number, string][] = [
  [0, "rgb(0 0 0 / .5)"],
  [0.12, "rgb(0 0 0 / .14)"],
  [0.3, "rgb(255 255 255 / 0)"],
  [0.36, "rgb(255 255 255 / .55)"],
  [0.41, "rgb(255 255 255 / 0)"],
  [0.72, "rgb(0 0 0 / 0)"],
  [0.88, "rgb(0 0 0 / .2)"],
  [0.93, "rgb(255 255 255 / .18)"],
  [1, "rgb(0 0 0 / .55)"],
];
const GOLGE_MINI: [number, string][] = [
  [0, "rgb(0 0 0 / .4)"],
  [0.36, "rgb(255 255 255 / .4)"],
  [1, "rgb(0 0 0 / .45)"],
];

export function BerberDiregi({
  boyut = "serit",
  metal = "pirinc",
  isik = true,
  className,
}: {
  boyut?: Boyut;
  metal?: "pirinc" | "krom";
  isik?: boolean;
  className?: string;
}) {
  const ham = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const id = (ad: string) => `${ham}-${ad}`;
  const ayrinti = AYRINTI[boyut];
  const m = METAL[metal];
  const golge = ayrinti === "mini" ? GOLGE_MINI : GOLGE_TAM;
  const url = (ad: string) => `url(#${id(ad)})`;
  const metalDolgu = url("metal");

  // 3 vida başı (daire + yarık), yalnız tam ayrıntıda
  const vida = (y: number) =>
    ayrinti === "tam" ? (
      <g>
        {[15, 30, 45].map((x) => (
          <g key={x}>
            <circle cx={x} cy={y} r={2.4} fill={url("vida")} stroke={m.yarik} strokeWidth={0.35} />
            <path d={`M${x - 1.5} ${y + 0.6}L${x + 1.5} ${y - 0.6}`} stroke={m.yarik} strokeWidth={0.6} />
          </g>
        ))}
      </g>
    ) : null;

  const yuzde = (n: number, top: number) => `${r2((n / top) * 100)}%`;

  return (
    <span
      aria-hidden="true"
      data-direk
      data-boyut={boyut}
      className={["as-direk", `as-direk--${boyut}`, className].filter(Boolean).join(" ")}
      style={{ "--direk-periyot": DIREK_PERIYOT_YUZDE } as CSSProperties}
    >
      {ayrinti !== "mini" && isik ? (
        <>
          <span data-direk-isik className="as-direk-isik" />
          <span data-direk-yansima className="as-direk-yansima" />
        </>
      ) : null}

      {/* İç silindir: cam beyazı zemin + dönen sarmal */}
      <span
        data-direk-pencere
        className="as-direk-pencere"
        style={{
          left: yuzde(IC.x, G),
          top: yuzde(IC.y, Y),
          width: yuzde(IC.w, G),
          height: yuzde(IC.h, Y),
        }}
      >
        <svg
          data-direk-serit
          className="as-direk-serit"
          viewBox={`0 0 ${IC.w} ${SERIT_Y}`}
          preserveAspectRatio="none"
          focusable="false"
          style={{ height: yuzde(SERIT_Y, IC.h) }}
        >
          <path d={SARMAL.a} className="as-direk-serit-a" />
          <path d={SARMAL.b} className="as-direk-serit-b" />
        </svg>
      </span>

      {/* Gölgelendirme, cam ve metal */}
      <svg className="as-direk-govde" viewBox={`0 0 ${G} ${Y}`} preserveAspectRatio="none" focusable="false">
        <defs>
          <linearGradient id={id("metal")} x1="0" x2="1" y1="0" y2="0">
            {m.dogrusal.map((renk, i) => (
              <stop key={i} offset={METAL_DURAK[i]} stopColor={renk} />
            ))}
          </linearGradient>
          <radialGradient id={id("kubbe")} cx="0.36" cy="0.3" r="0.8">
            {m.kubbe.map((renk, i) => (
              <stop key={i} offset={[0, 0.18, 0.55, 1][i]} stopColor={renk} />
            ))}
          </radialGradient>
          <radialGradient id={id("vida")} cx="0.35" cy="0.3" r="0.75">
            <stop offset="0" stopColor={m.kubbe[0]} />
            <stop offset="0.5" stopColor={m.kubbe[2]} />
            <stop offset="1" stopColor={m.kubbe[3]} />
          </radialGradient>
          <linearGradient id={id("bant")} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#fff" stopOpacity={0.45} />
            <stop offset="0.35" stopColor="#fff" stopOpacity={0} />
            <stop offset="0.7" stopColor="#000" stopOpacity={0} />
            <stop offset="1" stopColor="#000" stopOpacity={0.4} />
          </linearGradient>
          <linearGradient id={id("golge")} x1="0" x2="1" y1="0" y2="0">
            {golge.map(([o, renk]) => (
              <stop key={o} offset={o} style={{ stopColor: renk }} />
            ))}
          </linearGradient>
          <linearGradient id={id("ustalt")} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#000" stopOpacity={0.5} />
            <stop offset="0.08" stopColor="#000" stopOpacity={0} />
            <stop offset="0.92" stopColor="#000" stopOpacity={0} />
            <stop offset="1" stopColor="#000" stopOpacity={0.5} />
          </linearGradient>
          <linearGradient id={id("cam")} x1="0" x2="1" y1="0" y2="0">
            <stop offset="0" stopColor="#fff" stopOpacity={0.5} />
            <stop offset="0.07" stopColor="#fff" stopOpacity={0.08} />
            <stop offset="0.93" stopColor="#fff" stopOpacity={0.05} />
            <stop offset="1" stopColor="#fff" stopOpacity={0.4} />
          </linearGradient>
        </defs>

        {/* Silindir gölgelendirmesi (statik) */}
        <rect x={IC.x} y={IC.y} width={IC.w} height={IC.h} fill={url("golge")} />
        {ayrinti !== "mini" ? <rect x={IC.x} y={IC.y} width={IC.w} height={IC.h} fill={url("ustalt")} /> : null}

        {/* Dış cam: kenar konturu + dikey parlama çubuğu */}
        <rect
          x={CAM.x}
          y={CAM.y}
          width={CAM.w}
          height={CAM.h}
          fill={url("cam")}
          stroke="rgb(255 255 255 / .55)"
          strokeWidth={0.5}
        />
        <g data-direk-parlama>
          <rect x={CAM.x + CAM.w * 0.2} y={CAM.y + 6} width={2.6} height={CAM.h - 12} rx={1.3} fill="#fff" opacity={0.28} />
          <rect x={CAM.x + CAM.w * 0.22} y={CAM.y + 4} width={0.9} height={CAM.h - 8} rx={0.45} fill="#fff" opacity={0.75} />
        </g>

        {/* Başlık: tepe topu, kubbe, halkalar, boyun, üst yaka + vidalar */}
        <circle cx={30} cy={8} r={6} fill={url("kubbe")} />
        {ayrinti === "tam" ? <circle cx={27.6} cy={5.6} r={1.5} fill="#fff" opacity={0.9} /> : null}
        <path d="M10 28A20 15 0 0 1 50 28Z" fill={url("kubbe")} />
        {ayrinti !== "mini" ? <rect x={8} y={28} width={44} height={3} rx={1.5} fill={metalDolgu} /> : null}
        {ayrinti === "tam" ? <rect x={8} y={31.6} width={44} height={3} rx={1.5} fill={metalDolgu} /> : null}
        <path d="M10 34.6L50 34.6L55 39L5 39Z" fill={metalDolgu} />
        <rect x={5} y={39} width={50} height={11} rx={1.4} fill={metalDolgu} />
        <rect x={5} y={39} width={50} height={11} rx={1.4} fill={url("bant")} />
        {vida(44.5)}

        {/* Alt yaka + vidalar, halkalar, konik kaide, taban */}
        <rect x={5} y={238} width={50} height={11} rx={1.4} fill={metalDolgu} />
        <rect x={5} y={238} width={50} height={11} rx={1.4} fill={url("bant")} />
        {vida(243.5)}
        <path d="M5 249L55 249L50 253.4L10 253.4Z" fill={metalDolgu} />
        {ayrinti !== "mini" ? <rect x={8} y={253.4} width={44} height={3} rx={1.5} fill={metalDolgu} /> : null}
        {ayrinti === "tam" ? <rect x={8} y={257} width={44} height={3} rx={1.5} fill={metalDolgu} /> : null}
        <path d="M9 260L51 260L42 280L18 280Z" fill={metalDolgu} />
        <rect x={12} y={279} width={36} height={11} rx={4} fill={metalDolgu} />
        <rect x={12} y={279} width={36} height={11} rx={4} fill={url("bant")} />
      </svg>
    </span>
  );
}
