// Direk şeridi hız denetimi (WAAPI playbackRate; yeniden boyama yok). GSAP yok.
// Alt sayfalarda şerit CSS ile döner (marka-hareket.css `mk-direk-don`); burada yalnız hızı değişir.
// Ana sayfanın GSAP'lı uygulaması (anasayfa/hareket.tsx) aynı `DirekHizi` tipini kullanır.
export type DirekHizi = {
  // Bir kökün içindeki direklerin hızını geçici olarak çarpar (hover ×3, Başa dön ×6).
  carp: (kok: Element, carpan: number, sure?: number) => void;
  // Kalıcı yerel çarpan (ör. etkin panel); 1 = normal.
  ayarla: (kok: Element, carpan: number) => void;
};

const SERIT_ANIM = new Set(["mk-direk-don", "as-direk-don"]);

function seritAnimleri(kok: Element) {
  return kok
    .getAnimations({ subtree: true })
    .filter((a) => SERIT_ANIM.has((a as CSSAnimation).animationName));
}

// Kökteki direkleri `carpan` hızına çıkarır, `sure` sn içinde (hızlı başlayıp yavaşlayarak) 1'e indirir.
// Dönen işlev erken durdurur ve hızı 1'e bırakır.
export function direkHizlandir(kok: Element, carpan: number, sure = 1.2): () => void {
  const animler = seritAnimleri(kok);
  if (!animler.length) return () => {};
  let kare = 0;
  const bas = performance.now();
  const uygula = (c: number) => {
    for (const a of animler) if (Math.abs(a.playbackRate - c) > 0.01) a.updatePlaybackRate(c);
  };
  const tik = (simdi: number) => {
    const p = Math.min(1, (simdi - bas) / (sure * 1000));
    uygula(1 + (carpan - 1) * (1 - p) * (1 - p)); // power2.in benzeri sönüm
    if (p < 1) kare = requestAnimationFrame(tik);
  };
  uygula(carpan);
  kare = requestAnimationFrame(tik);
  return () => {
    cancelAnimationFrame(kare);
    uygula(1);
  };
}

// Ekran dışındaki direkler durur (CSS: [data-oynat="0"] → animation-play-state: paused).
export function oynatmaIzle(kok: Element): () => void {
  const io = new IntersectionObserver(
    (girdiler) => {
      for (const g of girdiler) (g.target as HTMLElement).dataset.oynat = g.isIntersecting ? "1" : "0";
    },
    { rootMargin: "10% 0px" },
  );
  kok.querySelectorAll("[data-direk]").forEach((d) => io.observe(d));
  return () => io.disconnect();
}
