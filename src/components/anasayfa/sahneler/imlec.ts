import type { Sahne } from "./ortak";

// İmleç (§3.4), yalnız (hover: hover) and (pointer: fine): pirinç nokta + halka; randevu
// düğmesi üstünde halka şeritli "Randevu al" hapına açılır. Dokunmatikte hiç kurulmaz
// (karşılığı: düğmede basılı geri bildirim + etkin panelde şerit süpürmesi, hareket.css).
export const imlec: Sahne = ({ gsap }, kok, k) => {
  if (!k.ince) return;
  const imlecKok = kok.querySelector<HTMLElement>("[data-imlec-kok]");
  const nokta = imlecKok?.querySelector<HTMLElement>(".as-imlec-nokta");
  const tas = imlecKok?.querySelector<HTMLElement>(".as-imlec-tas");
  if (!imlecKok || !nokta || !tas) return;

  const html = document.documentElement;
  const nx = gsap.quickTo(nokta, "x", { duration: 0.12, ease: "power3" });
  const ny = gsap.quickTo(nokta, "y", { duration: 0.12, ease: "power3" });
  const tx = gsap.quickTo(tas, "x", { duration: 0.45, ease: "power3" });
  const ty = gsap.quickTo(tas, "y", { duration: 0.45, ease: "power3" });
  gsap.set([nokta, tas], { opacity: 0 });

  let gorunur = false;
  const hareket = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    if (!gorunur) {
      gorunur = true;
      html.setAttribute("data-imlec-aktif", "");
      gsap.set([nokta, tas], { x: e.clientX, y: e.clientY });
      gsap.to([nokta, tas], { opacity: 1, duration: 0.3 });
    }
    nx(e.clientX);
    ny(e.clientY);
    tx(e.clientX);
    ty(e.clientY);
    const hedef = (e.target as Element | null)?.closest?.("[data-imlec='randevu']");
    const durum = hedef ? "randevu" : "";
    if (imlecKok.dataset.durum !== durum) imlecKok.dataset.durum = durum;
  };
  const cik = () => {
    gorunur = false;
    gsap.to([nokta, tas], { opacity: 0, duration: 0.2 });
  };
  window.addEventListener("pointermove", hareket, { passive: true });
  document.documentElement.addEventListener("pointerleave", cik);

  return () => {
    window.removeEventListener("pointermove", hareket);
    document.documentElement.removeEventListener("pointerleave", cik);
    html.removeAttribute("data-imlec-aktif");
    delete imlecKok.dataset.durum;
  };
};
