"use client";

import { useState } from "react";
import { Check, Share2 } from "lucide-react";
import { metin } from "@/lib/metinler";

// Telefonda sistemin paylaş menüsü; yoksa bağlantı panoya kopyalanır.
export function PaylasDugmesi({ baslik, className }: { baslik: string; className?: string }) {
  const [kopyalandi, setKopyalandi] = useState(false);
  async function paylas() {
    const url = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({ title: baslik, url });
      } catch {
        // kullanıcı vazgeçti
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      setKopyalandi(true);
      setTimeout(() => setKopyalandi(false), 2000);
    } catch {
      // pano izni yok: sessizce geç
    }
  }
  return (
    <button
      type="button"
      data-cip
      className={["mk-cip", className].filter(Boolean).join(" ")}
      onClick={paylas}
      aria-live="polite"
    >
      {kopyalandi ? <Check aria-hidden /> : <Share2 aria-hidden />}
      {kopyalandi ? metin.salon.kopyalandi : metin.salon.paylas}
    </button>
  );
}
