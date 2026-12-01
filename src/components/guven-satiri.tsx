import { metin } from "@/lib/metinler";
import { cn } from "@/lib/utils";

// "✓ Ücretsiz iptal · Ödeme salonda": platform ödeme/kapora almaz.
export function GuvenSatiri({ className }: { className?: string }) {
  return (
    <p data-guven className={cn("mk-guven", className)}>
      {metin.salon.guven.map((g) => (
        <span key={g}>
          <span aria-hidden>✓</span>
          {g}
        </span>
      ))}
    </p>
  );
}
