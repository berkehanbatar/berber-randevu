// Sahne modüllerinin ortak tipleri ve yardımcıları. GSAP yalnız dinamik import ile gelir;
// burada yalnız tip importu var (paket ana parçaya girmez).
import type { gsap as GsapTip } from "gsap";
import type { ScrollTrigger as STTip } from "gsap/ScrollTrigger";
import type { SplitText as SplitTip } from "gsap/SplitText";
import type { Flip as FlipTip } from "gsap/Flip";

export type Gsap = typeof GsapTip;

// Direk şeridi hız denetimi: tip marka/direk-hizi.ts'te.
import type { DirekHizi } from "../../marka/direk-hizi";
export type { DirekHizi };

export type Araclar = {
  gsap: Gsap;
  ScrollTrigger: typeof STTip;
  SplitText: typeof SplitTip;
  Flip: typeof FlipTip;
  direk: DirekHizi;
  // Giriş CSS koreografisi bitti mi (data-giris-bitti); bitince çözülür.
  girisBitti: Promise<void>;
  // Sonradan (olay/söz içinde) oluşturulan GSAP nesnelerini matchMedia bağlamına ekler,
  // böylece onlar da geri alınır.
  // fn bir temizlik fonksiyonu döndürebilir; geri alınırken çağrılır.
  ekle: (fn: () => void | (() => void)) => void;
};

export type Kosul = {
  mobil: boolean; // ≤ 767 px
  ince: boolean; // (hover: hover) and (pointer: fine)
};

// Her sahne matchMedia bağlamı içinde kurulur: GSAP nesneleri otomatik geri alınır;
// olay dinleyicileri vb. için temizlik fonksiyonu döndürür.
// Ağır sahne generator olabilir: her `yield` ana iş parçacığını bırakır (uzun görev bölünür),
// temizlik fonksiyonu `return` ile döner. Yarıda kesilirse generator'a return() çağrılır.
export type SahneAdimlari = Generator<void, void | (() => void), void>;
export type Sahne = (a: Araclar, kok: HTMLElement, k: Kosul) => void | (() => void) | SahneAdimlari;

export const hepsi = <T extends Element = HTMLElement>(kok: ParentNode, secici: string) =>
  Array.from(kok.querySelectorAll<T>(secici));

// Belge koordinatında kutu; transform'ları YOK SAYAR (offset zinciri), böylece
// animasyon sırasında yenilense de yerleşim konumunu verir.
export function yerlesim(el: HTMLElement) {
  let x = 0;
  let y = 0;
  let d: HTMLElement | null = el;
  while (d) {
    x += d.offsetLeft;
    y += d.offsetTop;
    d = d.offsetParent as HTMLElement | null;
  }
  return { x, y, w: el.offsetWidth, h: el.offsetHeight };
}

// Bir CSS animasyonunu (WAAPI) adıyla bulur.
export function cssAnimler(el: Element, ad: string) {
  return el.getAnimations().filter((a) => (a as CSSAnimation).animationName === ad);
}
