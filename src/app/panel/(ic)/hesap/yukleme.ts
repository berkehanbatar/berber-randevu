"use client";

import { useSyncExternalStore } from "react";

// Android/masaüstü Chrome'un "uygulamayı yükle" penceresi. Tarayıcı beforeinstallprompt olayını
// sayfa açılır açılmaz atabilir; bu yüzden dinleyici modül yüklenirken kurulur, olay saklanır.
// preventDefault çağrılmaz: Chrome'un kendi küçük yükleme çubuğu da çıkmaya devam eder.
// iPhone'da bu olay yok (Apple); orada ana-ekran.tsx adımları gösterilir.
type YuklemeOlayi = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

let olay: YuklemeOlayi | null = null;
const dinleyiciler = new Set<() => void>();
const yay = () => dinleyiciler.forEach((f) => f());

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    olay = e as YuklemeOlayi;
    yay();
  });
  window.addEventListener("appinstalled", () => {
    olay = null;
    yay();
  });
}

function abone(f: () => void) {
  dinleyiciler.add(f);
  return () => {
    dinleyiciler.delete(f);
  };
}

export function useYukleme() {
  const yuklenebilir = useSyncExternalStore(abone, () => olay !== null, () => false);

  // Pencere yalnız kullanıcı dokunuşuyla ve bir kez açılabilir.
  async function yukle() {
    const e = olay;
    if (!e) return;
    olay = null;
    yay();
    try {
      await e.prompt();
      await e.userChoice;
    } catch {}
  }

  return { yuklenebilir, yukle };
}
