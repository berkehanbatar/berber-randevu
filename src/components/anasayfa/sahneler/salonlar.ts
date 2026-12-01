import { hepsi, type Gsap, type Sahne } from "./ortak";

// Salonlar (§4.3). Liste Suspense ile sonradan gelebilir: MutationObserver ile panel
// geldiğinde kurulur. Şehir filtresi (React state) aynen çalışır; değişimde Flip.
export const salonlar: Sahne = ({ gsap, ScrollTrigger, SplitText, Flip, direk, ekle }, kok, k) => {
  const bolum = kok.querySelector<HTMLElement>("[data-bolum='salonlar']");
  if (!bolum) return;

  let kuruldu = false;
  let baslikKuruldu = false;
  let sayacKuruldu = false;
  let yigin: ReturnType<Gsap["context"]> | null = null;
  let durum: ReturnType<typeof Flip.getState> | null = null;
  let flipte = false;
  const dinleyiciler: [EventTarget, string, EventListener][] = [];
  const dinle = (h: EventTarget, ad: string, f: EventListener) => {
    h.addEventListener(ad, f);
    dinleyiciler.push([h, ad, f]);
  };

  // Başlık: satır maskesinden yükselir
  const baslikKur = () => {
    const baslik = bolum.querySelector<HTMLElement>("[data-salon-baslik]");
    if (baslikKuruldu || !baslik) return;
    baslikKuruldu = true;
    const bol = SplitText.create(baslik, { type: "lines", mask: "lines" });
    gsap.from(bol.lines, {
      yPercent: 105,
      duration: 1,
      ease: "cikis",
      stagger: 0.1,
      scrollTrigger: { trigger: baslik, start: "top 88%", once: true },
    });
  };

  // Sayaç: 0 → n (yalnız metin düğümünün değeri; React'in düğümü korunur)
  const sayacKur = () => {
    const el = bolum.querySelector<HTMLElement>("[data-salon-sayac]");
    if (sayacKuruldu || !el) return undefined;
    const hedef = Number(el.dataset.hedef);
    const dugum = Array.from(el.childNodes).find((d) => d.nodeType === 3 && /\d/.test(d.nodeValue ?? ""));
    if (!dugum || !Number.isFinite(hedef) || hedef < 1) return undefined;
    sayacKuruldu = true;
    const sablon = dugum.nodeValue!;
    const sayi = { n: 0 };
    const yaz = () => {
      // Filtre sonrası React metni değiştirdiyse dokunma
      if (dugum.isConnected && el.dataset.hedef === String(hedef))
        dugum.nodeValue = sablon.replace(/\d+/, String(Math.round(sayi.n)));
    };
    gsap.to(sayi, {
      onStart: yaz,
      n: hedef,
      duration: 1.2,
      ease: "power2.out",
      snap: { n: 1 },
      onUpdate: yaz,
      scrollTrigger: { trigger: el, start: "top 88%", once: true },
    });
    // Geri alınınca (matchMedia değişimi, unmount) yarıda kalan sayı yerine asıl metin
    return () => {
      if (dugum.isConnected && el.dataset.hedef === String(hedef)) dugum.nodeValue = sablon;
      sayacKuruldu = false;
    };
  };

  // Panel yığını: sonraki panel üste binerken önceki küçülür ve kararır.
  const yiginKur = () => {
    yigin?.revert();
    const paneller = hepsi(bolum, "[data-salon-panel]");
    if (!paneller.length) {
      yigin = null;
      return;
    }
    yigin = gsap.context(() => {
      const etkinYap = (p: HTMLElement | null) =>
        paneller.forEach((q) => {
          const evet = q === p;
          q.toggleAttribute("data-etkin", evet);
          direk.ayarla(q, evet ? 2.5 : 1);
        });

      paneller.forEach((p, i) => {
        // Giriş: içerik kayarak gelir, düğme sonra belirir
        const ic = p.querySelector<HTMLElement>("[data-panel-ic]");
        const dugme = p.querySelector<HTMLElement>("[data-randevu-dugme]");
        if (ic) {
          const tl = gsap.timeline({ scrollTrigger: { trigger: p, start: "top 92%", once: true } });
          tl.from(ic.querySelectorAll(".as-panel-metin > *"), {
            xPercent: 8,
            opacity: 0,
            duration: 0.9,
            ease: "cikis",
            stagger: 0.08,
          });
          if (dugme) tl.from(dugme, { y: 24, opacity: 0, duration: 0.7, ease: "cikis" }, 0.25);
        }

        // Ortaya gelen panel etkin: direği hızlanır, düğmesinde şerit süpürür (dokunmatik karşılığı)
        ScrollTrigger.create({
          trigger: p,
          start: "top 65%",
          end: "bottom 35%",
          onEnter: () => etkinYap(p),
          onEnterBack: () => etkinYap(p),
          onLeaveBack: () => i === 0 && etkinYap(null),
          onLeave: () => i === paneller.length - 1 && etkinYap(null),
        });

        const sonraki = paneller[i + 1];
        if (!sonraki) return;
        const karartma = p.querySelector<HTMLElement>("[data-panel-karartma]");
        const tl = gsap.timeline({
          defaults: { ease: "none" },
          scrollTrigger: {
            trigger: sonraki,
            start: "top bottom",
            end: () => `top ${parseFloat(getComputedStyle(sonraki).top) || 0}px`,
            scrub: true,
            invalidateOnRefresh: true,
          },
        });
        tl.fromTo(p, { scale: 1 }, { scale: 0.94, transformOrigin: "50% 0%" }, 0);
        if (karartma) tl.fromTo(karartma, { opacity: 0 }, { opacity: 0.35 }, 0);
      });
    });
    ScrollTrigger.sort();
  };

  // Suspense ile akan liste hidrasyondan önce DOM'a girer; React düğümlerine (metin, style)
  // hidrasyon bitmeden dokunmak uyuşmazlık hatası verir. Hidrasyonu bekle.
  let bekleme: ReturnType<typeof setTimeout> | undefined;
  const hidrateMi = () => {
    const el = bolum.querySelector("[data-salon-panel], [data-salon-sayac]");
    return !!el && Object.keys(el).some((a) => a.startsWith("__reactFiber"));
  };
  const kur = () => {
    clearTimeout(bekleme);
    if (!hidrateMi()) {
      bekleme = setTimeout(kur, 150);
      return;
    }
    kuruldu = true;
    izle.disconnect();
    // Geç yoldan (setTimeout / MutationObserver) da matchMedia bağlamına eklenir: geri alınır,
    // yeniden kurulumda başlık ikinci kez bölünmez.
    ekle(() => {
      baslikKur();
      const sayacTemizle = sayacKur();
      if (!flipte) yiginKur();
      return sayacTemizle;
    });
    ScrollTrigger.refresh();
  };

  // Panel hover/odak ×3, dokunmatikte basınca: tek delegasyon (paneller yeniden çizilse de
  // dinleyici katlanmaz)
  const panelHizlan = (e: Event) => {
    const p = (e.target as Element | null)?.closest?.("[data-salon-panel]");
    if (!p) return;
    if (e.type === "pointerover") {
      const onceki = (e as PointerEvent).relatedTarget as Node | null;
      if (!k.ince || (onceki && p.contains(onceki))) return;
    }
    direk.carp(p, 3, 0.8);
  };
  dinle(bolum, "pointerover", panelHizlan);
  dinle(bolum, "focusin", panelHizlan);
  dinle(bolum, "pointerdown", panelHizlan);

  // Filtre: önce durum al, React DOM'u değiştirsin, sonra Flip
  dinle(window, "as:filtre-once", () => {
    durum = Flip.getState(hepsi(bolum, "[data-salon-panel], [data-filtre-cizgi]"));
    flipte = true;
    yigin?.revert();
    yigin = null;
  });
  dinle(window, "as:filtre-sonra", () => {
    if (!durum) return;
    const s = durum;
    durum = null;
    ekle(() => {
      Flip.from(s, {
        targets: hepsi(bolum, "[data-salon-panel], [data-filtre-cizgi]"),
        duration: 0.6,
        ease: "kepenk",
        onEnter: (els) =>
          gsap.fromTo(els, { opacity: 0, scale: 0.9 }, { opacity: 1, scale: 1, duration: 0.6, ease: "kepenk" }),
        onComplete: () => {
          flipte = false;
          ekle(yiginKur);
          ScrollTrigger.refresh();
        },
      });
    });
  });

  // Liste gelince (Suspense) kur; filtre değişimleri Flip tarafından yönetilir
  const izle = new MutationObserver(() => {
    if (flipte) return;
    const varMi = bolum.querySelector("[data-salon-panel], [data-salon-sayac]");
    if (varMi && !kuruldu) kur();
  });
  izle.observe(bolum, { childList: true, subtree: true });
  if (bolum.querySelector("[data-salon-panel], [data-salon-sayac]")) kur();

  return () => {
    izle.disconnect();
    clearTimeout(bekleme);
    yigin?.revert();
    for (const [h, ad, f] of dinleyiciler) h.removeEventListener(ad, f);
    hepsi(bolum, "[data-salon-panel]").forEach((p) => {
      p.removeAttribute("data-etkin");
      direk.ayarla(p, 1);
    });
  };
};
