"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { startTransition } from "react";
import { metin } from "@/lib/metinler";
import { MarkaKok } from "@/components/marka/marka-kok";
import "@/components/marka/aydinlatma.css";

// error.tsx sınırlarının ortak Türkçe ekranı. Next 16 `retry`, vinext `reset` verir; ikisi de desteklenir.
// Sunucu hatasının ayrıntısı gösterilmez; yalnız `digest` (log eşlemesi için kısa kod) yazılır.
export function HataEkrani({
  error,
  retry,
  reset,
}: {
  error: unknown;
  retry?: () => void;
  reset?: () => void;
}) {
  const router = useRouter();
  const digest =
    error && typeof error === "object" && "digest" in error && typeof error.digest === "string" ? error.digest : null;

  function tekrarDene() {
    if (retry) return retry();
    // Sunucu bileşenlerini yeniden getir, sonra sınırı sıfırla.
    startTransition(() => {
      router.refresh();
      reset?.();
    });
  }

  return (
    <MarkaKok sayfa="aydinlatma" className="mk-ayd flex w-full flex-1 flex-col">
      <article className="mk-ayd-sutun" role="alert">
        <h1 className="mk-baslik mk-ayd-baslik">{metin.hataSayfasi.baslik}</h1>
        <p className="mk-ayd-p">{metin.hataSayfasi.aciklama}</p>
        <div className="flex flex-wrap items-center gap-4">
          <button type="button" onClick={tekrarDene} className="mk-geri">
            ↻ {metin.hataSayfasi.tekrar}
          </button>
          <Link href="/" className="mk-geri">
            ← {metin.hataSayfasi.anaSayfa}
          </Link>
        </div>
        {digest && (
          <p className="mk-ayd-p text-xs opacity-70">
            {metin.hataSayfasi.kod}: {digest}
          </p>
        )}
      </article>
    </MarkaKok>
  );
}
