"use client";

import { useEffect } from "react";
import { randevuUnut } from "@/lib/randevularim";

// Bulunamayan (ör. panelden değiştirilmiş) randevunun bağlantısı cihazdan silinir.
export function RandevuUnut({ jeton }: { jeton: string }) {
  useEffect(() => randevuUnut(jeton), [jeton]);
  return null;
}
