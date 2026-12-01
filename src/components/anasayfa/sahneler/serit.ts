import { hepsi, type Sahne } from "./ortak";

// Kayan şerit (§4.2): iki çapraz bant, kaydırma hızına ve yönüne tepkili.
// CSS'teki JS'siz akış data-js-serit ile kapanır, GSAP devralır. Görünmezken durur.
export const serit: Sahne = ({ gsap, ScrollTrigger }, kok, k) => {
  const bolum = kok.querySelector<HTMLElement>("[data-bolum='serit']");
  if (!bolum) return;
  const hiz = k.mobil ? 55 : 70; // px/sn

  const bantlar = hepsi(bolum, "[data-serit-bant]").flatMap((bant) => {
    const hat = bant.querySelector<HTMLElement>("[data-serit-hat]");
    if (!hat) return [];
    const ters = bant.dataset.seritBant === "b";
    const sure = () => Math.max(8, hat.scrollWidth / 2 / hiz);
    const tw = gsap.fromTo(
      hat,
      { xPercent: ters ? -50 : 0 },
      { xPercent: ters ? 0 : -50, duration: sure(), ease: "none", repeat: -1, paused: true },
    );
    const egim = gsap.quickTo(hat, "skewX", { duration: 0.4, ease: "power3" });
    return [{ tw, egim, sure, hat }];
  });
  if (!bantlar.length) return;
  kok.setAttribute("data-js-serit", "");

  const dinlen = () =>
    bantlar.forEach((b) => {
      gsap.to(b.tw, { timeScale: 1, duration: 0.8, ease: "power2.out", overwrite: true });
      b.egim(0);
    });
  let bekle: ReturnType<typeof setTimeout> | undefined;

  ScrollTrigger.create({
    trigger: bolum,
    start: "top bottom",
    end: "bottom top",
    onToggle: (s) =>
      bantlar.forEach((b) => {
        if (s.isActive) b.tw.play();
        else b.tw.pause();
        b.hat.style.willChange = s.isActive ? "transform" : "";
      }),
    onUpdate: (s) => {
      const v = s.getVelocity();
      const ts = gsap.utils.clamp(-5, 5, 1 + v / 400);
      bantlar.forEach((b) => {
        gsap.to(b.tw, { timeScale: ts, duration: 0.2, overwrite: true });
        b.egim(gsap.utils.clamp(-4, 4, -v / 300));
      });
      clearTimeout(bekle);
      bekle = setTimeout(dinlen, 120);
    },
  });

  // Genişlik değişince (yazı tipi, döndürme) döngü süresi yeniden hesaplanır.
  const yenile = () => bantlar.forEach((b) => b.tw.duration(b.sure()));
  ScrollTrigger.addEventListener("refresh", yenile);

  return () => {
    clearTimeout(bekle);
    bantlar.forEach((b) => (b.hat.style.willChange = ""));
    ScrollTrigger.removeEventListener("refresh", yenile);
    kok.removeAttribute("data-js-serit");
  };
};
