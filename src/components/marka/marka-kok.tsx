import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { serifItalik } from "./yazi-tipleri";
// Sıra önemli: ortak parçalar önce, alt sayfa kökü (marka.css) sonra.
import "./direk.css";
import "./dugme.css";
import "./madalyon.css";
import "./marka.css";
import "./marka-hareket.css";

// Alt sayfaların ortak kökü: zemin, gren, renk değişkenleri, serif italik yazı tipi.
// `data-sayfa` hareket katmanının (marka-hareket.css) hedeflediği sayfa adıdır.
export function MarkaKok({
  sayfa,
  className,
  children,
}: {
  sayfa: "salon" | "akis" | "bilet" | "aydinlatma";
  className?: string;
  children: ReactNode;
}) {
  return (
    <main data-sayfa={sayfa} className={cn("mk-kok", serifItalik.variable, className)}>
      {children}
    </main>
  );
}
