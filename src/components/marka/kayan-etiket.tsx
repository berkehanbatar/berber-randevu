// Yuvarlanan yazı: iki kopya etiket. Durağan hali ilk kopyayı gösterir; hover/odakta
// (hareket.css) ikisi birden yukarı kayar. İkinci kopya ekran okuyucudan gizli.
export function KayanEtiket({ children, className }: { children: string; className?: string }) {
  return (
    <span data-kayan className={["as-kayan", className].filter(Boolean).join(" ")}>
      <span data-kayan-a className="as-kayan-a">
        {children}
      </span>
      <span data-kayan-b aria-hidden="true" className="as-kayan-b">
        {children}
      </span>
    </span>
  );
}
