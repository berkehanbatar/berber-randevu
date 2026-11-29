import Image from "next/image";
import { basHarfler, fotoAdresi } from "@/lib/foto";
import { cn } from "@/lib/utils";

// Yuvarlak berber fotoğrafı; fotoğraf yoksa baş harfler.
// unoptimized: dosya zaten 400px küçültülmüş; görüntü optimizasyonu ek sunucu maliyeti getirmesin.
export function BerberAvatar({
  ad,
  yol,
  boyut = 48,
  className,
}: {
  ad: string;
  yol: string | null | undefined;
  boyut?: number;
  className?: string;
}) {
  const adres = fotoAdresi(yol);
  const sinif = cn("shrink-0 rounded-full", className);
  if (adres) {
    return (
      <Image
        src={adres}
        alt={ad}
        width={boyut}
        height={boyut}
        unoptimized
        className={cn(sinif, "object-cover")}
        style={{ width: boyut, height: boyut }}
      />
    );
  }
  return (
    <span
      aria-hidden
      className={cn(sinif, "inline-flex items-center justify-center bg-muted font-medium text-muted-foreground")}
      style={{ width: boyut, height: boyut, fontSize: Math.round(boyut * 0.36) }}
    >
      {basHarfler(ad)}
    </span>
  );
}
