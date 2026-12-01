import { metin } from "@/lib/metinler";
import { cn } from "@/lib/utils";

// "✓ Ücretsiz iptal · Ödeme salonda": platform ödeme/kapora almaz.
export function GuvenSatiri({ className }: { className?: string }) {
  return (
    <p className={cn("flex flex-wrap gap-x-3 gap-y-1 text-sm text-muted-foreground", className)}>
      {metin.salon.guven.map((g) => (
        <span key={g} className="inline-flex items-center gap-1">
          <span aria-hidden className="text-green-700 dark:text-green-400">
            ✓
          </span>
          {g}
        </span>
      ))}
    </p>
  );
}
