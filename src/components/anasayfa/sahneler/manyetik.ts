import type { Sahne } from "./ortak";

// Madalyon rozet (§3.4 + kullanıcı isteği):
// - Masaüstü: manyetik çekim (140 px), hover'da halkalar ×3, merkez madalyon büyür.
// - Her cihaz: basınca hafif göçme + parlama süpürmesi + makas "çıt" (data-parla), halkalar
//   kısa süre hızlanır. Halkaların kaydırma hızına tepkisi hareket.tsx'teki genel hızdan gelir.
// Seçiciler giriş bölümüne scope'lu (başka sayfada/bölümde rozet olursa etkilenmez).
export const manyetik: Sahne = ({ gsap, direk }, kok, k) => {
  const rozet = kok.querySelector<HTMLElement>("[data-bolum='giris'] [data-rozet]");
  if (!rozet) return;
  const merkez = rozet.querySelector<SVGElement>("[data-rozet-merkez]");

  const dinleyiciler: [EventTarget, string, EventListener][] = [];
  const dinle = (h: EventTarget, ad: string, f: EventListener) => {
    h.addEventListener(ad, f, { passive: true });
    dinleyiciler.push([h, ad, f]);
  };

  const temizlik: (() => void)[] = [];
  let parlaZaman: ReturnType<typeof setTimeout> | undefined;
  const parla = () => {
    rozet.removeAttribute("data-parla");
    void rozet.offsetWidth; // animasyonu yeniden başlat
    rozet.setAttribute("data-parla", "");
    clearTimeout(parlaZaman);
    parlaZaman = setTimeout(() => rozet.removeAttribute("data-parla"), 800);
    direk.carp(rozet, 4, 0.9);
  };
  dinle(rozet, "pointerdown", parla);

  if (k.ince) {
    // Çıkışta elastik dönüş quickTo tween'lerini ezer; bu yüzden her girişte yeniden kurulur.
    let xTo = gsap.quickTo(rozet, "x", { duration: 0.5, ease: "power3.out" });
    let yTo = gsap.quickTo(rozet, "y", { duration: 0.5, ease: "power3.out" });
    let icerde = false;
    const YARICAP = 140;
    const GUC = 0.35;
    const merkezBuyut = (s: number) =>
      merkez && gsap.to(merkez, { scale: s, svgOrigin: "100 100", duration: 0.4, ease: "power3.out", overwrite: true });

    // Rozet kutusu önbellekte; yalnız kaydırma/boyut değişince yeniden ölçülür.
    let kutu: { cx: number; cy: number; yari: number } | null = null;
    const olc = () => {
      const r = rozet.getBoundingClientRect();
      // getBoundingClientRect çekimle kaymış kutuyu verir; mevcut kaymayı çıkar
      kutu = {
        cx: r.left + r.width / 2 - (Number(gsap.getProperty(rozet, "x")) || 0),
        cy: r.top + r.height / 2 - (Number(gsap.getProperty(rozet, "y")) || 0),
        yari: r.width / 2,
      };
      return kutu;
    };
    const kirlet = () => (kutu = null);
    dinle(window, "scroll", kirlet);
    dinle(window, "resize", kirlet);

    const hareket = (e: Event) => {
      const p = e as PointerEvent;
      const { cx, cy, yari } = kutu ?? olc();
      const dx = p.clientX - cx;
      const dy = p.clientY - cy;
      const yakin = Math.hypot(dx, dy) < yari + YARICAP;
      if (yakin) {
        if (!icerde) {
          icerde = true;
          xTo = gsap.quickTo(rozet, "x", { duration: 0.5, ease: "power3.out" });
          yTo = gsap.quickTo(rozet, "y", { duration: 0.5, ease: "power3.out" });
          direk.ayarla(rozet, 3);
          merkezBuyut(1.08);
        }
        xTo(dx * GUC);
        yTo(dy * GUC);
      } else if (icerde) {
        icerde = false;
        direk.ayarla(rozet, 1);
        merkezBuyut(1);
        gsap.to(rozet, { x: 0, y: 0, duration: 0.9, ease: "elastic.out(1, 0.4)", overwrite: "auto" });
      }
    };

    // pointermove yalnız rozet ekrandayken dinlenir
    let dinliyor = false;
    const io = new IntersectionObserver(([g]) => {
      if (g.isIntersecting && !dinliyor) {
        dinliyor = true;
        kutu = null;
        window.addEventListener("pointermove", hareket, { passive: true });
      } else if (!g.isIntersecting && dinliyor) {
        dinliyor = false;
        window.removeEventListener("pointermove", hareket);
      }
    });
    io.observe(rozet);
    temizlik.push(() => {
      io.disconnect();
      window.removeEventListener("pointermove", hareket);
    });
  }

  return () => {
    temizlik.forEach((f) => f());
    clearTimeout(parlaZaman);
    rozet.removeAttribute("data-parla");
    direk.ayarla(rozet, 1);
    for (const [h, ad, f] of dinleyiciler) h.removeEventListener(ad, f);
  };
};
