import { hepsi, type Sahne } from "./ortak";

const SEKIL = "path, line, polyline, polygon, circle, rect, ellipse";

// İkon çizimi DrawSVG yerine stroke-dasharray/dashoffset öznitelikleriyle (attr). DrawSVG her
// tween'in başında yolu yeniden ölçüyordu (getBBox + uzunluk); pin refresh'inde ~48 ölçüm stil
// yazımlarıyla iç içe zorunlu yerleşime dönüşüp ~140 ms'lik uzun görev yapıyordu (4x CPU).
// Uzunluklar bir kez, toplu okunur; attr başlangıcı getAttribute'tan gelir (stil hesabı yok).
const boylar = new WeakMap<Element, number>();
const boy = (el: Element) => boylar.get(el) ?? 0;
// Yolun a..b (0-1) aralığı görünür; boşluk yolun tamamından uzun (desen tekrar etmez).
const cizgi = (a: number, b: number) => ({
  "stroke-dasharray": (_: number, el: Element) => `${(b - a) * boy(el)} ${boy(el) + 1}`,
  "stroke-dashoffset": (_: number, el: Element) => `${-a * boy(el)}`,
});

// Nasıl çalışır (§4.4): pin + scrub + snap; mobilde de pin'li (kullanıcı kararı).
// data-nasil-pin adımları aynı hücreye bindirir ve odometre rakam sütununu açar.
// Direk aşağıdan dolar (pencere clip-path), rakam sütunu kayar, adım metni maskeli değişir,
// ikon kontur kesikleriyle çizilir/silinir. Gizli adımlar yalnız opacity 0 (erişilebilir ağaçta kalır).
// Başlık: harfler yukarıdan kepenk gibi açılır.
// Generator: bölme (SplitText) ve pin kurulumu ayrı görevlere yayılır (uzun görev olmasın).
export const nasil: Sahne = function* ({ gsap, SplitText }, kok, k) {
  const bolum = kok.querySelector<HTMLElement>("[data-bolum='nasil']");
  if (!bolum) return;
  const adimEl = hepsi(bolum, "[data-adim]");
  if (adimEl.length < 2) return;

  // Pin yerleşimi bölmeden önce gerekli (satır kırılımları buna göre); kurulum yarıda
  // hata verir ya da kesilirse işaret kalmasın.
  bolum.setAttribute("data-nasil-pin", "");
  let tamam = false;
  try {
    // Yazımlardan önce, tek seferde
    for (const el of hepsi<SVGGeometryElement>(bolum, `[data-adim-ikon] :is(${SEKIL})`))
      boylar.set(el, el.getTotalLength());

    // Başlık: her harf üstten alta açılır (clip-path), serif sağdan kayar
    const baslik = bolum.querySelector<HTMLElement>("[data-nasil-baslik-ic]");
    const serif = bolum.querySelector<HTMLElement>("[data-nasil-serif]");
    if (baslik) {
      const bol = SplitText.create(baslik, { type: "chars", aria: "hidden" }); // sr-only kopya: nasil.tsx
      const tl = gsap.timeline({ scrollTrigger: { trigger: bolum, start: "top 80%", once: true } });
      tl.fromTo(
        bol.chars,
        { clipPath: "inset(0% 0% 100% 0%)", y: -12 },
        { clipPath: "inset(0% 0% 0% 0%)", y: 0, duration: 0.7, ease: "kepenk", stagger: 0.045 },
      );
      if (serif) tl.from(serif, { xPercent: 40, opacity: 0, duration: 1, ease: "cikis" }, 0.3);
      yield;
    }

    // Her adım ayrı görevde bölünür
    const adimlar: { a: HTMLElement; ogeler: Element[]; yollar: SVGElement[] }[] = [];
    for (const [i, a] of adimEl.entries()) {
      const b = a.querySelector<HTMLElement>("[data-adim-baslik]");
      const c = a.querySelector<HTMLElement>("[data-adim-aciklama]");
      const kelime = b ? SplitText.create(b, { type: "words", mask: "words" }).words : [];
      const satir = c ? SplitText.create(c, { type: "lines", mask: "lines", aria: "hidden" }).lines : [];
      const p = { a, ogeler: [...kelime, ...satir], yollar: hepsi<SVGElement>(a, `[data-adim-ikon] :is(${SEKIL})`) };
      adimlar.push(p);
      gsap.set(p.yollar, { attr: cizgi(0, 0) });
      if (i > 0) {
        gsap.set(p.a, { opacity: 0 });
        gsap.set(p.ogeler, { yPercent: 100 });
      }
      yield;
    }

    const pencere = bolum.querySelector<HTMLElement>("[data-nasil-direk] [data-direk-pencere]");
    const sutun = bolum.querySelector<HTMLElement>("[data-nasil-rakam] > *");
    const n = adimlar.length;

    const tl = gsap.timeline({
      defaults: { ease: "none" },
      scrollTrigger: {
        trigger: bolum,
        start: "top top",
        end: k.mobil ? "+=260%" : "+=220%",
        pin: true,
        scrub: 0.6,
        anticipatePin: 1,
        snap: { snapTo: adimlar.map((_, i) => i / (n - 1)), duration: 0.4, ease: "power2.inOut", directional: false },
      },
    });
    if (pencere)
      tl.fromTo(pencere, { clipPath: "inset(100% 0% 0% 0%)" }, { clipPath: "inset(0% 0% 0% 0%)", duration: 1 }, 0);
    tl.fromTo(adimlar[0].yollar, { attr: cizgi(0, 0) }, { attr: cizgi(0, 1), duration: 0.12, stagger: 0.01 }, 0.01);

    for (let i = 1; i < n; i++) {
      const once = adimlar[i - 1];
      const sonra = adimlar[i];
      const T = (i - 0.5) / (n - 1); // iki durak arasının ortası
      tl.to(once.ogeler, { yPercent: -100, duration: 0.07, stagger: 0.004, ease: "power2.in" }, T - 0.09)
        .fromTo(
          once.yollar,
          { attr: cizgi(0, 1) },
          { attr: cizgi(1, 1), duration: 0.07, immediateRender: false },
          T - 0.09,
        )
        .set(once.a, { opacity: 0 }, T)
        .set(sonra.a, { opacity: 1 }, T - 0.005)
        .fromTo(
          sonra.ogeler,
          { yPercent: 100 },
          { yPercent: 0, duration: 0.09, stagger: 0.004, ease: "power3.out", immediateRender: false },
          T,
        )
        .fromTo(
          sonra.yollar,
          { attr: cizgi(0, 0) },
          { attr: cizgi(0, 1), duration: 0.12, stagger: 0.01, immediateRender: false },
          T + 0.01,
        );
      if (sutun) tl.to(sutun, { yPercent: (-100 * i) / n, duration: 0.12, ease: "kepenk" }, T - 0.06);
    }

    tamam = true;
  } finally {
    if (!tamam) bolum.removeAttribute("data-nasil-pin");
  }
  return () => bolum.removeAttribute("data-nasil-pin");
};
