import { useId } from "react";
import { MakasIkonu } from "./ikonlar";

// Pirinç madalyon rozet: gece mavisi gövde, tırtıllı pirinç kenar, dış halka yazısı
// (`data-rozet-yazi`), ters dönen noktalı iç halka (`data-rozet-ic`), merkez pirinç
// madalyon (`data-rozet-merkez`) + makas, arkada sıcak ışıma (`data-rozet-isik`).
// as="a" (varsayılan): düz <a>, ör. "#salonlar" çapası (hareket.tsx Lenis ile yakalar), JS yoksa
// native çapa çalışır. as="span": bağlantısız damga/madalyon (bilet), role="img" + aria-label.
export function Madalyon({
  as = "a",
  href,
  halka,
  etiket,
  boyut = "buyuk",
  className,
}: {
  as?: "a" | "span";
  href?: string;
  halka: string;
  etiket: string;
  boyut?: "buyuk" | "kucuk";
  className?: string;
}) {
  const ham = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const yol = `${ham}-halka`;
  const url = (ad: string) => `url(#${ham}-${ad})`;
  const Kok = as;
  const kokOzellik = as === "a" ? { href } : { role: "img" as const };
  return (
    <Kok
      {...kokOzellik}
      data-rozet
      aria-label={etiket}
      className={["as-rozet", boyut === "kucuk" ? "as-rozet--kucuk" : "as-rozet--buyuk", className]
        .filter(Boolean)
        .join(" ")}
    >
      <span data-rozet-isik aria-hidden="true" className="as-rozet-isik" />
      <span data-rozet-giris className="as-rozet-giris">
        <svg viewBox="0 0 200 200" aria-hidden="true" focusable="false" className="as-rozet-svg">
          <defs>
            <path id={yol} d="M100 100 m-77 0 a77 77 0 1 1 154 0 a77 77 0 1 1 -154 0" />
            <radialGradient id={`${ham}-pirinc`} cx="0.35" cy="0.3" r="0.85">
              <stop offset="0" stopColor="#FFF1C9" />
              <stop offset="0.3" stopColor="#E2B867" />
              <stop offset="0.7" stopColor="#9A6B1F" />
              <stop offset="1" stopColor="#4A320A" />
            </radialGradient>
            <linearGradient id={`${ham}-kenar`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#F3D79A" />
              <stop offset="0.5" stopColor="#9A6B1F" />
              <stop offset="1" stopColor="#E2B867" />
            </linearGradient>
          </defs>

          {/* Tırtıllı dış kenar + gövde */}
          <circle cx="100" cy="100" r="97" fill="none" stroke={url("kenar")} strokeWidth="5" strokeDasharray="2.2 2.4" />
          <circle cx="100" cy="100" r="94" className="as-rozet-govde" />
          <circle cx="100" cy="100" r="93" fill="none" stroke={url("kenar")} strokeWidth="1.2" />
          <circle cx="100" cy="100" r="62" fill="none" stroke={url("kenar")} strokeWidth="0.8" opacity="0.8" />

          {/* Dış halka yazısı */}
          <g data-rozet-yazi className="as-rozet-yazi">
            <text className="as-rozet-metin">
              <textPath href={`#${yol}`} textLength="484" lengthAdjust="spacing">
                {halka}
              </textPath>
            </text>
          </g>

          {/* İç noktalı halka (ters yön) */}
          <g data-rozet-ic className="as-rozet-yazi">
            <circle
              cx="100"
              cy="100"
              r="55"
              fill="none"
              stroke="#E2B867"
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeDasharray="0.1 8.1"
            />
          </g>

          {/* Merkez madalyon + makas */}
          <circle data-rozet-merkez cx="100" cy="100" r="40" fill={url("pirinc")} className="as-rozet-merkez" />
          <circle cx="100" cy="100" r="40" fill="none" stroke="#FFF1C9" strokeOpacity="0.55" strokeWidth="1" />
          <g transform="translate(80 80)">
            <MakasIkonu className="as-rozet-makas" />
          </g>
        </svg>
      </span>
    </Kok>
  );
}

// Eski ad (ana sayfa): bağlantılı rozet.
export function RandevuRozeti(ozellik: {
  href: string;
  halka: string;
  etiket: string;
  boyut?: "buyuk" | "kucuk";
  className?: string;
}) {
  return <Madalyon {...ozellik} as="a" />;
}
