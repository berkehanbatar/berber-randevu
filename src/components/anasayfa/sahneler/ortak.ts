// Sahne modüllerinin ortak tipleri ve yardımcıları. GSAP yalnız dinamik import ile gelir;
// burada yalnız tip importu var (paket ana parçaya girmez).
import type { gsap as GsapTip } from "gsap";
import type { ScrollTrigger as STTip } from "gsap/ScrollTrigger";
import type { SplitText as SplitTip } from "gsap/SplitText";
import type { Flip as FlipTip } from "gsap/Flip";

export type Gsap = typeof GsapTip;

// Direk şeridi hız denetimi (WAAPI playbackRate; yeniden boyama yok).
export type DirekHizi = {
  // Bir kökün içindeki direklerin hızını geçici olarak çarpar (hover ×3, Başa dön ×6).
  carp: (kok: Element, carpan: number, sure?: number) => void;
  // Kalıcı yerel çarpan (ör. etkin panel); 1 = normal.
  ayarla: (kok: Element, carpan: number) => void;
};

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
export type Sahne = (a: Araclar, kok: HTMLElement, k: Kosul) => void | (() => void);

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
