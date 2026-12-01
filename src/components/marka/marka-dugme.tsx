import Link from "next/link";
import type { ButtonHTMLAttributes } from "react";
import { KayanEtiket } from "./kayan-etiket";
import { OkIkonu } from "./ikonlar";

// Markanın büyük birincil düğmesi (genel Button'a dokunmaz).
// Katmanlar: pirinç kenar + direk şeridi deseni (`data-dugme-serit`, basınca süpürme için),
// Archivo dar büyük yazı (yuvarlanan etiket), sağda pirinç daire içinde ok (`data-dugme-ok`).
// Hover/active kancaları: [data-randevu-dugme], [data-dugme-serit], [data-dugme-ok], [data-kayan].
// `href` varsa Link, yoksa <button>. `bekliyor`: gönderim sürerken `data-bekliyor` + aria-busy.
type Ortak = {
  children: string;
  className?: string;
  bekliyor?: boolean;
};

type BaglantiOzellik = Ortak & { href: string };
type DugmeOzellik = Ortak & { href?: undefined } & Omit<
    ButtonHTMLAttributes<HTMLButtonElement>,
    "children" | "className"
  >;

function Ic({ children }: { children: string }) {
  return (
    <>
      <span data-dugme-serit aria-hidden="true" className="as-dugme-serit" />
      <span className="as-dugme-yazi">
        <KayanEtiket>{children}</KayanEtiket>
      </span>
      <span data-dugme-ok aria-hidden="true" className="as-dugme-ok">
        <span className="as-dugme-ok-ic">
          <OkIkonu />
        </span>
      </span>
    </>
  );
}

export function MarkaDugme(ozellik: BaglantiOzellik | DugmeOzellik) {
  const sinif = ["as-dugme", ozellik.className].filter(Boolean).join(" ");
  if (ozellik.href !== undefined) {
    const { href, children, bekliyor } = ozellik;
    return (
      <Link
        href={href}
        data-randevu-dugme
        data-imlec="randevu"
        data-bekliyor={bekliyor ? "1" : undefined}
        className={sinif}
      >
        <Ic>{children}</Ic>
      </Link>
    );
  }
  const { children, bekliyor, className: _s, href: _h, type = "button", ...geri } = ozellik;
  void _s;
  void _h;
  return (
    <button
      {...geri}
      type={type}
      data-randevu-dugme
      data-bekliyor={bekliyor ? "1" : undefined}
      aria-busy={bekliyor || undefined}
      className={sinif}
    >
      <Ic>{children}</Ic>
    </button>
  );
}

// Eski ad (ana sayfa): yalnız bağlantı.
export function RandevuDugmesi(ozellik: { href: string; children: string; className?: string }) {
  return <MarkaDugme {...ozellik} />;
}
