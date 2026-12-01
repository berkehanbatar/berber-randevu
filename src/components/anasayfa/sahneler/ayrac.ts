import { hepsi, type Sahne } from "./ortak";

// Ayraçlar: her biri farklı motif.
// 1. (salonlar → nasıl) "açılan kepenk": yatık direk ortada dönerek belirir, kıl çizgiler
//    ortadan iki yana çizilir (bir kez).
// 2. (nasıl → sahiplere) "ustura kesişi": yatık direk soldan kayarak gelir, arkasındaki çizgi
//    onu izleyerek kesilir gibi çizilir (scrub).
export const ayrac: Sahne = ({ gsap }, kok) => {
  hepsi(kok, "[data-ayrac]").forEach((a, i) => {
    const [sol, sag] = hepsi(a, ".as-ayrac-cizgi");
    const direk = a.querySelector<HTMLElement>(".as-ayrac-direk");
    if (!direk) return;
    if (i % 2 === 0) {
      const tl = gsap.timeline({ scrollTrigger: { trigger: a, start: "top 85%", once: true } });
      tl.from(direk, { scale: 0, rotation: -180, duration: 0.9, ease: "yay" });
      if (sol) tl.from(sol, { scaleX: 0, transformOrigin: "100% 50%", duration: 0.8, ease: "kepenk" }, 0.2);
      if (sag) tl.from(sag, { scaleX: 0, transformOrigin: "0% 50%", duration: 0.8, ease: "kepenk" }, 0.2);
    } else {
      const tl = gsap.timeline({
        defaults: { ease: "none" },
        scrollTrigger: { trigger: a, start: "top bottom", end: "clamp(center 45%)", scrub: 0.5, invalidateOnRefresh: true },
      });
      tl.fromTo(direk, { x: () => -(direk.offsetLeft + direk.offsetWidth), rotation: -12 }, { x: 0, rotation: 0, duration: 1 }, 0);
      if (sol) tl.fromTo(sol, { scaleX: 0, transformOrigin: "0% 50%" }, { scaleX: 1, duration: 0.55 }, 0.45);
      if (sag) tl.fromTo(sag, { scaleX: 0, transformOrigin: "0% 50%" }, { scaleX: 1, duration: 0.35 }, 0.95);
    }
  });
};
