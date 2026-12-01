import { hepsi, type Sahne } from "./ortak";

// Alt bilgi (§4.6): dev "Randevu" harfleri tek tek, hafif dönerek maskeden yükselir; serif
// "zamanında." kalemle yazılır gibi soldan açılır. "Başa dön": tıklayınca direk ×6 döner
// (kaydırma hareket.tsx'teki çapa yakalayıcısında, Lenis ile).
export const altBilgi: Sahne = ({ gsap, direk }, kok) => {
  const bolum = kok.querySelector<HTMLElement>("[data-bolum='alt']");
  if (!bolum) return;
  const dev = bolum.querySelector<HTMLElement>("[data-alt-dev]");
  if (dev) {
    const tl = gsap.timeline({ scrollTrigger: { trigger: dev, start: "top 92%", once: true } });
    tl.from(hepsi(dev, "[data-alt-harf]"), {
      yPercent: 110,
      rotation: 8,
      duration: 1,
      ease: "cikis",
      stagger: 0.07,
    });
    const serif = dev.querySelector(".as-alt-serif");
    if (serif)
      tl.fromTo(
        serif,
        { clipPath: "inset(0% 100% 0% 0%)", skewX: -10 },
        { clipPath: "inset(0% 0% 0% -10%)", skewX: 0, duration: 1, ease: "kalem" },
        0.45,
      );
  }

  const basa = bolum.querySelector<HTMLElement>("[data-basa-don]");
  if (!basa) return;
  const dondur = () => direk.carp(basa, 6, 0.6);
  basa.addEventListener("click", dondur);
  return () => basa.removeEventListener("click", dondur);
};
