"use client";

import { useEffect } from "react";
import "lenis/dist/lenis.css";
import { metin } from "@/lib/metinler";
import type { Araclar, DirekHizi, Gsap, Sahne, SahneAdimlari } from "./sahneler/ortak";

// Ana sayfa hareket kurulumu (Tur 1b §8.2). GSAP + eklentiler + Lenis yalnız burada, dinamik
// import ile ve fonts.ready + boşta (requestIdleCallback) sonrası yüklenir (TBT/LCP korunur).
// Sahneler gsap.matchMedia altında: azaltılmış harekette hiçbiri kurulmaz. MOBİL ÖNCELİKLİ:
// pin'li sahneler mobilde de tam; imleç/manyetik yerine dokunma ve kaydırma karşılıkları.

// Çapa tıklaması: değiştirici tuş / orta tık / zaten işlenmiş olaylara karışma.
function capaHedefi(e: MouseEvent): HTMLElement | null {
  if (e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return null;
  const a = (e.target as Element).closest<HTMLAnchorElement>("a[href^='#']");
  if (!a) return null;
  let id = a.getAttribute("href")!.slice(1);
  try {
    id = decodeURIComponent(id);
  } catch {
    return null;
  }
  return id ? document.getElementById(id) : null;
}

// Çapa hedefini odakla: kökün kendisi (#ust) için giriş başlığı; bölüm için kendi [data-odak]'ı
// (kök içindeki ilk [data-odak] başka bölümün başlığıdır).
const odakla = (hedef: HTMLElement) => {
  const el = hedef.classList.contains("as-kok")
    ? hedef.querySelector<HTMLElement>("[data-giris-baslik]")
    : hedef.matches("[data-odak]")
      ? hedef
      : hedef.querySelector<HTMLElement>("[data-odak]");
  if (!el) return;
  if (!el.hasAttribute("tabindex")) el.setAttribute("tabindex", "-1");
  el.focus({ preventScroll: true });
};

const bosta = () =>
  new Promise<void>((r) =>
    "requestIdleCallback" in window ? requestIdleCallback(() => r(), { timeout: 1200 }) : setTimeout(r, 1),
  );

// Açılış perdesi sürerken arkadaki içerik klavye/ekran okuyucuya kapalı (inert).
// Perde kalkınca (data-acilis silinince) geri açılır.
// Ana iş parçacığını bir sonraki göreve bırak (uzun görevleri bölmek için).
const nefes = () =>
  new Promise<void>((r) => {
    const s = (globalThis as { scheduler?: { yield?: () => Promise<void> } }).scheduler;
    if (s?.yield) s.yield().then(r);
    else setTimeout(r, 0);
  });

function acilisInert(kok: HTMLElement) {
  const html = document.documentElement;
  if (!html.hasAttribute("data-acilis")) return () => {};
  const kapali: Element[] = [];
  const kapat = (el: Element) => {
    if (!el.hasAttribute("inert")) {
      el.setAttribute("inert", "");
      kapali.push(el);
    }
  };
  for (const c of Array.from(kok.children)) if (!c.hasAttribute("data-acilis-perde") && c.tagName !== "SCRIPT") kapat(c);
  // main'in dışındaki kardeşler (tema düğmesi vb.)
  for (let d: Element | null = kok; d && d !== document.body; d = d.parentElement)
    for (const k of Array.from(d.parentElement?.children ?? [])) if (k !== d && k.tagName !== "SCRIPT") kapat(k);
  const ac = () => {
    kapali.forEach((el) => el.removeAttribute("inert"));
    kapali.length = 0;
    izle.disconnect();
  };
  const izle = new MutationObserver(() => {
    if (!html.hasAttribute("data-acilis")) ac();
  });
  izle.observe(html, { attributes: true, attributeFilter: ["data-acilis"] });
  return ac;
}

// Giriş CSS koreografisi bitince kökte data-giris-bitti; harf animasyonları çekilir ve GSAP
// harflerin transform'unu devralır. Kullanıcı erken kaydırırsa hemen biter.
function girisBittiKur(kok: HTMLElement) {
  const html = document.documentElement;
  let bitir: () => void = () => {};
  const soz = new Promise<void>((r) => {
    let zaman: ReturnType<typeof setTimeout> | undefined;
    const izle = new MutationObserver(() => kur());
    const tamam = () => {
      clearTimeout(zaman);
      izle.disconnect();
      window.removeEventListener("scroll", kaydir);
      kok.setAttribute("data-giris-bitti", "");
      r();
    };
    bitir = tamam;
    const kaydir = () => window.scrollY > 4 && !html.hasAttribute("data-acilis") && tamam();
    const kur = () => {
      clearTimeout(zaman);
      if (html.hasAttribute("data-acilis")) return; // perde sürüyor: kalkınca yeniden
      const t0 = parseFloat(getComputedStyle(html).getPropertyValue("--giris-t0")) || 0.05;
      // Açılışlı ziyarette harfler zaten durgun; aksi halde harf girişinin bitmesini bekle
      const kalan = html.hasAttribute("data-acilis-oturum") ? 0 : (t0 + 1.4) * 1000 - performance.now();
      zaman = setTimeout(tamam, Math.max(0, kalan));
    };
    izle.observe(html, { attributes: true, attributeFilter: ["data-acilis"] });
    window.addEventListener("scroll", kaydir, { passive: true });
    kur();
  });
  return { soz, bitir };
}

// Direk şeridi ve rozet halkaları: kaydırma hızına ve yönüne tepkili hız (WAAPI playbackRate).
// Yalnız CSS animasyonlarının hızı değişir; yeniden boyama yok.
const HIZLI_ANIMLER = new Set(["as-direk-don", "as-don"]);
function direkHiziKur(gsap: Gsap, kok: HTMLElement) {
  // Kalıcı çarpan (etkin panel 2,5×, rozet hover 3×) ile geçici çarpan (dokunuş/tık, sönümlenir)
  // ayrı tutulur: etkin çarpan = taban × geçici; geçici bitince taban korunur.
  const taban = new Map<Element, number>();
  const gecici = new Map<Element, number>();
  const geciciTw = new Map<Element, ReturnType<Gsap["to"]>>();
  let genel = 1;
  let hedef = 1;
  let liste: Animation[] = [];
  let sayac = 0;
  let kirli = true;

  const topla = () => {
    liste = kok
      .getAnimations({ subtree: true })
      .filter((a) => HIZLI_ANIMLER.has((a as CSSAnimation).animationName));
  };
  const uygula = () => {
    for (const a of liste) {
      const hedefEl = (a.effect as KeyframeEffect | null)?.target;
      let c = genel;
      if (hedefEl) {
        for (const [k, v] of taban) if (k.contains(hedefEl)) c *= v;
        for (const [k, v] of gecici) if (k.contains(hedefEl)) c *= v;
      }
      if (Math.abs(a.playbackRate - c) > 0.01) a.updatePlaybackRate(c);
    }
  };
  const tik = () => {
    if (++sayac % 60 === 0) topla(); // yeni gelen direkler (Suspense) için ara ara yenile
    hedef += (1 - hedef) * 0.05;
    const eski = genel;
    genel += (hedef - genel) * 0.18;
    if (Math.abs(genel - eski) > 0.002 || kirli) {
      kirli = false;
      uygula();
    }
  };
  topla();
  gsap.ticker.add(tik);

  const api: DirekHizi = {
    ayarla(el, c) {
      if (c === 1) taban.delete(el);
      else taban.set(el, c);
      topla();
      kirli = true;
    },
    carp(el, c, sure = 0.8) {
      geciciTw.get(el)?.kill();
      const o = { c };
      gecici.set(el, c);
      topla();
      kirli = true;
      geciciTw.set(
        el,
        gsap.to(o, {
          c: 1,
          duration: sure,
          ease: "power2.in",
          onUpdate: () => {
            gecici.set(el, o.c);
            kirli = true;
          },
          onComplete: () => {
            gecici.delete(el);
            geciciTw.delete(el);
            kirli = true;
          },
        }),
      );
    },
  };
  return {
    api,
    // v: px/sn; yukarı kaydırmada sarmal ters döner
    hiz(v: number) {
      if (Math.abs(v) < 40) return;
      hedef = Math.sign(v) * Math.min(4, 1 + Math.abs(v) / 800);
    },
    temizle() {
      gsap.ticker.remove(tik);
      genel = 1;
      geciciTw.forEach((t) => t.kill());
      geciciTw.clear();
      taban.clear();
      gecici.clear();
      uygula();
    },
  };
}

// Ekran dışındaki direkler durur (CSS: [data-oynat="0"] → animation-play-state: paused).
function oynatmaIzle(kok: HTMLElement) {
  const io = new IntersectionObserver(
    (girdiler) => {
      for (const g of girdiler) (g.target as HTMLElement).dataset.oynat = g.isIntersecting ? "1" : "0";
    },
    { rootMargin: "10% 0px" },
  );
  const gozle = () => kok.querySelectorAll("[data-direk]").forEach((d) => io.observe(d));
  gozle();
  const mo = new MutationObserver(gozle); // Suspense ile sonradan gelen panel direkleri
  mo.observe(kok, { childList: true, subtree: true });
  return () => {
    io.disconnect();
    mo.disconnect();
    kok.querySelectorAll<HTMLElement>("[data-direk]").forEach((d) => delete d.dataset.oynat);
  };
}

export function AnasayfaHareket() {
  useEffect(() => {
    const kok = document.querySelector<HTMLElement>(".as-kok");
    if (!kok) return;
    const html = document.documentElement;

    const azHareket = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let iptal = false;
    let temizle: (() => void) | null = null;
    const inertAc = acilisInert(kok);
    // Açılış betiğinin koyduğu gecikme/işaret; başka sayfaya geçince bırak.
    const giristenCik = () => {
      inertAc();
      html.style.removeProperty("--giris-t0");
      html.removeAttribute("data-acilis-oturum");
      kok.removeAttribute("data-giris-bitti");
    };

    if (azHareket) {
      // Lenis ve sahne yok; yalnız çapada native kaydırma + odak.
      const tikla = (e: MouseEvent) => {
        const hedef = capaHedefi(e);
        if (!hedef) return;
        e.preventDefault();
        hedef.scrollIntoView({ behavior: "auto" });
        odakla(hedef);
      };
      kok.addEventListener("click", tikla);
      return () => {
        kok.removeEventListener("click", tikla);
        giristenCik();
      };
    }

    const giris = girisBittiKur(kok);
    let randevuGozle: ResizeObserver | null = null;

    (async () => {
      try {
        const yukle = Promise.all([
          import("gsap"),
          import("gsap/ScrollTrigger"),
          import("gsap/SplitText"),
          import("gsap/Flip"),
          import("gsap/DrawSVGPlugin"),
          import("gsap/CustomEase"),
          import("lenis"),
          import("./sahneler/giris-dalis"),
          import("./sahneler/giris-etkilesim"),
          import("./sahneler/manyetik"),
          import("./sahneler/serit"),
          import("./sahneler/salonlar"),
          import("./sahneler/ayrac"),
          import("./sahneler/nasil"),
          import("./sahneler/sahiplere"),
          import("./sahneler/alt-bilgi"),
          import("./sahneler/imlec"),
        ]);
        await document.fonts.ready;
        // Açılış sürerken sahne kurma: pin (position: fixed) giriş bölümünü stacking context
        // yapar ve açılış direği perdenin altına düşer. Kaydırma zaten kilitli.
        await new Promise<void>((r) => {
          if (!html.hasAttribute("data-acilis")) return r();
          const mo = new MutationObserver(() => {
            if (!html.hasAttribute("data-acilis")) {
              mo.disconnect();
              r();
            }
          });
          mo.observe(html, { attributes: true, attributeFilter: ["data-acilis"] });
        });
        await bosta();
        const [
          { gsap },
          { ScrollTrigger },
          { SplitText },
          { Flip },
          { DrawSVGPlugin },
          { CustomEase },
          { default: Lenis },
          s1,
          s2,
          s3,
          s4,
          s5,
          s6,
          s7,
          s8,
          s9,
          s10,
        ] = await yukle;
        if (iptal) return;

        gsap.registerPlugin(ScrollTrigger, SplitText, Flip, DrawSVGPlugin, CustomEase);
        CustomEase.create("kepenk", ".7,0,.2,1");
        CustomEase.create("cikis", ".16,1,.3,1");
        CustomEase.create("yay", ".34,1.56,.64,1");
        CustomEase.create("kalem", ".65,0,.35,1");
        ScrollTrigger.config({ ignoreMobileResize: true });

        // Sayfa sırasıyla (pin'ler yukarıdan aşağı oluşmalı)
        const sahneler: Sahne[] = [
          s1.girisDalis,
          s2.girisEtkilesim,
          s3.manyetik,
          s4.serit,
          s5.salonlar,
          s6.ayrac,
          s7.nasil,
          s8.sahiplere,
          s9.altBilgi,
          s10.imlec,
        ];

        // Dokunmatikte native kaydırma (syncTouch kapalı); normalizeScroll kullanılmaz.
        const lenis = new Lenis({
          duration: 1.1,
          easing: (t: number) => Math.min(1, 1.001 - 2 ** (-10 * t)),
          smoothWheel: true,
          syncTouch: false,
          autoRaf: false,
        });
        const raf = (t: number) => lenis.raf(t * 1000);
        const hiz = direkHiziKur(gsap, kok);
        const oynatBirak = oynatmaIzle(kok);
        let mm: ReturnType<typeof gsap.matchMedia> | null = null;
        let tikla: ((e: MouseEvent) => void) | null = null;
        let hizST: ReturnType<typeof ScrollTrigger.create> | null = null;

        // Erken ata: sonraki adımlarda hata olsa da temizlenir.
        temizle = () => {
          if (tikla) kok.removeEventListener("click", tikla);
          mm?.revert(); // sahnelerin ScrollTrigger/SplitText/tween'leri
          hizST?.kill();
          hiz.temizle();
          oynatBirak();
          gsap.ticker.remove(raf);
          gsap.ticker.lagSmoothing(500, 33); // GSAP varsayılanı
          lenis.destroy();
        };

        lenis.on("scroll", ScrollTrigger.update);
        gsap.ticker.add(raf);
        gsap.ticker.lagSmoothing(0);

        // Kaydırma hızı → direk/rozet dönüşü
        hizST = ScrollTrigger.create({ start: 0, end: "max", onUpdate: (s) => hiz.hiz(s.getVelocity()) });

        mm = gsap.matchMedia(kok);
        mm.add(
          {
            mobil: "(max-width: 767px)",
            ince: "(hover: hover) and (pointer: fine)",
            hareket: "(prefers-reduced-motion: no-preference)",
          },
          (baglam) => {
            const { mobil, ince, hareket } = baglam.conditions as Record<string, boolean>;
            if (!hareket) return;
            const araclar: Araclar = {
              gsap,
              ScrollTrigger,
              SplitText,
              Flip,
              direk: hiz.api,
              girisBitti: giris.soz,
              ekle: (fn) => baglam.add(fn),
            };
            const temizlikler: (() => void)[] = [];
            // Sahneler tek görevde kurulunca mobilde ~2 sn'lik uzun görev oluşuyordu (INP/TBT).
            // Her sahne ayrı görevde, sırayla (pin'ler yukarıdan aşağı); arada tarayıcı nefes alır.
            // Sonradan oluşan tween/ScrollTrigger'lar baglam.add ile matchMedia bağlamına kaydolur.
            let durdu = false;
            // Pin'li ScrollTrigger bir sonraki karede kendiliğinden tam refresh kuyruklar; zaman
            // çizelgesine bağlı her tetikleyici de ilk tick'te kendini tek tek yeniler. Adımlar arasına
            // kare girdiği için bunlar ayrı ayrı çalışıp aynı işi 3-4 kez yapıyordu (~1 sn, 4x CPU).
            // Yeni pin oluşturan adımın sonunda aynı görevde tek tam refresh: kuyruktaki refresh
            // (_refreshID değişir) ve tekil yenilemeler (start/end dolu) atlanır. Pin'den sonra
            // oluşan tetikleyiciler kendini pin'ler yerindeyken ölçer; sonda ayrıca refresh gerekmez.
            const pinSayisi = () => ScrollTrigger.getAll().reduce((n, t) => n + (t.pin ? 1 : 0), 0);
            let pinler = pinSayisi();
            (async () => {
              for (const s of sahneler) {
                // Ağır sahneler generator: her yield'de görev biter, kalan kısım sonraki görevde.
                const ref: { adimlar: SahneAdimlari | null } = { adimlar: null };
                for (;;) {
                  await nefes();
                  if (durdu || iptal) {
                    ref.adimlar?.return(); // sahnenin finally/temizliği
                    return;
                  }
                  let bitti = true;
                  baglam.add(() => {
                    try {
                      let son: void | (() => void);
                      if (!ref.adimlar) {
                        const r = s(araclar, kok, { mobil, ince });
                        if (typeof r === "object" && r !== null) {
                          ref.adimlar = r;
                          bitti = false;
                          return; // ilk adım sonraki görevde
                        }
                        son = r;
                      } else {
                        const r = ref.adimlar.next();
                        if (!r.done) {
                          bitti = false;
                          return;
                        }
                        son = r.value;
                      }
                      if (son) temizlikler.push(son);
                    } catch (hata) {
                      console.error("Ana sayfa sahnesi kurulamadı", hata);
                    }
                    const yeni = pinSayisi();
                    if (yeni > pinler) ScrollTrigger.refresh();
                    pinler = yeni;
                  });
                  if (bitti) break;
                }
              }
            })();
            return () => {
              durdu = true;
              temizlikler.reverse().forEach((t) => t());
            };
          },
        );

        // Üst bölümlerin yüksekliği sonradan değişirse (Randevularım kutusu localStorage'dan
        // dolar, yazı tipi vb.) alttaki tetikleyiciler kayar: debounce ile yenile.
        let yenileZaman: ReturnType<typeof setTimeout> | undefined;
        const boylar = new WeakMap<Element, number>();
        randevuGozle = new ResizeObserver((girdiler) => {
          let degisti = false;
          for (const g of girdiler) {
            const h = Math.round(g.contentRect.height);
            if (boylar.has(g.target) && boylar.get(g.target) !== h) degisti = true;
            boylar.set(g.target, h);
          }
          if (!degisti) return;
          clearTimeout(yenileZaman);
          yenileZaman = setTimeout(() => !iptal && ScrollTrigger.refresh(), 200);
        });
        kok.querySelectorAll(".as-randevularim, [data-bolum='serit']").forEach((el) => randevuGozle!.observe(el));

        tikla = (e: MouseEvent) => {
          const hedef = capaHedefi(e);
          if (!hedef) return;
          e.preventDefault();
          giris.bitir();
          odakla(hedef); // kaydırma kesilse bile odak hedefte
          lenis.scrollTo(hedef, { duration: 1.4, offset: 0 });
        };
        kok.addEventListener("click", tikla);
      } catch (hata) {
        console.error("Ana sayfa hareketi kurulamadı", hata);
        giris.bitir(); // dinleyicileri bırak, CSS harf animasyonu kalmasın
        temizle?.();
        temizle = null;
      }
    })();

    return () => {
      iptal = true;
      giris.bitir();
      randevuGozle?.disconnect();
      temizle?.();
      giristenCik();
    };
  }, []);

  // İmleç markup'ı (yalnız ince işaretçide imlec.ts görünür yapar; hareket.css)
  return (
    <div className="as-imlec" aria-hidden="true" data-imlec-kok>
      <span className="as-imlec-tas">
        <span className="as-imlec-halka" />
        <span className="as-imlec-hap">
          <span className="as-imlec-hap-serit" />
          <span className="as-imlec-hap-yazi">{metin.anasayfa.imlec.randevu}</span>
        </span>
      </span>
      <span className="as-imlec-nokta" />
    </div>
  );
}
