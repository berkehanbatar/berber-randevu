import { hepsi, type Sahne } from "./ortak";

// Salon sahiplerine (§4.5): gece mavisi perde kepenk gibi açılır (clip-path, scrub), iki başlık
// zıt yönlerden gelir (scrub), giriş metni soldan silinerek yazılır, odometre 9 → 0 yuvarlanır,
// özellik satırları sırayla bir soldan bir sağdan maskeyle gelir; makas çizgi ucunda keser.
// Generator: tetikleyici kurulumları ayrı görevlere yayılır (uzun görev olmasın).
export const sahiplere: Sahne = function* ({ gsap, ScrollTrigger }, kok, k) {
  const bolum = kok.querySelector<HTMLElement>("[data-bolum='sahiplere']");
  if (!bolum) return;
  const perde = bolum.querySelector<HTMLElement>("[data-sahip-perde]");

  if (perde) {
    gsap.fromTo(
      perde,
      { clipPath: "inset(8% 5% 0% 5% round 28px)" },
      {
        clipPath: "inset(0% 0% 0% 0% round 0px)",
        ease: "none",
        scrollTrigger: { trigger: bolum, start: "top bottom", end: "clamp(top 15%)", scrub: true },
      },
    );
    yield;
  }
  const b1 = bolum.querySelector("[data-sahip-baslik='1']");
  const b2 = bolum.querySelector("[data-sahip-baslik='2']");
  const baslikST = { trigger: bolum, start: "top 90%", end: "clamp(top 25%)", scrub: true };
  if (b1) gsap.fromTo(b1, { xPercent: -25 }, { xPercent: 0, ease: "none", scrollTrigger: baslikST });
  if (b2) gsap.fromTo(b2, { xPercent: 25 }, { xPercent: 0, ease: "none", scrollTrigger: { ...baslikST } });
  yield;

  const giris = bolum.querySelector(".as-sahip-giris");
  if (giris)
    gsap.fromTo(
      giris,
      { clipPath: "inset(0% 100% 0% 0%)" },
      {
        clipPath: "inset(0% 0% 0% 0%)",
        duration: 1.1,
        ease: "kalem",
        scrollTrigger: { trigger: giris, start: "top 88%", once: true },
      },
    );

  // Odometre: sütun başta 9'u gösterir, 0'a yuvarlanır
  const sutun = bolum.querySelector<HTMLElement>("[data-sahip-sayac] > *");
  if (sutun)
    gsap.fromTo(
      sutun,
      { yPercent: -90 },
      {
        yPercent: 0,
        duration: 1.4,
        ease: "cikis",
        scrollTrigger: { trigger: sutun, start: "top 88%", once: true },
      },
    );

  yield;

  // Özellik satırları
  const satirlar = hepsi(bolum, "[data-ozellik]");
  satirlar.forEach((s, i) => {
    const soldan = i % 2 === 0;
    const cizgi = s.querySelector("[data-ozellik-cizgi]");
    const makas = s.querySelector<HTMLElement>("[data-ozellik-makas]");
    const yazi = s.querySelectorAll(":scope > :not([data-ozellik-cizgi]):not([data-ozellik-makas])");
    if (cizgi) gsap.set(cizgi, { scaleX: 0, transformOrigin: soldan ? "0% 50%" : "100% 50%" });
    gsap.set(yazi, { clipPath: soldan ? "inset(0% 100% 0% 0%)" : "inset(0% 0% 0% 100%)", x: soldan ? -24 : 24 });
    if (makas) gsap.set(makas, { opacity: 0 });
  });
  ScrollTrigger.batch(satirlar, {
    start: "top 88%",
    once: true,
    onEnter: (els) =>
      els.forEach((el, j) => {
        const s = el as HTMLElement;
        const i = satirlar.indexOf(s);
        const soldan = i % 2 === 0;
        const cizgi = s.querySelector("[data-ozellik-cizgi]");
        const makas = s.querySelector<HTMLElement>("[data-ozellik-makas]");
        const yazi = s.querySelectorAll(":scope > :not([data-ozellik-cizgi]):not([data-ozellik-makas])");
        const tl = gsap.timeline({ delay: j * 0.08 });
        if (cizgi) tl.to(cizgi, { scaleX: 1, duration: 0.9, ease: "kepenk" }, 0);
        if (makas) {
          // Makas çizginin ucunu izler (çizgi boyunca keser), sonda yerine oturur. Tek seferlik
          // tween; fonksiyon değerleri başladığı anda ölçülür (ScrollTrigger yenilemesi gerekmez).
          const yol = () => s.clientWidth - makas.offsetWidth;
          if (soldan) {
            tl.fromTo(makas, { x: () => -yol(), opacity: 1 }, { x: 0, duration: 0.9, ease: "kepenk" }, 0);
          } else {
            // sağdan gelen çizgide makas ters döner, sola keser, sonra yerine döner
            tl.fromTo(
              makas,
              { x: 0, rotation: 180, opacity: 1 },
              { x: () => -yol(), duration: 0.9, ease: "kepenk" },
              0,
            )
              .to(makas, { opacity: 0, duration: 0.15 })
              .set(makas, { x: 0, rotation: 0 })
              .to(makas, { opacity: 1, duration: 0.3 });
          }
        }
        tl.to(yazi, { clipPath: "inset(0% 0% 0% 0%)", x: 0, duration: 0.8, ease: "cikis", stagger: 0.1 }, 0.2);
      }),
  });

  // Satır hover'ında (masaüstü) makas çizgi boyunca sola doğru keser
  const dinleyiciler: [Element, EventListener][] = [];
  if (k.ince)
    satirlar.forEach((s) => {
      const makas = s.querySelector<HTMLElement>("[data-ozellik-makas]");
      if (!makas) return;
      const kes = () =>
        gsap.fromTo(
          makas,
          { x: 0 },
          { x: -(s.clientWidth - makas.offsetWidth), duration: 0.5, ease: "power2.inOut", yoyo: true, repeat: 1, overwrite: "auto" },
        );
      s.addEventListener("pointerenter", kes);
      dinleyiciler.push([s, kes]);
    });

  return () => dinleyiciler.forEach(([s, f]) => s.removeEventListener("pointerenter", f));
};
