"use client";

import { useEffect, useRef } from "react";
import { useTheme } from "next-themes";

type TurnstileApi = {
  render: (el: HTMLElement, o: Record<string, unknown>) => string;
  remove: (id: string) => void;
};
declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const BETIK = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

function betikYukle(): Promise<TurnstileApi> {
  return new Promise((coz, reddet) => {
    if (window.turnstile) return coz(window.turnstile);
    let s = document.querySelector<HTMLScriptElement>(`script[src="${BETIK}"]`);
    if (!s) {
      s = document.createElement("script");
      s.src = BETIK;
      s.async = true;
      document.head.appendChild(s);
    }
    s.addEventListener("load", () => coz(window.turnstile!));
    s.addEventListener("error", reddet);
  });
}

// Cloudflare Turnstile doğrulaması. Jeton tek kullanımlıktır; her gönderimden sonra
// `anahtar` değiştirilerek widget yeniden oluşturulur.
export function Turnstile({
  siteKey,
  onJeton,
  action,
}: {
  siteKey: string;
  // Sunucu aynı eylem adını bekler: başka formda çözülen jeton burada geçmez.
  action?: "randevu" | "puan";
  onJeton: (jeton: string | null) => void;
}) {
  const kutu = useRef<HTMLDivElement>(null);
  const geriCagir = useRef(onJeton);
  // Widget sitenin temasına uyar (koyu temada beyaz kutu kalmasın); tema değişince yeniden çizilir.
  const { resolvedTheme } = useTheme();
  const tema = resolvedTheme === "dark" ? "dark" : resolvedTheme === "light" ? "light" : "auto";
  useEffect(() => {
    geriCagir.current = onJeton;
  });

  useEffect(() => {
    let id: string | undefined;
    let iptal = false;
    betikYukle()
      .then((ts) => {
        if (iptal || !kutu.current) return;
        id = ts.render(kutu.current, {
          sitekey: siteKey,
          language: "tr",
          theme: tema,
          ...(action && { action }),
          callback: (j: string) => geriCagir.current(j),
          "expired-callback": () => geriCagir.current(null),
          "error-callback": () => geriCagir.current(null),
        });
      })
      .catch(() => geriCagir.current(null));
    return () => {
      iptal = true;
      if (id) window.turnstile?.remove(id);
    };
  }, [siteKey, tema, action]);

  return <div ref={kutu} className="min-h-[65px]" />;
}
