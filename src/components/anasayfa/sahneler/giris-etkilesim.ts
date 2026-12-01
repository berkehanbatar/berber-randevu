import { hepsi, type Sahne } from "./ortak";

// Giriş mikro-etkileşimleri (§3.4):
// - Başlık harfleri: imlecin / parmağın en yakın 3 harfi hafifçe kalkar.
//   Dokunmatikte başlık üzerinde parmak gezdirince (touchmove pasif; kaydırmayı engellemez).
// (Direk ışığı takibi kalktı: girişte artık direk yok — kullanıcı kararı.)
export const girisEtkilesim: Sahne = ({ gsap, ScrollTrigger, girisBitti, ekle }, kok, k) => {
  const bolum = kok.querySelector<HTMLElement>("[data-bolum='giris']");
  if (!bolum) return;
  const baslik = bolum.querySelector<HTMLElement>("[data-giris-baslik]");

  // Pin ilerlemesi başladıysa etkileşim durur (harfler sahneye ait olur).
  const serbest = () => (ScrollTrigger.getById("giris-dalis")?.progress ?? 0) < 0.02;

  const dinleyiciler: [EventTarget, string, EventListener][] = [];
  const dinle = (h: EventTarget, ad: string, f: EventListener) => {
    h.addEventListener(ad, f, { passive: true });
    dinleyiciler.push([h, ad, f]);
  };

  // ---- Harf itme (giriş CSS'i bitince; harflerin y'si serbest kalınca) ----
  let iptal = false;
  girisBitti.then(() => {
    if (iptal || !baslik) return;
    ekle(() => {
      const harfler = hepsi(baslik, "[data-harf]");
      const yTo = harfler.map((h) => gsap.quickTo(h, "y", { duration: 0.3, ease: "power3" }));
      const kaldir = k.ince ? -6 : -9;
      // Harf merkezleri önbellekte (y itmesi hariç); kaydırma/boyut değişince yeniden ölçülür.
      let merkezler: { x: number; y: number }[] | null = null;
      const olc = () =>
        (merkezler = harfler.map((h) => {
          const r = h.getBoundingClientRect();
          const ty = Number(gsap.getProperty(h, "y")) || 0;
          return { x: r.left + r.width / 2, y: r.top + r.height / 2 - ty };
        }));
      const kirlet = () => (merkezler = null);
      dinle(window, "scroll", kirlet);
      dinle(window, "resize", kirlet);
      const it = (x: number, y: number) => {
        if (!serbest()) return;
        const uzak = (merkezler ?? olc()).map((m, i) => ({ i, d: Math.hypot(m.x - x, m.y - y) }));
        uzak.sort((a, b) => a.d - b.d);
        const yakin = new Set(uzak.slice(0, 3).filter((u) => u.d < 160).map((u) => u.i));
        yTo.forEach((f, i) => f(yakin.has(i) ? kaldir : 0));
      };
      const birak = () => yTo.forEach((f) => f(0));
      if (k.ince) {
        dinle(baslik, "pointermove", (e) => it((e as PointerEvent).clientX, (e as PointerEvent).clientY));
        dinle(baslik, "pointerleave", birak);
      } else {
        const dokun = (e: Event) => {
          const t = (e as TouchEvent).touches[0];
          if (t) it(t.clientX, t.clientY);
        };
        dinle(baslik, "touchstart", dokun);
        dinle(baslik, "touchmove", dokun);
        dinle(baslik, "touchend", birak);
        dinle(baslik, "touchcancel", birak);
      }
    });
  });

  return () => {
    iptal = true;
    for (const [h, ad, f] of dinleyiciler) h.removeEventListener(ad, f);
  };
};
