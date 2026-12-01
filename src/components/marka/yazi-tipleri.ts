import { Instrument_Serif } from "next/font/google";

// Ana sayfa ve alt sayfalar ortak kullanır; `serifItalik.variable` sınıfı `.as-kok` / `.mk-kok`
// elemanına verilir. Tek örnek: başka yerde Instrument_Serif tanımlama (anasayfa/ yeniden dışa aktarır).
export const serifItalik = Instrument_Serif({
  weight: "400",
  style: "italic",
  subsets: ["latin", "latin-ext"],
  variable: "--font-serif-italik",
  display: "swap",
});
