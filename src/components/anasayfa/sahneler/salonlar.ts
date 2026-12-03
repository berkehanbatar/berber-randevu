import { hepsi, type Gsap, type Sahne } from "./ortak";

// Salonlar (§4.3, F7 podyum + kart ızgarası). Liste Suspense ile sonradan gelebilir: MutationObserver
// ile kart geldiğinde kurulur. Şehir filtresi (React state) aynen çalışır; değişimde Flip (bir salon
// podyumdan ızgaraya ya da tersi aynı data-flip-id ile kayar).
const FLIP = "[data-salon-panel], [data-filtre-cizgi], [data-podyum-basi], [data-diger-basi]";
export const salonlar: Sahne = ({ gsap, ScrollTrigger, SplitText, Flip, direk, ekle }, kok, k) => {
  const bolum = kok.querySelector<HTMLElement>("[data-bolum='salonlar']");
  if (!bolum) return;

  let kuruldu = false;
  let baslikKuruldu = false;
  let sayacKuruldu = false;
  let giris: ReturnType<Gsap["context"]> | null = null;
  // Girişi oynamış (ya da Flip ile gelmiş) kartlar: yeniden kurulumda canlandırılmaz.
  const gorulen = new WeakSet<Element>();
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

  // Kart girişleri (F7; eski panel yığını kaldırıldı). Podyum: 3 → 2 yükselir, birinci "yay" ile
  // en son çıkar, rozeti döner, sıra rakamı maskeden kalkar. Izgara: görünüme girenler toplu,
  // kademeli yükselir; madalyon/foto dönerek oturur. Bir kez giren kart (ya da Flip ile gelen)
  // yeniden canlandırılmaz. Dokunmatikte ortaya gelen kart etkin: direği hızlanır, düğmesinde şerit
  // süpürür (hover karşılığı).
  const kartKur = () => {
    giris?.revert();
    const kartlar = hepsi(bolum, "[data-salon-panel]");
    if (!kartlar.length) {
      giris = null;
      return;
    }
    // onEnter, bağlam kurulurken eşzamanlı da çağrılabilir: ctx henüz yoksa doğrudan çalışır.
    let ctx: ReturnType<Gsap["context"]> | null = null;
    ctx = gsap.context(() => {
      const yeni = kartlar.filter((k) => !gorulen.has(k));
      const podyumYeni = yeni.filter((k) => k.hasAttribute("data-podyum-kart"));
      const izgaraYeni = yeni.filter((k) => !k.hasAttribute("data-podyum-kart"));

      const podyum = bolum.querySelector<HTMLElement>("[data-podyum]");
      if (podyum && podyumYeni.length) {
        const birinci = podyumYeni.find((k) => k.dataset.sira === "1");
        const digerleri = podyumYeni
          .filter((k) => k !== birinci)
          .sort((x, y) => Number(y.dataset.sira) - Number(x.dataset.sira));
        const tl = gsap.timeline({
          scrollTrigger: { trigger: podyum, start: "top 80%", once: true },
          onStart: () => podyumYeni.forEach((k) => gorulen.add(k)),
        });
        if (digerleri.length)
          tl.from(digerleri, { y: 90, opacity: 0, duration: 0.85, ease: "cikis", stagger: 0.14 });
        if (birinci) {
          tl.from(
            birinci,
            { y: 150, scale: 0.92, opacity: 0, duration: 1.15, ease: "yay", transformOrigin: "50% 100%" },
            digerleri.length ? "-=0.45" : 0,
          );
          const sira = birinci.querySelector("[data-podyum-sira]");
          if (sira) tl.from(sira, { yPercent: 70, opacity: 0, duration: 0.7, ease: "cikis" }, "-=0.55");
          const rozet = birinci.querySelector("[data-podyum-rozet]");
          if (rozet) tl.from(rozet, { scale: 0, rotation: -140, duration: 1, ease: "yay" }, "<");
        }
      }

      if (izgaraYeni.length) {
        gsap.set(izgaraYeni, { y: 56, opacity: 0 });
        ScrollTrigger.batch(izgaraYeni, {
          start: "top 92%",
          once: true,
          onEnter: (grup) => {
            const oynat = () => {
              grup.forEach((k) => gorulen.add(k));
              gsap.to(grup, { y: 0, opacity: 1, duration: 0.9, ease: "cikis", stagger: 0.09, overwrite: true });
              const gorseller = grup.flatMap((k) => hepsi(k, "[data-kart-gorsel]"));
              if (gorseller.length)
                gsap.from(gorseller, { scale: 0.55, rotation: -35, duration: 1, ease: "yay", stagger: 0.09, delay: 0.15 });
            };
            if (ctx) ctx.add(oynat);
            else oynat();
          },
        });
      }

      if (!k.ince) {
        const etkinYap = (p: HTMLElement | null) =>
          kartlar.forEach((q) => {
            const evet = q === p;
            q.toggleAttribute("data-etkin", evet);
            direk.ayarla(q, evet ? 2.5 : 1);
          });
        kartlar.forEach((p) =>
          ScrollTrigger.create({
            trigger: p,
            start: "top 65%",
            end: "bottom 35%",
            onEnter: () => etkinYap(p),
            onEnterBack: () => etkinYap(p),
            onLeave: () => p.hasAttribute("data-etkin") && etkinYap(null),
            onLeaveBack: () => p.hasAttribute("data-etkin") && etkinYap(null),
          }),
        );
        return () =>
          kartlar.forEach((q) => {
            q.removeAttribute("data-etkin");
            direk.ayarla(q, 1);
          });
      }
    });
    giris = ctx;
    ScrollTrigger.sort();
  };

  // Suspense ile akan liste hidrasyondan önce DOM'a girer; React düğümlerine (metin, style)
  // hidrasyon bitmeden dokunmak uyuşmazlık hatası verir. Hidrasyonu bekle.
  let bekleme: ReturnType<typeof setTimeout> | undefined;
  const hidrateMi = () => {
    const el = bolum.querySelector("[data-salon-panel], [data-salon-sayac]");
    return !!el && Object.keys(el).some((a) => a.startsWith("__reactFiber"));
  };
  // ilk: sahne kurulumunda eşzamanlı çağrı; tam refresh'i tüm sahneler kurulunca hareket.tsx yapar.
  const kur = (ilk = false) => {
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
      if (!flipte) kartKur();
      return sayacTemizle;
    });
    if (!ilk) ScrollTrigger.refresh();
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
    durum = Flip.getState(hepsi(bolum, FLIP));
    flipte = true;
    giris?.revert();
    giris = null;
  });
  dinle(window, "as:filtre-sonra", () => {
    if (!durum) return;
    const s = durum;
    durum = null;
    // Flip ile gelen/kalan kartlar görünür sayılır: kartKur onları yeniden canlandırmaz.
    hepsi(bolum, "[data-salon-panel]").forEach((k) => gorulen.add(k));
    ekle(() => {
      Flip.from(s, {
        targets: hepsi(bolum, FLIP),
        duration: 0.6,
        ease: "kepenk",
        onEnter: (els) =>
          gsap.fromTo(els, { opacity: 0, scale: 0.9 }, { opacity: 1, scale: 1, duration: 0.6, ease: "kepenk" }),
        onComplete: () => {
          flipte = false;
          ekle(kartKur);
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
  if (bolum.querySelector("[data-salon-panel], [data-salon-sayac]")) kur(true);

  return () => {
    izle.disconnect();
    clearTimeout(bekleme);
    giris?.revert();
    for (const [h, ad, f] of dinleyiciler) h.removeEventListener(ad, f);
    hepsi(bolum, "[data-salon-panel]").forEach((p) => {
      p.removeAttribute("data-etkin");
      direk.ayarla(p, 1);
    });
  };
};
