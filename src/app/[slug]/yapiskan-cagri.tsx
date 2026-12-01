"use client";

import { useEffect, useRef, type ReactNode } from "react";

// Mobil yapışkan "Randevu al" çubuğu (plan §3.1). Tabeladaki düğme ekrandayken gizlenir,
// ekrandan çıkınca alttan kayarak belirir (marka-hareket.css). JS yoksa hep görünür.
export function YapiskanCagri({ children }: { children: ReactNode }) {
  const kok = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = kok.current;
    const hedef = document.querySelector(".mk-tabela-cagri");
    if (!el || !hedef) return;
    let ilk = true;
    const io = new IntersectionObserver(([g]) => {
      el.toggleAttribute("data-gizli", g.isIntersecting);
      // İlk durum anında uygulanır; sonraki değişimler kayarak.
      if (ilk) {
        ilk = false;
        requestAnimationFrame(() => el.setAttribute("data-hazir", ""));
      }
    });
    io.observe(hedef);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={kok} data-yapiskan-cagri className="mk-yapiskan">
      {children}
    </div>
  );
}
