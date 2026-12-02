import { hepsi, yerlesim, type Sahne } from "./ortak";

// Giriş → Dalış (§4.1, kullanıcı kararıyla değişti: girişte direk yok). Pin + scrub; mobilde de
// tam sahne. Madalyon rozet ekran ortasına gelip büyür, dalış katmanı rozetin içinden dairesel
// maskeyle açılır (camın içine giriş), sonra eğik banda döner ve şerit bölümüne devreder.
// Pin hemen kurulur (sayfa sonradan zıplamasın); tween'ler giriş CSS koreografisi bitince
// eklenir (CSS fill ile GSAP'nin başlangıç değerleri çakışmasın).
export const girisDalis: Sahne = ({ gsap, SplitText, girisBitti, ekle }, kok, k) => {
  const bolum = kok.querySelector<HTMLElement>("[data-bolum='giris']");
  if (!bolum) return;
  const dalis = bolum.querySelector<HTMLElement>("[data-dalis]");
  // Manyetik etki [data-rozet]'in x/y'sini kullanır; sahne sarmalayıcıyı hareket ettirir.
  const rozetSar = bolum.querySelector<HTMLElement>(".as-giris-rozet");

  const tl = gsap.timeline({
    defaults: { ease: "none" },
    scrollTrigger: {
      id: "giris-dalis",
      trigger: bolum,
      start: "top top",
      end: "+=160%",
      pin: true,
      scrub: 1,
      anticipatePin: 1,
      invalidateOnRefresh: true,
      // will-change yalnız pin sürerken
      onToggle: (s) => {
        if (dalis) dalis.style.willChange = s.isActive ? "transform, opacity" : "";
      },
    },
  });
  tl.to({}, { duration: 1 }, 0); // süre sabit: tween'ler sonradan eklenir

  // Dalış şeridi yalnız görünürken döner.
  if (dalis) {
    dalis.dataset.oynat = "0";
    tl.eventCallback("onUpdate", () => {
      dalis.dataset.oynat = tl.progress() > 0.3 ? "1" : "0";
    });
  }

  let iptal = false;
  girisBitti.then(() => {
    if (iptal) return;
    ekle(() => {
      const vw = () => window.innerWidth;
      const vh = () => window.innerHeight;
      const by = () => yerlesim(bolum).y;
      const rozetMerkez = () => {
        if (!rozetSar) return { x: vw() / 2, y: vh() / 2 };
        const r = yerlesim(rozetSar);
        return { x: r.x + r.w / 2, y: r.y - by() + r.h / 2 };
      };
      const harfX = (_: number, el: HTMLElement) => {
        const h = yerlesim(el);
        const dx = h.x + h.w / 2 - vw() / 2;
        // ortadan uzak harf daha çok açılır
        const guc = gsap.utils.mapRange(0, vw() / 2, 0.8, 2.2, Math.abs(dx));
        return dx * guc + Math.sign(dx || 1) * 30;
      };

      // 0–.35 başlık harfleri ortadan iki yana açılır, hafif döner, söner
      const harfler = hepsi(bolum, "[data-harf]");
      tl.fromTo(
        harfler,
        { x: 0, rotation: 0 },
        {
          x: harfX,
          rotation: (i: number, el: HTMLElement) => (harfX(i, el) < 0 ? -12 : 12),
          duration: 0.35,
          ease: "power2.in",
        },
        0,
      ).fromTo(harfler, { opacity: 1 }, { opacity: 0, duration: 0.15 }, 0.2);

      tl.fromTo(
        "[data-bolum='giris'] [data-serif]",
        { xPercent: 0, opacity: 1 },
        { xPercent: 30, opacity: 0, duration: 0.3 },
        0,
      )
        .fromTo("[data-bolum='giris'] [data-giris-alt]", { y: 0, opacity: 1 }, { y: -40, opacity: 0, duration: 0.2 }, 0)
        .fromTo("[data-bolum='giris'] [data-giris-marka]", { opacity: 1 }, { opacity: 0, duration: 0.2 }, 0);

      // 0–.4 rozet ekran ortasına gelir, döner ve büyür
      if (rozetSar) {
        tl.fromTo(
          rozetSar,
          { x: 0, y: 0, scale: 1, rotation: 0, autoAlpha: 1 },
          {
            x: () => vw() / 2 - rozetMerkez().x,
            y: () => vh() / 2 - rozetMerkez().y,
            scale: k.mobil ? 2 : 1.8,
            rotation: 200,
            duration: 0.4,
            ease: "power2.inOut",
          },
          0,
        // autoAlpha: görünmez rozet tıklanamaz / odaklanamaz (visibility: hidden)
        ).to(rozetSar, { autoAlpha: 0, duration: 0.08 }, 0.5);
      }

      if (!dalis) return;
      // .36–.6 dalış katmanı rozetin içinden dairesel maskeyle açılır
      tl.fromTo(
        dalis,
        { autoAlpha: 0 },
        { autoAlpha: 1, duration: 0.04 },
        0.36,
      ).fromTo(
        dalis,
        { clipPath: "circle(9% at 50% 50%)", scale: 1.15 },
        { clipPath: "circle(75% at 50% 50%)", scale: 1, duration: 0.24, ease: "power2.in", immediateRender: false },
        0.36,
      );
      // .62–.85 katman eğik banda döner ve ekranın altına iner (şerit bölümü oradan gelir)
      tl.fromTo(
        dalis,
        { scaleY: 1, rotation: 0, y: 0 },
        { scaleY: 0.16, rotation: -6, y: () => vh() * 0.3, duration: 0.23, ease: "power2.inOut", immediateRender: false },
        0.62,
      );

      // .85–1 bant üzerinde metin harf harf belirir (bant ezilmesine karşı ters ölçek)
      const metin = dalis.querySelector<HTMLElement>("[data-dalis-metin]");
      if (metin) {
        gsap.set(metin, { scaleY: 1 / 0.16, opacity: 0 });
        const bol = SplitText.create(metin, { type: "chars", mask: "chars", aria: "hidden" }); // sr-only kopya: dalis.tsx
        tl.set(metin, { opacity: 1 }, 0.84).fromTo(
          bol.chars,
          { yPercent: 100 },
          { yPercent: 0, duration: 0.1, stagger: 0.004, ease: "power3.out" },
          0.85,
        );
      }
    });
  });

  return () => {
    iptal = true;
    if (dalis) {
      delete dalis.dataset.oynat;
      dalis.style.willChange = "";
    }
  };
};
