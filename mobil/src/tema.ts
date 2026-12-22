import { useColorScheme } from "react-native";

// Web panelinin renkleri (../src/app/globals.css). vurgu ve iyi, renkli zeminde küçük yazı da
// okunsun diye (kontrast 4,5:1) biraz koyudur. girdi: kenarlık ve ok, ipucu: boş alan yazısı.
const acik = {
  zemin: "#f6f6f3", yazi: "#1a1f26", kart: "#ffffff", ana: "#1c2733", anaYazi: "#f6f6f3", pasif: "#ebebe5", soluk: "#565c65",
  vurgu: "#875b15", vurguZemin: "#f4ead7", hata: "#b3261e", hataZemin: "#fbe9e7", iyi: "#287247", iyiZemin: "#e2f0e7",
  uyari: "#8a5a00", uyariZemin: "#fbefd6", cizgi: "#dcdcd4", girdi: "#8d939b", ipucu: "#6b7178", koyu: false,
};
export type Renkler = Omit<typeof acik, "koyu"> & { koyu: boolean };
const koyu: Renkler = {
  zemin: "#12161b", yazi: "#ecebe6", kart: "#1a2028", ana: "#e8e5dc", anaYazi: "#12161b", pasif: "#252c36", soluk: "#a6acb4",
  vurgu: "#d4a24c", vurguZemin: "#3a2f1a", hata: "#f07a6e", hataZemin: "#3b1f1d", iyi: "#62c08b", iyiZemin: "#173322",
  uyari: "#e5b350", uyariZemin: "#35290f", cizgi: "#2d3540", girdi: "#6b7582", ipucu: "#8f98a3", koyu: true,
};
export const useTema = (): Renkler => (useColorScheme() === "dark" ? koyu : acik);
