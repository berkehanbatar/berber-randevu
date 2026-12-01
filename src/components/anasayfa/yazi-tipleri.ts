import { Instrument_Serif } from "next/font/google";

// Yalnız ana sayfada kullanılır; `serifItalik.variable` sınıfı `.as-kok` elemanına verilir.
export const serifItalik = Instrument_Serif({
  weight: "400",
  style: "italic",
  subsets: ["latin", "latin-ext"],
  variable: "--font-serif-italik",
  display: "swap",
});
