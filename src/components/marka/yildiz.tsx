import "./yildiz-puan.css";

// Yıldız çizimi (puan verme bileşeni ile puan özetinin ortak parçası). Kancasız: sunucu ve
// istemciden kullanılabilir.
const YOL =
  "M12 2.8l2.75 5.84 6.4.78-4.72 4.4 1.24 6.34L12 17.02 6.33 20.16l1.24-6.34-4.72-4.4 6.4-.78z";

export function Yildiz({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={["mk-yildiz-svg", className].filter(Boolean).join(" ")}>
      <path className="mk-yildiz-dolgu" d={YOL} />
      <path className="mk-yildiz-cerceve" d={YOL} />
    </svg>
  );
}

// Salt okunur puan özeti: dolu yıldız + "4,7" + ek ("(38 değerlendirme)"). Ekran okuyucuya
// yalnız `etiket` okunur (görünen parçalar aria-hidden).
export function PuanOzeti({
  puan,
  ek,
  etiket,
  className,
}: {
  puan: string;
  ek?: string;
  etiket: string;
  className?: string;
}) {
  return (
    <p data-puan-ozet className={["mk-puan-ozet", className].filter(Boolean).join(" ")}>
      <span className="sr-only">{etiket}</span>
      <span aria-hidden="true" className="mk-puan-ozet-ic">
        <Yildiz className="mk-puan-ozet-yildiz" />
        <span className="mk-puan-ozet-sayi">{puan}</span>
        {ek ? <span className="mk-puan-ozet-ek">{ek}</span> : null}
      </span>
    </p>
  );
}
