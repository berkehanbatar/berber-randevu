"use client";

import { useState } from "react";
import { metin } from "@/lib/metinler";
import { Button } from "@/components/ui/button";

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
    <Button type="button" variant="outline" size="lg" className={className} onClick={paylas} aria-live="polite">
      {kopyalandi ? metin.salon.kopyalandi : metin.salon.paylas}
    </Button>
  );
}
