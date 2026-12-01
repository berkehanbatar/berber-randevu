import Link from "next/link";
import { KayanEtiket } from "./kayan-etiket";
import { OkIkonu } from "./ikonlar";

// Ana sayfaya özgü büyük "Randevu al" düğmesi (genel Button'a dokunmaz).
// Katmanlar: pirinç kenar + direk şeridi deseni (`data-dugme-serit`, basınca süpürme için),
// Archivo dar büyük yazı (yuvarlanan etiket), sağda pirinç daire içinde ok (`data-dugme-ok`).
// Hover/active kancaları: [data-randevu-dugme], [data-dugme-serit], [data-dugme-ok], [data-kayan].
export function RandevuDugmesi({
  href,
  children,
  className,
}: {
  href: string;
  children: string;
  className?: string;
}) {
  return (
    <Link
      href={href}
      data-randevu-dugme
      data-imlec="randevu"
      className={["as-dugme", className].filter(Boolean).join(" ")}
    >
      <span data-dugme-serit aria-hidden="true" className="as-dugme-serit" />
      <span className="as-dugme-yazi">
        <KayanEtiket>{children}</KayanEtiket>
      </span>
      <span data-dugme-ok aria-hidden="true" className="as-dugme-ok">
        <span className="as-dugme-ok-ic">
          <OkIkonu />
        </span>
      </span>
    </Link>
  );
}
